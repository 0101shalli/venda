import base64
import io
import json
import logging
import math
import mimetypes
import os
import random
import re
import shutil
import socket
import sys
import tempfile
import threading
import time
import urllib.request
import uuid
import webbrowser
from datetime import datetime, timedelta, timezone

try:
    import webview
except Exception:
    webview = None

import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Response, Query, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from passlib.context import CryptContext
from pydantic import BaseModel
from sqlalchemy.orm import object_session
from sqlmodel import delete, select, text
from starlette.exceptions import HTTPException as StarletteHTTPException

try:
    from .database import convert_venda2_db, create_db_and_tables, engine, get_session, is_venda2_db
    from .models import User, Product, Batch, InventoryTransaction, Sale, SaleItem, SystemSetting, UserSession, ActivityLog, StoreCredit, LendingAccount, BorrowCard, BorrowCardItem, PaymentGateway, PaymentTransaction, FinancialEntry
    from . import access, id_check, payments, print_text, validation
    from .utils import build_labels, build_receipt, qr_image, list_system_printers, print_receipt_with_timeout
except (ImportError, SystemError):
    from database import convert_venda2_db, create_db_and_tables, engine, get_session, is_venda2_db
    from models import User, Product, Batch, InventoryTransaction, Sale, SaleItem, SystemSetting, UserSession, ActivityLog, StoreCredit, LendingAccount, BorrowCard, BorrowCardItem, PaymentGateway, PaymentTransaction, FinancialEntry
    import access
    import id_check
    import payments
    import print_text
    import validation
    from utils import build_labels, build_receipt, qr_image, list_system_printers, print_receipt_with_timeout

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# access.authorize runs before every /api route (see the role lists in access.py).
app = FastAPI(title="General Store Inventory API", dependencies=[Depends(access.authorize)])
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:3000", "http://localhost:3000", "http://127.0.0.1:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def _get_static_dir() -> str:
    """Resolve the bundled frontend in source checkouts and PyInstaller builds."""
    if getattr(sys, "frozen", False):
        base = getattr(sys, "_MEIPASS", os.path.dirname(sys.executable))
        return os.path.join(base, "frontend", "dist")
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend", "dist"))


static_dir = _get_static_dir()

# Windows takes these from the registry, where other programs may have changed
# them; browsers refuse to run scripts sent as text/plain.
for _type, _extension in (("text/javascript", ".js"), ("text/css", ".css"), ("image/svg+xml", ".svg")):
    mimetypes.add_type(_type, _extension)




def get_database_path() -> str:
    return os.getenv("STORE_DB_PATH", os.getenv("APPDATA", os.path.expanduser("~")))


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    username: str
    role: str
    is_first_login: bool
    session_id: int | None = None
    token: str | None = None


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def _get_setting(session, key: str) -> str | None:
    row = session.exec(select(SystemSetting).where(SystemSetting.key == key)).first()
    return row.value if row else None


def _set_setting(session, key: str, value: str) -> None:
    row = session.exec(select(SystemSetting).where(SystemSetting.key == key)).first()
    if row:
        row.value = value
        session.add(row)
    else:
        session.add(SystemSetting(key=key, value=value))


def _logs_enabled(session) -> bool:
    return (_get_setting(session, "system_logs_enabled") or "true").lower() == "true"


def _request_actor(request: Request, session, fallback: str = "") -> tuple[str, int | None]:
    """Return (username, user_id) of the signed-in user, or of `fallback` when nobody is."""
    caller = getattr(request.state, "caller", None)
    if caller:
        return caller["username"], caller["id"]
    username = fallback
    if not username:
        return "", None
    user = session.exec(select(User).where(User.username == username)).first()
    if not user:
        return username, None
    return user.username, user.id


def log_activity(username: str, user_id: int | None, action: str, details: str = "") -> None:
    """Record an activity entry if system logs are enabled."""
    try:
        with get_session() as session:
            if not _logs_enabled(session):
                return
            session.add(ActivityLog(username=username or "system", user_id=user_id, action=action, details=details))
            session.commit()
    except Exception:
        pass


def _expiry_days(expiry_str: str, today=None) -> int | None:
    expiry_str = (expiry_str or "").strip()
    if not expiry_str:
        return None
    today = today or datetime.utcnow().date()
    try:
        return (datetime.strptime(expiry_str, "%Y-%m-%d").date() - today).days
    except (ValueError, TypeError):
        return None


def _expiry_state(expiry_str: str, today=None) -> tuple:
    """Return (is_expired, is_soon_expired, days_to_expiry) for an expiry string."""
    expiry_str = (expiry_str or "").strip()
    today = today or datetime.utcnow().date()
    days = _expiry_days(expiry_str, today)
    if days is not None:
        return days < 0, 0 <= days <= 7, days
    return bool(expiry_str and expiry_str < today.isoformat()), False, None


def _profit_percentage(cost_price: float, selling_price: float) -> float:
    """Markup on cost. Always derived from the prices so it can never disagree with them."""
    return round((selling_price - cost_price) / cost_price * 100, 2) if cost_price > 0 else 0.0


DEFAULT_LOW_STOCK_LEVEL = 10


def _stock_info(p: Product) -> dict:
    """The one definition of stock levels, used by the list, its filters and the totals.

    Units reserved by layaway cannot be sold, so they do not count.
    """
    available = p.current_stock - (p.on_hold or 0)
    low_level = p.min_stock_level if p.min_stock_level > 0 else DEFAULT_LOW_STOCK_LEVEL
    if available <= 0:
        status = "Out of Stock"
    elif available <= low_level:
        status = "Low Stock"
    else:
        status = "In Stock"
    return {
        "available_stock": available,
        "low_stock_level": low_level,
        "stock_status": status,
        "needs_restock": available <= max(0, p.reorder_point),
    }


def _product_to_dict(p: Product, session=None) -> dict:
    batch_info = {}
    if session is not None and p.batch_id:
        batch = session.get(Batch, p.batch_id)
        if batch:
            batch_info = {
                "batch_id": batch.id,
                "batch_number": batch.batch_number or "",
                "manufacturing_date": batch.manufacturing_date or "",
                "expiry_date": batch.expiry_date or "",
                "supplier_id": batch.supplier_id,
            }
    is_expired, is_soon_expired, days_to_expiry = _expiry_state(batch_info.get("expiry_date"))

    if p.is_batch_tracked:
        if is_expired:
            state = "expired"
        elif is_soon_expired:
            state = "soon_expired"
        else:
            state = None
    else:
        state = p.state

    return {
        "id": p.id,
        "barcode": p.barcode,
        "name": p.name,
        "description": p.description,
        "category": p.category,
        "cost_price": p.cost_price,
        "selling_price": p.selling_price,
        "profit_percentage": _profit_percentage(p.cost_price, p.selling_price),
        "current_stock": p.current_stock,
        **_stock_info(p),
        "on_hold": p.on_hold or 0,
        "min_stock_level": p.min_stock_level,
        "reorder_point": p.reorder_point,
        "supplier": p.supplier,
        "supplier_email": p.supplier_email,
        "supplier_phone": p.supplier_phone,
        "warehouse_location": p.warehouse_location,
        "is_batch_tracked": p.is_batch_tracked,
        "batch_id": batch_info.get("batch_id") or p.batch_id,
        "batch_number": batch_info.get("batch_number", ""),
        "manufacturing_date": batch_info.get("manufacturing_date", ""),
        "expiry_date": batch_info.get("expiry_date", ""),
        "is_expired": is_expired,
        "is_soon_expired": is_soon_expired,
        "days_to_expiry": days_to_expiry,
        "state": state,
        "supplier_id": batch_info.get("supplier_id"),
        "bargain_enabled": p.bargain_enabled,
        "min_selling_price": p.min_selling_price,
        "bargain_steps": [int(x) for x in (p.bargain_steps or "").split(",") if x.strip().isdigit()],
        "refundable": p.refundable,
        "credit_discount_percentage": p.credit_discount_percentage,
        "credit_duration_days": p.credit_duration_days,
        "bulk_enabled": p.bulk_enabled,
        "bulk_quantity": p.bulk_quantity,
        "bulk_price": p.bulk_price,
    }


INITIAL_ADMIN_PASSWORD = "admin123"


def _save_initial_password() -> None:
    """Write the first admin password to credentials/initial_password.txt, if not there yet."""
    # The packaged app unpacks its backend to a temporary folder, so it uses the data folder.
    base = os.path.dirname(engine.url.database if getattr(sys, "frozen", False) else os.path.abspath(__file__))
    path = os.path.join(base, "credentials", "initial_password.txt")
    try:
        os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
        # Readable by this user only; an existing file is left alone.
        with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as f:
            f.write(f"Username: admin\nPassword: {INITIAL_ADMIN_PASSWORD}\n\n"
                    "This password only works until it is changed at the first sign-in.\n")
    except FileExistsError:
        pass
    except OSError as exc:
        print(f"Could not save the initial password file: {exc}")


@app.on_event("startup")
def startup_event() -> None:
    create_db_and_tables()

    # Schema migration: add missing columns to product table
    with engine.connect() as conn:
        existing_cols = {row["name"] for row in conn.execute(text("PRAGMA table_info(product)")).mappings()}
        new_cols = {
            "profit_percentage": "REAL DEFAULT 0",
            "supplier_email": "TEXT",
            "supplier_phone": "TEXT",
            "is_batch_tracked": "BOOLEAN DEFAULT 0",
            "batch_id": "INTEGER",
            "bargain_enabled": "BOOLEAN DEFAULT 0",
            "min_selling_price": "REAL",
            "bargain_steps": "TEXT",
            "refundable": "BOOLEAN DEFAULT 0",
            "credit_discount_percentage": "REAL DEFAULT 0",
            "credit_duration_days": "INTEGER DEFAULT 0",
            "bulk_enabled": "BOOLEAN DEFAULT 0",
            "bulk_quantity": "INTEGER DEFAULT 0",
            "bulk_price": "REAL DEFAULT 0",
            "on_hold": "INTEGER DEFAULT 0",
            "state": "TEXT",
        }
        for col_name, col_def in new_cols.items():
            if col_name not in existing_cols:
                conn.execute(text(f"ALTER TABLE product ADD COLUMN {col_name} {col_def}"))
                conn.commit()

        # Normalize: state only applies to expired / soon_expired batch-tracked products
        conn.execute(
            text("UPDATE product SET state = NULL WHERE state = 'instock' OR state IS NULL AND is_batch_tracked = 0")
        )
        conn.commit()

    # Schema migration: add disabled column to user table
    with engine.connect() as conn:
        user_cols = {row["name"] for row in conn.execute(text("PRAGMA table_info(user)")).mappings()}
        if "disabled" not in user_cols:
            conn.execute(text("ALTER TABLE user ADD COLUMN disabled INTEGER DEFAULT 0"))
            conn.commit()

    # Schema migration: add the sign-in token to usersession table
    with engine.connect() as conn:
        us_cols = {row["name"] for row in conn.execute(text("PRAGMA table_info(usersession)")).mappings()}
        if "token_hash" not in us_cols:
            conn.execute(text("ALTER TABLE usersession ADD COLUMN token_hash TEXT"))
            conn.commit()

    # Schema migration: add bulk pricing columns to saleitem table
    with engine.connect() as conn:
        si_cols = {row["name"] for row in conn.execute(text("PRAGMA table_info(saleitem)")).mappings()}
        si_new = {
            "is_bulk": "BOOLEAN DEFAULT 0",
            "bulk_units": "INTEGER DEFAULT 0",
            "bulk_quantity": "INTEGER DEFAULT 0",
            "unit_cost": "REAL",
        }
        for col_name, col_def in si_new.items():
            if col_name not in si_cols:
                conn.execute(text(f"ALTER TABLE saleitem ADD COLUMN {col_name} {col_def}"))
                conn.commit()

    # Schema migration: add cancelled_at column to store_credit table
    with engine.connect() as conn:
        sc_cols = {row["name"] for row in conn.execute(text("PRAGMA table_info(store_credit)")).mappings()}
        if "cancelled_at" not in sc_cols:
            conn.execute(text("ALTER TABLE store_credit ADD COLUMN cancelled_at DATETIME"))
            conn.commit()

    # Schema migration: create lending tables
    with engine.connect() as conn:
        existing_tables = {row["name"] for row in conn.execute(text("SELECT name FROM sqlite_master WHERE type='table'")).mappings()}
        if "lending_account" not in existing_tables:
            conn.execute(text("""
                CREATE TABLE lending_account (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    barcode TEXT UNIQUE NOT NULL,
                    full_name TEXT NOT NULL,
                    sex TEXT,
                    date_of_birth TEXT,
                    place_of_birth TEXT,
                    address TEXT,
                    contact TEXT,
                    email TEXT,
                    max_lending_amount REAL DEFAULT 0,
                    government_id_number TEXT,
                    government_id_type TEXT,
                    id_front_image TEXT,
                    id_back_image TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """))
            conn.commit()
        if "borrow_card" not in existing_tables:
            conn.execute(text("""
                CREATE TABLE borrow_card (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    card_code TEXT UNIQUE NOT NULL,
                    lending_account_id INTEGER NOT NULL,
                    borrow_type TEXT DEFAULT 'sales_credit',
                    status TEXT DEFAULT 'pending',
                    total_amount REAL DEFAULT 0,
                    downpayment_percentage REAL DEFAULT 0,
                    downpayment_amount REAL DEFAULT 0,
                    amount_paid REAL DEFAULT 0,
                    late_fee REAL DEFAULT 0,
                    duration_type TEXT DEFAULT 'month',
                    duration_value INTEGER DEFAULT 1,
                    installment_interval TEXT DEFAULT 'none',
                    installment_value INTEGER DEFAULT 0,
                    installment_amount REAL DEFAULT 0,
                    total_installments INTEGER DEFAULT 0,
                    paid_installments INTEGER DEFAULT 0,
                    downpayment_paid BOOLEAN DEFAULT 0,
                    next_installment_date DATETIME,
                    late_fee_applied BOOLEAN DEFAULT 0,
                    cancelled_at DATETIME,
                    paid_at DATETIME,
                    start_date DATETIME,
                    end_date DATETIME,
                    payment_schedule TEXT,
                    sale_invoice TEXT,
                    created_by INTEGER,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (lending_account_id) REFERENCES lending_account(id),
                    FOREIGN KEY (created_by) REFERENCES user(id)
                )
            """))
            conn.commit()
        else:
            bc_cols = {row["name"] for row in conn.execute(text("PRAGMA table_info(borrow_card)")).mappings()}
            bc_new = {
                "installment_interval": "TEXT DEFAULT 'none'",
                "installment_value": "INTEGER DEFAULT 0",
                "installment_amount": "REAL DEFAULT 0",
                "total_installments": "INTEGER DEFAULT 0",
                "paid_installments": "INTEGER DEFAULT 0",
                "downpayment_paid": "BOOLEAN DEFAULT 0",
                "next_installment_date": "DATETIME",
                "late_fee_applied": "BOOLEAN DEFAULT 0",
                "cancelled_at": "DATETIME",
                "paid_at": "DATETIME",
                "sale_invoice": "TEXT",
            }
            for col_name, col_def in bc_new.items():
                if col_name not in bc_cols:
                    conn.execute(text(f"ALTER TABLE borrow_card ADD COLUMN {col_name} {col_def}"))
                    conn.commit()
        if "borrow_card_item" not in existing_tables:
            conn.execute(text("""
                CREATE TABLE borrow_card_item (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    borrow_card_id INTEGER NOT NULL,
                    product_id INTEGER NOT NULL,
                    product_barcode TEXT NOT NULL,
                    product_name TEXT NOT NULL,
                    quantity INTEGER DEFAULT 1,
                    unit_price REAL DEFAULT 0,
                    subtotal REAL DEFAULT 0,
                    FOREIGN KEY (borrow_card_id) REFERENCES borrow_card(id),
                    FOREIGN KEY (product_id) REFERENCES product(id)
                )
            """))
            conn.commit()

    with get_session() as session:
        admin = session.exec(select(User).where(User.username == "admin")).first()
        if not admin:
            admin = User(
                username="admin",
                password_hash=get_password_hash(INITIAL_ADMIN_PASSWORD),
                role="admin",
                is_first_login=True,
            )
            session.add(admin)
            session.commit()
        if admin.is_first_login:
            _save_initial_password()

        defaults = {
            "currency": "XAF",
            "default_profit_percentage": "0",
            "receipt_printing": "false",
            "card_button_disabled": "false",
            "store_name": "",
            "store_description": "",
            "store_id_number": "",
            "store_footer_text": print_text.DEFAULT_FOOTER,
            "store_logo": "",
            "store_contact1": "",
            "store_contact2": "",
            "store_email": "",
            "store_website": "",
            "store_location": "",
            "barcode_scanner_disabled": "false",
            "printer_type": "system",
            "printer_device": "",
            "bargain_enabled": "false",
            "system_logs_enabled": "true",
            "refund_feature_enabled": "false",
            "lending_enabled": "false",
            "cash_tendering_enabled": "false",
        }
        for key, value in defaults.items():
            existing = session.exec(select(SystemSetting).where(SystemSetting.key == key)).first()
            if not existing:
                session.add(SystemSetting(key=key, value=value))
            elif key == "currency" and existing.value in ("FCFA", "$", "USD"):
                existing.value = "XAF"
                session.add(existing)

        # Seed the supported mobile payment providers so they show up in the
        # settings overview; admins fill in credentials and enable the one to use.
        for provider_id in payments.PROVIDER_IDS:
            existing = session.exec(
                select(PaymentGateway).where(PaymentGateway.gateway_name == provider_id)
            ).first()
            if not existing:
                session.add(
                    PaymentGateway(
                        id=str(uuid.uuid4()),
                        gateway_name=provider_id,
                        is_active=False,
                        environment="sandbox",
                    )
                )
        session.commit()


@app.post("/api/login", response_model=LoginResponse)
def login(request: Request, request_body: LoginRequest, response: Response):
    with get_session() as session:
        user = session.exec(select(User).where(User.username == request_body.username)).first()
        if not user or not verify_password(request_body.password, user.password_hash):
            log_activity(request_body.username, None, "LOGIN", "Login failed: invalid credentials")
            raise HTTPException(status_code=401, detail="Invalid credentials")

        if user.disabled:
            log_activity(user.username, user.id, "LOGIN", "Login failed: account disabled")
            raise HTTPException(status_code=403, detail="Account is disabled")

        if user.is_first_login:
            log_activity(user.username, user.id, "LOGIN", "Login (first login)")
            response.status_code = 403
            # This token only opens the change-password route (see access.py).
            token, session_id = access.start_session(session, user)
            return {"username": user.username, "role": user.role, "is_first_login": True,
                    "session_id": session_id, "token": token}

        token, session_id = access.start_session(session, user)
        log_activity(user.username, user.id, "LOGIN", "User logged in")
        return {"username": user.username, "role": user.role, "is_first_login": False,
                "session_id": session_id, "token": token}


@app.get("/api/analytics")
def analytics(period: str = "historical"):
    period = period.lower()
    if period not in {"daily", "monthly", "yearly", "historical"}:
        raise HTTPException(status_code=400, detail="Invalid analytics period")

    if period == "historical":
        query = text(
            "SELECT invoice_number, total_amount, payment_method, timestamp FROM sale ORDER BY timestamp DESC LIMIT 200"
        )
    else:
        group_by = {
            "daily": "strftime('%Y-%m-%d', timestamp)",
            "monthly": "strftime('%Y-%m', timestamp)",
            "yearly": "strftime('%Y', timestamp)",
        }[period]
        query = text(
            f"SELECT {group_by} as period, COUNT(*) as sales_count, SUM(total_amount) as revenue "
            "FROM sale GROUP BY period ORDER BY period DESC"
        )

    with engine.connect() as conn:
        result = [dict(row) for row in conn.execute(query).mappings()]
    return {"period": period, "data": result}


@app.get("/api/analytics/detailed")
def analytics_detailed():
    with engine.connect() as conn:
        sales_rows = conn.execute(text(
            "SELECT strftime('%Y-%m-%d', timestamp) as date, SUM(total_amount) as revenue "
            "FROM sale GROUP BY date ORDER BY date"
        )).mappings()
        sales_changes = [{"date": r["date"], "revenue": float(r["revenue"] or 0)} for r in sales_rows]

        top_rows = conn.execute(text(
            "SELECT p.name, SUM(si.quantity) as quantity "
            "FROM saleitem si JOIN product p ON si.product_id = p.id "
            "GROUP BY p.name ORDER BY quantity DESC LIMIT 10"
        )).mappings()
        top_products = [{"name": r["name"], "quantity": r["quantity"]} for r in top_rows]

        peak_rows = conn.execute(text(
            "SELECT CAST(strftime('%H', timestamp) AS INTEGER) as hour, COUNT(*) as count "
            "FROM sale GROUP BY hour ORDER BY hour"
        )).mappings()
        daily_peak_hours = [{"hour": r["hour"], "count": r["count"]} for r in peak_rows]

        seasonal_rows = conn.execute(text(
            "SELECT strftime('%Y-%m', timestamp) as month, SUM(total_amount) as revenue "
            "FROM sale GROUP BY month ORDER BY month"
        )).mappings()
        seasonal_sales = [{"month": r["month"], "revenue": float(r["revenue"] or 0)} for r in seasonal_rows]

        inv_rows = conn.execute(text(
            "SELECT strftime('%Y-%m-%d', timestamp) as date, SUM(quantity_changed) as stock "
            "FROM inventorytransaction GROUP BY date ORDER BY date"
        )).mappings()
        daily_inventory = [{"date": r["date"], "stock": r["stock"]} for r in inv_rows]

        today_row = conn.execute(text(
            "SELECT COALESCE(SUM(total_amount), 0) as total FROM sale WHERE date(timestamp) = date('now', 'localtime')"
        )).mappings()
        today_revenue = float(today_row.first()["total"] or 0)

        inventory_value = float(conn.execute(text(
            "SELECT COALESCE(SUM(current_stock * cost_price), 0) FROM product"
        )).scalar() or 0)

    return {
        "sales_changes": sales_changes,
        "top_products": top_products,
        "daily_peak_hours": daily_peak_hours,
        "seasonal_sales": seasonal_sales,
        "daily_inventory": daily_inventory,
        "today_revenue": today_revenue,
        "inventory_value": inventory_value,
    }


class ChangePasswordRequest(BaseModel):
    password: str


@app.post("/api/logout")
def logout(request: Request):
    caller = request.state.caller
    with get_session() as db_session:
        user_session = db_session.get(UserSession, caller["session_id"])
        user_session.logout_time = datetime.utcnow()
        user_session.token_hash = None
        if user_session.login_time:
            delta = (user_session.logout_time - user_session.login_time).total_seconds()
            user_session.duration_seconds = round(delta, 2)
        db_session.add(user_session)
        db_session.commit()
    log_activity(caller["username"], caller["id"], "LOGOUT", "User logged out")
    return {"message": "Logged out"}


@app.get("/api/sessions")
def get_all_sessions():
    with get_session() as db:
        records = db.exec(select(UserSession).order_by(UserSession.login_time.desc())).all()
        return [
            {
                "id": s.id,
                "user_id": s.user_id,
                "username": s.username,
                "login_time": s.login_time.isoformat() if s.login_time else None,
                "logout_time": s.logout_time.isoformat() if s.logout_time else None,
                "duration_seconds": s.duration_seconds,
            }
            for s in records
        ]


@app.get("/api/sessions/user/{user_id}")
def get_user_sessions(user_id: int):
    with get_session() as db:
        records = db.exec(
            select(UserSession).where(UserSession.user_id == user_id).order_by(UserSession.login_time.desc())
        ).all()
        return [
            {
                "id": s.id,
                "user_id": s.user_id,
                "username": s.username,
                "login_time": s.login_time.isoformat() if s.login_time else None,
                "logout_time": s.logout_time.isoformat() if s.logout_time else None,
                "duration_seconds": s.duration_seconds,
            }
            for s in records
        ]


