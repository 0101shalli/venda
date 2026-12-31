# Graph Report - venda  (2026-12-31)

## Corpus Check
- 73 files · ~104,022 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 2, .spec 1, .css 1)

## Summary
- 994 nodes · 2689 edges · 47 communities (38 shown, 9 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 233 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5fd8df11`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- creditsShared.tsx
- payments.py
- database.py
- PaymentGateway
- app.py
- get_session
- frontend/package.json
- Request
- CameraScanner.tsx
- useLanguage
- finance_report
- compilerOptions
- build.py
- FinancialReports.tsx
- OrdersPage.tsx
- Product
- access.py
- deps.py
- App.tsx
- compilerOptions
- _print_receipt
- autostart.sh
- graphify.js
- venda
- AGENTS.md
- deps/package.json
- deps_temp_da38f103/package.json
- GlobalHistogramBinarizer
- AnalyticsPage.tsx
- utils.py
- create_refund
- smoke_test
- build_receipt
- LendingPage.tsx
- windows_printing.py
- self_check
- backup_database
- FrontendFiles
- id_check.py
- launch.py
- start_desktop
- ProductModal.tsx
- _get_static_dir
- _prepare_packaged_app

## God Nodes (most connected - your core abstractions)
1. `get_session()` - 93 edges
2. `useLanguage()` - 63 edges
3. `log_activity()` - 47 edges
4. `useCurrency()` - 39 edges
5. `Product` - 37 edges
6. `_request_actor()` - 36 edges
7. `User` - 31 edges
8. `react` - 31 edges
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

## Communities (47 total, 9 thin omitted)

### Community 0 - "creditsShared.tsx"
Cohesion: 0.13
Nodes (29): brandingContactLines(), brandingIdentityHtml(), brandingIdentityLines(), CREDIT_STATUS_LABEL, DEFAULT_BRANDING, fetchStoreBranding(), getT(), printBrandingFooterHtml() (+21 more)

### Community 1 - "payments.py"
Cohesion: 0.07
Nodes (38): adapter_for(), BankTransferAdapter, base_url_for(), decrypt_secret(), encrypt_secret(), _encryption_key(), EncryptionUnavailable, error_message_from_payload() (+30 more)

### Community 2 - "database.py"
Cohesion: 0.09
Nodes (28): create_admin(), main(), Create an admin user in the local SQLite database. Usage: python3…, convert_venda2_db(), create_db_and_tables(), get_data_directory(), get_database_file(), get_database_url() (+20 more)

### Community 3 - "PaymentGateway"
Cohesion: 0.09
Nodes (35): _cart_total(), confirm_momo_payment(), create_momo_qr_payment(), _finalize_momo_sale(), _gateway_public_dict(), get_momo_payment(), initiate_momo_payment(), _mark_payment_failed() (+27 more)

### Community 4 - "app.py"
Cohesion: 0.05
Nodes (49): access, analytics(), analytics_detailed(), ChangePasswordRequest, create_financial_entry(), ean13_check_digit(), FinancialEntryCreate, generate_barcode() (+41 more)

### Community 5 - "get_session"
Cohesion: 0.12
Nodes (33): export_activity_logs_pdf(), export_sales(), generate_batch_number(), get_activity_logs(), get_all_sessions(), get_card_items(), get_product_bargain(), get_product_sales() (+25 more)

### Community 6 - "frontend/package.json"
Cohesion: 0.05
Nodes (37): dependencies, html5-qrcode, jsbarcode, jspdf, react, react-dom, react-router-dom, devDependencies (+29 more)

### Community 7 - "Request"
Cohesion: 0.10
Nodes (59): end_sessions(), Sign a user out everywhere (except session `keep`). The caller commits., adjust_stock(), _apply_gateway_payload(), bulk_update_profit(), cancel_credit(), change_password(), _check_may_manage() (+51 more)

### Community 8 - "CameraScanner.tsx"
Cohesion: 0.10
Nodes (25): CameraScannerProps, decodeEanLocalCanvas(), decodeEanLocalRow(), decodeEanRowPhase(), Decoder, EAN_FIRST_PARITY, EAN_G, EAN_L (+17 more)

### Community 9 - "useLanguage"
Cohesion: 0.12
Nodes (35): BarcodeScanner(), BarcodeScannerProps, ProductInfo, CameraScanner(), CreditProcessModal(), Props, STATUS_LABEL, CreditBarcode() (+27 more)

### Community 10 - "finance_report"
Cohesion: 0.14
Nodes (32): _auto_update_card_status(), _borrow_interval_days(), _cash_flows(), create_borrow_card(), delete_lending_account(), _finalize_borrow_card_sale(), finance_report(), get_borrow_card() (+24 more)

### Community 11 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, allowSyntheticDefaultImports, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib (+10 more)

### Community 12 - "build.py"
Cohesion: 0.18
Nodes (23): argparse, build_desktop(), build_frontend(), clean_outputs(), current_target(), ensure_pyinstaller(), executable_path(), install_backend_dependencies() (+15 more)

### Community 13 - "FinancialReports.tsx"
Cohesion: 0.12
Nodes (18): Amounts, Cell, Entry, ENTRY_TYPES, EXPENSE_CATEGORIES, exportCsv(), FinancialReports(), IncomeStatement (+10 more)

### Community 14 - "OrdersPage.tsx"
Cohesion: 0.13
Nodes (22): printCreditCard(), StoreCredit, InvoiceQr(), Props, RefundModal(), RefundOrderItem, Props, STATUS_LABEL (+14 more)

### Community 15 - "Product"
Cohesion: 0.14
Nodes (26): create_product(), _expiry_days(), _expiry_state(), export_products(), get_inventory(), import_products(), inventory_stats(), lookup_product() (+18 more)

### Community 16 - "access.py"
Cohesion: 0.10
Nodes (34): authorize(), _hash(), _identify(), Request, Sign-in tokens and the roles allowed on each API route. Signing in returns a…, Create a session for a user who proved their password. Returns (token, session…, App-wide dependency: identify the caller and check the route's roles., start_session() (+26 more)

### Community 17 - "deps.py"
Cohesion: 0.12
Nodes (28): check_node(), ensure_backend(), ensure_frontend(), install_node(), install_python(), is_online(), main(), npm_command() (+20 more)

### Community 18 - "App.tsx"
Cohesion: 0.13
Nodes (26): App(), routePermissions, ChangePasswordModal(), PoweredBy(), menuItems, Sidebar(), SidebarProps, LanguageContext (+18 more)

### Community 19 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, include

### Community 20 - "_print_receipt"
Cohesion: 0.10
Nodes (21): _activity_pdf(), setting(), _print_receipt(), setting(), print_test_page(), PrinterTestRequest, Print a receipt with the store's branding; raises HTTP 503 if it fails.…, Print a test page on the given printer, so it can be tried before saving. (+13 more)

### Community 21 - "autostart.sh"
Cohesion: 0.33
Nodes (3): autostart.sh script, write_unit(), run.sh script

### Community 22 - "graphify.js"
Cohesion: 0.40
Nodes (3): IMPORTANT: keep the reminder string free of backticks and $(...) constructs., ref_fs, ref_path

### Community 23 - "venda"
Cohesion: 0.33
Nodes (5): Desktop packages, Documentation, Run the system, Setup, Venda

### Community 31 - "AnalyticsPage.tsx"
Cohesion: 0.12
Nodes (20): CurrencyContext, CurrencyContextType, CurrencyProvider(), AnalyticsPage(), ChartTile(), DailySalesChart(), DetailedAnalytics, exportToExcel() (+12 more)

### Community 32 - "utils.py"
Cohesion: 0.10
Nodes (23): create_excel_report(), create_pdf_report(), _default_file_printer_device(), generate_barcode_image(), print_receipt_with_timeout(), _do(), _print_via_cups(), Generate a barcode image byte stream for the given value. This function lazy-… (+15 more)

### Community 33 - "create_refund"
Cohesion: 0.60
Nodes (6): create_refund(), _credit_to_dict(), get_credits(), lookup_credit(), _make_unique_credit_code(), StoreCredit

### Community 34 - "smoke_test"
Cohesion: 0.67
Nodes (4): Start the packaged app as a user would and check that it really works., smoke_test(), fail(), messages()

### Community 35 - "build_receipt"
Cohesion: 0.15
Nodes (18): receipt(), _barcode_bytes(), build_labels(), build_receipt(), wrapped(), _logo_bytes(), _printable(), _qr_bytes() (+10 more)

### Community 37 - "LendingPage.tsx"
Cohesion: 0.09
Nodes (36): EMPTY_FORM, FormState, Gateway, MobilePaymentSettings(), Provider, readError(), useTheme(), AccountFormModal() (+28 more)

### Community 38 - "windows_printing.py"
Cohesion: 0.20
Nodes (14): _default_printer(), _DocInfo, _job_status(), _JobInfo1, _last_error(), list_printers(), print_raw(), _PrinterInfo4 (+6 more)

### Community 39 - "self_check"
Cohesion: 0.14
Nodes (11): get_printers(), invoice_qr(), QR code of an invoice number, for receipts shown on screen., Try the parts that are only loaded when used. build.py runs this on every…, self_check(), printers(), qr_code(), list_system_printers() (+3 more)

### Community 40 - "backup_database"
Cohesion: 0.33
Nodes (6): api_route, backup_database(), _copy_sqlite_db(), export_database(), _get_db_file_path(), Copy a live SQLite file consistently (safe while the app is writing).

### Community 42 - "FrontendFiles"
Cohesion: 0.50
Nodes (3): FrontendFiles, The built frontend. Page addresses such as /sales are handled by index.html., StaticFiles

### Community 43 - "id_check.py"
Cohesion: 0.14
Nodes (19): check_id_document(), IdCheckRequest, Tell whether a picture shows an ID, so the form can warn before saving., analyse_lines(), check_id_image(), _compact(), _plain(), Check that an uploaded picture really shows an identification document. The… (+11 more)

### Community 44 - "launch.py"
Cohesion: 0.10
Nodes (22): http_server, json, backend_answers(), choose_port(), fetch(), frontend_answers(), main(), use_built_frontend() (+14 more)

### Community 45 - "start_desktop"
Cohesion: 0.15
Nodes (11): _desktop_backend_available(), _free_port(), The preferred port, or the next one that no other program uses., Where the window keeps its cache, the language and the sign-in., Show the app in its own window until it is closed. False if the window stays…, _show_error(), _show_window(), start_api_server() (+3 more)

### Community 46 - "ProductModal.tsx"
Cohesion: 0.10
Nodes (26): BarcodeModal(), BarcodeModalProps, MetaModal(), MetaModalProps, SalesData, BarcodeImage(), DEFAULT_CATEGORIES, EMPTY_FORM (+18 more)

## Knowledge Gaps
- **156 isolated node(s):** `_PrinterInfo4`, `_JobInfo1`, `type`, `type`, `name` (+151 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 375 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `App.tsx` to `creditsShared.tsx`, `LendingPage.tsx`, `frontend/package.json`, `CameraScanner.tsx`, `useLanguage`, `FinancialReports.tsx`, `ProductModal.tsx`, `OrdersPage.tsx`, `AnalyticsPage.tsx`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Why does `useLanguage()` connect `useLanguage` to `creditsShared.tsx`, `LendingPage.tsx`, `CameraScanner.tsx`, `FinancialReports.tsx`, `ProductModal.tsx`, `OrdersPage.tsx`, `App.tsx`, `AnalyticsPage.tsx`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Why does `get_session()` connect `get_session` to `create_refund`, `database.py`, `PaymentGateway`, `app.py`, `Request`, `backup_database`, `finance_report`, `Product`, `access.py`, `_print_receipt`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `get_session()` (e.g. with `create_admin()` and `seed()`) actually correct?**
  _`get_session()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `_PrinterInfo4`, `_JobInfo1`, `type` to the rest of the system?**
  _156 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `creditsShared.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12605042016806722 - nodes in this community are weakly interconnected._
- **Should `payments.py` be split into smaller, more focused modules?**
  _Cohesion score 0.0706605222734255 - nodes in this community are weakly interconnected._