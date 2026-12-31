import { useState, useEffect, useRef, useCallback, type KeyboardEvent as ReactKeyboardEvent } from "react";
import BarcodeScanner, { ProductInfo } from "../components/BarcodeScanner";
import InvoiceQr from "../components/InvoiceQr";
import ScanToast from "../components/ScanToast";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";
import { getAuth } from "../services/auth";
import { printReceipt } from "../utils/receipt";
import { formatDateTime, paymentLabel } from "../utils/locale";
import { brandingIdentityLines } from "../components/creditsShared";
import { useKeyboardScanner } from "../hooks/useKeyboardScanner";

type CartItem = ProductInfo & { quantity: number; bargainPrice?: number; bargainType?: "auto" | "manual" };

type ReceiptLine = {
  name: string;
  quantity: number;
  price: number;
  totalPrice: number;
  bulk: boolean;
};

function receiptLinesFor(cart: CartItem[]): ReceiptLine[] {
  return cart.map((item) => {
    const packs = bulkUnits(item);
    if (packs > 0) {
      const bp = Number(item.bulk_price) || 0;
      return { name: item.name, quantity: packs, price: bp, totalPrice: bp * packs, bulk: true };
    }
    return {
      name: item.name,
      quantity: item.quantity,
      price: cartUnitPrice(item),
      totalPrice: cartSubtotal(item),
      bulk: false,
    };
  });
}

function isBulkQty(qty: number, bulkQty: number | undefined): boolean {
  const bq = Number(bulkQty) || 0;
  return bq > 0 && qty >= bq && qty % bq === 0;
}

// Effective per-unit price for a cart line. When bulk qualifies, this is the
// price per single unit (bulk pack price divided by pack size), so that
// unit price x total quantity equals the bulk pack total. A manual bargain
// price (if set) always takes precedence.
function cartUnitPrice(item: CartItem): number {
  if (item.bargainPrice != null) return item.bargainPrice;
  const packs = bulkUnits(item);
  if (packs > 0) {
    const bp = Number(item.bulk_price) || 0;
    const bq = Number(item.bulk_quantity) || 0;
    if (bp > 0 && bq > 0) return bp / bq;
  }
  return item.selling_price;
}

// Line subtotal. Bulk items are priced as bulk pack price x number of packs.
function cartSubtotal(item: CartItem): number {
  if (item.bargainPrice != null) return item.bargainPrice * item.quantity;
  const packs = bulkUnits(item);
  if (packs > 0) {
    const bp = Number(item.bulk_price) || 0;
    if (bp > 0) return bp * packs;
  }
  return item.selling_price * item.quantity;
}

function bulkUnits(item: CartItem): number {
  if (!item.bulk_enabled) return 0;
  const bq = Number(item.bulk_quantity) || 0;
  if (bq > 0 && isBulkQty(item.quantity, bq)) return Math.floor(item.quantity / bq);
  return 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function detectOperator(raw: string): "MTN" | "Orange" | "" {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("237") && digits.length === 12) digits = digits.slice(3);
  if (digits.length !== 9) return "";
  const prefix2 = digits.slice(0, 2);
  const prefix3 = Number(digits.slice(0, 3));
  if (prefix2 === "67" || (prefix3 >= 650 && prefix3 <= 654) || (prefix3 >= 680 && prefix3 <= 689)) {
    return "MTN";
  }
  if (prefix2 === "69" || (prefix3 >= 655 && prefix3 <= 659) || (prefix3 >= 690 && prefix3 <= 699)) {
    return "Orange";
  }
  return "";
}

function SearchBar({ onSelect }: { onSelect: (p: ProductInfo) => void }) {
  const { formatPrice } = useCurrency();
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductInfo[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const debounceRef = useRef<number | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    setActiveIndex(-1);
    if (!query.trim()) {
      setResults([]);
      setOpen(false);
      return;
    }
    debounceRef.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/products/search?q=${encodeURIComponent(query)}`);
        const data: ProductInfo[] = await res.json();
        setResults(data);
        setActiveIndex(data.length > 0 ? 0 : -1);
        setOpen(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
  }, [query]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = wrapperRef.current?.querySelector(`[data-search-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const handleSelect = (p: ProductInfo) => {
    onSelect(p);
    setQuery("");
    setResults([]);
    setActiveIndex(-1);
    setOpen(false);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(results.length > 0 ? 0 : -1);
        return;
      }
      setActiveIndex((i) => (results.length ? (i + 1) % results.length : -1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(results.length > 0 ? results.length - 1 : -1);
        return;
      }
      setActiveIndex((i) => (results.length ? (i - 1 + results.length) % results.length : -1));
      return;
    }
    if (e.key === "Enter" && open && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative flex items-center">
        <svg className="absolute left-3.5 h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M16.5 10.5a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          id="product-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder={t("sales.searchplaceholder")}
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 py-2.5 pl-10 pr-4 text-sm text-slate-800 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none ring-inset focus:border-indigo-400 dark:focus:border-sky-400 focus:ring-2 focus:ring-indigo-100 dark:focus:ring-sky-900"
          autoComplete="off"
        />
        {loading && (
          <div className="absolute right-3 h-4 w-4 animate-spin rounded-full border-2 border-indigo-400 dark:border-sky-400 border-t-transparent" />
        )}
      </div>

      {open && results.length > 0 && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl">
          {results.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              data-search-index={idx}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => handleSelect(p)}
              className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-indigo-50 dark:hover:bg-slate-800 ${
                idx === activeIndex ? "bg-indigo-50 dark:bg-slate-800" : ""
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">{p.name}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{p.barcode}</p>
              </div>
              <span className="ml-4 font-bold text-indigo-700 dark:text-sky-400">{formatPrice(p.selling_price)}</span>
            </button>
          ))}
        </div>
      )}

      {open && results.length === 0 && !loading && query.trim() && (
        <div className="absolute z-50 mt-1 w-full rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-600 dark:text-slate-300 shadow-xl">
          {t("sales.noproductsfor")} "<span className="font-medium text-slate-700 dark:text-slate-300">{query}</span>"
        </div>
      )}
    </div>
  );
}