@app.post("/api/change-password")
def change_password(request: Request, request_body: ChangePasswordRequest):
    if not request_body.password or len(request_body.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    with get_session() as session:
        caller = request.state.caller
        user = session.get(User, caller["id"])
        user.password_hash = get_password_hash(request_body.password)
        user.is_first_login = False
        session.add(user)
        access.end_sessions(session, user.id, keep=caller["session_id"])
        session.commit()
        log_activity(user.username, user.id, "CHANGE_PASSWORD", "Password changed")
        return {"message": "Password updated successfully"}


# ---------------------------------------------------------------------------
# Settings endpoints
# ---------------------------------------------------------------------------

@app.get("/api/settings")
def get_settings(request: Request):
    with get_session() as session:
        if not request.state.caller:
            # The sign-in page only needs the shop's name and logo.
            return {key: _get_setting(session, key) or "" for key in ("store_name", "store_logo")}
        currency = _get_setting(session, "currency") or "XAF"
        receipt_printing = _get_setting(session, "receipt_printing") or "false"
        card_button_disabled = _get_setting(session, "card_button_disabled") or "false"
        store_name = _get_setting(session, "store_name") or ""
        store_description = _get_setting(session, "store_description") or ""
        store_id_number = _get_setting(session, "store_id_number") or ""
        store_footer_text = _get_setting(session, "store_footer_text") or ""
        store_logo = _get_setting(session, "store_logo") or ""
        store_contact1 = _get_setting(session, "store_contact1") or ""
        store_contact2 = _get_setting(session, "store_contact2") or ""
        store_email = _get_setting(session, "store_email") or ""
        store_website = _get_setting(session, "store_website") or ""
        store_location = _get_setting(session, "store_location") or ""
        barcode_scanner_disabled = _get_setting(session, "barcode_scanner_disabled") or "false"
        printer_type = _get_setting(session, "printer_type") or "system"
        printer_device = _get_setting(session, "printer_device") or ""
        bargain_enabled = _get_setting(session, "bargain_enabled") or "false"
        system_logs_enabled = _get_setting(session, "system_logs_enabled") or "true"
        refund_feature_enabled = _get_setting(session, "refund_feature_enabled") or "false"
        lending_enabled = _get_setting(session, "lending_enabled") or "false"
        cash_tendering_enabled = _get_setting(session, "cash_tendering_enabled") or "false"
    return {
        "currency": currency,
        "receipt_printing": receipt_printing,
        "card_button_disabled": card_button_disabled,
        "store_name": store_name,
        "store_description": store_description,
        "store_id_number": store_id_number,
        "store_footer_text": store_footer_text,
        "store_logo": store_logo,
        "store_contact1": store_contact1,
        "store_contact2": store_contact2,
        "store_email": store_email,
        "store_website": store_website,
        "store_location": store_location,
        "barcode_scanner_disabled": barcode_scanner_disabled,
        "printer_type": printer_type,
        "printer_device": printer_device,
        "bargain_enabled": bargain_enabled,
        "system_logs_enabled": system_logs_enabled,
        "refund_feature_enabled": refund_feature_enabled,
        "lending_enabled": lending_enabled,
        "cash_tendering_enabled": cash_tendering_enabled,
    }


@app.put("/api/settings")
def update_settings(request: Request, body: dict):
    for field, check, label in (
        ("store_email", validation.clean_email, "Store email"),
        ("store_contact1", validation.clean_phone, "Contact 1"),
        ("store_contact2", validation.clean_phone, "Contact 2"),
        ("store_website", validation.clean_website, "Store website"),
    ):
        if field in body:
            body[field] = check(body[field], label)
    for field, limit, label in (("store_description", 200, "Store description"), ("store_id_number", 50, "Shop ID number")):
        if field in body:
            body[field] = validation.clean_line(body[field], limit, label)
    if "store_footer_text" in body:
        body["store_footer_text"] = validation.clean_lines(body["store_footer_text"], 300, "Receipt footer text")
    if "printer_type" in body and body["printer_type"] not in PRINTER_TYPES:
        raise HTTPException(status_code=400, detail="Unknown printer type")
    with get_session() as session:
        if "printer_device" in body:
            printer_type = body.get("printer_type") or _get_setting(session, "printer_type") or "system"
            body["printer_device"] = validation.clean_printer_device(body["printer_device"], printer_type)
        if "currency" in body:
            _set_setting(session, "currency", str(body["currency"]))
        if "receipt_printing" in body:
            _set_setting(session, "receipt_printing", str(body["receipt_printing"]))
        if "card_button_disabled" in body:
            _set_setting(session, "card_button_disabled", str(body["card_button_disabled"]))
        if "store_name" in body:
            _set_setting(session, "store_name", str(body["store_name"]))
        for field in ("store_description", "store_id_number", "store_footer_text"):
            if field in body:
                _set_setting(session, field, body[field])
        if "store_logo" in body:
            _set_setting(session, "store_logo", str(body["store_logo"]))
        if "store_contact1" in body:
            _set_setting(session, "store_contact1", str(body["store_contact1"]))
        if "store_contact2" in body:
            _set_setting(session, "store_contact2", str(body["store_contact2"]))
        if "store_email" in body:
            _set_setting(session, "store_email", str(body["store_email"]))
        if "store_website" in body:
            _set_setting(session, "store_website", str(body["store_website"]))
        if "store_location" in body:
            _set_setting(session, "store_location", str(body["store_location"]))
        if "barcode_scanner_disabled" in body:
            _set_setting(session, "barcode_scanner_disabled", str(body["barcode_scanner_disabled"]))
        if "printer_type" in body:
            _set_setting(session, "printer_type", str(body["printer_type"]))
        if "printer_device" in body:
            _set_setting(session, "printer_device", str(body["printer_device"]))
        if "bargain_enabled" in body:
            _set_setting(session, "bargain_enabled", str(body["bargain_enabled"]))
        if "system_logs_enabled" in body:
            _set_setting(session, "system_logs_enabled", str(body["system_logs_enabled"]))
        if "refund_feature_enabled" in body:
            _set_setting(session, "refund_feature_enabled", str(body["refund_feature_enabled"]))
        if "lending_enabled" in body:
            _set_setting(session, "lending_enabled", str(body["lending_enabled"]))
        if "cash_tendering_enabled" in body:
            _set_setting(session, "cash_tendering_enabled", str(body["cash_tendering_enabled"]))
        session.commit()
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "UPDATE_SETTINGS", "Updated system settings: " + ", ".join(body.keys()))
    return {"message": "Settings updated"}


@app.get("/api/settings/profit-default")
def get_profit_default():
    with get_session() as session:
        val = _get_setting(session, "default_profit_percentage") or "0"
    return {"value": float(val)}


@app.put("/api/settings/profit-default")
def update_profit_default(request: Request, body: dict):
    with get_session() as session:
        _set_setting(session, "default_profit_percentage", str(validation.clean_number(body.get("value"), "Profit percentage")))
        session.commit()
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "UPDATE_SETTINGS", f"Updated default profit percentage to {body.get('value', 0)}%")
    return {"message": "Default profit percentage updated"}


# ---------------------------------------------------------------------------
# Mobile payment gateways
# ---------------------------------------------------------------------------

def _require_admin(request: Request, session) -> tuple[str, int]:
    """Payment credentials are admin-only. Returns (username, user_id)."""
    actor, actor_id = _request_actor(request, session)
    if actor_id is None:
        raise HTTPException(status_code=401, detail="Sign in to manage payment gateways")
    user = session.get(User, actor_id)
    if not user or user.role != "admin":
        raise HTTPException(status_code=403, detail="Only an administrator can manage payment gateways")
    if user.is_first_login:
        raise HTTPException(status_code=403, detail="Change your password before managing payment gateways")
    return actor, actor_id


def _gateway_public_dict(row: PaymentGateway) -> dict:
    """Safe representation: secrets are never returned, only a presence hint."""
    return {
        "id": row.id,
        "gateway_name": row.gateway_name,
        "provider_label": payments.PROVIDER_LABELS.get(row.gateway_name, row.gateway_name),
        "is_active": bool(row.is_active),
        "environment": row.environment or "sandbox",
        "api_user": row.api_user or "",
        "has_api_key": bool(row.api_key),
        "has_webhook_secret": bool(row.webhook_secret),
        "master_phone_number": row.master_phone_number or "",
        "bank_name": row.bank_name or "",
        "bank_account_number": row.bank_account_number or "",
        "base_url": row.base_url or "",
        "is_manual": row.gateway_name == "bank_transfer",
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def _gateway_webhook_url(request: Request, gateway_name: str) -> str:
    base = str(request.base_url).rstrip("/")
    return f"{base}/api/payments/webhook/{gateway_name}"


def _gateway_to_client_dict(row: PaymentGateway, request: Request) -> dict:
    payload = _gateway_public_dict(row)
    payload["webhook_endpoint"] = _gateway_webhook_url(request, row.gateway_name)
    return payload


@app.get("/api/payment-gateways/providers")
def list_payment_providers():
    return {
        "providers": [
            {"id": key, "label": label, "is_manual": key == "bank_transfer"}
            for key, label in payments.PROVIDER_LABELS.items()
        ]
    }


@app.get("/api/payment-gateways")
def list_payment_gateways(request: Request):
    with get_session() as session:
        _require_admin(request, session)
        rows = session.exec(select(PaymentGateway).order_by(PaymentGateway.gateway_name)).all()
        return {"gateways": [_gateway_to_client_dict(r, request) for r in rows]}


@app.get("/api/payment-gateways/active")
def list_active_payment_gateways():
    """Checkout-facing: non-secret details of every enabled gateway."""
    with get_session() as session:
        rows = session.exec(select(PaymentGateway).where(PaymentGateway.is_active == True)).all()  # noqa: E712
        return {
            "gateways": [
                {
                    "id": r.id,
                    "gateway_name": r.gateway_name,
                    "provider_label": payments.PROVIDER_LABELS.get(r.gateway_name, r.gateway_name),
                    "environment": r.environment or "sandbox",
                    "master_phone_number": r.master_phone_number or "",
                    "bank_name": r.bank_name or "",
                    "bank_account_number": r.bank_account_number or "",
                    "is_manual": r.gateway_name == "bank_transfer",
                    "is_ready": bool(r.api_user and r.api_key) or r.gateway_name == "bank_transfer",
                }
                for r in rows
            ]
        }


def _apply_gateway_payload(session, row: PaymentGateway, body: dict) -> None:
    """Apply a settings form submission. Blank secrets keep the stored value."""
    if "gateway_name" in body:
        name = str(body["gateway_name"]).strip().lower()
        if name not in payments.PROVIDER_IDS:
            raise HTTPException(status_code=400, detail=f"Unknown payment provider '{body['gateway_name']}'")
        clash = session.exec(
            select(PaymentGateway).where(PaymentGateway.gateway_name == name, PaymentGateway.id != row.id)
        ).first()
        if clash:
            raise HTTPException(status_code=400, detail="That payment provider is already configured")
        row.gateway_name = name

    if "is_active" in body:
        row.is_active = bool(body["is_active"])
    if "environment" in body:
        env = str(body["environment"]).strip().lower()
        if env not in ("sandbox", "live"):
            raise HTTPException(status_code=400, detail="Environment must be 'sandbox' or 'live'")
        row.environment = env

    if body.get("master_phone_number"):
        body["master_phone_number"] = validation.clean_phone(body["master_phone_number"], "Receiving phone number")
    if str(body.get("base_url") or "").strip() and not re.fullmatch(r"https?://[^\s/]+\S*", str(body["base_url"]).strip()):
        raise HTTPException(status_code=400, detail="Base URL must start with https:// or http://")
    for field in ("api_user", "base_url", "master_phone_number", "bank_name", "bank_account_number"):
        if field in body:
            value = str(body[field]).strip()
            setattr(row, field, value or None)

    for field, clear_field in (("api_key", "clear_api_key"), ("webhook_secret", "clear_webhook_secret")):
        if body.get(clear_field):
            setattr(row, field, None)
        elif body.get(field):
            setattr(row, field, payments.encrypt_secret(str(body[field])))

    row.updated_at = datetime.utcnow()
    session.add(row)


@app.post("/api/payment-gateways")
def create_payment_gateway(request: Request, body: dict):
    with get_session() as session:
        actor, actor_id = _require_admin(request, session)
        row = PaymentGateway(id=str(uuid.uuid4()), gateway_name="")
        _apply_gateway_payload(session, row, body)
        if not row.gateway_name:
            raise HTTPException(status_code=400, detail="Select a payment provider")
        session.add(row)
        session.commit()
        log_activity(actor, actor_id, "CREATE_PAYMENT_GATEWAY", f"Added payment provider {row.gateway_name}")
        return _gateway_to_client_dict(row, request)


@app.put("/api/payment-gateways/{gateway_id}")
def update_payment_gateway(request: Request, gateway_id: str, body: dict):
    with get_session() as session:
        actor, actor_id = _require_admin(request, session)
        row = session.get(PaymentGateway, gateway_id)
        if not row:
            raise HTTPException(status_code=404, detail="Payment gateway not found")
        _apply_gateway_payload(session, row, body)
        session.commit()
        log_activity(actor, actor_id, "UPDATE_PAYMENT_GATEWAY", f"Updated payment provider {row.gateway_name}")
        return _gateway_to_client_dict(row, request)


@app.post("/api/payment-gateways/{gateway_id}/toggle")
def toggle_payment_gateway(request: Request, gateway_id: str, body: dict):
    """Enable a gateway (disabling every other one) or disable it."""
    with get_session() as session:
        actor, actor_id = _require_admin(request, session)
        row = session.get(PaymentGateway, gateway_id)
        if not row:
            raise HTTPException(status_code=404, detail="Payment gateway not found")
        new_state = bool(body.get("is_active", not row.is_active))
        if new_state:
            for other in session.exec(select(PaymentGateway).where(PaymentGateway.id != row.id)).all():
                if other.is_active:
                    other.is_active = False
                    other.updated_at = datetime.utcnow()
                    session.add(other)
        row.is_active = new_state
        row.updated_at = datetime.utcnow()
        session.add(row)
        session.commit()
        state = "Enabled" if new_state else "Disabled"
        log_activity(actor, actor_id, "TOGGLE_PAYMENT_GATEWAY", f"{state} payment provider {row.gateway_name}")
        return _gateway_to_client_dict(row, request)


@app.delete("/api/payment-gateways/{gateway_id}")
def delete_payment_gateway(request: Request, gateway_id: str):
    with get_session() as session:
        actor, actor_id = _require_admin(request, session)
        row = session.get(PaymentGateway, gateway_id)
        if not row:
            raise HTTPException(status_code=404, detail="Payment gateway not found")
        name = row.gateway_name
        for txn in session.exec(select(PaymentTransaction).where(PaymentTransaction.gateway_id == gateway_id)).all():
            session.delete(txn)
        session.delete(row)
        session.commit()
        log_activity(actor, actor_id, "DELETE_PAYMENT_GATEWAY", f"Removed payment provider {name}")
    return {"message": "Payment gateway removed"}


# ---------------------------------------------------------------------------
# Mobile money checkout
# ---------------------------------------------------------------------------

def _pick_active_gateway(session) -> PaymentGateway:
    rows = session.exec(select(PaymentGateway).where(PaymentGateway.is_active == True)).all()  # noqa: E712
    if not rows:
        raise HTTPException(
            status_code=400,
            detail="No mobile payment provider is enabled. An administrator must enable one in "
                   "Settings > Mobile Payment Configurations.",
        )
    # Mobile money providers first; manual bank transfer only as a last resort.
    rows = sorted(rows, key=lambda r: (r.gateway_name == "bank_transfer", r.gateway_name or ""))
    for row in rows:
        if row.gateway_name == "bank_transfer" or (row.api_user and row.api_key):
            return row
    return rows[0]


def _payment_to_dict(p: PaymentTransaction, gateway: PaymentGateway | None = None) -> dict:
    name = gateway.gateway_name if gateway else None
    return {
        "id": p.id,
        "gateway_id": p.gateway_id,
        "gateway_name": name or "",
        "provider_label": payments.PROVIDER_LABELS.get(name or "", name or ""),
        "reference": p.reference,
        "provider_transaction_id": p.provider_transaction_id or "",
        "phone_number": p.phone_number,
        "operator": payments.detect_carrier(p.phone_number) or "",
        "amount": p.amount,
        "currency": p.currency,
        "status": p.status,
        "error_message": p.error_message or "",
        "attempt": p.attempt,
        "sale_id": p.sale_id,
        "requires_manual_confirmation": name == "bank_transfer",
        "bank_name": (gateway.bank_name or "") if gateway else "",
        "bank_account_number": (gateway.bank_account_number or "") if gateway else "",
    }


def _cart_total(session, items: list) -> float:
    """Cart value, mirroring the pricing used when the sale is finally recorded."""
    total = 0.0
    for item in items:
        product = session.get(Product, item.get("product_id"))
        if not product:
            raise HTTPException(status_code=404, detail=f"Product {item.get('product_id')} not found")
        qty = int(item.get("quantity", 0) or 0)
        if qty <= 0:
            raise HTTPException(status_code=400, detail="Invalid quantity in cart")
        unit_price = product.selling_price if item.get("unit_price") is None else item["unit_price"]
        total += round(float(unit_price), 2) * qty
    if total <= 0:
        raise HTTPException(status_code=400, detail="Sale total must be greater than zero")
    return round(total, 2)


def _send_to_provider(
    gateway: PaymentGateway,
    payment: PaymentTransaction,
    operator: str | None = None,
) -> None:
    """Hand the request to the gateway. Raises PaymentError on failure."""
    cfg = payments.GatewayConfig.from_row(gateway)
    result = payments.adapter_for(cfg.name).initiate(
        cfg,
        payment.phone_number,
        payment.amount,
        payment.reference,
        payment.currency,
        f"Payment {payment.reference}",
        operator=operator,
    )
    payment.provider_transaction_id = result["provider_transaction_id"]
    payment.status = "pending"
    payment.error_message = None
    payment.updated_at = datetime.utcnow()


def _payment_http_error(exc: payments.PaymentError, status_code: int = 402) -> HTTPException:
    return HTTPException(
        status_code=status_code,
        detail={"message": str(exc), "code": exc.code, "retryable": exc.retryable},
    )


def _normalize_phone_or_400(raw: str) -> str:
    try:
        return payments.normalize_phone(raw)
    except payments.PaymentError as exc:
        raise _payment_http_error(exc, status_code=400)


def _normalize_operator(raw: str | None) -> str | None:
    value = str(raw or "").strip().lower()
    if value in ("mtn", "mobile money"):
        return "MTN"
    if value in ("orange", "orange money"):
        return "Orange"
    return None


def _qr_data_url(text: str) -> str | None:
    """Render text (a payment link) as a PNG data URL for the checkout modal."""
    try:
        import qrcode
    except ImportError:
        return None
    try:
        image = qrcode.make(text)
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
    except Exception:
        return None


def _mark_payment_failed(payment_id: str, message: str) -> None:
    """Record a failure unless the payment already produced a sale."""
    with get_session() as session:
        payment = session.get(PaymentTransaction, payment_id)
        if not payment or payment.sale_id:
            return
        payment.status = "failed"
        payment.error_message = message[:500]
        payment.updated_at = datetime.utcnow()
        session.add(payment)
        session.commit()


def _finalize_momo_sale(request: Request, payment_id: str, cashier_username: str) -> dict:
    """Record the sale for a confirmed payment (payment_method = 'MoMo')."""
    with get_session() as session:
        payment = session.get(PaymentTransaction, payment_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment not found")
        if payment.sale_id:
            return {"id": payment.sale_id, "invoice_number": None, "message": "Sale already recorded"}
        items = json.loads(payment.cart_payload or "[]")
        username = cashier_username or payment.cashier_username or ""

    def attach(session, sale):
        payment = session.get(PaymentTransaction, payment_id)
        if not payment:
            return
        payment.sale_id = sale.id
        payment.status = "successful"
        payment.error_message = None
        payment.updated_at = datetime.utcnow()
        session.add(payment)

    return _record_sale(request, "MoMo", username, items, on_sale_created=attach)


@app.post("/api/payments/momo/initiate")
def initiate_momo_payment(request: Request, body: dict):
    items = body.get("items", [])
    if not items:
        raise HTTPException(status_code=400, detail="No items in the sale")
    msisdn = _normalize_phone_or_400(str(body.get("phone_number", "")).strip())
    operator = _normalize_operator(body.get("operator")) or payments.detect_carrier(msisdn)

    with get_session() as session:
        cashier_username = _request_actor(request, session)[0]
        gateway = _pick_active_gateway(session)
        payment = PaymentTransaction(
            gateway_id=gateway.id,
            reference=f"MOMO-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}",
            phone_number=msisdn,
            amount=_cart_total(session, items),
            currency=_get_setting(session, "currency") or "XAF",
            status="pending",
            attempt=1,
            cashier_username=cashier_username,
            cart_payload=json.dumps(items),
        )
        session.add(payment)
        session.commit()
        session.refresh(payment)

        actor, actor_id = _request_actor(request, session, cashier_username)
        log_activity(
            actor, actor_id, "INITIATE_MOMO_PAYMENT",
            f"MoMo payment {payment.reference} via {gateway.gateway_name} to {msisdn} for {payment.currency} {payment.amount}",
        )

        # Bank transfer settles offline: no provider call, the cashier confirms it.
        if payments.is_manual(payments.GatewayConfig.from_row(gateway)):
            session.commit()
            session.refresh(payment)
            return _payment_to_dict(payment, gateway)

        try:
            _send_to_provider(gateway, payment, operator)
        except payments.PaymentError as exc:
            payment.status = "failed"
            payment.error_message = str(exc)[:500]
            payment.updated_at = datetime.utcnow()
            session.add(payment)
            session.commit()
            raise _payment_http_error(exc)

        session.add(payment)
        session.commit()
        session.refresh(payment)
        return _payment_to_dict(payment, gateway)


@app.post("/api/payments/momo/qr")
def create_momo_qr_payment(request: Request, body: dict):
    """Create a hosted-checkout payment and return its QR code for scanning."""
    items = body.get("items", [])
    if not items:
        raise HTTPException(status_code=400, detail="No items in the sale")

    with get_session() as session:
        cashier_username = _request_actor(request, session)[0]
        gateway = _pick_active_gateway(session)
        cfg = payments.GatewayConfig.from_row(gateway)
        adapter = payments.adapter_for(cfg.name)
        label = payments.PROVIDER_LABELS.get(gateway.gateway_name, gateway.gateway_name)
        if payments.is_manual(cfg) or not getattr(adapter, "supports_payment_link", False):
            return {
                "qr_available": False,
                "reason": f"{label} does not support automatic QR payment links. Use the mobile money number below.",
                "gateway_name": gateway.gateway_name,
                "provider_label": label,
            }

        amount = _cart_total(session, items)
        currency = _get_setting(session, "currency") or "XAF"
        payment = PaymentTransaction(
            gateway_id=gateway.id,
            reference=f"QR-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}",
            phone_number="",
            amount=amount,
            currency=currency,
            status="pending",
            attempt=1,
            cashier_username=cashier_username,
            cart_payload=json.dumps(items),
        )
        session.add(payment)
        session.commit()
        session.refresh(payment)

        try:
            result = adapter.create_payment_link(
                cfg,
                payment.amount,
                payment.reference,
                payment.currency,
                f"Payment {payment.reference}",
            )
        except payments.PaymentError as exc:
            payment.status = "failed"
            payment.error_message = str(exc)[:500]
            payment.updated_at = datetime.utcnow()
            session.add(payment)
            session.commit()
            session.refresh(payment)
            return {
                "qr_available": False,
                "reason": str(exc),
                "payment": _payment_to_dict(payment, gateway),
                "gateway_name": gateway.gateway_name,
                "provider_label": label,
            }

        payment.provider_transaction_id = result.get("provider_transaction_id") or payment.reference
        payment.updated_at = datetime.utcnow()
        session.add(payment)
        session.commit()
        session.refresh(payment)

        actor, actor_id = _request_actor(request, session, cashier_username)
        log_activity(
            actor, actor_id, "CREATE_MOMO_QR_PAYMENT",
            f"MoMo QR payment {payment.reference} via {gateway.gateway_name} for {payment.currency} {payment.amount}",
        )

        payment_link = str(result["payment_link"])
        qr_data_url = _qr_data_url(payment_link)
        payload = _payment_to_dict(payment, gateway)
        payload.update({
            "qr_available": bool(qr_data_url),
            "qr_data_url": qr_data_url or "",
            "payment_link": payment_link,
            "reason": "" if qr_data_url else "The QR image could not be generated on this server.",
        })
        return payload


@app.post("/api/payments/momo/confirm")
def confirm_momo_payment(request: Request, body: dict):
    """Cashier-confirmed settlement, used by the manual bank transfer provider."""
    with get_session() as session:
        payment = session.get(PaymentTransaction, str(body.get("payment_id", "")))
        if not payment:
            raise HTTPException(status_code=404, detail="Payment not found")
        payment_id = payment.id
        sale_id = payment.sale_id
        if sale_id:
            return {"status": "successful", "payment_id": payment_id, "sale_id": sale_id}
        gateway = session.get(PaymentGateway, payment.gateway_id)
        if not gateway or gateway.gateway_name != "bank_transfer":
            raise HTTPException(status_code=400, detail="This payment cannot be confirmed manually")

    result = _finalize_momo_sale(request, payment_id, request.state.caller["username"])
    return {"status": "successful", "payment_id": payment_id, "sale": result}


@app.post("/api/payments/momo/{payment_id}/retry")
def retry_momo_payment(request: Request, payment_id: str, body: dict):
    """Start a fresh attempt for a failed payment using the same cart."""
    phone_number = str(body.get("phone_number", "")).strip()
    operator = _normalize_operator(body.get("operator"))

    with get_session() as session:
        payment = session.get(PaymentTransaction, payment_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment not found")
        if payment.sale_id or payment.status == "successful":
            raise HTTPException(status_code=400, detail="This payment already completed")
        gateway = session.get(PaymentGateway, payment.gateway_id)
        if not gateway:
            raise HTTPException(status_code=404, detail="The payment provider is no longer configured")
        if phone_number:
            payment.phone_number = _normalize_phone_or_400(phone_number)
        operator = operator or payments.detect_carrier(payment.phone_number)

        actor, actor_id = _request_actor(request, session, payment.cashier_username or "")
        attempt = payment.attempt + 1
        log_activity(actor, actor_id, "RETRY_MOMO_PAYMENT", f"Attempt {attempt} for {payment.reference}")

        payment.attempt = attempt
        payment.provider_transaction_id = None
        payment.status = "pending"
        payment.error_message = None
        payment.updated_at = datetime.utcnow()
        session.add(payment)
        session.commit()
        session.refresh(payment)

        try:
            _send_to_provider(gateway, payment, operator)
        except payments.PaymentError as exc:
            payment.status = "failed"
            payment.error_message = str(exc)[:500]
            payment.updated_at = datetime.utcnow()
            session.add(payment)
            session.commit()
            raise _payment_http_error(exc)

        session.add(payment)
        session.commit()
        session.refresh(payment)
        return _payment_to_dict(payment, gateway)


@app.get("/api/payments/momo/{payment_id}")
def get_momo_payment(request: Request, payment_id: str):
    """Poll the gateway and record the sale as soon as the payment succeeds."""
    with get_session() as session:
        payment = session.get(PaymentTransaction, payment_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment not found")
        gateway = session.get(PaymentGateway, payment.gateway_id)
        payload = _payment_to_dict(payment, gateway)
        if payment.status == "successful" or payment.sale_id:
            payload["sale_id"] = payment.sale_id
            return payload
        if gateway is None:
            raise HTTPException(status_code=404, detail="The payment provider is no longer configured")
        gateway_name = gateway.gateway_name
        cfg = payments.GatewayConfig.from_row(gateway)

    # Bank transfer is settled offline; the cashier confirms it on the client.
    if gateway_name == "bank_transfer":
        payload["status"] = "pending"
        return payload

    try:
        result = payments.adapter_for(cfg.name).status(cfg, payload["provider_transaction_id"])
    except payments.PaymentError as exc:
        # A status lookup failure is transient; keep polling so the cashier can retry.
        payload["status"] = "pending"
        payload["error_message"] = str(exc)
        return payload

    if result["status"] == "successful":
        try:
            sale_result = _finalize_momo_sale(request, payment_id, "")
        except HTTPException as exc:
            detail = exc.detail if isinstance(exc.detail, str) else "Could not record the sale"
            _mark_payment_failed(payment_id, str(detail))
            payload["status"] = "failed"
            payload["error_message"] = str(detail)
            return payload
        payload["status"] = "successful"
        payload["error_message"] = ""
        payload["sale"] = sale_result
        payload["sale_id"] = sale_result.get("id")
        return payload

    if result["status"] == "failed":
        message = (result.get("reason") or "The payment failed.")[:500]
        _mark_payment_failed(payment_id, message)
        payload["status"] = "failed"
        payload["error_message"] = message
        return payload

    payload["status"] = "pending"
    return payload


@app.post("/api/payments/webhook/{gateway_name}")
def payment_webhook(gateway_name: str, request: Request, body: dict):
    """Provider callbacks. Fapshi signs requests with the `x-wh-secret` header."""
    signature = (
        request.headers.get("x-wh-secret")
        or request.headers.get("x-webhook-secret")
        or request.headers.get("x-signature")
        or body.get("secret")
    )

    with get_session() as session:
        row = session.exec(
            select(PaymentGateway).where(PaymentGateway.gateway_name == gateway_name.strip().lower())
        ).first()
        if not row:
            raise HTTPException(status_code=404, detail="Unknown payment provider")
        cfg = payments.GatewayConfig.from_row(row)

    if not payments.verify_webhook_secret(cfg, signature):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")

    trans_id, status = payments.parse_webhook_status(body)
    if not trans_id or not status:
        return {"received": True, "matched": False}

    with get_session() as session:
        payment = session.exec(
            select(PaymentTransaction).where(PaymentTransaction.provider_transaction_id == trans_id)
        ).first()
        if not payment:
            return {"received": True, "matched": False}
        if payment.sale_id or payment.status == status:
            return {"received": True, "matched": True, "status": payment.status}
        if status == "failed":
            payment.status = "failed"
            payment.error_message = payments.error_message_from_payload(body, "The payment failed.")[:500]
            payment.updated_at = datetime.utcnow()
            session.add(payment)
            session.commit()
        log_activity("system", None, "PAYMENT_WEBHOOK", f"{gateway_name} reported {status} for {trans_id}")
    return {"received": True, "matched": True, "status": status}


# ---------------------------------------------------------------------------
# Profile endpoints
# ---------------------------------------------------------------------------

@app.get("/api/profile")
def get_profile(request: Request):
    with get_session() as session:
        user = session.get(User, request.state.caller["id"])
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        return {
            "id": user.id,
            "username": user.username,
            "role": user.role,
            "full_name": user.full_name or "",
            "email": user.email or "",
            "bio": user.bio or "",
            "profile_image": user.profile_image or "",
            "social_twitter": user.social_twitter or "",
            "social_facebook": user.social_facebook or "",
            "social_linkedin": user.social_linkedin or "",
            "social_instagram": user.social_instagram or "",
        }


@app.put("/api/profile")
def update_profile(request: Request, body: dict = None):
    if body is None:
        body = {}
    with get_session() as session:
        user = session.get(User, request.state.caller["id"])
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        for field, value in validation.clean_profile(body).items():
            setattr(user, field, value)
        session.add(user)
        session.commit()
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "UPDATE_PROFILE", f"Updated profile of '{user.username}'")
        return {"message": "Profile updated"}


# ---------------------------------------------------------------------------
# User management endpoints
# ---------------------------------------------------------------------------

@app.get("/api/users/has-manager1")
def has_manager1():
    with get_session() as session:
        manager1 = session.exec(select(User).where(User.role == "manager1")).first()
        return {"exists": manager1 is not None}

@app.get("/api/users")
def get_users():
    with get_session() as session:
        users = session.exec(select(User)).all()
        return [
            {
                "id": u.id,
                "username": u.username,
                "role": u.role,
                "is_first_login": u.is_first_login,
                "disabled": u.disabled,
                "full_name": u.full_name or "",
                "email": u.email or "",
                "bio": u.bio or "",
                "profile_image": u.profile_image or "",
                "social_twitter": u.social_twitter or "",
                "social_facebook": u.social_facebook or "",
                "social_linkedin": u.social_linkedin or "",
                "social_instagram": u.social_instagram or "",
            }
            for u in users
        ]


def _check_may_manage(request: Request, user: User | None = None, new_role: str | None = None) -> None:
    """Managers cannot touch administrator accounts or create new ones."""
    if request.state.caller["role"] != "admin" and "admin" in (user.role if user else None, new_role):
        raise HTTPException(status_code=403, detail="Only an administrator can manage administrator accounts")


@app.post("/api/users")
def create_user(request: Request, body: dict):
    username = body.get("username", "").strip()
    password = body.get("password", "")
    role = body.get("role", "cashier")

    if not username:
        raise HTTPException(status_code=400, detail="Username is required")
    if not re.fullmatch(r"[\w.-]{2,30}", username):
        raise HTTPException(status_code=400, detail="Username must be 2 to 30 letters, digits, dots, dashes or underscores")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    profile = validation.clean_profile(body)
    if role not in ("admin", "manager1", "manager2", "cashier"):
        raise HTTPException(status_code=400, detail="Invalid role")
    _check_may_manage(request, new_role=role)

    with get_session() as session:
        existing = session.exec(select(User).where(User.username == username)).first()
        if existing:
            raise HTTPException(status_code=400, detail="Username already exists")

        # Enforce role limits
        if role == "admin":
            admin_count = len([u for u in session.exec(select(User)).all() if u.role == "admin"])
            if admin_count >= 2:
                raise HTTPException(status_code=400, detail="Maximum 2 administrators allowed")
        elif role == "manager1":
            m1_count = len([u for u in session.exec(select(User)).all() if u.role == "manager1"])
            if m1_count >= 1:
                raise HTTPException(status_code=400, detail="Only 1 Manager1 is allowed")

        user = User(
            username=username,
            password_hash=get_password_hash(password),
            role=role,
            is_first_login=False,
            **profile,
        )
        session.add(user)
        session.commit()
        session.refresh(user)
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "CREATE_USER", f"Created user '{user.username}' (role: {user.role})")
        return {
            "id": user.id, "username": user.username, "role": user.role,
            "message": "User created successfully",
        }


@app.put("/api/users/{user_id}")
def update_user(request: Request, user_id: int, body: dict):
    with get_session() as session:
        user = session.exec(select(User).where(User.id == user_id)).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        _check_may_manage(request, user, body.get("role"))
        if user.id == request.state.caller["id"] and body.get("role", user.role) != user.role:
            raise HTTPException(status_code=400, detail="You cannot change your own role")
        if body.get("password") and len(str(body["password"])) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

        # Prevent disabling the admin user
        if user.username == "admin" and body.get("disabled"):
            raise HTTPException(status_code=400, detail="Cannot disable the main administrator account")

        for field, value in validation.clean_profile(body).items():
            setattr(user, field, value)
        if "role" in body:
            new_role = body["role"]
            if new_role not in ("admin", "manager1", "manager2", "cashier"):
                raise HTTPException(status_code=400, detail="Invalid role")
            # Enforce role limits on role change
            if new_role == "admin" and user.role != "admin":
                admin_count = len([u for u in session.exec(select(User)).all() if u.role == "admin"])
                if admin_count >= 2:
                    raise HTTPException(status_code=400, detail="Maximum 2 administrators allowed")
            elif new_role == "manager1" and user.role != "manager1":
                m1_count = len([u for u in session.exec(select(User)).all() if u.role == "manager1"])
                if m1_count >= 1:
                    raise HTTPException(status_code=400, detail="Only 1 Manager1 is allowed")
            user.role = new_role
        if "disabled" in body:
            user.disabled = bool(body["disabled"])
        if body.get("password"):
            user.password_hash = get_password_hash(str(body["password"]))
            access.end_sessions(session, user.id, keep=request.state.caller["session_id"])

        session.add(user)
        session.commit()
        actor, actor_id = _request_actor(request, session)
        details = f"Updated user '{user.username}'"
        if "role" in body:
            details += f" (role: {user.role})"
        if "disabled" in body:
            details += f" (disabled: {user.disabled})"
        log_activity(actor, actor_id, "UPDATE_USER", details)
        return {"message": "User updated successfully"}


@app.delete("/api/users/{user_id}")
def delete_user(request: Request, user_id: int):
    with get_session() as session:
        user = session.exec(select(User).where(User.id == user_id)).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        _check_may_manage(request, user)
        if user.username == "admin" or user.id == request.state.caller["id"]:
            raise HTTPException(status_code=400, detail="This account cannot be deleted")
        # Sales and stock movements must keep pointing to the person who made them.
        for model, column in ((Sale, Sale.cashier_id), (InventoryTransaction, InventoryTransaction.user_id)):
            if session.exec(select(model.id).where(column == user.id)).first():
                raise HTTPException(status_code=400, detail="This user has recorded sales or stock changes. Disable the account instead")
        # SQLite reuses freed ids, so nothing may be left pointing to this one.
        session.exec(delete(UserSession).where(UserSession.user_id == user.id))
        session.execute(text("UPDATE activitylog SET user_id = NULL WHERE user_id = :id"), {"id": user.id})
        session.delete(user)
        session.commit()
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "DELETE_USER", f"Deleted user '{user.username}'")
        return {"message": "User deleted successfully"}


@app.post("/api/users/{user_id}/reset-password")
def reset_user_password(request: Request, user_id: int, body: dict):
    password = body.get("password", "")
    if not password or len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    with get_session() as session:
        user = session.exec(select(User).where(User.id == user_id)).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        _check_may_manage(request, user)
        user.password_hash = get_password_hash(password)
        user.is_first_login = False
        session.add(user)
        access.end_sessions(session, user.id, keep=request.state.caller["session_id"])
        session.commit()
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "RESET_PASSWORD", f"Reset password for '{user.username}'")
        return {"message": "Password reset successfully"}


