# Graph Report - venda  (2026-12-29)

## Corpus Check
- 69 files · ~100,102 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .spec 1, .css 1)

## Summary
- 944 nodes · 2591 edges · 48 communities (39 shown, 9 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 220 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `69f49ce7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ProductModal.tsx
- payments.py
- access.py
- initiate_momo_payment
- app.py
- get_session
- frontend/package.json
- Request
- CameraScanner.tsx
- useLanguage
- models.py
- compilerOptions
- build.py
- FinancialReports.tsx
- OrdersPage.tsx
- Product
- validation.py
- deps.py
- LanguageContext.tsx
- compilerOptions
- _print_receipt
- run.sh
- graphify.js
- venda
- AGENTS.md
- deps/package.json
- deps_temp_da38f103/package.json
- GlobalHistogramBinarizer
- AnalyticsPage.tsx
- build_receipt
- PaymentGateway
- finance_report
- _get_static_dir
- utils.py
- LendingPage.tsx
- windows_printing.py
- list_system_printers
- import_database
- create_borrow_card
- FrontendFiles
- id_check.py
- launch.py
- creditsShared.tsx
- InventoryPage.tsx
- say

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
- `build_frontend()` --calls--> `install_node()`  [EXTRACTED]
  build.py → deps.py
- `main()` --calls--> `ensure_backend()`  [EXTRACTED]
  launch.py → deps.py
- `main()` --calls--> `ensure_frontend()`  [EXTRACTED]
  launch.py → deps.py
- `end_sessions()` --uses--> `UserSession`  [INFERRED]
  backend/access.py → backend/models.py

## Import Cycles
- None detected.

## Communities (48 total, 9 thin omitted)

### Community 0 - "ProductModal.tsx"
Cohesion: 0.17
Nodes (22): BarcodeModal(), BarcodeModalProps, BarcodeImage(), PrintLabelsModal(), PrintLabelsModalProps, simpleFilter(), DEFAULT_CATEGORIES, EMPTY_FORM (+14 more)

### Community 1 - "payments.py"
Cohesion: 0.07
Nodes (40): BankTransferAdapter, base_url_for(), decrypt_secret(), encrypt_secret(), _encryption_key(), EncryptionUnavailable, error_message_from_payload(), FapshiAdapter (+32 more)

### Community 2 - "access.py"
Cohesion: 0.07
Nodes (39): authorize(), _hash(), _identify(), Request, Sign-in tokens and the roles allowed on each API route. Signing in returns a…, Create a session for a user who proved their password. Returns (token, session…, App-wide dependency: identify the caller and check the route's roles., start_session() (+31 more)

### Community 3 - "initiate_momo_payment"
Cohesion: 0.15
Nodes (20): _cart_total(), create_momo_qr_payment(), initiate_momo_payment(), _normalize_operator(), _normalize_phone_or_400(), _payment_http_error(), _payment_to_dict(), _pick_active_gateway() (+12 more)

### Community 4 - "app.py"
Cohesion: 0.06
Nodes (44): access, ChangePasswordRequest, check_id_document(), _desktop_backend_available(), ean13_check_digit(), FinancialEntryCreate, _free_port(), generate_barcode() (+36 more)

### Community 5 - "get_session"
Cohesion: 0.12
Nodes (34): export_activity_logs_pdf(), export_sales(), generate_batch_number(), get_activity_logs(), get_all_sessions(), get_card_items(), get_credits(), get_product_bargain() (+26 more)

### Community 6 - "frontend/package.json"
Cohesion: 0.05
Nodes (37): dependencies, html5-qrcode, jsbarcode, jspdf, react, react-dom, react-router-dom, devDependencies (+29 more)

### Community 7 - "Request"
Cohesion: 0.13
Nodes (50): end_sessions(), Sign a user out everywhere (except session `keep`). The caller commits., adjust_stock(), bulk_update_profit(), cancel_credit(), change_password(), _check_may_manage(), claim_credit() (+42 more)

### Community 8 - "CameraScanner.tsx"
Cohesion: 0.10
Nodes (25): CameraScannerProps, decodeEanLocalCanvas(), decodeEanLocalRow(), decodeEanRowPhase(), Decoder, EAN_FIRST_PARITY, EAN_G, EAN_L (+17 more)

### Community 9 - "useLanguage"
Cohesion: 0.17
Nodes (26): BarcodeScanner(), BarcodeScannerProps, ProductInfo, useCurrency(), useLanguage(), BorrowCardsModal(), CardDetailModal(), getStatusLabel() (+18 more)

### Community 10 - "models.py"
Cohesion: 0.14
Nodes (18): confirm_momo_payment(), _finalize_momo_sale(), get_momo_payment(), _mark_payment_failed(), Record a failure unless the payment already produced a sale., Record the sale for a confirmed payment (payment_method = 'MoMo')., Cashier-confirmed settlement, used by the manual bank transfer provider., Poll the gateway and record the sale as soon as the payment succeeds. (+10 more)

### Community 11 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, allowSyntheticDefaultImports, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib (+10 more)

### Community 12 - "build.py"
Cohesion: 0.17
Nodes (25): argparse, add_text_to_tar(), build_desktop(), build_frontend(), clean_outputs(), current_target(), ensure_pyinstaller(), executable_path() (+17 more)

### Community 13 - "FinancialReports.tsx"
Cohesion: 0.12
Nodes (18): Amounts, Cell, Entry, ENTRY_TYPES, EXPENSE_CATEGORIES, exportCsv(), FinancialReports(), IncomeStatement (+10 more)

### Community 14 - "OrdersPage.tsx"
Cohesion: 0.14
Nodes (20): CreditBarcode(), printCreditCard(), StoreCredit, Props, RefundOrderItem, Props, STATUS_LABEL, STATUS_STYLE (+12 more)

### Community 15 - "Product"
Cohesion: 0.15
Nodes (24): create_product(), _expiry_days(), _expiry_state(), export_products(), get_inventory(), import_products(), inventory_stats(), lookup_product() (+16 more)

### Community 16 - "validation.py"
Cohesion: 0.20
Nodes (22): _clean_lending_account(), _clean_product(), Check the fields present in a product form and return them tidied., Check a lending account form, including that new ID pictures show an ID., clean_date(), clean_email(), clean_line(), clean_name() (+14 more)

### Community 17 - "deps.py"
Cohesion: 0.15
Nodes (23): check_node(), ensure_backend(), ensure_frontend(), install_node(), install_python(), is_online(), main(), Check Venda's dependencies and install them only when something is needed.… (+15 more)

### Community 18 - "LanguageContext.tsx"
Cohesion: 0.17
Nodes (14): CameraScanner(), CreditProcessModal(), Props, STATUS_LABEL, ScanToast(), ScanToastProps, LanguageContext, LanguageContextType (+6 more)

### Community 19 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, include

### Community 20 - "_print_receipt"
Cohesion: 0.11
Nodes (19): _activity_pdf(), setting(), _print_receipt(), setting(), print_test_page(), PrinterTestRequest, Print a receipt with the store's branding; raises HTTP 503 if it fails.…, Print a test page on the given printer, so it can be tried before saving. (+11 more)

### Community 22 - "graphify.js"
Cohesion: 0.40
Nodes (3): IMPORTANT: keep the reminder string free of backticks and $(...) constructs., ref_fs, ref_path

### Community 23 - "venda"
Cohesion: 0.40
Nodes (4): Documentation, Run the system, Setup, venda

### Community 31 - "AnalyticsPage.tsx"
Cohesion: 0.12
Nodes (20): CurrencyContext, CurrencyContextType, CurrencyProvider(), AnalyticsPage(), ChartTile(), DailySalesChart(), DetailedAnalytics, exportToExcel() (+12 more)

### Community 32 - "build_receipt"
Cohesion: 0.21
Nodes (13): _barcode_bytes(), build_labels(), build_receipt(), wrapped(), _logo_bytes(), _printable(), Lay out a receipt as ESC/POS bytes for an 80 mm thermal printer. ``store`` :…, Centered barcode with its digits below, or b"" if it cannot fit the paper. (+5 more)

### Community 33 - "PaymentGateway"
Cohesion: 0.22
Nodes (16): _apply_gateway_payload(), create_payment_gateway(), delete_payment_gateway(), _gateway_public_dict(), _gateway_to_client_dict(), _gateway_webhook_url(), list_payment_gateways(), Payment credentials are admin-only. Returns (username, user_id). (+8 more)

### Community 34 - "finance_report"
Cohesion: 0.21
Nodes (12): _cash_flows(), create_financial_entry(), delete_financial_entry(), finance_report(), _in_range(), _income_statement(), list_financial_entries(), _parse_report_date() (+4 more)

### Community 36 - "utils.py"
Cohesion: 0.15
Nodes (12): create_excel_report(), create_pdf_report(), generate_barcode_image(), Generate a barcode image byte stream for the given value. This function lazy-…, Create an Excel report from a list of dictionaries., Stub for generating a PDF report. Replace with ReportLab or WeasyPrint in…, base64, pandas (+4 more)

### Community 37 - "LendingPage.tsx"
Cohesion: 0.06
Nodes (64): App(), routePermissions, ChangePasswordModal(), StoreBranding, EMPTY_FORM, FormState, Gateway, MobilePaymentSettings() (+56 more)

### Community 38 - "windows_printing.py"
Cohesion: 0.18
Nodes (15): _default_printer(), _DocInfo, _job_status(), _JobInfo1, _last_error(), list_printers(), print_raw(), _PrinterInfo4 (+7 more)

### Community 39 - "list_system_printers"
Cohesion: 0.14
Nodes (15): _default_file_printer_device(), list_system_printers(), print_receipt_with_timeout(), _do(), _print_via_cups(), The Windows spooler module, whether the backend runs as a package or directly., Printers installed in the operating system: [{name, is_default}]., Send raw bytes to a CUPS queue and wait until they reach the printer. (+7 more)

### Community 40 - "import_database"
Cohesion: 0.12
Nodes (17): api_route, analytics(), analytics_detailed(), backup_database(), _copy_sqlite_db(), export_database(), _get_db_file_path(), import_database() (+9 more)

### Community 41 - "create_borrow_card"
Cohesion: 0.19
Nodes (19): _auto_update_card_status(), _borrow_interval_days(), create_borrow_card(), delete_lending_account(), _finalize_borrow_card_sale(), get_borrow_card(), get_lending_account(), lending_stats() (+11 more)

### Community 42 - "FrontendFiles"
Cohesion: 0.50
Nodes (3): FrontendFiles, The built frontend. Page addresses such as /sales are handled by index.html., StaticFiles

### Community 43 - "id_check.py"
Cohesion: 0.26
Nodes (12): analyse_lines(), check_id_image(), _compact(), _plain(), Check that an uploaded picture really shows an identification document. The…, Return {ok, code, message, warnings} for a picture sent as a data URL., OCR a PIL image. The engine is loaded once and used by one thread at a time., Score recognised text. Separate from OCR so the rules can be tested alone. (+4 more)

### Community 44 - "launch.py"
Cohesion: 0.14
Nodes (17): http_server, json, backend_answers(), choose_port(), fetch(), frontend_answers(), main(), port_in_use() (+9 more)

### Community 45 - "creditsShared.tsx"
Cohesion: 0.28
Nodes (13): brandingContactLines(), brandingIdentityHtml(), brandingIdentityLines(), CREDIT_STATUS_LABEL, DEFAULT_BRANDING, fetchStoreBranding(), getT(), printBrandingFooterHtml() (+5 more)

### Community 46 - "InventoryPage.tsx"
Cohesion: 0.15
Nodes (12): MetaModal(), MetaModalProps, SalesData, CATEGORIES, categoryLabelMap, fuzzySearch(), InventoryPage(), InventoryStat (+4 more)

### Community 47 - "say"
Cohesion: 0.21
Nodes (6): use_built_frontend(), Start or restart the service if necessary., Send browsers that open the usual address to the backend's copy of the frontend., redirect_to_backend(), say(), Service

## Knowledge Gaps
- **156 isolated node(s):** `_PrinterInfo4`, `_JobInfo1`, `type`, `type`, `name` (+151 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 352 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `LanguageContext.tsx` to `ProductModal.tsx`, `LendingPage.tsx`, `frontend/package.json`, `CameraScanner.tsx`, `useLanguage`, `creditsShared.tsx`, `FinancialReports.tsx`, `InventoryPage.tsx`, `OrdersPage.tsx`, `AnalyticsPage.tsx`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Why does `useLanguage()` connect `useLanguage` to `ProductModal.tsx`, `LendingPage.tsx`, `CameraScanner.tsx`, `FinancialReports.tsx`, `InventoryPage.tsx`, `OrdersPage.tsx`, `creditsShared.tsx`, `LanguageContext.tsx`, `AnalyticsPage.tsx`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Why does `get_session()` connect `get_session` to `PaymentGateway`, `access.py`, `finance_report`, `app.py`, `initiate_momo_payment`, `Request`, `import_database`, `create_borrow_card`, `models.py`, `Product`, `_print_receipt`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `get_session()` (e.g. with `create_admin()` and `seed()`) actually correct?**
  _`get_session()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `_PrinterInfo4`, `_JobInfo1`, `type` to the rest of the system?**
  _156 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `payments.py` be split into smaller, more focused modules?**
  _Cohesion score 0.0673076923076923 - nodes in this community are weakly interconnected._
- **Should `access.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06565656565656566 - nodes in this community are weakly interconnected._