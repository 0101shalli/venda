import { useEffect, useState } from "react";
import { useTheme } from "../context/ThemeContext";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";
import { downloadFile, getAuth } from "../services/auth";
import MobilePaymentSettings from "../components/MobilePaymentSettings";
import { printTestPage } from "../utils/receipt";
import { firstError, isEmail, isPersonName, isPhone, isSocial, isWebsite, readImage } from "../utils/validation";

function DatabaseTile({
  icon,
  iconBg,
  title,
  subtitle,
  children,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
      <div className="flex items-center gap-3 mb-3">
        <div className={`h-10 w-10 rounded-lg ${iconBg} flex items-center justify-center shrink-0`}>{icon}</div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">{title}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 truncate">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function TileButton({
  className,
  children,
  onClick,
  disabled,
}: {
  className: string;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full rounded-lg px-3 py-2 text-sm font-semibold text-white hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

interface ProfileData {
  id: number;
  username: string;
  role: string;
  full_name: string;
  email: string;
  bio: string;
  profile_image: string;
  social_twitter: string;
  social_facebook: string;
  social_linkedin: string;
  social_instagram: string;
}

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const { formatPrice, refresh: refreshCurrency } = useCurrency();
  const { lang, setLang, t } = useLanguage();
  const auth = getAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [profile, setProfile] = useState<ProfileData>({
    id: 0,
    username: "",
    role: "",
    full_name: "",
    email: "",
    bio: "",
    profile_image: "",
    social_twitter: "",
    social_facebook: "",
    social_linkedin: "",
    social_instagram: "",
  });

  const [receiptPrinting, setReceiptPrinting] = useState(false);
  const [cardDisabled, setCardDisabled] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);

  const [barcodeScannerDisabled, setBarcodeScannerDisabled] = useState(false);

  const [bargainEnabled, setBargainEnabled] = useState(false);

  const [systemLogsEnabled, setSystemLogsEnabled] = useState(true);

  const [refundFeatureEnabled, setRefundFeatureEnabled] = useState(false);

  const [lendingEnabled, setLendingEnabled] = useState(false);

  const [cashTenderingEnabled, setCashTenderingEnabled] = useState(false);

  const [printerType, setPrinterType] = useState("file");
  const [printerDevice, setPrinterDevice] = useState("");
  const [printerSaving, setPrinterSaving] = useState(false);
  const [printers, setPrinters] = useState<{ name: string; is_default: boolean }[]>([]);

  const [storeName, setStoreName] = useState("");
  const [storeDescription, setStoreDescription] = useState("");
  const [storeIdNumber, setStoreIdNumber] = useState("");
  const [storeFooterText, setStoreFooterText] = useState("");
  const [storeLogo, setStoreLogo] = useState("");
  const [storeContact1, setStoreContact1] = useState("");
  const [storeContact2, setStoreContact2] = useState("");
  const [storeEmail, setStoreEmail] = useState("");
  const [storeWebsite, setStoreWebsite] = useState("");
  const [storeLocation, setStoreLocation] = useState("");
  const [storeConfigSaving, setStoreConfigSaving] = useState(false);

  const [defaultProfit, setDefaultProfit] = useState(0);
  const [profitSaving, setProfitSaving] = useState(false);
  const [profitSearchQuery, setProfitSearchQuery] = useState("");
  const [profitSearchResults, setProfitSearchResults] = useState<any[]>([]);
  const [profitSearchLoading, setProfitSearchLoading] = useState(false);
  const [bulkProfit, setBulkProfit] = useState(0);
  const [bulkProfitSaving, setBulkProfitSaving] = useState(false);
  const [profitMessage, setProfitMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [resetBusy, setResetBusy] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!auth?.username) return;
    setLoading(true);
    fetch(`/api/profile?username=${encodeURIComponent(auth.username)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch profile");
        return res.json();
      })
      .then((data) => {
        setProfile({
          id: data.id,
          username: data.username,
          role: data.role,
          full_name: data.full_name || "",
          email: data.email || "",
          bio: data.bio || "",
          profile_image: data.profile_image || "",
          social_twitter: data.social_twitter || "",
          social_facebook: data.social_facebook || "",
          social_linkedin: data.social_linkedin || "",
          social_instagram: data.social_instagram || "",
        });
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        setReceiptPrinting(data.receipt_printing === "true");
        setCardDisabled(data.card_button_disabled === "true");
        setBarcodeScannerDisabled(data.barcode_scanner_disabled === "true");
        setBargainEnabled(data.bargain_enabled === "true");
        setSystemLogsEnabled(data.system_logs_enabled === "true");
        setRefundFeatureEnabled(data.refund_feature_enabled === "true");
        setLendingEnabled(data.lending_enabled === "true");
        setCashTenderingEnabled(data.cash_tendering_enabled === "true");
        // "cups" is the older name of the installed printer option.
        setPrinterType(data.printer_type === "cups" ? "system" : data.printer_type || "system");
        setPrinterDevice(data.printer_device || "");
        setStoreName(data.store_name || "");
        setStoreDescription(data.store_description || "");
        setStoreIdNumber(data.store_id_number || "");
        setStoreFooterText(data.store_footer_text || "");
        setStoreLogo(data.store_logo || "");
        setStoreContact1(data.store_contact1 || "");
        setStoreContact2(data.store_contact2 || "");
        setStoreEmail(data.store_email || "");
        setStoreWebsite(data.store_website || "");
        setStoreLocation(data.store_location || "");
      })
      .catch(() => {});

    fetch("/api/settings/profit-default")
      .then((res) => res.json())
      .then((data) => {
        if (data.value !== undefined) setDefaultProfit(data.value);
        setBulkProfit(data.value || 0);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (auth?.role !== "admin") return;
    fetch("/api/printers")
      .then((res) => res.json())
      .then((data) => setPrinters(data.printers || []))
      .catch(() => {});
  }, []);

  const handleReceiptPrintingToggle = async () => {
    setConfigSaving(true);
    const newValue = !receiptPrinting;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt_printing: String(newValue) }),
      });
      if (!res.ok) throw new Error(t("settings.failedtoupdate"));
      setReceiptPrinting(newValue);
      setSaveMessage({ type: "success", text: t("settings.receiptupdated") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleCardDisabledToggle = async () => {
    setConfigSaving(true);
    const newValue = !cardDisabled;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ card_button_disabled: String(newValue) }),
      });
      if (!res.ok) throw new Error(t("settings.failedtoupdate"));
      setCardDisabled(newValue);
      setSaveMessage({ type: "success", text: t("settings.cardupdated") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleBargainToggle = async () => {
    setConfigSaving(true);
    const newValue = !bargainEnabled;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bargain_enabled: String(newValue) }),
      });
      if (!res.ok) throw new Error(t("settings.failedtoupdate"));
      setBargainEnabled(newValue);
      setSaveMessage({ type: "success", text: t("settings.bargainupdated") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSystemLogsToggle = async () => {
    setConfigSaving(true);
    const newValue = !systemLogsEnabled;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ system_logs_enabled: String(newValue) }),
      });
      if (!res.ok) throw new Error(t("settings.failedtoupdate"));
      setSystemLogsEnabled(newValue);
      setSaveMessage({ type: "success", text: t("settings.syslogsupdated") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleRefundFeatureToggle = async () => {
    setConfigSaving(true);
    const newValue = !refundFeatureEnabled;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refund_feature_enabled: String(newValue) }),
      });
      if (!res.ok) throw new Error(t("settings.failedtoupdate"));
      setRefundFeatureEnabled(newValue);
      setSaveMessage({ type: "success", text: t("settings.refundupdated") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleLendingToggle = async () => {
    setConfigSaving(true);
    const newValue = !lendingEnabled;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lending_enabled: String(newValue) }),
      });
      if (!res.ok) throw new Error(t("settings.failedtoupdate"));
      setLendingEnabled(newValue);
      setSaveMessage({ type: "success", text: t("settings.lendingupdated") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleCashTenderingToggle = async () => {
    setConfigSaving(true);
    const newValue = !cashTenderingEnabled;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cash_tendering_enabled: String(newValue) }),
      });
      if (!res.ok) throw new Error(t("settings.failedtoupdate"));
      setCashTenderingEnabled(newValue);
      setSaveMessage({ type: "success", text: t("settings.cashtenderingupdated") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleDefaultProfitSave = async () => {
    setProfitSaving(true);
    try {
      const res = await fetch("/api/settings/profit-default", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: defaultProfit }),
      });
      if (!res.ok) throw new Error(t("settings.failedtodefaultprofit"));
      setSaveMessage({ type: "success", text: t("settings.defaultprofitsaved") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setProfitSaving(false);
    }
  };

  const handleProfitSearch = async () => {
    setProfitSearchLoading(true);
    try {
      const res = await fetch(`/api/products/search-profit?q=${encodeURIComponent(profitSearchQuery)}`);
      if (!res.ok) throw new Error(t("settings.failedtofindproducts"));
      const data = await res.json();
      setProfitSearchResults(data);
    } catch (err: any) {
      setProfitMessage({ type: "error", text: err.message });
    } finally {
      setProfitSearchLoading(false);
    }
  };

  const handleIndividualProfitUpdate = async (productId: number, newProfit: number) => {
    try {
      const res = await fetch(`/api/products/${productId}/profit`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profit_percentage: newProfit }),
      });
      if (!res.ok) throw new Error(t("settings.failedtoupdateprofit"));
      const updated = await res.json();
      setProfitSearchResults((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, profit_percentage: updated.profit_percentage, selling_price: updated.selling_price }
            : p
        )
      );
      setProfitMessage({ type: "success", text: `${t("settings.updated")} ${updated.name}` });
      setTimeout(() => setProfitMessage(null), 2000);
    } catch (err: any) {
      setProfitMessage({ type: "error", text: err.message });
    }
  };

  const handleBulkProfitUpdate = async () => {
    setBulkProfitSaving(true);
    try {
      const res = await fetch("/api/products/bulk-profit", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profit_percentage: bulkProfit }),
      });
      if (!res.ok) throw new Error(t("settings.failedbulkupdate"));
      const data = await res.json();
      setProfitMessage({ type: "success", text: data.message });
      setTimeout(() => setProfitMessage(null), 3000);
      if (profitSearchQuery) handleProfitSearch();
    } catch (err: any) {
      setProfitMessage({ type: "error", text: err.message });
    } finally {
      setBulkProfitSaving(false);
    }
  };

  const [printerTest, setPrinterTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [printerTesting, setPrinterTesting] = useState(false);

  // Tests the printer chosen on screen, saved or not.
  const handlePrinterTest = async () => {
    setPrinterTesting(true);
    setPrinterTest(null);
    try {
      await printTestPage(printerType, printerDevice);
      setPrinterTest({ ok: true, text: t("settings.testprint.ok") });
    } catch (err: any) {
      setPrinterTest({ ok: false, text: `${t("settings.testprint.failed")}: ${err.message}` });
    } finally {
      setPrinterTesting(false);
    }
  };

  const handleDownload = (path: string, filename: string) =>
    downloadFile(`/api/admin/${path}`, filename).catch((err) => alert(err.message));

  const handleReset = async (kind: "db" | "products" | "sales") => {
    const confirmMessages: Record<string, string> = {
      db: t("settings.confirmreset.db"),
      products: t("settings.confirmreset.products"),
      sales: t("settings.confirmreset.sales"),
    };
    if (!window.confirm(confirmMessages[kind])) return;
    setResetBusy(kind);
    setResetMessage(null);
    try {
      const res = await fetch(`/api/admin/reset-${kind}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || t("settings.resetfailed"));
      setResetMessage({ type: "success", text: data.message || t("settings.resetcomplete") });
      setTimeout(() => setResetMessage(null), 5000);
    } catch (err: any) {
      setResetMessage({ type: "error", text: err.message });
    } finally {
      setResetBusy(null);
    }
  };

  const handleImport = async (kind: "products" | "sales", file: File) => {
    const label = kind === "products" ? t("settings.products") : t("settings.sales");
    const confirmMsg =
      kind === "products" ? t("settings.importconfirm.products") : t("settings.importconfirm.sales");
    if (!window.confirm(confirmMsg)) {
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch(`/api/admin/import-${kind}`, { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || t("settings.importfailed"));
      alert(`${t("settings.imported")} ${data.created} ${label}, ${t("settings.skipped")} ${data.skipped} ${t("settings.existing")}.${data.items_skipped ? ` ${data.items_skipped} ${t("settings.linesignored")}.` : ""}`);
    } catch (err: any) {
      alert(`${t("settings.importfailed")}: ${err.message}`);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveMessage({ type: "error", text: t("validation.imagetype") });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_SIZE = 256;
        let w = img.width;
        let h = img.height;
        if (w > h) {
          if (w > MAX_SIZE) { h = Math.round((h * MAX_SIZE) / w); w = MAX_SIZE; }
        } else {
          if (h > MAX_SIZE) { w = Math.round((w * MAX_SIZE) / h); h = MAX_SIZE; }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", 0.8);
        setProfile((prev) => ({ ...prev, profile_image: compressed }));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setProfile((prev) => ({ ...prev, profile_image: "" }));
  };

  const handleSave = async () => {
    if (!auth?.username) return;
    const problem = firstError([
      [isPersonName(profile.full_name), "validation.name"],
      [isEmail(profile.email), "validation.email"],
      [[profile.social_twitter, profile.social_facebook, profile.social_linkedin, profile.social_instagram].every(isSocial), "validation.social"],
    ]);
    if (problem) {
      setSaveMessage({ type: "error", text: t(problem) });
      return;
    }
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch(`/api/profile?username=${encodeURIComponent(auth.username)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: profile.full_name || null,
          email: profile.email || null,
          bio: profile.bio || null,
          profile_image: profile.profile_image || null,
          social_twitter: profile.social_twitter || null,
          social_facebook: profile.social_facebook || null,
          social_linkedin: profile.social_linkedin || null,
          social_instagram: profile.social_instagram || null,
        }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || t("settings.failedprofile"));
      }
      setSaveMessage({ type: "success", text: t("settings.profilesaved") });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: any) {
      setSaveMessage({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const canManageSettings = auth?.role === "admin";

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-sm border border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">{t("settings.title")}</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">{t("settings.subtitle")}</p>
      </div>

      {/* Appearance / Theme Toggle */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t("settings.appearance")}</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t("settings.appearance.desc")}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {theme === "light" ? "☀️ " + t("settings.light") : "🌙 " + t("settings.dark")}
            </span>
            <button
              onClick={toggleTheme}
              className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                theme === "dark" ? "bg-sky-500" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                  theme === "dark" ? "translate-x-7" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Language Toggle */}
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.language")}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.language.desc")}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-sm font-medium ${lang === "en" ? "text-sky-700 dark:text-sky-400" : "text-slate-600 dark:text-slate-300"}`}>
                {t("common.language.en")}
              </span>
              <button
                onClick={() => setLang(lang === "en" ? "fr" : "en")}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  lang === "fr" ? "bg-sky-500" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    lang === "fr" ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
              <span className={`text-sm font-medium ${lang === "fr" ? "text-sky-700 dark:text-sky-400" : "text-slate-600 dark:text-slate-300"}`}>
                {t("common.language.fr")}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* System Configuration - admin and manager1 only */}
      {canManageSettings && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">{t("settings.systemconfig")}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{t("settings.systemconfig.desc")}</p>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.receiptprinting")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.receiptprinting.desc")}</p>
              </div>
              <button
                onClick={handleReceiptPrintingToggle}
                disabled={configSaving}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  receiptPrinting ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    receiptPrinting ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.disablecard")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.disablecard.desc")}</p>
              </div>
              <button
                onClick={handleCardDisabledToggle}
                disabled={configSaving}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  cardDisabled ? "bg-rose-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    cardDisabled ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.disablescanner")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.disablescanner.desc")}</p>
              </div>
              <button
                onClick={async () => {
                  setConfigSaving(true);
                  const newValue = !barcodeScannerDisabled;
                  try {
                    const res = await fetch("/api/settings", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ barcode_scanner_disabled: String(newValue) }),
                    });
                    if (!res.ok) throw new Error(t("settings.failedtoupdate"));
                    setBarcodeScannerDisabled(newValue);
                    setSaveMessage({ type: "success", text: t("settings.scannersaved") });
                    setTimeout(() => setSaveMessage(null), 3000);
                  } catch (err: any) {
                    setSaveMessage({ type: "error", text: err.message });
                  } finally {
                    setConfigSaving(false);
                  }
                }}
                disabled={configSaving}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  barcodeScannerDisabled ? "bg-rose-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    barcodeScannerDisabled ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.bargain")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.bargain.desc")}</p>
              </div>
              <button
                onClick={handleBargainToggle}
                disabled={configSaving}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  bargainEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    bargainEnabled ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 mt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.refund")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.refund.desc")}</p>
              </div>
              <button
                onClick={handleRefundFeatureToggle}
                disabled={configSaving}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  refundFeatureEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    refundFeatureEnabled ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 mt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.lending")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.lending.desc")}</p>
              </div>
              <button
                onClick={handleLendingToggle}
                disabled={configSaving}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  lendingEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    lendingEnabled ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 mt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.cashtendering")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.cashtendering.desc")}</p>
              </div>
              <button
                onClick={handleCashTenderingToggle}
                disabled={configSaving}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  cashTenderingEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    cashTenderingEnabled ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 mt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.syslogs")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.syslogs.desc")}</p>
              </div>
              <button
                onClick={handleSystemLogsToggle}
                disabled={configSaving}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                  systemLogsEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    systemLogsEnabled ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Printer Configuration */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 mt-4">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">{t("settings.printerconfig")}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("settings.printertype")}</label>
                <select
                  value={printerType}
                  onChange={(e) => {
                    setPrinterType(e.target.value);
                    setPrinterDevice("");
                  }}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                >
                  <option value="system">{t("settings.printer.system")}</option>
                  <option value="file">{t("settings.printer.file")}</option>
                  <option value="network">{t("settings.printer.network")}</option>
                  <option value="usb">{t("settings.printer.usb")}</option>
                  <option value="serial">{t("settings.printer.serial")}</option>
                  <option value="dummy">{t("settings.printer.dummy")}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("settings.printerdevice")}</label>
                {printerType === "system" ? (
                  <select
                    value={printerDevice}
                    onChange={(e) => setPrinterDevice(e.target.value)}
                    className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 outline-none"
                  >
                    <option value="">{t("settings.printer.default")}</option>
                    {printerDevice && !printers.some((p) => p.name === printerDevice) && (
                      <option value={printerDevice}>{printerDevice} ({t("settings.printer.missing")})</option>
                    )}
                    {printers.map((p) => (
                      <option key={p.name} value={p.name}>{p.name}{p.is_default ? " ★" : ""}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={printerDevice}
                    onChange={(e) => setPrinterDevice(e.target.value)}
                    placeholder={
                      printerType === "network"
                        ? "e.g. 192.168.1.20:9100"
                        : printerType === "usb"
                        ? "e.g. 04b8:0202"
                        : printerType === "serial"
                        ? "e.g. COM3:9600 (Windows) or /dev/ttyUSB0:9600"
                        : "e.g. LPT1 (Windows) or /dev/usb/lp0"
                    }
                    className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                  />
                )}
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {t("settings.printerleaveempty")}
                </p>
              </div>
              <button
                onClick={async () => {
                  setPrinterSaving(true);
                  try {
                    const res = await fetch("/api/settings", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ printer_type: printerType, printer_device: printerDevice }),
                    });
                    if (!res.ok) {
                      const data = await res.json().catch(() => ({}));
                      throw new Error(typeof data.detail === "string" ? data.detail : t("settings.failedprinter"));
                    }
                    setSaveMessage({ type: "success", text: t("settings.printersaved") });
                    setTimeout(() => setSaveMessage(null), 3000);
                  } catch (err: any) {
                    setSaveMessage({ type: "error", text: err.message });
                  } finally {
                    setPrinterSaving(false);
                  }
                }}
                disabled={printerSaving}
                className="rounded-lg bg-indigo-600 dark:bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform disabled:opacity-50"
              >
                {printerSaving ? t("settings.saving") : t("settings.saveprinter")}
              </button>
              <button
                onClick={handlePrinterTest}
                disabled={printerSaving || printerTesting}
                className="ml-2 rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                {printerTesting ? t("orders.printing") : t("settings.testprint")}
              </button>
              {printerTest && (
                <p role="status" className={`text-sm font-medium ${printerTest.ok ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                  {printerTest.text}
                </p>
              )}
            </div>
          </div>

          {/* Store Name & Logo */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 mt-4">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">{t("settings.storebranding")}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("settings.storename")}</label>
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder={t("settings.defaultstore")}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                />
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{t("settings.storename.leaveempty")}</p>
              </div>
              <div>
                <label htmlFor="storedescription" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("settings.storedescription")}</label>
                <input
                  id="storedescription"
                  type="text"
                  maxLength={200}
                  value={storeDescription}
                  onChange={(e) => setStoreDescription(e.target.value)}
                  placeholder={t("settings.storedescription.example")}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                />
              </div>
              <div>
                <label htmlFor="storeidnumber" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("settings.storeidnumber")}</label>
                <input
                  id="storeidnumber"
                  type="text"
                  maxLength={50}
                  value={storeIdNumber}
                  onChange={(e) => setStoreIdNumber(e.target.value)}
                  placeholder={t("settings.storeidnumber.example")}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                />
              </div>
              <div>
                <label htmlFor="storefootertext" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("settings.footertext")}</label>
                <textarea
                  id="storefootertext"
                  rows={3}
                  maxLength={300}
                  value={storeFooterText}
                  onChange={(e) => setStoreFooterText(e.target.value)}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                />
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{t("settings.footertext.desc")}</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("settings.contactinfo")}</label>
                <p className="mb-2 text-xs text-slate-600 dark:text-slate-300">{t("settings.contactinfo.desc")}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{t("settings.contact1")}</label>
                    <input
                      type="tel"
                      value={storeContact1}
                      onChange={(e) => setStoreContact1(e.target.value)}
                      placeholder={t("settings.phone1")}
                      className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{t("settings.contact2")}</label>
                    <input
                      type="tel"
                      value={storeContact2}
                      onChange={(e) => setStoreContact2(e.target.value)}
                      placeholder={t("settings.phone2")}
                      className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{t("settings.email")}</label>
                    <input
                      type="email"
                      value={storeEmail}
                      onChange={(e) => setStoreEmail(e.target.value)}
                      placeholder="contact@shop.com"
                      className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{t("settings.website")}</label>
                    <input
                      type="text"
                      value={storeWebsite}
                      onChange={(e) => setStoreWebsite(e.target.value)}
                      placeholder="www.shop.com"
                      className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{t("settings.location")}</label>
                    <input
                      type="text"
                      value={storeLocation}
                      onChange={(e) => setStoreLocation(e.target.value)}
                      placeholder="Street, city, country"
                      className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("settings.storelogo")}</label>
                {storeLogo ? (
                  <div className="mb-3">
                    <div className="inline-flex items-center gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
                      <div className="h-32 w-32 rounded-2xl overflow-hidden flex items-center justify-center bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
                        <img src={storeLogo} alt={t("settings.storelogo")} className="h-28 w-28 object-contain" />
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-slate-700 dark:text-slate-300">
                          {storeName || t("settings.defaultstore")}
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300">{t("settings.logopreview")}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mb-3 inline-flex items-center gap-4 p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800">
                    <div className="h-32 w-32 rounded-2xl flex items-center justify-center text-white text-4xl font-bold bg-indigo-600 dark:bg-sky-700">
                      {(storeName || "G")[0].toUpperCase()}
                    </div>
                    <div>
                      <p className="text-lg font-semibold text-slate-700 dark:text-slate-300">
                        {storeName || t("settings.defaultstore")}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{t("settings.nologo")}</p>
                    </div>
                  </div>
                )}
                <label className="cursor-pointer inline-block rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 transition-transform">
                  {storeLogo ? t("settings.changelogo") : t("settings.uploadlogo")}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      readImage(file)
                        .then(setStoreLogo)
                        .catch((err) => setSaveMessage({ type: "error", text: t(err.message) }));
                    }}
                  />
                </label>
                {storeLogo && (
                  <button
                    onClick={() => setStoreLogo("")}
                    className="ml-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:underline"
                  >
                    {t("settings.remove")}
                  </button>
                )}
              </div>
              <button
                onClick={async () => {
                  const problem = firstError([
                    [isPhone(storeContact1) && isPhone(storeContact2), "validation.phone"],
                    [isEmail(storeEmail), "validation.email"],
                    [isWebsite(storeWebsite), "validation.website"],
                  ]);
                  if (problem) {
                    setSaveMessage({ type: "error", text: t(problem) });
                    return;
                  }
                  setStoreConfigSaving(true);
                  try {
                    const res = await fetch("/api/settings", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ store_name: storeName, store_description: storeDescription, store_id_number: storeIdNumber, store_footer_text: storeFooterText, store_logo: storeLogo, store_contact1: storeContact1, store_contact2: storeContact2, store_email: storeEmail, store_website: storeWebsite, store_location: storeLocation }),
                    });
                    if (!res.ok) {
                      const data = await res.json().catch(() => ({}));
                      throw new Error(typeof data.detail === "string" ? data.detail : t("settings.failedstore"));
                    }
                    setSaveMessage({ type: "success", text: t("settings.saved") });
                    setTimeout(() => setSaveMessage(null), 3000);
                  } catch (err: any) {
                    setSaveMessage({ type: "error", text: err.message });
                  } finally {
                    setStoreConfigSaving(false);
                  }
                }}
                disabled={storeConfigSaving}
                className="rounded-lg bg-indigo-600 dark:bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform disabled:opacity-50"
              >
                {storeConfigSaving ? t("settings.saving") : t("settings.savebranding")}
              </button>
            </div>
          </div>

          {saveMessage && (
            <div className={`mt-4 p-3 rounded-lg text-sm font-medium ${
              saveMessage.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
                : "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800"
            }`}>
              {saveMessage.type === "success" ? "✓" : "✗"} {saveMessage.text}
            </div>
          )}
        </div>
      )}

      {/* Mobile Payment Configurations - admin only */}
      {auth?.role === "admin" && <MobilePaymentSettings />}

      {/* Database Management - admin only */}
      {auth?.role === "admin" && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">{t("settings.dbmgt")}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{t("settings.dbmgt.desc")}</p>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Export Database */}
            <DatabaseTile
              icon={
                <svg className="h-5 w-5 text-emerald-700 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              }
              iconBg="bg-emerald-100 dark:bg-emerald-900/30"
              title={t("settings.exportdb")}
              subtitle={t("settings.exportdb.sub")}
            >
              <TileButton
                onClick={() => handleDownload("export-db", "store_data_backup.db")}
                className="bg-emerald-700 hover:bg-emerald-800"
              >
                {t("common.export")}
              </TileButton>
            </DatabaseTile>

            {/* Import Database */}
            <DatabaseTile
              icon={
                <svg className="h-5 w-5 text-amber-700 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
              }
              iconBg="bg-amber-100 dark:bg-amber-900/30"
              title={t("settings.importdb")}
              subtitle={t("settings.importdb.sub")}
            >
              <label className="block w-full rounded-lg bg-amber-700 hover:bg-amber-800 px-3 py-2 text-sm font-semibold text-white active:scale-95 transition-all text-center cursor-pointer">
                {t("common.import")}
                <input
                  type="file"
                  accept=".db"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (!confirm(t("settings.importdb.confirm"))) {
                      e.target.value = "";
                      return;
                    }
                    const formData = new FormData();
                    formData.append("file", file);
                    try {
                      const res = await fetch("/api/admin/import-db", { method: "POST", body: formData });
                      if (!res.ok) {
                        const err = await res.json();
                        throw new Error(err.detail || t("settings.importfailed"));
                      }
                      alert(t("settings.importdb.success"));
                    } catch (err: any) {
                      alert(`${t("settings.importfailed")}: ${err.message}`);
                    }
                    e.target.value = "";
                  }}
                />
              </label>
            </DatabaseTile>

            {/* Backup Database */}
            <DatabaseTile
              icon={
                <svg className="h-5 w-5 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
              }
              iconBg="bg-blue-100 dark:bg-blue-900/30"
              title={t("settings.backupdb")}
              subtitle={t("settings.backupdb.sub")}
            >
              <TileButton
                onClick={() => handleDownload("backup-db", `store_data_${new Date().toISOString().slice(0, 10)}.db`)}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {t("settings.backupbtn")}
              </TileButton>
            </DatabaseTile>

            {/* Export Products */}
            <DatabaseTile
              icon={
                <svg className="h-5 w-5 text-teal-700 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              }
              iconBg="bg-teal-100 dark:bg-teal-900/30"
              title={t("settings.exportproducts")}
              subtitle={t("settings.exportproducts.sub")}
            >
              <TileButton
                onClick={() => handleDownload("export-products", "products_export.json")}
                className="bg-teal-700 hover:bg-teal-800"
              >
                {t("settings.exportproducts.btn")}
              </TileButton>
            </DatabaseTile>

            {/* Import Products */}
            <DatabaseTile
              icon={
                <svg className="h-5 w-5 text-orange-700 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              }
              iconBg="bg-orange-100 dark:bg-orange-900/30"
              title={t("settings.importproducts")}
              subtitle={t("settings.importproducts.sub")}
            >
              <label className="block w-full rounded-lg bg-orange-700 hover:bg-orange-800 px-3 py-2 text-sm font-semibold text-white active:scale-95 transition-all text-center cursor-pointer">
                {t("settings.importproducts.btn")}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImport("products", file);
                    e.target.value = "";
                  }}
                />
              </label>
            </DatabaseTile>

            {/* Export Sales */}
            <DatabaseTile
              icon={
                <svg className="h-5 w-5 text-violet-600 dark:text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
              }
              iconBg="bg-violet-100 dark:bg-violet-900/30"
              title={t("settings.exportsales")}
              subtitle={t("settings.exportsales.sub")}
            >
              <TileButton
                onClick={() => handleDownload("export-sales", "sales_export.json")}
                className="bg-violet-600 hover:bg-violet-700"
              >
                {t("settings.exportsales.btn")}
              </TileButton>
            </DatabaseTile>

            {/* Import Sales */}
            <DatabaseTile
              icon={
                <svg className="h-5 w-5 text-rose-700 dark:text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
              }
              iconBg="bg-rose-100 dark:bg-rose-900/30"
              title={t("settings.importsales")}
              subtitle={t("settings.importsales.sub")}
            >
              <label className="block w-full rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-2 text-sm font-semibold text-white active:scale-95 transition-all text-center cursor-pointer">
                {t("settings.importsales.btn")}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImport("sales", file);
                    e.target.value = "";
                  }}
                />
              </label>
            </DatabaseTile>
          </div>

          {/* Danger Zone */}
          <div className="mt-6 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400 mb-1">{t("settings.dangerzone")}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mb-4">
              {t("settings.dangerzone.desc")}
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => handleReset("db")}
                disabled={resetBusy !== null}
                className="rounded-lg bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white active:scale-95 transition-all disabled:opacity-50"
              >
                {resetBusy === "db" ? t("settings.resetting") : t("settings.resetdb")}
              </button>
              <button
                onClick={() => handleReset("products")}
                disabled={resetBusy !== null}
                className="rounded-lg bg-orange-700 hover:bg-orange-800 px-4 py-2 text-sm font-semibold text-white active:scale-95 transition-all disabled:opacity-50"
              >
                {resetBusy === "products" ? t("settings.resetting") : t("settings.resetproducts")}
              </button>
              <button
                onClick={() => handleReset("sales")}
                disabled={resetBusy !== null}
                className="rounded-lg bg-amber-700 hover:bg-amber-800 px-4 py-2 text-sm font-semibold text-white active:scale-95 transition-all disabled:opacity-50"
              >
                {resetBusy === "sales" ? t("settings.resetting") : t("settings.resetsales")}
              </button>
            </div>
            {resetMessage && (
              <div className={`mt-4 p-3 rounded-lg text-sm font-medium border ${
                resetMessage.type === "success"
                  ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800"
                  : "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800"
              }`}>
                {resetMessage.type === "success" ? "✓" : "✗"} {resetMessage.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Profit Percentage Settings */}
      {canManageSettings && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">{t("settings.profitmarkup")}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
            {t("settings.profitmarkup.desc")}
          </p>

          {/* Default Profit Percentage */}
          <div className="mb-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.defaultprofit")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.defaultprofit.desc")}</p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={defaultProfit}
                  onChange={(e) => setDefaultProfit(parseFloat(e.target.value) || 0)}
                  className="w-24 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900 outline-none"
                />
                <span className="text-sm text-slate-600 dark:text-slate-300">%</span>
                <button
                  onClick={handleDefaultProfitSave}
                  disabled={profitSaving}
                  className="rounded-lg bg-indigo-600 dark:bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform disabled:opacity-50"
                >
                  {profitSaving ? t("settings.saving") : t("common.save")}
                </button>
              </div>
            </div>
          </div>

          {/* Bulk Profit Update */}
          <div className="mb-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t("settings.applyall")}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t("settings.applyall.desc")}</p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={bulkProfit}
                  onChange={(e) => setBulkProfit(parseFloat(e.target.value) || 0)}
                  className="w-24 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900 outline-none"
                />
                <span className="text-sm text-slate-600 dark:text-slate-300">%</span>
                <button
                  onClick={handleBulkProfitUpdate}
                  disabled={bulkProfitSaving}
                  className="rounded-lg bg-amber-700 px-3 py-2 text-sm font-medium text-white hover:bg-amber-800 active:scale-95 transition-transform disabled:opacity-50"
                >
                  {bulkProfitSaving ? t("settings.updating") : t("settings.updateall")}
                </button>
              </div>
            </div>
          </div>

          {/* Search & Individual Profit Edit */}
          <div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">{t("settings.searchedit")}</h3>
            <div className="flex gap-2 mb-4">
              <div className="relative flex-1">
                <svg className="absolute left-3 top-2.5 h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder={t("settings.profitsearchph")}
                  value={profitSearchQuery}
                  onChange={(e) => setProfitSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleProfitSearch()}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pl-9 pr-4 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900 outline-none"
                />
              </div>
              <button
                onClick={handleProfitSearch}
                disabled={profitSearchLoading}
                className="rounded-lg bg-indigo-600 dark:bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform disabled:opacity-50"
              >
                {profitSearchLoading ? t("settings.searching") : t("common.search")}
              </button>
            </div>

            {profitSearchResults.length > 0 && (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {profitSearchResults.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.name}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {t("settings.cost")}: {formatPrice(item.cost_price)} | {t("settings.selling")}: {formatPrice(item.selling_price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        defaultValue={item.profit_percentage}
                        onBlur={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          if (val !== item.profit_percentage) {
                            handleIndividualProfitUpdate(item.id, val);
                          }
                        }}
                        className="w-20 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5 text-sm text-center text-slate-900 dark:text-white focus:border-indigo-500 dark:focus:border-sky-400 focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sky-900 outline-none"
                      />
                      <span className="text-xs text-slate-600 dark:text-slate-300">%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {profitSearchQuery && profitSearchResults.length === 0 && !profitSearchLoading && (
              <p className="text-sm text-slate-600 dark:text-slate-300 text-center py-4">{t("settings.noprofitproducts")}</p>
            )}
          </div>

          {profitMessage && (
            <div className={`mt-4 p-3 rounded-lg text-sm font-medium ${
              profitMessage.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
                : "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800"
            }`}>
              {profitMessage.type === "success" ? "✓" : "✗"} {profitMessage.text}
            </div>
          )}
        </div>
      )}

      {/* Profile Section */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-6">{t("settings.myprofile")}</h2>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-3 border-slate-200 border-t-sky-500"></div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Avatar Section */}
            <div className="flex items-center gap-6">
              <div className="relative group">
                {profile.profile_image ? (
                  <img
                    src={profile.profile_image}
                    alt={t("settings.myprofile")}
                    className="h-24 w-24 rounded-full object-cover border-3 border-slate-200 dark:border-slate-700 shadow-md"
                  />
                ) : (
                  <div className="h-24 w-24 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 dark:from-sky-700 dark:to-cyan-700 flex items-center justify-center text-white text-3xl font-bold uppercase shadow-md">
                    {profile.full_name ? profile.full_name[0] : profile.username[0]}
                  </div>
                )}
                <label className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                  <span className="text-white text-xs font-semibold">{t("settings.change")}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">{profile.full_name || profile.username}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">@{profile.username} · {profile.role}</p>
                <div className="flex gap-2 mt-2">
                  <label className="cursor-pointer text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline">
                    {t("settings.uploadnewphoto")}
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                  {profile.profile_image && (
                    <button onClick={handleRemoveImage} className="text-xs font-semibold text-rose-700 dark:text-rose-400 hover:underline">
                      {t("settings.remove")}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1.5">{t("settings.fullname")}</label>
                <input
                  type="text"
                  value={profile.full_name}
                  onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                  placeholder={t("settings.fullnameph")}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1.5">{t("settings.emailaddress")}</label>
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  placeholder="your.email@example.com"
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none transition-all"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1.5">{t("settings.bio")}</label>
                <textarea
                  value={profile.bio}
                  onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                  placeholder={t("settings.bioph")}
                  rows={3}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none transition-all resize-none"
                />
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-3">{t("settings.socialprofiles")}</h3>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-3">
                  <span className="text-lg">🐦</span>
                  <input type="text" value={profile.social_twitter} onChange={(e) => setProfile({ ...profile, social_twitter: e.target.value })} placeholder={t("settings.twitterph")} className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none" />
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-3">
                  <span className="text-lg">📘</span>
                  <input type="text" value={profile.social_facebook} onChange={(e) => setProfile({ ...profile, social_facebook: e.target.value })} placeholder={t("settings.facebookph")} className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none" />
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-3">
                  <span className="text-lg">🔗</span>
                  <input type="text" value={profile.social_linkedin} onChange={(e) => setProfile({ ...profile, social_linkedin: e.target.value })} placeholder={t("settings.linkedinph")} className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none" />
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-3">
                  <span className="text-lg">📷</span>
                  <input type="text" value={profile.social_instagram} onChange={(e) => setProfile({ ...profile, social_instagram: e.target.value })} placeholder={t("settings.instagramph")} className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none" />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 pt-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-xl bg-indigo-600 dark:bg-sky-700 px-8 py-3 text-sm font-semibold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-all disabled:opacity-50 shadow-sm"
              >
                {saving ? t("settings.saving") : t("settings.saveprofile")}
              </button>
              {saveMessage && (
                <p className={`text-sm font-medium ${
                  saveMessage.type === "success" ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"
                }`}>
                  {saveMessage.type === "success" ? "✓" : "✗"} {saveMessage.text}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-6">
        <h3 className="font-semibold text-slate-700 dark:text-slate-300 mb-2">{t("settings.accountinfo")}</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t("settings.accountinfo.desc1")}
          {" "}
          {t("settings.accountinfo.desc2")}
        </p>
      </div>
    </div>
  );
}