# ---------------------------------------------------------------------------
# Sales endpoints
# ---------------------------------------------------------------------------

@app.get("/api/sales")
def get_sales():
    with get_session() as session:
        sales = session.exec(select(Sale).order_by(Sale.timestamp.desc())).all()
        result = []
        for sale in sales:
            user = session.get(User, sale.cashier_id)
            items = session.exec(select(SaleItem).where(SaleItem.sale_id == sale.id)).all()
            sale_items = []
            for item in items:
                product = session.get(Product, item.product_id)
                expiry_date = ""
                if product and product.is_batch_tracked and product.batch_id:
                    batch = session.get(Batch, product.batch_id)
                    if batch and batch.expiry_date:
                        expiry_date = batch.expiry_date
                is_refunded = session.exec(
                    select(StoreCredit).where(StoreCredit.sale_item_id == item.id)
                ).first() is not None
                sale_items.append({
                    "sale_item_id": item.id,
                    "product_id": item.product_id,
                    "sku": product.barcode if product else "",
                    "name": product.name if product else "",
                    "description": product.description if product else "",
                    "category": product.category if product else "",
                    "unit_price": item.unit_price,
                    "quantity": item.quantity,
                    "total_price": item.unit_price * item.quantity,
                    "refundable": bool(product.refundable) if product else False,
                    "credit_discount_percentage": product.credit_discount_percentage if product else 0,
                    "credit_duration_days": product.credit_duration_days if product else 0,
                    "expiry_date": expiry_date,
                    "is_bulk": bool(item.is_bulk),
                    "bulk_units": item.bulk_units,
                    "bulk_quantity": item.bulk_quantity,
                    "is_refunded": is_refunded,
                })
            result.append({
                "id": sale.id,
                "invoice_number": sale.invoice_number,
                "timestamp": sale.timestamp.isoformat() if sale.timestamp else "",
                "cashier_id": sale.cashier_id,
                "cashier_name": user.username if user else "",
                "payment_method": sale.payment_method,
                "total_amount": sale.total_amount,
                "items": sale_items,
            })
        return result


def _print_receipt(receipt: dict, lang: str, printer: tuple[str, str] | None = None) -> None:
    """Print a receipt with the store's branding; raises HTTP 503 if it fails.

    `printer` is (type, device); the printer saved in Settings when left out.
    """
    with get_session() as session:
        def setting(key: str) -> str:
            return (_get_setting(session, key) or "").strip()

        store = {
            "name": setting("store_name") or print_text.TEXT[lang]["store"].upper(),
            "identity": print_text.identity_lines(setting("store_description"), setting("store_id_number"), lang),
            "logo": setting("store_logo"),
            "contacts": [
                v for v in (
                    setting("store_location"),
                    " / ".join(c for c in (setting("store_contact1"), setting("store_contact2")) if c),
                    setting("store_email"),
                    setting("store_website"),
                ) if v
            ],
            "footer": setting("store_footer_text") if receipt.get("store_footer", True) else "",
        }
        printer_type, printer_device = printer or (setting("printer_type") or "system", setting("printer_device"))

    # Printing takes seconds, so the database session is closed by now.
    receipt = {**receipt, "invoice_label": print_text.TEXT[lang]["invoice"]}
    result = print_receipt_with_timeout(build_receipt(store, receipt), printer_type, printer_device)
    if not result["success"]:
        raise HTTPException(status_code=503, detail=result["error"])


@app.get("/api/printers")
def get_printers():
    return {"printers": list_system_printers()}


class LabelRequestItem(BaseModel):
    product_id: int
    copies: int = 1


class LabelPrintRequest(BaseModel):
    items: list[LabelRequestItem]
    cut_each: bool = True


@app.post("/api/print/labels")
def print_labels(request: Request, body: LabelPrintRequest):
    """Print product labels on the POS printer."""
    lang = print_text.request_language(request)
    if not body.items:
        raise HTTPException(status_code=400, detail="Select at least one product")
    if any(i.copies < 1 for i in body.items):
        raise HTTPException(status_code=400, detail="Copies must be at least 1")
    count = sum(i.copies for i in body.items)
    if count > 300:
        raise HTTPException(status_code=400, detail="Print at most 300 labels at a time")
    with get_session() as session:
        currency = _get_setting(session, "currency") or "XAF"
        labels = []
        for item in body.items:
            product = session.get(Product, item.product_id)
            if not product:
                raise HTTPException(status_code=404, detail="Product not found")
            if len(product.barcode) > 23 or not product.barcode.isascii():
                raise HTTPException(status_code=400, detail=f"The barcode of {product.name} cannot be printed (23 plain characters at most)")
            labels.append({
                "name": product.name,
                "barcode": product.barcode,
                "price": f"{currency} {print_text.money(product.selling_price, lang)}",
                "copies": item.copies,
            })
        store_name = _get_setting(session, "store_name") or ""
        printer_type = _get_setting(session, "printer_type") or "system"
        printer_device = _get_setting(session, "printer_device") or ""
    result = print_receipt_with_timeout(
        build_labels(store_name, labels, body.cut_each), printer_type, printer_device, wait=25 + count,
    )
    if not result["success"]:
        raise HTTPException(status_code=503, detail=result["error"])
    return {"message": "Labels printed", "count": count}


class ReceiptItem(BaseModel):
    name: str
    detail: str = ""
    total: str = ""


class ReceiptPrintRequest(BaseModel):
    title: str = ""
    invoice: str = ""  # printed first, and as a QR code
    info: list[tuple[str, str]] = []
    items: list[ReceiptItem] = []
    totals: list[tuple[str, str]] = []
    barcode: str = ""
    footer: str = ""
    store_footer: bool = True  # add the footer text of Settings


@app.post("/api/print/receipt")
def print_receipt(request: Request, body: ReceiptPrintRequest):
    _print_receipt(body.dict(), print_text.request_language(request))
    return {"message": "Receipt printed"}


@app.get("/api/invoice-qr")
def invoice_qr(number: str = Query(min_length=1, max_length=64)):
    """QR code of an invoice number, for receipts shown on screen."""
    image = io.BytesIO()
    qr_image(number, 4).save(image, "PNG")
    return {"image": "data:image/png;base64," + base64.b64encode(image.getvalue()).decode()}


PRINTER_TYPES = ("system", "cups", "file", "network", "usb", "serial", "dummy")


class PrinterTestRequest(BaseModel):
    printer_type: str = "system"
    printer_device: str = ""


@app.post("/api/print/test")
def print_test_page(request: Request, body: PrinterTestRequest):
    """Print a test page on the given printer, so it can be tried before saving."""
    if body.printer_type not in PRINTER_TYPES:
        raise HTTPException(status_code=400, detail="Unknown printer type")
    device = validation.clean_printer_device(body.printer_device, body.printer_type)
    lang = print_text.request_language(request)
    t, money = print_text.TEXT[lang], print_text.money
    _print_receipt({
        "title": t["test_title"],
        "invoice": "INV-0000000000000",
        "info": [
            [t["date"], print_text.date_time(datetime.now(), lang)],
            [t["printer"], device or t["default"]],
            [t["user"], request.state.caller["username"]],
        ],
        "items": [{"name": t["test_item"], "detail": f"2 x {money(500, lang)}", "total": money(1000, lang)}],
        "totals": [[t["total"], money(1000, lang)]],
        "barcode": "7501234567893",
        "footer": t["test_footer"],
    }, lang, (body.printer_type, device))
    return {"message": "Test page printed"}


@app.post("/api/sales/{sale_id}/receipt")
def print_sale_receipt(request: Request, sale_id: int):
    """Print a new sale's receipt, if automatic receipts are enabled.

    Separate from recording the sale so a slow printer never delays checkout.
    """
    lang = print_text.request_language(request)
    t, money = print_text.TEXT[lang], print_text.money
    with get_session() as session:
        if (_get_setting(session, "receipt_printing") or "false") != "true":
            return {"printed": False}
        sale = session.get(Sale, sale_id)
        if not sale:
            raise HTTPException(status_code=404, detail="Sale not found")
        cashier = session.get(User, sale.cashier_id)
        currency = _get_setting(session, "currency") or "XAF"
        items = []
        for item in session.exec(select(SaleItem).where(SaleItem.sale_id == sale.id)).all():
            product = session.get(Product, item.product_id)
            name = product.name if product else t["item"]
            quantity, price = item.quantity, item.unit_price
            if item.is_bulk and item.bulk_units and item.bulk_quantity:
                name, quantity = f"{name} ({t['bulk']})", item.bulk_units
                price = round(item.unit_price * item.bulk_quantity, 2)
                # unit_price was rounded when stored; prefer the exact pack price.
                if product and abs(product.bulk_price - price) <= 0.01 * item.bulk_quantity:
                    price = product.bulk_price
            items.append({
                "name": name,
                "detail": f"{quantity} x {money(price, lang)}",
                "total": money(quantity * price, lang),
            })
        # Timestamps are stored in UTC; the customer expects local time.
        local_time = sale.timestamp.replace(tzinfo=timezone.utc).astimezone()
        receipt = {
            "invoice": sale.invoice_number,
            "info": [
                [t["date"], print_text.date_time(local_time, lang)],
                [t["cashier"], cashier.username if cashier else t["none"]],
                [t["payment"], print_text.payment(sale.payment_method, lang)],
            ],
            "items": items,
            "totals": [[t["total"], f"{currency} {money(sale.total_amount, lang)}"]],
            "footer": t["thanks"],
        }
    _print_receipt(receipt, lang)
    return {"printed": True}


