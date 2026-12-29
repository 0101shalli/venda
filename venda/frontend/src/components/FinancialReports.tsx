import { useCallback, useEffect, useState } from "react";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";
import { fetchStoreBranding, brandingContactLines } from "./creditsShared";

type Amounts = Record<string, number>;

interface IncomeStatement {
  direct_sales: number;
  credit_sales: number;
  layaway_sales: number;
  refunds: number;
  credits_claimed: number;
  credits_cancelled: number;
  gross_sales: number;
  net_revenue: number;
  cogs: number;
  gross_profit: number;
  inventory_losses: number;
  expenses: { category: string; amount: number }[];
  total_expenses: number;
  operating_profit: number;
  other_income: number;
  net_profit: number;
  gross_margin: number | null;
  net_margin: number | null;
  transactions: number;
  average_sale: number;
}

interface ProfitRow {
  name: string;
  quantity: number;
  revenue: number;
  cost: number;
  profit: number;
  margin: number | null;
}

interface Report {
  income_statement: IncomeStatement;
  previous: IncomeStatement | null;
  cash_flow: Amounts & { by_method: { method: string; amount: number }[] };
  balance_sheet: {
    as_of: string;
    assets: Amounts;
    liabilities: Amounts;
    equity: Amounts;
    difference: number;
  };
  monthly: (Amounts & { month: string })[];
  categories: ProfitRow[];
  products: ProfitRow[];
  inventory: {
    categories: { name: string; products: number; units: number; cost_value: number; retail_value: number }[];
    cost_value: number;
    retail_value: number;
    potential_profit: number;
    expired_value: number;
    slow_moving_value: number;
  };
  receivables: {
    cards: {
      card_code: string;
      borrower: string;
      borrow_type: string;
      total: number;
      paid: number;
      balance: number;
      due_date: string | null;
      days_overdue: number;
    }[];
    aging: Amounts;
    total: number;
    layaway_balance: number;
  };
  ratios: Record<string, number | null>;
  warnings: { code: string; count?: number; amount?: number }[];
}

interface Entry {
  id: number;
  entry_type: string;
  category: string;
  description: string;
  amount: number;
  entry_date: string;
}

type Cell = string | number | null;

/** One printable/exportable table. Numbers in `money` columns are formatted as prices. */
interface Table {
  title: string;
  headers: string[];
  rows: { cells: Cell[]; style?: "heading" | "total" | "indent" }[];
  money: number[];
  filename: string;
}

type Preset = "this_month" | "last_month" | "this_year" | "last_year" | "all" | "custom";
type Tab = "income" | "balance" | "cashflow" | "profitability" | "inventory" | "receivables" | "entries";

const PRESETS: Preset[] = ["this_month", "last_month", "this_year", "last_year", "all", "custom"];
const TABS: Tab[] = ["income", "balance", "cashflow", "profitability", "inventory", "receivables", "entries"];
const ENTRY_TYPES = [
  "expense",
  "other_income",
  "stock_purchase",
  "supplier_credit",
  "supplier_payment",
  "fixed_asset",
  "capital",
  "drawings",
  "loan_received",
  "loan_repayment",
];
const EXPENSE_CATEGORIES = [
  "rent", "salaries", "utilities", "transport", "marketing", "maintenance", "taxes", "bankfees", "supplies", "other",
];

