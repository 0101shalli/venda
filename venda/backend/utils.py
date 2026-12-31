import base64
import io
import os
import re
import stat
import subprocess
import sys
import textwrap
import threading
import time
import unicodedata
from typing import Optional

import pandas as pd


def generate_barcode_image(barcode_value: str, barcode_format: str = "ean13") -> bytes:
    """Generate a barcode image byte stream for the given value.

    This function lazy-imports `python-barcode` and `Pillow`-backed writer so
    editors/linters without the packages installed won't show unresolved-import
    errors at module import time. If the dependency is missing a clear
    ImportError is raised with install instructions.
    """
    try:
        import barcode
        from barcode.writer import ImageWriter
    except ImportError as exc:
        raise ImportError(
            "Missing dependency 'python-barcode' or 'Pillow'."
            " Install with: pip install python-barcode Pillow"
        ) from exc

    writer = ImageWriter()
    barcode_class = barcode.get_barcode_class(barcode_format)
    code = barcode_class(barcode_value, writer=writer)
    stream = io.BytesIO()
    code.write(stream)
    return stream.getvalue()


def create_excel_report(data: list[dict], filename: str = "report.xlsx") -> bytes:
    """Create an Excel report from a list of dictionaries."""
    df = pd.DataFrame(data)
    stream = io.BytesIO()
    with pd.ExcelWriter(stream, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="Report")
    stream.seek(0)
    return stream.getvalue()


def create_pdf_report(content: str, title: str = "Report") -> bytes:
    """Stub for generating a PDF report. Replace with ReportLab or WeasyPrint in production."""
    html = f"<html><body><h1>{title}</h1><pre>{content}</pre></body></html>"
    return html.encode("utf-8")


def _default_file_printer_device() -> str:
    """Return a sensible default printer device (Windows uses its spooler instead)."""
    return "/dev/usb/lp0"


# 80 mm paper: 72 mm printable = 576 dots = 48 characters of the default font.
RECEIPT_COLUMNS = 48
RECEIPT_LOGO_DOTS = (240, 140)

_ESC_INIT = b"\x1b@"
_ESC_LEFT = b"\x1ba\x00"
_ESC_CENTER = b"\x1ba\x01"
_ESC_BOLD_ON = b"\x1bE\x01"
_ESC_BOLD_OFF = b"\x1bE\x00"
_ESC_SIZE_BIG = b"\x1d!\x11"
_ESC_SIZE_TALL = b"\x1d!\x01"
_ESC_SIZE_NORMAL = b"\x1d!\x00"
_ESC_FEED_AND_CUT = b"\x1dVB\x03"  # feed past the cutter, then partial cut


def _printable(value) -> str:
    """Reduce text to ASCII: accented code pages differ between POS printers."""
    text = str(value if value is not None else "")
    for old, new in {"\u2014": "-", "\u2013": "-", "\u00d7": "x", "\u2019": "'", "\u00b7": "-", "\u2026": "...",
                     "\u00b0": "o", "\u20ac": "EUR", "\u00a3": "GBP", "\u0153": "oe", "\u00e6": "ae"}.items():
        text = text.replace(old, new)
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", "".join(c if c.isprintable() else " " for c in text)).strip()


def _two_columns(left: str, right: str) -> str:
    """Left text and right-aligned text, wrapping the left side if needed."""
    left, right = _printable(left), _printable(right)[:RECEIPT_COLUMNS]
    if len(left) + len(right) + 1 <= RECEIPT_COLUMNS:
        return left + right.rjust(RECEIPT_COLUMNS - len(left)) + "\n"
    return "".join(l + "\n" for l in textwrap.wrap(left, RECEIPT_COLUMNS)) + right.rjust(RECEIPT_COLUMNS) + "\n"


def _raster(page) -> bytes:
    """An ESC/POS raster image from a greyscale PIL image."""
    from PIL import Image

    width = (page.width + 7) // 8
    # In ESC/POS a set bit is black; in PIL mode "1" it is white.
    canvas = Image.new("L", (width * 8, page.height), 255)
    canvas.paste(page, (0, 0))
    bits = bytes(b ^ 0xFF for b in canvas.convert("1").tobytes())
    return b"\x1dv0\x00" + width.to_bytes(2, "little") + page.height.to_bytes(2, "little") + bits + b"\n"