def _record_sale(
    request: Request,
    payment_method: str,
    cashier_username: str,
    items: list,
    on_sale_created=None,
) -> dict:
    """Create a sale and decrement stock.

    Shared by POST /api/sales and the mobile money flow, which records the sale
    only once the gateway confirms the payment. `on_sale_created(session, sale)`
    runs inside the same transaction right after the sale is committed.
    """
    if not items:
        raise HTTPException(status_code=400, detail="No items in the sale")

    with get_session() as session:
        # Find the actual cashier
        cashier = None
        if cashier_username:
            cashier = session.exec(select(User).where(User.username == cashier_username)).first()
        if not cashier:
            cashier = session.exec(select(User)).first()
        cashier_id = cashier.id if cashier else 1

        total = 0.0
        sale_items = []
        item_details = []
        for item in items:
            product = session.get(Product, item["product_id"])
            if not product:
                raise HTTPException(status_code=404, detail=f"Product {item['product_id']} not found")
            qty = item["quantity"]
            if product.is_batch_tracked and product.batch_id:
                batch = session.get(Batch, product.batch_id)
                if batch and _expiry_state(batch.expiry_date)[0]:
                    raise HTTPException(status_code=400, detail=f"{product.name} has expired and cannot be sold")
            available_stock = product.current_stock - (product.on_hold or 0)
            if available_stock < qty:
                raise HTTPException(status_code=400, detail=f"Insufficient stock for {product.name}")

            unit_price = product.selling_price
            bargain_type = item.get("bargain_type")

            # --- Bulk pricing ---
            # Bulk applies only when the quantity is an exact multiple of the
            # configured bulk quantity (e.g. 10, 20, 30... for bulk_quantity=10).
            # bulk_price is the price per BULK PACK (e.g. a case of 10 = 80), so
            # the line subtotal is bulk_price x number of packs. Non-multiples
            # always use the normal selling price.
            bulk_units = 0
            is_bulk = False
            bulk_qty = int(product.bulk_quantity or 0)
            bulk_price_per_unit = None
            bulk_line_total = None
            if product.bulk_enabled and bulk_qty > 0 and qty >= bulk_qty and qty % bulk_qty == 0:
                is_bulk = True
                bulk_units = int(qty // bulk_qty)
                bulk_price_per_unit = round(float(product.bulk_price or 0) / bulk_qty, 2)
                bulk_line_total = round(float(product.bulk_price or 0) * bulk_units, 2)
                if product.bulk_price is None or product.bulk_price <= 0:
                    is_bulk = False
                    bulk_units = 0
                    bulk_price_per_unit = None
                    bulk_line_total = None

            if "unit_price" in item and item.get("unit_price") is not None:
                unit_price = round(float(item["unit_price"]), 2)

                # Bargain validation (a price different from the default selling price)
                if round(unit_price, 2) != round(product.selling_price, 2):
                    if (_get_setting(session, "bargain_enabled") or "false") != "true":
                        raise HTTPException(status_code=400, detail="Bargain feature is disabled in system settings")
                    if not product.bargain_enabled:
                        raise HTTPException(status_code=400, detail=f"Bargain is not enabled for {product.name}")
                    if unit_price > product.selling_price:
                        raise HTTPException(status_code=400, detail="Bargain price cannot exceed the selling price")

                    if bargain_type == "manual":
                        if cashier is None or cashier.role not in ("admin", "manager1", "manager2"):
                            raise HTTPException(status_code=403, detail="Manual bargain requires manager privileges")
                        floor = product.cost_price
                    else:
                        floor = round(product.cost_price * 1.15, 2)

                    if product.min_selling_price is not None:
                        floor = max(floor, product.min_selling_price)

                    if unit_price < floor:
                        raise HTTPException(
                            status_code=400,
                            detail=f"Bargain price for {product.name} cannot be below {floor}",
                        )
                # A manual unit_price overrides bulk pricing entirely.
                is_bulk = False
                bulk_units = 0
                bulk_price_per_unit = None
                bulk_line_total = None
            elif is_bulk and bulk_price_per_unit is not None:
                unit_price = bulk_price_per_unit

            product.current_stock -= qty
            session.add(product)
            if is_bulk and bulk_line_total is not None:
                line_total = bulk_line_total
            else:
                line_total = unit_price * qty
            total += line_total
            sale_items.append({
                "product_id": product.id,
                "quantity": qty,
                "unit_price": unit_price,
                "unit_cost": product.cost_price,
                "is_bulk": is_bulk,
                "bulk_units": bulk_units,
                "bulk_quantity": bulk_qty if is_bulk else 0,
            })
            item_details.append({
                "name": product.name,
                "qty": qty,
                "price": unit_price,
                "line_total": line_total,
                "is_bulk": is_bulk,
                "bulk_units": bulk_units,
                "bulk_pack_price": (round(float(product.bulk_price or 0), 2) if is_bulk else None),
                "bulk_quantity": bulk_qty if is_bulk else 0,
            })

            # Record inventory transaction
            txn = InventoryTransaction(
                product_id=product.id,
                quantity_changed=-qty,
                type="sale",
                user_id=cashier_id,
            )
            session.add(txn)

        invoice = f"INV-{int(datetime.utcnow().timestamp() * 1000)}"
        currency = _get_setting(session, "currency") or "XAF"
        sale = Sale(
            invoice_number=invoice,
            total_amount=total,
            payment_method=payment_method,
            cashier_id=cashier_id,
        )
        session.add(sale)
        session.commit()
        session.refresh(sale)

        for si in sale_items:
            session.add(SaleItem(sale_id=sale.id, product_id=si["product_id"],
                                 quantity=si["quantity"], unit_price=si["unit_price"],
                                 unit_cost=si["unit_cost"],
                                 is_bulk=si.get("is_bulk", False),
                                 bulk_units=si.get("bulk_units", 0),
                                 bulk_quantity=si.get("bulk_quantity", 0)))
        session.commit()

        actor, actor_id = _request_actor(request, session, cashier.username if cashier else "")
        item_summary = ", ".join(f"{d['name']} x{d['qty']}" for d in item_details)
        log_activity(
            actor, actor_id, "CREATE_SALE",
            f"Sale {invoice} ({payment_method}) totaling {currency} {total:.2f}: {item_summary}",
        )

        if on_sale_created is not None:
            on_sale_created(session, sale)

        return {
            "id": sale.id,
            "invoice_number": invoice,
            "total_amount": total,
            "message": "Sale completed",
        }


@app.post("/api/sales")
def create_sale(request: Request, body: dict):
    return _record_sale(
        request,
        body.get("payment_method", "Cash"),
        request.state.caller["username"],
        body.get("items", []),
    )


# ---------------------------------------------------------------------------
# Refund / Store credit endpoints
# ---------------------------------------------------------------------------

def _credit_to_dict(c: StoreCredit) -> dict:
    today = datetime.utcnow().date().isoformat()
    status = c.status
    is_expired = c.status == "unclaimed" and bool(c.expiry_date) and c.expiry_date < today
    if is_expired:
        status = "unavailable"
    session = object_session(c)
    sale = session.get(Sale, c.sale_id) if session and c.sale_id else None
    return {
        "id": c.id,
        "sale_invoice": sale.invoice_number if sale else None,
        "credit_code": c.credit_code,
        "product_id": c.product_id,
        "product_barcode": c.product_barcode,
        "product_name": c.product_name,
        "sale_id": c.sale_id,
        "sale_item_id": c.sale_item_id,
        "quantity": c.quantity,
        "unit_price": c.unit_price,
        "discount_percentage": c.discount_percentage,
        "amount": c.amount,
        "client_name": c.client_name,
        "client_age": c.client_age,
        "client_address": c.client_address,
        "expiry_date": c.expiry_date,
        "status": status,
        "claimed_amount": c.claimed_amount,
        "claimed_at": c.claimed_at.isoformat() if c.claimed_at else None,
        "cancelled_at": c.cancelled_at.isoformat() if c.cancelled_at else None,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


def _make_unique_credit_code(session, credit_code: str = "") -> str:
    candidate = credit_code.strip()
    if not candidate:
        candidate = generate_barcode()
    existing = session.exec(select(StoreCredit).where(StoreCredit.credit_code == candidate)).first()
    if existing:
        candidate = ""
    if candidate:
        return candidate
    for _ in range(20):
        candidate = generate_barcode()
        existing = session.exec(select(StoreCredit).where(StoreCredit.credit_code == candidate)).first()
        if not existing:
            return candidate
    raise HTTPException(status_code=500, detail="Unable to generate a unique credit barcode")


@app.post("/api/refunds")
def create_refund(request: Request, body: dict):
    with get_session() as session:
        if (_get_setting(session, "refund_feature_enabled") or "false").lower() != "true":
            raise HTTPException(status_code=400, detail="Refund feature is disabled in system settings")

        sale_id = body.get("sale_id")
        sale_item_id = body.get("sale_item_id")
        product_id = body.get("product_id")
        quantity = int(body.get("quantity") or 0)
        client_name = validation.clean_name(body.get("client_name"), "Client name")
        client_age = validation.clean_text(body.get("client_age"))
        if client_age:
            client_age = str(validation.clean_number(client_age, "Age", minimum=1, maximum=120, whole=True))
        client_address = (body.get("client_address") or "").strip()
        credit_code = (body.get("credit_code") or "").strip()

        if quantity <= 0:
            raise HTTPException(status_code=400, detail="Refund quantity must be at least 1")
        if not client_name:
            raise HTTPException(status_code=400, detail="Client name is required")

        sale_item = session.get(SaleItem, sale_item_id) if sale_item_id else None
        if not sale_item:
            raise HTTPException(status_code=404, detail="Sale item not found")
        if quantity > sale_item.quantity:
            raise HTTPException(status_code=400, detail=f"Refund quantity cannot exceed the sold quantity ({sale_item.quantity})")

        # An item can be refunded in several parts, so count all of them.
        already_refunded = sum(session.exec(
            select(StoreCredit.quantity).where(StoreCredit.sale_item_id == sale_item.id)
        ).all())
        if already_refunded:
            remaining = sale_item.quantity - already_refunded
            if remaining <= 0:
                raise HTTPException(status_code=400, detail="This item has already been fully refunded")
            if quantity > remaining:
                raise HTTPException(status_code=400, detail=f"Only {remaining} item(s) remain refundable")

        product = session.get(Product, product_id or sale_item.product_id)
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")
        if not product.refundable:
            raise HTTPException(status_code=400, detail=f"Refunds are not enabled for {product.name}")

        sale = session.get(Sale, sale_id) if sale_id else None

        discount = max(0.0, min(100.0, float(product.credit_discount_percentage or 0)))
        unit_price = float(sale_item.unit_price)
        amount = round(unit_price * (1 - discount / 100.0) * quantity, 2)

        expiry_date = None
        if product.is_batch_tracked and product.batch_id:
            batch = session.get(Batch, product.batch_id)
            if batch and batch.expiry_date:
                expiry_date = batch.expiry_date
        duration_days = int(product.credit_duration_days or 0)
        if duration_days > 0:
            from_now = (datetime.utcnow() + timedelta(days=duration_days)).date().isoformat()
            expiry_date = from_now if not expiry_date else min(from_now, expiry_date)
        elif not expiry_date:
            expiry_date = (datetime.utcnow() + timedelta(days=30)).date().isoformat()

        # Restock the product with the refunded quantity
        product.current_stock += quantity
        product.updated_at = datetime.utcnow()
        session.add(product)

        actor, actor_id = _request_actor(request, session)
        user_id = actor_id or 1

        txn = InventoryTransaction(
            product_id=product.id,
            quantity_changed=quantity,
            type="refund",
            user_id=user_id,
        )
        session.add(txn)

        # A refund deducts from the shop's sales revenue. Record a negative
        # sale so the original sale stays intact and analytics reflect it.
        refund_invoice = f"REF-{int(datetime.utcnow().timestamp() * 1000)}"
        refund_sale = Sale(
            invoice_number=refund_invoice,
            total_amount=round(-amount, 2),
            payment_method="Refund",
            cashier_id=user_id,
        )
        session.add(refund_sale)
        session.commit()
        session.refresh(refund_sale)
        session.add(SaleItem(
            sale_id=refund_sale.id,
            product_id=product.id,
            quantity=quantity,
            unit_price=round(-unit_price, 2),
            unit_cost=sale_item.unit_cost if sale_item.unit_cost is not None else product.cost_price,
        ))

        final_code = _make_unique_credit_code(session, credit_code)
        credit = StoreCredit(
            credit_code=final_code,
            product_id=product.id,
            product_barcode=product.barcode,
            product_name=product.name,
            sale_id=sale.id if sale else None,
            sale_item_id=sale_item.id,
            quantity=quantity,
            unit_price=round(unit_price, 2),
            discount_percentage=discount,
            amount=amount,
            client_name=client_name,
            client_age=client_age or None,
            client_address=client_address or None,
            expiry_date=expiry_date,
            status="unclaimed",
            created_by=user_id,
        )
        session.add(credit)
        session.commit()
        session.refresh(credit)

        log_activity(actor, actor_id, "CREATE_REFUND",
                     f"Refund of {quantity} x {product.name} for {client_name} ({amount:.2f} credit, code {final_code})")
        return _credit_to_dict(credit)


@app.get("/api/credits")
def get_credits(status: str = ""):
    with get_session() as session:
        credits = session.exec(select(StoreCredit).order_by(StoreCredit.created_at.desc())).all()
        summary = {"unclaimed": 0.0, "unavailable": 0.0, "claimed": 0.0, "cancelled": 0.0}
        result = []
        for c in credits:
            entry = _credit_to_dict(c)
            entry_status = entry["status"]
            summary[entry_status] = round(summary.get(entry_status, 0.0) + entry["amount"], 2)
            if status and status != entry_status:
                continue
            result.append(entry)
        return {"credits": result, "summary": summary}


@app.get("/api/credits/lookup")
def lookup_credit(barcode: str = ""):
    if not barcode.strip():
        raise HTTPException(status_code=400, detail="Credit barcode is required")
    with get_session() as session:
        credit = session.exec(select(StoreCredit).where(StoreCredit.credit_code == barcode.strip())).first()
        if not credit:
            raise HTTPException(status_code=404, detail="Credit not found for this barcode")
        return _credit_to_dict(credit)


@app.post("/api/credits/{credit_id}/claim")
def claim_credit(request: Request, credit_id: int):
    with get_session() as session:
        credit = session.get(StoreCredit, credit_id)
        if not credit:
            raise HTTPException(status_code=404, detail="Credit not found")

        entry = _credit_to_dict(credit)
        if entry["status"] == "unavailable":
            raise HTTPException(status_code=400, detail="Credit has expired and can no longer be claimed")
        if entry["status"] == "cancelled":
            raise HTTPException(status_code=400, detail="Credit has been cancelled and can no longer be claimed")
        if entry["status"] == "claimed":
            raise HTTPException(status_code=400, detail="Credit has already been claimed")

        actor, actor_id = _request_actor(request, session)
        user_id = actor_id or credit.created_by or 1

        credit.status = "claimed"
        credit.claimed_amount = credit.amount
        credit.claimed_at = datetime.utcnow()
        session.add(credit)

        # A claimed credit is realized back into the shop's sales revenue.
        claim_invoice = f"SCR-{int(datetime.utcnow().timestamp() * 1000)}"
        session.add(Sale(
            invoice_number=claim_invoice,
            total_amount=round(credit.amount, 2),
            payment_method="Store Credit",
            cashier_id=user_id,
        ))
        session.commit()
        session.refresh(credit)

        log_activity(actor, actor_id, "CLAIM_CREDIT",
                     f"Claimed store credit {credit.credit_code} worth {credit.amount:.2f} for {credit.client_name}")
        return _credit_to_dict(credit)


@app.post("/api/credits/{credit_id}/cancel")
def cancel_credit(request: Request, credit_id: int):
    with get_session() as session:
        credit = session.get(StoreCredit, credit_id)
        if not credit:
            raise HTTPException(status_code=404, detail="Credit not found")

        entry = _credit_to_dict(credit)
        if entry["status"] == "claimed":
            raise HTTPException(status_code=400, detail="Credit has already been claimed and cannot be cancelled")
        if entry["status"] == "cancelled":
            raise HTTPException(status_code=400, detail="Credit has already been cancelled")

        actor, actor_id = _request_actor(request, session)
        user_id = actor_id or credit.created_by or 1

        credit.status = "cancelled"
        credit.cancelled_at = datetime.utcnow()
        session.add(credit)

        # A cancelled credit restores its value back into the shop's revenue.
        cancel_invoice = f"SCC-{int(datetime.utcnow().timestamp() * 1000)}"
        session.add(Sale(
            invoice_number=cancel_invoice,
            total_amount=round(credit.amount, 2),
            payment_method="Store Credit Cancelled",
            cashier_id=user_id,
        ))
        session.commit()
        session.refresh(credit)

        log_activity(actor, actor_id, "CANCEL_CREDIT",
                     f"Cancelled store credit {credit.credit_code} worth {credit.amount:.2f} for {credit.client_name}")
        return _credit_to_dict(credit)


# ---------------------------------------------------------------------------
# Activity logging endpoints
# ---------------------------------------------------------------------------

def _query_activity_logs(session, username: str = "", action: str = "", user_id: int = 0, hours: int = 0, limit: int = 500):
    query = select(ActivityLog)
    if username.strip():
        query = query.where(ActivityLog.username == username.strip())
    if action.strip():
        query = query.where(ActivityLog.action == action.strip())
    if user_id:
        query = query.where(ActivityLog.user_id == user_id)
    if hours and hours > 0:
        since = datetime.utcnow() - timedelta(hours=hours)
        query = query.where(ActivityLog.timestamp >= since)
    query = query.order_by(ActivityLog.timestamp.desc()).limit(limit)
    return session.exec(query).all()


@app.get("/api/activity-logs")
def get_activity_logs(username: str = "", action: str = "", user_id: int = 0, hours: int = 0, limit: int = Query(500, ge=1, le=5000)):
    with get_session() as session:
        records = _query_activity_logs(session, username, action, user_id, hours, limit)
        return [
            {
                "id": r.id,
                "username": r.username,
                "user_id": r.user_id,
                "action": r.action,
                "details": r.details,
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "timestamp": r.timestamp.isoformat() if r.timestamp else None,
            }
            for r in records
        ]


def _activity_pdf(session, lang: str, title: str, info: list[tuple[str, str]], records, filename: str) -> Response:
    """Activity log as a PDF, headed by the store's branding."""
    from fpdf import FPDF

    t, clean = print_text.TEXT[lang], print_text.latin1

    def setting(key: str) -> str:
        return (_get_setting(session, key) or "").strip()

    pdf = FPDF()
    pdf.add_page()

    def centered(value: str, size: int, height: float, style: str = "") -> None:
        pdf.set_font("Helvetica", style, size)
        pdf.multi_cell(0, height, clean(value), align="C", new_x="LMARGIN", new_y="NEXT")

    centered(title, 16, 10, "B")
    pdf.ln(2)
    centered(setting("store_name") or t["store"], 11, 7)
    for line in print_text.identity_lines(setting("store_description"), setting("store_id_number"), lang):
        centered(line, 9, 5)
    contact = "; ".join(v for v in map(setting, (
        "store_contact1", "store_contact2", "store_email", "store_website", "store_location")) if v)
    if contact:
        centered(contact, 8, 5)

    pdf.set_font("Helvetica", "", 11)
    for label, value in (
        *info,
        (t["generated"], print_text.date_time(datetime.utcnow(), lang) + " UTC"),
        (t["total_activities"], str(len(records))),
    ):
        pdf.cell(0, 7, clean(f"{label}: {value}"), ln=True)
    pdf.ln(4)

    widths = (30, 55, 105)

    def row(values, **style) -> None:
        for index, (width, value) in enumerate(zip(widths, values)):
            text = clean(value)
            while text and pdf.get_string_width(text) > width - 2:
                text = text[:-1]
            pdf.cell(width, 8, text, border=1, ln=index == len(widths) - 1, **style)

    pdf.set_font("Helvetica", "B", 10)
    pdf.set_fill_color(230, 230, 230)
    row((t["datetime"], t["action"], t["details"]), fill=True)
    pdf.set_font("Helvetica", "", 9)
    for r in records:
        row((
            print_text.date_time(r.timestamp, lang) if r.timestamp else "",
            print_text.action(r.action, lang),
            " ".join((r.details or "").split()),
        ))
    return Response(
        content=bytes(pdf.output()),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@app.get("/api/activity-logs/export")
def export_activity_logs_pdf(request: Request, username: str = "", action: str = "", user_id: int = 0, hours: int = 0, limit: int = Query(5000, ge=1, le=10000)):
    lang = print_text.request_language(request)
    t = print_text.TEXT[lang]
    with get_session() as session:
        records = _query_activity_logs(session, username, action, user_id, hours, limit)
        user = session.get(User, user_id) if user_id else None
        user_label = username.strip() or ((user.full_name or user.username) if user else t["all_users"])
        return _activity_pdf(
            session, lang, t["system_log"],
            [(t["user"], user_label), (t["range"], print_text.time_range(hours, lang))],
            records, "system_activity_log.pdf",
        )


@app.get("/api/activity-logs/user/{user_id}")
def get_user_activity_logs(user_id: int, limit: int = Query(500, ge=1, le=5000)):
    with get_session() as session:
        records = session.exec(
            select(ActivityLog)
            .where(ActivityLog.user_id == user_id)
            .order_by(ActivityLog.timestamp.desc())
            .limit(limit)
        ).all()
        return [
            {
                "id": r.id,
                "username": r.username,
                "user_id": r.user_id,
                "action": r.action,
                "details": r.details,
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "timestamp": r.timestamp.isoformat() if r.timestamp else None,
            }
            for r in records
        ]


@app.get("/api/activity-logs/user/{user_id}/pdf")
def user_activity_logs_pdf(request: Request, user_id: int):
    lang = print_text.request_language(request)
    t = print_text.TEXT[lang]
    with get_session() as session:
        user = session.get(User, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        records = session.exec(
            select(ActivityLog)
            .where(ActivityLog.user_id == user_id)
            .order_by(ActivityLog.timestamp.desc())
        ).all()
        role = print_text.ROLES[lang].get(user.role, user.role)
        return _activity_pdf(
            session, lang, t["user_log"], [(t["user"], f"{user.full_name or user.username} ({role})")],
            records, f"activity_report_{user.id}.pdf",
        )


# ---------------------------------------------------------------------------
# Products endpoints
# ---------------------------------------------------------------------------

@app.get("/api/products/lookup")
def lookup_product(barcode: str):
    if not barcode:
        raise HTTPException(status_code=400, detail="Barcode is required")

    with get_session() as session:
        product = session.exec(select(Product).where(Product.barcode == barcode)).first()
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")

        expiry_date = ""
        if product.is_batch_tracked and product.batch_id:
            batch = session.get(Batch, product.batch_id)
            if batch:
                expiry_date = batch.expiry_date or ""
        is_expired, is_soon_expired, days_to_expiry = _expiry_state(expiry_date)

        if product.is_batch_tracked:
            state = "expired" if is_expired else ("soon_expired" if is_soon_expired else None)
        else:
            state = product.state

        return {
            "id": product.id,
            "barcode": product.barcode,
            "name": product.name,
            "cost_price": product.cost_price,
            "selling_price": product.selling_price,
            "current_stock": product.current_stock,
            "on_hold": product.on_hold or 0,
            "min_stock_level": product.min_stock_level,
            "bargain_enabled": product.bargain_enabled,
            "min_selling_price": product.min_selling_price,
            "bargain_steps": [int(x) for x in (product.bargain_steps or "").split(",") if x.strip().isdigit()],
            "bulk_enabled": product.bulk_enabled,
            "bulk_quantity": product.bulk_quantity,
            "bulk_price": product.bulk_price,
            "expiry_date": expiry_date,
            "is_expired": is_expired,
            "is_soon_expired": is_soon_expired,
            "days_to_expiry": days_to_expiry,
            "state": state,
        }


@app.get("/api/products/search")
def search_products(q: str = ""):
    with get_session() as session:
        query = select(Product)
        if q.strip():
            term = f"%{q.strip()}%"
            query = query.where(
                (Product.name.ilike(term)) | (Product.barcode.ilike(term))
            )
        products = session.exec(query.limit(20)).all()
        result = []
        for p in products:
            expiry_date = ""
            if p.is_batch_tracked and p.batch_id:
                batch = session.get(Batch, p.batch_id)
                if batch:
                    expiry_date = batch.expiry_date or ""
            is_expired, is_soon_expired, days_to_expiry = _expiry_state(expiry_date)
            if p.is_batch_tracked:
                state = "expired" if is_expired else ("soon_expired" if is_soon_expired else None)
            else:
                state = p.state
            result.append({
                "id": p.id,
                "barcode": p.barcode,
                "name": p.name,
                "cost_price": p.cost_price,
                "selling_price": p.selling_price,
                "current_stock": p.current_stock,
                "on_hold": p.on_hold or 0,
                "min_stock_level": p.min_stock_level,
                "bargain_enabled": p.bargain_enabled,
                "min_selling_price": p.min_selling_price,
                "bargain_steps": [int(x) for x in (p.bargain_steps or "").split(",") if x.strip().isdigit()],
                "bulk_enabled": p.bulk_enabled,
                "bulk_quantity": p.bulk_quantity,
                "bulk_price": p.bulk_price,
                "expiry_date": expiry_date,
                "is_expired": is_expired,
                "is_soon_expired": is_soon_expired,
                "days_to_expiry": days_to_expiry,
                "state": state,
            })
        return result


@app.get("/api/products/search-profit")
def search_products_profit(q: str = ""):
    with get_session() as session:
        query = select(Product)
        if q.strip():
            term = f"%{q.strip()}%"
            query = query.where(
                (Product.name.ilike(term)) | (Product.barcode.ilike(term))
            )
        products = session.exec(query.limit(50)).all()
        return [_product_to_dict(p) for p in products]


@app.get("/api/bargain/products/{product_id}")
def get_product_bargain(product_id: int):
    with get_session() as session:
        product = session.get(Product, product_id)
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")
        system_bargain_enabled = (_get_setting(session, "bargain_enabled") or "false") == "true"
        return {
            "product_id": product.id,
            "name": product.name,
            "cost_price": product.cost_price,
            "selling_price": product.selling_price,
            "target_price": product.selling_price,
            "bargain_enabled": product.bargain_enabled,
            "system_bargain_enabled": system_bargain_enabled,
            "min_selling_price": product.min_selling_price,
            "bargain_steps": [int(x) for x in (product.bargain_steps or "").split(",") if x.strip().isdigit()],
        }


@app.put("/api/products/{product_id}/profit")
def update_product_profit(request: Request, product_id: int, body: dict):
    profit_pct = validation.clean_number(body.get("profit_percentage"), "Profit percentage")
    with get_session() as session:
        product = session.exec(select(Product).where(Product.id == product_id)).first()
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")
        product.profit_percentage = profit_pct
        product.selling_price = round(product.cost_price * (1 + profit_pct / 100), 2)
        product.updated_at = datetime.utcnow()
        session.add(product)
        session.commit()
        session.refresh(product)
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "UPDATE_PRODUCT", f"Updated profit of '{product.name}' to {profit_pct}%")
        return {
            "id": product.id,
            "name": product.name,
            "profit_percentage": product.profit_percentage,
            "selling_price": product.selling_price,
        }


@app.put("/api/products/bulk-profit")
def bulk_update_profit(request: Request, body: dict):
    profit_pct = validation.clean_number(body.get("profit_percentage"), "Profit percentage")
    with get_session() as session:
        products = session.exec(select(Product)).all()
        count = 0
        for p in products:
            p.profit_percentage = profit_pct
            p.selling_price = round(p.cost_price * (1 + profit_pct / 100), 2)
            p.updated_at = datetime.utcnow()
            session.add(p)
            count += 1
        session.commit()
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "BULK_UPDATE_PROFIT", f"Updated profit percentage to {profit_pct}% for {count} products")
        return {"message": f"Updated profit percentage for {count} products", "updated": count}


class ProductCreate(BaseModel):
    barcode: str | None = None
    name: str
    description: str = ""
    category: str = "General"
    cost_price: float
    selling_price: float
    profit_percentage: float = 0
    current_stock: int = 0
    min_stock_level: int = 0
    reorder_point: int = 0
    supplier: str = ""
    supplier_email: str = ""
    supplier_phone: str = ""
    warehouse_location: str = ""
    is_batch_tracked: bool = False
    batch_number: str = ""
    manufacturing_date: str = ""
    expiry_date: str = ""
    bargain_enabled: bool = False
    min_selling_price: float | None = None
    bargain_steps: str = ""
    refundable: bool = False
    credit_discount_percentage: float = 0
    credit_duration_days: int = 0
    bulk_enabled: bool = False
    bulk_quantity: int = 0
    bulk_price: float = 0


def ean13_check_digit(body: str) -> str:
    """Compute the GS1 check digit for a 12-digit EAN-13 body."""
    if not (len(body) == 12 and body.isdigit()):
        raise ValueError(f"EAN-13 body must be 12 digits, got {body!r}")
    total = sum(int(d) if i % 2 == 0 else int(d) * 3 for i, d in enumerate(body))
    return str((10 - total % 10) % 10)


def generate_barcode() -> str:
    prefix = "750"
    ms = int(datetime.utcnow().timestamp() * 1000)
    body = f"{prefix}{((ms + random.randint(0, 999_999_999)) % 1_000_000_000):09d}"
    return f"{body}{ean13_check_digit(body)}"


def make_unique_barcode(session) -> str:
    for _ in range(10):
        barcode = generate_barcode()
        existing = session.exec(select(Product).where(Product.barcode == barcode)).first()
        if not existing:
            return barcode
    raise HTTPException(status_code=500, detail="Unable to generate a unique product barcode")


def make_unique_batch_number(session) -> str:
    for _ in range(10):
        batch_number = f"BATCH-{datetime.utcnow().strftime('%Y%m%d')}-{random.randint(1000, 9999)}"
        existing = session.exec(select(Batch).where(Batch.batch_number == batch_number)).first()
        if not existing:
            return batch_number
    raise HTTPException(status_code=500, detail="Unable to generate a unique batch number")


@app.get("/api/inventory/generate-batch-number")
def generate_batch_number():
    with get_session() as session:
        return {"batch_number": make_unique_batch_number(session)}


class ProductUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    category: str | None = None
    cost_price: float | None = None
    selling_price: float | None = None
    profit_percentage: float | None = None
    current_stock: int | None = None
    min_stock_level: int | None = None
    reorder_point: int | None = None
    supplier: str | None = None
    supplier_email: str | None = None
    supplier_phone: str | None = None
    warehouse_location: str | None = None
    is_batch_tracked: bool | None = None
    batch_number: str | None = None
    manufacturing_date: str | None = None
    expiry_date: str | None = None
    bargain_enabled: bool | None = None
    min_selling_price: float | None = None
    bargain_steps: str | None = None
    refundable: bool | None = None
    credit_discount_percentage: float | None = None
    credit_duration_days: int | None = None
    bulk_enabled: bool | None = None
    bulk_quantity: int | None = None
    bulk_price: float | None = None


class ProductResponse(BaseModel):
    id: int
    barcode: str
    name: str
    description: str | None
    category: str
    cost_price: float
    selling_price: float
    profit_percentage: float
    current_stock: int
    min_stock_level: int
    reorder_point: int
    supplier: str | None
    supplier_email: str | None
    supplier_phone: str | None
    warehouse_location: str | None


@app.get("/api/inventory")
def get_inventory(category: str = "", stock_status: str = "", state: str = "", search: str = ""):
    with get_session() as session:
        query = select(Product)

        if search.strip():
            term = f"%{search.strip()}%"
            query = query.where(
                (Product.name.ilike(term)) | (Product.barcode.ilike(term))
            )

        if category and category != "All":
            query = query.where(Product.category == category)

        products = session.exec(query).all()

        product_dicts = [_product_to_dict(p, session) for p in products]

        def _matches_stock_status(d: dict) -> bool:
            if stock_status == "Restock Needed":
                return d["needs_restock"]
            if stock_status in ("In Stock", "Low Stock", "Out of Stock"):
                return d["stock_status"] == stock_status
            return stock_status in ("", "All")

        def _matches_state(d: dict) -> bool:
            if state and state != "All":
                return d.get("state") == state
            return True

        filtered_products = [
            d for d in product_dicts
            if _matches_stock_status(d) and _matches_state(d)
        ]

        return filtered_products


@app.get("/api/inventory/{product_id}/sales")
def get_product_sales(product_id: int):
    with get_session() as session:
        product = session.get(Product, product_id)
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")

        items = session.exec(select(SaleItem).where(SaleItem.product_id == product_id)).all()
        total_sold = sum(i.quantity for i in items)
        total_revenue = sum(i.unit_price * i.quantity for i in items)

        daily = {}
        for item in items:
            sale = session.get(Sale, item.sale_id)
            if sale and sale.timestamp:
                day_key = sale.timestamp.strftime("%Y-%m-%d")
                if day_key not in daily:
                    daily[day_key] = {"sale_date": day_key, "items_sold": 0, "quantity_sold": 0, "revenue": 0}
                daily[day_key]["items_sold"] += 1
                daily[day_key]["quantity_sold"] += item.quantity
                daily[day_key]["revenue"] += item.unit_price * item.quantity

        sales_by_date = sorted(daily.values(), key=lambda x: x["sale_date"], reverse=True)

        avg_daily_sales = 0.0
        if sales_by_date:
            unique_days = len(sales_by_date)
            avg_daily_sales = total_sold / unique_days if unique_days > 0 else 0.0

        return {
            "product_id": product_id,
            "product_name": product.name,
            "barcode": product.barcode,
            "total_sold": total_sold,
            "total_revenue": total_revenue,
            "avg_daily_sales": round(avg_daily_sales, 1),
            "sales_by_date": sales_by_date,
        }


@app.get("/api/inventory/stats")
def inventory_stats():
    with get_session() as session:
        products = session.exec(select(Product)).all()

        total_products = len(products)
        levels = [_stock_info(p) for p in products]
        in_stock = sum(1 for l in levels if l["stock_status"] == "In Stock")
        low_stock = sum(1 for l in levels if l["stock_status"] == "Low Stock")
        out_of_stock = sum(1 for l in levels if l["stock_status"] == "Out of Stock")
        restock = sum(1 for l in levels if l["needs_restock"])
        total_value = sum(p.current_stock * p.cost_price for p in products)
        total_retail_value = sum(p.current_stock * p.selling_price for p in products)

        today_str = datetime.utcnow().date().isoformat()
        expired_products = 0
        soon_expired = 0
        for p in products:
            if p.is_batch_tracked and p.batch_id:
                batch = session.get(Batch, p.batch_id)
                if batch and batch.expiry_date:
                    is_exp, is_soon, _ = _expiry_state(batch.expiry_date)
                    if is_exp:
                        expired_products += 1
                    elif is_soon:
                        soon_expired += 1

        categories = list(set(p.category for p in products))

        return {
            "total_products": total_products,
            "in_stock": in_stock,
            "low_stock": low_stock,
            "out_of_stock": out_of_stock,
            "expired_products": expired_products,
            "soon_expired_products": soon_expired,
            "restock": restock,
            "total_value": total_value,
            "total_retail_value": total_retail_value,
            "categories": categories,
        }


def _clean_product(data: dict) -> dict:
    """Check the fields present in a product form and return them tidied."""
    cleaned = dict(data)
    if "name" in data:
        cleaned["name"] = validation.clean_text(data["name"])
        if not cleaned["name"]:
            raise HTTPException(status_code=400, detail="Product name is required")
    for field, label, whole, maximum in (
        ("cost_price", "Cost price", False, None),
        ("selling_price", "Selling price", False, None),
        ("current_stock", "Current stock", True, None),
        ("min_stock_level", "Minimum stock level", True, None),
        ("reorder_point", "Reorder point", True, None),
        ("credit_discount_percentage", "Credit discount", False, 100),
        ("credit_duration_days", "Credit duration", True, None),
        ("bulk_quantity", "Bulk quantity", True, None),
        ("bulk_price", "Bulk price", False, None),
    ):
        if data.get(field) is not None:
            cleaned[field] = validation.clean_number(data[field], label, maximum=maximum, whole=whole)
    if data.get("min_selling_price") is not None:
        cleaned["min_selling_price"] = validation.clean_number(data["min_selling_price"], "Minimum selling price")
    if data.get("supplier_email") is not None:
        cleaned["supplier_email"] = validation.clean_email(data["supplier_email"], "Supplier email")
    if data.get("supplier_phone") is not None:
        cleaned["supplier_phone"] = validation.clean_phone(data["supplier_phone"], "Supplier phone")
    made = validation.clean_date(data.get("manufacturing_date"), "Manufacturing date")
    expires = validation.clean_date(data.get("expiry_date"), "Expiry date")
    if made and expires and expires < made:
        raise HTTPException(status_code=400, detail="Expiry date cannot be before the manufacturing date")
    return cleaned


@app.post("/api/inventory")
def create_product(request: Request, product: ProductCreate):
    product = ProductCreate(**_clean_product(product.dict()))
    with get_session() as session:
        barcode = product.barcode.strip() if product.barcode else ""
        if not barcode:
            barcode = make_unique_barcode(session)

        existing = session.exec(select(Product).where(Product.barcode == barcode)).first()
        if existing:
            raise HTTPException(status_code=400, detail="Product with this barcode already exists")

        if (
            product.bargain_enabled
            and product.min_selling_price is not None
            and product.min_selling_price < product.cost_price
        ):
            raise HTTPException(status_code=400, detail="Minimum selling price cannot be less than the cost price")

        new_product = Product(
            barcode=barcode,
            name=product.name,
            description=product.description,
            category=product.category,
            cost_price=product.cost_price,
            selling_price=product.selling_price,
            profit_percentage=_profit_percentage(product.cost_price, product.selling_price),
            current_stock=product.current_stock,
            min_stock_level=product.min_stock_level,
            reorder_point=product.reorder_point,
            supplier=product.supplier,
            supplier_email=product.supplier_email,
            supplier_phone=product.supplier_phone,
            warehouse_location=product.warehouse_location,
            is_batch_tracked=product.is_batch_tracked,
            bargain_enabled=product.bargain_enabled,
            min_selling_price=product.min_selling_price,
            bargain_steps=product.bargain_steps,
            refundable=product.refundable,
            credit_discount_percentage=product.credit_discount_percentage,
            credit_duration_days=product.credit_duration_days,
            bulk_enabled=product.bulk_enabled,
            bulk_quantity=product.bulk_quantity,
            bulk_price=product.bulk_price,
        )
        session.add(new_product)
        session.commit()
        session.refresh(new_product)

        if product.is_batch_tracked:
            batch_number = product.batch_number.strip() if product.batch_number else ""
            if not batch_number:
                batch_number = make_unique_batch_number(session)
            batch = Batch(
                batch_number=batch_number,
                product_id=new_product.id,
                manufacturing_date=product.manufacturing_date or None,
                expiry_date=product.expiry_date or None,
            )
            session.add(batch)
            session.commit()
            session.refresh(batch)
            new_product.batch_id = batch.id
            is_expired, is_soon_expired, _ = _expiry_state(batch.expiry_date or "")
            new_product.state = "expired" if is_expired else ("soon_expired" if is_soon_expired else None)
            session.add(new_product)
            session.commit()
            session.refresh(new_product)

        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "CREATE_PRODUCT", f"Created product '{new_product.name}' (barcode: {barcode})")
        return _product_to_dict(new_product, session)


@app.put("/api/inventory/{product_id}")
def update_product(request: Request, product_id: int, product_update: ProductUpdate):
    with get_session() as session:
        product = session.exec(select(Product).where(Product.id == product_id)).first()
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")

        update_data = _clean_product(
            {k: v for k, v in product_update.dict(exclude_unset=True).items() if v is not None or k == "min_selling_price"}
        )

        batch_number = update_data.pop("batch_number", None)
        manufacturing_date = update_data.pop("manufacturing_date", None)
        expiry_date = update_data.pop("expiry_date", None)

        previous_stock = product.current_stock
        for field, value in update_data.items():
            setattr(product, field, value)
        product.profit_percentage = _profit_percentage(product.cost_price, product.selling_price)
        stock_change = product.current_stock - previous_stock
        if stock_change and product.current_stock < 0:
            raise HTTPException(status_code=400, detail="Stock cannot be negative")

        if (
            product.bargain_enabled
            and product.min_selling_price is not None
            and product.min_selling_price < product.cost_price
        ):
            raise HTTPException(status_code=400, detail="Minimum selling price cannot be less than the cost price")

        if product.is_batch_tracked:
            batch = session.get(Batch, product.batch_id) if product.batch_id else None
            if batch is None:
                if batch_number and batch_number.strip():
                    new_number = batch_number.strip()
                    existing = session.exec(select(Batch).where(Batch.batch_number == new_number)).first()
                    if existing:
                        raise HTTPException(status_code=400, detail="Batch number already exists")
                else:
                    new_number = make_unique_batch_number(session)
                batch = Batch(
                    batch_number=new_number,
                    product_id=product.id,
                    manufacturing_date=manufacturing_date or None,
                    expiry_date=expiry_date or None,
                )
                session.add(batch)
                session.commit()
                session.refresh(batch)
                product.batch_id = batch.id
            else:
                if batch_number and batch_number.strip() and batch_number.strip() != batch.batch_number:
                    new_number = batch_number.strip()
                    existing = session.exec(
                        select(Batch).where(Batch.batch_number == new_number, Batch.id != batch.id)
                    ).first()
                    if existing:
                        raise HTTPException(status_code=400, detail="Batch number already exists")
                    batch.batch_number = new_number
                if manufacturing_date is not None:
                    batch.manufacturing_date = manufacturing_date or None
                if expiry_date is not None:
                    batch.expiry_date = expiry_date or None
                session.add(batch)
        elif product.batch_id:
            product.batch_id = None

        if product.is_batch_tracked and product.batch_id:
            batch = session.get(Batch, product.batch_id)
            if batch and batch.expiry_date:
                is_expired, is_soon_expired, _ = _expiry_state(batch.expiry_date)
                product.state = "expired" if is_expired else ("soon_expired" if is_soon_expired else None)
            else:
                product.state = None

        actor, actor_id = _request_actor(request, session)
        if stock_change:
            # The product form is how shops restock, so keep a movement record.
            session.add(InventoryTransaction(
                product_id=product.id,
                quantity_changed=stock_change,
                type="restock" if stock_change > 0 else "adjustment",
                user_id=actor_id or 1,
            ))

        product.updated_at = datetime.utcnow()
        session.add(product)
        session.commit()
        session.refresh(product)

        log_activity(actor, actor_id, "UPDATE_PRODUCT", f"Updated product '{product.name}'")
        return _product_to_dict(product, session)


@app.delete("/api/inventory/{product_id}")
def delete_product(request: Request, product_id: int):
    with get_session() as session:
        product = session.exec(select(Product).where(Product.id == product_id)).first()
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")

        # Remove dependent records first, otherwise the ORM attempts to
        # NULL-out NOT NULL FK columns (saleitem, inventorytransaction) and
        # the delete fails with an IntegrityError. Dependent tables with a
        # product_id FK must be cleaned up explicitly.
        session.exec(delete(StoreCredit).where(StoreCredit.product_id == product_id))
        session.exec(delete(BorrowCardItem).where(BorrowCardItem.product_id == product_id))
        session.exec(delete(SaleItem).where(SaleItem.product_id == product_id))
        session.exec(delete(InventoryTransaction).where(InventoryTransaction.product_id == product_id))
        session.exec(delete(Batch).where(Batch.product_id == product_id))
        product.batch_id = None

        session.delete(product)
        session.commit()
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "DELETE_PRODUCT", f"Deleted product '{product.name}'")

        return {"message": "Product deleted successfully"}


