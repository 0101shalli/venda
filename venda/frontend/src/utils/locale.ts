/** Dates and numbers in the language Venda is set to, not the browser's own. */
export type Lang = "en" | "fr";

export const getLang = (): Lang => (localStorage.getItem("app_lang") === "fr" ? "fr" : "en");

export function appLocale(lang: Lang = getLang()): string {
  if (lang === "fr") return "fr-FR";
  return navigator.language.startsWith("en") ? navigator.language : "en-GB";
}

type DateValue = string | number | Date;

export const formatDateTime = (value: DateValue) => new Date(value).toLocaleString(appLocale()).replace(/\u202f/g, " ");

export const formatDate = (value: DateValue, options?: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleDateString(appLocale(), options);

export const formatNumber = (value: number, options?: Intl.NumberFormatOptions, lang?: Lang) =>
  // French groups digits with a narrow space that the PDF fonts do not have.
  Number(value).toLocaleString(appLocale(lang), options).replace(/\u202f/g, "\u00a0");

export const escapeHtml = (value: string): string =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Payment methods are stored in English. */
export function paymentLabel(t: (key: string) => string, method: string): string {
  const key = `payment.${method.toLowerCase().replace(/\s+/g, "")}`;
  const label = t(key);
  return label === key ? method : label;
}
