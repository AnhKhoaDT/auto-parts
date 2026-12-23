"use client";
import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminB2bApi, UnlinkedGarageUser } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import { GARAGE_TIERS } from "./garageOptions";

interface Props {
  dict: ReturnType<typeof getDictionary>;
  onClose: () => void;
  onCreated: () => void;
}

const NEW_ACCOUNT = "__NEW__";
const field = "w-full min-h-[40px] rounded-lg border border-slate-300 focus:border-sky-600 px-3 outline-none bg-white";

// CreateGarageModal onboards a partner garage by linking an existing account or creating one.
export default function CreateGarageModal({ dict, onClose, onCreated }: Props) {
  const b = dict.b2b;
  const [users, setUsers] = useState<UnlinkedGarageUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [manager, setManager] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [province, setProvince] = useState("");
  const [tier, setTier] = useState<string>("GOLD");
  const [discount, setDiscount] = useState(15);
  const [creditLimit, setCreditLimit] = useState(50_000_000);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminB2bApi
      .listUnlinkedUsers()
      .then((res) => setUsers(res.users || []))
      .catch(() => setUsers([]))
      .finally(() => setLoadingUsers(false));
  }, []);

  const pickAccount = (val: string) => {
    setUserId(val);
    const found = users.find((u) => u.id === val);
    if (found) {
      setName(found.full_name || "");
      setManager(found.full_name || "");
      setPhone(found.phone || "");
    }
  };

  const pickTier = (key: string) => {
    setTier(key);
    const preset = GARAGE_TIERS.find((t) => t.key === key);
    if (preset) {
      setDiscount(preset.discount);
      setCreditLimit(preset.creditLimit);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isNew = userId === NEW_ACCOUNT;
    if (!userId || !name.trim() || !phone.trim() || (isNew && (!email.trim() || password.length < 8))) {
      toast.error(b.formInvalid);
      return;
    }
    setSaving(true);
    try {
      await adminB2bApi.createGarage({
        user_id: isNew ? undefined : userId,
        email: isNew ? email.trim() : undefined,
        password: isNew ? password : undefined,
        code: code.trim(),
        name: name.trim(),
        manager_name: manager.trim(),
        phone: phone.trim(),
        address: address.trim(),
        province: province.trim(),
        tier,
        discount_percent: Math.round(discount),
        credit_limit: Math.round(creditLimit),
        current_debt: 0,
      });
      toast.success(b.garageSaved);
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : b.garageError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose}>
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-lg border border-slate-200 space-y-3 text-xs text-slate-900"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="text-base font-black">{b.addGarage}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.orders.closeModal}
            className="p-2 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <label className="block">
          <span className="block font-bold text-slate-700 mb-1">{b.selectGarageAccount} *</span>
          {loadingUsers ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{b.loadingGarageAccounts}</span>
            </div>
          ) : (
            <select value={userId} onChange={(e) => pickAccount(e.target.value)} className={field}>
              <option value="">--</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.email})
                </option>
              ))}
              <option value={NEW_ACCOUNT}>+ {b.createNewAccountOption}</option>
            </select>
          )}
          {!loadingUsers && users.length === 0 && (
            <span className="block mt-1 text-[11px] text-slate-500">{b.noUnlinkedAccounts}</span>
          )}
        </label>
        {userId === NEW_ACCOUNT && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-3 border border-slate-200">
            <input
              type="email"
              placeholder={b.loginEmail}
              aria-label={b.loginEmail}
              value={email}
              maxLength={120}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
            />
            <input
              type="password"
              minLength={8}
              placeholder={b.loginPassword}
              aria-label={b.loginPassword}
              value={password}
              maxLength={72}
              onChange={(e) => setPassword(e.target.value)}
              className={field}
            />
          </div>
        )}
        <input
          type="text"
          placeholder={b.codeLabel}
          aria-label={b.codeLabel}
          value={code}
          maxLength={32}
          onChange={(e) => setCode(e.target.value)}
          className={`${field} font-mono`}
        />
        <input
          type="text"
          placeholder={`${b.garageName} *`}
          aria-label={b.garageName}
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          className={field}
        />
        <input
          type="text"
          placeholder={b.manager}
          aria-label={b.manager}
          value={manager}
          maxLength={100}
          onChange={(e) => setManager(e.target.value)}
          className={field}
        />
        <input
          type="tel"
          placeholder={`${b.phone} *`}
          aria-label={b.phone}
          value={phone}
          maxLength={15}
          onChange={(e) => setPhone(e.target.value)}
          className={`${field} font-mono`}
        />
        <input
          type="text"
          placeholder={b.provinceLabel}
          aria-label={b.provinceLabel}
          value={province}
          maxLength={80}
          onChange={(e) => setProvince(e.target.value)}
          className={field}
        />
        <input
          type="text"
          placeholder={b.addressLabel}
          aria-label={b.addressLabel}
          value={address}
          maxLength={300}
          onChange={(e) => setAddress(e.target.value)}
          className={field}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="block font-bold text-slate-700 mb-1">{b.tier}</span>
            <select value={tier} onChange={(e) => pickTier(e.target.value)} className={field}>
              {GARAGE_TIERS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.key}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block font-bold text-slate-700 mb-1">{b.discount} (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
              className={`${field} font-mono`}
            />
          </label>
          <label className="block">
            <span className="block font-bold text-slate-700 mb-1">{b.creditLimit}</span>
            <input
              type="number"
              min={0}
              step={1000000}
              value={creditLimit}
              onChange={(e) => setCreditLimit(Number(e.target.value))}
              className={`${field} font-mono`}
            />
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
          >
            {dict.orders.closeModal}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {b.saveGarage}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}
