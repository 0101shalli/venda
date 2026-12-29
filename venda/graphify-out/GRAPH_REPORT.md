# Graph Report - venda  (2026-12-28)

## Corpus Check
- 65 files · ~96,232 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .spec 1, .css 1)

## Summary
- 848 nodes · 2322 edges · 42 communities (33 shown, 9 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 215 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `74519cd8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- creditsShared.tsx
- payments.py
- build.py
- initiate_momo_payment
- app.py
- get_session
- frontend/package.json
- Request
- CameraScanner.tsx
- SalesTerminal.tsx
- models.py
- compilerOptions
- App.tsx
- FinancialReports.tsx
- useLanguage
- Product
- access.py
- InventoryPage.tsx
- LanguageContext.tsx
- compilerOptions
- BaseModel
- run.sh
- graphify.js
- venda
- AGENTS.md
- deps/package.json
- deps_temp_da38f103/package.json
- GlobalHistogramBinarizer
- LendingPage.tsx
- react
- PaymentGateway
- _round_money
- _get_static_dir
- id_check.py
- SettingsPage.tsx
- windows_printing.py
- list_system_printers
- utils.py
- _print_receipt

## God Nodes (most connected - your core abstractions)
1. `get_session()` - 93 edges
2. `useLanguage()` - 59 edges
3. `log_activity()` - 47 edges
4. `useCurrency()` - 39 edges
5. `Product` - 37 edges
6. `_request_actor()` - 36 edges
7. `User` - 31 edges
8. `react` - 30 edges
9. `finance_report()` - 23 edges
10. `PaymentGateway` - 21 edges

## Surprising Connections (you probably didn't know these)
- `end_sessions()` --uses--> `UserSession`  [INFERRED]
  venda/backend/access.py → venda/backend/models.py
- `_identify()` --uses--> `User`  [INFERRED]
  venda/backend/access.py → venda/backend/models.py
- `_get_setting()` --uses--> `SystemSetting`  [INFERRED]
  venda/backend/app.py → venda/backend/models.py
- `_request_actor()` --uses--> `User`  [INFERRED]
  venda/backend/app.py → venda/backend/models.py
- `_product_to_dict()` --uses--> `Batch`  [INFERRED]
  venda/backend/app.py → venda/backend/models.py

## Import Cycles
- None detected.

## Communities (42 total, 9 thin omitted)

### Community 0 - "creditsShared.tsx"
Cohesion: 0.13
Nodes (26): BarcodeModal(), BarcodeModalProps, CREDIT_STATUS_LABEL, CreditBarcode(), DEFAULT_BRANDING, fetchStoreBranding(), getLang(), getT() (+18 more)

### Community 1 - "payments.py"
Cohesion: 0.06
Nodes (47): get_data_directory(), Path, BankTransferAdapter, base_url_for(), decrypt_secret(), detect_carrier(), encrypt_secret(), _encryption_key() (+39 more)

### Community 2 - "build.py"
Cohesion: 0.08
Nodes (41): argparse, create_admin(), main(), Create an admin user in the local SQLite database. Usage: python3…, create_db_and_tables(), get_database_url(), Backend package initializer. Importing `venda.backend` will ensure the sqlite3…, seed() (+33 more)

### Community 3 - "initiate_momo_payment"
Cohesion: 0.11
Nodes (28): _cart_total(), confirm_momo_payment(), create_momo_qr_payment(), _finalize_momo_sale(), get_momo_payment(), initiate_momo_payment(), _mark_payment_failed(), _normalize_operator() (+20 more)

### Community 4 - "app.py"
Cohesion: 0.07
Nodes (34): access, api_route, backup_database(), _cash_flows(), _copy_sqlite_db(), _desktop_backend_available(), ean13_check_digit(), export_database() (+26 more)

### Community 5 - "get_session"
Cohesion: 0.11
Nodes (38): analytics(), analytics_detailed(), _credit_to_dict(), export_activity_logs_pdf(), export_sales(), generate_batch_number(), get_activity_logs(), get_all_sessions() (+30 more)

### Community 6 - "frontend/package.json"
Cohesion: 0.05
Nodes (37): dependencies, html5-qrcode, jsbarcode, jspdf, react, react-dom, react-router-dom, devDependencies (+29 more)

### Community 7 - "Request"
Cohesion: 0.11
Nodes (49): end_sessions(), Sign a user out everywhere (except session `keep`). The caller commits., adjust_stock(), bulk_update_profit(), cancel_credit(), change_password(), _check_may_manage(), claim_credit() (+41 more)

### Community 8 - "CameraScanner.tsx"
Cohesion: 0.11
Nodes (26): CameraScanner(), CameraScannerProps, decodeEanLocalCanvas(), decodeEanLocalRow(), decodeEanRowPhase(), Decoder, EAN_FIRST_PARITY, EAN_G (+18 more)

### Community 9 - "SalesTerminal.tsx"
Cohesion: 0.19
Nodes (18): BarcodeScanner(), BarcodeScannerProps, ProductInfo, BargainModal(), BorrowCardModal(), BorrowerOption, bulkUnits(), CartItem (+10 more)

### Community 10 - "models.py"
Cohesion: 0.12
Nodes (40): _auto_update_card_status(), _borrow_interval_days(), create_borrow_card(), create_refund(), delete_lending_account(), delete_product(), _finalize_borrow_card_sale(), finance_report() (+32 more)

### Community 11 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, allowSyntheticDefaultImports, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib (+10 more)

### Community 12 - "App.tsx"
Cohesion: 0.17
Nodes (20): App(), routePermissions, ChangePasswordModal(), menuItems, Sidebar(), SidebarProps, Theme, ThemeContext (+12 more)

### Community 13 - "FinancialReports.tsx"
Cohesion: 0.06
Nodes (33): brandingContactLines(), printBrandingFooterHtml(), Amounts, Cell, Entry, ENTRY_TYPES, escapeHtml(), EXPENSE_CATEGORIES (+25 more)

### Community 14 - "useLanguage"
Cohesion: 0.18
Nodes (22): printCreditCard(), StoreCredit, Props, RefundModal(), RefundOrderItem, Props, STATUS_LABEL, STATUS_STYLE (+14 more)

### Community 15 - "Product"
Cohesion: 0.17
Nodes (19): create_product(), _expiry_days(), _expiry_state(), export_products(), get_inventory(), inventory_stats(), lookup_product(), make_unique_barcode() (+11 more)

### Community 16 - "access.py"
Cohesion: 0.11
Nodes (33): authorize(), _hash(), _identify(), Request, Sign-in tokens and the roles allowed on each API route. Signing in returns a…, Create a session for a user who proved their password. Returns (token, session…, App-wide dependency: identify the caller and check the route's roles., start_session() (+25 more)

### Community 17 - "InventoryPage.tsx"
Cohesion: 0.12
Nodes (16): MetaModal(), MetaModalProps, SalesData, Product, CurrencyContext, CurrencyContextType, CurrencyProvider(), CATEGORIES (+8 more)

### Community 18 - "LanguageContext.tsx"
Cohesion: 0.43
Nodes (5): LanguageContext, LanguageContextType, LanguageProvider(), Lang, translations

### Community 19 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, include

### Community 20 - "BaseModel"
Cohesion: 0.14
Nodes (14): ChangePasswordRequest, check_id_document(), FinancialEntryCreate, IdCheckRequest, LabelRequestItem, LoginRequest, LoginResponse, ProductCreate (+6 more)

### Community 21 - "run.sh"
Cohesion: 0.60
Nodes (5): cleanup(), print_error(), print_info(), print_status(), run.sh script

### Community 22 - "graphify.js"
Cohesion: 0.40
Nodes (3): IMPORTANT: keep the reminder string free of backticks and $(...) constructs., ref_fs, ref_path

### Community 23 - "venda"
Cohesion: 0.40
Nodes (4): Documentation, Run the system, Setup, venda

### Community 31 - "LendingPage.tsx"
Cohesion: 0.15
Nodes (14): BorrowCardSummary, CardItem, dataUrlImageFormat(), EMPTY_ACCOUNT, getImageNaturalSize(), IdCheck, IdCheckNotice(), LendingAccount (+6 more)

### Community 32 - "react"
Cohesion: 0.19
Nodes (14): CreditProcessModal(), Props, STATUS_LABEL, DEFAULT_CATEGORIES, EMPTY_FORM, ProductModal(), ProductModalProps, profitFrom() (+6 more)

### Community 33 - "PaymentGateway"
Cohesion: 0.22
Nodes (16): _apply_gateway_payload(), create_payment_gateway(), delete_payment_gateway(), _gateway_public_dict(), _gateway_to_client_dict(), _gateway_webhook_url(), list_payment_gateways(), Payment credentials are admin-only. Returns (username, user_id). (+8 more)

### Community 36 - "id_check.py"
Cohesion: 0.16
Nodes (17): analyse_lines(), check_id_image(), _compact(), _plain(), Check that an uploaded picture really shows an identification document. The…, Return {ok, code, message, warnings} for a picture sent as a data URL., OCR a PIL image. The engine is loaded once and used by one thread at a time., Score recognised text. Separate from OCR so the rules can be tested alone. (+9 more)

### Community 37 - "SettingsPage.tsx"
Cohesion: 0.11
Nodes (28): EMPTY_FORM, FormState, Gateway, MobilePaymentSettings(), Provider, readError(), AccountFormModal(), ProfileData (+20 more)

### Community 38 - "windows_printing.py"
Cohesion: 0.18
Nodes (15): _default_printer(), _DocInfo, _job_status(), _JobInfo1, _last_error(), list_printers(), print_raw(), _PrinterInfo4 (+7 more)

### Community 41 - "list_system_printers"
Cohesion: 0.17
Nodes (13): get_printers(), _default_file_printer_device(), list_system_printers(), _print_via_cups(), The Windows spooler module, whether the backend runs as a package or directly., Printers installed in the operating system: [{name, is_default}]., Send raw bytes to a CUPS queue and wait until they reach the printer., Send ESC/POS bytes to a receipt printer. Supports the following… (+5 more)

### Community 43 - "utils.py"
Cohesion: 0.12
Nodes (23): _barcode_bytes(), build_labels(), build_receipt(), wrapped(), create_excel_report(), create_pdf_report(), generate_barcode_image(), _logo_bytes() (+15 more)

### Community 45 - "_print_receipt"
Cohesion: 0.20
Nodes (10): LabelPrintRequest, print_labels(), _print_receipt(), setting(), Print a receipt with the store's branding; raises HTTP 503 if it fails., Print product labels on the POS printer., ReceiptPrintRequest, print_receipt_with_timeout() (+2 more)

## Knowledge Gaps
- **153 isolated node(s):** `_PrinterInfo4`, `_JobInfo1`, `type`, `type`, `name` (+148 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 317 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `creditsShared.tsx`, `SettingsPage.tsx`, `frontend/package.json`, `CameraScanner.tsx`, `SalesTerminal.tsx`, `App.tsx`, `FinancialReports.tsx`, `useLanguage`, `InventoryPage.tsx`, `LanguageContext.tsx`, `LendingPage.tsx`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Why does `useLanguage()` connect `useLanguage` to `creditsShared.tsx`, `react`, `SettingsPage.tsx`, `CameraScanner.tsx`, `SalesTerminal.tsx`, `App.tsx`, `FinancialReports.tsx`, `InventoryPage.tsx`, `LanguageContext.tsx`, `LendingPage.tsx`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Why does `get_session()` connect `get_session` to `PaymentGateway`, `build.py`, `initiate_momo_payment`, `app.py`, `Request`, `models.py`, `_print_receipt`, `Product`, `access.py`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `get_session()` (e.g. with `create_admin()` and `seed()`) actually correct?**
  _`get_session()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `_PrinterInfo4`, `_JobInfo1`, `type` to the rest of the system?**
  _153 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `creditsShared.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1268939393939394 - nodes in this community are weakly interconnected._
- **Should `payments.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05829420970266041 - nodes in this community are weakly interconnected._