const CARD = "rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-sm border border-slate-200 dark:border-slate-800";
const INPUT =
  "rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500 dark:focus:border-sky-400";

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function presetRange(preset: Preset): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (preset) {
    case "this_month":
      return { start: isoDate(new Date(y, m, 1)), end: isoDate(now) };
    case "last_month":
      return { start: isoDate(new Date(y, m - 1, 1)), end: isoDate(new Date(y, m, 0)) };
    case "this_year":
      return { start: `${y}-01-01`, end: isoDate(now) };
    case "last_year":
      return { start: `${y - 1}-01-01`, end: `${y - 1}-12-31` };
    default:
      return { start: "", end: "" };
  }
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function exportCsv(table: Table) {
  const quote = (v: Cell) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [table.headers, ...table.rows.map((r) => r.cells)].map((r) => r.map(quote).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${table.filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function printTables(tables: Table[], subtitle: string, format: (table: Table, cell: Cell, col: number) => string) {
  // Open first: browsers block popups opened after an await.
  const win = window.open("", "_blank");
  if (!win) return;
  const branding = await fetchStoreBranding();
  const body = tables
    .map(
      (table) => `<section><h2>${escapeHtml(table.title)}</h2><table>
        <thead><tr>${table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
        <tbody>${table.rows
          .map(
            (r) =>
              `<tr class="${r.style ?? ""}">${r.cells.map((c, i) => `<td>${escapeHtml(format(table, c, i))}</td>`).join("")}</tr>`,
          )
          .join("")}</tbody></table></section>`,
    )
    .join("");
  win.document.write(`<!DOCTYPE html><html><head><title>${escapeHtml(branding.storeName)}</title><style>
    @page{margin:1.5cm}body{font-family:sans-serif;color:#1e293b;font-size:11px}
    header{text-align:center;margin-bottom:16px}h1{font-size:18px;margin:0}h2{font-size:14px;margin:18px 0 6px}
    header p{margin:2px 0;color:#64748b;font-size:10px}table{width:100%;border-collapse:collapse}
    th,td{padding:4px 6px;text-align:right;border-bottom:1px solid #e2e8f0}th:first-child,td:first-child{text-align:left}
    .heading td{font-weight:bold;background:#f1f5f9}.total td{font-weight:bold;border-top:1px solid #1e293b}
    .indent td:first-child{padding-left:20px}tr{break-inside:avoid}</style></head><body>
    <header><h1>${escapeHtml(branding.storeName)}</h1><p>${escapeHtml(brandingContactLines(branding).join(" · "))}</p>
    <p>${escapeHtml(subtitle)}</p></header>${body}
    <script>window.onload=function(){window.print();window.close()}<\/script></body></html>`);
  win.document.close();
}

function Kpi({ label, value, hint, negative }: { label: string; value: string; hint?: string; negative?: boolean }) {
  return (
    <div className={CARD}>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`mt-2 text-2xl font-black ${negative ? "text-rose-600 dark:text-rose-400" : "text-slate-800 dark:text-slate-100"}`}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}

function ReportTable({
  table,
  note,
  format,
  onPrint,
}: {
  table: Table;
  note?: string;
  format: (table: Table, cell: Cell, col: number) => string;
  onPrint: (tables: Table[]) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">{table.title}</h3>
        <div className="flex gap-2">
          <button
            onClick={() => exportCsv(table)}
            className="rounded-lg bg-emerald-50 dark:bg-emerald-900/20 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/30"
          >
            {t("analytics.exportexcel")}
          </button>
          <button
            onClick={() => onPrint([table])}
            className="rounded-lg bg-blue-50 dark:bg-blue-900/20 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/30"
          >
            {t("analytics.printpdf")}
          </button>
        </div>
      </div>
      {note && <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      {table.rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">{t("analytics.nodata")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 text-xs uppercase text-slate-400">
                {table.headers.map((h, i) => (
                  <th key={i} className={`px-3 py-2 font-semibold ${i === 0 ? "text-left" : "text-right"}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, ri) => (
                <tr
                  key={ri}
                  className={
                    row.style === "heading"
                      ? "bg-slate-50 dark:bg-slate-800/60 font-semibold text-slate-600 dark:text-slate-300"
                      : row.style === "total"
                        ? "border-t-2 border-slate-300 dark:border-slate-600 font-bold text-slate-900 dark:text-white"
                        : "border-t border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                  }
                >
                  {row.cells.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`px-3 py-2 ${ci === 0 ? "text-left" : "text-right tabular-nums whitespace-nowrap"} ${
                        ci === 0 && row.style === "indent" ? "pl-8" : ""
                      } ${typeof cell === "number" && cell < 0 ? "text-rose-600 dark:text-rose-400" : ""}`}
                    >
                      {format(table, cell, ci)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function FinancialReports() {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [preset, setPreset] = useState<Preset>("this_month");
  const [range, setRange] = useState(presetRange("this_month"));
  const [tab, setTab] = useState<Tab>("income");
  const [report, setReport] = useState<Report | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    entry_type: "expense",
    category: "rent",
    description: "",
    amount: "",
    entry_date: isoDate(new Date()),
  });

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const query = new URLSearchParams(range).toString();
      try {
        const responses = await Promise.all([
          fetch(`/api/finance/report?${query}`, { signal }),
          fetch(`/api/finance/entries?${query}`, { signal }),
        ]);
        const [reportData, entryData] = await Promise.all(
          responses.map(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || t("finance.loadfailed"));
            return data;
          }),
        );
        setReport(reportData);
        setEntries(entryData);
        setError(null);
      } catch (err: any) {
        if (err.name !== "AbortError") setError(err.message);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [range],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const choosePreset = (value: Preset) => {
    setPreset(value);
    if (value !== "custom") setRange(presetRange(value));
  };

  const categoryLabel = (category: string) =>
    EXPENSE_CATEGORIES.includes(category) ? t(`finance.cat.${category}`) : category;

  const saveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/finance/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
          category: form.entry_type === "expense" ? form.category : "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : t("finance.savefailed"));
      setForm((prev) => ({ ...prev, amount: "", description: "" }));
      await load();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async (id: number) => {
    if (!window.confirm(t("finance.deleteconfirm"))) return;
    const res = await fetch(`/api/finance/entries/${id}`, { method: "DELETE" });
    if (!res.ok) alert(t("finance.savefailed"));
    await load();
  };

  const format = (table: Table, cell: Cell, col: number) => {
    if (cell === null) return "–";
    return typeof cell === "number" && table.money.includes(col) ? formatPrice(cell) : String(cell);
  };
  const percent = (v: number | null) => (v === null ? "–" : `${v.toFixed(1)}%`);
  const ratio = (v: number | null) => (v === null ? "–" : v.toFixed(2));
  const periodLabel =
    range.start || range.end ? `${range.start || "…"} → ${range.end || "…"}` : t("finance.preset.all");
  const print = (tables: Table[]) => printTables(tables, periodLabel, format);

  if (error && !report) {
    return (
      <div className="rounded-3xl bg-rose-50 dark:bg-rose-950/20 p-8 text-center border border-rose-100 dark:border-rose-950">
        <p className="text-rose-600 dark:text-rose-400 font-medium">{error}</p>
      </div>
    );
  }
  if (!report) {
    return (
      <div className="flex justify-center items-center py-40">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600 dark:border-t-sky-500"></div>
      </div>
    );
  }

  const inc = report.income_statement;
  const prev = report.previous;
  const bs = report.balance_sheet;
  const cf = report.cash_flow;

  // ── Statements as data, shared by the screen, CSV and print views ──
  const incomeTable: Table = (() => {
    const row = (label: string, pick: (s: IncomeStatement) => number, style?: "total" | "indent") => {
      const cells: Cell[] = [label, pick(inc)];
      if (prev) cells.push(pick(prev), pick(inc) - pick(prev));
      return { cells, style };
    };
    const heading = (label: string) => ({
      cells: [label, ...Array(prev ? 3 : 1).fill("")] as Cell[],
      style: "heading" as const,
    });
    const categories = [...new Set([...inc.expenses, ...(prev?.expenses ?? [])].map((e) => e.category))];
    const expense = (s: IncomeStatement, c: string) => -(s.expenses.find((e) => e.category === c)?.amount ?? 0);
    return {
      title: t("finance.tab.income"),
      headers: [
        t("finance.item"),
        t("finance.thisperiod"),
        ...(prev ? [t("finance.previousperiod"), t("finance.change")] : []),
      ],
      rows: [
        heading(t("finance.revenue")),
        row(t("finance.directsales"), (s) => s.direct_sales, "indent"),
        row(t("finance.creditsales"), (s) => s.credit_sales, "indent"),
        row(t("finance.layawaysales"), (s) => s.layaway_sales, "indent"),
        row(t("finance.refunds"), (s) => s.refunds, "indent"),
        row(t("finance.creditsclaimed"), (s) => s.credits_claimed, "indent"),
        row(t("finance.creditscancelled"), (s) => s.credits_cancelled, "indent"),
        row(t("finance.netrevenue"), (s) => s.net_revenue, "total"),
        row(t("finance.cogs"), (s) => -s.cogs, "indent"),
        row(t("finance.grossprofit"), (s) => s.gross_profit, "total"),
        heading(t("finance.operatingexpenses")),
        row(t("finance.inventorylosses"), (s) => -s.inventory_losses, "indent"),
        ...categories.map((c) => row(categoryLabel(c), (s) => expense(s, c), "indent")),
        row(t("finance.operatingprofit"), (s) => s.operating_profit, "total"),
        row(t("finance.type.other_income"), (s) => s.other_income, "indent"),
        row(t("finance.netprofit"), (s) => s.net_profit, "total"),
      ],
      money: [1, 2, 3],
      filename: "income-statement",
    };
  })();

  const line = (label: string, value: number, style: "indent" | "total" = "indent") => ({ cells: [label, value] as Cell[], style });
  const head = (label: string) => ({ cells: [label, ""] as Cell[], style: "heading" as const });

  const balanceTable: Table = {
    title: `${t("finance.tab.balance")} – ${t("finance.asof")} ${bs.as_of}`,
    headers: [t("finance.item"), t("common.amount")],
    rows: [
      head(t("finance.currentassets")),
      line(t("finance.cash"), bs.assets.cash),
      line(t("finance.inventorycost"), bs.assets.inventory),
      line(t("finance.goodsoncredit"), bs.assets.goods_on_credit),
      line(t("finance.totalcurrentassets"), bs.assets.current, "total"),
      head(t("finance.fixedassets")),
      line(t("finance.fixedassetscost"), bs.assets.fixed),
      line(t("finance.totalassets"), bs.assets.total, "total"),
      head(t("finance.currentliabilities")),
      line(t("finance.storecredits"), bs.liabilities.store_credits),
      line(t("finance.storecreditsexpired"), bs.liabilities.store_credits_expired),
      line(t("finance.customerdeposits"), bs.liabilities.customer_deposits),
      line(t("finance.cancelleddeposits"), bs.liabilities.cancelled_deposits),
      line(t("finance.supplierpayable"), bs.liabilities.supplier_payable),
      line(t("finance.totalcurrentliabilities"), bs.liabilities.current, "total"),
      head(t("finance.longtermliabilities")),
      line(t("finance.loans"), bs.liabilities.loans),
      line(t("finance.totalliabilities"), bs.liabilities.total, "total"),
      head(t("finance.equity")),
      line(t("finance.type.capital"), bs.equity.capital),
      line(t("finance.stockcontribution"), bs.equity.stock_contribution),
      line(t("finance.type.drawings"), bs.equity.drawings),
      line(t("finance.retainedearnings"), bs.equity.retained_earnings),
      line(t("finance.totalequity"), bs.equity.total, "total"),
      ...(bs.difference ? [line(t("finance.unreconciled"), bs.difference)] : []),
      line(t("finance.totalliabilitiesequity"), bs.liabilities.total + bs.equity.total + bs.difference, "total"),
    ],
    money: [1],
    filename: `balance-sheet-${bs.as_of}`,
  };

  const cashTable: Table = {
    title: t("finance.tab.cashflow"),
    headers: [t("finance.item"), t("common.amount")],
    rows: [
      line(t("finance.openingcash"), cf.opening, "total"),
      head(t("finance.operating")),
      line(t("finance.salesreceipts"), cf.sales_receipts),
      line(t("finance.lendingreceipts"), cf.lending_receipts),
      line(t("finance.type.other_income"), cf.other_income),
      line(t("finance.type.stock_purchase"), cf.stock_purchase),
      line(t("finance.type.supplier_payment"), cf.supplier_payment),
      line(t("finance.operatingexpenses"), cf.expense),
      line(t("finance.netoperating"), cf.operating, "total"),
      head(t("finance.investing")),
      line(t("finance.type.fixed_asset"), cf.fixed_asset),
      head(t("finance.financing")),
      line(t("finance.type.capital"), cf.capital),
      line(t("finance.type.drawings"), cf.drawings),
      line(t("finance.type.loan_received"), cf.loan_received),
      line(t("finance.type.loan_repayment"), cf.loan_repayment),
      line(t("finance.netfinancing"), cf.financing, "total"),
      line(t("finance.netchange"), cf.net_change, "total"),
      line(t("finance.closingcash"), cf.closing, "total"),
    ],
    money: [1],
    filename: "cash-flow",
  };

  const methodTable: Table = {
    title: t("finance.receiptsbymethod"),
    headers: [t("finance.method"), t("common.amount")],
    rows: cf.by_method.map((m) => ({ cells: [m.method, m.amount] })),
    money: [1],
    filename: "receipts-by-method",
  };

  const profitTable = (title: string, rows: ProfitRow[], filename: string): Table => ({
    title,
    headers: [t("common.name"), t("analytics.quantitysold"), t("analytics.revenue"), t("finance.cost"), t("finance.profit"), t("finance.margin")],
    rows: rows.map((r) => ({ cells: [r.name, r.quantity, r.revenue, r.cost, r.profit, percent(r.margin)] })),
    money: [2, 3, 4],
    filename,
  });
  const categoryTable = profitTable(t("finance.bycategory"), report.categories, "profit-by-category");
  const productTable = profitTable(t("finance.byproduct"), report.products, "profit-by-product");

  const monthlyTable: Table = {
    title: t("finance.monthly"),
    headers: [
      t("analytics.month"), t("finance.netrevenue"), t("finance.cogs"), t("finance.grossprofit"),
      t("finance.inventorylosses"), t("finance.operatingexpenses"), t("finance.type.other_income"), t("finance.netprofit"),
    ],
    rows: report.monthly.map((m) => ({
      cells: [m.month, m.net_revenue, -m.cogs, m.gross_profit, -m.inventory_losses, -m.total_expenses, m.other_income, m.net_profit],
    })),
    money: [1, 2, 3, 4, 5, 6, 7],
    filename: "monthly-results",
  };

  const inv = report.inventory;
  const inventoryTable: Table = {
    title: t("finance.tab.inventory"),
    headers: [t("finance.category"), t("finance.products"), t("finance.units"), t("finance.costvalue"), t("finance.retailvalue"), t("finance.potentialprofit")],
    rows: [
      ...inv.categories.map((c) => ({
        cells: [c.name, c.products, c.units, c.cost_value, c.retail_value, c.retail_value - c.cost_value] as Cell[],
      })),
      {
        cells: [
          t("common.total"),
          inv.categories.reduce((n, c) => n + c.products, 0),
          inv.categories.reduce((n, c) => n + c.units, 0),
          inv.cost_value, inv.retail_value, inv.potential_profit,
        ],
        style: "total",
      },
    ],
    money: [3, 4, 5],
    filename: "inventory-valuation",
  };

  const agingTable: Table = {
    title: t("finance.aging"),
    headers: [t("finance.overdue"), t("common.amount")],
    rows: [
      ...["not_due", "days_1_30", "days_31_60", "days_61_90", "over_90"].map((k) => ({
        cells: [t(`finance.aging.${k}`), report.receivables.aging[k]] as Cell[],
      })),
      line(t("common.total"), report.receivables.total, "total"),
    ],
    money: [1],
    filename: "receivables-aging",
  };
  const cardsTable: Table = {
    title: t("finance.opencards"),
    headers: [
      t("finance.borrower"), t("finance.card"), t("finance.type"), t("common.total"), t("finance.paid"),
      t("finance.balance"), t("finance.duedate"), t("finance.daysoverdue"),
    ],
    rows: report.receivables.cards.map((c) => ({
      cells: [
        c.borrower, c.card_code, t(c.borrow_type === "layaway" ? "finance.layawaysales" : "finance.creditsales"),
        c.total, c.paid, c.balance, c.due_date, c.days_overdue,
      ],
    })),
    money: [3, 4, 5],
    filename: "open-lending-cards",
  };

  const show = (table: Table, note?: string) => (
    <ReportTable table={table} note={note} format={format} onPrint={print} />
  );
  const change = prev && prev.net_revenue > 0 ? ((inc.net_revenue - prev.net_revenue) / prev.net_revenue) * 100 : null;

  return (
    <div className="space-y-6">
      <div className={`${CARD} flex flex-wrap items-end justify-between gap-4`}>
        <div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">{t("finance.title")}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("finance.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={preset}
            onChange={(e) => choosePreset(e.target.value as Preset)}
            className={INPUT}
            aria-label={t("finance.period")}
          >
            {PRESETS.map((p) => (
              <option key={p} value={p}>{t(`finance.preset.${p}`)}</option>
            ))}
          </select>
          {preset === "custom" && (
            <>
              <input type="date" aria-label={t("finance.from")} className={INPUT} value={range.start} max={range.end || undefined}
                onChange={(e) => setRange((r) => ({ ...r, start: e.target.value }))} />
              <input type="date" aria-label={t("finance.to")} className={INPUT} value={range.end} min={range.start || undefined}
                onChange={(e) => setRange((r) => ({ ...r, end: e.target.value }))} />
            </>
          )}
          <button
            onClick={() => print([incomeTable, balanceTable, cashTable, methodTable, monthlyTable, categoryTable, productTable, inventoryTable, agingTable, cardsTable])}
            className="rounded-lg bg-indigo-600 dark:bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 dark:hover:bg-sky-600"
          >
            {t("finance.printall")}
          </button>
        </div>
      </div>

      {error && <p className="rounded-xl bg-rose-50 dark:bg-rose-950/20 p-3 text-sm text-rose-600 dark:text-rose-400">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label={t("finance.netrevenue")} value={formatPrice(inc.net_revenue)} negative={inc.net_revenue < 0}
          hint={change === null ? `${inc.transactions} ${t("finance.transactions")}` : `${change >= 0 ? "+" : ""}${change.toFixed(1)}% ${t("finance.vsprevious")}`} />
        <Kpi label={t("finance.grossprofit")} value={formatPrice(inc.gross_profit)} negative={inc.gross_profit < 0}
          hint={`${t("finance.margin")}: ${percent(inc.gross_margin)}`} />
        <Kpi label={t("finance.netprofit")} value={formatPrice(inc.net_profit)} negative={inc.net_profit < 0}
          hint={`${t("finance.margin")}: ${percent(inc.net_margin)}`} />
        <Kpi label={t("finance.averagesale")} value={formatPrice(inc.average_sale)} hint={`${inc.transactions} ${t("finance.transactions")}`} />
        <Kpi label={t("finance.totalassets")} value={formatPrice(bs.assets.total)} hint={`${t("finance.asof")} ${bs.as_of}`} />
        <Kpi label={t("finance.totalliabilities")} value={formatPrice(bs.liabilities.total)} hint={`${t("finance.debttoequity")}: ${ratio(report.ratios.debt_to_equity)}`} />
        <Kpi label={t("finance.totalequity")} value={formatPrice(bs.equity.total)} negative={bs.equity.total < 0}
          hint={`${t("finance.currentratio")}: ${ratio(report.ratios.current_ratio)}`} />
        <Kpi label={t("finance.cash")} value={formatPrice(bs.assets.cash)} negative={bs.assets.cash < 0}
          hint={`${t("finance.inventoryturnover")}: ${ratio(report.ratios.inventory_turnover)}`} />
      </div>

      {report.warnings.length > 0 && (
        <div className="rounded-3xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-slate-900 p-5 text-sm text-amber-800 dark:text-amber-300">
          <p className="font-semibold mb-2">{t("finance.warnings")}</p>
          <ul className="list-disc pl-5 space-y-1">
            {report.warnings.map((w) => (
              <li key={w.code}>
                {t(`finance.warn.${w.code}`)
                  .replace("{count}", String(w.count ?? ""))
                  .replace("{amount}", formatPrice(w.amount ?? 0))}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              tab === key
                ? "bg-indigo-600 dark:bg-sky-500 text-white"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {t(`finance.tab.${key}`)}
          </button>
        ))}
      </div>

      {tab === "income" && (
        <>
          {show(incomeTable, t("finance.note.income"))}
          {show(monthlyTable)}
        </>
      )}
      {tab === "balance" && show(balanceTable, t("finance.note.balance"))}
      {tab === "cashflow" && (
        <>
          {show(cashTable, t("finance.note.cashflow"))}
          {show(methodTable)}
        </>
      )}
      {tab === "profitability" && (
        <>
          {show(categoryTable)}
          {show(productTable)}
        </>
      )}
      {tab === "inventory" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Kpi label={t("finance.expiredstock")} value={formatPrice(inv.expired_value)} negative={inv.expired_value > 0} hint={t("finance.expiredstock.hint")} />
            <Kpi label={t("finance.slowstock")} value={formatPrice(inv.slow_moving_value)} hint={t("finance.slowstock.hint")} />
          </div>
          {show(inventoryTable, t("finance.note.inventory"))}
        </>
      )}
      {tab === "receivables" && (
        <>
          {show(agingTable, t("finance.note.receivables"))}
          {show(cardsTable)}
        </>
      )}
      {tab === "entries" && (
        <div className={CARD}>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">{t("finance.tab.entries")}</h3>
          <p className="mt-1 mb-4 text-sm text-slate-500 dark:text-slate-400">{t("finance.entries.desc")}</p>
          <form onSubmit={saveEntry} className="flex flex-wrap gap-3">
            <select className={INPUT} aria-label={t("finance.type")} value={form.entry_type}
              onChange={(e) => setForm({ ...form, entry_type: e.target.value })}>
              {ENTRY_TYPES.map((type) => (
                <option key={type} value={type}>{t(`finance.type.${type}`)}</option>
              ))}
            </select>
            {form.entry_type === "expense" && (
              <select className={INPUT} aria-label={t("finance.category")} value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{t(`finance.cat.${c}`)}</option>
                ))}
              </select>
            )}
            <input className={INPUT} type="number" min="0.01" step="0.01" required placeholder={t("common.amount")}
              aria-label={t("common.amount")} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <input className={INPUT} type="date" required max={isoDate(new Date())} aria-label={t("common.date")}
              value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} />
            <input className={`${INPUT} flex-1 min-w-[12rem]`} placeholder={t("common.description")} aria-label={t("common.description")}
              value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <button type="submit" disabled={saving}
              className="rounded-lg bg-indigo-600 dark:bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 dark:hover:bg-sky-600 disabled:opacity-50">
              {t("common.save")}
            </button>
          </form>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t(`finance.help.${form.entry_type}`)}</p>

          {entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t("finance.noentries")}</p>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-sm text-slate-700 dark:text-slate-300">
                <thead>
                  <tr className="text-left text-xs uppercase text-slate-400">
                    <th className="px-3 py-2">{t("common.date")}</th>
                    <th className="px-3 py-2">{t("finance.type")}</th>
                    <th className="px-3 py-2">{t("common.description")}</th>
                    <th className="px-3 py-2 text-right">{t("common.amount")}</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-2 whitespace-nowrap">{e.entry_date}</td>
                      <td className="px-3 py-2">
                        {t(`finance.type.${e.entry_type}`)}
                        {e.entry_type === "expense" && ` · ${categoryLabel(e.category)}`}
                      </td>
                      <td className="px-3 py-2">{e.description}</td>
                      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{formatPrice(e.amount)}</td>
                      <td className="px-3 py-2 text-right">
                        <button onClick={() => deleteEntry(e.id)} className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline">
                          {t("common.delete")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
