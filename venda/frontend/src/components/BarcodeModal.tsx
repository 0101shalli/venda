import { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import { Product } from "./ProductModal";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";
import { barcodeFormat } from "../utils/barcode";
import { printLabels } from "../utils/receipt";

type BarcodeModalProps = {
  isOpen: boolean;
  product: Product | null;
  onClose: () => void;
};

export default function BarcodeModal({ isOpen, product, onClose }: BarcodeModalProps) {
  const { formatPrice } = useCurrency();
  const { t } = useLanguage();
  const barcodeRef = useRef<SVGSVGElement | null>(null);
  const [copies, setCopies] = useState(1);
  const [printing, setPrinting] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setCopies(1);
    setNotice(null);
  }, [isOpen, product]);

  useEffect(() => {
    if (isOpen && product && barcodeRef.current) {
      try {
        JsBarcode(barcodeRef.current, product.barcode, {
          format: barcodeFormat(product.barcode),
          width: 2,
          height: 60,
          displayValue: false, // We render the readable code text separately
          background: "transparent",
          lineColor: "#000000" // Always black on white background card
        });
      } catch (err) {
        console.error("JsBarcode preview error:", err);
      }
    }
  }, [isOpen, product]);

  if (!isOpen || !product) return null;

  const handlePrint = async () => {
    if (product.id == null) return;
    setPrinting(true);
    setNotice(null);
    try {
      await printLabels([{ product_id: product.id, copies }]);
      setNotice({ ok: true, text: `${copies} ${t("printlabels.printed")}` });
    } catch (err: any) {
      setNotice({ ok: false, text: `${t("printlabels.notprinted")}: ${err.message}` });
    } finally {
      setPrinting(false);
    }
  };

  const handleDownload = () => {
    const canvas = document.createElement("canvas");
    try {
      JsBarcode(canvas, product.barcode, {
        format: barcodeFormat(product.barcode),
        width: 3,
        height: 100,
        displayValue: true,
        fontSize: 16,
        background: "#FFFFFF",
        lineColor: "#000000"
      });
      
      const url = canvas.toDataURL("image/png");
      const element = document.createElement("a");
      element.setAttribute("href", url);
      element.setAttribute("download", `barcode-${product.barcode}-${product.name}.png`);
      element.style.display = "none";
      document.body.appendChild(element);
      element.click();
      document.body.removeChild(element);
    } catch (err) {
      console.error("JsBarcode download error:", err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t("barcode.title")}</h2>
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

        {/* Barcode Preview (Always white card style for hardware compatibility scanner contrast) */}
        <div className="bg-white rounded-xl border border-slate-200 dark:border-slate-800 p-8 mb-6 text-center shadow-inner">
          <div className="text-slate-600 text-xs font-semibold uppercase tracking-wide mb-2">
            {product.category}
          </div>
          <div className="text-lg font-bold text-slate-900 mb-4">
            {product.name}
          </div>
          <div className="flex justify-center my-4 p-2 bg-white">
            <svg ref={barcodeRef} className="mx-auto" />
          </div>
          <div className="text-sm font-mono text-slate-700 mb-2">
            {product.barcode}
          </div>
          <div className="text-2xl font-black text-sky-700 dark:text-sky-400">
            {formatPrice(product.selling_price)}
          </div>
        </div>

        <label className="mb-4 flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-300">
          {t("printlabels.copies")}
          <input
            type="number"
            min={1}
            max={300}
            value={copies}
            onChange={(e) => setCopies(Math.min(300, Math.max(1, parseInt(e.target.value) || 1)))}
            className="w-24 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500 dark:focus:border-sky-400"
          />
        </label>
        {notice && (
          <p role="status" className={`mb-4 text-sm font-medium ${notice.ok ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
            {notice.text}
          </p>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={handlePrint}
            disabled={printing}
            className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-indigo-600 dark:bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4" />
            </svg>
            {printing ? t("orders.printing") : t("printlabels.printpos")}
          </button>
          <button
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-2 rounded-lg border-2 border-indigo-600 dark:border-sky-500 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-indigo-600 dark:text-sky-400 hover:bg-indigo-50 dark:hover:bg-slate-700 active:scale-95 transition-transform"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {t("barcode.downloadLabel")}
          </button>
        </div>
      </div>
    </div>
  );
}