class StockAdjustmentRequest(BaseModel):
    quantity_change: int
    type: str = "adjustment"


@app.post("/api/inventory/{product_id}/stock")
def adjust_stock(request: Request, product_id: int, adjustment: StockAdjustmentRequest):
    with get_session() as session:
        product = session.exec(select(Product).where(Product.id == product_id)).first()
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")

        if adjustment.type not in ("restock", "damage", "adjustment"):
            raise HTTPException(status_code=400, detail="Invalid stock adjustment type")
        if product.current_stock + adjustment.quantity_change < 0:
            raise HTTPException(status_code=400, detail=f"Only {product.current_stock} item(s) in stock")

        product.current_stock += adjustment.quantity_change
        product.updated_at = datetime.utcnow()

        transaction = InventoryTransaction(
            product_id=product_id,
            quantity_changed=adjustment.quantity_change,
            type=adjustment.type,
            user_id=_request_actor(request, session)[1] or 1,
        )

        session.add(product)
        session.add(transaction)
        session.commit()

        actor, actor_id = _request_actor(request, session)
        log_activity(
            actor, actor_id, "ADJUST_STOCK",
            f"Adjusted stock for '{product.name}' by {adjustment.quantity_change} (type: {adjustment.type})",
        )

        return {
            "id": product.id,
            "current_stock": product.current_stock,
            "message": f"Stock adjusted by {adjustment.quantity_change}",
        }


# ---------------------------------------------------------------------------
# Database management endpoints (admin only)
# ---------------------------------------------------------------------------

def _get_db_file_path() -> str:
    return str(engine.url.database)


def _copy_sqlite_db(src: str, dest: str) -> None:
    """Copy a live SQLite file consistently (safe while the app is writing)."""
    import sqlite3

    source = sqlite3.connect(src)
    try:
        target = sqlite3.connect(dest)
        try:
            source.backup(target)
        finally:
            target.close()
    finally:
        source.close()


def _validate_store_db(path: str) -> None:
    """Raise HTTP 400 unless `path` is a healthy Venda database."""
    import sqlite3

    try:
        conn = sqlite3.connect(path)
        try:
            healthy = conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
            tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            required = {"user", "product", "sale", "saleitem", "inventorytransaction"}
            has_users = required <= tables and conn.execute('SELECT COUNT(*) FROM "user"').fetchone()[0] > 0
        finally:
            conn.close()
    except sqlite3.DatabaseError:
        raise HTTPException(status_code=400, detail="This file is not a valid database backup")
    if not healthy:
        raise HTTPException(status_code=400, detail="This database backup is corrupted")
    if not has_users:
        raise HTTPException(status_code=400, detail="This file is not a store database backup")


@app.get("/api/admin/export-db")
def export_database():
    db_path = _get_db_file_path()
    if not os.path.exists(db_path):
        raise HTTPException(status_code=404, detail="Database file not found")

    with tempfile.TemporaryDirectory() as tmp_dir:
        snapshot = os.path.join(tmp_dir, "export.db")
        _copy_sqlite_db(db_path, snapshot)
        with open(snapshot, "rb") as f:
            content = f.read()

    return Response(
        content=content,
        media_type="application/octet-stream",
        headers={"Content-Disposition": "attachment; filename=store_data_backup.db"},
    )


@app.post("/api/admin/import-db")
def import_database(request: Request, file: UploadFile = File(...)):
    db_path = _get_db_file_path()
    backup_path = db_path + ".pre_import_backup"

    with tempfile.TemporaryDirectory() as tmp_dir:
        upload_path = os.path.join(tmp_dir, "import.db")
        with open(upload_path, "wb") as f:
            shutil.copyfileobj(file.file, f)

        # Never touch the live database until the upload is known to be good.
        _validate_store_db(upload_path)
        if is_venda2_db(upload_path):
            converted = os.path.join(tmp_dir, "converted.db")
            try:
                convert_venda2_db(upload_path, converted)
            except Exception as e:
                raise HTTPException(status_code=400, detail=f"This Venda 2 backup could not be converted: {e}")
            upload_path = converted
        _copy_sqlite_db(db_path, backup_path)
        try:
            engine.dispose()
            _copy_sqlite_db(upload_path, db_path)
            # Older backups may lack newer tables/columns.
            startup_event()
        except Exception as e:
            engine.dispose()
            _copy_sqlite_db(backup_path, db_path)
            raise HTTPException(status_code=500, detail=f"Import failed, previous data restored: {e}")

    with get_session() as session:
        actor, actor_id = _request_actor(request, session)
    log_activity(actor, actor_id, "IMPORT_DB", "Database file imported (replaces current database)")
    return {"message": "Database imported successfully."}


