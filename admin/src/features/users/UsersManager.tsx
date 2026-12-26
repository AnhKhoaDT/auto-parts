"use client";

import { useB2B } from "@/features/settings/useB2B";
import { formatDate } from "@/lib/formatDate";
import RowActionMenu from "@/components/ui/RowActionMenu";
import { useEffect, useState } from "react";
import { UserCog, Plus, Search, X, Save, ShieldCheck, Copy } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminUsersApi, AdminManagedUser, PasswordResetOTP } from "@/lib/api";
import Pagination from "@/components/ui/Pagination";
import DateRangeFilter, {
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  matchesDateRange,
} from "@/components/ui/DateRangeFilter";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";

interface UsersManagerProps {
  dict: ReturnType<typeof getDictionary>;
  smsAvailable: boolean;
}

// UsersManager provides admin CRUD, role assignment, lock/unlock, and password reset OTP management.
export default function UsersManager({ dict, smsAvailable }: UsersManagerProps) {
  const b2b = useB2B();
  const [subTab, setSubTab] = useState<"ACCOUNTS" | "OTPS">("ACCOUNTS");
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [activationFilter, setActivationFilter] = useState("");
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);

  const [otps, setOtps] = useState<PasswordResetOTP[]>([]);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpPage, setOtpPage] = useState(1);
  const [otpTotal, setOtpTotal] = useState(0);
  const [otpTotalPages, setOtpTotalPages] = useState(1);
  const [otpStatusFilter, setOtpStatusFilter] = useState("");
  const [otpSearch, setOtpSearch] = useState("");
  const [otpDateRange, setOtpDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [otpBusyEmail, setOtpBusyEmail] = useState<string | null>(null);
  const [supportOtpModal, setSupportOtpModal] = useState<{ otp: string; email: string; expires_at: string } | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminManagedUser | null>(null);
  const [saving, setSaving] = useState(false);

  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formFullName, setFormFullName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formRole, setFormRole] = useState<"ADMIN" | "SELLER" | "GARAGE" | "CUSTOMER">("CUSTOMER");

  const [resetTarget, setResetTarget] = useState<AdminManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const loadUsers = (targetPage = page) => {
    setLoading(true);
    setLoadError(false);
    adminUsersApi
      .list({
        page: targetPage,
        limit: 50,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        activation: activationFilter || undefined,
        search: search.trim() || undefined,
      })
      .then((res) => {
        setUsers(res.items || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadUsers(page);
  }, [page, roleFilter, statusFilter, activationFilter]);

  const loadOTPs = (targetPage = otpPage) => {
    setOtpLoading(true);
    adminUsersApi
      .listOTPs({
        page: targetPage,
        limit: 50,
        status: otpStatusFilter || undefined,
        search: otpSearch.trim() || undefined,
        date_from: otpDateRange.from || undefined,
        date_to: otpDateRange.to || undefined,
      })
      .then((res) => {
        setOtps(res.items || []);
        setOtpTotal(res.total || 0);
        setOtpTotalPages(res.totalPages || 1);
      })
      .catch(() => {})
      .finally(() => setOtpLoading(false));
  };

  useEffect(() => {
    if (subTab === "OTPS") {
      loadOTPs(otpPage);
    }
  }, [subTab, otpPage, otpStatusFilter, otpDateRange.from, otpDateRange.to]);

  const formatDateTimeDetail = (iso?: string) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  const handleResendOTP = async (email: string) => {
    setOtpBusyEmail(email);
    try {
      const res = await adminUsersApi.resendOTP(email);
      if (res.sent) {
        toast.success(dict.users.otpResentSuccess);
      } else if (res.dev_otp) {
        setSupportOtpModal({ otp: res.dev_otp, email, expires_at: res.expires_at });
      }
      loadOTPs(otpPage);
    } catch {
      toast.error(dict.users.errorToast);
    } finally {
      setOtpBusyEmail(null);
    }
  };

  const handleIssueSupportOTP = async (email: string) => {
    setOtpBusyEmail(email);
    try {
      const res = await adminUsersApi.issueSupportOTP(email);
      setSupportOtpModal(res);
      loadOTPs(otpPage);
    } catch {
      toast.error(dict.users.errorToast);
    } finally {
      setOtpBusyEmail(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) setPage(1);
    else loadUsers(1);
  };

  const openCreate = () => {
    setEditingUser(null);
    setFormEmail("");
    setFormPassword("");
    setFormFullName("");
    setFormPhone("");
    setFormRole("CUSTOMER");
    setIsModalOpen(true);
  };

  const openEdit = (u: AdminManagedUser) => {
    setEditingUser(u);
    setFormEmail(u.email);
    setFormPassword("");
    setFormFullName(u.full_name);
    setFormPhone(u.phone || "");
    setFormRole(u.role);
    setIsModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      if (editingUser) {
        const res = await adminUsersApi.update(editingUser.id, {
          full_name: formFullName.trim(),
          phone: formPhone.trim() || undefined,
          role: formRole,
        });
        setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? res.user : u)));
      } else {
        const res = await adminUsersApi.create({
          email: formEmail.trim(),
          password: formPassword,
          full_name: formFullName.trim(),
          phone: formPhone.trim() || undefined,
          role: formRole,
        });
        setUsers((prev) => [res.user, ...prev]);
      }
      toast.success(dict.users.savedToast);
      setIsModalOpen(false);
    } catch (err) {
      const code = (err as { code?: string }).code;
      toast.error(code === "EMAIL_EXISTS" ? dict.users.emailExists : dict.users.errorToast);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLock = async (u: AdminManagedUser) => {
    try {
      const res = await adminUsersApi.update(u.id, { is_active: !u.is_active });
      setUsers((prev) => prev.map((item) => (item.id === u.id ? res.user : item)));
      toast.info(dict.users.savedToast);
    } catch {
      toast.error(dict.users.errorToast);
    }
  };

  const handleActivation = async (u: AdminManagedUser) => {
    const next = !u.activated;
    if (!next && !window.confirm(dict.users.revokeConfirm.replace("{email}", u.email))) return;
    try {
      await adminUsersApi.setActivation(u.id, next);
      setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, activated: next } : item)));
      toast.success(dict.users.savedToast);
    } catch {
      toast.error(dict.users.errorToast);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 6) return;
    try {
      await adminUsersApi.resetPassword(resetTarget.id, newPassword);
      toast.success(dict.users.resetSuccess);
      setResetTarget(null);
      setNewPassword("");
    } catch {
      toast.error(dict.users.errorToast);
    }
  };

  const filteredUsers = users.filter((u) => matchesDateRange(u.created_at, dateRange));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <UserCog className="h-6 w-6 text-sky-600" />
            <span>{dict.users.title}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{dict.users.subtitle}</p>
        </div>

        {subTab === "ACCOUNTS" && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>{dict.users.createUser}</span>
          </button>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setSubTab("ACCOUNTS")}
          className={`px-3.5 py-2 shrink-0 whitespace-nowrap text-xs font-bold border-b-2 -mb-px transition cursor-pointer ${
            subTab === "ACCOUNTS"
              ? "border-sky-600 text-sky-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          {dict.users.tabAccounts}
        </button>
        <button
          type="button"
          onClick={() => setSubTab("OTPS")}
          className={`px-3.5 py-2 shrink-0 whitespace-nowrap text-xs font-bold border-b-2 -mb-px transition cursor-pointer flex items-center gap-1.5 ${
            subTab === "OTPS"
              ? "border-sky-600 text-sky-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{dict.users.tabOtps}</span>
        </button>
      </div>

      {subTab === "OTPS" ? (
        <>
          <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (otpPage !== 1) setOtpPage(1);
                  else loadOTPs(1);
                }}
                className="flex items-center gap-2 flex-1 max-w-md"
              >
                <div className="flex items-center gap-2 flex-1 bg-slate-50 border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 py-2 transition">
                  <Search className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={otpSearch}
                    onChange={(e) => setOtpSearch(e.target.value)}
                    placeholder={dict.users.otpSearchPlaceholder}
                    className="w-full bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-xs text-slate-800"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
                >
                  {dict.audit.searchBtn}
                </button>
              </form>

              <select
                value={otpStatusFilter}
                onChange={(e) => {
                  setOtpPage(1);
                  setOtpStatusFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="">{dict.filters.allStatuses}</option>
                <option value="PENDING">{dict.users.otpStatusPending}</option>
                <option value="USED">{dict.users.otpStatusUsed}</option>
                <option value="EXPIRED">{dict.users.otpStatusExpired}</option>
              </select>
            </div>
            <DateRangeFilter
              value={otpDateRange}
              onChange={(val) => {
                setOtpPage(1);
                setOtpDateRange(val);
              }}
              labels={dict.filters}
            />
          </div>

          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">{dict.users.otpColEmail}</th>
                    <th className="py-3 px-4">{dict.users.otpColStatus}</th>
                    <th className="py-3 px-4">{dict.users.otpColDelivery}</th>
                    <th className="py-3 px-4">{dict.users.otpColTime}</th>
                    <th className="py-3 px-4 text-right">{dict.users.otpColActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {otpLoading ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        {dict.auth.loading}
                      </td>
                    </tr>
                  ) : otps.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        {dict.users.otpEmpty}
                      </td>
                    </tr>
                  ) : (
                    otps.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{item.email}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {dict.users.otpColIssuedBy}: <span className="font-mono">{item.issued_by}</span> • {dict.users.otpAttemptsLabel}: {item.attempts}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              item.status === "PENDING"
                                ? "bg-sky-50 text-sky-700 border-sky-200"
                                : item.status === "USED"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {item.status === "PENDING"
                              ? dict.users.otpStatusPending
                              : item.status === "USED"
                              ? dict.users.otpStatusUsed
                              : dict.users.otpStatusExpired}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              item.delivery_status === "SENT"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : item.delivery_status === "FAILED"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                          >
                            {item.delivery_status === "SENT"
                              ? dict.users.otpDeliverySent
                              : item.delivery_status === "FAILED"
                              ? dict.users.otpDeliveryFailed
                              : item.delivery_status === "SUPPORT_MANUAL"
                              ? dict.users.otpDeliverySupport
                              : item.delivery_status === "DEV_FALLBACK"
                              ? dict.users.otpDeliveryDev
                              : dict.users.otpDeliveryPending}
                          </span>
                          {item.delivery_error && (
                            <p className="text-[11px] text-rose-600 mt-1 max-w-xs break-words">
                              {item.delivery_error}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 space-y-0.5 whitespace-nowrap">
                          <div>
                            <span className="text-slate-400">{dict.users.otpCreatedLabel}:</span>{" "}
                            <span className="font-mono font-medium text-slate-800">{formatDateTimeDetail(item.created_at)}</span>
                          </div>
                          <div>
                            <span className="text-slate-400">{dict.users.otpExpiresLabel}:</span>{" "}
                            <span className="font-mono font-medium text-slate-800">{formatDateTimeDetail(item.expires_at)}</span>
                          </div>
                          {item.used_at && (
                            <div>
                              <span className="text-slate-400">{dict.users.otpUsedLabel}:</span>{" "}
                              <span className="font-mono font-medium text-emerald-700">{formatDateTimeDetail(item.used_at)}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <RowActionMenu
                            actions={[
                              { key: "resend", label: dict.users.otpResendBtn, disabled: otpBusyEmail === item.email, onClick: () => handleResendOTP(item.email) },
                              { key: "support", label: dict.users.otpSupportBtn, disabled: otpBusyEmail === item.email, onClick: () => handleIssueSupportOTP(item.email) },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={otpPage}
              totalPages={otpTotalPages}
              total={otpTotal}
              limit={50}
              onPageChange={setOtpPage}
            />
          </div>
        </>
      ) : (
        <>

      {/* Filters */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
            <div className="flex items-center gap-2 flex-1 bg-slate-50 border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 py-2 transition">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.users.searchPlaceholder}
                className="w-full bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-xs text-slate-800"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              {dict.audit.searchBtn}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => {
                setPage(1);
                setRoleFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="">{dict.audit.allRoles}</option>
              <option value="ADMIN">ADMIN</option>
              <option value="SELLER">SELLER</option>
              {b2b && <option value="GARAGE">GARAGE</option>}
              <option value="CUSTOMER">CUSTOMER</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="">{dict.filters.allStatuses}</option>
              <option value="ACTIVE">{dict.users.activeStatus}</option>
              <option value="LOCKED">{dict.users.lockedStatus}</option>
            </select>

            {smsAvailable && (
              <select
                value={activationFilter}
                aria-label={dict.users.activationLabel}
                onChange={(e) => {
                  setPage(1);
                  setActivationFilter(e.target.value);
                }}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="">{dict.users.activationAll}</option>
                <option value="ACTIVATED">{dict.users.activated}</option>
                <option value="NOT_ACTIVATED">{dict.users.notActivated}</option>
              </select>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <DateRangeFilter value={dateRange} onChange={setDateRange} labels={dict.filters} />
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{dict.users.colName}</th>
                <th className="py-3 px-4">{dict.users.colPhone}</th>
                <th className="py-3 px-4">{dict.users.colRole}</th>
                <th className="py-3 px-4">{dict.users.colStatus}</th>
                <th className="py-3 px-4">{dict.users.colCreatedAt}</th>
                <th className="py-3 px-4 text-right">{dict.users.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    {dict.auth.loading}
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-red-600">
                    {dict.users.loadError}{" "}
                    <button type="button" onClick={() => loadUsers(page)} className="font-bold underline cursor-pointer">
                      {dict.users.retry}
                    </button>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    {dict.users.empty}
                  </td>
                </tr>
              ) : (
                filteredUsers
                  .filter((u) => b2b || u.role !== "GARAGE")
                  .map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">{u.full_name}</span>
                      <span className="text-[11px] font-mono text-slate-500">{u.email}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">{u.phone || "—"}</td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            u.role === "ADMIN"
                              ? "bg-sky-50 text-sky-700 border-sky-200"
                              : u.role === "SELLER"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : u.role === "GARAGE"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {u.role}
                        </span>
                        {b2b && u.role === "GARAGE" && (
                          u.partner_code ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200 font-mono">
                              {dict.users.partnerLinked}: {u.partner_code}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-slate-50 text-slate-500 border-slate-200">
                              {dict.users.partnerNotLinked}
                            </span>
                          )
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          u.is_active
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}
                      >
                        {u.is_active ? dict.users.activeStatus : dict.users.lockedStatus}
                      </span>
                      {smsAvailable && u.role !== "ADMIN" && (
                        <span className={`mt-1 block text-[10px] font-semibold ${u.activated ? "text-emerald-700" : "text-slate-500"}`}>
                          {u.activated ? dict.users.activated : dict.users.notActivated}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDate(u.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <RowActionMenu
                        actions={[
                          { key: "edit", label: dict.users.editUser, onClick: () => openEdit(u) },
                          ...(!smsAvailable || u.role === "ADMIN"
                            ? []
                            : [{ key: "activation", label: u.activated ? dict.users.revokeBtn : dict.users.activateBtn, danger: u.activated === true, onClick: () => handleActivation(u) }]),
                          { key: "reset", label: dict.users.resetPassword, onClick: () => { setResetTarget(u); setNewPassword(""); } },
                          { key: "lock", label: u.is_active ? dict.users.lockBtn : dict.users.unlockBtn, danger: u.is_active, onClick: () => handleToggleLock(u) },
                        ]}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          limit={50}
          onPageChange={setPage}
        />
      </div>
        </>
      )}

      {/* Support OTP One-Time Display Modal */}
      {supportOtpModal && (
        <ModalOverlay onClose={() => setSupportOtpModal(null)}>
          <div className="bg-white rounded-lg max-w-md w-full p-6 border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">{dict.users.otpSupportModalTitle}</h3>
              <button
                type="button"
                onClick={() => setSupportOtpModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{dict.users.otpSupportModalDesc}</p>
            <div className="p-4 rounded-lg bg-sky-50 border border-sky-200 text-center space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600">{supportOtpModal.email}</div>
              <div className="text-3xl font-mono font-black tracking-[0.35em] text-sky-700">
                {supportOtpModal.otp}
              </div>
              <div className="text-[11px] text-slate-500">
                {dict.users.otpExpiresLabel}: <span className="font-mono font-semibold">{formatDateTimeDetail(supportOtpModal.expires_at)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(supportOtpModal.otp);
                toast.success(dict.users.otpCopiedToast);
              }}
              className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{dict.users.otpCopyBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setSupportOtpModal(null)}
              className="w-full py-2.5 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
            >
              {dict.modal.close}
            </button>
          </div>
        </ModalOverlay>
      )}

      {/* Create / Edit User Modal */}
      {isModalOpen && (
        <ModalOverlay onClose={() => setIsModalOpen(false)}>
          <div className="bg-white rounded-lg max-w-md w-full p-6 border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                {editingUser ? dict.users.editUser : dict.users.createUser}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  maxLength={254}
                  disabled={Boolean(editingUser)}
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100 outline-none focus:border-sky-600"
                />
              </div>

              {!editingUser && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.users.passwordLabel}</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={72}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-600"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.users.colName}</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.users.colPhone}</label>
                  <input
                    type="tel"
                    maxLength={15}
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.users.colRole}</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as "ADMIN" | "SELLER" | "GARAGE" | "CUSTOMER")}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:border-sky-600"
                  >
                    <option value="CUSTOMER">CUSTOMER</option>
                    <option value="SELLER">SELLER</option>
                    {b2b && <option value="GARAGE">GARAGE</option>}
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full py-2.5 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  {dict.modal.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{dict.users.saveBtn}</span>
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <ModalOverlay onClose={() => setResetTarget(null)}>
          <div className="bg-white rounded-lg max-w-sm w-full p-6 border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">{dict.users.resetPassword}</h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-slate-600 font-mono">{resetTarget.email}</p>
            <form onSubmit={handleResetPassword} className="space-y-3">
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={dict.users.newPasswordPlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-600"
              />
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="w-full py-2.5 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  {dict.modal.cancel}
                </button>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                >
                  {dict.users.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
