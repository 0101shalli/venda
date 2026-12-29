"""Raw (ESC/POS) printing through the Windows spooler.

Uses winspool.drv directly, so it needs no extra package and works with any
printer that has a Windows driver, whether USB, network or shared.
"""
import ctypes
import time
from ctypes import byref, sizeof
from ctypes.wintypes import BOOL, DWORD, HANDLE, LPWSTR, WORD

_PRINTER_ENUM_LOCAL = 0x2
_PRINTER_ENUM_CONNECTIONS = 0x4
_JOB_CONTROL_DELETE = 5
_JOB_FINISHED = 0x80 | 0x1000  # printed, complete
_JOB_PROBLEMS = {
    0x20: "The printer is offline. Check that it is on and connected.",
    0x40: "The printer is out of paper.",
    0x400: "The printer needs attention.",
    0x2: "Windows reported a printer error.",
    0x200: "The printer driver is blocking the job.",
}


class _DocInfo(ctypes.Structure):
    _fields_ = [("pDocName", LPWSTR), ("pOutputFile", LPWSTR), ("pDatatype", LPWSTR)]


class _PrinterInfo4(ctypes.Structure):
    _fields_ = [("pPrinterName", LPWSTR), ("pServerName", LPWSTR), ("Attributes", DWORD)]


class _JobInfo1(ctypes.Structure):
    _fields_ = [
        ("JobId", DWORD), ("pPrinterName", LPWSTR), ("pMachineName", LPWSTR), ("pUserName", LPWSTR),
        ("pDocument", LPWSTR), ("pDatatype", LPWSTR), ("pStatus", LPWSTR), ("Status", DWORD),
        ("Priority", DWORD), ("Position", DWORD), ("TotalPages", DWORD), ("PagesPrinted", DWORD),
        ("Submitted", WORD * 8),
    ]


def _spooler():
    lib = ctypes.WinDLL("winspool.drv", use_last_error=True)
    pointer = ctypes.c_void_p
    # Without explicit types, 64-bit handles would be cut to 32 bits.
    for name, args in {
        "OpenPrinterW": [LPWSTR, pointer, pointer],
        "ClosePrinter": [HANDLE],
        "StartDocPrinterW": [HANDLE, DWORD, pointer],
        "EndDocPrinter": [HANDLE],
        "StartPagePrinter": [HANDLE],
        "EndPagePrinter": [HANDLE],
        "WritePrinter": [HANDLE, pointer, DWORD, pointer],
        "GetDefaultPrinterW": [LPWSTR, pointer],
        "EnumPrintersW": [DWORD, LPWSTR, DWORD, pointer, DWORD, pointer, pointer],
        "GetJobW": [HANDLE, DWORD, DWORD, pointer, DWORD, pointer],
        "SetJobW": [HANDLE, DWORD, DWORD, pointer, DWORD],
    }.items():
        function = getattr(lib, name)
        function.argtypes = args
        function.restype = DWORD if name == "StartDocPrinterW" else BOOL
    return lib


def _last_error(action: str) -> str:
    return f"{action}: {ctypes.WinError(ctypes.get_last_error()).strerror}"


def _default_printer(lib) -> str:
    size = DWORD(0)
    lib.GetDefaultPrinterW(None, byref(size))
    if not size.value:
        return ""
    buffer = ctypes.create_unicode_buffer(size.value)
    return buffer.value if lib.GetDefaultPrinterW(buffer, byref(size)) else ""


def list_printers() -> list[dict]:
    lib = _spooler()
    flags = _PRINTER_ENUM_LOCAL | _PRINTER_ENUM_CONNECTIONS
    needed, count = DWORD(0), DWORD(0)
    lib.EnumPrintersW(flags, None, 4, None, 0, byref(needed), byref(count))
    if not needed.value:
        return []
    buffer = (ctypes.c_ubyte * needed.value)()
    if not lib.EnumPrintersW(flags, None, 4, buffer, needed, byref(needed), byref(count)):
        return []
    default = _default_printer(lib)
    rows = (_PrinterInfo4 * count.value).from_buffer(buffer)
    return [{"name": r.pPrinterName, "is_default": r.pPrinterName == default} for r in rows]


def _job_status(lib, handle, job: int) -> int | None:
    """Status flags of a job, or None once it has left the queue."""
    needed = DWORD(0)
    lib.GetJobW(handle, job, 1, None, 0, byref(needed))
    if needed.value < sizeof(_JobInfo1):
        return None
    buffer = (ctypes.c_ubyte * needed.value)()
    if not lib.GetJobW(handle, job, 1, buffer, needed, byref(needed)):
        return None
    return _JobInfo1.from_buffer(buffer).Status


def print_raw(data: bytes, printer: str = "", wait: float = 25) -> dict:
    """Send raw bytes to a Windows printer and wait until the job has left the queue."""
    lib = _spooler()
    name = printer or _default_printer(lib)
    if not name:
        return {"success": False, "error": "No printer is installed in Windows"}
    handle = HANDLE()
    if not lib.OpenPrinterW(name, byref(handle), None):
        return {"success": False, "error": _last_error(f"Cannot open the printer '{name}'")}
    try:
        info = _DocInfo("Venda", None, "RAW")
        job = lib.StartDocPrinterW(handle, 1, byref(info))
        if not job:
            return {"success": False, "error": _last_error("The printer refused the job")}
        written = DWORD(0)
        ok = lib.StartPagePrinter(handle) and lib.WritePrinter(handle, data, len(data), byref(written))
        error = "" if ok and written.value == len(data) else _last_error("Could not send the data")
        lib.EndPagePrinter(handle)
        lib.EndDocPrinter(handle)
        if error:
            lib.SetJobW(handle, job, 0, None, _JOB_CONTROL_DELETE)
            return {"success": False, "error": error}

        deadline = time.monotonic() + wait
        status = 0
        while time.monotonic() < deadline:
            status = _job_status(lib, handle, job)
            if status is None or status & _JOB_FINISHED:
                return {"success": True, "error": None}
            time.sleep(0.25)
        # Do not let it print by surprise later, after the cashier has retried.
        lib.SetJobW(handle, job, 0, None, _JOB_CONTROL_DELETE)
        problem = next((text for flag, text in _JOB_PROBLEMS.items() if status & flag), None)
        return {"success": False, "error": problem or "The printer did not respond. Check that it is on and has paper."}
    finally:
        lib.ClosePrinter(handle)
