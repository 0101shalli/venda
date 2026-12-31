import { useEffect, useState, useRef } from "react";
import JsBarcode from "jsbarcode";
import CameraScanner from "./CameraScanner";
import ScanToast from "./ScanToast";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";
import { useKeyboardScanner } from "../hooks/useKeyboardScanner";
import { generateBarcode, barcodeFormat } from "../utils/barcode";
import { isEmail, isPhone } from "../utils/validation";

export type Product = {
  id?: number;
  barcode: string;
  name: string;
  description: string;
  category: string;
  cost_price: number;
  selling_price: number;
  profit_percentage: number;
  current_stock: number;
  min_stock_level: number;
  reorder_point: number;
  supplier: string;
  supplier_email: string;
  supplier_phone: string;
  warehouse_location: string;
  is_batch_tracked?: boolean;
  batch_id?: number | null;
  batch_number?: string;
  manufacturing_date?: string;
  expiry_date?: string;
  is_expired?: boolean;
  is_soon_expired?: boolean;
  days_to_expiry?: number | null;
  available_stock?: number;
  low_stock_level?: number;
  stock_status?: string;
  needs_restock?: boolean;
  state?: string | null;
  bargain_enabled?: boolean;
  min_selling_price?: number | null;
  bargain_steps?: string;
  refundable?: boolean;
  credit_discount_percentage?: number | null;
  credit_duration_days?: number | null;
  bulk_enabled?: boolean;
  bulk_quantity?: number | null;
  bulk_price?: number | null;
};

type ProductModalProps = {
  isOpen: boolean;
  isEditMode: boolean;
  product?: Product;
  onClose: () => void;
  onSave: (product: Product) => Promise<void>;
  categories?: string[];
};

const DEFAULT_CATEGORIES = ["General", "Electronics", "Logistics", "Apparel", "Food & Beverage", "Hardware"];

const EMPTY_FORM: Product = {
  barcode: "",
  name: "",
  description: "",
  category: "General",
  cost_price: 0,
  selling_price: 0,
  profit_percentage: 0,
  current_stock: 0,
  min_stock_level: 0,
  reorder_point: 0,
  supplier: "",
  supplier_email: "",
  supplier_phone: "",
  warehouse_location: "",
  is_batch_tracked: false,
  batch_number: "",
  manufacturing_date: "",
  expiry_date: "",
  bargain_enabled: false,
  min_selling_price: null,
  bargain_steps: "",
  refundable: false,
  credit_discount_percentage: 0,
  credit_duration_days: 0,
  bulk_enabled: false,
  bulk_quantity: 0,
  bulk_price: 0,
};

/** Markup on cost, matching the server. */
const profitFrom = (cost: number, selling: number) =>
  cost > 0 ? parseFloat((((selling - cost) / cost) * 100).toFixed(2)) : 0;

