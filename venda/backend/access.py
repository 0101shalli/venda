"""Sign-in tokens and the roles allowed on each API route.

Signing in returns a random token. Only its hash is stored, on the user's
session row, so signing out, disabling the account or changing the password
ends access at once. `authorize` runs before every route: a route that is not
listed in RULES is refused, so new routes must be added there.
"""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta

from fastapi import HTTPException, Request
from sqlmodel import select

try:
    from .database import get_session
    from .models import User, UserSession
except (ImportError, SystemError):
    from database import get_session
    from models import User, UserSession

SESSION_HOURS = 12

ADMIN = frozenset({"admin"})
MANAGERS = ADMIN | {"manager1"}
ALL_MANAGERS = MANAGERS | {"manager2"}
STAFF = ALL_MANAGERS | {"cashier"}

# No token needed. A valid one is still recognised.
PUBLIC = {
    ("GET", "/api/health"),  # lets launch.py see that the app answers
    ("POST", "/api/login"),
    ("GET", "/api/settings"),  # signed-out callers only get the shop name and logo
    ("POST", "/api/payments/webhook/{gateway_name}"),  # checks the provider's own secret
}
# Allowed before the forced password change of a first login.
BEFORE_PASSWORD_CHANGE = {("POST", "/api/change-password"), ("POST", "/api/logout")}

_GROUPS = {
    STAFF: """
        POST /api/logout
        POST /api/change-password
        GET  /api/settings/profit-default
        GET  /api/profile
        PUT  /api/profile
        GET  /api/users/has-manager1
        GET  /api/payment-gateways/active
        POST /api/payments/momo/initiate
        POST /api/payments/momo/qr
        POST /api/payments/momo/confirm
        POST /api/payments/momo/{payment_id}/retry
        GET  /api/payments/momo/{payment_id}
        GET  /api/sales
        POST /api/sales
        POST /api/sales/{sale_id}/receipt
        POST /api/print/receipt
        GET  /api/invoice-qr
        POST /api/refunds
        GET  /api/credits
        GET  /api/credits/lookup
        POST /api/credits/{credit_id}/claim
        POST /api/credits/{credit_id}/cancel
        GET  /api/products/lookup
        GET  /api/products/search
        GET  /api/bargain/products/{product_id}
    """,
    ALL_MANAGERS: """
        GET  /api/analytics
        GET  /api/analytics/detailed
        GET  /api/finance/entries
        POST /api/finance/entries
        DELETE /api/finance/entries/{entry_id}
        GET  /api/finance/report
        GET  /api/lending/stats
        GET  /api/lending/accounts/search
        POST /api/lending/check-id
        POST /api/lending/accounts
        GET  /api/lending/accounts/{account_id}
        PUT  /api/lending/accounts/{account_id}
        DELETE /api/lending/accounts/{account_id}
        POST /api/lending/cards
        GET  /api/lending/cards/{card_id}
        GET  /api/lending/cards/{card_id}/items
        PUT  /api/lending/cards/{card_id}/status
        PUT  /api/lending/cards/{card_id}/payment
        PUT  /api/lending/cards/{card_id}/extend
    """,
    MANAGERS: """
        GET  /api/users
        POST /api/users
        PUT  /api/users/{user_id}
        DELETE /api/users/{user_id}
        POST /api/users/{user_id}/reset-password
        GET  /api/sessions
        GET  /api/sessions/user/{user_id}
        GET  /api/inventory
        POST /api/inventory
        GET  /api/inventory/stats
        GET  /api/inventory/generate-batch-number
        GET  /api/inventory/{product_id}/sales
        PUT  /api/inventory/{product_id}
        DELETE /api/inventory/{product_id}
        POST /api/inventory/{product_id}/stock
        POST /api/print/labels
    """,
    ADMIN: """
        PUT  /api/settings
        PUT  /api/settings/profit-default
        GET  /api/printers
        POST /api/print/test
        GET  /api/payment-gateways
        GET  /api/payment-gateways/providers
        POST /api/payment-gateways
        PUT  /api/payment-gateways/{gateway_id}
        POST /api/payment-gateways/{gateway_id}/toggle
        DELETE /api/payment-gateways/{gateway_id}
        GET  /api/products/search-profit
        PUT  /api/products/{product_id}/profit
        PUT  /api/products/bulk-profit
        GET  /api/activity-logs
        GET  /api/activity-logs/export
        GET  /api/activity-logs/user/{user_id}
        GET  /api/activity-logs/user/{user_id}/pdf
        GET  /api/admin/export-db
        POST /api/admin/import-db
        GET  /api/admin/backup-db
        POST /api/admin/backup-db
        POST /api/admin/reset-db
        POST /api/admin/reset-products
        POST /api/admin/reset-sales
        GET  /api/admin/export-products
        GET  /api/admin/export-sales
        POST /api/admin/import-products
        POST /api/admin/import-sales
    """,
}
RULES = {
    tuple(line.split()): roles
    for roles, block in _GROUPS.items()
    for line in block.strip().splitlines()
}


def _hash(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def start_session(session, user) -> tuple[str, int]:
    """Create a session for a user who proved their password. Returns (token, session id)."""
    secret = secrets.token_urlsafe(32)
    row = UserSession(user_id=user.id, username=user.username, token_hash=_hash(secret))
    session.add(row)
    session.commit()
    session.refresh(row)
    return f"{row.id}.{secret}", row.id


def end_sessions(session, user_id: int, keep: int | None = None) -> None:
    """Sign a user out everywhere (except session `keep`). The caller commits."""
    for row in session.exec(
        select(UserSession).where(UserSession.user_id == user_id, UserSession.token_hash != None)  # noqa: E711
    ).all():
        if row.id != keep:
            row.token_hash = None
            session.add(row)


def _identify(request: Request) -> dict | None:
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    session_id, _, secret = token.strip().partition(".")
    if scheme.lower() != "bearer" or not secret or not (session_id.isascii() and session_id.isdigit()) or len(session_id) > 15:
        return None
    with get_session() as session:
        row = session.get(UserSession, int(session_id))
        if not row or not row.token_hash or row.logout_time:
            return None
        if not hmac.compare_digest(row.token_hash, _hash(secret)):
            return None
        if datetime.utcnow() - row.login_time > timedelta(hours=SESSION_HOURS):
            return None
        user = session.get(User, row.user_id)
        if not user or user.disabled:
            return None
        return {
            "id": user.id, "username": user.username, "role": user.role,
            "session_id": row.id, "is_first_login": user.is_first_login,
        }


def authorize(request: Request) -> None:
    """App-wide dependency: identify the caller and check the route's roles."""
    route = (request.method, request.scope["route"].path)
    caller = _identify(request)
    request.state.caller = caller
    if route in PUBLIC:
        return
    if caller is None:
        raise HTTPException(status_code=401, detail="Please sign in again")
    if caller["is_first_login"] and route not in BEFORE_PASSWORD_CHANGE:
        raise HTTPException(status_code=403, detail="Change your password first")
    if caller["role"] not in RULES.get(route, ()):
        raise HTTPException(status_code=403, detail="Your account is not allowed to do this")