function BargainModal({
  item,
  isManager,
  onClose,
  onApply,
}: {
  item: CartItem;
  isManager: boolean;
  onClose: () => void;
  onApply: (itemId: number, unitPrice: number, bargainType: "auto" | "manual") => void;
}) {
  const { formatPrice, currencySymbol } = useCurrency();
  const { t } = useLanguage();
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [autoPrice, setAutoPrice] = useState(item.selling_price);
  const [manualPrice, setManualPrice] = useState(item.selling_price);
  const [selectedSteps, setSelectedSteps] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const cost = item.cost_price;
  const autoFloor = Math.ceil(cost * 1.15 * 100) / 100;
  const minSelling = item.min_selling_price ?? null;
  const effectiveAutoFloor = minSelling != null ? Math.max(autoFloor, minSelling) : autoFloor;
  const manualMin = cost;
  const manualMax = item.selling_price;
  const autoMin = Math.min(effectiveAutoFloor, item.selling_price);
  const autoMax = item.selling_price;

  const steps = item.bargain_steps || [];
  const stepSum = selectedSteps.reduce((a, b) => a + b, 0);
  const autoReduction = item.selling_price - autoPrice;
  const manualReduction = item.selling_price - manualPrice;

  const handleStepToggle = (step: number) => {
    const next = selectedSteps.includes(step)
      ? selectedSteps.filter((s) => s !== step)
      : [...selectedSteps, step];
    setSelectedSteps(next);
    setManualPrice(item.selling_price - next.reduce((a, b) => a + b, 0));
    setError(null);
  };

  const handleManualPriceChange = (value: number) => {
    setManualPrice(value);
    setSelectedSteps([]);
    setError(null);
  };

  const handleApply = () => {
    if (mode === "auto") {
      if (effectiveAutoFloor >= item.selling_price) {
        setError(t("sales.cantauto"));
        return;
      }
      const clamped = clamp(autoPrice, autoMin, autoMax);
      setAutoPrice(clamped);
      onApply(item.id, clamped, "auto");
    } else {
      if (manualPrice < manualMin || manualPrice > manualMax) {
        setError(`${t("sales.pricebetween")} ${formatPrice(manualMin)} ${t("sales.and")} ${formatPrice(manualMax)}.`);
        return;
      }
      onApply(item.id, manualPrice, "manual");
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl shadow-xl p-6">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t("sales.bargain")}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
          {item.name} · {t("sales.barcode")} {item.barcode}
        </p>

        <div className={`mt-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 gap-3 text-center grid ${isManager ? "grid-cols-3" : "grid-cols-2"}`}>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-600">{t("sales.sellingprice")}</p>
            <p className="mt-1 font-bold text-slate-800 dark:text-white">{formatPrice(item.selling_price)}</p>
          </div>
          {isManager && (
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-600">{t("sales.costprice")}</p>
              <p className="mt-1 font-bold text-slate-800 dark:text-white">{formatPrice(item.cost_price)}</p>
            </div>
          )}
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-600">{t("sales.minselling")}</p>
            <p className="mt-1 font-bold text-slate-800 dark:text-white">
              {minSelling != null ? formatPrice(minSelling) : "—"}
            </p>
          </div>
        </div>

        {/* Mode switcher */}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setMode("auto")}
            className={`flex-1 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              mode === "auto"
                ? "bg-indigo-600 text-white dark:bg-sky-700"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {t("sales.automatic")}
          </button>
          {isManager && (
            <button
              type="button"
              onClick={() => setMode("manual")}
              className={`flex-1 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                mode === "manual"
                  ? "bg-indigo-600 text-white dark:bg-sky-700"
                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {t("sales.manual")}
            </button>
          )}
        </div>

        {mode === "auto" ? (
          <div className="mt-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("sales.bargainedprice")}</p>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{currencySymbol}</span>
                <input
                  type="number"
                  step="0.01"
                  min={autoMin}
                  max={autoMax}
                  value={autoPrice}
                  disabled={effectiveAutoFloor >= item.selling_price}
                  onChange={(e) => setAutoPrice(parseFloat(e.target.value) || 0)}
                  onBlur={() => setAutoPrice(clamp(autoPrice, autoMin, autoMax))}
                  className="w-32 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-lg font-black text-indigo-700 dark:text-sky-400 text-right focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900 outline-none"
                />
              </div>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {isManager
                ? `${t("sales.floor")} ${formatPrice(effectiveAutoFloor)} (${t("sales.costplus15")}) · ${t("sales.reducedby")} ${formatPrice(autoReduction)}`
                : `${t("sales.floor")} ${formatPrice(effectiveAutoFloor)} · ${t("sales.reducedby")} ${formatPrice(autoReduction)}`}
            </p>
            <input
              type="range"
              min={autoMin}
              max={autoMax}
              step={1}
              value={clamp(autoPrice, autoMin, autoMax)}
              onChange={(e) => setAutoPrice(parseFloat(e.target.value))}
              disabled={effectiveAutoFloor >= item.selling_price}
              className="mt-4 w-full accent-indigo-600 dark:accent-sky-500"
            />
{effectiveAutoFloor >= item.selling_price && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                {t("sales.autoimpossible")}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-5">
            <div className="flex items-center justify-between gap-3">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t("sales.sellingforcustomer")}
              </label>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{currencySymbol}</span>
                <input
                  type="number"
                  step="0.01"
                  min={manualMin}
                  max={manualMax}
                  value={manualPrice}
                  onChange={(e) => handleManualPriceChange(parseFloat(e.target.value) || 0)}
                  onBlur={() => setManualPrice(clamp(manualPrice, manualMin, manualMax))}
                  className="w-32 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-lg font-black text-indigo-700 dark:text-sky-400 text-right focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900 outline-none"
                />
              </div>
            </div>
            <input
              type="range"
              min={manualMin}
              max={manualMax}
              step={1}
              value={clamp(manualPrice, manualMin, manualMax)}
              onChange={(e) => handleManualPriceChange(parseFloat(e.target.value))}
              className="mt-3 w-full accent-indigo-600 dark:accent-sky-500"
            />
            <div className="mt-1 flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>{formatPrice(manualMin)}</span>
              <span>{formatPrice(manualMax)}</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {t("sales.cannotbelow")} {formatPrice(manualMin)} ({t("sales.costprice")}) {t("sales.orabove")} {formatPrice(manualMax)}.
            </p>

            {steps.length > 0 && (
              <div className="mt-4">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("sales.bargainsteps")}</label>
                <div className="flex flex-wrap gap-2">
                  {steps.map((step) => {
                    const selected = selectedSteps.includes(step);
                    return (
                      <button
                        key={step}
                        type="button"
                        onClick={() => handleStepToggle(step)}
                        className={`rounded-lg border px-3 py-2 text-sm font-medium transition-all active:scale-95 ${
                          selected
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-sky-500 dark:bg-sky-900/30 dark:text-sky-400"
                            : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        -{formatPrice(step)}
                      </button>
                    );
                  })}
                </div>
                {selectedSteps.length > 0 && (
                  <div className="mt-3 rounded-xl border border-indigo-200 dark:border-sky-900 bg-indigo-50 dark:bg-sky-900/20 px-4 py-3">
                    <p className="text-xs text-indigo-600 dark:text-sky-400">{t("sales.totalreduction")}: {formatPrice(stepSum)}</p>
                    <p className="text-sm font-bold text-indigo-700 dark:text-sky-400 mt-0.5">
                      {t("sales.newprice")}: {formatPrice(item.selling_price - stepSum)}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-xl bg-rose-50 dark:bg-rose-900/20 px-4 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 transition-transform"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="rounded-xl bg-indigo-600 dark:bg-sky-700 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform"
          >
            {t("sales.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}

function CartRow({
  item,
  bargainEnabled,
  typedQty,
  onKeyDown,
  onBlur,
  onQtyChange,
  onRemove,
  onBargain,
}: {
  item: CartItem;
  bargainEnabled: boolean;
  /** Digits typed on this row and not applied yet. */
  typedQty: string | null;
  onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>, item: CartItem) => void;
  onBlur: () => void;
  onQtyChange: (id: number, qty: number) => void;
  onRemove: (id: number) => void;
  onBargain: (item: CartItem) => void;
}) {
  const { formatPrice } = useCurrency();
  const { t } = useLanguage();
  const unitPrice = cartUnitPrice(item);
  const subtotal = cartSubtotal(item);
  const packs = bulkUnits(item);
  const showBulk = item.bulk_enabled && packs > 0;
  return (
    <div
      data-cart-row={item.id}
      tabIndex={0}
      role="group"
      aria-label={`${item.name}, ${item.quantity}`}
      onKeyDown={(e) => onKeyDown(e, item)}
      onBlur={onBlur}
      className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 dark:focus:border-sky-400 dark:focus:ring-sky-400"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-white">{item.name}</p>
          {showBulk && (
            <span className="shrink-0 rounded-md bg-sky-100 dark:bg-sky-950/50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-400">
              {t("sales.bulk")} {packs}×
            </span>
          )}
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          {item.bargainPrice != null ? (
            <>
              <span className="line-through">{formatPrice(item.selling_price)}</span>{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatPrice(unitPrice)} {t("sales.each")}</span>
            </>
          ) : showBulk ? (
            <>
              <span className="line-through">{formatPrice(item.selling_price * item.quantity)}</span>{" "}
              <span className="font-bold text-sky-700 dark:text-sky-400">
                {formatPrice(item.bulk_price ?? 0)} × {packs} {packs > 1 ? t("sales.packs") : t("sales.pack")}
              </span>
            </>
          ) : (
            <>{formatPrice(item.selling_price)} {t("sales.each")}</>
          )}
        </p>
      </div>

      <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1">
        <button
          id={`qty-down-${item.id}`}
          type="button"
          onClick={() => onQtyChange(item.id, item.quantity - 1)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-transform"
          aria-label={t("sales.decreaseqty")}
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5" />
          </svg>
        </button>
        <span
          className={`min-w-8 px-1 text-center text-sm font-bold ${
            typedQty !== null ? "rounded bg-indigo-600 text-white dark:bg-sky-700" : "text-slate-800 dark:text-white"
          }`}
        >
          {typedQty ?? item.quantity}
        </span>
        <button
          id={`qty-up-${item.id}`}
          type="button"
          onClick={() => onQtyChange(item.id, item.quantity + 1)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-transform"
          aria-label={t("sales.increaseqty")}
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M19 12H5" />
          </svg>
        </button>
      </div>

      <span className="w-20 text-right text-sm font-bold text-slate-800 dark:text-white">{formatPrice(subtotal)}</span>

      {bargainEnabled && item.bargain_enabled && (
        <button
          id={`bargain-${item.id}`}
          type="button"
          onClick={() => onBargain(item)}
          className="flex h-7 items-center gap-1 rounded-xl bg-amber-50 dark:bg-amber-900/20 px-2 text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
          title={t("sales.bargaintitle")}
        >
          {item.bargainPrice != null ? "🔄" : "🪙"}
        </button>
      )}

      <button
        id={`remove-${item.id}`}
        type="button"
        onClick={() => onRemove(item.id)}
        className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-900/20 hover:text-rose-600 transition-colors"
        aria-label={t("sales.removeitem")}
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

interface BorrowerOption {
  id: number;
  barcode: string;
  full_name: string;
  government_id_number: string;
  max_lending_amount: number;
  outstanding_amount?: number;
}

function BorrowCardModal({
  cart,
  onClose,
  onComplete,
}: {
  cart: CartItem[];
  onClose: () => void;
  onComplete: () => void;
}) {
  const { formatPrice } = useCurrency();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<BorrowerOption[]>([]);
  const [activeResultIndex, setActiveResultIndex] = useState(-1);
  const [selectedAccount, setSelectedAccount] = useState<BorrowerOption | null>(null);
  const [borrowType, setBorrowType] = useState<"sales_credit" | "layaway">("sales_credit");
  const [durationType, setDurationType] = useState<"day" | "month" | "year">("month");
  const [durationValue, setDurationValue] = useState(1);
  const [installmentInterval, setInstallmentInterval] = useState<"none" | "day" | "month" | "year">("none");
  const [installmentValue, setInstallmentValue] = useState(1);
  const [downpaymentPct, setDownpaymentPct] = useState(0);
  const [lateFee, setLateFee] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [limitToast, setLimitToast] = useState(false);
  const [items, setItems] = useState<{ id: number; quantity: number }[]>(
    () => cart.map((c) => ({ id: c.id, quantity: c.quantity }))
  );
  const debounceRef = useRef<number | null>(null);

  const lineTotal = (id: number) => {
    const item = cart.find((c) => c.id === id);
    if (!item) return 0;
    const qty = items.find((i) => i.id === id)?.quantity ?? 0;
    return cartSubtotal({ ...item, quantity: qty });
  };
  const total = items.reduce((sum, it) => sum + lineTotal(it.id), 0);
  const downpaymentAmount = (total * downpaymentPct) / 100;

  const maxLendingExceeded =
    !!selectedAccount &&
    Number(selectedAccount.max_lending_amount) > 0 &&
    total + Number(selectedAccount.outstanding_amount || 0) > Number(selectedAccount.max_lending_amount);

  const prevExceeded = useRef(false);
  useEffect(() => {
    if (maxLendingExceeded && !prevExceeded.current) setLimitToast(true);
    prevExceeded.current = maxLendingExceeded;
  }, [maxLendingExceeded]);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (!selectedAccount) {
      setSearchResults([]);
      return;
    }
  }, [selectedAccount]);

  useEffect(() => {
    setActiveResultIndex(-1);
    if (!search.trim()) {
      setSearchResults([]);
      return;
    }
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/lending/accounts/search?q=${encodeURIComponent(search)}`);
        const data = await res.json();
        setSearchResults(data);
        setActiveResultIndex(data.length > 0 ? 0 : -1);
      } catch {
        setSearchResults([]);
      }
    }, 250);
  }, [search]);

  const selectBorrower = (acc: BorrowerOption) => {
    setSelectedAccount(acc);
    setSearch("");
    setSearchResults([]);
    setActiveResultIndex(-1);
  };

  const handleBorrowerKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveResultIndex((i) => (searchResults.length ? (i + 1) % searchResults.length : -1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveResultIndex((i) =>
        searchResults.length ? (i - 1 + searchResults.length) % searchResults.length : -1
      );
      return;
    }
    if (e.key === "Enter" && activeResultIndex >= 0 && searchResults[activeResultIndex]) {
      e.preventDefault();
      selectBorrower(searchResults[activeResultIndex]);
    }
  };

  const layaway = borrowType === "layaway";
  const downpaymentOptions = layaway ? [20, 30, 40] : [30, 50, 60];

  const handleProcess = async () => {
    if (!selectedAccount) {
      setError(t("sales.selectborrower"));
      return;
    }
    if (items.length === 0) {
      setError(t("sales.noitemsborrow"));
      return;
    }
    if (downpaymentPct <= 0) {
      setError(t("sales.selectdownpayment"));
      return;
    }
    if (maxLendingExceeded) {
      setError(
        `${t("sales.borrowtotalexceeds")} ${formatPrice(total)} ${t("sales.vsmax")} ${formatPrice(Number(selectedAccount.max_lending_amount))}.`
      );
      return;
    }
    const expiredItems = items
      .filter((it) => it.quantity > 0)
      .map((it) => cart.find((c) => c.id === it.id))
      .filter((item): item is CartItem => !!item && !!item.is_expired);
    if (expiredItems.length > 0) {
      const names = expiredItems.map((i) => i.name).join(", ");
      setError(
        `${expiredItems.length > 1 ? t("sales.cannotlendexpireds") : t("sales.cannotlendexpired")}: ${names}. ${t("sales.removefromborrow")}`
      );
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/lending/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lending_account_id: selectedAccount.id,
          borrow_type: borrowType,
          duration_type: durationType,
          duration_value: durationValue,
          installment_interval: installmentInterval,
          installment_value: installmentValue,
          downpayment_percentage: downpaymentPct,
          late_fee: Number(lateFee) || 0,
          items: items
            .filter((it) => it.quantity > 0)
            .map((it) => {
              const item = cart.find((c) => c.id === it.id);
              return {
                product_id: it.id,
                quantity: it.quantity,
                unit_price: item ? cartUnitPrice(item) : 0,
              };
            }),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || t("sales.createborrowfailed"));
      setSuccess(`${t("sales.borrowcard")} ${data.card_code} ${t("sales.createdsuccess")} ${t("sales.downpayment")}: ${formatPrice(data.downpayment_amount ?? downpaymentAmount)}; ${t("sales.balance")}: ${formatPrice(data.amount_due ?? (total - downpaymentAmount))}.`);
      setTimeout(() => {
        onComplete();
      }, 1500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">{t("sales.createborrowcard")}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-950/20 p-3 text-sm text-red-700 dark:text-red-400 border border-red-200 dark:border-red-950">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 p-3 text-sm text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-950">
            {success}
          </div>
        )}

        {/* Account selection */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t("sales.selectborroweraccount")}</label>
          {selectedAccount ? (
            <div className="mt-1 flex items-center justify-between rounded-xl border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/20 px-4 py-2.5">
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-white">{selectedAccount.full_name}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {selectedAccount.government_id_number || "—"} · {selectedAccount.barcode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
              >
                {t("sales.change")}
              </button>
            </div>
          ) : (
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleBorrowerKeyDown}
                onFocus={() => searchResults.length > 0 && setSearchResults(searchResults)}
                placeholder={t("sales.borrowsearchplaceholder")}
                className="mt-1 block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none"
              />
              {searchResults.length > 0 && (
                <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl">
                  {searchResults.map((acc, idx) => (
                    <button
                      key={acc.id}
                      type="button"
                      onMouseEnter={() => setActiveResultIndex(idx)}
                      onClick={() => selectBorrower(acc)}
                      className={`flex w-full items-center justify-between px-4 py-3 text-left hover:bg-sky-50 dark:hover:bg-slate-800 ${
                        idx === activeResultIndex ? "bg-sky-50 dark:bg-slate-800" : ""
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800 dark:text-white">{acc.full_name}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {acc.government_id_number || "—"} · {acc.barcode}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Borrow type */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("sales.borrowtype")}</label>
          <div className="grid grid-cols-2 gap-3">
            {[
              { value: "sales_credit", label: t("sales.salescredit") },
              { value: "layaway", label: t("sales.layaway") },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => { setBorrowType(opt.value as any); setDownpaymentPct(0); }}
                className={`rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-colors ${
                  borrowType === opt.value
                    ? "border-sky-500 bg-sky-50 dark:bg-sky-950/20 text-sky-700 dark:text-sky-400"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Duration */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("sales.lendingduration")}</label>
          <div className="flex gap-3 mb-2">
            {[
              { value: "day", label: t("sales.day") },
              { value: "month", label: t("sales.month") },
              { value: "year", label: t("sales.year") },
            ].map((opt) => (
              <label key={opt.value} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="duration_type"
                  checked={durationType === opt.value}
                  onChange={() => setDurationType(opt.value as any)}
                  className="accent-sky-600"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">{opt.label}</span>
              </label>
            ))}
          </div>
          <input
            type="number"
            min={1}
            value={durationValue}
            onChange={(e) => setDurationValue(Math.max(1, parseInt(e.target.value) || 1))}
            className="block w-32 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none"
          />
        </div>

        {/* Downpayment */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("sales.downpaymentpct")}</label>
          <div className="flex gap-3">
            {downpaymentOptions.map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setDownpaymentPct(pct)}
                className={`rounded-xl border-2 px-4 py-2 text-sm font-semibold transition-colors ${
                  downpaymentPct === pct
                    ? "border-sky-500 bg-sky-50 dark:bg-sky-950/20 text-sky-700 dark:text-sky-400"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
          <div className="mt-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-4 py-3 flex justify-between text-sm">
            <span className="text-slate-600 dark:text-slate-300">{t("sales.calculateddownpayment")} ({downpaymentPct}%) — {t("sales.deductedatcreation")}</span>
            <span className="font-bold text-slate-800 dark:text-white">{formatPrice(downpaymentAmount)}</span>
          </div>
          <div className="mt-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900 px-4 py-3 flex justify-between text-sm">
            <span className="text-slate-600 dark:text-slate-300">{t("sales.amountdue")} ({t("sales.balance")})</span>
            <span className="font-bold text-indigo-700 dark:text-sky-400">{formatPrice(total - downpaymentAmount)}</span>
          </div>
        </div>

        {/* Installment interval */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("sales.installmentinterval")}</label>
          <div className="flex gap-3 mb-2">
            {(
              [
                { value: "none", label: t("sales.none") },
                { value: "day", label: t("sales.day") },
                { value: "month", label: t("sales.month") },
                { value: "year", label: t("sales.year") },
              ] as const
            ).map((opt) => (
              <label key={opt.value} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="installment_interval"
                  checked={installmentInterval === opt.value}
                  onChange={() => setInstallmentInterval(opt.value as any)}
                  className="accent-sky-600"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">{opt.label}</span>
              </label>
            ))}
          </div>
          {installmentInterval !== "none" && (
            <div className="flex items-center gap-3">
              <label className="text-xs text-slate-600 dark:text-slate-300">{t("sales.every")}</label>
              <input
                type="number"
                min={1}
                value={installmentValue}
                onChange={(e) => setInstallmentValue(Math.max(1, parseInt(e.target.value) || 1))}
                className="block w-32 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none"
              />
              <label className="text-xs text-slate-600 dark:text-slate-300">{installmentInterval}</label>
            </div>
          )}
        </div>

        {/* Late fee */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t("sales.latefee")}</label>
          <input
            type="number"
            min={0}
            value={lateFee}
            onChange={(e) => setLateFee(Math.max(0, parseFloat(e.target.value) || 0))}
            className="mt-1 block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none"
          />
        </div>

        {/* Items */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("sales.items")} ({items.length})</label>
          <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-slate-600 dark:text-slate-300">{t("sales.noitemsborrow")}</div>
            ) : (
              items.map((li) => {
                const item = cart.find((c) => c.id === li.id);
                if (!item) return null;
                const qty = li.quantity;
                return (
                  <div key={li.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 dark:text-white">{item.name}</p>
                      <p className="text-xs text-slate-600">{formatPrice(cartUnitPrice(item))} {t("sales.each")}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((rv) =>
                                rv.id === li.id ? { ...rv, quantity: Math.max(1, rv.quantity - 1) } : rv
                              )
                            )
                          }
                          className="px-2 py-1 text-slate-600 hover:text-slate-800 dark:hover:text-white"
                        >
                          −
                        </button>
                        <span className="w-8 text-center text-sm font-semibold text-slate-800 dark:text-white">{qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((rv) =>
                                rv.id === li.id ? { ...rv, quantity: rv.quantity + 1 } : rv
                              )
                            )
                          }
                          className="px-2 py-1 text-slate-600 hover:text-slate-800 dark:hover:text-white"
                        >
                          +
                        </button>
                      </div>
                      <span className="w-20 text-right font-bold text-slate-800 dark:text-white text-sm">{formatPrice(lineTotal(li.id))}</span>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((rv) => rv.id !== li.id))}
                        className="rounded-full px-2 py-1 text-slate-600 hover:text-rose-600 dark:hover:text-rose-400"
                        title={t("sales.removeitem")}
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div className="mt-2 flex justify-between text-sm font-bold text-slate-800 dark:text-white">
            <span>{t("sales.cardtotal")}</span>
            <span>{formatPrice(total)}</span>
          </div>
          {maxLendingExceeded && (
            <div className="mt-2 rounded-xl bg-rose-50 dark:bg-rose-950/20 p-3 text-sm text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-950">
              {t("sales.limitreached")} {t("sales.totallimitdetail")} ({formatPrice(total + Number(selectedAccount?.outstanding_amount || 0))}) {t("sales.exceedsmax")} ({formatPrice(Number(selectedAccount?.max_lending_amount))}). {t("sales.reduceitems")}
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            onClick={handleProcess}
            disabled={loading || success != null || maxLendingExceeded || items.length === 0}
            className="rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white px-6 py-2.5 text-sm font-bold transition-colors"
          >
            {loading ? t("sales.processing") : t("sales.process")}
          </button>
        </div>
      </div>

      {limitToast && selectedAccount && (
        <ScanToast
          message={`${t("sales.borrowtotal")} (${formatPrice(total)}) ${t("sales.plusoutstanding")} (${formatPrice(Number(selectedAccount.outstanding_amount || 0))}) ${t("sales.reachedlimit")} (${formatPrice(Number(selectedAccount.max_lending_amount))}). ${t("sales.reduceitems")}`}
          type="error"
          onDismiss={() => setLimitToast(false)}
          duration={5000}
        />
      )}
    </div>
  );
}

export default function SalesTerminal() {
  const { formatPrice, currencySymbol } = useCurrency();
  const { t } = useLanguage();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkoutStatus, setCheckoutStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string; title?: string } | null>(null);
  const [printingPreview, setPrintingPreview] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState<{
    invoice: string;
    lines: ReceiptLine[];
    total: number;
    payment: string;
    date: string;
    cashierName: string;
    cashGiven?: number;
    change?: number;
  } | null>(null);
  const [savedStoreName, setStoreName] = useState("");
  const storeName = savedStoreName || t("settings.defaultstore").toUpperCase();
  const [storeDescription, setStoreDescription] = useState("");
  const [storeIdNumber, setStoreIdNumber] = useState("");
  const [storeFooterText, setStoreFooterText] = useState("");
  const [storeLogo, setStoreLogo] = useState("");
  const [storeContact1, setStoreContact1] = useState("");
  const [storeContact2, setStoreContact2] = useState("");
  const [storeEmail, setStoreEmail] = useState("");
  const [storeWebsite, setStoreWebsite] = useState("");
  const [storeLocation, setStoreLocation] = useState("");

  const showToast = (type: "success" | "error", message: string, title?: string) => {
    setToast({ type, message, title });
    window.setTimeout(() => setToast(null), 5000);
  };
  const [cardDisabled, setCardDisabled] = useState(false);
  const [barcodeScannerDisabled, setBarcodeScannerDisabled] = useState(false);
  const [bargainEnabled, setBargainEnabled] = useState(false);
  const [bargainItem, setBargainItem] = useState<CartItem | null>(null);
  const [hasManager1, setHasManager1] = useState<boolean | null>(null);
  const [lendingEnabled, setLendingEnabled] = useState(false);
  const [cashTenderingEnabled, setCashTenderingEnabled] = useState(false);
  const [cashGiven, setCashGiven] = useState<string>("");
  const [cashError, setCashError] = useState<string | null>(null);
  const [showLendModal, setShowLendModal] = useState(false);
  const [momoModalOpen, setMomoModalOpen] = useState(false);
  const [activeGateway, setActiveGateway] = useState<any>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const auth = getAuth();
  const isManager = auth ? ["admin", "manager1", "manager2"].includes(auth.role) : false;

  useEffect(() => {
    Promise.all([
      fetch("/api/settings").then((res) => res.json()),
      fetch("/api/users/has-manager1").then((res) => res.json()),
      fetch("/api/payment-gateways/active").then((res) => res.json()),
    ])
      .then(([settings, managerCheck, activeGw]) => {
        setCardDisabled(settings.card_button_disabled === "true");
        setBarcodeScannerDisabled(settings.barcode_scanner_disabled === "true");
        setBargainEnabled(settings.bargain_enabled === "true");
        setLendingEnabled(settings.lending_enabled === "true");
        setCashTenderingEnabled(settings.cash_tendering_enabled === "true");
        const gws = (activeGw && activeGw.gateways) ? activeGw.gateways : [];
        setActiveGateway(gws.length > 0 ? gws[0] : null);
        if (!gws.length && !cardDisabled) setCardDisabled(true);
        if (settings.store_name && settings.store_name.trim()) setStoreName(settings.store_name.trim());
        setStoreDescription(settings.store_description || "");
        setStoreIdNumber(settings.store_id_number || "");
        setStoreFooterText(settings.store_footer_text || "");
        if (settings.store_logo) setStoreLogo(settings.store_logo);
        if (settings.store_contact1) setStoreContact1(settings.store_contact1);
        if (settings.store_contact2) setStoreContact2(settings.store_contact2);
        if (settings.store_email) setStoreEmail(settings.store_email);
        if (settings.store_website) setStoreWebsite(settings.store_website);
        if (settings.store_location) setStoreLocation(settings.store_location);
        setHasManager1(managerCheck.exists);
      })
      .catch(() => {
        setHasManager1(false);
      })
      .finally(() => setLoadingConfig(false));
  }, []);

  useEffect(() => {
    if (!receiptPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReceiptPreview(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [receiptPreview]);

  const addToCart = useCallback((product: ProductInfo) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  }, []);

  // Quantity being typed on the selected cart row. The selected row is simply
  // the one with the keyboard focus.
  const [typed, setTyped] = useState<{ id: number; digits: string } | null>(null);
  const typedRef = useRef<{ id: number; digits: string } | null>(null);
  const typedTimer = useRef<number | undefined>(undefined);
  const lastDigitAt = useRef(0);

  const storeTyped = (value: { id: number; digits: string } | null) => {
    window.clearTimeout(typedTimer.current);
    typedRef.current = value;
    setTyped(value);
  };
  const dropTypedQty = () => storeTyped(null);
  const applyTypedQty = () => {
    const pending = typedRef.current;
    if (!pending) return;
    storeTyped(null);
    const qty = Number(pending.digits);
    if (qty > 0) setCart((prev) => prev.map((i) => (i.id === pending.id ? { ...i, quantity: qty } : i)));
  };
  useEffect(() => () => window.clearTimeout(typedTimer.current), []);

  const cartRows = () => Array.from(document.querySelectorAll<HTMLElement>("[data-cart-row]"));

  /** Select the next (1) or previous (-1) row; from elsewhere, the first or the last. */
  const moveCartSelection = (step: 1 | -1) => {
    const rows = cartRows();
    if (!rows.length) return;
    const at = rows.findIndex((row) => row.contains(document.activeElement));
    const next = at < 0 ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length;
    rows[next].focus();
    rows[next].scrollIntoView({ block: "nearest" });
  };

  const handleCartKey = (e: ReactKeyboardEvent<HTMLDivElement>, item: CartItem) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = e.target !== e.currentTarget;
    if (onButton && (e.key === "Enter" || e.key === " ")) return; // presses the button
    if (/^[0-9]$/.test(e.key)) {
      lastDigitAt.current = Date.now();
      const digits = ((typedRef.current?.id === item.id ? typedRef.current.digits : "") + e.key).replace(/^0+/, "");
      if (digits.length > 5) return;
      storeTyped(digits ? { id: item.id, digits } : null);
      typedTimer.current = window.setTimeout(applyTypedQty, 1000);
    } else if (e.key === "Backspace" && typedRef.current) {
      const digits = typedRef.current.digits.slice(0, -1);
      storeTyped(digits ? { id: item.id, digits } : null);
      if (digits) typedTimer.current = window.setTimeout(applyTypedQty, 1000);
    } else if (e.key === "+" || e.key === "=" || e.key === "-") {
      applyTypedQty();
      const step = e.key === "-" ? -1 : 1;
      // Never below 1: a key held down must not remove the item.
      setCart((prev) => prev.map((i) => (i.id === item.id ? { ...i, quantity: Math.max(1, i.quantity + step) } : i)));
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      moveCartSelection(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter") {
      // Nobody presses Enter this fast: it is the end of an interrupted scan.
      if (Date.now() - lastDigitAt.current < 40) dropTypedQty();
      else applyTypedQty();
    } else if (e.key === "Escape") {
      if (typedRef.current) dropTypedQty();
      else (document.activeElement as HTMLElement | null)?.blur();
    } else if (e.key === "Delete") {
      dropTypedQty();
      const rows = cartRows();
      const at = rows.indexOf(e.currentTarget);
      (rows[at + 1] ?? rows[at - 1])?.focus();
      setCart((prev) => prev.filter((i) => i.id !== item.id));
    } else {
      return;
    }
    e.preventDefault();
  };

  // Ctrl+Up / Ctrl+Down select a cart row from anywhere on the page, also while
  // typing in the search box.
  const dialogOpen = !!bargainItem || showLendModal || momoModalOpen;
  useEffect(() => {
    if (dialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
      if (!cartRows().length) return;
      e.preventDefault();
      e.stopPropagation();
      moveCartSelection(e.key === "ArrowDown" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dialogOpen]);

  const scanBarcode = useCallback(
    async (code: string) => {
      dropTypedQty(); // the first digit of a scan looks like a typed quantity
      const trimmed = code.trim();
      if (!trimmed) return;
      try {
        const res = await fetch(`/api/products/lookup?barcode=${encodeURIComponent(trimmed)}`);
        if (!res.ok) {
          showToast("error", `${t("sales.nobarcode")}: ${trimmed}`);
          return;
        }
        const product: ProductInfo = await res.json();
        addToCart(product);
      } catch {
        showToast("error", t("sales.networkerror"));
      }
    },
    [addToCart, showToast, t]
  );

  // Hardware (USB / Bluetooth / laser) scanners are keyboard-wedge devices:
  // listen for their fast key bursts for as long as the sales page is open.
  useKeyboardScanner({
    onBarcode: scanBarcode,
    onNoBarcode: () => {
      dropTypedQty();
      showToast("error", t("sales.nobarcodedetected"));
    },
    captureRef: barcodeInputRef,
  });

  const changeQty = (id: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.id !== id));
    } else {
      setCart((prev) => prev.map((i) => (i.id === id ? { ...i, quantity: qty } : i)));
    }
  };

  const removeItem = (id: number) => setCart((prev) => prev.filter((i) => i.id !== id));

  const applyBargain = (itemId: number, unitPrice: number, bargainType: "auto" | "manual") => {
    setCart((prev) => prev.map((i) => (i.id === itemId ? { ...i, bargainPrice: unitPrice, bargainType } : i)));
    setBargainItem(null);
  };

  const clearCart = () => {
    setCart([]);
    setCheckoutStatus("idle");
    setErrorMessage(null);
    setCashGiven("");
    setCashError(null);
  };

  const handleCheckout = async (paymentMethod: "Cash" | "Card") => {
    if (cart.length === 0) return;

    const expiredInCart = cart.filter((i) => i.is_expired);
    if (expiredInCart.length > 0) {
      const names = expiredInCart.map((i) => i.name).join(", ");
      setCheckoutStatus("error");
      setErrorMessage(
        `${expiredInCart.length > 1 ? t("sales.cannotsellexpireds") : t("sales.cannotsellexpired")}: ${names}. ${t("sales.removefromcart")}`
      );
      showToast("error", `${t("sales.removeexpired")} ${names}`, t("sales.expiredproduct"));
      return;
    }

    setCheckoutStatus("loading");
    setErrorMessage(null);
    try {
      const auth = getAuth();
      if (paymentMethod === "Cash" && cashTenderingEnabled) {
        const cashAmount = parseFloat(cashGiven);
        if (cashGiven.trim() === "" || !Number.isFinite(cashAmount) || cashAmount <= 0) {
          setCheckoutStatus("error");
          setErrorMessage(t("sales.cashrequired"));
          setCashError(t("sales.cashrequired"));
          return;
        }
        if (cashAmount < total) {
          const msg = `${t("sales.cashinsufficient")} (${formatPrice(total)}).`;
          setCheckoutStatus("error");
          setErrorMessage(msg);
          setCashError(msg);
          return;
        }
        setCashError(null);
      }
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          payment_method: paymentMethod,
          cashier_username: auth?.username || "",
          items: cart.map((item) => ({
            product_id: item.id,
            quantity: item.quantity,
            ...(item.bargainPrice != null
              ? { unit_price: item.bargainPrice, bargain_type: item.bargainType || "auto" }
              : {}),
          })),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || t("sales.checkoutfailed"));
      }

      const data = await response.json();
      setCheckoutStatus("success");
      const cartSnapshot = receiptLinesFor(cart);
      const saleTotal = data.total_amount ?? cartSnapshot.reduce((s, l) => s + l.totalPrice, 0);
      const tendered = paymentMethod === "Cash" && cashTenderingEnabled ? parseFloat(cashGiven) : undefined;
      setCart([]);
      setCashGiven("");
      setCashError(null);
      setReceiptPreview({
        invoice: data.invoice_number,
        lines: cartSnapshot,
        total: saleTotal,
        payment: paymentMethod,
        date: new Date().toISOString(),
        cashierName: auth?.username || "",
        ...(tendered != null
          ? { cashGiven: tendered, change: Math.max(0, tendered - saleTotal) }
          : {}),
      });

      printSaleReceipt(data.id);

      setTimeout(() => setCheckoutStatus("idle"), 3000);
    } catch (err: any) {
      setCheckoutStatus("error");
      setErrorMessage(err.message || t("sales.checkouterror"));
    }
  };

  // Runs after the sale is saved, so a slow or missing printer never blocks checkout.
  const printSaleReceipt = async (saleId: number) => {
    try {
      const res = await fetch(`/api/sales/${saleId}/receipt`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || t("sales.printernotavailable"));
      if (data.printed) showToast("success", t("sales.receiptprinted"));
    } catch (err: any) {
      showToast("error", `${t("sales.receiptnotprinted")}: ${err.message}`);
    }
  };

  // Prints the receipt on screen, whether or not automatic printing is on.
  const printPreview = async () => {
    if (!receiptPreview) return;
    const { cashGiven: given, change } = receiptPreview;
    setPrintingPreview(true);
    try {
      await printReceipt({
        invoice: receiptPreview.invoice,
        info: [
          [t("sales.date"), formatDateTime(receiptPreview.date)],
          [t("sales.cashier"), receiptPreview.cashierName || "N/A"],
          [t("sales.payment"), paymentLabel(t, receiptPreview.payment)],
        ],
        items: receiptPreview.lines.map((l) => ({
          name: l.bulk ? `${l.name} (${t("sales.bulk")})` : l.name,
          detail: `${l.quantity} x ${formatPrice(l.price)}`,
          total: formatPrice(l.totalPrice),
        })),
        totals: [
          [t("sales.total"), formatPrice(receiptPreview.total)],
          ...(receiptPreview.payment === "Cash" && given != null
            ? ([[t("sales.cashgiven"), formatPrice(given)], [t("sales.balance"), formatPrice(change ?? 0)]] as [string, string][])
            : []),
        ],
        footer: t("sales.thankyou"),
      });
      showToast("success", t("sales.receiptprinted"));
    } catch (err: any) {
      showToast("error", `${t("sales.receiptnotprinted")}: ${err.message}`);
    } finally {
      setPrintingPreview(false);
    }
  };

  const total = cart.reduce((sum, i) => sum + cartSubtotal(i), 0);
  const itemCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cashGivenAmount = parseFloat(cashGiven) || 0;
  const cashBalance = cashTenderingEnabled && cashGiven.trim() !== "" ? cashGivenAmount - total : 0;

  if (loadingConfig) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-sky-500"></div>
      </div>
    );
  }

  if (!hasManager1) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="rounded-3xl bg-white dark:bg-slate-900 p-12 text-center border border-slate-200 dark:border-slate-800 shadow-sm max-w-md">
          <div className="text-5xl mb-4">⚠️</div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-2">{t("sales.notconfigured")}</h2>
          <p className="text-slate-600 dark:text-slate-300 mb-4">
            {t("sales.notconfigured.desc")}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t("sales.notconfigured.action")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-screen flex-col gap-4 p-1 lg:flex-row lg:gap-6">

      {/* Print status toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-[100] flex items-center gap-3 rounded-2xl px-5 py-4 shadow-xl border max-w-sm animate-[slideIn_0.3s_ease-out]"
          style={{
            backgroundColor: toast.type === "success" ? "var(--color-card)" : "var(--color-card)",
            borderColor: toast.type === "success" ? "#10B981" : "#F43F5E",
            color: "var(--color-text)",
          }}
        >
          <span className="text-2xl">{toast.type === "success" ? "✅" : "❌"}</span>
          <div>
            <p className={`text-sm font-bold ${toast.type === "success" ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
              {toast.title || (toast.type === "success" ? t("sales.receiptprintedtitle") : t("sales.printfailed"))}
            </p>
            <p className="text-xs mt-0.5" style={{ color: "var(--color-text-muted)" }}>{toast.message}</p>
          </div>
          <button
            onClick={() => setToast(null)}
            className="ml-2 text-slate-600 hover:text-slate-700 dark:hover:text-slate-300"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
      )}

      {/* Receipt preview toast (dismiss with Esc / X) */}
      {receiptPreview && (
        <div className="fixed top-4 right-4 z-[110] w-80 max-w-[calc(100vw-2rem)] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden animate-[slideIn_0.3s_ease-out]"
          style={{ backgroundColor: "var(--color-card)", color: "var(--color-text)" }}
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">{t("sales.receiptpreview")}</p>
            <button
              onClick={() => setReceiptPreview(null)}
              aria-label={t("sales.closereceipt")}
              className="rounded-full p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
            <div className="mx-auto font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
              <div className="text-center">
                {storeLogo ? (
                  <img src={storeLogo} alt="logo" className="mx-auto mb-1 max-h-10 max-w-[90px] object-contain" />
                ) : (
                  <div className="text-sm font-bold">{storeName}</div>
                )}
                {!storeLogo && <div>&nbsp;</div>}
                <div style={{ color: "var(--color-text-muted)" }}>{storeName}</div>
                {brandingIdentityLines({ storeDescription, storeIdNumber }).map((line) => (
                  <div key={line} style={{ color: "var(--color-text-muted)" }}>{line}</div>
                ))}
                <div style={{ color: "var(--color-text-muted)" }}>
                  {[storeContact1, storeContact2, storeEmail, storeWebsite, storeLocation].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="my-2 text-center">{"=".repeat(34)}</div>
              <div style={{ color: "var(--color-text-muted)" }}>
                <div className="font-bold">{t("sales.invoice")}: {receiptPreview.invoice}</div>
                <div>{t("sales.date")}: {formatDateTime(receiptPreview.date)}</div>
                <div>{t("sales.cashier")}: {receiptPreview.cashierName || "N/A"}</div>
                <div>{t("sales.payment")}: {paymentLabel(t, receiptPreview.payment)}</div>
              </div>
              <div className="my-2">{"-".repeat(34)}</div>
              {receiptPreview.lines.map((l, i) => (
                <div key={i}>
                  <div className="flex justify-between">
                    <span className="truncate pr-2">{l.bulk ? `${l.name} (${t("sales.bulk")})` : l.name}</span>
                    <span className="shrink-0">{l.quantity} × {formatPrice(l.price)}</span>
                  </div>
                  <div className="flex justify-end">
                    <span>{formatPrice(l.totalPrice)}</span>
                  </div>
                </div>
              ))}
              <div className="my-2">{"-".repeat(34)}</div>
              <div className="flex justify-between font-bold">
                <span>{t("sales.total")}</span>
                <span>{formatPrice(receiptPreview.total)}</span>
              </div>
              {receiptPreview.payment === "Cash" && receiptPreview.cashGiven != null && (
                <div className="mt-1 border-t border-dashed border-slate-300 dark:border-slate-600 pt-1">
                  <div className="flex justify-between">
                    <span>{t("sales.cashgiven")}</span>
                    <span>{formatPrice(receiptPreview.cashGiven)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>{t("sales.balance")}</span>
                    <span className="text-emerald-700 dark:text-emerald-400">{formatPrice(receiptPreview.change ?? 0)}</span>
                  </div>
                </div>
              )}
              <div className="my-2 text-center">{"=".repeat(34)}</div>
              <InvoiceQr number={receiptPreview.invoice} />
              <div className="text-center font-bold">{t("sales.thankyou")}</div>
              {storeFooterText && (
                <div className="mt-2 whitespace-pre-line border-t border-dashed border-slate-300 dark:border-slate-600 pt-2 text-center">
                  {storeFooterText}
                </div>
              )}
            </div>
          </div>
          <div className="px-4 pt-3">
            <button
              type="button"
              onClick={printPreview}
              disabled={printingPreview}
              className="w-full rounded-xl bg-indigo-600 dark:bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 disabled:opacity-50"
            >
              {printingPreview ? t("orders.printing") : t("common.print")}
            </button>
          </div>
          <div className="px-4 py-2 text-center text-[10px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800">
            {t("sales.press")} <kbd className="rounded bg-slate-100 dark:bg-slate-800 px-1">Esc</kbd> {t("sales.orclickclose")}
          </div>
        </div>
      )}

      {/* LEFT COLUMN: Search + Barcode */}
      <div className="flex flex-col gap-4 lg:w-[55%]">

        <div className="rounded-3xl bg-gradient-to-br from-indigo-600 dark:from-sky-700 to-violet-600 dark:to-sky-700 px-6 py-5 text-white shadow-md">
          <h1 className="text-2xl font-bold tracking-tight">{t("sales.title")}</h1>
          <p className="mt-0.5 text-sm text-indigo-100 dark:text-sky-100">{t("sales.subtitle")}</p>
        </div>

        <div className="rounded-3xl bg-white dark:bg-slate-900 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-slate-600 dark:text-slate-300">
            🔍 {t("sales.productsearch")}
          </h2>
          <SearchBar onSelect={addToCart} />
        </div>

        {!barcodeScannerDisabled && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-slate-600 dark:text-slate-300">
              📷 {t("sales.barcodescanner")}
            </h2>
            <BarcodeScanner onProductScanned={addToCart} inputRef={barcodeInputRef} />
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: Checkout */}
      <div className="flex flex-col gap-4 lg:w-[45%]">
        <div className="sticky top-4 flex flex-col gap-4">

          <div className="flex items-center justify-between rounded-3xl bg-white dark:bg-slate-900 px-5 py-4 shadow-sm border border-slate-200 dark:border-slate-700">
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">{t("sales.checkout")}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">{itemCount} {itemCount !== 1 ? t("sales.cartitems") : t("sales.cartitem")} {t("sales.incart")}</p>
            </div>
            {cart.length > 0 && (
              <button
                id="clear-cart"
                type="button"
                onClick={clearCart}
                className="rounded-xl bg-rose-50 dark:bg-rose-900/20 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/30 transition-colors"
              >
                {t("sales.clearall")}
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 p-4 shadow-sm border border-slate-200 dark:border-slate-700">
            {checkoutStatus === "success" && (
              <div className="mb-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 p-4 text-sm font-medium text-emerald-700 dark:text-emerald-400 text-center border border-emerald-200 dark:border-emerald-950">
                🎉 {t("sales.checkoutsuccess")}
              </div>
            )}
            {checkoutStatus === "error" && errorMessage && (
              <div className="mb-3 rounded-2xl bg-rose-50 dark:bg-rose-950/20 p-4 text-sm font-medium text-rose-700 dark:text-rose-400 text-center border border-rose-200 dark:border-rose-950">
                ❌ {errorMessage}
              </div>
            )}
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="mb-3 text-5xl">🛒</div>
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{t("sales.cartempty")}</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t("sales.cartemptyhint")}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {cart.map((item) => (
                  <CartRow
                    key={item.id}
                    item={item}
                    bargainEnabled={bargainEnabled}
                    typedQty={typed?.id === item.id ? typed.digits : null}
                    onKeyDown={handleCartKey}
                    onBlur={applyTypedQty}
                    onQtyChange={changeQty}
                    onRemove={removeItem}
                    onBargain={setBargainItem}
                  />
                ))}
                <p className="px-1 pt-1 text-xs text-slate-600 dark:text-slate-300">
                  <kbd className="rounded bg-slate-100 dark:bg-slate-800 px-1">Ctrl</kbd> + <kbd className="rounded bg-slate-100 dark:bg-slate-800 px-1">↑</kbd> <kbd className="rounded bg-slate-100 dark:bg-slate-800 px-1">↓</kbd> {t("sales.keys.select")}
                  {" · "}<kbd className="rounded bg-slate-100 dark:bg-slate-800 px-1">+</kbd> <kbd className="rounded bg-slate-100 dark:bg-slate-800 px-1">-</kbd> {t("sales.keys.quantity")}
                  {" · "}<kbd className="rounded bg-slate-100 dark:bg-slate-800 px-1">Del</kbd> {t("sales.keys.remove")}
                </p>
              </div>
            )}
          </div>

          {cart.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 p-5 shadow-sm border border-slate-200 dark:border-slate-700">
              <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <div className="flex justify-between">
                  <span>{t("sales.subtotal")}</span>
                  <span>{formatPrice(total)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>{t("sales.tax")} (0%)</span>
                  <span>{formatPrice(0)}</span>
                </div>
                <div className="mt-2 border-t border-slate-100 dark:border-slate-700 pt-2 flex justify-between text-base font-bold text-slate-800 dark:text-white">
                  <span>{t("common.total")}</span>
                  <span className="text-indigo-700 dark:text-sky-400">{formatPrice(total)}</span>
                </div>
              </div>

              {cashTenderingEnabled && (
                <div className="mt-4">
                  <label htmlFor="cash-given" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t("sales.cashgiven")} ({currencySymbol})
                  </label>
                  <div className="mt-1 flex items-center gap-3">
                    <input
                      id="cash-given"
                      type="text"
                      inputMode="decimal"
                      value={cashGiven}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9.]/g, "");
                        const dotIndex = raw.indexOf(".");
                        const sanitized = dotIndex >= 0
                          ? raw.slice(0, dotIndex + 1) + raw.slice(dotIndex + 1).replace(/\./g, "")
                          : raw;
                        setCashGiven(sanitized);
                        setCashError(null);
                      }}
                      placeholder={t("sales.cashgivenplaceholder")}
                      className={`flex-1 rounded-xl border px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:ring-1 outline-none ${
                        cashError
                          ? "border-red-500 dark:border-red-600 focus:border-red-500 focus:ring-red-500 dark:focus:ring-red-900"
                          : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-indigo-500 dark:focus:ring-sky-900"
                      }`}
                    />
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-sm text-slate-600 dark:text-slate-300">{t("sales.balance")}:</span>
                      <span
                        className={`text-lg font-bold ${
                          cashGiven.trim() === ""
                            ? "text-slate-600"
                            : cashBalance < 0
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {formatPrice(cashBalance)}
                      </span>
                    </div>
                  </div>
                  {cashError && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{cashError}</p>}
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  id="checkout-cash"
                  type="button"
                  disabled={checkoutStatus === "loading"}
                  onClick={() => handleCheckout("Cash")}
                  className="rounded-2xl border-2 border-indigo-200 dark:border-sky-900 bg-indi-900/20 py-3 text-sm font-bold text-indigo-700 dark:text-sky-400 hover:bg-indigo-100 dark:hover:bg-sky-900/30 active:scale-95 transition-all disabled:opacity-50"
                >
                  {checkoutStatus === "loading" ? "..." : `💵 ${t("sales.cash")}`}
                </button>
                <button
                  id="checkout-card"
                  type="button"
                  disabled={checkoutStatus === "loading" || cardDisabled}
                  onClick={() => {
                    setErrorMessage(null);
                    setMomoModalOpen(true);
                  }}
                  className={`rounded-2xl py-3 text-sm font-bold active:scale-95 transition-all disabled:opacity-50 ${
                    cardDisabled
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                      : "bg-indigo-600 dark:bg-sky-700 text-white hover:bg-indigo-700 dark:hover:bg-sky-800"
                  }`}
                >
                  {checkoutStatus === "loading" ? "..." : cardDisabled ? `🚫 ${t("sales.momo")}` : `📱 ${t("sales.momo")}`}
                </button>
                {lendingEnabled && isManager && (
                  <button
                    id="checkout-lend"
                    type="button"
                    disabled={checkoutStatus === "loading"}
                    onClick={() => setShowLendModal(true)}
                    className="col-span-2 rounded-2xl border-2 border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 py-3 text-sm font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/30 active:scale-95 transition-all disabled:opacity-50"
                  >
                    🏦 {t("sales.lend")}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {bargainItem && (
        <BargainModal
          item={bargainItem}
          isManager={isManager}
          onClose={() => setBargainItem(null)}
          onApply={applyBargain}
        />
      )}
      {showLendModal && (
        <BorrowCardModal
          cart={cart}
          onClose={() => setShowLendModal(false)}
          onComplete={() => { setCart([]); setShowLendModal(false); }}
        />
      )}

      {momoModalOpen && (
        <MoMoPaymentModal
          open={momoModalOpen}
          total={total}
          activeGateway={activeGateway}
          cashierUsername={auth?.username}
          cart={cart}
          onClose={() => {
            setMomoModalOpen(false);
            setCheckoutStatus("idle");
          }}
          onSuccess={(sale, invoice) => {
            setCart([]);
            setCheckoutStatus("success");
            const cartSnapshot = receiptLinesFor(cart);
            const saleTotal = sale.total_amount ?? total;
            setReceiptPreview({
              invoice: sale.invoice_number || invoice || "",
              lines: cartSnapshot,
              total: saleTotal,
              payment: "MoMo",
              date: new Date().toISOString(),
              cashierName: auth?.username || "",
            });
            showToast("success", t("sales.momo.success.desc"), t("sales.momo.success"));
            if (sale.id) printSaleReceipt(sale.id);
          }}
          showToast={showToast}
          t={t}
        />
      )}
    </div>
  );
}

function MoMoPaymentModal({
  open,
  total,
  activeGateway,
  cashierUsername,
  cart,
  onClose,
  onSuccess,
  showToast,
  t,
}: {
  open: boolean;
  total: number;
  activeGateway: any;
  cashierUsername?: string;
  cart: CartItem[];
  onClose: () => void;
  onSuccess: (sale: any, invoice: string) => void;
  showToast: (type: "success" | "error", message: string, title?: string) => void;
  t: (k: string, args?: Record<string, any>) => string;
}) {
  const [phone, setPhone] = useState("");
  const [phase, setPhase] = useState<"input" | "pending" | "polling" | "success" | "failed" | "manual">("input");
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [providerTxn, setProviderTxn] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrPaymentId, setQrPaymentId] = useState<string | null>(null);
  const [qrReason, setQrReason] = useState("");
  const [qrError, setQrError] = useState<string | null>(null);
  const maxAttempts = 3;
  const pollRef = useRef<number | null>(null);
  const qrPollRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const operator = detectOperator(phone);
  const phoneDigits = phone.replace(/\D/g, "");

  useEffect(() => {
    if (!open) {
      if (pollRef.current) window.clearInterval(pollRef.current);
      if (qrPollRef.current) window.clearInterval(qrPollRef.current);
      setPhone("");
      setPhase("input");
      setPaymentId(null);
      setProviderTxn(null);
      setAttempt(1);
      setError(null);
      setPolling(false);
      setQrLoading(false);
      setQrDataUrl("");
      setQrPaymentId(null);
      setQrReason("");
      setQrError(null);
    }
    completedRef.current = false;
  }, [open]);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      if (qrPollRef.current) window.clearInterval(qrPollRef.current);
    };
  }, []);

  const stopPolling = () => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    setPolling(false);
  };

  const stopQrPolling = () => {
    if (qrPollRef.current) {
      window.clearInterval(qrPollRef.current);
      qrPollRef.current = null;
    }
  };

  const finishSuccess = (sale: any, invoice: string) => {
    if (completedRef.current) return;
    completedRef.current = true;
    stopPolling();
    stopQrPolling();
    setPhase("success");
    onSuccess(sale, invoice);
    setTimeout(() => onClose(), 1200);
  };

  const startPolling = (pid: string) => {
    stopPolling();
    stopQrPolling();
    setPhase("polling");
    setPolling(true);
    const tick = async () => {
      try {
        const res = await fetch(`/api/payments/momo/${pid}`);
        const body = await res.json();
        if (!res.ok) {
          return;
        }
        if (body.status === "successful") {
          if (body.sale) {
            finishSuccess(body.sale, body.sale.invoice_number);
          } else if (body.sale_id) {
            finishSuccess({ id: body.sale_id }, body.invoice_number || "");
          }
          return;
        }
        if (body.status === "failed") {
          stopPolling();
          setError(body.error_message || t("sales.momo.failed"));
          setPhase("failed");
          return;
        }
      } catch (e) {
        // ignore
      }
    };
    tick();
    pollRef.current = window.setInterval(tick, 2500);
  };

  const startQrPolling = (pid: string) => {
    stopQrPolling();
    const tick = async () => {
      try {
        const res = await fetch(`/api/payments/momo/${pid}`);
        const body = await res.json();
        if (!res.ok) return;
        if (body.status === "successful") {
          stopQrPolling();
          if (body.sale) {
            finishSuccess(body.sale, body.sale.invoice_number);
          } else if (body.sale_id) {
            finishSuccess({ id: body.sale_id }, body.invoice_number || "");
          }
          return;
        }
        if (body.status === "failed") {
          stopQrPolling();
          setQrError(body.error_message || t("sales.momo.failed"));
        }
      } catch {
        // keep polling
      }
    };
    tick();
    qrPollRef.current = window.setInterval(tick, 3000);
  };

  useEffect(() => {
    if (!open || cart.length === 0) return;
    let cancelled = false;
    setQrLoading(true);
    setQrDataUrl("");
    setQrPaymentId(null);
    setQrReason("");
    setQrError(null);
    const items = cart.map((i) => ({
      product_id: i.id,
      quantity: i.quantity,
      ...(i.bargainPrice != null ? { unit_price: i.bargainPrice } : {}),
    }));
    (async () => {
      try {
        const res = await fetch("/api/payments/momo/qr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items, cashier_username: cashierUsername || "" }),
        });
        const body = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          const msg = body?.detail?.message || body?.detail || t("sales.momo.qr.error");
          setQrError(msg);
          return;
        }
        if (!body.qr_available) {
          setQrReason(body.reason || t("sales.momo.qr.unavailable"));
          return;
        }
        setQrDataUrl(body.qr_data_url);
        setQrPaymentId(body.id);
        startQrPolling(body.id);
      } catch {
        if (!cancelled) setQrError(t("sales.momo.qr.error"));
      } finally {
        if (!cancelled) setQrLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      stopQrPolling();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cart, cashierUsername]);

  const initiate = async () => {
    setError(null);
    const trimmed = phone.trim();
    if (!trimmed) {
      setError(t("sales.momo.invalidphone"));
      return;
    }
    stopQrPolling();
    setPhase("pending");
    try {
      const items = cart.map((i) => ({ product_id: i.id, quantity: i.quantity, ...(i.bargainPrice != null ? { unit_price: i.bargainPrice } : {}) }));
      const res = await fetch("/api/payments/momo/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone_number: trimmed,
          operator: detectOperator(trimmed),
          amount: total,
          cashier_username: cashierUsername || "",
          items,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        const msg = body?.detail?.message || body?.detail || t("sales.checkoutfailed");
        setError(msg);
        setPhase("failed");
        return;
      }
      setPaymentId(body.id);
      setProviderTxn(body.provider_transaction_id || null);
      if (body.status === "successful" && body.sale) {
        setPhase("success");
        onSuccess(body.sale, body.sale.invoice_number);
        setTimeout(() => onClose(), 1200);
        return;
      }
      if (body.gateway_name === "bank_transfer" || body.status === "manual") {
        setPhase("manual");
        return;
      }
      if (body.provider_transaction_id) {
        startPolling(body.id);
      } else {
        startPolling(body.id);
      }
    } catch (e: any) {
      setError(e.message || t("sales.networkerror"));
      setPhase("failed");
    }
  };

  const retry = async () => {
    if (!paymentId || attempt >= maxAttempts) return;
    setError(null);
    stopQrPolling();
    setPhase("pending");
    try {
      const res = await fetch(`/api/payments/momo/${paymentId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone_number: phone.trim(),
          operator: detectOperator(phone.trim()),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        const msg = body?.detail?.message || body?.detail || t("sales.momo.failed");
        setError(msg);
        setPhase("failed");
        return;
      }
      setAttempt((a) => a + 1);
      setProviderTxn(body.provider_transaction_id || null);
      startPolling(body.id);
    } catch (e: any) {
      setError(e.message || t("sales.networkerror"));
      setPhase("failed");
    }
  };

  const confirmManual = async () => {
    if (!paymentId) return;
    stopQrPolling();
    setPhase("pending");
    try {
      const res = await fetch("/api/payments/momo/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: paymentId, cashier_username: cashierUsername || "" }),
      });
      const body = await res.json();
      if (!res.ok) {
        const msg = body?.detail?.message || body?.detail || t("sales.momo.failed");
        setError(msg);
        setPhase("failed");
        return;
      }
      if (body.sale) {
        setPhase("success");
        onSuccess(body.sale, body.sale.invoice_number);
        setTimeout(() => onClose(), 1200);
      } else if (body.sale_id) {
        setPhase("success");
        onSuccess({ id: body.sale_id }, "");
        setTimeout(() => onClose(), 1200);
      }
    } catch (e: any) {
      setError(e.message || t("sales.networkerror"));
      setPhase("failed");
    }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t("sales.momo.title")}</h3>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-700 dark:hover:text-slate-200 text-xl leading-none">
            ✕
          </button>
        </div>
        <div className="px-6 py-5 space-y-4">
          {phase === "input" && (
            <>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    {t("sales.momo.qr")}
                  </span>
                  {activeGateway && (
                    <span className="text-[11px] text-slate-600 dark:text-slate-300">
                      {activeGateway.provider_label}
                    </span>
                  )}
                </div>
                {qrLoading ? (
                  <div className="flex flex-col items-center gap-2 py-6">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-sky-500"></div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{t("sales.momo.qr.loading")}</p>
                  </div>
                ) : qrDataUrl ? (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={qrDataUrl}
                      alt="Payment QR code"
                      className="h-48 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2"
                    />
                    <p className="text-center text-xs text-slate-600 dark:text-slate-300">{t("sales.momo.qr.scan")}</p>
                  </div>
                ) : (
                  <p className="py-2 text-center text-xs text-slate-600 dark:text-slate-300">
                    {qrReason || qrError || t("sales.momo.qr.unavailable")}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                <span className="text-[11px] uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  {t("sales.momo.or")}
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300">{t("sales.momo.prompt")}</p>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1.5">{t("sales.momo.phone")}</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t("sales.momo.phone.ph")}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 outline-none"
                />
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{t("sales.momo.phone.help")}</p>
                {phoneDigits.length >= 9 && (
                  <p
                    className={`mt-1.5 text-xs font-semibold ${
                      operator
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-amber-700 dark:text-amber-400"
                    }`}
                  >
                    {operator ? `${operator} ${t("sales.momo.detected")}` : t("sales.momo.operatorunknown")}
                  </p>
                )}
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-4 py-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">{t("sales.momo.amount")}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{total.toLocaleString("en-US")} XAF</span>
                </div>
                {activeGateway && (
                  <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                    {activeGateway.provider_label} • {activeGateway.environment}
                  </div>
                )}
              </div>
              {error && <p className="text-sm text-rose-700 dark:text-rose-400">{error}</p>}
              <button
                onClick={() => void initiate()}
                className="w-full rounded-2xl bg-indigo-600 dark:bg-sky-700 py-3 text-sm font-bold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-all"
              >
                {t("sales.momo.pay")}
              </button>
            </>
          )}
          {(phase === "pending" || phase === "polling") && (
            <div className="space-y-3 text-center py-4">
              <div className="h-10 w-10 mx-auto animate-spin rounded-full border-4 border-slate-200 border-t-sky-500"></div>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {phase === "pending" ? t("sales.momo.sending") : t("sales.momo.checking")}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">{t("sales.momo.waiting")}</p>
              {attempt > 1 && <p className="text-xs text-slate-600 dark:text-slate-300">Attempt {attempt} of {maxAttempts}</p>}
            </div>
          )}
          {phase === "manual" && (
            <div className="space-y-3">
              <p className="text-sm text-slate-700 dark:text-slate-300">{t("sales.momo.manual")}</p>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
                <div>{activeGateway?.bank_name || ""}</div>
                <div className="font-mono">{activeGateway?.bank_account_number || ""}</div>
                <div className="mt-2 font-semibold">{total.toLocaleString("en-US")} XAF</div>
              </div>
              <button
                onClick={() => void confirmManual()}
                className="w-full rounded-2xl bg-emerald-700 py-3 text-sm font-bold text-white hover:bg-emerald-800 active:scale-95 transition-all"
              >
                {t("sales.momo.confirm.received")}
              </button>
              <button onClick={onClose} className="w-full text-sm text-slate-600 dark:text-slate-300">
                {t("sales.momo.cancelled")}
              </button>
            </div>
          )}
          {phase === "success" && (
            <div className="space-y-3 text-center py-4">
              <div className="text-4xl">✓</div>
              <p className="text-base font-semibold text-emerald-700 dark:text-emerald-400">{t("sales.momo.success")}</p>
              <p className="text-sm text-slate-700 dark:text-slate-300">{t("sales.momo.success.desc")}</p>
            </div>
          )}
          {phase === "failed" && (
            <div className="space-y-3">
              <p className="text-base font-semibold text-rose-700 dark:text-rose-400">{t("sales.momo.failed")}</p>
              {error && <p className="text-sm text-slate-700 dark:text-slate-300">{error}</p>}
              {attempt < maxAttempts && paymentId && (
                <button onClick={() => void retry()} className="w-full rounded-2xl bg-indigo-600 dark:bg-sky-700 py-3 text-sm font-bold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-all">
                  {t("sales.momo.retry")}
                </button>
              )}
              <button onClick={onClose} className="w-full text-sm text-slate-600 dark:text-slate-300">
                {t("sales.momo.dismiss")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
