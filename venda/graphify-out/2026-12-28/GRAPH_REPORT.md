# Graph Report - venda  (2026-12-28)

## Corpus Check
- 65 files · ~96,232 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .spec 1, .css 1)

## Summary
- 842 nodes · 2309 edges · 47 communities (38 shown, 9 thin omitted)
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
- utils.py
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
- post
- id_check.py
- SettingsPage.tsx
- windows_printing.py
- PaymentError
- import_database
- list_system_printers
- GatewayConfig
- build_receipt
- error_message_from_payload
- _print_receipt
- ._request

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
  backend/access.py → backend/models.py
- `_identify()` --uses--> `User`  [INFERRED]
  backend/access.py → backend/models.py
- `_identify()` --uses--> `UserSession`  [INFERRED]
  backend/access.py → backend/models.py
- `_get_setting()` --uses--> `SystemSetting`  [INFERRED]
  backend/app.py → backend/models.py
- `startup_event()` --uses--> `PaymentGateway`  [INFERRED]
  backend/app.py → backend/models.py

## Import Cycles
- None detected.

## Communities (47 total, 9 thin omitted)

### Community 0 - "creditsShared.tsx"
Cohesion: 0.13
Nodes (26): BarcodeModal(), BarcodeModalProps, CREDIT_STATUS_LABEL, CreditBarcode(), DEFAULT_BRANDING, fetchStoreBranding(), getLang(), getT() (+18 more)

### Community 1 - "payments.py"
Cohesion: 0.09
Nodes (25): decrypt_secret(), encrypt_secret(), _encryption_key(), EncryptionUnavailable, _key_file_path(), _load_master_secret(), mask_secret(), parse_webhook_status() (+17 more)

### Community 2 - "build.py"
Cohesion: 0.08
Nodes (43): argparse, create_admin(), main(), Create an admin user in the local SQLite database. Usage: python3…, create_db_and_tables(), get_data_directory(), get_database_url(), Path (+35 more)

### Community 3 - "initiate_momo_payment"
Cohesion: 0.16
Nodes (18): _cart_total(), create_momo_qr_payment(), initiate_momo_payment(), _normalize_operator(), _payment_to_dict(), _pick_active_gateway(), _qr_data_url(), Cart value, mirroring the pricing used when the sale is finally recorded. (+10 more)

### Community 4 - "app.py"
Cohesion: 0.07
Nodes (40): ChangePasswordRequest, create_financial_entry(), _desktop_backend_available(), ean13_check_digit(), FinancialEntryCreate, generate_barcode(), _get_static_dir(), _hours_to_range_label() (+32 more)

### Community 5 - "get_session"
Cohesion: 0.11
Nodes (35): analytics(), analytics_detailed(), export_activity_logs_pdf(), export_products(), export_sales(), generate_batch_number(), get_activity_logs(), get_all_sessions() (+27 more)

### Community 6 - "frontend/package.json"
Cohesion: 0.05
Nodes (37): dependencies, html5-qrcode, jsbarcode, jspdf, react, react-dom, react-router-dom, devDependencies (+29 more)

### Community 7 - "Request"
Cohesion: 0.14
Nodes (39): end_sessions(), Sign a user out everywhere (except session `keep`). The caller commits., adjust_stock(), bulk_update_profit(), change_password(), _check_may_manage(), _clean_lending_account(), create_lending_account() (+31 more)

### Community 8 - "CameraScanner.tsx"
Cohesion: 0.11
Nodes (26): CameraScanner(), CameraScannerProps, decodeEanLocalCanvas(), decodeEanLocalRow(), decodeEanRowPhase(), Decoder, EAN_FIRST_PARITY, EAN_G (+18 more)

### Community 9 - "SalesTerminal.tsx"
Cohesion: 0.19
Nodes (18): BarcodeScanner(), BarcodeScannerProps, ProductInfo, BargainModal(), BorrowCardModal(), BorrowerOption, bulkUnits(), CartItem (+10 more)

### Community 10 - "models.py"
Cohesion: 0.15
Nodes (31): _auto_update_card_status(), _cash_flows(), delete_lending_account(), _finalize_borrow_card_sale(), finance_report(), get_borrow_card(), get_lending_account(), import_sales() (+23 more)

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
Cohesion: 0.14
Nodes (26): _borrow_interval_days(), create_borrow_card(), create_product(), _expiry_days(), _expiry_state(), get_inventory(), import_products(), inventory_stats() (+18 more)