def qr_image(value: str, dots: int = 6):
    """QR code of `value` as a greyscale PIL image."""
    import qrcode

    code = qrcode.QRCode(box_size=dots, border=2)
    code.add_data(value)
    return code.make_image().convert("L")


def _qr_bytes(value: str) -> bytes:
    """QR code sent as an image, because not every printer can draw one itself."""
    value = _printable(value)
    if not value:
        return b""
    try:
        return _raster(qr_image(value))
    except Exception:
        return b""  # the number is also printed as text


def _logo_bytes(data_url: str) -> bytes:
    """Convert the stored logo (data URL) to an ESC/POS raster image."""
    if not data_url:
        return b""
    try:
        from PIL import Image

        image = Image.open(io.BytesIO(base64.b64decode(data_url.split(",", 1)[-1]))).convert("RGBA")
        page = Image.new("RGBA", image.size, "white")
        page.alpha_composite(image)
        page = page.convert("L")
        page.thumbnail(RECEIPT_LOGO_DOTS)
        return _raster(page)
    except Exception:
        return b""  # a broken logo must not stop the receipt


def build_receipt(store: dict, receipt: dict) -> bytes:
    """Lay out a receipt as ESC/POS bytes for an 80 mm thermal printer.

    ``store``   : name, identity (lines under the name), logo (data URL), contacts (list of str),
                  footer (text under the receipt's own footer)
    ``receipt`` : title, invoice (also printed as a QR code), invoice_label, info [[label, value]], items [{name, detail, total}],
                  totals [[label, value]] (first one is emphasised), barcode, footer
    """
    out = bytearray(_ESC_INIT)
    rule = b"-" * RECEIPT_COLUMNS + b"\n"

    def text(value: str) -> None:
        out.extend(value.encode("ascii", "replace"))

    def wrapped(value, columns: int = RECEIPT_COLUMNS) -> None:
        for line in textwrap.wrap(_printable(value), columns):
            text(line + "\n")

    out += _ESC_CENTER + _logo_bytes(store.get("logo") or "")
    out += _ESC_BOLD_ON + _ESC_SIZE_BIG
    wrapped(store.get("name") or "GENERAL STORE", RECEIPT_COLUMNS // 2)
    out += _ESC_SIZE_NORMAL + _ESC_BOLD_OFF
    for line in store.get("identity") or []:
        wrapped(line)
    for contact in store.get("contacts") or []:
        wrapped(contact)
    if receipt.get("title"):
        out += b"\n" + _ESC_BOLD_ON
        wrapped(receipt["title"])
        out += _ESC_BOLD_OFF
    out += _ESC_LEFT + rule

    if receipt.get("invoice"):
        out += _ESC_BOLD_ON
        text(_two_columns(f"{receipt.get('invoice_label') or 'Invoice No.'}:", receipt["invoice"]))
        out += _ESC_BOLD_OFF
    for label, value in receipt.get("info") or []:
        text(_two_columns(f"{label}:", value))
    if receipt.get("items"):
        out += rule
        for item in receipt["items"]:
            out += _ESC_BOLD_ON
            wrapped(item.get("name"))
            out += _ESC_BOLD_OFF
            text(_two_columns("  " + _printable(item.get("detail")), item.get("total")))
    if receipt.get("totals"):
        out += rule
        for index, (label, value) in enumerate(receipt["totals"]):
            if index == 0:
                out += _ESC_BOLD_ON + _ESC_SIZE_TALL
            text(_two_columns(label, value))
            if index == 0:
                out += _ESC_SIZE_NORMAL + _ESC_BOLD_OFF
    out += rule + _ESC_CENTER

    out += _barcode_bytes(receipt.get("barcode") or "")
    if receipt.get("invoice"):
        out += _qr_bytes(receipt["invoice"])
        wrapped(receipt["invoice"])
    if receipt.get("footer"):
        out += _ESC_BOLD_ON
        wrapped(receipt["footer"])
        out += _ESC_BOLD_OFF
    if store.get("footer"):
        out += rule
        for line in store["footer"].splitlines():
            wrapped(line)
    out += b"\n" + _ESC_LEFT + _ESC_FEED_AND_CUT
    return bytes(out)


def _run_cups(*args: str, data: bytes | None = None) -> subprocess.CompletedProcess:
    # LC_ALL=C keeps the output parseable whatever the system language is.
    return subprocess.run(args, input=data, capture_output=True, timeout=5, env={**os.environ, "LC_ALL": "C"})


def _barcode_bytes(value: str, height: int = 70) -> bytes:
    """Centered barcode with its digits below, or b"" if it cannot fit the paper."""
    value = _printable(value)
    if not value or len(value) > 23:
        return b""
    setup = b"\x1dh" + bytes([height]) + b"\x1dH\x02"
    digits = [int(c) for c in value] if re.fullmatch(r"\d{13}", value) else []
    if digits and (sum(digits[0:12:2]) + 3 * sum(digits[1:12:2]) + digits[12]) % 10 == 0:
        return setup + b"\x1dw\x03\x1dkC\x0d" + value.encode() + b"\n"  # EAN-13
    data = b"{B" + value.replace("{", "{{").encode()
    return setup + b"\x1dw\x02\x1dkI" + bytes([len(data)]) + data + b"\n"  # CODE128


def build_labels(store_name: str, labels: list[dict], cut_each: bool = True) -> bytes:
    """Product labels for a POS printer. Each label: name, barcode, price (str), copies."""
    out = bytearray(_ESC_INIT + _ESC_CENTER)
    store = _printable(store_name)[:RECEIPT_COLUMNS]
    for label in labels:
        one = bytearray()
        if store:
            one += store.encode() + b"\n"
        one += _ESC_BOLD_ON
        for line in textwrap.wrap(_printable(label["name"]), RECEIPT_COLUMNS)[:2]:
            one += line.encode() + b"\n"
        one += _barcode_bytes(label["barcode"], 80)
        one += _ESC_SIZE_BIG + _printable(label["price"])[: RECEIPT_COLUMNS // 2].encode() + b"\n"
        one += _ESC_SIZE_NORMAL + _ESC_BOLD_OFF
        one += _ESC_FEED_AND_CUT if cut_each else b"\n" + b"- " * (RECEIPT_COLUMNS // 2) + b"\n\n"
        out += bytes(one) * label["copies"]
    if not cut_each:
        out += _ESC_FEED_AND_CUT
    return bytes(out)


def _windows_printing():
    """The Windows spooler module, whether the backend runs as a package or directly."""
    try:
        from . import windows_printing
    except ImportError:
        import windows_printing
    return windows_printing


def list_system_printers() -> list[dict]:
    """Printers installed in the operating system: [{name, is_default}]."""
    try:
        if os.name == "nt":
            return _windows_printing().list_printers()
        names = _run_cups("lpstat", "-e").stdout.decode(errors="replace").split()
        default = _run_cups("lpstat", "-d").stdout.decode(errors="replace").rpartition(":")[2].strip()
        return [{"name": n, "is_default": n == default} for n in names]
    except Exception:
        return []


def _print_via_cups(data: bytes, queue: str, wait: float) -> dict:
    """Send raw bytes to a CUPS queue and wait until they reach the printer."""
    args = ["lp", "-o", "raw", "-t", "Venda"]
    if queue:
        args += ["-d", queue]
    try:
        sent = _run_cups(*args, data=data)
    except FileNotFoundError:
        return {"success": False, "error": "CUPS (the lp command) is not installed"}
    if sent.returncode != 0:
        return {"success": False, "error": sent.stderr.decode(errors="replace").strip() or "The printer refused the job"}
    match = re.search(r"request id is (\S+)-(\d+)", sent.stdout.decode(errors="replace"))
    if not match:
        return {"success": True, "error": None}
    job, name = f"{match[1]}-{match[2]}", match[1]
    # The CUPS USB backend keeps a finished job open for about 8 s when the printer
    # never answers back, and an earlier receipt may still be ahead in the queue.
    deadline = time.monotonic() + wait
    while time.monotonic() < deadline:
        pending = _run_cups("lpstat", "-W", "not-completed", "-o", name).stdout.decode(errors="replace")
        if job not in {line.split()[0] for line in pending.splitlines() if line.strip()}:
            return {"success": True, "error": None}
        time.sleep(0.25)
    # Do not let it print by surprise later, after the cashier has retried.
    _run_cups("cancel", job)
    return {"success": False, "error": "The printer did not respond. Check that it is on and has paper."}


def send_receipt_to_printer(
    data: bytes,
    printer_type: str = "file",
    printer_device: str = "",
    wait: float = 25,
) -> dict:
    """Send ESC/POS bytes to a receipt printer.

    Supports the following ``printer_type`` values:
      - ``system``  : printer installed in Windows, Linux or macOS (name, empty =
                      the default printer); ``cups`` is the older name for it
      - ``file``    : writes to a device file / port
      - ``network`` : network receipt printer (``host:port``, default port 9100)
      - ``usb``     : USB printer (``vid:pid`` in hex, e.g. ``04b8:0202``)
      - ``serial``  : serial printer (``port[:baud]``, default baud 9600)
      - ``dummy``   : test mode, never prints

    Returns a dict with ``success`` (bool) and ``error`` (str or None).
    """
    ptype = (printer_type or "file").lower()
    device = (printer_device or "").strip()
    if os.name == "nt" and ptype == "file":
        # A Windows printer port such as USB001 is not a file: writing to it
        # would only create one and look like a success.
        if not device:
            ptype = "system"
        elif re.fullmatch(r"USB\d+:?", device, re.I):
            return {"success": False, "error": f"{device} is a printer port. Choose 'Installed printer' in Settings instead"}
    if ptype in ("system", "cups"):
        if os.name == "nt":
            return _windows_printing().print_raw(data, device, wait)
        return _print_via_cups(data, device, wait)
    if ptype == "dummy":
        return {"success": False, "error": "The printer type is set to Dummy in Settings, so nothing is printed"}

    printer = None
    try:
        from escpos.printer import File, Network, Usb, Serial
    except ImportError:
        return {"success": False, "error": "python-escpos is not installed"}

    try:
        if ptype == "network":
            if ":" in device:
                host, port = device.rsplit(":", 1)
                printer = Network(host, port=int(port), timeout=5)
            else:
                printer = Network(device or "127.0.0.1", timeout=5)
        elif ptype == "usb":
            parts = device.split(":")
            vid = int(parts[0], 16) if len(parts) > 0 and parts[0] else 0x04B8
            pid = int(parts[1], 16) if len(parts) > 1 and parts[1] else 0x0202
            printer = Usb(vid, pid)
        elif ptype == "serial":
            parts = device.split(":")
            port = parts[0] if parts and parts[0] else ("COM1" if os.name == "nt" else "/dev/ttyUSB0")
            baud = int(parts[1]) if len(parts) > 1 and parts[1] else 9600
            printer = Serial(port, baudrate=baud)
        else:
            path = device or _default_file_printer_device()
            # Writing to a missing /dev path creates a plain file that swallows receipts.
            if path.startswith("/dev/") and not (os.path.exists(path) and stat.S_ISCHR(os.stat(path).st_mode)):
                return {"success": False, "error": f"{path} is not a printer"}
            printer = File(path)

        printer._raw(data)
        printer.close()
        return {"success": True, "error": None}
    except Exception as exc:
        try:
            if printer is not None:
                printer.close()
        except Exception:
            pass
        return {"success": False, "error": str(exc) or "Printer not reachable"}


def print_receipt_with_timeout(
    data: bytes,
    printer_type: str = "file",
    printer_device: str = "",
    wait: float = 25,
) -> dict:
    """Attempt to print a receipt, bounded by a few seconds more than ``wait``.

    Returns a dict with ``success`` (bool) and ``error`` (str or None) so the
    caller can surface print status (printed / not printed) to the user.
    """
    result: dict = {"success": False, "error": "Printer timed out"}

    def _do() -> None:
        try:
            result.clear()
            result.update(send_receipt_to_printer(data, printer_type, printer_device, wait))
        except Exception as exc:  # pragma: no cover - defensive
            result.clear()
            result.update({"success": False, "error": str(exc)})

    thread = threading.Thread(target=_do, daemon=True)
    thread.start()
    timeout = wait + 10
    thread.join(timeout=timeout)
    if thread.is_alive():
        return {"success": False, "error": "Printer timed out (no response within %ds)" % timeout}
    return result