@app.api_route("/api/admin/backup-db", methods=["GET", "POST"])
def backup_database(request: Request):
    db_path = _get_db_file_path()
    if not os.path.exists(db_path):
        raise HTTPException(status_code=404, detail="Database file not found")

    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    backup_filename = f"store_data_{timestamp}.db"
    backup_path = os.path.join(os.path.dirname(db_path), backup_filename)
    _copy_sqlite_db(db_path, backup_path)

    with get_session() as session:
        actor, actor_id = _request_actor(request, session)
    log_activity(actor, actor_id, "BACKUP_DB", f"Database backup created ({backup_filename})")

    def iter_file():
        with open(backup_path, "rb") as f:
            yield from f

    return StreamingResponse(
        iter_file(),
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename={backup_filename}"},
    )


# ---------------------------------------------------------------------------
# Data reset endpoints (admin only)
# ---------------------------------------------------------------------------
# These use bulk DELETEs, children first. Deleting through the ORM makes
# SQLAlchemy NULL-out the NOT NULL foreign keys of any child it still knows
# about. Rows must not be left orphaned either: SQLite reuses freed ids, so an
# old store credit or borrow card would attach itself to a new product or sale.

@app.post("/api/admin/reset-db")
def reset_database(request: Request):
    with get_session() as session:
        products = len(session.exec(select(Product.id)).all())
        sales = len(session.exec(select(Sale.id)).all())
        users = len(session.exec(select(User.id).where(User.username != "admin")).all())

        for model in (
            PaymentTransaction, StoreCredit, BorrowCardItem, BorrowCard, LendingAccount,
            SaleItem, Sale, InventoryTransaction, Batch, Product, FinancialEntry,
        ):
            session.exec(delete(model))
        # The administrator doing the reset stays signed in.
        session.exec(delete(UserSession).where(UserSession.id != request.state.caller["session_id"]))
        # The activity log is kept as an audit trail, without links to deleted users.
        session.execute(text(
            "UPDATE activitylog SET user_id = NULL "
            "WHERE user_id IN (SELECT id FROM user WHERE username != 'admin')"
        ))
        session.exec(delete(User).where(User.username != "admin"))
        session.commit()

        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "RESET_DB", f"Full database reset (products: {products}, sales: {sales}, users: {users})")

        return {
            "message": "Database reset complete. All data deleted except the admin account.",
            "deleted": {"products": products, "sales": sales, "users": users},
        }


@app.post("/api/admin/reset-products")
def reset_products(request: Request):
    """Delete all products and every row that cannot exist without one.

    Sale totals and lending balances are kept; only their product lines go.
    """
    with get_session() as session:
        products = len(session.exec(select(Product.id)).all())
        for model in (StoreCredit, BorrowCardItem, SaleItem, InventoryTransaction, Batch, Product):
            session.exec(delete(model))
        session.commit()

        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "RESET_PRODUCTS", f"Reset products (deleted: {products})")

        return {
            "message": "All products, batches, and inventory history deleted.",
            "deleted": {"products": products},
        }


@app.post("/api/admin/reset-sales")
def reset_sales(request: Request):
    with get_session() as session:
        for item in session.exec(select(SaleItem)).all():
            product = session.get(Product, item.product_id)
            if product:
                # Refund lines (negative price) already put their stock back.
                product.current_stock += -item.quantity if item.unit_price < 0 else item.quantity
                session.add(product)
        session.flush()

        sales = len(session.exec(select(Sale.id)).all())
        # Store credits come from refunds of the sales being deleted.
        session.exec(delete(StoreCredit))
        session.exec(delete(PaymentTransaction).where(PaymentTransaction.sale_id != None))  # noqa: E711
        session.exec(delete(SaleItem))
        session.exec(delete(Sale))
        session.exec(delete(InventoryTransaction).where(InventoryTransaction.type.in_(["sale", "refund"])))
        session.commit()

        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "RESET_SALES", f"Reset sales (deleted: {sales})")

        return {
            "message": "All sales records deleted and stock restored.",
            "deleted": {"sales": sales},
        }


# ---------------------------------------------------------------------------
# Product / Sales data export & import endpoints (admin only)
# ---------------------------------------------------------------------------

