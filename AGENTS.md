# AGENTS.md

## Project Overview

Venda is a retail store inventory management system. Single app (not a monorepo workspace).

- **Backend**: FastAPI + SQLModel + SQLite (`venda/backend/`)
- **Frontend**: React + TypeScript + Vite + Tailwind CSS (`venda/frontend/`)
- **Python**: 3.10.5 (see `venda/.python-version`)

## Dev Commands

```bash
# Run both and keep them running (installs deps only if needed; works offline).
# --dev reloads the backend when its code changes:
cd venda && ./run.sh --dev    # Windows: run.bat --dev

# Backend only (port 8000):
cd venda/backend && python -m uvicorn app:app --reload --host 127.0.0.1 --port 8000

# Frontend only (port 3000 — see caveat below):
cd venda/frontend && npm run dev

# Frontend build (runs tsc then vite build):
cd venda/frontend && npm run build

# Seed sample products into DB:
cd venda/backend && python seed_products.py

# Create an admin user:
cd venda/backend && python create_admin.py <username> <password>
```

There are no test suites or linter configs. `.github/workflows/build-desktop.yml` builds Linux and Windows desktop artifacts.

Start at boot: `venda/autostart.sh enable` installs the systemd user service `venda-v1`. The service named `venda` belongs to Venda 2: leave it alone.

## Port / CORS Gotcha

`vite.config.ts` overrides the Vite dev server to **port 3000** (not the Vite default 5173). `run.sh` prints the correct URL, and takes the next free port if another program uses one (`STORE_API_PORT` / `STORE_WEB_PORT` choose them). The FastAPI CORS allowlist in `app.py:31` includes ports 3000 and 8000, which matches.

## Database

SQLite stored at `~/.config/GeneralStoreIMS/store_data.db`. Override with `STORE_DB_PATH` env var (a folder).

Venda 2 (a separate codebase) uses the same file and upgrades it to a layout this version cannot write to. When that has happened, `database.py:get_database_file()` copies the data once to `store_data_v1.db` and uses that from then on; the two versions no longer share data.

Schema changes are done manually via `PRAGMA table_info` + `ALTER TABLE ADD COLUMN` in `app.py:check_and_update_schema()`. There is no migration tool. When adding a model field, you must also add a matching `ALTER TABLE` block there.

## Auth

Token auth in `venda/backend/access.py`. `POST /api/login` returns `{username, role, is_first_login, session_id, token}`; the token lasts 12 hours and only its SHA-256 hash is stored (`usersession.token_hash`). `access.authorize` runs before every `/api` route: **add each new route to a role group in `access.py`**, otherwise it answers 403.

- The caller is `request.state.caller` (see `_request_actor()`). Never trust a username sent by the browser.
- The frontend keeps the login in `localStorage` (`store_im_auth`); `main.tsx` wraps `window.fetch` to send the token and returns to the sign-in page on a 401. Use `downloadFile()` from `services/auth.ts` for downloads: links and `window.open` cannot send the token.

Default admin account: username `admin`, password `admin123` (created on first startup in `app.py:startup_event`, which also writes it to `venda/backend/credentials/initial_password.txt`; ignored by git, and kept in the data folder for desktop builds).

## Route Permissions (frontend)

Defined in `App.tsx:15-19`:
- cashier: `/sales`, `/orders`, `/settings`
- manager: adds `/inventory`, `/analytics`, `/users`
- admin: same as manager

## Architecture Notes

- `venda/run.sh` runs `launch.py`, which restarts a service that stops or stops answering (`GET /api/health`) and falls back to the built frontend. `deps.py` decides what to install; `setup.sh` and `build.py` use it too. Both files must stay standard-library only.

- All API routes are in a single file: `venda/backend/app.py`
- Data models (User, Product, InventoryTransaction, Sale, SaleItem) are in `venda/backend/models.py`
- In production mode, FastAPI serves the built frontend via `StaticFiles` mount at the bottom of `app.py` — it must stay after all `/api/*` routes
- Printed documents use the app language at print time. The frontend sends it as `X-Lang` on every `/api` call (`main.tsx`); backend wording is in `print_text.py`, frontend wording in `translations.ts`. Format dates and amounts with `utils/locale.ts`, not `toLocaleString()`. Every new document must show `brandingIdentityLines()` (shop description and ID number) under the shop name
- `app.py` has a dual-import pattern (`from .database import ...` / `from database import ...`) to work both as a package import and when run directly
- `venda/backend/sqlite_patch.py` provides a sqlite3 → pysqlite3 fallback for systems without built-in sqlite3
- Desktop builds use PyInstaller (`venda/build.py` + `venda/app.spec`), bundling `frontend/dist` as static data. The result is a folder (`dist/Venda`), not a single file. `build.py` tests every package (`smoke_test()`), including `Venda --check` (`app.py:self_check()`): **add a check there for each new package that is imported only when used**
- The Windows program has no console, so `sys.stdout` is None until `app.py:_prepare_packaged_app()` sends it to `venda.log` in the data folder
- `app.py:_show_window()` opens the browser instead if the window is still empty after 30 seconds. On Windows `smoke_test()` also checks that the window shows the app
- Colours: `dark:` classes follow the theme chosen in the app (`darkMode: "class"`). Give each text colour a `dark:` partner and keep a contrast of at least 4.5; `styles.css` has fallbacks for plain slate text
- The system is "Venda, powered by Shalli" (`components/PoweredBy.tsx`); the shop has its own name and logo. Icons: `frontend/public/*.svg` and `venda/venda.ico`
- Print pages with `utils/printHtml.ts`, never `window.open()`: the Windows desktop window sends pop-ups to the browser, where they arrive empty
