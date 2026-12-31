"""Input checks shared by the API endpoints.

Each ``clean_*`` function returns the tidied value ("" when empty) or raises
HTTP 400 with a message that can be shown to the user as is.
"""
import math
import re
from datetime import date, datetime

from fastapi import HTTPException

_EMAIL_RE = re.compile(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}")
_PHONE_RE = re.compile(r"\+?[\d\s().-]+")
_WEBSITE_RE = re.compile(r"(?:https?://)?(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(?::\d+)?(?:/\S*)?")


def _fail(message: str):
    raise HTTPException(status_code=400, detail=message)


def clean_text(value) -> str:
    return str(value if value is not None else "").strip()


def clean_line(value, limit: int, label: str) -> str:
    """One line of free text."""
    text = " ".join(clean_text(value).split())
    if len(text) > limit:
        _fail(f"{label} is too long ({limit} characters at most)")
    return text


def clean_lines(value, limit: int, label: str) -> str:
    """Several lines of free text, without empty ones."""
    text = "\n".join(line for line in (" ".join(l.split()) for l in clean_text(value).splitlines()) if line)
    if len(text) > limit:
        _fail(f"{label} is too long ({limit} characters at most)")
    return text


def clean_email(value, label: str = "Email") -> str:
    text = clean_text(value)
    if text and (len(text) > 254 or ".." in text or not _EMAIL_RE.fullmatch(text)):
        _fail(f"{label} is not a valid email address (example: name@shop.com)")
    return text


def clean_phone(value, label: str = "Phone number") -> str:
    text = clean_text(value)
    if text and not (_PHONE_RE.fullmatch(text) and 7 <= len(re.sub(r"\D", "", text)) <= 15):
        _fail(f"{label} is not a valid phone number (7 to 15 digits)")
    return text


def clean_website(value, label: str = "Website") -> str:
    text = clean_text(value)
    if text and not _WEBSITE_RE.fullmatch(text):
        _fail(f"{label} is not a valid web address (example: www.shop.com)")
    return text


def clean_social(value, label: str) -> str:
    """A profile link or a handle such as @shop."""
    text = clean_text(value)
    if text and re.search(r"\s", text):
        _fail(f"{label} must be a link or a user name without spaces")
    return text


def clean_name(value, label: str = "Full name", required: bool = False) -> str:
    text = clean_text(value)
    if not text:
        if required:
            _fail(f"{label} is required")
        return ""
    if re.search(r"\d", text) or sum(c.isalpha() for c in text) < 2:
        _fail(f"{label} must contain letters only")
    return text


def clean_date(value, label: str, past: bool = False) -> str:
    text = clean_text(value)
    if not text:
        return ""
    try:
        parsed = datetime.strptime(text, "%Y-%m-%d").date()
    except ValueError:
        _fail(f"{label} is not a valid date")
    if past and not (date.today().year - 120 <= parsed.year and parsed <= date.today()):
        _fail(f"{label} must be a real date in the past")
    return text


def clean_number(value, label: str, minimum: float | None = 0, maximum: float | None = None, whole: bool = False):
    if value is None or value == "":
        value = 0
    try:
        number = float(value)
    except (TypeError, ValueError):
        _fail(f"{label} must be a number")
    if isinstance(value, bool) or not math.isfinite(number):
        _fail(f"{label} must be a number")
    if whole and number != int(number):
        _fail(f"{label} must be a whole number")
    if minimum is not None and number < minimum:
        _fail(f"{label} cannot be less than {minimum:g}")
    if maximum is not None and number > maximum:
        _fail(f"{label} cannot be more than {maximum:g}")
    return int(number) if whole else number


_PRINTER_DEVICES = {
    "network": (r"[A-Za-z0-9._-]+(?::\d{1,5})?", "192.168.1.20:9100"),
    "usb": (r"[0-9A-Fa-f]{1,4}:[0-9A-Fa-f]{1,4}", "04b8:0202"),
    "serial": (r"(?:COM\d+|/dev/[^\s:]+)(?::\d+)?", "COM3:9600 or /dev/ttyUSB0:9600"),
}


def clean_printer_device(value, printer_type: str) -> str:
    """The address of a printer, in the form its connection type needs."""
    text = clean_text(value)
    pattern, example = _PRINTER_DEVICES.get(printer_type, ("", ""))
    if text and pattern and not re.fullmatch(pattern, text, re.I):
        _fail(f"The printer device is not valid for this printer type (example: {example})")
    return text


def clean_profile(body: dict) -> dict:
    """Check the contact fields of a user profile, keeping only the known ones."""
    checks = {
        "full_name": lambda v: clean_name(v),
        "email": lambda v: clean_email(v),
        "bio": clean_text,
        "profile_image": clean_text,
        "social_twitter": lambda v: clean_social(v, "Twitter"),
        "social_facebook": lambda v: clean_social(v, "Facebook"),
        "social_linkedin": lambda v: clean_social(v, "LinkedIn"),
        "social_instagram": lambda v: clean_social(v, "Instagram"),
    }
    return {field: check(body[field]) or None for field, check in checks.items() if field in body}
