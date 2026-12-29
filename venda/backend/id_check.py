"""Check that an uploaded picture really shows an identification document.

The text on the picture is read on this computer (RapidOCR, no internet) and
compared with what is printed on national ID cards, passports and driving
licences, in English and French. This tells an ID from any other picture. It
does not prove that the document is genuine.
"""
import base64
import binascii
import hashlib
import io
import re
import threading
import unicodedata
from collections import OrderedDict

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MIN_SHORT_SIDE = 250
OCR_LONG_SIDE = 1600

# Compared with the text stripped of spaces and punctuation, because OCR often
# joins or splits words.
_TITLES = {
    "national_id": ("NATIONALIDENTITY", "NATIONALID", "IDENTITYCARD", "CARTENATIONALE", "CARTEDIDENTITE", "CARTEDIDENTIFICATION"),
    "passport": ("PASSPORT", "PASSEPORT"),
    "driving_license": ("DRIVINGLICEN", "DRIVERLICEN", "DRIVERSLICEN", "PERMISDECONDUIRE"),
}
_ISSUERS = ("REPUBLICOF", "REPUBLIQUEDU", "REPUBLIQUEDE", "FEDERALREPUBLIC", "CAMEROON", "CAMEROUN")
_PERSON_FIELDS = (
    ("SURNAME", "NOMSURNAME"), ("GIVENNAME", "PRENOM"), ("DATEOFBIRTH", "DATEDENAISSANCE", "BIRTHDATE"),
    ("PLACEOFBIRTH", "LIEUDENAISSANCE"), ("NATIONALITY", "NATIONALITE"), ("HEIGHT", "TAILLE"),
    ("OCCUPATION", "PROFESSION"), ("FATHER",), ("MOTHER",),
)
_DOCUMENT_FIELDS = (
    ("DATEOFISSUE", "DATEDEDELIVRANCE"), ("DATEOFEXPIRY", "DATEDEXPIRATION", "EXPIRYDATE"),
    ("AUTHORITY", "AUTORITE"), ("UNIQUEIDENTIFIER", "IDENTIFIANTUNIQUE"), ("SIGNATURE",),
    ("IDENTIFICATIONPOST", "POSTEDIDENTIFICATION"), ("ADDRESS", "ADRESSE"), ("CATEGOR",),
)
# Short labels are only trusted as whole words.
_PERSON_WORDS = ({"NOM"}, {"SEX", "SEXE"}, {"PERE"}, {"MERE"})
_OTHER_DOCUMENTS = (
    "BIRTHCERTIFICATE", "ACTEDENAISSANCE", "INVOICE", "FACTURE", "RECEIPT", "CURRICULUMVITAE",
    "BANKSTATEMENT", "RELEVEDECOMPTE", "THANKYOU",
)
_MRZ_RE = re.compile(r"[A-Z0-9<]{25,}")
_LOOKALIKES = str.maketrans("OQDILSBZG", "000115826")

MESSAGES = {
    "valid": "This looks like an identification document.",
    "bad_file": "This file is not a readable picture. Use a JPG or PNG photo.",
    "too_large": "This picture is too large. The limit is 10 MB.",
    "too_small": "This picture is too small to read. Take a larger, closer photo of the document.",
    "no_text": "No text could be read. Take a sharp, well-lit photo with the document filling the frame.",
    "not_id": "This does not look like an identification document. Upload a clear photo of the ID.",
    "wrong_type": "This document does not match the selected type of ID.",
    "engine_missing": "The ID checker is not installed (rapidocr-onnxruntime).",
}

_engine = None
_lock = threading.Lock()
_cache: "OrderedDict[str, list[str]]" = OrderedDict()


def _plain(text: str) -> str:
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().upper()