@app.get("/api/admin/export-products")
def export_products():
    with get_session() as session:
        products = session.exec(select(Product).order_by(Product.id)).all()
        data = []
        for p in products:
            item = _product_to_dict(p, session)
            item.pop("supplier_id", None)
            data.append(item)

        return Response(
            content=json.dumps(data, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": "attachment; filename=products_export.json"},
        )


@app.get("/api/admin/export-sales")
def export_sales():
    with get_session() as session:
        sales = session.exec(select(Sale).order_by(Sale.id)).all()
        data = []
        for sale in sales:
            user = session.get(User, sale.cashier_id)
            items = session.exec(select(SaleItem).where(SaleItem.sale_id == sale.id)).all()
            sale_items = []
            for item in items:
                product = session.get(Product, item.product_id)
                sale_items.append({
                    "product_id": item.product_id,
                    "sku": product.barcode if product else "",
                    "name": product.name if product else "",
                    "unit_price": item.unit_price,
                    "unit_cost": item.unit_cost,
                    "quantity": item.quantity,
                    "total_price": round(item.unit_price * item.quantity, 2),
                    "is_bulk": bool(item.is_bulk),
                    "bulk_units": item.bulk_units or 0,
                    "bulk_quantity": item.bulk_quantity or 0,
                })
            data.append({
                "invoice_number": sale.invoice_number,
                "timestamp": sale.timestamp.isoformat() if sale.timestamp else "",
                "cashier_id": sale.cashier_id,
                "cashier_name": user.username if user else "",
                "payment_method": sale.payment_method,
                "total_amount": sale.total_amount,
                "items": sale_items,
            })

        return Response(
            content=json.dumps(data, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": "attachment; filename=sales_export.json"},
        )


def _parse_bool(value) -> bool:
    if isinstance(value, bool):
        return value
    return str(value or "").strip().lower() in ("1", "true", "yes", "on")


def _parse_import_list(content: bytes, key: str) -> list:
    """Read an uploaded JSON export: either a list or {key: [...]}."""
    try:
        data = json.loads(content)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid JSON file")
    if isinstance(data, dict):
        data = data.get(key)
    if not isinstance(data, list):
        raise HTTPException(status_code=400, detail=f"This file does not contain a list of {key}")
    return data


@app.post("/api/admin/import-products")
def import_products(request: Request, file: UploadFile = File(...)):
    data = _parse_import_list(file.file.read(), "products")

    created = 0
    skipped = 0

    with get_session() as session:
        for item in data:
            if not isinstance(item, dict):
                skipped += 1
                continue

            barcode = str(item.get("barcode") or "").strip()
            if not barcode:
                skipped += 1
                continue

            existing = session.exec(select(Product).where(Product.barcode == barcode)).first()
            if existing:
                skipped += 1
                continue

            try:
                numbers = {
                    key: cast(item.get(key) or 0)
                    for key, cast in {
                        "cost_price": float,
                        "selling_price": float,
                        "profit_percentage": float,
                        "current_stock": int,
                        "min_stock_level": int,
                        "reorder_point": int,
                        "credit_discount_percentage": float,
                        "credit_duration_days": int,
                        "bulk_quantity": int,
                        "bulk_price": float,
                    }.items()
                }
                min_price = item.get("min_selling_price")
                min_price = float(min_price) if min_price not in (None, "") else None
            except (ValueError, TypeError):
                skipped += 1
                continue

            steps = item.get("bargain_steps") or []
            if not isinstance(steps, list):
                steps = str(steps).split(",")

            product = Product(
                barcode=barcode,
                name=str(item.get("name") or "Unnamed Product").strip() or "Unnamed Product",
                description=item.get("description"),
                category=str(item.get("category") or "General"),
                supplier=item.get("supplier"),
                supplier_email=item.get("supplier_email"),
                supplier_phone=item.get("supplier_phone"),
                warehouse_location=item.get("warehouse_location"),
                is_batch_tracked=_parse_bool(item.get("is_batch_tracked")),
                bargain_enabled=_parse_bool(item.get("bargain_enabled")),
                min_selling_price=min_price,
                bargain_steps=",".join(str(s).strip() for s in steps if str(s).strip()),
                refundable=_parse_bool(item.get("refundable")),
                bulk_enabled=_parse_bool(item.get("bulk_enabled")),
                **numbers,
            )
            session.add(product)
            session.flush()
            created += 1

            if product.is_batch_tracked and item.get("batch_number"):
                batch_number = str(item["batch_number"]).strip()
                if session.exec(select(Batch).where(Batch.batch_number == batch_number)).first():
                    batch_number = make_unique_batch_number(session)
                batch = Batch(
                    batch_number=batch_number,
                    product_id=product.id,
                    manufacturing_date=item.get("manufacturing_date") or None,
                    expiry_date=item.get("expiry_date") or None,
                )
                session.add(batch)
                session.flush()
                product.batch_id = batch.id
                is_expired, is_soon_expired, _ = _expiry_state(item.get("expiry_date") or "")
                product.state = "expired" if is_expired else ("soon_expired" if is_soon_expired else None)
                session.add(product)

        session.commit()

    with get_session() as session:
        actor, actor_id = _request_actor(request, session)
    log_activity(actor, actor_id, "IMPORT_PRODUCTS", f"Imported {created} products, skipped {skipped}")
    return {"message": f"Imported {created} products, skipped {skipped}.", "created": created, "skipped": skipped}


@app.post("/api/admin/import-sales")
def import_sales(request: Request, file: UploadFile = File(...)):
    data = _parse_import_list(file.file.read(), "sales")

    created = 0
    skipped = 0
    items_skipped = 0

    with get_session() as session:
        user_ids = {u.username: u.id for u in session.exec(select(User)).all()}
        fallback_user = _request_actor(request, session)[1] or user_ids.get("admin") or 1

        for sale_data in data:
            if not isinstance(sale_data, dict):
                skipped += 1
                continue

            invoice = str(sale_data.get("invoice_number") or "").strip()
            if not invoice:
                skipped += 1
                continue

            existing = session.exec(select(Sale).where(Sale.invoice_number == invoice)).first()
            if existing:
                skipped += 1
                continue

            try:
                total_amount = float(sale_data.get("total_amount") or 0)
            except (ValueError, TypeError):
                skipped += 1
                continue

            # User ids differ between databases, so match the cashier by name first.
            cashier_id = user_ids.get(str(sale_data.get("cashier_name") or ""))
            if cashier_id is None:
                raw_id = sale_data.get("cashier_id")
                cashier_id = raw_id if raw_id in user_ids.values() else fallback_user

            timestamp = datetime.utcnow()
            ts = sale_data.get("timestamp")
            if ts:
                try:
                    timestamp = datetime.fromisoformat(str(ts).replace("Z", "+00:00")).replace(tzinfo=None)
                except ValueError:
                    pass

            sale = Sale(
                invoice_number=invoice,
                total_amount=total_amount,
                payment_method=str(sale_data.get("payment_method") or "Cash"),
                cashier_id=cashier_id,
                timestamp=timestamp,
            )
            session.add(sale)
            session.flush()
            created += 1

            for item_data in sale_data.get("items") or []:
                if not isinstance(item_data, dict):
                    items_skipped += 1
                    continue

                product = None
                sku = str(item_data.get("sku") or "").strip()
                try:
                    if sku:
                        product = session.exec(select(Product).where(Product.barcode == sku)).first()
                    elif item_data.get("product_id"):
                        product = session.get(Product, int(item_data["product_id"]))
                    quantity = int(item_data.get("quantity") or 0)
                    unit_price = float(item_data.get("unit_price") or 0)
                    unit_cost = item_data.get("unit_cost")
                    unit_cost = float(unit_cost) if unit_cost is not None else None
                    bulk_units = int(item_data.get("bulk_units") or 0)
                    bulk_quantity = int(item_data.get("bulk_quantity") or 0)
                except (ValueError, TypeError):
                    product = None
                if not product or quantity <= 0:
                    items_skipped += 1
                    continue

                session.add(SaleItem(
                    sale_id=sale.id,
                    product_id=product.id,
                    quantity=quantity,
                    unit_price=unit_price,
                    unit_cost=unit_cost,
                    is_bulk=_parse_bool(item_data.get("is_bulk")),
                    bulk_units=bulk_units,
                    bulk_quantity=bulk_quantity,
                ))

                # A product added after this sale took place (e.g. restored from
                # a product export) already has the sale reflected in its stock.
                if product.created_at and product.created_at > timestamp:
                    continue

                is_refund = unit_price < 0
                change = quantity if is_refund else -quantity
                product.current_stock = max(0, product.current_stock + change)
                session.add(product)
                session.add(InventoryTransaction(
                    product_id=product.id,
                    quantity_changed=change,
                    type="refund" if is_refund else "sale",
                    user_id=cashier_id,
                    timestamp=timestamp,
                ))

        session.commit()

    with get_session() as session:
        actor, actor_id = _request_actor(request, session)
    message = f"Imported {created} sales, skipped {skipped}."
    if items_skipped:
        message += f" {items_skipped} sale lines were ignored because their product does not exist."
    log_activity(actor, actor_id, "IMPORT_SALES", message)
    return {"message": message, "created": created, "skipped": skipped, "items_skipped": items_skipped}


# ---------------------------------------------------------------------------
# Financial reports
# ---------------------------------------------------------------------------
# Revenue follows the rest of the app: every Sale row counts, refunds are
# negative rows, and credit / layaway sales are recognised once fully paid.
# Until then the goods stay on the balance sheet at cost and the money received
# is owed to the customer. Money the POS cannot see (rent, capital, loans,
# supplier payments...) comes from FinancialEntry rows typed in by a manager.

# entry type -> effect on cash
FINANCE_ENTRY_TYPES = {
    "expense": -1,
    "other_income": 1,
    "stock_purchase": -1,
    "supplier_credit": 0,
    "supplier_payment": -1,
    "fixed_asset": -1,
    "capital": 1,
    "drawings": -1,
    "loan_received": 1,
    "loan_repayment": -1,
}

SALE_KINDS = {
    "Refund": "refunds",
    "Store Credit": "credits_claimed",
    "Store Credit Cancelled": "credits_cancelled",
    "Sales Credit": "credit_sales",
    "Layaway": "layaway_sales",
}


class FinancialEntryCreate(BaseModel):
    entry_type: str
    amount: float
    category: str = ""
    description: str = ""
    entry_date: str = ""


def _require_finance_role(request: Request, session) -> tuple[str, int]:
    actor, actor_id = _request_actor(request, session)
    user = session.get(User, actor_id) if actor_id else None
    if not user or user.disabled or user.role not in ("admin", "manager1", "manager2"):
        raise HTTPException(status_code=403, detail="Only administrators and managers can access financial reports")
    return actor, actor_id


def _parse_report_date(value: str):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Dates must use the YYYY-MM-DD format")


def _round_money(value):
    """Round every float in a nested report structure."""
    if isinstance(value, float):
        return round(value, 2) + 0.0
    if isinstance(value, dict):
        return {k: _round_money(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_round_money(v) for v in value]
    return value


def _in_range(day, start, end) -> bool:
    return (start is None or day >= start) and (end is None or day <= end)


@app.get("/api/finance/entries")
def list_financial_entries(request: Request, start: str = "", end: str = ""):
    start_date, end_date = _parse_report_date(start), _parse_report_date(end)
    with get_session() as session:
        _require_finance_role(request, session)
        query = select(FinancialEntry)
        if start_date:
            query = query.where(FinancialEntry.entry_date >= start_date)
        if end_date:
            query = query.where(FinancialEntry.entry_date <= end_date)
        rows = session.exec(query.order_by(FinancialEntry.entry_date.desc(), FinancialEntry.id.desc())).all()
        return [
            {
                "id": e.id,
                "entry_type": e.entry_type,
                "category": e.category,
                "description": e.description or "",
                "amount": e.amount,
                "entry_date": e.entry_date.isoformat(),
                "created_by": e.created_by,
            }
            for e in rows
        ]


@app.post("/api/finance/entries")
def create_financial_entry(request: Request, body: FinancialEntryCreate):
    if body.entry_type not in FINANCE_ENTRY_TYPES:
        raise HTTPException(status_code=400, detail="Invalid entry type")
    if not math.isfinite(body.amount) or body.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than zero")
    today = datetime.utcnow().date()
    entry_date = _parse_report_date(body.entry_date) or today
    # One day of slack: the user's local date can be ahead of UTC.
    if entry_date > today + timedelta(days=1):
        raise HTTPException(status_code=400, detail="The date cannot be in the future")

    with get_session() as session:
        actor, actor_id = _require_finance_role(request, session)
        entry = FinancialEntry(
            entry_type=body.entry_type,
            category=body.category.strip() or "General",
            description=body.description.strip() or None,
            amount=round(body.amount, 2),
            entry_date=entry_date,
            created_by=actor,
        )
        session.add(entry)
        session.commit()
        session.refresh(entry)
        log_activity(actor, actor_id, "CREATE_FINANCIAL_ENTRY",
                     f"Recorded {entry.entry_type} of {entry.amount:.2f} ({entry.category}) dated {entry.entry_date}")
        return {"id": entry.id, "message": "Entry recorded"}


@app.delete("/api/finance/entries/{entry_id}")
def delete_financial_entry(request: Request, entry_id: int):
    with get_session() as session:
        actor, actor_id = _require_finance_role(request, session)
        entry = session.get(FinancialEntry, entry_id)
        if not entry:
            raise HTTPException(status_code=404, detail="Entry not found")
        details = f"Deleted {entry.entry_type} of {entry.amount:.2f} ({entry.category}) dated {entry.entry_date}"
        session.delete(entry)
        session.commit()
        log_activity(actor, actor_id, "DELETE_FINANCIAL_ENTRY", details)
        return {"message": "Entry deleted"}


def _income_statement(sales, lines, losses, entries, start=None, end=None) -> dict:
    revenue = {k: 0.0 for k in (
        "direct_sales", "credit_sales", "layaway_sales", "refunds", "credits_claimed", "credits_cancelled",
    )}
    transactions = 0
    for sale in sales:
        if not _in_range(sale.timestamp.date(), start, end):
            continue
        kind = SALE_KINDS.get(sale.payment_method, "direct_sales")
        revenue[kind] += sale.total_amount
        if kind in ("direct_sales", "credit_sales", "layaway_sales"):
            transactions += 1

    cogs = sum(l["cost"] for l in lines if _in_range(l["date"], start, end))
    inventory_losses = sum(l["cost"] for l in losses if _in_range(l["date"], start, end))
    expenses: dict[str, float] = {}
    other_income = 0.0
    for e in entries:
        if not _in_range(e.entry_date, start, end):
            continue
        if e.entry_type == "expense":
            expenses[e.category] = expenses.get(e.category, 0.0) + e.amount
        elif e.entry_type == "other_income":
            other_income += e.amount

    gross_sales = revenue["direct_sales"] + revenue["credit_sales"] + revenue["layaway_sales"]
    net_revenue = sum(revenue.values())
    gross_profit = net_revenue - cogs
    total_expenses = sum(expenses.values())
    operating_profit = gross_profit - inventory_losses - total_expenses
    net_profit = operating_profit + other_income
    return {
        **revenue,
        "gross_sales": gross_sales,
        "net_revenue": net_revenue,
        "cogs": cogs,
        "gross_profit": gross_profit,
        "inventory_losses": inventory_losses,
        "expenses": [
            {"category": c, "amount": a} for c, a in sorted(expenses.items(), key=lambda x: -x[1])
        ],
        "total_expenses": total_expenses,
        "operating_profit": operating_profit,
        "other_income": other_income,
        "net_profit": net_profit,
        "gross_margin": (gross_profit / net_revenue * 100) if net_revenue > 0 else None,
        "net_margin": (net_profit / net_revenue * 100) if net_revenue > 0 else None,
        "transactions": transactions,
        "average_sale": (gross_sales / transactions) if transactions else 0.0,
    }


def _cash_flows(sales, cards, entries, start=None, end=None) -> dict:
    flows = {"sales_receipts": 0.0, "lending_receipts": 0.0, **{t: 0.0 for t in FINANCE_ENTRY_TYPES if FINANCE_ENTRY_TYPES[t]}}
    by_method: dict[str, float] = {}
    for sale in sales:
        kind = SALE_KINDS.get(sale.payment_method, "direct_sales")
        # Refunds are paid in store credit, so neither they nor claims move cash.
        if kind in ("refunds", "credits_claimed", "credits_cancelled"):
            continue
        if not _in_range(sale.timestamp.date(), start, end):
            continue
        flows["sales_receipts" if kind == "direct_sales" else "lending_receipts"] += sale.total_amount
        by_method[sale.payment_method] = by_method.get(sale.payment_method, 0.0) + sale.total_amount
    for card in cards:
        # Paid cards are already counted through their Sale row. Individual
        # payment dates are not stored, so the card's start date is used.
        if card.status == "paid" or not card.amount_paid:
            continue
        if _in_range((card.start_date or card.created_at).date(), start, end):
            flows["lending_receipts"] += card.amount_paid
            by_method["Lending payments"] = by_method.get("Lending payments", 0.0) + card.amount_paid
    for e in entries:
        sign = FINANCE_ENTRY_TYPES.get(e.entry_type, 0)
        if sign and _in_range(e.entry_date, start, end):
            flows[e.entry_type] += sign * e.amount

    operating = sum(flows[k] for k in (
        "sales_receipts", "lending_receipts", "other_income", "expense", "stock_purchase", "supplier_payment"))
    investing = flows["fixed_asset"]
    financing = sum(flows[k] for k in ("capital", "drawings", "loan_received", "loan_repayment"))
    return {
        **flows,
        "operating": operating,
        "investing": investing,
        "financing": financing,
        "net_change": operating + investing + financing,
        "by_method": [{"method": m, "amount": a} for m, a in sorted(by_method.items(), key=lambda x: -x[1])],
    }


@app.get("/api/finance/report")
def finance_report(request: Request, start: str = "", end: str = ""):
    """Income statement and cash flow for a period, plus today's balance sheet."""
    start_date, end_date = _parse_report_date(start), _parse_report_date(end)
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=400, detail="The start date must be before the end date")
    today = datetime.utcnow().date()

    with get_session() as session:
        _require_finance_role(request, session)

        products = {p.id: p for p in session.exec(select(Product)).all()}
        batches = {b.id: b for b in session.exec(select(Batch)).all()}
        sales = session.exec(select(Sale)).all()
        sales_by_id = {s.id: s for s in sales}
        items = session.exec(select(SaleItem)).all()
        entries = session.exec(select(FinancialEntry)).all()
        cards = session.exec(select(BorrowCard)).all()
        credits = session.exec(select(StoreCredit)).all()
        borrowers = {a.id: a.full_name for a in session.exec(select(LendingAccount)).all()}
        card_items = session.exec(select(BorrowCardItem)).all()
        damages = session.exec(select(InventoryTransaction).where(InventoryTransaction.type == "damage")).all()

        # --- Normalised sale lines: refunds carry negative quantity/revenue/cost ---
        lines = []
        estimated_costs = 0
        sales_with_items = set()
        last_sold = {}
        for it in items:
            sale = sales_by_id.get(it.sale_id)
            if not sale:
                continue
            sales_with_items.add(sale.id)
            product = products.get(it.product_id)
            is_refund = it.unit_price < 0
            sign = -1 if is_refund else 1
            day = sale.timestamp.date()
            if it.unit_cost is None and _in_range(day, start_date, end_date):
                estimated_costs += 1
            unit_cost = it.unit_cost if it.unit_cost is not None else (product.cost_price if product else 0.0)
            lines.append({
                "date": day,
                "product_id": it.product_id,
                "name": product.name if product else "Unknown Product",
                "category": product.category if product else "Unknown",
                "quantity": sign * it.quantity,
                # A refund is worth its (possibly discounted) credit, not the full price.
                "revenue": float(sale.total_amount if is_refund else it.unit_price * it.quantity),
                "cost": float(sign * it.quantity * unit_cost),
            })
            if not is_refund:
                last_sold[it.product_id] = max(day, last_sold.get(it.product_id, day))

        losses = [
            {"date": t.timestamp.date(), "cost": float(-t.quantity_changed * products[t.product_id].cost_price)}
            for t in damages if t.product_id in products
        ]

        # --- Period statements ---
        income = _income_statement(sales, lines, losses, entries, start_date, end_date)
        previous = None
        if start_date and end_date:
            length = (end_date - start_date).days + 1
            prev_start, prev_end = start_date - timedelta(days=length), start_date - timedelta(days=1)
            previous = _income_statement(sales, lines, losses, entries, prev_start, prev_end)
            previous["start"], previous["end"] = prev_start.isoformat(), prev_end.isoformat()

        cash = _cash_flows(sales, cards, entries, start_date, end_date)
        cash["opening"] = (
            _cash_flows(sales, cards, entries, None, start_date - timedelta(days=1))["net_change"] if start_date else 0.0
        )
        cash["closing"] = cash["opening"] + cash["net_change"]

        # --- Profitability breakdowns ---
        categories: dict[str, dict] = {}
        by_product: dict[int, dict] = {}
        for l in lines:
            if not _in_range(l["date"], start_date, end_date):
                continue
            for bucket, key, name in ((categories, l["category"], l["category"]), (by_product, l["product_id"], l["name"])):
                row = bucket.setdefault(key, {"name": name, "quantity": 0, "revenue": 0.0, "cost": 0.0})
                row["quantity"] += l["quantity"]
                row["revenue"] += l["revenue"]
                row["cost"] += l["cost"]
        for row in [*categories.values(), *by_product.values()]:
            row["profit"] = row["revenue"] - row["cost"]
            row["margin"] = (row["profit"] / row["revenue"] * 100) if row["revenue"] > 0 else None

        months = sorted(
            {s.timestamp.strftime("%Y-%m") for s in sales if _in_range(s.timestamp.date(), start_date, end_date)}
            | {e.entry_date.strftime("%Y-%m") for e in entries
               if e.entry_type in ("expense", "other_income") and _in_range(e.entry_date, start_date, end_date)}
            | {l["date"].strftime("%Y-%m") for l in losses if _in_range(l["date"], start_date, end_date)}
        )
        monthly = []
        for month in months:
            first = datetime.strptime(month, "%Y-%m").date()
            last = (first + timedelta(days=32)).replace(day=1) - timedelta(days=1)
            m = _income_statement(
                sales, lines, losses, entries,
                max(first, start_date) if start_date else first,
                min(last, end_date) if end_date else last,
            )
            monthly.append({"month": month, **{k: m[k] for k in (
                "net_revenue", "cogs", "gross_profit", "inventory_losses", "total_expenses", "other_income", "net_profit")}})

        # --- Inventory position (today) ---
        inventory: dict[str, dict] = {}
        expired_value = slow_value = 0.0
        slow_cutoff = today - timedelta(days=90)
        for p in products.values():
            cost_value = float(p.current_stock * p.cost_price)
            row = inventory.setdefault(p.category, {"name": p.category, "products": 0, "units": 0, "cost_value": 0.0, "retail_value": 0.0})
            row["products"] += 1
            row["units"] += p.current_stock
            row["cost_value"] += cost_value
            row["retail_value"] += float(p.current_stock * p.selling_price)
            batch = batches.get(p.batch_id) if p.is_batch_tracked and p.batch_id else None
            if batch and _expiry_state(batch.expiry_date, today)[0]:
                expired_value += cost_value
            sold = last_sold.get(p.id)
            if p.current_stock > 0 and p.created_at.date() <= slow_cutoff and (sold is None or sold < slow_cutoff):
                slow_value += cost_value
        inventory_rows = sorted(inventory.values(), key=lambda r: -r["cost_value"])
        inventory_value = sum(r["cost_value"] for r in inventory_rows)
        retail_value = sum(r["retail_value"] for r in inventory_rows)

        # --- Lending position (today) ---
        open_cards = {c.id: c for c in cards if c.status not in ("paid", "cancelled")}
        goods_on_credit = sum(
            float(ci.quantity * products[ci.product_id].cost_price)
            for ci in card_items
            if ci.borrow_card_id in open_cards
            and open_cards[ci.borrow_card_id].borrow_type == "sales_credit"
            and ci.product_id in products
        )
        open_deposits = float(sum(c.amount_paid for c in open_cards.values()))
        cancelled_deposits = float(sum(c.amount_paid for c in cards if c.status == "cancelled"))
        aging = {"not_due": 0.0, "days_1_30": 0.0, "days_31_60": 0.0, "days_61_90": 0.0, "over_90": 0.0}
        receivables = []
        for c in open_cards.values():
            balance = float(max(0.0, c.total_amount - c.amount_paid))
            overdue = max(0, (today - c.end_date.date()).days) if c.end_date else 0
            # Layaway goods are still in the shop, so nothing is owed for them yet.
            if c.borrow_type == "sales_credit":
                bucket = ("not_due" if overdue == 0 else "days_1_30" if overdue <= 30
                          else "days_31_60" if overdue <= 60 else "days_61_90" if overdue <= 90 else "over_90")
                aging[bucket] += balance
            receivables.append({
                "card_code": c.card_code,
                "borrower": borrowers.get(c.lending_account_id, ""),
                "borrow_type": c.borrow_type,
                "total": float(c.total_amount),
                "paid": float(c.amount_paid),
                "balance": balance,
                "due_date": c.end_date.date().isoformat() if c.end_date else None,
                "days_overdue": overdue,
            })
        receivables.sort(key=lambda r: (-r["days_overdue"], -r["balance"]))

        # --- Balance sheet (today, since the first record) ---
        def entry_total(*types):
            return float(sum(e.amount for e in entries if e.entry_type in types))

        lifetime = _income_statement(sales, lines, losses, entries)
        cash_balance = _cash_flows(sales, cards, entries)["net_change"]
        fixed_assets = entry_total("fixed_asset")
        current_assets = cash_balance + inventory_value + goods_on_credit
        total_assets = current_assets + fixed_assets

        today_iso = today.isoformat()
        unclaimed = [c for c in credits if c.status == "unclaimed"]
        credits_expired = float(sum(c.amount for c in unclaimed if c.expiry_date and c.expiry_date < today_iso))
        credits_active = float(sum(c.amount for c in unclaimed)) - credits_expired
        supplier_payable = entry_total("supplier_credit") - entry_total("supplier_payment")
        loans = entry_total("loan_received") - entry_total("loan_repayment")
        current_liabilities = credits_active + credits_expired + open_deposits + cancelled_deposits + supplier_payable
        total_liabilities = current_liabilities + loans

        capital = entry_total("capital")
        drawings = entry_total("drawings")
        # Stock that entered the shop without a recorded purchase was, in
        # effect, put in by the owner. Without this line it would look like
        # it came from nowhere.
        stock_contribution = (
            inventory_value + goods_on_credit + lifetime["cogs"] + lifetime["inventory_losses"]
            - entry_total("stock_purchase", "supplier_credit")
        )
        total_equity = capital + stock_contribution - drawings + lifetime["net_profit"]
        difference = round(total_assets - total_liabilities - total_equity, 2) + 0.0

        balance_sheet = {
            "as_of": today_iso,
            "assets": {
                "cash": cash_balance,
                "inventory": inventory_value,
                "goods_on_credit": goods_on_credit,
                "current": current_assets,
                "fixed": fixed_assets,
                "total": total_assets,
            },
            "liabilities": {
                "store_credits": credits_active,
                "store_credits_expired": credits_expired,
                "customer_deposits": open_deposits,
                "cancelled_deposits": cancelled_deposits,
                "supplier_payable": supplier_payable,
                "current": current_liabilities,
                "loans": loans,
                "total": total_liabilities,
            },
            "equity": {
                "capital": capital,
                "stock_contribution": stock_contribution,
                "drawings": -drawings,
                "retained_earnings": lifetime["net_profit"],
                "total": total_equity,
            },
            "difference": difference,
        }

        # --- Things that make the numbers less reliable ---
        bare = [
            s for s in sales
            if s.id not in sales_with_items and s.total_amount > 0
            and SALE_KINDS.get(s.payment_method, "direct_sales") in ("direct_sales", "credit_sales", "layaway_sales")
            and _in_range(s.timestamp.date(), start_date, end_date)
        ]
        warnings = []
        if bare:
            warnings.append({"code": "sales_without_items", "count": len(bare), "amount": float(sum(s.total_amount for s in bare))})
        if estimated_costs:
            warnings.append({"code": "estimated_costs", "count": estimated_costs})
        if not any(e.entry_type == "expense" for e in entries):
            warnings.append({"code": "no_expenses"})
        if not any(e.entry_type in ("capital", "stock_purchase", "supplier_credit") for e in entries):
            warnings.append({"code": "no_funding"})
        if cancelled_deposits:
            warnings.append({"code": "cancelled_deposits", "amount": cancelled_deposits})
        if difference:
            warnings.append({"code": "unreconciled", "amount": difference})

        return _round_money({
            "period": {"start": start or None, "end": end or None},
            "income_statement": income,
            "previous": previous,
            "cash_flow": cash,
            "balance_sheet": balance_sheet,
            "monthly": monthly,
            "categories": sorted(categories.values(), key=lambda r: -r["profit"]),
            "products": sorted(by_product.values(), key=lambda r: -r["profit"]),
            "inventory": {
                "categories": inventory_rows,
                "cost_value": inventory_value,
                "retail_value": retail_value,
                "potential_profit": retail_value - inventory_value,
                "expired_value": expired_value,
                "slow_moving_value": slow_value,
            },
            "receivables": {
                "cards": receivables,
                "aging": aging,
                "total": float(sum(aging.values())),
                "layaway_balance": float(sum(r["balance"] for r in receivables if r["borrow_type"] == "layaway")),
            },
            "ratios": {
                "gross_margin": income["gross_margin"],
                "net_margin": income["net_margin"],
                "current_ratio": (current_assets / current_liabilities) if current_liabilities > 0 else None,
                "debt_to_equity": (total_liabilities / total_equity) if total_equity > 0 else None,
                "inventory_turnover": (income["cogs"] / inventory_value) if inventory_value > 0 else None,
            },
            "warnings": warnings,
        })


# ─── LENDING FEATURE ENDPOINTS ───────────────────────────────────────────────

def _refresh_all_card_statuses():
    """Apply date-driven status changes (missed installment / expired) to all active cards."""
    with get_session() as session:
        cards = session.exec(select(BorrowCard)).all()
        for card in cards:
            _auto_update_card_status(session, card)


@app.get("/api/lending/stats")
def lending_stats():
    _refresh_all_card_statuses()
    with engine.connect() as conn:
        sc_paid = float((conn.execute(text("SELECT COALESCE(SUM(total_amount),0) as t FROM borrow_card WHERE borrow_type='sales_credit' AND status='paid'")).mappings().first() or {}).get("t", 0))
        sc_unpaid = float((conn.execute(text("SELECT COALESCE(SUM(total_amount - amount_paid),0) as t FROM borrow_card WHERE borrow_type='sales_credit' AND status='unpaid'")).mappings().first() or {}).get("t", 0))
        sc_expired = int((conn.execute(text("SELECT COUNT(*) as c FROM borrow_card WHERE borrow_type='sales_credit' AND status='expired'")).mappings().first() or {}).get("c", 0))
        sc_missed = int((conn.execute(text("SELECT COUNT(*) as c FROM borrow_card WHERE borrow_type='sales_credit' AND status='missed_installment'")).mappings().first() or {}).get("c", 0))
        sc_cancelled = int((conn.execute(text("SELECT COUNT(*) as c FROM borrow_card WHERE borrow_type='sales_credit' AND status='cancelled'")).mappings().first() or {}).get("c", 0))
        sc_pending = int((conn.execute(text("SELECT COUNT(*) as c FROM borrow_card WHERE borrow_type='sales_credit' AND status='pending'")).mappings().first() or {}).get("c", 0))
        lw_paid = float((conn.execute(text("SELECT COALESCE(SUM(total_amount),0) as t FROM borrow_card WHERE borrow_type='layaway' AND status='paid'")).mappings().first() or {}).get("t", 0))
        lw_unpaid = float((conn.execute(text("SELECT COALESCE(SUM(total_amount - amount_paid),0) as t FROM borrow_card WHERE borrow_type='layaway' AND status='unpaid'")).mappings().first() or {}).get("t", 0))
        lw_expired = int((conn.execute(text("SELECT COUNT(*) as c FROM borrow_card WHERE borrow_type='layaway' AND status='expired'")).mappings().first() or {}).get("c", 0))
        lw_missed = int((conn.execute(text("SELECT COUNT(*) as c FROM borrow_card WHERE borrow_type='layaway' AND status='missed_installment'")).mappings().first() or {}).get("c", 0))
        lw_cancelled = int((conn.execute(text("SELECT COUNT(*) as c FROM borrow_card WHERE borrow_type='layaway' AND status='cancelled'")).mappings().first() or {}).get("c", 0))
        lw_pending = int((conn.execute(text("SELECT COUNT(*) as c FROM borrow_card WHERE borrow_type='layaway' AND status='pending'")).mappings().first() or {}).get("c", 0))
    return {
        "sales_credit": {"amount_paid": sc_paid, "amount_unpaid": sc_unpaid, "expired": sc_expired, "missed_installment": sc_missed, "cancelled": sc_cancelled, "pending": sc_pending},
        "layaway": {"amount_paid": lw_paid, "amount_unpaid": lw_unpaid, "expired": lw_expired, "missed_installment": lw_missed, "cancelled": lw_cancelled, "pending": lw_pending},
    }


@app.get("/api/lending/accounts/search")
def search_lending_accounts(q: str = "", status: str = ""):
    with get_session() as session:
        if q.strip():
            like = f"%{q.strip()}%"
            accounts = session.exec(
                select(LendingAccount).where(
                    (LendingAccount.full_name.contains(q.strip())) |
                    (LendingAccount.government_id_number.contains(q.strip())) |
                    (LendingAccount.barcode.contains(q.strip()))
                )
            ).all()
        else:
            accounts = session.exec(select(LendingAccount)).all()

        results = []
        for acc in accounts:
            acc_dict = {
                "id": acc.id, "barcode": acc.barcode, "full_name": acc.full_name,
                "sex": acc.sex, "date_of_birth": acc.date_of_birth,
                "place_of_birth": acc.place_of_birth, "address": acc.address,
                "contact": acc.contact, "email": acc.email,
                "max_lending_amount": acc.max_lending_amount,
                "outstanding_amount": 0.0,
                "government_id_number": acc.government_id_number,
                "government_id_type": acc.government_id_type,
                "id_front_image": acc.id_front_image, "id_back_image": acc.id_back_image,
                "created_at": acc.created_at.isoformat() if acc.created_at else None,
                "borrow_cards": [],
            }
            cards = session.exec(
                select(BorrowCard).where(BorrowCard.lending_account_id == acc.id)
            ).all()
            for card in cards:
                _auto_update_card_status(session, card)
            acc_dict["outstanding_amount"] = round(
                sum(
                    max(0, float(c.total_amount) - float(c.amount_paid))
                    for c in cards if c.status not in ("paid", "cancelled")
                ),
                2,
            )
            for card in cards:
                if status.strip() and card.status != status.strip():
                    continue
                acc_dict["borrow_cards"].append({
                    "id": card.id, "card_code": card.card_code,
                    "borrow_type": card.borrow_type, "status": card.status,
                    "total_amount": card.total_amount,
                    "downpayment_percentage": card.downpayment_percentage,
                    "downpayment_amount": card.downpayment_amount,
                    "amount_paid": card.amount_paid, "late_fee": card.late_fee,
                    "late_fee_applied": card.late_fee_applied,
                    "next_installment_date": card.next_installment_date.isoformat() if card.next_installment_date else None,
                    "duration_type": card.duration_type, "duration_value": card.duration_value,
                    "installment_interval": card.installment_interval,
                    "installment_value": card.installment_value,
                    "installment_amount": card.installment_amount,
                    "total_installments": card.total_installments,
                    "paid_installments": card.paid_installments,
                    "downpayment_paid": card.downpayment_paid,
                    "start_date": card.start_date.isoformat() if card.start_date else None,
                    "end_date": card.end_date.isoformat() if card.end_date else None,
                    "created_at": card.created_at.isoformat() if card.created_at else None,
                })
            results.append(acc_dict)
    return results


ID_TYPES = ("national_id", "driving_license", "passport")


class IdCheckRequest(BaseModel):
    image: str
    side: str = "front"
    id_type: str = ""
    id_number: str = ""
    full_name: str = ""


@app.post("/api/lending/check-id")
def check_id_document(body: IdCheckRequest):
    """Tell whether a picture shows an ID, so the form can warn before saving."""
    return id_check.check_id_image(
        body.image, "back" if body.side == "back" else "front", body.id_type, body.id_number, body.full_name,
    )


def _clean_lending_account(request: Request, session, data: dict, current: LendingAccount | None = None) -> dict:
    """Check a lending account form, including that new ID pictures show an ID."""
    checks = {
        "full_name": lambda v: validation.clean_name(v, "Full name", required=True),
        "sex": validation.clean_text,
        "date_of_birth": lambda v: validation.clean_date(v, "Date of birth", past=True),
        "place_of_birth": validation.clean_text,
        "address": validation.clean_text,
        "contact": lambda v: validation.clean_phone(v, "Contact"),
        "email": lambda v: validation.clean_email(v),
        "max_lending_amount": lambda v: validation.clean_number(v, "Maximum lending amount"),
        "government_id_number": validation.clean_text,
        "government_id_type": validation.clean_text,
        "id_front_image": validation.clean_text,
        "id_back_image": validation.clean_text,
    }
    values = {
        field: check(data.get(field)) for field, check in checks.items() if current is None or field in data
    }

    if values.get("sex") not in (None, "", "Male", "Female"):
        raise HTTPException(status_code=400, detail="Sex must be Male or Female")
    if "government_id_type" in values and values["government_id_type"] not in ID_TYPES:
        raise HTTPException(status_code=400, detail="Choose the type of government ID")
    if "government_id_number" in values:
        number = values["government_id_number"]
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 /-]{3,29}", number) or not re.search(r"\d", number):
            raise HTTPException(status_code=400, detail="Government ID number must be 4 to 30 letters and digits")
        clash = session.exec(select(LendingAccount).where(LendingAccount.government_id_number == number)).first()
        if clash and (current is None or clash.id != current.id):
            raise HTTPException(status_code=400, detail="A lending account with this Government ID number already exists.")
    if current is None and not values["id_front_image"]:
        raise HTTPException(status_code=400, detail="A photo of the front of the ID document is required")

    for side in ("front", "back"):
        field = f"id_{side}_image"
        image = values.get(field)
        if not image or (current is not None and image == getattr(current, field)):
            continue
        result = id_check.check_id_image(
            image, side, values.get("government_id_type") or (current.government_id_type if current else ""),
        )
        if result["ok"]:
            continue
        # The reader can fail on a worn but genuine card, so an administrator who
        # has seen it may accept the picture. That decision is logged.
        actor, actor_id = _request_actor(request, session)
        user = session.get(User, actor_id) if actor_id else None
        if data.get("id_override") and result["code"] not in ("bad_file", "too_large") and user and user.role == "admin":
            log_activity(actor, actor_id, "ID_CHECK_OVERRIDE",
                         f"Accepted the {side} ID picture of {values.get('full_name') or current.full_name} despite: {result['message']}")
            continue
        raise HTTPException(status_code=400, detail=f"ID document ({side}): {result['message']}")
    return values


@app.post("/api/lending/accounts")
def create_lending_account(request: Request, data: dict):
    barcode = f"LEN{uuid.uuid4().hex[:10].upper()}"
    with get_session() as session:
        acc = LendingAccount(barcode=barcode, **_clean_lending_account(request, session, data))
        session.add(acc)
        session.commit()
        session.refresh(acc)
        actor, actor_id = _request_actor(request, session)
        log_activity(actor, actor_id, "LENDING_ACCOUNT_CREATE", f"Created lending account {acc.full_name} ({barcode})")
        return {"id": acc.id, "barcode": acc.barcode, "message": "Lending account created successfully."}


@app.get("/api/lending/accounts/{account_id}")
def get_lending_account(account_id: int):
    with get_session() as session:
        acc = session.get(LendingAccount, account_id)
        if not acc:
            raise HTTPException(status_code=404, detail="Lending account not found.")
        cards = session.exec(select(BorrowCard).where(BorrowCard.lending_account_id == acc.id)).all()
        for c in cards:
            _auto_update_card_status(session, c)
        return {
            "id": acc.id, "barcode": acc.barcode, "full_name": acc.full_name,
            "sex": acc.sex, "date_of_birth": acc.date_of_birth,
            "place_of_birth": acc.place_of_birth, "address": acc.address,
            "contact": acc.contact, "email": acc.email,
            "max_lending_amount": acc.max_lending_amount,
            "government_id_number": acc.government_id_number,
            "government_id_type": acc.government_id_type,
            "id_front_image": acc.id_front_image, "id_back_image": acc.id_back_image,
            "created_at": acc.created_at.isoformat() if acc.created_at else None,
            "borrow_cards": [{
                "id": c.id, "card_code": c.card_code, "borrow_type": c.borrow_type,
                "status": c.status, "total_amount": c.total_amount,
                "amount_paid": c.amount_paid, "late_fee": c.late_fee,
                "late_fee_applied": c.late_fee_applied,
                "next_installment_date": c.next_installment_date.isoformat() if c.next_installment_date else None,
                "duration_type": c.duration_type, "duration_value": c.duration_value,
                "installment_interval": c.installment_interval,
                "installment_value": c.installment_value,
                "installment_amount": c.installment_amount,
                "total_installments": c.total_installments,
                "paid_installments": c.paid_installments,
                "downpayment_paid": c.downpayment_paid,
                "start_date": c.start_date.isoformat() if c.start_date else None,
                "end_date": c.end_date.isoformat() if c.end_date else None,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            } for c in cards],
        }


@app.put("/api/lending/accounts/{account_id}")
def update_lending_account(request: Request, account_id: int, data: dict):
    with get_session() as session:
        acc = session.get(LendingAccount, account_id)
        if not acc:
            raise HTTPException(status_code=404, detail="Lending account not found.")
        for field, value in _clean_lending_account(request, session, data, acc).items():
            setattr(acc, field, value)
        acc.updated_at = datetime.utcnow()
        session.add(acc)
        session.commit()
    return {"message": "Lending account updated."}


@app.delete("/api/lending/accounts/{account_id}")
def delete_lending_account(account_id: int):
    with get_session() as session:
        acc = session.get(LendingAccount, account_id)
        if not acc:
            raise HTTPException(status_code=404, detail="Lending account not found.")
        cards = session.exec(select(BorrowCard).where(BorrowCard.lending_account_id == acc.id)).all()
        for card in cards:
            items = session.exec(select(BorrowCardItem).where(BorrowCardItem.borrow_card_id == card.id)).all()
            for item in items:
                session.delete(item)
            session.delete(card)
        session.delete(acc)
        session.commit()
    return {"message": "Lending account deleted."}


def _borrow_interval_days(unit: str, value: int) -> int:
    """Convert a duration/interval unit + value into days (30-day months)."""
    try:
        value = int(value)
    except (TypeError, ValueError):
        value = 0
    if unit == "day":
        return value
    if unit == "month":
        return value * 30
    if unit == "year":
        return value * 365
    return 0


def _auto_update_card_status(session, card):
    """
    Lazily apply date-driven status changes:
    - Not fully paid past the lending end date  -> expired
    - Not updated (no payment) past the next installment date -> missed_installment
    Persists any change and returns the updated status.
    """
    if not card or card.status in ("paid", "cancelled"):
        return card.status if card else None
    now = datetime.utcnow()
    changed = False
    if card.end_date and now > card.end_date and card.amount_paid < card.total_amount:
        if card.status != "expired":
            card.status = "expired"
            changed = True
    elif (
        card.next_installment_date
        and card.total_installments > 0
        and now > card.next_installment_date
        and card.amount_paid < card.total_amount
    ):
        if card.status not in ("expired",):
            card.status = "missed_installment"
            changed = True
    if changed:
        card.updated_at = now
        session.add(card)
        session.commit()
    return card.status


@app.post("/api/lending/cards")
def create_borrow_card(request: Request, data: dict):
    import uuid
    card_code = f"BC{uuid.uuid4().hex[:10].upper()}"
    account_id = data.get("lending_account_id")
    items_data = data.get("items", [])
    if not account_id or not items_data:
        raise HTTPException(status_code=400, detail="Account and items are required.")
    for item in items_data:
        item["quantity"] = validation.clean_number(item.get("quantity", 1), "Quantity", minimum=1, whole=True)
        item["unit_price"] = validation.clean_number(item.get("unit_price"), "Unit price")
    downpayment_pct = validation.clean_number(data.get("downpayment_percentage"), "Down payment", maximum=100)
    duration_value = validation.clean_number(data.get("duration_value", 1), "Duration", minimum=1, maximum=3650, whole=True)
    installment_value = validation.clean_number(data.get("installment_value"), "Installment interval", maximum=3650, whole=True)

    with get_session() as session:
        acc = session.get(LendingAccount, account_id)
        if not acc:
            raise HTTPException(status_code=404, detail="Lending account not found.")

        actor, actor_id = _request_actor(request, session)
        total = round(sum(item.get("quantity", 1) * item.get("unit_price", 0) for item in items_data), 2)

        outstanding = sum(
            max(0, float(c.total_amount) - float(c.amount_paid))
            for c in session.exec(select(BorrowCard).where(BorrowCard.lending_account_id == acc.id)).all()
            if c.status not in ("paid", "cancelled")
        )
        if acc.max_lending_amount and (total + outstanding) > acc.max_lending_amount:
            raise HTTPException(
                status_code=400,
                detail=f"Borrow total ({total}) plus outstanding balance ({outstanding}) exceeds the borrower's max lending amount ({acc.max_lending_amount}).",
            )

        downpayment_amount = round(total * downpayment_pct / 100, 2)

        now = datetime.utcnow()
        duration_type = data.get("duration_type", "month")
        duration_days = _borrow_interval_days(duration_type, duration_value) or 30
        end_date = now + timedelta(days=duration_days)

        borrow_type = data.get("borrow_type", "sales_credit")
        installment_interval = data.get("installment_interval", "none")

        balance = round(total - downpayment_amount, 2)
        total_installments = 0
        installment_amount = 0.0
        next_installment_date = None
        interval_days = _borrow_interval_days(installment_interval, installment_value)
        if interval_days > 0:
            total_installments = max(1, round(duration_days / interval_days))
            installment_amount = round(balance / total_installments, 2)
            next_installment_date = now + timedelta(days=interval_days)

        card = BorrowCard(
            card_code=card_code,
            lending_account_id=account_id,
            borrow_type=borrow_type,
            status="pending",
            total_amount=total,
            downpayment_percentage=downpayment_pct,
            downpayment_amount=downpayment_amount,
            amount_paid=downpayment_amount,
            late_fee=validation.clean_number(data.get("late_fee"), "Late fee"),
            duration_type=duration_type,
            duration_value=duration_value,
            installment_interval=installment_interval,
            installment_value=installment_value,
            installment_amount=installment_amount,
            total_installments=total_installments,
            paid_installments=0,
            downpayment_paid=downpayment_amount > 0,
            next_installment_date=next_installment_date,
            start_date=now,
            end_date=end_date,
            created_by=actor_id,
        )
        session.add(card)
        session.flush()

        for item in items_data:
            product_id = item.get("product_id")
            product = session.get(Product, product_id)
            if not product:
                continue
            if product.is_batch_tracked and product.batch_id:
                batch = session.get(Batch, product.batch_id)
                if batch and _expiry_state(batch.expiry_date)[0]:
                    raise HTTPException(status_code=400, detail=f"{product.name} has expired and cannot be lent")
            qty = int(item.get("quantity", 1))
            unit_price = float(item.get("unit_price", product.selling_price))
            bci = BorrowCardItem(
                borrow_card_id=card.id,
                product_id=product_id,
                product_barcode=product.barcode,
                product_name=product.name,
                quantity=qty,
                unit_price=unit_price,
                subtotal=qty * unit_price,
            )
            session.add(bci)

            if borrow_type == "layaway":
                available = product.current_stock - (product.on_hold or 0)
                if qty > available:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Not enough available stock for '{product.name}' (available: {available}).",
                    )
                product.on_hold = (product.on_hold or 0) + qty
                session.add(product)
            elif borrow_type == "sales_credit":
                available = product.current_stock - (product.on_hold or 0)
                if qty > available:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Not enough available stock for '{product.name}' (available: {available}).",
                    )
                product.current_stock = max(0, product.current_stock - qty)
                session.add(InventoryTransaction(
                    product_id=product.id,
                    quantity_changed=-qty,
                    type="sale",
                    user_id=actor_id or 0,
                ))

        session.commit()
        session.refresh(card)
        log_activity(actor, actor_id, "BORROW_CARD_CREATE", f"Created borrow card {card_code} for {acc.full_name} ({borrow_type})")
        return {
            "id": card.id, "card_code": card.card_code, "total": total,
            "downpayment_amount": downpayment_amount, "amount_due": balance,
            "installment_amount": installment_amount, "total_installments": total_installments,
            "next_installment_date": next_installment_date.isoformat() if next_installment_date else None,
            "message": "Borrow card created successfully.",
        }


