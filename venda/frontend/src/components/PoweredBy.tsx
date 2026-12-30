import { useLanguage } from "../context/LanguageContext";

/** The name of the system, as opposed to the name of the shop that uses it. */
export default function PoweredBy({ className = "" }: { className?: string }) {
  const { t } = useLanguage();
  return (
    <div className={`flex items-center justify-center gap-3 ${className}`}>
      <img src="/favicon.svg" alt="" className="h-9 w-9 shrink-0" />
      <div className="text-left leading-tight">
        <p className="text-sm font-bold text-slate-900 dark:text-white">Venda</p>
        <p className="text-xs text-slate-600 dark:text-slate-300">{t("app.poweredby")}</p>
      </div>
    </div>
  );
}
