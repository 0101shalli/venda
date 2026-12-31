import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import { barcodeFormat } from "../utils/barcode";
import { printReceipt } from "../utils/receipt";
import { escapeHtml, getLang } from "../utils/locale";
import translations from "../i18n/translations";

export function getT(): (key: string) => string {
  const lang = getLang();
  return (key: string) => translations[lang]?.[key] ?? translations.en[key] ?? key;
}

export type StoreCredit = {
  id: number;
  credit_code: string;
  product_id: number;
  product_barcode: string;
  product_name: string;
  sale_id: number | null;
  sale_invoice?: string | null;
  sale_item_id?: number | null;
  quantity: number;
  unit_price: number;
  discount_percentage: number;
  amount: number;
  client_name: string;
  client_age?: string | null;
  client_address?: string | null;
  expiry_date?: string | null;
  status: "unclaimed" | "unavailable" | "claimed" | "cancelled";
  claimed_amount: number | null;
  claimed_at?: string | null;
  cancelled_at?: string | null;
  created_at: string;
};

export function CreditBarcode({ value, label }: { value: string; label?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, value, {
        format: barcodeFormat(value),
        width: 1.6,
        height: 42,
        displayValue: false,
        background: "#FFFFFF",
        lineColor: "#000000",
      });
    } catch (err) {
      console.error("JsBarcode error:", err);
    }
  }, [value]);
  return (
    <div className="flex flex-col items-center gap-1">
      <svg ref={ref} />
      {label && <span className="font-mono text-[10px] text-slate-700 dark:text-slate-300">{label}</span>}
    </div>
  );
}

export type StoreBranding = {
  storeName: string;
  storeDescription: string;
  storeIdNumber: string;
  storeLogo: string;
  storeContact1: string;
  storeContact2: string;
  storeEmail: string;
  storeWebsite: string;
  storeLocation: string;
};

export const DEFAULT_BRANDING: StoreBranding = {
  storeName: "",
  storeDescription: "",
  storeIdNumber: "",
  storeLogo: "",
  storeContact1: "",
  storeContact2: "",
  storeEmail: "",
  storeWebsite: "",
  storeLocation: "",
};

export async function fetchStoreBranding(): Promise<StoreBranding> {
  const branding: StoreBranding = { ...DEFAULT_BRANDING, storeName: getT()("settings.defaultstore") };
  try {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const data = await res.json();
      if (data.store_name && data.store_name.trim()) branding.storeName = data.store_name.trim();
      branding.storeDescription = data.store_description || "";
      branding.storeIdNumber = data.store_id_number || "";
      branding.storeLogo = data.store_logo || "";
      branding.storeContact1 = data.store_contact1 || "";
      branding.storeContact2 = data.store_contact2 || "";
      branding.storeEmail = data.store_email || "";
      branding.storeWebsite = data.store_website || "";
      branding.storeLocation = data.store_location || "";
    }
  } catch {
    // fall back to default branding
  }
  return branding;
}

export function printBrandingHeaderHtml(storeLogo: string): string {
  return storeLogo
    ? `<img src="${storeLogo}" alt="logo" style="max-height:44px;max-width:110px;object-fit:contain;display:block;margin-bottom:6px;" />`
    : "";
}

/** What goes directly under the shop name on every document. */
export function brandingIdentityLines(b: Pick<StoreBranding, "storeDescription" | "storeIdNumber">): string[] {
  const lines: string[] = [];
  if (b.storeDescription) lines.push(b.storeDescription);
  if (b.storeIdNumber) lines.push(`${getT()("print.idnumber")}: ${b.storeIdNumber}`);
  return lines;
}

export const brandingIdentityHtml = (b: StoreBranding): string =>
  brandingIdentityLines(b)
    .map((line) => `<div style="font-size:11px;color:#475569;">${escapeHtml(line)}</div>`)
    .join("");

export function brandingContactLines(b: StoreBranding): string[] {
  const lines: string[] = [];
  if (b.storeContact1) lines.push(b.storeContact1);
  if (b.storeContact2) lines.push(b.storeContact2);
  if (b.storeEmail) lines.push(b.storeEmail);
  if (b.storeWebsite) lines.push(b.storeWebsite);
  if (b.storeLocation) lines.push(b.storeLocation);
  return lines;
}

/** Footer contact block for print windows. Empty when no contact info set. */
export function printBrandingFooterHtml(b: StoreBranding): string {
  const lines = brandingContactLines(b);
  if (!lines.length) return "";
  return `<div style="border-top:1px solid #cbd5e1;margin-top:12px;padding-top:8px;font-size:9px;color:#64748b;text-align:center;line-height:1.6;">${lines.join(" · ")}</div>`;
}

export const CREDIT_STATUS_LABEL: Record<StoreCredit["status"], string> = {
  unclaimed: "UNCLAIMED",
  unavailable: "UNAVAILABLE",
  claimed: "CLAIMED",
  cancelled: "CANCELLED",
};

export async function printCreditCard(credit: StoreCredit, amountText: string): Promise<{ success: boolean; message: string }> {
  const t = getT();
  const info: [string, string][] = [
    [t("credits.client"), credit.client_name],
    [t("credits.address"), credit.client_address || "-"],
    [t("credits.product"), credit.product_name],
    [t("credits.status"), t(`credits.status.${credit.status}`)],
  ];
  if (credit.expiry_date) info.push([t("credits.expires"), credit.expiry_date]);
  try {
    await printReceipt({
      title: t("credits.title"),
      invoice: credit.sale_invoice || undefined,
      info,
      totals: [[t("credits.value"), amountText]],
      barcode: credit.credit_code,
      footer: t("credits.present"),
      store_footer: false, // "not returnable" would contradict a store credit
    });
    return { success: true, message: t("sales.receiptprinted") };
  } catch (err: any) {
    return { success: false, message: `${t("sales.receiptnotprinted")}: ${err.message}` };
  }
}