export default function ProductModal({ isOpen, isEditMode, product, onClose, onSave, categories = DEFAULT_CATEGORIES }: ProductModalProps) {
  const { currencySymbol, formatPrice } = useCurrency();
  const { t } = useLanguage();
  const [formData, setFormData] = useState<Product>(EMPTY_FORM);
  const [systemBargainEnabled, setSystemBargainEnabled] = useState(false);
  const [systemRefundEnabled, setSystemRefundEnabled] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [minPriceError, setMinPriceError] = useState<string | null>(null);
  const [minPriceInput, setMinPriceInput] = useState<string>("");
  const [bargainStepInput, setBargainStepInput] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanFlash, setScanFlash] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  // Which field the user set last, so a new cost price updates the other one.
  const priceDriver = useRef<"selling" | "profit">("selling");
  const barcodePreviewRef = useRef<SVGSVGElement | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);

  const captureBarcode = (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setFormData((prev) => ({ ...prev, barcode: trimmed }));
    setScannerOpen(false);
    setScanFlash(true);
    setToast({ type: "success", message: t("product.barcodeCaptured") });
    window.setTimeout(() => setScanFlash(false), 2000);
  };

  useKeyboardScanner({
    enabled: isOpen,
    captureRef: barcodeInputRef,
    onBarcode: captureBarcode,
    onNoBarcode: () => setToast({ type: "error", message: t("product.noBarcode") }),
  });

  useEffect(() => {
    if (isOpen && formData.barcode && barcodePreviewRef.current) {
      try {
        JsBarcode(barcodePreviewRef.current, formData.barcode, {
          format: barcodeFormat(formData.barcode),
          width: 1.8,
          height: 40,
          displayValue: true,
          fontSize: 12,
          background: "#FFFFFF",
          lineColor: "#000000"
        });
      } catch (err) {
        console.error("JsBarcode edit preview error:", err);
      }
    }
  }, [isOpen, formData.barcode]);

  useEffect(() => {
    if (isEditMode && product) {
      const merged = { ...EMPTY_FORM, ...product } as Product;
      if (Array.isArray(merged.bargain_steps)) {
        merged.bargain_steps = (merged.bargain_steps as unknown as number[]).join(",");
      }
      setFormData(merged);
      setBargainStepInput(merged.bargain_steps || "");
    } else {
      setFormData({ ...EMPTY_FORM, barcode: generateBarcode() });
      setBargainStepInput("");
    }
    priceDriver.current = "selling";
    setErrors({});
    setMinPriceError(null);
    setMinPriceInput(
      isEditMode && product && product.min_selling_price != null ? String(product.min_selling_price) : ""
    );
  }, [isOpen, isEditMode, product]);

  useEffect(() => {
    if (!isOpen) return;
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        setSystemBargainEnabled(data.bargain_enabled === "true");
        setSystemRefundEnabled(data.refund_feature_enabled === "true");
      })
      .catch(() => {
        setSystemBargainEnabled(false);
        setSystemRefundEnabled(false);
      });
  }, [isOpen]);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.barcode.trim()) newErrors.barcode = t("product.errBarcodeRequired");
    if (!formData.name.trim()) newErrors.name = t("product.errNameRequired");
    if (formData.cost_price < 0) newErrors.cost_price = t("product.errCostPositive");
    if (formData.selling_price < 0) newErrors.selling_price = t("product.errSellingPositive");
    for (const field of ["current_stock", "min_stock_level", "reorder_point"] as const) {
      if (formData[field] < 0) newErrors[field] = t("validation.notnegative");
    }
    if (formData.selling_price <= formData.cost_price) {
      newErrors.selling_price = t("product.errSellingGreater");
    }
    if (
      formData.bargain_enabled &&
      formData.min_selling_price != null &&
      formData.min_selling_price < formData.cost_price
    ) {
      newErrors.min_selling_price = t("product.errMinPrice");
    }
    if (formData.bargain_enabled) {
      const stepValue = parseFloat(formData.bargain_steps || "");
      if (Number.isFinite(stepValue) && stepValue > Math.max(0, formData.selling_price - formData.cost_price)) {
        newErrors.bargain_steps = t("product.errBargainStepMax");
      }
    }
    if (!isEmail(formData.supplier_email)) newErrors.supplier_email = t("validation.email");
    if (!isPhone(formData.supplier_phone)) newErrors.supplier_phone = t("validation.phone");
    if (
      formData.is_batch_tracked && formData.manufacturing_date && formData.expiry_date &&
      formData.expiry_date < formData.manufacturing_date
    ) {
      newErrors.expiry_date = t("validation.expirybefore");
    }
    if (formData.bulk_enabled && !((formData.bulk_quantity ?? 0) > 1 && (formData.bulk_price ?? 0) > 0)) {
      newErrors.bulk_price = t("validation.bulk");
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSaving(true);
    try {
      await onSave(formData);
      onClose();
    } catch {
      // onSave has already shown the reason; keep the form open to correct it.
    } finally {
      setIsSaving(false);
    }
  };

  const clampBargainStep = (form: Product) => {
    const margin = Math.max(0, form.selling_price - form.cost_price);
    const value = parseFloat(form.bargain_steps || "");
    if (Number.isNaN(value)) return form;
    const clamped = Math.min(value, margin);
    const updated = { ...form };
    updated.bargain_steps = clamped <= 0 ? "" : String(clamped);
    return updated;
  };

  const handleCostPriceChange = (value: number) => {
    const newCost = value;
    let newFormData = { ...formData, cost_price: newCost };
    if (priceDriver.current === "profit") {
      newFormData.selling_price = parseFloat((newCost * (1 + newFormData.profit_percentage / 100)).toFixed(2));
    } else {
      newFormData.profit_percentage = profitFrom(newCost, newFormData.selling_price);
    }
    if (newFormData.min_selling_price != null && newFormData.min_selling_price < newCost) {
      newFormData.min_selling_price = newCost;
      setMinPriceInput(String(newCost));
      setMinPriceError(null);
    }
    newFormData = clampBargainStep(newFormData);
    setBargainStepInput(newFormData.bargain_steps || "");
    setFormData(newFormData);
  };

  const handleProfitPercentageChange = (value: number) => {
    const newProfit = value;
    priceDriver.current = "profit";
    let newFormData = { ...formData, profit_percentage: newProfit };
    if (newFormData.cost_price > 0) {
      newFormData.selling_price = parseFloat((newFormData.cost_price * (1 + newProfit / 100)).toFixed(2));
    }
    newFormData = clampBargainStep(newFormData);
    setBargainStepInput(newFormData.bargain_steps || "");
    setFormData(newFormData);
  };

  const handleScanBarcode = (code: string) => {
    captureBarcode(code);
  };

  const handleManualBarcodeChange = (value: string) => {
    setFormData({ ...formData, barcode: value });
  };

  const generateBatchNumber = async () => {
    try {
      const response = await fetch("/api/inventory/generate-batch-number");
      if (response.ok) {
        const data = await response.json();
        setFormData((prev) => ({ ...prev, batch_number: data.batch_number }));
      }
    } catch (err) {
      console.error("Failed to generate batch number:", err);
    }
  };

  const handleToggleBatchTracking = (enable: boolean) => {
    if (enable) {
      setFormData((prev) => ({ ...prev, is_batch_tracked: true }));
      generateBatchNumber();
    } else {
      setFormData({
        ...formData,
        is_batch_tracked: false,
        batch_number: "",
        manufacturing_date: "",
        expiry_date: "",
        state: null,
      });
    }
  };

  const handleBargainStepChange = (raw: string) => {
    const clean = raw.replace(/[^0-9.]/g, "");
    const dotIndex = clean.indexOf(".");
    const sanitized = dotIndex >= 0
      ? clean.slice(0, dotIndex + 1) + clean.slice(dotIndex + 1).replace(/\./g, "")
      : clean;
    setBargainStepInput(sanitized);
    if (sanitized === "") {
      setFormData({ ...formData, bargain_steps: "" });
      return;
    }
    const value = parseFloat(sanitized);
    if (!Number.isFinite(value)) return;
    const margin = Math.max(0, formData.selling_price - formData.cost_price);
    const clamped = Math.min(value, margin);
    setFormData({ ...formData, bargain_steps: String(clamped) });
    if (clamped !== value) {
      setBargainStepInput(String(clamped));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl shadow-xl">
        {/* Header */}
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isEditMode ? t("product.editTitle") : t("product.addTitle")}
          </h2>
          <button
            onClick={onClose}
            type="button"
            className="text-slate-600 dark:text-slate-300 hover:text-slate-700 dark:hover:text-slate-300"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} noValidate className="space-y-6 px-6 py-4">
          {/* Primary Details */}
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">{t("product.primaryDetails")}</h3>
            <div className="space-y-4">
              <div>
                <label htmlFor="barcode" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.barcode")}
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="barcode"
                    ref={barcodeInputRef}
                    type="text"
                    value={formData.barcode}
                    onChange={(e) => handleManualBarcodeChange(e.target.value)}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder-slate-500 focus:ring-1 dark:text-white dark:placeholder-slate-400 ${
                      scanFlash
                        ? "border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200 dark:border-emerald-500 dark:bg-emerald-900/20 dark:ring-emerald-900"
                        : errors.barcode
                        ? "border-red-500 dark:border-red-600"
                        : "border-slate-300 bg-white focus:border-indigo-500 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:focus:border-sky-400 dark:focus:ring-sky-900"
                    }`}
                    placeholder={t("product.scanOrTypeBarcode")}
                  />
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition-all hover:bg-indigo-100 active:scale-95 dark:border-sky-700 dark:bg-sky-900/30 dark:text-sky-400 dark:hover:bg-sky-900/50"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.069A1 1 0 0121 8.882V15.118a1 1 0 01-1.447.894L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" />
                    </svg>
                    {t("product.scan")}
                  </button>
                  {!isEditMode && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, barcode: generateBarcode() })}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-all hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      title={t("product.generateNewBarcode")}
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                    </button>
                  )}
                </div>
                {errors.barcode && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.barcode}</p>}
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {scanFlash
                    ? t("product.scannedSuccess")
                    : isEditMode
                    ? t("product.productBarcode")
                    : t("product.scanHint")}
                </p>
                {formData.barcode && (
                  <div className="mt-3 flex justify-center rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <svg ref={barcodePreviewRef} />
                  </div>
                )}
              </div>

              <CameraScanner
                isOpen={scannerOpen}
                onScan={handleScanBarcode}
                onClose={() => setScannerOpen(false)}
                onError={(msg) => setToast({ type: "error", message: msg })}
                title={t("product.scanFromProduct")}
              />

              <div>
                <label htmlFor="name" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.productName")} <span className="text-red-700 dark:text-red-400">*</span>
                </label>
                <input
                  id="name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className={`mt-1 block w-full rounded-lg border ${
                    errors.name ? "border-red-500 dark:border-red-600" : "border-slate-300 dark:border-slate-600"
                  } bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900`}
                  placeholder={t("product.productNamePlaceholder")}
                />
                {errors.name && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.name}</p>}
              </div>

              <div>
                <label htmlFor="description" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("common.description")}
                </label>
                <textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                  placeholder={t("product.descriptionPlaceholder")}
                />
              </div>

              <div>
                <label htmlFor="category" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.category")}
                </label>
                <select
                  id="category"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                >
                  {categories.filter(c => c !== "All").map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Inventory Rules */}
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">{t("product.inventoryRules")}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="current_stock" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.currentStock")}
                </label>
                <input
                  id="current_stock"
                  type="number"
                  value={formData.current_stock}
                  onChange={(e) => setFormData({ ...formData, current_stock: parseInt(e.target.value) || 0 })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                  min="0"
                />
                {errors.current_stock && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.current_stock}</p>}
              </div>

              <div>
                <label htmlFor="min_stock_level" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.minStockLevel")}
                </label>
                <input
                  id="min_stock_level"
                  type="number"
                  value={formData.min_stock_level}
                  onChange={(e) => setFormData({ ...formData, min_stock_level: parseInt(e.target.value) || 0 })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                  min="0"
                />
                {errors.min_stock_level && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.min_stock_level}</p>}
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t("product.minstockhint")}</p>
              </div>

              <div>
                <label htmlFor="reorder_point" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.reorderPoint")}
                </label>
                <input
                  id="reorder_point"
                  type="number"
                  value={formData.reorder_point}
                  onChange={(e) => setFormData({ ...formData, reorder_point: parseInt(e.target.value) || 0 })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                  min="0"
                />
                {errors.reorder_point && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.reorder_point}</p>}
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t("product.reorderhint")}</p>
              </div>
            </div>
          </div>

          {/* Batch Tracking */}
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">{t("product.batchTracking")}</h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("product.batchTracking")}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {formData.is_batch_tracked
                      ? t("product.trackedByBatches")
                      : t("product.trackByBatchesHint")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleBatchTracking(!formData.is_batch_tracked)}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all active:scale-95 ${
                    formData.is_batch_tracked
                      ? "bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                      : "bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-sky-700 dark:hover:bg-sky-800"
                  }`}
                >
                  {formData.is_batch_tracked ? t("product.disableBatchTracking") : t("product.enableBatchTracking")}
                </button>
              </div>

              {formData.is_batch_tracked && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label htmlFor="batch_number" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {t("product.batchNumber")}
                    </label>
                    <div className="mt-1 flex gap-2">
                      <input
                        id="batch_number"
                        type="text"
                        value={formData.batch_number || ""}
                        onChange={(e) => setFormData({ ...formData, batch_number: e.target.value })}
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                        placeholder={t("product.batchNumberPlaceholder")}
                      />
                      <button
                        type="button"
                        onClick={generateBatchNumber}
                        className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 transition-transform"
                        title={t("product.generateNewBatchNumber")}
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {t("product.batchNumberHint")}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="manufacturing_date" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {t("product.manufacturingDate")}
                    </label>
                    <input
                      id="manufacturing_date"
                      type="date"
                      value={formData.manufacturing_date || ""}
                      onChange={(e) => setFormData({ ...formData, manufacturing_date: e.target.value })}
                      className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="expiry_date" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {t("product.expiryDate")}
                    </label>
                    <input
                      id="expiry_date"
                      type="date"
                      value={formData.expiry_date || ""}
                      onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                      className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                    />
                {errors.expiry_date && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.expiry_date}</p>}
                  </div>

                  <div className="col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("product.currentState")}:</span>
                    {formData.state === "expired" || formData.state === "soon_expired" ? (
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        formData.state === "expired"
                          ? "bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400"
                          : "bg-orange-100 dark:bg-orange-950/40 text-orange-700 dark:text-orange-400"
                      }`}>
                        {formData.state === "expired" ? t("product.expired") : t("product.soonExpired")}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-600 dark:text-slate-300">{t("product.noExpiryState")}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Financials */}
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">{t("product.financials")}</h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label htmlFor="cost_price" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.costPrice")} ({currencySymbol}) <span className="text-red-700 dark:text-red-400">*</span>
                </label>
                <input
                  id="cost_price"
                  type="number"
                  step="0.01"
                  value={formData.cost_price}
                  onChange={(e) => handleCostPriceChange(parseFloat(e.target.value) || 0)}
                  className={`mt-1 block w-full rounded-lg border ${
                    errors.cost_price ? "border-red-500 dark:border-red-600" : "border-slate-300 dark:border-slate-600"
                  } bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900`}
                  min="0"
                />
                {errors.cost_price && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.cost_price}</p>}
              </div>

              <div>
                <label htmlFor="profit_percentage" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.profitPct")}
                </label>
                <input
                  id="profit_percentage"
                  type="number"
                  step="0.01"
                  value={formData.profit_percentage}
                  onChange={(e) => handleProfitPercentageChange(parseFloat(e.target.value) || 0)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                />
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {t("product.profitperunit")}: {formatPrice(formData.selling_price - formData.cost_price)}
                </p>
              </div>

              <div>
                <label htmlFor="selling_price" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.sellingPrice")} ({currencySymbol}) <span className="text-red-700 dark:text-red-400">*</span>
                </label>
                <input
                  id="selling_price"
                  type="number"
                  step="0.01"
                  value={formData.selling_price}
                  onChange={(e) => {
                    const selling = parseFloat(e.target.value) || 0;
                    priceDriver.current = "selling";
                    const updated = clampBargainStep({
                      ...formData,
                      selling_price: selling,
                      profit_percentage: profitFrom(formData.cost_price, selling),
                    });
                    setBargainStepInput(updated.bargain_steps || "");
                    setFormData(updated);
                  }}
                  className={`mt-1 block w-full rounded-lg border ${
                    errors.selling_price ? "border-red-500 dark:border-red-600" : "border-slate-300 dark:border-slate-600"
                  } bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900`}
                  min="0"
                />
                {errors.selling_price && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.selling_price}</p>}
              </div>
            </div>
          </div>

          {/* Bargain */}
          {systemBargainEnabled && (
            <div>
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">{t("product.bargain")}</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("product.enableBargainForProduct")}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {formData.bargain_enabled
                        ? t("product.bargainEnabledHint")
                        : t("product.bargainDisabledHint")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, bargain_enabled: !formData.bargain_enabled })}
                    className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all active:scale-95 ${
                      formData.bargain_enabled
                        ? "bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                        : "bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-sky-700 dark:hover:bg-sky-800"
                    }`}
                  >
                    {formData.bargain_enabled ? t("product.disableBargain") : t("product.enableBargain")}
                  </button>
                </div>

                {formData.bargain_enabled && (
                  <>
                    <div>
                      <label htmlFor="min_selling_price" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                        {t("product.minSellingPrice")} ({currencySymbol})
                      </label>
                      <input
                        id="min_selling_price"
                        type="text"
                        inputMode="decimal"
                        value={minPriceInput}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9.]/g, "");
                          const dotIndex = raw.indexOf(".");
                          const sanitized = dotIndex >= 0
                            ? raw.slice(0, dotIndex + 1) + raw.slice(dotIndex + 1).replace(/\./g, "")
                            : raw;
                          setMinPriceInput(sanitized);
                          if (sanitized === "") {
                            setFormData({ ...formData, min_selling_price: null });
                            setMinPriceError(null);
                            return;
                          }
                          const value = parseFloat(sanitized);
                          if (!Number.isFinite(value)) {
                            setMinPriceError(t("product.errValidNumber"));
                            return;
                          }
                          if (value < formData.cost_price) {
                            setMinPriceError(
                              `${t("product.errMinPriceLess")} (${formatPrice(formData.cost_price)}).`
                            );
                            return;
                          }
                          setFormData({ ...formData, min_selling_price: value });
                          setMinPriceError(null);
                        }}
                        onBlur={() => {
                          if (minPriceInput === "") {
                            setFormData({ ...formData, min_selling_price: null });
                            setMinPriceError(null);
                            return;
                          }
                          const value = parseFloat(minPriceInput);
                          if (!Number.isFinite(value)) return;
                          if (value < formData.cost_price) {
                            setFormData({ ...formData, min_selling_price: formData.cost_price });
                            setMinPriceInput(String(formData.cost_price));
                            setMinPriceError(null);
                          }
                        }}
                        className={`mt-1 block w-full rounded-lg border px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:ring-1 outline-none ${
                          minPriceError || errors.min_selling_price
                            ? "border-red-500 dark:border-red-600 focus:border-red-500 focus:ring-red-500 dark:focus:ring-red-900"
                            : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-indigo-500 dark:focus:ring-sky-900"
                        }`}
                        placeholder={t("product.minPricePlaceholder")}
                      />
                      {(minPriceError || errors.min_selling_price) && (
                        <p className="mt-1 text-xs text-red-700 dark:text-red-400">
                          {minPriceError || errors.min_selling_price}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {t("product.minPriceHint1")} ({formatPrice(formData.cost_price)}). {t("product.minPriceHint2")} ({formatPrice(formData.selling_price)}).
                      </p>
                    </div>

                    <div>
                      <label htmlFor="bargain_steps" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("product.bargainSteps")} ({currencySymbol})</label>
                      <input
                        id="bargain_steps"
                        type="text"
                        inputMode="decimal"
                        value={bargainStepInput}
                        onChange={(e) => handleBargainStepChange(e.target.value)}
                        className={`mt-1 block w-full rounded-lg border px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:ring-1 outline-none ${
                          errors.bargain_steps
                            ? "border-red-500 dark:border-red-600 focus:border-red-500 focus:ring-red-500 dark:focus:ring-red-900"
                            : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-indigo-500 dark:focus:ring-sky-900"
                        }`}
                        placeholder={t("product.bargainStepPlaceholder")}
                      />
                      {errors.bargain_steps && (
                        <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.bargain_steps}</p>
                      )}
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {t("product.bargainStepsHint")} ({t("product.bargainMaxHint")} {formatPrice(Math.max(0, formData.selling_price - formData.cost_price))}).
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Refund / Store Credit */}
          {systemRefundEnabled && (
            <div>
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">{t("product.refundStoreCredit")}</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("product.refundable")}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {formData.refundable
                        ? t("product.refundableEnabledHint")
                        : t("product.refundableDisabledHint")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, refundable: !formData.refundable })}
                    className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all active:scale-95 ${
                      formData.refundable
                        ? "bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                        : "bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-sky-700 dark:hover:bg-sky-800"
                    }`}
                  >
                    {formData.refundable ? t("product.disableRefunds") : t("product.enableRefunds")}
                  </button>
                </div>

                {formData.refundable && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="credit_discount_percentage" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                        {t("product.creditDiscountPct")}
                      </label>
                      <input
                        id="credit_discount_percentage"
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={formData.credit_discount_percentage ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            credit_discount_percentage: Math.min(100, Math.max(0, e.target.value === "" ? 0 : parseFloat(e.target.value) || 0)),
                          })
                        }
                        className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                      />
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {t("product.creditDiscountHint")}
                      </p>
                    </div>
                    <div>
                      <label htmlFor="credit_duration_days" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                        {t("product.creditDuration")}
                      </label>
                      <input
                        id="credit_duration_days"
                        type="number"
                        min="0"
                        value={formData.credit_duration_days ?? 0}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            credit_duration_days: Math.max(0, e.target.value === "" ? 0 : parseInt(e.target.value) || 0),
                          })
                        }
                        className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                      />
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {t("product.creditDurationHint")}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bulk Price */}
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">{t("product.bulkPrice")}</h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("product.bulkPricing")}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {formData.bulk_enabled
                      ? t("product.bulkEnabledHint")
                      : t("product.bulkDisabledHint")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, bulk_enabled: !formData.bulk_enabled })}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all active:scale-95 ${
                    formData.bulk_enabled
                      ? "bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50"
                      : "bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-sky-700 dark:hover:bg-sky-800"
                  }`}
                >
                  {formData.bulk_enabled ? t("product.disableBulkPrice") : t("product.enableBulkPrice")}
                </button>
              </div>

              {formData.bulk_enabled && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="bulk_quantity" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {t("product.bulkQuantity")}
                    </label>
                    <input
                      id="bulk_quantity"
                      type="number"
                      min="1"
                      value={formData.bulk_quantity ?? 0}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          bulk_quantity: Math.max(1, e.target.value === "" ? 0 : parseInt(e.target.value) || 0),
                        })
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                    />
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {t("product.bulkQuantityHint")}
                    </p>
                  </div>
                  <div>
                    <label htmlFor="bulk_price" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {t("product.bulkPrice")}
                    </label>
                    <input
                      id="bulk_price"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.bulk_price ?? 0}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          bulk_price: e.target.value === "" ? 0 : parseFloat(e.target.value) || 0,
                        })
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                    />
                {errors.bulk_price && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.bulk_price}</p>}
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {t("product.bulkPriceHint")}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Logistics */}
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">{t("product.logistics")}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="supplier" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.supplier")}
                </label>
                <input
                  id="supplier"
                  type="text"
                  value={formData.supplier}
                  onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                  placeholder={t("product.supplierNamePlaceholder")}
                />
              </div>

              <div>
                <label htmlFor="supplier_email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.supplierEmail")}
                </label>
                <input
                  id="supplier_email"
                  type="email"
                  value={formData.supplier_email}
                  onChange={(e) => setFormData({ ...formData, supplier_email: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                  placeholder="supplier@example.com"
                />
                {errors.supplier_email && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.supplier_email}</p>}
              </div>

              <div>
                <label htmlFor="supplier_phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.supplierPhone")}
                </label>
                <input
                  id="supplier_phone"
                  type="tel"
                  value={formData.supplier_phone}
                  onChange={(e) => setFormData({ ...formData, supplier_phone: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                  placeholder="+1 234 567 890"
                />
                {errors.supplier_phone && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{errors.supplier_phone}</p>}
              </div>

              <div>
                <label htmlFor="warehouse_location" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("product.warehouseLocation")}
                </label>
                <input
                  id="warehouse_location"
                  type="text"
                  value={formData.warehouse_location}
                  onChange={(e) => setFormData({ ...formData, warehouse_location: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900"
                  placeholder="e.g. A-12-03"
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex justify-end gap-3 border-t border-slate-200 dark:border-slate-700 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 transition-transform"
              disabled={isSaving}
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 dark:bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform disabled:opacity-50"
              disabled={isSaving}
            >
              {isSaving ? t("product.saving") : isEditMode ? t("product.updateProduct") : t("product.addProduct")}
            </button>
          </div>
        </form>
      </div>

      {toast && <ScanToast message={toast.message} type={toast.type} onDismiss={() => setToast(null)} />}
    </div>
  );
}
