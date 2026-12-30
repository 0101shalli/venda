# Graph Report - venda  (2026-12-30)

## Corpus Check
- 72 files · ~102,275 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 2, .spec 1, .css 1)

## Summary
- 974 nodes · 2648 edges · 50 communities (39 shown, 11 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 230 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ed6a45bd`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- PaymentError
- payments.py
- database.py
- PaymentGateway
- app.py
- get_session
- frontend/package.json
- Request
- CameraScanner.tsx
- useCurrency
- finance_report
- compilerOptions
- build.py
- FinancialReports.tsx
- creditsShared.tsx
- Product
- validation.py
- deps.py
- useLanguage
- compilerOptions
- _print_receipt
- autostart.sh
- graphify.js
- venda
- AGENTS.md
- deps/package.json
- deps_temp_da38f103/package.json
- GlobalHistogramBinarizer
- LendingPage.tsx
- utils.py
- access.py
- GatewayConfig
- self_check
- MobilePaymentSettings.tsx
- App.tsx
- windows_printing.py
- list_system_printers
- backup_database
- ._request
- FrontendFiles
- id_check.py
- launch.py
- start_desktop
- react
- _get_static_dir
- _prepare_packaged_app
- _round_money

## God Nodes (most connected - your core abstractions)
1. `get_session()` - 93 edges
2. `useLanguage()` - 63 edges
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

## Communities (50 total, 11 thin omitted)

### Community 0 - "PaymentError"
Cohesion: 0.30
Nodes (7): error_message_from_payload(), FapshiAdapter, _http_json(), MtnMomoAdapter, PaymentError, A payment failure the cashier can read and act on., Exception

### Community 1 - "payments.py"
Cohesion: 0.10
Nodes (21): BankTransferAdapter, decrypt_secret(), encrypt_secret(), _encryption_key(), EncryptionUnavailable, _key_file_path(), _load_master_secret(), mask_secret() (+13 more)

### Community 2 - "database.py"
Cohesion: 0.09
Nodes (27): create_admin(), main(), Create an admin user in the local SQLite database. Usage: python3…, convert_venda2_db(), create_db_and_tables(), get_data_directory(), get_database_file(), get_database_url() (+19 more)

### Community 3 - "PaymentGateway"
Cohesion: 0.09
Nodes (37): _cart_total(), confirm_momo_payment(), create_momo_qr_payment(), _finalize_momo_sale(), _gateway_public_dict(), get_momo_payment(), initiate_momo_payment(), _mark_payment_failed() (+29 more)

### Community 4 - "app.py"
Cohesion: 0.05
Nodes (50): access, ChangePasswordRequest, check_id_document(), create_financial_entry(), ean13_check_digit(), FinancialEntryCreate, generate_barcode(), get_printers() (+42 more)

### Community 5 - "get_session"
Cohesion: 0.10
Nodes (39): analytics(), analytics_detailed(), export_activity_logs_pdf(), export_sales(), generate_batch_number(), get_activity_logs(), get_all_sessions(), get_card_items() (+31 more)

### Community 6 - "frontend/package.json"
Cohesion: 0.05
Nodes (36): dependencies, html5-qrcode, jsbarcode, jspdf, react, react-dom, react-router-dom, devDependencies (+28 more)

### Community 7 - "Request"
Cohesion: 0.10
Nodes (55): end_sessions(), Sign a user out everywhere (except session `keep`). The caller commits., adjust_stock(), _apply_gateway_payload(), bulk_update_profit(), cancel_credit(), change_password(), _check_may_manage() (+47 more)

### Community 8 - "CameraScanner.tsx"
Cohesion: 0.11
Nodes (26): CameraScanner(), CameraScannerProps, decodeEanLocalCanvas(), decodeEanLocalRow(), decodeEanRowPhase(), Decoder, EAN_FIRST_PARITY, EAN_G (+18 more)

### Community 9 - "useCurrency"
Cohesion: 0.12
Nodes (32): RefundOrderItem, useCurrency(), Order, OrderItem, OrderItemsModal(), OrdersPage(), BargainModal(), BorrowCardModal() (+24 more)

### Community 10 - "finance_report"
Cohesion: 0.14
Nodes (34): _auto_update_card_status(), _cash_flows(), delete_lending_account(), delete_product(), _finalize_borrow_card_sale(), finance_report(), get_borrow_card(), get_lending_account() (+26 more)

### Community 11 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, allowSyntheticDefaultImports, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib (+10 more)

### Community 12 - "build.py"
Cohesion: 0.15
Nodes (26): argparse, build_desktop(), build_frontend(), clean_outputs(), current_target(), ensure_pyinstaller(), executable_path(), install_backend_dependencies() (+18 more)

### Community 13 - "FinancialReports.tsx"
Cohesion: 0.07
Nodes (44): brandingContactLines(), brandingIdentityHtml(), fetchStoreBranding(), Amounts, Cell, Entry, ENTRY_TYPES, EXPENSE_CATEGORIES (+36 more)

### Community 14 - "creditsShared.tsx"
Cohesion: 0.12
Nodes (23): BarcodeModal(), brandingIdentityLines(), CREDIT_STATUS_LABEL, CreditBarcode(), DEFAULT_BRANDING, getT(), printBrandingFooterHtml(), printCreditCard() (+15 more)

### Community 15 - "Product"
Cohesion: 0.14
Nodes (27): _borrow_interval_days(), create_borrow_card(), create_product(), _expiry_days(), _expiry_state(), export_products(), get_inventory(), import_products() (+19 more)

### Community 16 - "validation.py"
Cohesion: 0.20
Nodes (22): _clean_lending_account(), _clean_product(), Check the fields present in a product form and return them tidied., Check a lending account form, including that new ID pictures show an ID., clean_date(), clean_email(), clean_line(), clean_name() (+14 more)

### Community 17 - "deps.py"
Cohesion: 0.14
Nodes (25): check_node(), ensure_backend(), ensure_frontend(), install_node(), install_python(), is_online(), main(), npm_command() (+17 more)

### Community 18 - "useLanguage"
Cohesion: 0.17
Nodes (16): BarcodeScanner(), BarcodeScannerProps, ProductInfo, PoweredBy(), ScanToast(), ScanToastProps, menuItems, Sidebar() (+8 more)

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

### Community 31 - "LendingPage.tsx"
Cohesion: 0.12
Nodes (23): CurrencyProvider(), DailySalesChart(), InventoryValuationChart(), BorrowCardsModal(), BorrowCardSummary, CardDetailModal(), CardItem, dataUrlImageFormat() (+15 more)

### Community 32 - "utils.py"
Cohesion: 0.10
Nodes (23): create_excel_report(), create_pdf_report(), _default_file_printer_device(), generate_barcode_image(), _logo_bytes(), print_receipt_with_timeout(), _do(), _print_via_cups() (+15 more)

### Community 33 - "access.py"
Cohesion: 0.19
Nodes (13): authorize(), _hash(), _identify(), Request, Sign-in tokens and the roles allowed on each API route. Signing in returns a…, Create a session for a user who proved their password. Returns (token, session…, App-wide dependency: identify the caller and check the route's roles., start_session() (+5 more)

### Community 34 - "GatewayConfig"
Cohesion: 0.28
Nodes (5): base_url_for(), GatewayConfig, A gateway row with its secrets decrypted and ready to use., Constant-time comparison of a webhook signature against the stored secret., verify_webhook_secret()

### Community 35 - "self_check"
Cohesion: 0.13
Nodes (14): Try the parts that are only loaded when used. build.py runs this on every…, self_check(), receipt(), _barcode_bytes(), build_labels(), build_receipt(), wrapped(), _printable() (+6 more)

### Community 36 - "MobilePaymentSettings.tsx"
Cohesion: 0.25
Nodes (6): EMPTY_FORM, FormState, Gateway, MobilePaymentSettings(), Provider, readError()

### Community 37 - "App.tsx"
Cohesion: 0.10
Nodes (38): App(), routePermissions, ChangePasswordModal(), Theme, ThemeContext, ThemeContextType, ThemeProvider(), useTheme() (+30 more)

### Community 38 - "windows_printing.py"
Cohesion: 0.18
Nodes (15): _default_printer(), _DocInfo, _job_status(), _JobInfo1, _last_error(), list_printers(), print_raw(), _PrinterInfo4 (+7 more)

### Community 39 - "list_system_printers"
Cohesion: 0.40
Nodes (5): printers(), list_system_printers(), The Windows spooler module, whether the backend runs as a package or directly., Printers installed in the operating system: [{name, is_default}]., _windows_printing()

### Community 40 - "backup_database"
Cohesion: 0.33
Nodes (6): api_route, backup_database(), _copy_sqlite_db(), export_database(), _get_db_file_path(), Copy a live SQLite file consistently (safe while the app is writing).

### Community 42 - "FrontendFiles"
Cohesion: 0.50
Nodes (3): FrontendFiles, The built frontend. Page addresses such as /sales are handled by index.html., StaticFiles

### Community 43 - "id_check.py"
Cohesion: 0.16
Nodes (17): analyse_lines(), check_id_image(), _compact(), _plain(), Check that an uploaded picture really shows an identification document. The…, Return {ok, code, message, warnings} for a picture sent as a data URL., OCR a PIL image. The engine is loaded once and used by one thread at a time., Score recognised text. Separate from OCR so the rules can be tested alone. (+9 more)

### Community 44 - "launch.py"
Cohesion: 0.10
Nodes (22): http_server, json, backend_answers(), choose_port(), fetch(), frontend_answers(), main(), use_built_frontend() (+14 more)

### Community 45 - "start_desktop"
Cohesion: 0.29
Nodes (7): _desktop_backend_available(), _free_port(), The preferred port, or the next one that no other program uses., _show_error(), start_api_server(), start_desktop(), _venda_answers()

### Community 46 - "react"
Cohesion: 0.09
Nodes (29): BarcodeModalProps, CreditProcessModal(), Props, STATUS_LABEL, MetaModal(), MetaModalProps, SalesData, DEFAULT_CATEGORIES (+21 more)

## Knowledge Gaps
- **156 isolated node(s):** `_PrinterInfo4`, `_JobInfo1`, `type`, `type`, `name` (+151 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 367 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `MobilePaymentSettings.tsx`, `App.tsx`, `frontend/package.json`, `CameraScanner.tsx`, `useCurrency`, `FinancialReports.tsx`, `creditsShared.tsx`, `useLanguage`, `LendingPage.tsx`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Why does `useLanguage()` connect `useLanguage` to `MobilePaymentSettings.tsx`, `App.tsx`, `CameraScanner.tsx`, `useCurrency`, `FinancialReports.tsx`, `react`, `creditsShared.tsx`, `LendingPage.tsx`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Why does `get_session()` connect `get_session` to `access.py`, `database.py`, `PaymentGateway`, `app.py`, `Request`, `backup_database`, `finance_report`, `Product`, `_print_receipt`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `get_session()` (e.g. with `create_admin()` and `seed()`) actually correct?**
  _`get_session()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `_PrinterInfo4`, `_JobInfo1`, `type` to the rest of the system?**
  _156 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `payments.py` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Should `database.py` be split into smaller, more focused modules?**
  _Cohesion score 0.09274193548387097 - nodes in this community are weakly interconnected._