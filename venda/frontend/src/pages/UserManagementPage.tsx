import { useEffect, useState } from "react";
import { getAuth } from "../services/auth";
import { fetchStoreBranding, brandingContactLines, brandingIdentityHtml } from "../components/creditsShared";
import { escapeHtml, formatDateTime } from "../utils/locale";
import { useLanguage } from "../context/LanguageContext";
import { firstError, isEmail, isPersonName, isSocial, readImage } from "../utils/validation";

interface User {
  id: number;
  username: string;
  role: string;
  is_first_login: boolean;
  full_name: string;
  email: string;
  bio: string;
  profile_image: string;
  social_twitter: string;
  social_facebook: string;
  social_linkedin: string;
  social_instagram: string;
  disabled: boolean;
}

const VALID_ROLES = ["cashier", "manager1", "manager2", "admin"] as const;

export default function UserManagementPage() {
  const { t } = useLanguage();
  const auth = getAuth();
  const isAdmin = auth?.role === "admin";

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    role: "cashier",
    full_name: "",
    email: "",
    bio: "",
    profile_image: "",
    social_twitter: "",
    social_facebook: "",
    social_linkedin: "",
    social_instagram: "",
  });
  const [currencyOnCreate, setCurrencyOnCreate] = useState("XAF");

  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [resettingUser, setResettingUser] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchUsers = () => {
    setLoading(true);
    fetch("/api/users")
      .then((res) => {
        if (!res.ok) throw new Error(t("users.failedToLoadList"));
        return res.json();
      })
      .then((data) => {
        setUsers(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const visibleUsers = isAdmin ? users : users.filter((u) => u.role !== "admin");
  const nonAdminUsers = users.filter((u) => u.role !== "admin");
  const allNonAdminsDisabled = nonAdminUsers.length > 0 && nonAdminUsers.every((u) => u.disabled);

  const openAddModal = () => {
    setEditingUser(null);
    setFormData({
      username: "",
      password: "",
      role: "cashier",
      full_name: "",
      email: "",
      bio: "",
      profile_image: "",
      social_twitter: "",
      social_facebook: "",
      social_linkedin: "",
      social_instagram: "",
    });
    setCurrencyOnCreate("XAF");
    setIsModalOpen(true);
  };

  const openEditModal = (user: User) => {
    setEditingUser(user);
    setFormData({
      username: user.username,
      password: "",
      role: user.role,
      full_name: user.full_name || "",
      email: user.email || "",
      bio: user.bio || "",
      profile_image: user.profile_image || "",
      social_twitter: user.social_twitter || "",
      social_facebook: user.social_facebook || "",
      social_linkedin: user.social_linkedin || "",
      social_instagram: user.social_instagram || "",
    });
    setIsModalOpen(true);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      readImage(file)
        .then((image) => setFormData((prev) => ({ ...prev, profile_image: image })))
        .catch((err) => alert(t(err.message)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = !!editingUser;
    const url = isEdit ? `/api/users/${editingUser!.id}` : "/api/users";
    const method = isEdit ? "PUT" : "POST";

    if (!formData.username.trim()) {
      alert(t("users.usernameRequired"));
      return;
    }
    if (!isEdit && !formData.password) {
      alert(t("users.passwordRequiredNew"));
      return;
    }
    if (!isEdit && !VALID_ROLES.includes(formData.role as any)) {
      alert(t("users.invalidRole"));
      return;
    }
    const problem = firstError([
      [isEdit || /^[\p{L}\p{N}_.-]{2,30}$/u.test(formData.username.trim()), "validation.username"],
      [isEdit || formData.password.length >= 6, "validation.password"],
      [isPersonName(formData.full_name), "validation.name"],
      [isEmail(formData.email), "validation.email"],
      [[formData.social_twitter, formData.social_facebook, formData.social_linkedin, formData.social_instagram].every(isSocial), "validation.social"],
    ]);
    if (problem) {
      alert(t(problem));
      return;
    }

    setSaving(true);
    try {
      const payload: any = { ...formData };
      if (isEdit) {
        delete payload.password;
      }
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || t("users.requestFailed"));
      }

      if (!isEdit && formData.role === "manager1" && currencyOnCreate) {
        await fetch("/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currency: currencyOnCreate }),
        });
      }

      setIsModalOpen(false);
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm(t("users.confirmDelete"))) return;
    try {
      const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || t("users.failedToDelete"));
      }
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleToggleDisable = async (user: User) => {
    const newDisabled = !user.disabled;
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disabled: newDisabled }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || t("users.failedToUpdate"));
      }
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleToggleAll = async () => {
    const enabling = allNonAdminsDisabled;
    if (!confirm(enabling ? t("users.confirmEnableAll") : t("users.confirmDisableAll"))) return;
    try {
      for (const u of nonAdminUsers) {
        await fetch(`/api/users/${u.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ disabled: !enabling }),
        });
      }
      fetchUsers();
    } catch (err: any) {
      alert(t("users.failedToUpdateList"));
    }
  };

  const openResetPasswordModal = (user: User) => {
    setResettingUser(user);
    setNewPassword("");
    setPasswordResetOpen(true);
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword.trim()) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/users/${resettingUser!.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });

      if (!res.ok) throw new Error(t("users.failedToResetPw"));
      setPasswordResetOpen(false);
      alert(t("users.pwResetSuccess"));
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const getRoleBadgeStyle = (role: string) => {
    switch (role) {
      case "admin":
        return "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400";
      case "manager1":
        return "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400";
      case "manager2":
        return "bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400";
      default:
        return "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400";
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "manager1": return t("users.manager1");
      case "manager2": return t("users.manager2");
      case "admin": return t("users.admin");
      case "cashier": return t("users.cashier");
      default: return role.charAt(0).toUpperCase() + role.slice(1);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap gap-4 items-center justify-between rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-sm border border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">{t("users.title")}</h2>
          <p className="mt-1 text-slate-600 dark:text-slate-300">{t("users.subtitle")}</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleToggleAll}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold active:scale-95 transition-transform shadow-sm ${
              allNonAdminsDisabled
                ? "bg-emerald-700 text-white hover:bg-emerald-800"
                : "bg-rose-600 text-white hover:bg-rose-700"
            }`}
          >
            {allNonAdminsDisabled ? t("users.enableAll") : t("users.disableAll")}
          </button>
          <button
            onClick={openAddModal}
            className="rounded-xl bg-indigo-600 dark:bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform shadow-sm"
          >
            {t("users.addNewUser")}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-20">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-sky-500"></div>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-red-50 dark:bg-red-950/20 p-6 text-red-700 dark:text-red-400 text-center border border-red-200 dark:border-red-950">
          {t("users.error")}: {error}
        </div>
      ) : visibleUsers.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 p-12 text-center border border-slate-200 dark:border-slate-800">
          <div className="text-5xl mb-4">👥</div>
          <p className="text-slate-600 dark:text-slate-300 text-lg font-medium">{t("users.noUsersFound")}</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleUsers.map((user) => (
            <div
              key={user.id}
              className={`group rounded-3xl bg-white dark:bg-slate-900 p-6 border shadow-sm hover:shadow-md transition-all flex flex-col justify-between ${
                user.disabled
                  ? "border-slate-300 dark:border-slate-700"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              <div>
                <div className="flex items-center gap-4 mb-4">
                  {user.profile_image ? (
                    <img src={user.profile_image} className="h-14 w-14 rounded-full object-cover border-2 border-slate-100 dark:border-slate-800 shadow-sm" alt="avatar" />
                  ) : (
                    <div className="h-14 w-14 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 dark:from-sky-700 dark:to-cyan-700 flex items-center justify-center text-white font-bold text-xl uppercase shadow-sm">
                      {user.full_name ? user.full_name[0] : user.username[0]}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h4 className="font-bold text-slate-800 dark:text-slate-100 truncate">{user.full_name || user.username}</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">@{user.username}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`inline-block text-[10px] uppercase font-bold tracking-wide rounded-full px-2.5 py-0.5 ${getRoleBadgeStyle(user.role)}`}>
                        {getRoleLabel(user.role)}
                      </span>
                      {user.disabled && (
                        <span className="inline-block text-[10px] uppercase font-bold tracking-wide rounded-full px-2.5 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          {t("users.disabled")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs">✉️</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{user.email || t("users.noEmail")}</span>
                  </div>
                  {user.bio && (
                    <p className="text-xs italic text-slate-600 dark:text-slate-300 line-clamp-2">{user.bio}</p>
                  )}

                  {(user.social_twitter || user.social_facebook || user.social_linkedin || user.social_instagram) && (
                    <div className="flex gap-3 pt-1 text-xs text-slate-600">
                      {user.social_twitter && (
                        <a href={user.social_twitter} target="_blank" rel="noreferrer" className="hover:text-sky-500 transition-colors" title="Twitter">🐦</a>
                      )}
                      {user.social_facebook && (
                        <a href={user.social_facebook} target="_blank" rel="noreferrer" className="hover:text-blue-600 transition-colors" title="Facebook">📘</a>
                      )}
                      {user.social_linkedin && (
                        <a href={user.social_linkedin} target="_blank" rel="noreferrer" className="hover:text-blue-700 transition-colors" title="LinkedIn">🔗</a>
                      )}
                      {user.social_instagram && (
                        <a href={user.social_instagram} target="_blank" rel="noreferrer" className="hover:text-pink-500 transition-colors" title="Instagram">📷</a>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-2 mt-5 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                <button
                  onClick={() => openEditModal(user)}
                  className="flex-1 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl active:scale-95 transition-all"
                >
                  ✏️ {t("users.edit")}
                </button>
                <button
                  onClick={() => openResetPasswordModal(user)}
                  className="px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 hover:bg-amber-100 dark:hover:bg-amber-950/40 rounded-xl active:scale-95 transition-all"
                  title={t("users.resetPwTitle")}
                >
                  🔑
                </button>
                {user.username !== "admin" && (
                  <button
                    onClick={() => handleToggleDisable(user)}
                    className={`px-3 py-2 text-xs font-semibold rounded-xl active:scale-95 transition-all whitespace-nowrap ${
                      user.disabled
                        ? "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 hover:bg-emerald-100 dark:hover:bg-emerald-950/40"
                        : "text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-950/40"
                    }`}
                    title={user.disabled ? t("users.enableUser") : t("users.disableUser")}
                  >
                    {user.disabled ? `✓ ${t("users.reactivate")}` : "⊘"}
                  </button>
                )}
                {isAdmin && (
                  <button
                    onClick={() => handleDelete(user.id)}
                    className="px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-xl active:scale-95 transition-all"
                    title={t("users.deleteUser")}
                  >
                    🗑️
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsModalOpen(false)} />
          <div className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl shadow-2xl p-6 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {editingUser ? t("users.editProfile") : t("users.createUser")}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-600 hover:text-slate-700 dark:hover:text-slate-300">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex flex-col items-center gap-3">
                {formData.profile_image ? (
                  <img src={formData.profile_image} className="h-20 w-20 rounded-full object-cover border-2 border-slate-200 dark:border-slate-700 shadow-sm" alt="avatar" />
                ) : (
                  <div className="h-20 w-20 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 dark:from-sky-700 dark:to-cyan-700 flex items-center justify-center text-white text-3xl shadow-sm">
                    👤
                  </div>
                )}
                <label className="cursor-pointer text-xs text-sky-700 dark:text-sky-400 font-semibold hover:underline">
                  {t("users.uploadPhoto")}
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.username")} *</label>
                  <input
                    type="text"
                    required
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                    disabled={!!editingUser}
                  />
                </div>
                {!editingUser && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.password")} *</label>
                    <input
                      type="password"
                      required
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.role")}</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                  >
                    {isAdmin && <option value="admin">{t("users.admin")}</option>}
                    <option value="manager1">{t("users.manager1")}</option>
                    <option value="manager2">{t("users.manager2")}</option>
                    <option value="cashier">{t("users.cashier")}</option>
                  </select>
                </div>
                {!editingUser && formData.role === "manager1" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.systemCurrency")}</label>
                    <select
                      value={currencyOnCreate}
                      onChange={(e) => setCurrencyOnCreate(e.target.value)}
                      className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                    >
                      <option value="XAF">{t("users.currencyXAF")}</option>
                      <option value="$">{t("users.currencyUSD")}</option>
                      <option value="€">{t("users.currencyEUR")}</option>
                      <option value="£">{t("users.currencyGBP")}</option>
                      <option value="NGN">{t("users.currencyNGN")}</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.fullName")}</label>
                <input
                  type="text"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.email")}</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.biography")}</label>
                <textarea
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  rows={2}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none resize-none"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-2">{t("users.socialProfiles")}</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] text-slate-600 uppercase mb-0.5">{t("users.twitter")}</label>
                    <input
                      type="text"
                      value={formData.social_twitter}
                      placeholder="https://twitter.com/..."
                      onChange={(e) => setFormData({ ...formData, social_twitter: e.target.value })}
                      className="block w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 uppercase mb-0.5">{t("users.facebook")}</label>
                    <input
                      type="text"
                      value={formData.social_facebook}
                      placeholder="https://facebook.com/..."
                      onChange={(e) => setFormData({ ...formData, social_facebook: e.target.value })}
                      className="block w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 uppercase mb-0.5">{t("users.linkedin")}</label>
                    <input
                      type="text"
                      value={formData.social_linkedin}
                      placeholder="https://linkedin.com/in/..."
                      onChange={(e) => setFormData({ ...formData, social_linkedin: e.target.value })}
                      className="block w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 uppercase mb-0.5">{t("users.instagram")}</label>
                    <input
                      type="text"
                      value={formData.social_instagram}
                      placeholder="https://instagram.com/..."
                      onChange={(e) => setFormData({ ...formData, social_instagram: e.target.value })}
                      className="block w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-indigo-600 dark:bg-sky-700 py-3 text-sm font-semibold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform disabled:opacity-50"
                >
                  {saving ? t("users.saving") : t("users.saveChanges")}
                </button>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 py-3 px-6 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t("users.cancel")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {passwordResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setPasswordResetOpen(false)} />
          <div className="relative w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl p-6 border border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
              {t("users.resetPwFor")} <span className="text-sky-700 dark:text-sky-400">@{resettingUser?.username}</span>
            </h3>

            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.newPassword")}</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
                  placeholder={t("users.enterNewPw")}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-amber-700 dark:bg-amber-700 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 dark:hover:bg-amber-800 active:scale-95 transition-transform disabled:opacity-50"
                >
                  {saving ? t("users.resetting") : t("users.resetPwBtn")}
                </button>
                <button
                  type="button"
                  onClick={() => setPasswordResetOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t("users.cancel")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Time Tracking Section */}
      {(auth?.role === "admin" || auth?.role === "manager1") && (
        <TimeTracking users={users} />
      )}

      {/* Activity Log Section */}
      {auth?.role === "admin" && (
        <ActivityLog users={users} />
      )}
    </div>
  );
}

interface SessionRecord {
  id: number;
  user_id: number;
  username: string;
  login_time: string | null;
  logout_time: string | null;
  duration_seconds: number | null;
}

function TimeTracking({ users }: { users: User[] }) {
  const { t } = useLanguage();
  const [selectedUserId, setSelectedUserId] = useState<number | "">("");
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const fetchSessions = (userId: number) => {
    setLoadingSessions(true);
    fetch(`/api/sessions/user/${userId}`)
      .then((r) => r.json())
      .then((data) => {
        setSessions(data);
        setLoadingSessions(false);
      })
      .catch(() => setLoadingSessions(false));
  };

  const handleUserChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setSelectedUserId(val === "" ? "" : Number(val));
    if (val) {
      fetchSessions(Number(val));
    } else {
      setSessions([]);
    }
  };

  const totalSeconds = sessions.reduce(
    (sum, s) => sum + (s.duration_seconds || 0),
    0
  );
  const totalHours = Math.floor(totalSeconds / 3600);
  const totalMinutes = Math.floor((totalSeconds % 3600) / 60);

  const formatDuration = (sec: number | null) => {
    if (sec === null || sec === undefined) return "—";
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return `${h}h ${m}m ${s}s`;
  };

  const formatDT = (iso: string | null) => {
    if (!iso) return "—";
    return formatDateTime(iso);
  };

  const handlePrintPDF = async () => {
    const user = users.find((u) => u.id === selectedUserId);
    const userName = user?.full_name || user?.username || t("users.unknown");
    const branding = await fetchStoreBranding();
    const contactHtml = escapeHtml(brandingContactLines(branding).join(" · "));

    const rows = sessions
      .map(
        (s) => `
        <tr>
          <td style="border:1px solid #ccc;padding:8px;text-align:center">${s.id}</td>
          <td style="border:1px solid #ccc;padding:8px;text-align:center">${formatDT(s.login_time)}</td>
          <td style="border:1px solid #ccc;padding:8px;text-align:center">${formatDT(s.logout_time)}</td>
          <td style="border:1px solid #ccc;padding:8px;text-align:center">${formatDuration(s.duration_seconds)}</td>
        </tr>`
      )
      .join("");

    const html = `
      <html>
        <head><meta charset="utf-8"><title>${t("users.workSessionsReport")} - ${escapeHtml(userName)}</title>
        <style>
          body{font-family:Arial,sans-serif;padding:40px}
          h1{color:#333}
          table{width:100%;border-collapse:collapse;margin-top:20px}
          th{background:#f5f5f5;border:1px solid #ccc;padding:10px;text-align:center}
          td{text-align:center}
          .total{margin-top:20px;font-weight:bold;font-size:1.1em}
        </style></head>
        <body>
          <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:20px;font-weight:bold;color:#333;">${escapeHtml(branding.storeName)}</div>
            ${brandingIdentityHtml(branding)}
            <div style="font-size:11px;color:#666;margin-top:2px;">${contactHtml}</div>
          </div>
          <h1>${t("users.workSessionsReport")}</h1>
          <p><strong>${t("users.user")}:</strong> ${escapeHtml(userName)}</p>
          <p><strong>${t("users.reportDate")}:</strong> ${formatDateTime(new Date())}</p>
          <table>
            <thead><tr>
              <th>#</th><th>${t("users.loginTime")}</th><th>${t("users.logoutTime")}</th><th>${t("users.duration")}</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <p class="total">${t("users.totalWorkingHours")}: ${totalHours}h ${totalMinutes}m</p>
        </body>
      </html>
    `;

    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `work_sessions_${userName.replace(/\s+/g, "_")}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">{t("users.timeTracking")}</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{t("users.timeTrackingDesc")}</p>

      <div className="flex flex-wrap gap-4 items-end mb-6">
        <div className="flex-1 min-w-[250px]">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.selectUser")}</label>
          <select
            value={selectedUserId}
            onChange={handleUserChange}
            className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
          >
            <option value="">{t("users.chooseUser")}</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name || u.username} ({u.role})
              </option>
            ))}
          </select>
        </div>
        {sessions.length > 0 && (
          <button
            onClick={handlePrintPDF}
            className="rounded-xl bg-indigo-600 dark:bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 dark:hover:bg-sky-800 active:scale-95 transition-transform shadow-sm"
          >
            {t("users.downloadPdf")}
          </button>
        )}
      </div>

      {loadingSessions ? (
        <div className="flex justify-center py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-slate-200 border-t-sky-500"></div>
        </div>
      ) : selectedUserId === "" ? (
        <p className="text-sm text-slate-600 dark:text-slate-300 text-center py-8">
          {t("users.selectUserToSessions")}
        </p>
      ) : sessions.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-300 text-center py-8">
          {t("users.noSessions")}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <tr className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">{t("users.loginTime")}</th>
                  <th className="px-4 py-3">{t("users.logoutTime")}</th>
                  <th className="px-4 py-3">{t("users.duration")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {sessions.map((s) => (
                  <tr key={s.id} className="text-sm text-slate-700 dark:text-slate-300">
                    <td className="px-4 py-3">{s.id}</td>
                    <td className="px-4 py-3">{formatDT(s.login_time)}</td>
                    <td className="px-4 py-3">{formatDT(s.logout_time)}</td>
                    <td className="px-4 py-3">{formatDuration(s.duration_seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 text-right">
            <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {t("users.totalWorkingHours")}: {totalHours}h {totalMinutes}m
            </span>
          </div>
        </>
      )}
    </div>
  );
}

interface ActivityRecord {
  id: number;
  username: string;
  action: string;
  details: string;
  timestamp: string;
}

const ACTION_STYLES: Record<string, string> = {
  LOGIN: "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400",
  LOGOUT: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
  LOGIN_FAILED: "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400",
  CREATE_SALE: "bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-400",
  RESET_DB: "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400",
  DELETE_USER: "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400",
  DELETE_PRODUCT: "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400",
};

function getActionLabel(action: string, t: (key: string) => string): string {
  switch (action) {
    case "LOGIN": return t("users.actionLogin");
    case "LOGOUT": return t("users.actionLogout");
    case "LOGIN_FAILED": return t("users.actionLoginFailed");
    case "CREATE_USER": return t("users.actionUserCreated");
    case "UPDATE_USER": return t("users.actionUserUpdated");
    case "DELETE_USER": return t("users.actionUserDeleted");
    case "RESET_PASSWORD": return t("users.actionPwReset");
    case "CREATE_PRODUCT": return t("users.actionProductCreated");
    case "UPDATE_PRODUCT": return t("users.actionProductUpdated");
    case "DELETE_PRODUCT": return t("users.actionProductDeleted");
    case "STOCK_ADJUST":
    case "ADJUST_STOCK": return t("users.actionStockAdj");
    case "CREATE_SALE": return t("users.actionSale");
    case "IMPORT_PRODUCTS": return t("users.actionProductsImported");
    case "IMPORT_SALES": return t("users.actionSalesImported");
    case "IMPORT_DB": return t("users.actionDbImported");
    case "BACKUP_DB": return t("users.actionDbBackup");
    case "RESET_DB": return t("users.actionDbReset");
    case "SETTINGS_UPDATE":
    case "UPDATE_SETTINGS": return t("users.actionSettingsUpdated");
    case "UPDATE_PROFILE": return t("users.actionProfileUpdated");
    case "BULK_UPDATE_PROFIT": return t("users.actionBulkProfit");
    case "CHANGE_PASSWORD": return t("users.actionPwChanged");
    default: return action;
  }
}

function ActivityLog({ users }: { users: User[] }) {
  const { t } = useLanguage();
  const [logs, setLogs] = useState<ActivityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<number | "">("");
  const [duration, setDuration] = useState("24h");
  const [exporting, setExporting] = useState(false);

  const DURATIONS: { value: string; label: string; hours: number }[] = [
    { value: "1h", label: t("users.last1Hour"), hours: 1 },
    { value: "24h", label: t("users.last24Hours"), hours: 24 },
    { value: "1w", label: t("users.last1Week"), hours: 168 },
    { value: "1m", label: t("users.last1Month"), hours: 720 },
    { value: "1y", label: t("users.last1Year"), hours: 8760 },
    { value: "all", label: t("users.allTime"), hours: 0 },
  ];

  const selectedDuration = DURATIONS.find((d) => d.value === duration) || DURATIONS[1];

  const queryParams = () => {
    const params = new URLSearchParams();
    if (selectedUserId) params.set("user_id", String(selectedUserId));
    if (selectedDuration.hours > 0) params.set("hours", String(selectedDuration.hours));
    return params.toString();
  };

  useEffect(() => {
    setLoading(true);
    fetch(`/api/activity-logs?${queryParams()}`)
      .then((res) => {
        if (!res.ok) throw new Error(t("users.failedToLoadLog"));
        return res.json();
      })
      .then((data) => {
        setLogs(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUserId, duration]);

  const formatDT = (iso: string | null) => {
    if (!iso) return "—";
    return formatDateTime(iso);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await fetch(`/api/activity-logs/export?${queryParams()}`);
      if (!res.ok) throw new Error(t("users.failedToExport"));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "system_activity_log.pdf";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(t("users.exportFailed") + ": " + err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t("users.activityLog")}</h2>
        <button
          onClick={handleExport}
          disabled={exporting}
          className="rounded-lg bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white active:scale-95 transition-transform shadow-sm disabled:opacity-50"
        >
          {exporting ? t("users.generating") : t("users.exportPdf")}
        </button>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{t("users.activityLogDesc")}</p>

      {/* Filter form */}
      <div className="flex flex-wrap gap-4 items-end mb-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.userLabel")}</label>
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value === "" ? "" : Number(e.target.value))}
            className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
          >
            <option value="">{t("users.allUsers")}</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name || u.username} ({u.role})
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">{t("users.timeRange")}</label>
          <select
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent outline-none"
          >
            {DURATIONS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-slate-200 border-t-sky-500"></div>
        </div>
      ) : error ? (
        <p className="text-sm text-rose-700 dark:text-rose-400 text-center py-8">{t("users.error")}: {error}</p>
      ) : logs.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-300 text-center py-8">{t("users.noActivity")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <tr className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <th className="px-4 py-3">{t("users.time")}</th>
                <th className="px-4 py-3">{t("users.userLabel")}</th>
                <th className="px-4 py-3">{t("users.actionLabel")}</th>
                <th className="px-4 py-3">{t("users.details")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {logs.map((log) => (
                <tr key={log.id} className="text-sm text-slate-700 dark:text-slate-300">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">{formatDT(log.timestamp)}</td>
                  <td className="px-4 py-3 whitespace-nowrap font-medium">@{log.username || t("users.unknown")}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-block text-[10px] uppercase font-bold tracking-wide rounded-full px-2.5 py-0.5 ${ACTION_STYLES[log.action] || "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`}>
                      {getActionLabel(log.action, t)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{log.details || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