### Community 16 - "access.py"
Cohesion: 0.11
Nodes (30): authorize(), _hash(), _identify(), Request, Sign-in tokens and the roles allowed on each API route. Signing in returns a…, Create a session for a user who proved their password. Returns (token, session…, App-wide dependency: identify the caller and check the route's roles., start_session() (+22 more)

### Community 17 - "InventoryPage.tsx"
Cohesion: 0.12
Nodes (16): MetaModal(), MetaModalProps, SalesData, Product, CurrencyContext, CurrencyContextType, CurrencyProvider(), CATEGORIES (+8 more)

### Community 18 - "LanguageContext.tsx"
Cohesion: 0.43
Nodes (5): LanguageContext, LanguageContextType, LanguageProvider(), Lang, translations

### Community 19 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, include

### Community 20 - "utils.py"
Cohesion: 0.12
Nodes (16): create_excel_report(), create_pdf_report(), generate_barcode_image(), Generate a barcode image byte stream for the given value. This function lazy-…, Create an Excel report from a list of dictionaries., Stub for generating a PDF report. Replace with ReportLab or WeasyPrint in…, base64, io (+8 more)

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
Cohesion: 0.11
Nodes (25): _apply_gateway_payload(), confirm_momo_payment(), create_payment_gateway(), _finalize_momo_sale(), _gateway_public_dict(), _gateway_to_client_dict(), _gateway_webhook_url(), get_momo_payment() (+17 more)

### Community 35 - "post"
Cohesion: 0.35
Nodes (11): cancel_credit(), claim_credit(), create_refund(), _credit_to_dict(), get_credits(), lookup_credit(), _make_unique_credit_code(), Delete all products and every row that cannot exist without one. Sale totals… (+3 more)

### Community 36 - "id_check.py"
Cohesion: 0.19
Nodes (15): check_id_document(), IdCheckRequest, Tell whether a picture shows an ID, so the form can warn before saving., analyse_lines(), check_id_image(), _compact(), _plain(), Check that an uploaded picture really shows an identification document. The… (+7 more)

### Community 37 - "SettingsPage.tsx"
Cohesion: 0.11
Nodes (28): EMPTY_FORM, FormState, Gateway, MobilePaymentSettings(), Provider, readError(), AccountFormModal(), ProfileData (+20 more)

### Community 38 - "windows_printing.py"
Cohesion: 0.18
Nodes (15): _default_printer(), _DocInfo, _job_status(), _JobInfo1, _last_error(), list_printers(), print_raw(), _PrinterInfo4 (+7 more)

### Community 39 - "PaymentError"
Cohesion: 0.15
Nodes (9): _normalize_phone_or_400(), _payment_http_error(), BankTransferAdapter, normalize_phone(), PaymentError, A payment failure the cashier can read and act on., Reduce a user-entered number to digits and strip a 237 country code. Raises…, Exception (+1 more)

### Community 40 - "import_database"
Cohesion: 0.18
Nodes (12): api_route, backup_database(), _copy_sqlite_db(), export_database(), _get_db_file_path(), import_database(), Copy a live SQLite file consistently (safe while the app is writing)., Raise HTTP 400 unless `path` is a healthy Venda database. (+4 more)

### Community 41 - "list_system_printers"
Cohesion: 0.17
Nodes (13): get_printers(), _default_file_printer_device(), list_system_printers(), _print_via_cups(), The Windows spooler module, whether the backend runs as a package or directly., Printers installed in the operating system: [{name, is_default}]., Send raw bytes to a CUPS queue and wait until they reach the printer., Send ESC/POS bytes to a receipt printer. Supports the following… (+5 more)

### Community 42 - "GatewayConfig"
Cohesion: 0.35
Nodes (4): base_url_for(), GatewayConfig, MtnMomoAdapter, A gateway row with its secrets decrypted and ready to use.

### Community 43 - "build_receipt"
Cohesion: 0.21
Nodes (13): _barcode_bytes(), build_labels(), build_receipt(), wrapped(), _logo_bytes(), _printable(), Lay out a receipt as ESC/POS bytes for an 80 mm thermal printer. ``store`` :…, Centered barcode with its digits below, or b"" if it cannot fit the paper. (+5 more)

### Community 44 - "error_message_from_payload"
Cohesion: 0.44
Nodes (4): error_message_from_payload(), FapshiAdapter, _http_json(), Moala signs timestamp + METHOD + path + compact JSON body with HMAC-SHA256.

### Community 45 - "_print_receipt"
Cohesion: 0.29
Nodes (7): _print_receipt(), setting(), Print a receipt with the store's branding; raises HTTP 503 if it fails., ReceiptPrintRequest, print_receipt_with_timeout(), _do(), Attempt to print a receipt, bounded by a few seconds more than ``wait``.…

## Knowledge Gaps
- **153 isolated node(s):** `_PrinterInfo4`, `_JobInfo1`, `type`, `type`, `name` (+148 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 313 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `creditsShared.tsx`, `SettingsPage.tsx`, `frontend/package.json`, `CameraScanner.tsx`, `SalesTerminal.tsx`, `App.tsx`, `FinancialReports.tsx`, `useLanguage`, `InventoryPage.tsx`, `LanguageContext.tsx`, `LendingPage.tsx`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Why does `useLanguage()` connect `useLanguage` to `creditsShared.tsx`, `react`, `SettingsPage.tsx`, `CameraScanner.tsx`, `SalesTerminal.tsx`, `App.tsx`, `FinancialReports.tsx`, `InventoryPage.tsx`, `LanguageContext.tsx`, `LendingPage.tsx`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Why does `get_session()` connect `get_session` to `PaymentGateway`, `build.py`, `post`, `app.py`, `initiate_momo_payment`, `Request`, `import_database`, `models.py`, `_print_receipt`, `Product`, `access.py`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `get_session()` (e.g. with `create_admin()` and `seed()`) actually correct?**
  _`get_session()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `_PrinterInfo4`, `_JobInfo1`, `type` to the rest of the system?**
  _153 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `creditsShared.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1268939393939394 - nodes in this community are weakly interconnected._
- **Should `payments.py` be split into smaller, more focused modules?**
  _Cohesion score 0.09116809116809117 - nodes in this community are weakly interconnected._