def _compact(text: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", _plain(text))


def _read_lines(image) -> list[str]:
    """OCR a PIL image. The engine is loaded once and used by one thread at a time."""
    global _engine
    import numpy as np

    if _engine is None:
        from rapidocr_onnxruntime import RapidOCR

        _engine = RapidOCR()
    result, _ = _engine(np.asarray(image)[:, :, ::-1])  # RGB -> BGR
    return [row[1] for row in result or []]


def analyse_lines(lines: list[str], side: str = "front") -> dict:
    """Score recognised text. Separate from OCR so the rules can be tested alone."""
    text = _compact(" ".join(lines))
    words = set(re.findall(r"[A-Z]+", _plain(" ".join(lines))))
    types = {kind for kind, titles in _TITLES.items() if any(t in text for t in titles)}
    mrz = any("<<" in row and _MRZ_RE.search(row) for row in (_plain(l).replace(" ", "") for l in lines))
    person = sum(any(k in text for k in group) for group in _PERSON_FIELDS)
    person += sum(bool(words & group) for group in _PERSON_WORDS)
    document = sum(any(k in text for k in group) for group in _DOCUMENT_FIELDS)
    issuer = any(k in text for k in _ISSUERS)

    score = 3 * bool(types) + 4 * mrz + issuer + min(5, person + document)
    if side == "back":
        # Backs rarely carry the title.
        accepted = score >= 3 and (mrz or bool(types) or person + document >= 2)
    else:
        accepted = score >= 4 and (mrz or bool(types) or person >= 3)
    if not mrz and any(k in text for k in _OTHER_DOCUMENTS):
        accepted = False
    return {"accepted": accepted, "score": score, "types": types, "text": text}


def _result(code: str, warnings: list[str] | None = None) -> dict:
    return {"ok": code == "valid", "code": code, "message": MESSAGES[code], "warnings": warnings or []}


def check_id_image(data_url: str, side: str = "front", id_type: str = "", id_number: str = "", full_name: str = "") -> dict:
    """Return {ok, code, message, warnings} for a picture sent as a data URL."""
    try:
        from PIL import Image, ImageOps

        raw = base64.b64decode((data_url or "").split(",", 1)[-1], validate=True)
        if len(raw) > MAX_IMAGE_BYTES:
            return _result("too_large")
        image = Image.open(io.BytesIO(raw))
        if image.width * image.height > 60_000_000:
            return _result("too_large")
        image = ImageOps.exif_transpose(image).convert("RGB")
    except (binascii.Error, ValueError, OSError, SyntaxError, Image.DecompressionBombError):
        return _result("bad_file")
    if min(image.size) < MIN_SHORT_SIDE:
        return _result("too_small")
    image.thumbnail((OCR_LONG_SIDE, OCR_LONG_SIDE))

    key = hashlib.sha256(raw).hexdigest() + side
    with _lock:
        lines = _cache.get(key)
        if lines is None:
            try:
                lines = _read_lines(image)
                # A phone photo may be sideways: keep the reading that makes most sense.
                for angle in (90, 270, 180):
                    if analyse_lines(lines, side)["accepted"]:
                        break
                    turned = _read_lines(image.rotate(angle, expand=True))
                    if analyse_lines(turned, side)["score"] > analyse_lines(lines, side)["score"]:
                        lines = turned
            except ImportError:
                return _result("engine_missing")
            _cache[key] = lines
            while len(_cache) > 8:
                _cache.popitem(last=False)

    found = analyse_lines(lines, side)
    if not found["accepted"]:
        return _result("no_text" if len(found["text"]) < 15 else "not_id")
    if id_type and found["types"] and id_type not in found["types"]:
        return _result("wrong_type")

    warnings = []
    if side == "front":
        number = _compact(id_number).translate(_LOOKALIKES)
        if number and number not in found["text"].translate(_LOOKALIKES):
            warnings.append("number_not_seen")
        names = [n for n in re.findall(r"[A-Z]+", _plain(full_name)) if len(n) > 2]
        if names and not any(n in found["text"] for n in names):
            warnings.append("name_not_seen")
    return _result("valid", warnings)
