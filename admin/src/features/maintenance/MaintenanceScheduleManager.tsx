"use client";

import { useEffect, useState } from "react";
import {
  Wrench,
  Plus,
  Search,
  Calendar,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  X,
  AlertTriangle,
  Car,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminMaintenanceApi, MaintenanceMilestone } from "@/lib/api";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import { toast } from "@/components/ui/ToastProvider";

interface MaintenanceScheduleManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

// MaintenanceScheduleManager allows garage engineers to curate vehicle-specific maintenance milestones.
export default function MaintenanceScheduleManager({ dict }: MaintenanceScheduleManagerProps) {
  const mt = dict.maintenance;
  const [milestones, setMilestones] = useState<MaintenanceMilestone[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedMake, setSelectedMake] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Create milestone modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [make, setMake] = useState("Toyota");
  const [model, setModel] = useState("Vios");
  const [intervalKm, setIntervalKm] = useState(10000);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [itemsText, setItemsText] = useState("");
  const [partsText, setPartsText] = useState("");
  const [isMajor, setIsMajor] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    loadMilestones();
  }, []);

  const loadMilestones = async () => {
    setLoading(true);
    try {
      const res = await adminMaintenanceApi.getMilestones();
      if (res?.milestones) setMilestones(res.milestones);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  const openForm = (item?: MaintenanceMilestone) => {
    setEditingId(item?.id ?? null);
    setMake(item?.make ?? "Toyota");
    setModel(item?.model ?? "Vios");
    setIntervalKm(item?.interval_km ?? 10000);
    setTitle(item?.title ?? "");
    setDescription(item?.description ?? "");
    setItemsText(item?.items?.join("\n") ?? "");
    setPartsText(item?.recommended_parts?.join("\n") ?? "");
    setIsMajor(item?.is_major ?? false);
    setIsModalOpen(true);
  };

  const removeMilestone = async (item: MaintenanceMilestone) => {
    if (!window.confirm(mt.deleteConfirm.replace("{title}", item.title))) return;
    try {
      await adminMaintenanceApi.deleteMilestone(item.id);
      setMilestones((prev) => prev.filter((x) => x.id !== item.id));
      toast.success(mt.deleted);
    } catch {
      toast.error(mt.actionError);
    }
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || intervalKm <= 0) return;

    setSubmitting(true);
    try {
      const items = itemsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const parts = partsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        make: make.trim() || "ALL",
        model: model.trim() || "ALL",
        interval_km: intervalKm,
        title: title.trim(),
        description: description.trim(),
        items,
        recommended_parts: parts,
        is_major: isMajor,
      };
      const res = editingId
        ? await adminMaintenanceApi.updateMilestone(editingId, payload)
        : await adminMaintenanceApi.createMilestone(payload);

      if (res?.milestone) {
        setMilestones((prev) => (editingId ? prev.map((x) => (x.id === editingId ? res.milestone : x)) : [res.milestone, ...prev]));
        setSuccessMsg(mt.successMsg);
        setIsModalOpen(false);
        setTimeout(() => setSuccessMsg(null), 3000);
      }
    } catch {
      toast.error(mt.actionError);
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = milestones.filter((m) => {
    if (selectedMake !== "ALL" && m.make.toLowerCase() !== selectedMake.toLowerCase()) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        m.title.toLowerCase().includes(q) ||
        m.make.toLowerCase().includes(q) ||
        m.model.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {mt.title}
            </h1>
            <span className="text-[10px] font-bold whitespace-nowrap px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
              {mt.badge}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {mt.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-xs shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{mt.addBtn}</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-lg border border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 shrink-0">{mt.makeLabel}</span>
          {["ALL", "Toyota", "Mazda", "Ford", "Honda", "Hyundai"].map((mk) => (
            <button
              key={mk}
              type="button"
              onClick={() => setSelectedMake(mk)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition shrink-0 ${
                selectedMake === mk
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700"
              }`}
            >
              {mk === "ALL" ? mt.allMakes : mk}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={mt.searchPlaceholder}
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:border-sky-600 outline-none"
          />
        </div>
      </div>

      {/* Milestones Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((m) => (
          <div
            key={m.id}
            className={`p-5 rounded-lg border transition flex flex-col justify-between bg-white shadow-xs ${
              m.is_major ? "border-rose-200" : "border-slate-200"
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                  <Car className="h-3 w-3" />
                  <span>
                    {m.make === "ALL" ? mt.generalStandard : `${m.make} ${m.model}`}
                  </span>
                </span>
                <span
                  className={`whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    m.is_major
                      ? "bg-rose-50 text-rose-800 border border-rose-200"
                      : "bg-sky-50 text-sky-800 border border-sky-200"
                  }`}
                >
                  {m.interval_km.toLocaleString("vi-VN")} KM
                </span>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm">{m.title}</h3>
                {m.description && (
                  <p className="text-xs text-slate-500 mt-1 italic leading-relaxed">
                    {m.description}
                  </p>
                )}
              </div>

              {/* Items List */}
              <div className="pt-2 border-t border-slate-100">
                <span className="block text-[11px] font-bold text-slate-700 mb-1">
                  {mt.itemsHeading} ({m.items?.length || 0}):
                </span>
                <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                  {m.items?.map((it, idx) => (
                    <li key={idx}>{it}</li>
                  ))}
                </ul>
              </div>

              {/* Parts */}
              {m.recommended_parts && m.recommended_parts.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    {mt.partsHeading}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {m.recommended_parts.map((p, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-50 text-slate-700 border border-slate-200"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" onClick={() => openForm(m)} className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50">
                {mt.editBtn}
              </button>
              <button type="button" onClick={() => removeMilestone(m)} className="min-h-[44px] rounded-lg border border-rose-200 px-4 text-xs font-bold text-rose-700 hover:bg-rose-50">
                {mt.deleteBtn}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Form Create Milestone */}
      {isModalOpen && (
        <ModalOverlay onClose={() => setIsModalOpen(false)}>
          <div className="relative w-full max-w-lg bg-white border border-slate-200 rounded-lg p-6 shadow-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-sky-600" />
                <span>{editingId ? mt.editTitle : mt.modalTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateMilestone} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{mt.fieldMake}</label>
                  <input
                    type="text"
                    required
                    value={make}
                    onChange={(e) => setMake(e.target.value)}
                    placeholder="VD: Toyota / Ford / Mazda"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{mt.fieldModel}</label>
                  <input
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="VD: Vios / Ranger / CX-5"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{mt.fieldKm}</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={1000}
                    value={intervalKm}
                    onChange={(e) => setIntervalKm(parseInt(e.target.value, 10) || 5000)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                  />
                </div>

                <div className="flex items-center sm:pt-6">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={isMajor}
                      onChange={(e) => setIsMajor(e.target.checked)}
                      className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 h-4 w-4"
                    />
                    <span>{mt.isMajor}</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{mt.fieldTitle}</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={mt.titlePlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{mt.fieldDesc}</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={mt.descPlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {mt.fieldItems}
                </label>
                <textarea
                  rows={4}
                  required
                  value={itemsText}
                  onChange={(e) => setItemsText(e.target.value)}
                  placeholder={mt.itemsPlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {mt.fieldParts}
                </label>
                <textarea
                  rows={2}
                  value={partsText}
                  onChange={(e) => setPartsText(e.target.value)}
                  placeholder={mt.partsPlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 min-h-[44px] rounded-lg border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 transition"
                >
                  {dict.modal.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[44px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-sm"
                >
                  {submitting ? mt.saving : mt.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