@app.get("/api/lending/cards/{card_id}")
def get_borrow_card(card_id: int):
    with get_session() as session:
        card = session.get(BorrowCard, card_id)
        if not card:
            raise HTTPException(status_code=404, detail="Borrow card not found.")
        _auto_update_card_status(session, card)
        items = session.exec(select(BorrowCardItem).where(BorrowCardItem.borrow_card_id == card.id)).all()
        acc = session.get(LendingAccount, card.lending_account_id)
        return {
            "id": card.id, "card_code": card.card_code, "sale_invoice": card.sale_invoice,
            "lending_account_id": card.lending_account_id,
            "borrower_name": acc.full_name if acc else "",
            "borrow_type": card.borrow_type, "status": card.status,
            "total_amount": card.total_amount,
            "downpayment_percentage": card.downpayment_percentage,
            "downpayment_amount": card.downpayment_amount,
            "amount_paid": card.amount_paid, "late_fee": card.late_fee,
            "late_fee_applied": card.late_fee_applied,
            "amount_due": round(float(card.total_amount) - float(card.amount_paid), 2),
            "duration_type": card.duration_type, "duration_value": card.duration_value,
            "installment_interval": card.installment_interval,
            "installment_value": card.installment_value,
            "installment_amount": card.installment_amount,
            "total_installments": card.total_installments,
            "paid_installments": card.paid_installments,
            "downpayment_paid": card.downpayment_paid,
            "next_installment_date": card.next_installment_date.isoformat() if card.next_installment_date else None,
            "cancelled_at": card.cancelled_at.isoformat() if card.cancelled_at else None,
            "paid_at": card.paid_at.isoformat() if card.paid_at else None,
            "start_date": card.start_date.isoformat() if card.start_date else None,
            "end_date": card.end_date.isoformat() if card.end_date else None,
            "created_at": card.created_at.isoformat() if card.created_at else None,
            "items": [{
                "id": it.id, "product_id": it.product_id,
                "product_barcode": it.product_barcode, "product_name": it.product_name,
                "quantity": it.quantity, "unit_price": it.unit_price, "subtotal": it.subtotal,
            } for it in items],
        }


@app.put("/api/lending/cards/{card_id}/status")
def update_card_status(card_id: int, data: dict):
    new_status = data.get("status", "")
    valid = ["pending", "paid", "unpaid", "missed_installment", "expired", "cancelled"]
    if new_status not in valid:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {', '.join(valid)}")
    with get_session() as session:
        card = session.get(BorrowCard, card_id)
        if not card:
            raise HTTPException(status_code=404, detail="Borrow card not found.")
        _auto_update_card_status(session, card)
        if card.status in ("paid", "cancelled") and new_status != card.status:
            raise HTTPException(status_code=400, detail=f"Cannot change status of a {card.status} borrow card.")

        if new_status == "cancelled":
            items = session.exec(select(BorrowCardItem).where(BorrowCardItem.borrow_card_id == card.id)).all()
            for it in items:
                product = session.get(Product, it.product_id)
                if not product:
                    continue
                if card.borrow_type == "layaway":
                    product.on_hold = max(0, (product.on_hold or 0) - it.quantity)
                else:
                    product.current_stock = product.current_stock + it.quantity
                    session.add(InventoryTransaction(
                        product_id=product.id, quantity_changed=it.quantity,
                        type="restock", user_id=card.created_by or 0,
                    ))
                session.add(product)
            card.cancelled_at = datetime.utcnow()
            card.next_installment_date = None

        if new_status == "paid":
            card.amount_paid = card.total_amount
            card.downpayment_paid = True
            card.paid_installments = card.total_installments
            card.next_installment_date = None
            card.paid_at = datetime.utcnow()
            _finalize_borrow_card_sale(session, card)

        card.status = new_status
        card.updated_at = datetime.utcnow()
        session.add(card)
        session.commit()
        result_total_amount = card.total_amount
    return {"message": f"Card status updated to {new_status}.", "status": new_status, "total_amount": result_total_amount}


@app.put("/api/lending/cards/{card_id}/payment")
def record_payment(card_id: int, data: dict):
    amount = validation.clean_number(data.get("amount"), "Payment amount")
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Payment amount must be positive.")
    with get_session() as session:
        card = session.get(BorrowCard, card_id)
        if not card:
            raise HTTPException(status_code=404, detail="Borrow card not found.")
        if card.status in ("paid", "cancelled"):
            raise HTTPException(status_code=400, detail="Cannot record payment on a paid or cancelled card.")

        _auto_update_card_status(session, card)

        # Late fee is applied when the borrower finally updates a
        # missed-installment / expired card (added once to the total).
        fee_added = 0.0
        if card.status in ("missed_installment", "expired") and not card.late_fee_applied and card.late_fee > 0:
            card.total_amount = round(card.total_amount + card.late_fee, 2)
            card.late_fee_applied = True
            fee_added = card.late_fee

        card.amount_paid = round(card.amount_paid + amount, 2)
        if not card.downpayment_paid and card.amount_paid >= card.downpayment_amount:
            card.downpayment_paid = True
        if card.downpayment_paid and card.total_installments > 0:
            paid_full_inst = max(0, card.amount_paid - card.downpayment_amount)
            card.paid_installments = min(card.total_installments, int(paid_full_inst // card.installment_amount) if card.installment_amount > 0 else 0)
        elif card.downpayment_paid and card.total_installments == 0:
            card.paid_installments = 1 if card.amount_paid > card.downpayment_amount else 0

        # Next installment due date, recomputed from the paid installment count.
        interval_days = _borrow_interval_days(card.installment_interval, card.installment_value)
        if interval_days > 0 and card.total_installments > 0:
            base = card.start_date or datetime.utcnow()
            if card.paid_installments >= card.total_installments:
                card.next_installment_date = None
            else:
                card.next_installment_date = base + timedelta(days=interval_days * (card.paid_installments + 1))

        if card.amount_paid >= card.total_amount:
            card.status = "paid"
            card.amount_paid = card.total_amount
            card.downpayment_paid = True
            card.paid_installments = card.total_installments
            card.next_installment_date = None
            card.paid_at = datetime.utcnow()
            _finalize_borrow_card_sale(session, card)
        else:
            # The card stays pending until fully paid, even after installments.
            card.status = "pending"

        card.updated_at = datetime.utcnow()
        session.add(card)
        session.commit()
        result_amount_paid = card.amount_paid
        result_status = card.status
        result_paid_installments = card.paid_installments
    return {
        "message": "Payment recorded.",
        "amount_paid": result_amount_paid,
        "status": result_status,
        "paid_installments": result_paid_installments,
        "late_fee_added": fee_added,
    }


@app.put("/api/lending/cards/{card_id}/extend")
def extend_borrow_card(card_id: int, data: dict):
    new_end_date_raw = data.get("end_date")
    if not new_end_date_raw:
        raise HTTPException(status_code=400, detail="New end date is required.")
    with get_session() as session:
        card = session.get(BorrowCard, card_id)
        if not card:
            raise HTTPException(status_code=404, detail="Borrow card not found.")
        if card.status in ("paid", "cancelled"):
            raise HTTPException(status_code=400, detail="Cannot extend a paid or cancelled borrow card.")
        if isinstance(new_end_date_raw, str):
            try:
                if len(new_end_date_raw) == 10:
                    new_end = datetime.strptime(new_end_date_raw, "%Y-%m-%d")
                else:
                    new_end = datetime.fromisoformat(new_end_date_raw)
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid end date format.")
        else:
            new_end = new_end_date_raw
        if new_end <= datetime.utcnow():
            raise HTTPException(status_code=400, detail="New end date must be in the future.")
        card.end_date = new_end
        if card.status in ("expired", "missed_installment"):
            card.status = "pending"
        card.updated_at = datetime.utcnow()
        session.add(card)
        session.commit()
        log_activity("", card.created_by, "BORROW_CARD_EXTEND", f"Extended borrow card {card.card_code} to {new_end.isoformat()}")
        return {"message": "Borrow card extended.", "end_date": new_end.isoformat(), "status": card.status}


def _finalize_borrow_card_sale(session, card):
    """Create the sale record for a fully paid borrow card and release inventory."""
    items = session.exec(select(BorrowCardItem).where(BorrowCardItem.borrow_card_id == card.id)).all()
    user = session.get(User, card.created_by)
    cashier_username = user.username if user else ""
    invoice = f"LC{int(datetime.utcnow().timestamp()*1000)}"
    sale = Sale(
        invoice_number=invoice,
        total_amount=card.total_amount,
        payment_method="Sales Credit" if card.borrow_type == "sales_credit" else "Layaway",
        cashier_id=card.created_by or 1,
    )
    card.sale_invoice = invoice
    session.add(sale)
    session.flush()
    for it in items:
        product = session.get(Product, it.product_id)
        session.add(SaleItem(
            sale_id=sale.id, product_id=it.product_id,
            quantity=it.quantity, unit_price=it.unit_price,
            unit_cost=product.cost_price if product else None,
        ))
        if card.borrow_type == "layaway":
            if product:
                product.on_hold = max(0, (product.on_hold or 0) - it.quantity)
                product.current_stock = max(0, product.current_stock - it.quantity)
                session.add(InventoryTransaction(
                    product_id=product.id, quantity_changed=-it.quantity,
                    type="sale", user_id=card.created_by or 0,
                ))
    log_activity(cashier_username, card.created_by, "SALE", f"{card.borrow_type} payment completed: {card.card_code} → Sale {invoice}")


@app.get("/api/lending/cards/{card_id}/items")
def get_card_items(card_id: int):
    with get_session() as session:
        items = session.exec(select(BorrowCardItem).where(BorrowCardItem.borrow_card_id == card_id)).all()
        return [{
            "id": it.id, "product_id": it.product_id,
            "product_barcode": it.product_barcode, "product_name": it.product_name,
            "quantity": it.quantity, "unit_price": it.unit_price, "subtotal": it.subtotal,
        } for it in items]


# launch.py asks every few seconds; keep that out of the log.
logging.getLogger("uvicorn.access").addFilter(lambda record: "/api/health" not in record.getMessage())


@app.get("/api/health")
def health():
    return {"app": "venda-v1"}  # Venda 2 may be running on this computer too


class FrontendFiles(StaticFiles):
    """The built frontend. Page addresses such as /sales are handled by index.html."""

    async def get_response(self, path, scope):
        response = await self._find(path, scope)
        # Without this, browsers may keep showing the previous version after an
        # update. Unchanged files are still not sent again.
        response.headers["Cache-Control"] = "no-cache"
        return response

    async def _find(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            first, last = path.replace("\\", "/").split("/")[0], os.path.basename(path)
            if exc.status_code != 404 or first == "api" or "." in last:
                raise
            return await super().get_response("index.html", scope)


# Mount static frontend AFTER all API routes so /api/* routes always take priority
if os.path.isdir(static_dir):
    app.mount("/", FrontendFiles(directory=static_dir, html=True), name="frontend")


def start_api_server(port: int = 8000):
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="info")


def _prepare_packaged_app() -> None:
    """Undo two things about packaged programs that break the app."""
    if not getattr(sys, "frozen", False):
        return
    # PyInstaller points this at its own libraries, which breaks the programs
    # we start (the browser, lp). It is only read when a process starts.
    original = os.environ.pop("LD_LIBRARY_PATH_ORIG", None)
    if original:
        os.environ["LD_LIBRARY_PATH"] = original
    else:
        os.environ.pop("LD_LIBRARY_PATH", None)
    # Written at once, so that nothing is lost when the program is ended.
    for stream in (sys.stdout, sys.stderr):
        if stream is not None:
            stream.reconfigure(line_buffering=True)
    # The Windows program has no console: without an output, logging fails and
    # the server cannot start. Keep the messages in the data folder instead.
    if sys.stdout is None or sys.stderr is None:
        path = os.path.join(os.path.dirname(engine.url.database), "venda.log")
        try:
            too_big = os.path.getsize(path) > 2_000_000
        except OSError:
            too_big = False
        try:
            log = open(path, "w" if too_big else "a", encoding="utf-8", errors="replace", buffering=1)
        except OSError:
            log = open(os.devnull, "w", encoding="utf-8")
        sys.stdout = sys.stdout or log
        sys.stderr = sys.stderr or log
        # Created before there was an output; it reports why a window stays empty.
        for handler in logging.getLogger("pywebview").handlers:
            if isinstance(handler, logging.StreamHandler) and handler.stream is None:
                handler.setStream(sys.stderr)


def self_check() -> int:
    """Try the parts that are only loaded when used. build.py runs this on every package."""
    from PIL import Image

    def pdf():
        from fpdf import FPDF
        document = FPDF()
        document.add_page()
        document.set_font("Helvetica", size=10)
        document.cell(0, 5, "Venda")
        assert bytes(document.output()).startswith(b"%PDF")

    def receipt():
        logo = io.BytesIO()
        Image.new("RGB", (40, 20), "black").save(logo, "PNG")
        data = build_receipt({"name": "Venda", "logo": "data:image/png;base64," + base64.b64encode(logo.getvalue()).decode()},
                             {"barcode": "7501234567893"})
        assert b"\x1dv0" in data

    def printers():
        import escpos.printer  # noqa: F401
        import serial  # noqa: F401
        import usb.core  # noqa: F401
        if os.name == "nt":
            import windows_printing
            windows_printing.list_printers()
        else:
            list_system_printers()

    def id_reader():
        import numpy
        from rapidocr_onnxruntime import RapidOCR
        RapidOCR()(numpy.full((60, 200, 3), 255, dtype="uint8"))

    def qr_code():
        import qrcode
        qrcode.make("Venda").save(io.BytesIO())
        qr_image("INV-1").save(io.BytesIO(), "PNG")

    def encryption():
        assert payments.decrypt_secret(payments.encrypt_secret("Venda")) == "Venda"

    def passwords():
        assert verify_password("Venda", get_password_hash("Venda"))

    def frontend():
        assert os.path.isfile(os.path.join(static_dir, "index.html"))

    def window():
        if os.name == "nt":
            import clr  # noqa: F401

    failed = 0
    for check in (pdf, receipt, printers, id_reader, qr_code, encryption, passwords, frontend, window):
        try:
            check()
            print(f"ok      {check.__name__}")
        except Exception as exc:
            failed += 1
            print(f"FAILED  {check.__name__}: {type(exc).__name__}: {exc}")
    return 1 if failed else 0


def _show_error(message: str) -> None:
    print(message)
    if os.name == "nt":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, message, "Venda", 0x10)


def _desktop_backend_available() -> bool:
    if webview is None:
        return False
    if os.name == "nt":
        try:
            # Without WebView2 the window would use Internet Explorer, which
            # cannot show the app.
            from webview.platforms.winforms import is_chromium
            return bool(is_chromium)
        except Exception as exc:
            print(f"Desktop window unavailable: {exc}")
            return False
    if sys.platform.startswith("linux"):
        for module_name in ("gi", "qtpy"):
            try:
                __import__(module_name)
                return True
            except ImportError:
                continue
        return False
    return True


def _venda_answers(url: str) -> bool:
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(f"{url}/api/health", timeout=2) as response:
            return json.load(response).get("app") == "venda-v1"
    except Exception:
        return False


def _free_port(preferred: int) -> int:
    """The preferred port, or the next one that no other program uses."""
    for port in range(preferred, preferred + 20):
        with socket.socket() as probe:
            if os.name != "nt":  # as uvicorn does; on Windows it would hide a used port
                probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                probe.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    return preferred


WINDOW_TIMEOUT = 30  # seconds the window may stay empty before the browser is used


def _window_folder() -> str:
    """Where the window keeps its cache, the language and the sign-in."""
    folder = os.path.dirname(engine.url.database)
    if os.name == "nt" and not os.getenv("STORE_DB_PATH") and os.getenv("LOCALAPPDATA"):
        # Not the roaming folder of the database: that one can be on a network.
        folder = os.path.join(os.environ["LOCALAPPDATA"], "GeneralStoreIMS")
    # The address of the database has forward slashes, also on Windows.
    return os.path.abspath(os.path.join(folder, "window"))


def _show_window(url: str) -> bool:
    """Show the app in its own window until it is closed. False if the window stays empty."""
    if os.name == "nt":
        # Faulty graphics drivers leave the window white; the app does not need them.
        os.environ.setdefault("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--disable-gpu")
    window = webview.create_window("Venda - Powered by Shalli", url, width=1280, height=800)
    drawn, failed = threading.Event(), threading.Event()

    def wait_for_page():
        # Can block for ever when the window hangs, so it has its own thread.
        while not drawn.is_set() and not window.events.closed.is_set():
            try:
                if window.events.loaded.wait(1) and window.evaluate_js(
                        "!!(document.getElementById('root') || {}).firstElementChild"):
                    print("The window shows the app.")
                    drawn.set()
                    return
            except Exception as exc:
                print(f"The window is not ready: {exc}")
            time.sleep(0.3)

    def watch():
        if drawn.wait(WINDOW_TIMEOUT) or window.events.closed.is_set():
            return
        failed.set()
        print(f"The window was still empty after {WINDOW_TIMEOUT} seconds. Opening the app in your browser instead.")
        webbrowser.open(url)
        try:
            window.gui.destroy_window(window.uid)  # window.destroy() needs a loaded page
        except Exception as exc:
            print(f"The empty window could not be closed: {exc}")

    for task in (wait_for_page, watch):
        threading.Thread(target=task, daemon=True).start()
    # Not private: the window must remember the language and the sign-in.
    webview.start(private_mode=False, storage_path=_window_folder())
    return not failed.is_set()


def start_desktop():
    api_port = int(os.getenv("STORE_API_PORT", "8000"))
    server_thread = None
    if not _venda_answers(f"http://127.0.0.1:{api_port}"):  # else Venda is already running
        api_port = _free_port(api_port)
        server_thread = threading.Thread(target=start_api_server, args=(api_port,), daemon=True)
        server_thread.start()
    url = f"http://127.0.0.1:{api_port}"

    # Opening the window before the server answers would show an error page.
    deadline = time.monotonic() + 60
    while server_thread and server_thread.is_alive() and time.monotonic() < deadline and not _venda_answers(url):
        time.sleep(0.2)
    if server_thread and not server_thread.is_alive():
        _show_error(f"Venda could not start. The reason is in {os.path.join(os.path.dirname(engine.url.database), 'venda.log')}"
                    if getattr(sys, "frozen", False) and os.name == "nt" else "Venda could not start (the reason is shown above).")
        sys.exit(1)

    if os.getenv("VENDA_NO_WINDOW") and server_thread:  # run as a server only
        server_thread.join()
        return

    browser_opened = False
    if _desktop_backend_available():
        try:
            if _show_window(url):
                return
            browser_opened = True
        except Exception as exc:
            print(f"Desktop window unavailable ({exc}). Opening the app in your browser instead.")

    if not browser_opened:
        webbrowser.open(url)
    if server_thread is None:
        print(f"Venda is already running at {url}.")
        return
    print(f"Venda is running at {url}. Press Ctrl+C to stop it.")
    try:
        server_thread.join()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    _prepare_packaged_app()
    if "--check" in sys.argv:
        sys.exit(self_check())
    start_desktop()
