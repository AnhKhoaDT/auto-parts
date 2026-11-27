"use client";

import { useEffect, useState } from "react";
import {
  UserCog,
  Plus,
  Search,
  Edit2,
  KeyRound,
  Lock,
  Unlock,
  X,
  Save,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminUsersApi, AdminManagedUser } from "@/lib/api";
import Pagination from "@/components/ui/Pagination";
import DateRangeFilter, {
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  matchesDateRange,
} from "@/components/ui/DateRangeFilter";
import { toast } from "@/components/ui/ToastProvider";

interface UsersManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

// UsersManager provides admin CRUD, role assignment, lock/unlock, and password reset for user accounts.
export default function UsersManager({ dict }: UsersManagerProps) {
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminManagedUser | null>(null);
  const [saving, setSaving] = useState(false);

  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formFullName, setFormFullName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formRole, setFormRole] = useState<"ADMIN" | "GARAGE" | "CUSTOMER">("CUSTOMER");

  const [resetTarget, setResetTarget] = useState<AdminManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const loadUsers = (targetPage = page) => {
    setLoading(true);
    adminUsersApi
      .list({
        page: targetPage,
        limit: 50,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      })
      .then((res) => {
        setUsers(res.items || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadUsers(page);
  }, [page, roleFilter, statusFilter]);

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
    } catch {
      toast.error(dict.users.errorToast);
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

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>{dict.users.createUser}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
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
              <option value="GARAGE">GARAGE</option>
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
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <DateRangeFilter value={dateRange} onChange={setDateRange} labels={dict.filters} />
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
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
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    {dict.users.empty}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">{u.full_name}</span>
                      <span className="text-[11px] font-mono text-slate-500">{u.email}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">{u.phone || "—"}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          u.role === "ADMIN"
                            ? "bg-sky-50 text-sky-700 border-sky-200"
                            : u.role === "GARAGE"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {u.role}
                      </span>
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
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(u.created_at).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          title={dict.users.editUser}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword("");
                          }}
                          title={dict.users.resetPassword}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleLock(u)}
                          title={u.is_active ? dict.users.lockBtn : dict.users.unlockBtn}
                          className={`p-1.5 rounded-lg border cursor-pointer ${
                            u.is_active
                              ? "border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              : "border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                          }`}
                        >
                          {u.is_active ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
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

      {/* Create / Edit User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 border border-slate-200 space-y-4 text-xs">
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
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.users.colPhone}</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.users.colRole}</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as "ADMIN" | "GARAGE" | "CUSTOMER")}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:border-sky-600"
                  >
                    <option value="CUSTOMER">CUSTOMER</option>
                    <option value="GARAGE">GARAGE</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{dict.users.saveBtn}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 border border-slate-200 space-y-4 text-xs">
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
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
              >
                {dict.users.saveBtn}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
