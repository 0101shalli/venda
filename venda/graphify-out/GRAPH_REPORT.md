# Graph Report - venda  (2026-12-29)

## Corpus Check
- 71 files · ~101,525 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 2, .spec 1, .css 1)

## Summary
- 971 nodes · 2642 edges · 45 communities (38 shown, 7 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 230 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `69f49ce7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ProductModal.tsx
- payments.py
- create_admin.py
- PaymentGateway
- app.py
- get_session
- frontend/package.json
- Request
- CameraScanner.tsx
- SalesTerminal.tsx
- Product
- compilerOptions
- build.py
- FinancialReports.tsx
- OrdersPage.tsx
- Batch
- access.py
- deps.py
- App.tsx
- compilerOptions
- print_labels
- autostart.sh
- graphify.js
- venda
- AGENTS.md
- deps/package.json
- deps_temp_da38f103/package.json
- GlobalHistogramBinarizer
- AnalyticsPage.tsx
- utils.py
- database.py
- finance_report
- self_check
- _print_receipt
- LendingPage.tsx
- windows_printing.py
- print_receipt_with_timeout
- import_database
- _round_money
- id_check.py
- launch.py
- useLanguage

## God Nodes (most connected - your core abstractions)
1. `get_session()` - 93 edges
2. `useLanguage()` - 61 edges
3. `log_activity()` - 47 edges
4. `useCurrency()` - 39 edges
5. `Product` - 37 edges
6. `_request_actor()` - 36 edges
7. `User` - 31 edges
8. `react` - 30 edges
9. `finance_report()` - 23 edges
10. `PaymentGateway` - 21 edges

## Surprising Connections (you probably didn't know these)
- `install_backend_dependencies()` --calls--> `install_python()`  [EXTRACTED]
  build.py → deps.py
- `npm_command()` --calls--> `npm_command()`  [EXTRACTED]
  build.py → deps.py
- `build_frontend()` --calls--> `install_node()`  [EXTRACTED]
  build.py → deps.py
- `main()` --calls--> `ensure_backend()`  [EXTRACTED]
  launch.py → deps.py
- `main()` --calls--> `ensure_frontend()`  [EXTRACTED]
  launch.py → deps.py

## Import Cycles
- None detected.

## Communities (45 total, 7 thin omitted)

### Community 0 - "ProductModal.tsx"
Cohesion: 0.18
Nodes (18): BarcodeModal(), BarcodeModalProps, CreditBarcode(), BarcodeImage(), DEFAULT_CATEGORIES, EMPTY_FORM, Product, ProductModal() (+10 more)

### Community 1 - "payments.py"
Cohesion: 0.07
Nodes (40): BankTransferAdapter, base_url_for(), decrypt_secret(), encrypt_secret(), _encryption_key(), EncryptionUnavailable, error_message_from_payload(), FapshiAdapter (+32 more)

### Community 2 - "create_admin.py"
Cohesion: 0.15
Nodes (13): create_admin(), main(), Create an admin user in the local SQLite database. Usage: python3…, Backend package initializer. Importing `venda.backend` will ensure the sqlite3…, Seed script — inserts sample products into the store database for testing. Run…, Patch the sqlite3 module to use pysqlite3 when built-in sqlite3 is unavailable., database, models (+5 more)

### Community 3 - "PaymentGateway"
Cohesion: 0.09
Nodes (37): _cart_total(), confirm_momo_payment(), create_momo_qr_payment(), _finalize_momo_sale(), _gateway_public_dict(), get_momo_payment(), initiate_momo_payment(), _mark_payment_failed() (+29 more)

### Community 4 - "app.py"
Cohesion: 0.06
Nodes (44): access, _borrow_interval_days(), ChangePasswordRequest, _desktop_backend_available(), ean13_check_digit(), FinancialEntryCreate, _free_port(), generate_barcode() (+36 more)

### Community 5 - "get_session"
Cohesion: 0.09
Nodes (40): analytics(), analytics_detailed(), _auto_update_card_status(), delete_lending_account(), export_products(), generate_batch_number(), get_activity_logs(), get_all_sessions() (+32 more)

### Community 6 - "frontend/package.json"
Cohesion: 0.05
Nodes (37): dependencies, html5-qrcode, jsbarcode, jspdf, react, react-dom, react-router-dom, devDependencies (+29 more)

### Community 7 - "Request"
Cohesion: 0.12
Nodes (48): adjust_stock(), _apply_gateway_payload(), bulk_update_profit(), change_password(), _check_may_manage(), _clean_lending_account(), create_borrow_card(), create_financial_entry() (+40 more)

### Community 8 - "CameraScanner.tsx"
Cohesion: 0.11
Nodes (26): CameraScanner(), CameraScannerProps, decodeEanLocalCanvas(), decodeEanLocalRow(), decodeEanRowPhase(), Decoder, EAN_FIRST_PARITY, EAN_G (+18 more)

### Community 9 - "SalesTerminal.tsx"
Cohesion: 0.12
Nodes (27): BarcodeScanner(), BarcodeScannerProps, ProductInfo, CreditProcessModal(), Props, STATUS_LABEL, StoreCredit, ScanToast() (+19 more)

### Community 10 - "Product"
Cohesion: 0.16
Nodes (36): cancel_credit(), claim_credit(), create_refund(), create_sale(), _credit_to_dict(), delete_product(), export_sales(), _finalize_borrow_card_sale() (+28 more)

### Community 11 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, allowSyntheticDefaultImports, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib (+10 more)

### Community 12 - "build.py"
Cohesion: 0.16
Nodes (25): argparse, build_desktop(), build_frontend(), clean_outputs(), current_target(), ensure_pyinstaller(), executable_path(), install_backend_dependencies() (+17 more)

### Community 13 - "FinancialReports.tsx"
Cohesion: 0.09
Nodes (37): brandingContactLines(), brandingIdentityHtml(), brandingIdentityLines(), CREDIT_STATUS_LABEL, DEFAULT_BRANDING, fetchStoreBranding(), getT(), printBrandingFooterHtml() (+29 more)

### Community 14 - "OrdersPage.tsx"
Cohesion: 0.14
Nodes (20): printCreditCard(), Props, RefundModal(), RefundOrderItem, Props, STATUS_LABEL, STATUS_STYLE, StatusFilter (+12 more)

### Community 15 - "Batch"
Cohesion: 0.19
Nodes (19): create_product(), _expiry_days(), _expiry_state(), import_products(), inventory_stats(), lookup_product(), make_unique_batch_number(), _parse_bool() (+11 more)

### Community 16 - "access.py"
Cohesion: 0.11
Nodes (33): authorize(), end_sessions(), _hash(), _identify(), Request, Sign-in tokens and the roles allowed on each API route. Signing in returns a…, Create a session for a user who proved their password. Returns (token, session…, Sign a user out everywhere (except session `keep`). The caller commits. (+25 more)

### Community 17 - "deps.py"
Cohesion: 0.14
Nodes (25): check_node(), ensure_backend(), ensure_frontend(), install_node(), install_python(), is_online(), main(), npm_command() (+17 more)

### Community 18 - "App.tsx"
Cohesion: 0.13
Nodes (25): App(), routePermissions, ChangePasswordModal(), menuItems, Sidebar(), SidebarProps, LanguageContext, LanguageContextType (+17 more)

### Community 19 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, include

### Community 20 - "print_labels"
Cohesion: 0.13
Nodes (17): export_activity_logs_pdf(), LabelPrintRequest, print_labels(), print_test_page(), PrinterTestRequest, _query_activity_logs(), Print product labels on the POS printer., Print a test page on the given printer, so it can be tried before saving. (+9 more)

### Community 21 - "autostart.sh"
Cohesion: 0.33
Nodes (3): autostart.sh script, write_unit(), run.sh script

### Community 22 - "graphify.js"
Cohesion: 0.40
Nodes (3): IMPORTANT: keep the reminder string free of backticks and $(...) constructs., ref_fs, ref_path

### Community 23 - "venda"
Cohesion: 0.33
Nodes (5): Desktop packages, Documentation, Run the system, Setup, venda

### Community 31 - "AnalyticsPage.tsx"
Cohesion: 0.12
Nodes (20): CurrencyContext, CurrencyContextType, CurrencyProvider(), AnalyticsPage(), ChartTile(), DailySalesChart(), DetailedAnalytics, exportToExcel() (+12 more)

### Community 32 - "utils.py"
Cohesion: 0.11
Nodes (24): _barcode_bytes(), build_labels(), build_receipt(), wrapped(), create_excel_report(), create_pdf_report(), generate_barcode_image(), _logo_bytes() (+16 more)

### Community 33 - "database.py"
Cohesion: 0.19
Nodes (14): convert_venda2_db(), create_db_and_tables(), get_data_directory(), get_database_file(), get_database_url(), is_venda2_db(), Path, True if Venda 2 has upgraded this file (only Venda 2 uses Alembic). (+6 more)

### Community 34 - "finance_report"
Cohesion: 0.38
Nodes (6): _cash_flows(), finance_report(), _in_range(), _income_statement(), _parse_report_date(), Income statement and cash flow for a period, plus today's balance sheet.

### Community 35 - "self_check"
Cohesion: 0.15
Nodes (8): get_printers(), Try the parts that are only loaded when used. build.py runs this on every…, self_check(), passwords(), printers(), verify_password(), list_system_printers(), Printers installed in the operating system: [{name, is_default}].

### Community 36 - "_print_receipt"
Cohesion: 0.17
Nodes (11): _activity_pdf(), setting(), _print_receipt(), setting(), Print a receipt with the store's branding; raises HTTP 503 if it fails.…, Activity log as a PDF, headed by the store's branding., ReceiptPrintRequest, receipt() (+3 more)

### Community 37 - "LendingPage.tsx"
Cohesion: 0.09
Nodes (39): EMPTY_FORM, FormState, Gateway, MobilePaymentSettings(), Provider, readError(), AccountFormModal(), BorrowCardSummary (+31 more)

### Community 38 - "windows_printing.py"
Cohesion: 0.18
Nodes (15): _default_printer(), _DocInfo, _job_status(), _JobInfo1, _last_error(), list_printers(), print_raw(), _PrinterInfo4 (+7 more)

### Community 39 - "print_receipt_with_timeout"
Cohesion: 0.15
Nodes (13): _default_file_printer_device(), print_receipt_with_timeout(), _do(), _print_via_cups(), The Windows spooler module, whether the backend runs as a package or directly., Send raw bytes to a CUPS queue and wait until they reach the printer., Send ESC/POS bytes to a receipt printer. Supports the following…, Attempt to print a receipt, bounded by a few seconds more than ``wait``.… (+5 more)

### Community 40 - "import_database"
Cohesion: 0.22
Nodes (10): api_route, backup_database(), _copy_sqlite_db(), export_database(), _get_db_file_path(), import_database(), Copy a live SQLite file consistently (safe while the app is writing)., Raise HTTP 400 unless `path` is a healthy Venda database. (+2 more)

### Community 42 - "_round_money"
Cohesion: 0.13
Nodes (9): FrontendFiles, _get_static_dir(), _prepare_packaged_app(), Round every float in a nested report structure., The built frontend. Page addresses such as /sales are handled by index.html., Undo two things about packaged programs that break the app., Resolve the bundled frontend in source checkouts and PyInstaller builds., _round_money() (+1 more)

### Community 43 - "id_check.py"
Cohesion: 0.13
Nodes (21): check_id_document(), IdCheckRequest, Tell whether a picture shows an ID, so the form can warn before saving., analyse_lines(), check_id_image(), _compact(), _plain(), Check that an uploaded picture really shows an identification document. The… (+13 more)

### Community 44 - "launch.py"
Cohesion: 0.11
Nodes (21): http_server, json, backend_answers(), choose_port(), fetch(), frontend_answers(), main(), use_built_frontend() (+13 more)

### Community 46 - "useLanguage"
Cohesion: 0.13
Nodes (23): MetaModal(), MetaModalProps, SalesData, useCurrency(), useLanguage(), CATEGORIES, categoryLabelMap, fuzzySearch() (+15 more)

## Knowledge Gaps
- **156 isolated node(s):** `_PrinterInfo4`, `_JobInfo1`, `type`, `type`, `name` (+151 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 367 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `App.tsx` to `ProductModal.tsx`, `LendingPage.tsx`, `frontend/package.json`, `CameraScanner.tsx`, `SalesTerminal.tsx`, `FinancialReports.tsx`, `useLanguage`, `OrdersPage.tsx`, `AnalyticsPage.tsx`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Why does `useLanguage()` connect `useLanguage` to `ProductModal.tsx`, `LendingPage.tsx`, `CameraScanner.tsx`, `SalesTerminal.tsx`, `FinancialReports.tsx`, `OrdersPage.tsx`, `App.tsx`, `AnalyticsPage.tsx`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Why does `get_session()` connect `get_session` to `database.py`, `finance_report`, `PaymentGateway`, `app.py`, `_print_receipt`, `create_admin.py`, `Request`, `import_database`, `Product`, `Batch`, `access.py`, `print_labels`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `get_session()` (e.g. with `create_admin()` and `seed()`) actually correct?**
  _`get_session()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `_PrinterInfo4`, `_JobInfo1`, `type` to the rest of the system?**
  _156 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `payments.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06682692307692308 - nodes in this community are weakly interconnected._
- **Should `PaymentGateway` be split into smaller, more focused modules?**
  _Cohesion score 0.08961593172119488 - nodes in this community are weakly interconnected._