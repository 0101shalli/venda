export type Receipt = {
  title?: string;
  /** Printed first, and as a QR code. */
  invoice?: string;
  info?: [string, string][];
  items?: { name: string; detail: string; total: string }[];
  /** The first total is printed larger. */
  totals?: [string, string][];
  barcode?: string;
  footer?: string;
  /** False leaves out the footer text of Settings. */
  store_footer?: boolean;
};

async function sendToPrinter(url: string, body: unknown): Promise<void> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(typeof data.detail === "string" ? data.detail : `HTTP ${res.status}`);
  }
}

/** Print on the POS printer chosen in Settings. Throws with a readable reason on failure. */
export const printReceipt = (receipt: Receipt) => sendToPrinter("/api/print/receipt", receipt);

/** Print a test page on the given printer, whether or not it is saved in Settings. */
export const printTestPage = (printerType: string, printerDevice: string) =>
  sendToPrinter("/api/print/test", { printer_type: printerType, printer_device: printerDevice });

/** Print product labels on the POS printer chosen in Settings. */
export const printLabels = (items: { product_id: number; copies: number }[], cutEach = true) =>
  sendToPrinter("/api/print/labels", { items, cut_each: cutEach });
