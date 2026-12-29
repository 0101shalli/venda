# Graph Report - venda_V1  (2026-11-11)

## Corpus Check
- 61 files · ~88,496 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 4, .spec 1, .css 1)

## Summary
- 787 nodes · 1909 edges · 91 communities (41 shown, 50 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 209 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9356f532`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.py
- build.py
- App.tsx
- frontend/package.json
- CameraScanner.tsx
- creditsShared.tsx
- LendingPage.tsx
- useCurrency
- useLanguage
- ProductModal.tsx
- compilerOptions
- AnalyticsPage.tsx
- InventoryPage.tsx
- models.py data models module
- venda/frontend (React + TypeScript + Vite + Tailwind)
- Venda desktop management system
- Frontend route permission rules
- graphify knowledge-graph tooling
- venda/backend (FastAPI + SQLModel + SQLite)
- compilerOptions
- FastAPI web framework
- run.sh
- graphify.js
- SQLModel ORM
- index.html app shell
- SQLite database
- sqlite_patch.py (sqlite3 to pysqlite3 fallback)
- deps/package.json
- deps_temp_da38f103/package.json
- create_admin.py admin creator
- No test suites / linters / CI
- seed_products.py sample data seed
- PyPI anyio==4.14.1
- PyPI appdirs==1.4.4
- PyPI argcomplete==3.7.0
- PyPI bcrypt==3.2.0
- PyPI bottle==0.13.4
- PyPI cffi==2.1.0
- PyPI click==8.4.2
- PyPI defusedxml==0.7.1
- PyPI ecdsa==0.19.2
- PyPI et_xmlfile==2.0.0
- PyPI exceptiongroup==1.3.1
- PyPI fonttools==4.63.0
- PyPI fpdf2==2.8.8
- PyPI greenlet==3.5.3
- PyPI h11==0.16.0
- PyPI httptools==0.8.0
- PyPI idna==3.18
- PyPI importlib_resources==7.1.0
- PyPI numpy==2.2.6
- PyPI openpyxl==3.1.2
- PyPI packaging==26.2
- PyPI Pillow>=9.0.0
- PyPI proxy_tools==0.1.0
- PyPI pyasn1==0.6.3
- PyPI pycparser==3.0
- PyPI python-dateutil==2.9.0.post0
- PyPI python-dotenv==1.2.2
- PyPI python-multipart==0.0.5
- PyPI pytz==2026.2
- PyPI PyYAML==6.0.3
- PyPI qrcode==8.2
- PyPI rsa==4.9.1
- PyPI six==1.17.0
- PyPI sqlalchemy2-stubs==0.0.2a38
- PyPI typing_extensions==4.16.0
- PyPI tzdata==2026.2
- PyPI uvloop==0.22.1
- PyPI watchfiles==1.2.0
- PyPI websockets==16.0
- GlobalHistogramBinarizer
- payments.py
- Request
- get_session
- models.py
- initiate_momo_payment
- Product
- PaymentGateway
- SettingsPage.tsx
- UserManagementPage.tsx
- create_refund
- setup.sh
- main.tsx
- LanguageContext.tsx
- Sidebar.tsx
- _finalize_momo_sale
- _get_static_dir

## God Nodes (most connected - your core abstractions)
1. `get_session()` - 84 edges
2. `useLanguage()` - 55 edges
3. `log_activity()` - 44 edges
4. `useCurrency()` - 37 edges
5. `_request_actor()` - 35 edges
6. `Product` - 33 edges
7. `react` - 29 edges
8. `User` - 25 edges
9. `PaymentGateway` - 21 edges
10. `PaymentError` - 20 edges

## Surprising Connections (you probably didn't know these)
- `Venda desktop management system` --semantically_similar_to--> `Venda Retail Inventory Management System`  [INFERRED] [semantically similar]
  README.md → AGENTS.md
- `Venda desktop management system (venda README)` --semantically_similar_to--> `Venda desktop management system`  [INFERRED] [semantically similar]
  venda/README.md → README.md
- `Role-based dashboards (admin/manager/cashier)` --conceptually_related_to--> `Frontend route permission rules`  [INFERRED]
  README.md → AGENTS.md
- `PyPI uvicorn[standard]==0.23.0` --semantically_similar_to--> `Uvicorn ASGI server (backend dev, port 8000)`  [INFERRED] [semantically similar]
  venda/backend/requirements.txt → AGENTS.md
- `PyPI fastapi==0.118.0` --semantically_similar_to--> `FastAPI web framework`  [INFERRED] [semantically similar]
  venda/backend/requirements.txt → AGENTS.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Venda backend Python dependency set (requirements.txt)** — venda_backend_requirements_fastapi, venda_backend_requirements_uvicorn, venda_backend_requirements_sqlmodel, venda_backend_requirements_pysqlite3, venda_backend_requirements_passlib, venda_backend_requirements_bcrypt, venda_backend_requirements_python_jose, venda_backend_requirements_python_multipart, venda_backend_requirements_pywebview, venda_backend_requirements_python_barcode, venda_backend_requirements_pandas, venda_backend_requirements_openpyxl, venda_backend_requirements_python_escpos, venda_backend_requirements_pillow, venda_backend_requirements_fpdf2, venda_backend_requirements_anyio, venda_backend_requirements_appdirs, venda_backend_requirements_argcomplete, venda_backend_requirements_bottle, venda_backend_requirements_cffi, venda_backend_requirements_click, venda_backend_requirements_defusedxml, venda_backend_requirements_ecdsa, venda_backend_requirements_et_xmlfile, venda_backend_requirements_exceptiongroup, venda_backend_requirements_fonttools, venda_backend_requirements_greenlet, venda_backend_requirements_h11, venda_backend_requirements_httptools, venda_backend_requirements_idna, venda_backend_requirements_importlib_resources, venda_backend_requirements_numpy, venda_backend_requirements_packaging, venda_backend_requirements_proxy_tools, venda_backend_requirements_pyasn1, venda_backend_requirements_pycparser, venda_backend_requirements_pydantic, venda_backend_requirements_python_dateutil, venda_backend_requirements_python_dotenv, venda_backend_requirements_pytz, venda_backend_requirements_pyyaml, venda_backend_requirements_qrcode, venda_backend_requirements_rsa, venda_backend_requirements_six, venda_backend_requirements_sqlalchemy, venda_backend_requirements_sqlalchemy2_stubs, venda_backend_requirements_starlette, venda_backend_requirements_typing_extensions, venda_backend_requirements_tzdata, venda_backend_requirements_uvloop, venda_backend_requirements_watchfiles, venda_backend_requirements_websockets [EXTRACTED 1.00]
- **Venda SQLModel data models** — agents_user, agents_product, agents_inventorytransaction, agents_sale, agents_saleitem [EXTRACTED 1.00]
- **Venda role-based route permission scheme** — agents_cashier_role, agents_manager_role, agents_admin_role, agents_route_permissions [INFERRED 0.85]

## Communities (91 total, 50 thin omitted)

### Community 0 - "app.py"
Cohesion: 0.07
Nodes (35): BaseModel, fastapi, fastapi_middleware_cors, fastapi_responses, fastapi_staticfiles, pydantic, random, Response (+27 more)

### Community 1 - "build.py"
Cohesion: 0.05
Nodes (59): argparse, contextlib, io, os, pandas, passlib_context, pathlib, platform (+51 more)

### Community 2 - "App.tsx"
Cohesion: 0.33
Nodes (11): App(), routePermissions, ChangePasswordModal(), CurrencyProvider(), LanguageProvider(), LoginPage(), AuthData, clearAuth() (+3 more)

### Community 3 - "frontend/package.json"
Cohesion: 0.05
Nodes (37): autoprefixer, html5-qrcode, jspdf, postcss, react-dom, tailwindcss, @types/react, @types/react-dom (+29 more)

### Community 4 - "CameraScanner.tsx"
Cohesion: 0.10
Nodes (25): CameraScannerProps, decodeEanLocalCanvas(), decodeEanLocalRow(), decodeEanRowPhase(), Decoder, EAN_FIRST_PARITY, EAN_G, EAN_L (+17 more)

### Community 5 - "creditsShared.tsx"
Cohesion: 0.15
Nodes (24): BarcodeModal(), BarcodeModalProps, CREDIT_STATUS_LABEL, CreditBarcode(), DEFAULT_BRANDING, fetchStoreBranding(), getLang(), getT() (+16 more)

### Community 6 - "LendingPage.tsx"
Cohesion: 0.17
Nodes (15): StoreBranding, AccountFormModal(), BorrowCardsModal(), BorrowCardSummary, CardItem, dataUrlImageFormat(), EMPTY_ACCOUNT, getImageNaturalSize() (+7 more)

### Community 7 - "useCurrency"
Cohesion: 0.21
Nodes (19): ProductInfo, useCurrency(), OrdersPage(), BargainModal(), BorrowCardModal(), BorrowerOption, bulkUnits(), CartItem (+11 more)

### Community 8 - "useLanguage"
Cohesion: 0.22
Nodes (14): react, BarcodeScanner(), BarcodeScannerProps, CameraScanner(), CreditProcessModal(), Props, STATUS_LABEL, ProductModal() (+6 more)

### Community 9 - "ProductModal.tsx"
Cohesion: 0.20
Nodes (18): jsbarcode, BarcodeImage(), PrintLabelsModal(), PrintLabelsModalProps, simpleFilter(), DEFAULT_CATEGORIES, EMPTY_FORM, Product (+10 more)

### Community 10 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, allowSyntheticDefaultImports, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib (+10 more)

### Community 11 - "AnalyticsPage.tsx"
Cohesion: 0.15
Nodes (10): AnalyticsPage(), ChartTile(), DetailedAnalytics, exportToExcel(), InventoryHistory, ItemSold, PeakHour, printChartAsPdf() (+2 more)

### Community 12 - "InventoryPage.tsx"
Cohesion: 0.13
Nodes (14): MetaModal(), MetaModalProps, SalesData, CurrencyContext, CurrencyContextType, CATEGORIES, categoryLabelMap, fuzzySearch() (+6 more)

### Community 13 - "models.py data models module"
Cohesion: 0.25
Nodes (11): app.py (single-file API server), check_and_update_schema() migration routine, app.py dual-import pattern, InventoryTransaction data model, Manual schema migration (no migration tool), models.py data models module, Product data model, Sale data model (+3 more)

### Community 14 - "venda/frontend (React + TypeScript + Vite + Tailwind)"
Cohesion: 0.22
Nodes (11): app.spec PyInstaller spec, build.py PyInstaller script, venda/frontend (React + TypeScript + Vite + Tailwind), PyInstaller desktop build, React UI library, Tailwind CSS, TypeScript, Vite build tool (+3 more)

### Community 15 - "Venda desktop management system"
Cohesion: 0.20
Nodes (10): Barcode scanning feature, Inventory tracking feature, Role-based dashboards (admin/manager/cashier), Sales analytics feature, Thermal printing feature, Venda desktop management system, PyPI pandas==2.2.2, PyPI python-barcode==0.14.0 (+2 more)

### Community 16 - "Frontend route permission rules"
Cohesion: 0.25
Nodes (9): Admin role, App.tsx (route permission definitions), Cashier role, Forced password-change on first login, localStorage session auth (store_im_auth), Manager role, Frontend route permission rules, PyPI passlib==1.7.4 (+1 more)

### Community 17 - "graphify knowledge-graph tooling"
Cohesion: 0.28
Nodes (9): graphify explain command, graphify-out/graph.json, graphify path command, graphify query command, graphify-out/GRAPH_REPORT.md, graphify update command, graphify knowledge-graph tooling, graphify-out/ output directory (+1 more)

### Community 18 - "venda/backend (FastAPI + SQLModel + SQLite)"
Cohesion: 0.32
Nodes (8): venda/backend (FastAPI + SQLModel + SQLite), Python 3.10.5, run.sh launcher, Uvicorn ASGI server (backend dev, port 8000), Venda Retail Inventory Management System, PyPI uvicorn[standard]==0.23.0, Backend API URL (localhost:8000), run.sh run instructions

### Community 19 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, include

### Community 20 - "FastAPI web framework"
Cohesion: 0.33
Nodes (6): FastAPI CORS allowlist (ports 3000 & 8000), FastAPI web framework, Vite port 3000 vs banner 5173 gotcha, PyPI fastapi==0.118.0, PyPI starlette==0.48.0, Frontend dev URL (localhost:5173)

### Community 21 - "run.sh"
Cohesion: 0.60
Nodes (5): cleanup(), print_error(), print_info(), print_status(), run.sh script

### Community 22 - "graphify.js"
Cohesion: 0.40
Nodes (3): ref_fs, ref_path, IMPORTANT: keep the reminder string free of backticks and $(...) constructs.

### Community 23 - "SQLModel ORM"
Cohesion: 0.50
Nodes (4): SQLModel ORM, PyPI pydantic==1.10.26, PyPI SQLAlchemy==1.4.41, PyPI sqlmodel==0.0.8

### Community 24 - "index.html app shell"
Cohesion: 0.50
Nodes (4): index.html app shell, charset + viewport meta tags, #root mount point, General Store IMS document title

### Community 25 - "SQLite database"
Cohesion: 0.67
Nodes (3): SQLite database, SQLite store database (store_data.db), STORE_DB_PATH env override

### Community 75 - "payments.py"
Cohesion: 0.06
Nodes (46): base64, cryptography_hazmat_primitives_ciphers_aead, dataclasses, Exception, hashlib, hmac, json, re (+38 more)

### Community 76 - "Request"
Cohesion: 0.16
Nodes (36): api_route, post, put, Request, UploadFile, adjust_stock(), backup_database(), bulk_update_profit() (+28 more)

### Community 77 - "get_session"
Cohesion: 0.13
Nodes (30): get, export_activity_logs_pdf(), export_sales(), generate_batch_number(), get_activity_logs(), get_all_sessions(), get_card_items(), get_lending_account() (+22 more)

### Community 78 - "models.py"
Cohesion: 0.14
Nodes (27): datetime, delete, SQLModel, _auto_update_card_status(), _borrow_interval_days(), create_borrow_card(), delete_lending_account(), delete_product() (+19 more)

### Community 79 - "initiate_momo_payment"
Cohesion: 0.15
Nodes (23): HTTPException, _cart_total(), create_momo_qr_payment(), initiate_momo_payment(), _normalize_operator(), _normalize_phone_or_400(), _payment_http_error(), _payment_to_dict() (+15 more)

### Community 80 - "Product"
Cohesion: 0.21
Nodes (18): create_product(), _expiry_days(), _expiry_state(), export_products(), get_inventory(), inventory_stats(), lookup_product(), make_unique_barcode() (+10 more)

### Community 81 - "PaymentGateway"
Cohesion: 0.18
Nodes (18): on_event, _apply_gateway_payload(), create_payment_gateway(), delete_payment_gateway(), _gateway_public_dict(), _gateway_to_client_dict(), _gateway_webhook_url(), list_payment_gateways() (+10 more)

### Community 82 - "SettingsPage.tsx"
Cohesion: 0.16
Nodes (9): EMPTY_FORM, FormState, Gateway, MobilePaymentSettings(), Provider, readError(), useTheme(), ProfileData (+1 more)

### Community 83 - "UserManagementPage.tsx"
Cohesion: 0.22
Nodes (10): brandingContactLines(), ACTION_STYLES, ActivityLog(), ActivityRecord, getActionLabel(), SessionRecord, TimeTracking(), User (+2 more)

### Community 84 - "create_refund"
Cohesion: 0.40
Nodes (10): cancel_credit(), claim_credit(), create_refund(), _credit_to_dict(), get_credits(), get_sales(), lookup_credit(), _make_unique_credit_code() (+2 more)

### Community 85 - "setup.sh"
Cohesion: 0.50
Nodes (7): error(), find_python(), info(), setup.sh script, success(), usage(), warn()

### Community 86 - "main.tsx"
Cohesion: 0.29
Nodes (6): Theme, ThemeContext, ThemeContextType, ThemeProvider(), originalFetch, venda_frontend_src_styles

### Community 87 - "LanguageContext.tsx"
Cohesion: 0.53
Nodes (4): LanguageContext, LanguageContextType, Lang, translations

### Community 88 - "Sidebar.tsx"
Cohesion: 0.40
Nodes (4): react-router-dom, menuItems, Sidebar(), SidebarProps

### Community 89 - "_finalize_momo_sale"
Cohesion: 0.40
Nodes (4): confirm_momo_payment(), _finalize_momo_sale(), Record the sale for a confirmed payment (payment_method = 'MoMo')., Cashier-confirmed settlement, used by the manual bank transfer provider.

## Ambiguous Edges - Review These
- `PyPI python-jose==3.3.0` → `localStorage session auth (store_im_auth)`  [AMBIGUOUS]
  venda/backend/requirements.txt · relation: conceptually_related_to

## Knowledge Gaps
- **203 isolated node(s):** `type`, `type`, `name`, `private`, `version` (+198 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 319 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **50 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `PyPI python-jose==3.3.0` and `localStorage session auth (store_im_auth)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `react` connect `useLanguage` to `App.tsx`, `frontend/package.json`, `CameraScanner.tsx`, `creditsShared.tsx`, `LendingPage.tsx`, `useCurrency`, `ProductModal.tsx`, `AnalyticsPage.tsx`, `InventoryPage.tsx`, `SettingsPage.tsx`, `UserManagementPage.tsx`, `main.tsx`, `LanguageContext.tsx`, `Sidebar.tsx`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Why does `useLanguage()` connect `useLanguage` to `App.tsx`, `CameraScanner.tsx`, `creditsShared.tsx`, `LendingPage.tsx`, `useCurrency`, `ProductModal.tsx`, `AnalyticsPage.tsx`, `InventoryPage.tsx`, `SettingsPage.tsx`, `UserManagementPage.tsx`, `LanguageContext.tsx`, `Sidebar.tsx`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Why does `get_session()` connect `get_session` to `app.py`, `build.py`, `Request`, `models.py`, `initiate_momo_payment`, `Product`, `PaymentGateway`, `create_refund`, `_finalize_momo_sale`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `get_session()` (e.g. with `create_admin()` and `seed()`) actually correct?**
  _`get_session()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `type`, `type`, `name` to the rest of the system?**
  _203 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06970128022759602 - nodes in this community are weakly interconnected._