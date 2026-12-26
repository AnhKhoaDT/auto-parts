"use client";

import { useEffect, useState, useCallback } from "react";
import { useModalDismiss } from "@/hooks/useModalDismiss";
import Link from "next/link";
import {
  Calendar,
  Wrench,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Trash2,
  Clock,
  Car,
  CheckCircle2,
  Gauge,
  X,
  RotateCw,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  catalogApi,
  UserVehicle,
  User,
  MaintenanceMilestone,
  VehicleServiceLog,
} from "@/lib/api";

interface MaintenanceBookTabProps {
  dict: ReturnType<typeof getDictionary>;
  vehicles: UserVehicle[];
  activeCarFilter?: string;
  user?: User | null;
}

// In-memory cache map for milestones keyed by make_model to prevent re-fetching on tab switch
const milestoneMemoryCache = new Map<string, MaintenanceMilestone[]>();
// In-memory cache map for vehicle service logs keyed by vehicleId
const serviceLogMemoryCache = new Map<string, VehicleServiceLog[]>();

// MaintenanceBookTab composes admin-curated milestones with custom customer service logs.
export default function MaintenanceBookTab({
  dict,
  vehicles,
  user,
}: MaintenanceBookTabProps) {
  const hp = dict.hoSoPage;

  // Selected vehicle in Garage
  const defaultCar = vehicles.find((v) => v.is_default) || vehicles[0];
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    defaultCar ? defaultCar.id : "general"
  );

  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId) || defaultCar;

  // Odometer (ODO) state for active car
  const [currentOdo, setCurrentOdo] = useState<number | null>(null);
  const [odoInput, setOdoInput] = useState<string>("");

  const cacheKey = `${activeVehicle?.make || "ALL"}_${activeVehicle?.model || "ALL"}`.toLowerCase();
  const vId = activeVehicle ? activeVehicle.id : "general";

  // Milestones and logs initialized synchronously from memory cache if available
  const [milestones, setMilestones] = useState<MaintenanceMilestone[]>(() => {
    return milestoneMemoryCache.get(cacheKey) || [];
  });
  const [serviceLogs, setServiceLogs] = useState<VehicleServiceLog[]>(() => {
    return serviceLogMemoryCache.get(vId) || [];
  });
  const [isLoadingMilestones, setIsLoadingMilestones] = useState(() => {
    return !milestoneMemoryCache.has(cacheKey);
  });

  // Modal log state
  const [isModalOpen, setIsModalOpen] = useState(false);
  useModalDismiss(isModalOpen, () => setIsModalOpen(false));
  const [logTitle, setLogTitle] = useState("");
  const [logMileage, setLogMileage] = useState(0);
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [logItems, setLogItems] = useState("");
  const [logGarage, setLogGarage] = useState("");
  const [logCost, setLogCost] = useState(0);
  const [logNotes, setLogNotes] = useState("");

  // Sync vehicle ODO from local storage when active vehicle changes
  useEffect(() => {
    setCurrentOdo(null);
    setOdoInput("");
    if (activeVehicle) {
      const savedOdo = localStorage.getItem(`kv_odo_${activeVehicle.id}`);
      if (savedOdo) {
        const val = parseInt(savedOdo, 10);
        if (!isNaN(val)) {
          setCurrentOdo(val);
          setOdoInput(val.toString());
        }
      }
    }
  }, [activeVehicle]);

  // Load curated milestones with memory cache support
  const loadMilestones = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh && milestoneMemoryCache.has(cacheKey)) {
        setMilestones(milestoneMemoryCache.get(cacheKey)!);
        setIsLoadingMilestones(false);
        return;
      }

      setIsLoadingMilestones(true);
      try {
        const make = activeVehicle ? activeVehicle.make : "";
        const model = activeVehicle ? activeVehicle.model : "";
        const res = await catalogApi.getMaintenanceMilestones(make, model);
        const data = res?.milestones || [];
        milestoneMemoryCache.set(cacheKey, data);
        setMilestones(data);
      } catch {
        if (!milestoneMemoryCache.has(cacheKey)) {
          setMilestones([]);
        }
      } finally {
        setIsLoadingMilestones(false);
      }
    },
    [cacheKey, activeVehicle]
  );

  useEffect(() => {
    loadMilestones(false);
  }, [loadMilestones]);

  const loadLocalLogs = (targetId: string) => {
    try {
      const raw = localStorage.getItem(`kv_service_logs_${targetId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        serviceLogMemoryCache.set(targetId, parsed);
        setServiceLogs(parsed);
      } else {
        setServiceLogs([]);
      }
    } catch {
      setServiceLogs([]);
    }
  };

  // Load recorded service logs from cache, backend or local storage
  const loadServiceLogs = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh && serviceLogMemoryCache.has(vId)) {
        setServiceLogs(serviceLogMemoryCache.get(vId)!);
        return;
      }

      if (user && !vId.startsWith("local-")) {
        try {
          const res = await catalogApi.getServiceLogs(vId);
          if (res?.logs) {
            serviceLogMemoryCache.set(vId, res.logs);
            setServiceLogs(res.logs);
            return;
          }
        } catch {
          // Fallback to local
        }
      }
      loadLocalLogs(vId);
    },
    [vId, user]
  );

  useEffect(() => {
    loadServiceLogs(false);
  }, [loadServiceLogs]);

  const handleUpdateOdo = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(odoInput, 10);
    if (!isNaN(val) && val >= 0) {
      setCurrentOdo(val);
      if (activeVehicle) {
        localStorage.setItem(`kv_odo_${activeVehicle.id}`, val.toString());
      }
    }
  };

  // Open modal with pre-selected milestone template
  const handleOpenLogModal = (preset?: MaintenanceMilestone) => {
    if (preset) {
      setLogTitle(preset.title);
      setLogMileage(preset.interval_km);
      setLogItems(preset.items.join("\n"));
    } else {
      setLogTitle("");
      setLogMileage(currentOdo ?? 0);
      setLogItems("");
    }
    setLogDate(new Date().toISOString().slice(0, 10));
    setLogGarage("");
    setLogCost(0);
    setLogNotes("");
    setIsModalOpen(true);
  };

  // Save new maintenance log
  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logTitle.trim()) return;

    const vId = activeVehicle ? activeVehicle.id : "general";
    const itemsArray = logItems
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      user_vehicle_id: vId,
      service_date: logDate,
      mileage: logMileage,
      title: logTitle.trim(),
      service_items: itemsArray,
      garage_name: logGarage.trim() || undefined,
      cost: logCost || 0,
      notes: logNotes.trim() || undefined,
    };

    if (user && !vId.startsWith("local-")) {
      try {
        const res = await catalogApi.addServiceLog(payload);
        if (res?.log) {
          const updated = [res.log, ...serviceLogs];
          setServiceLogs(updated);
          serviceLogMemoryCache.set(vId, updated);
        }
      } catch {
        saveLocalLog(vId, payload);
      }
    } else {
      saveLocalLog(vId, payload);
    }

    setIsModalOpen(false);
  };

  const saveLocalLog = (targetId: string, payload: Omit<VehicleServiceLog, "id" | "user_id" | "user_vehicle_id" | "created_at">) => {
    const newLog: VehicleServiceLog = {
      id: `local-log-${Date.now()}`,
      user_id: user?.id || "guest",
      user_vehicle_id: targetId,
      service_date: payload.service_date,
      mileage: payload.mileage,
      title: payload.title,
      service_items: payload.service_items,
      garage_name: payload.garage_name || "",
      cost: payload.cost || 0,
      notes: payload.notes || "",
      created_at: new Date().toISOString(),
    };
    const updated = [newLog, ...serviceLogs];
    setServiceLogs(updated);
    serviceLogMemoryCache.set(targetId, updated);
    try {
      localStorage.setItem(`kv_service_logs_${targetId}`, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const handleDeleteLog = async (id: string) => {
    const targetId = activeVehicle ? activeVehicle.id : "general";
    if (user && !id.startsWith("local-")) {
      try {
        await catalogApi.deleteServiceLog(id);
      } catch {
        // Ignore
      }
    }
    const updated = serviceLogs.filter((l) => l.id !== id);
    setServiceLogs(updated);
    serviceLogMemoryCache.set(targetId, updated);
    try {
      localStorage.setItem(`kv_service_logs_${targetId}`, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  return (
    <div className="space-y-6">
      {/* 01. Header Card with Vehicle Selector & ODO Controller */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                {hp.maintenanceTitle}
              </h2>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                <ShieldCheck className="h-3 w-3 text-emerald-600" />
                <span>{hp.standardWarranty100}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              {hp.maintenanceSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleOpenLogModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-xs shrink-0 self-start lg:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>{hp.addServiceLogBtn}</span>
          </button>
        </div>

        {/* Vehicle Quick Switcher if user has saved vehicles */}
        {vehicles.length > 0 && (
          <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 pb-1 sm:pb-0">
              <span className="text-xs font-bold text-slate-500 shrink-0">
                {hp.selectVehicleToView}
              </span>
              {vehicles.map((v) => {
                const isSelected = v.id === selectedVehicleId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVehicleId(v.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 flex items-center gap-1.5 ${
                      isSelected
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                    }`}
                  >
                    <Car className="h-3.5 w-3.5" />
                    <span>{v.make} {v.model} ({v.year})</span>
                  </button>
                );
              })}
            </div>

            {/* ODO Meter Adjustment Form */}
            <form onSubmit={handleUpdateOdo} className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
                <Gauge className="h-3.5 w-3.5 text-sky-600" />
                <span>{hp.currentOdoLabel}:</span>
              </span>
              <input
                type="number"
                value={odoInput}
                onChange={(e) => setOdoInput(e.target.value)}
                className="w-24 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 focus:border-sky-600 outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                {hp.save}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* 02. Curated Maintenance Milestones Pipeline */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span>
              {activeVehicle
                ? hp.recommendedForVehicle.replace(
                    "{vehicle}",
                    `${activeVehicle.make} ${activeVehicle.model}`
                  )
                : hp.curatedByAdmin}
            </span>
          </h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-mono">
              {hp.currentOdoBadge} <strong className="text-slate-900">{currentOdo === null ? hp.odoUnknown : `${currentOdo.toLocaleString("vi-VN")} KM`}</strong>
            </span>
            <button
              type="button"
              onClick={() => loadMilestones(true)}
              title={hp.refreshSchedule}
              className="p-1 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-slate-100 transition"
            >
              <RotateCw className={`h-3.5 w-3.5 ${isLoadingMilestones ? "animate-spin text-sky-600" : ""}`} />
            </button>
          </div>
        </div>

        {isLoadingMilestones ? (
          <div className="p-8 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
            <div className="w-5 h-5 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <span>{hp.loadingSchedule}</span>
          </div>
        ) : milestones.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 bg-white rounded-xl border border-dashed border-slate-300 space-y-2">
            <Calendar className="h-8 w-8 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-700">{hp.noMilestones}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {milestones.map((m) => {
              // Without a reading nothing can be called due.
              const kmUntilDue = currentOdo === null ? null : m.interval_km - currentOdo;
              const isOverdue = kmUntilDue !== null && kmUntilDue <= 0;
              const isUpcoming = !isOverdue && kmUntilDue !== null && kmUntilDue <= 2500;

              return (
                <div
                  key={m.id}
                  className={`p-5 rounded-xl border transition flex flex-col justify-between ${
                    isOverdue
                      ? "border-amber-300 bg-amber-50/40"
                      : isUpcoming
                      ? "border-sky-300 bg-sky-50/40"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                            m.is_major
                              ? "bg-rose-100 text-rose-700"
                              : "bg-sky-100 text-sky-700"
                          }`}
                        >
                          <Calendar className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                            {m.title}
                          </h4>
                          <span className="text-[10px] text-slate-500 font-medium">
                            {hp.intervalEvery.replace("{km}", m.interval_km.toLocaleString("vi-VN"))}
                          </span>
                        </div>
                      </div>

                      {/* Status Badge */}
                      {isOverdue ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
                          <AlertTriangle className="h-3 w-3 text-amber-600" />
                          <span>{hp.statusOverdue}</span>
                        </span>
                      ) : isUpcoming ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 border border-sky-200 shrink-0">
                          <Clock className="h-3 w-3 text-sky-600" />
                          <span>{hp.statusUpcoming.replace("{km}", kmUntilDue.toLocaleString("vi-VN"))}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0">
                          <span>{hp.statusFuture}</span>
                        </span>
                      )}
                    </div>

                    {m.description && (
                      <p className="text-xs text-slate-600 leading-relaxed italic">
                        {m.description}
                      </p>
                    )}

                    {/* Tasks Checklist */}
                    <div className="pt-1">
                      <span className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        {hp.inspectionItems}
                      </span>
                      <ul className="text-xs text-slate-700 space-y-1.5 list-disc list-inside">
                        {m.items.map((it, idx) => (
                          <li key={idx}>{it}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Recommended Auto Parts */}
                    {m.recommended_parts && m.recommended_parts.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/60">
                        <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                          {hp.recommendedParts}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {m.recommended_parts.map((p, idx) => (
                            <Link
                              key={idx}
                              href={`/phu-tung?q=${encodeURIComponent(p.split(" ")[0])}`}
                              className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-sky-500 hover:text-sky-600 transition"
                            >
                              {p} &rarr;
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Pre-fill Log Button */}
                  <div className="pt-4 mt-3 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleOpenLogModal(m)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-sky-600 hover:text-sky-700 transition"
                    >
                      <span>{hp.recordThisMilestone}</span>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 03. Actual Vehicle Service History Records */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-sky-600" />
              <span>{hp.serviceHistoryTitle}</span>
            </h3>
            <span className="text-xs text-slate-500">
              {activeVehicle
                ? hp.vehicleRecord
                    .replace("{vehicle}", `${activeVehicle.make} ${activeVehicle.model}`)
                    .replace("{plate}", activeVehicle.license_plate || hp.noLicensePlate)
                : hp.allVehicles}
            </span>
          </div>

          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
            {hp.serviceLogsCount.replace("{count}", serviceLogs.length.toString())}
          </span>
        </div>

        {serviceLogs.length === 0 ? (
          <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60">
            <Wrench className="h-8 w-8 text-slate-500 mx-auto mb-2" />
            <p className="text-xs text-slate-500 max-w-md mx-auto mb-4">
              {hp.noServiceLogs}
            </p>
            <button
              type="button"
              onClick={() => handleOpenLogModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>{hp.addServiceLogBtn}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {serviceLogs.map((log) => (
              <div
                key={log.id}
                className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                      {log.title}
                    </h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                      ODO: {log.mileage.toLocaleString("vi-VN")} KM
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {hp.serviceDateLabel} {log.service_date}
                    </span>
                  </div>

                  {log.garage_name && (
                    <p className="text-xs text-slate-600 font-medium">
                      {hp.serviceLocationLabel} <strong className="text-slate-800">{log.garage_name}</strong>
                    </p>
                  )}

                  {log.service_items && log.service_items.length > 0 && (
                    <div className="text-xs text-slate-600 pt-1">
                      <span className="text-slate-500 font-semibold">{hp.serviceDetailsLabel} </span>
                      <span>{log.service_items.join(" • ")}</span>
                    </div>
                  )}

                  {log.notes && (
                    <p className="text-xs text-slate-500 italic mt-0.5">
                      {hp.notesLabel} {log.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                  {log.cost > 0 && (
                    <span className="text-xs font-black text-slate-900">
                      {formatVnd(log.cost)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteLog(log.id)}
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                    title={hp.deleteLog}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 04. Modal Form: Add or Custom Service Event */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 shadow-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Wrench className="h-5 w-5 text-sky-600" />
                <span>{hp.modalLogTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLog} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {hp.selectMilestonePreset}
                </label>
                <select
                  value={logTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLogTitle(val);
                    const matched = milestones.find((m) => m.title === val);
                    if (matched) {
                      setLogMileage(matched.interval_km);
                      setLogItems(matched.items.join("\n"));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:border-sky-600 outline-none"
                >
                  <option value="">-- {hp.customMilestone} --</option>
                  {milestones.map((m) => (
                    <option key={m.id} value={m.title}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>

              {!milestones.some((m) => m.title === logTitle) && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {hp.customTitleLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={logTitle}
                    onChange={(e) => setLogTitle(e.target.value)}
                    placeholder={hp.customTitlePlaceholder}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {hp.mileageAtService} *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={logMileage}
                    onChange={(e) => setLogMileage(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {hp.serviceDate} *
                  </label>
                  <input
                    type="date"
                    required
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {hp.performedBy}
                </label>
                <input
                  type="text"
                  value={logGarage}
                  onChange={(e) => setLogGarage(e.target.value)}
                  placeholder={hp.performedByPlaceholder}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {hp.itemsDoneLabel}
                </label>
                <textarea
                  rows={3}
                  value={logItems}
                  onChange={(e) => setLogItems(e.target.value)}
                  placeholder={hp.itemsDonePlaceholder}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {hp.serviceCost}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={logCost}
                    onChange={(e) => setLogCost(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {hp.notes}
                  </label>
                  <input
                    type="text"
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder={hp.notesPlaceholder}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:border-sky-600 outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 transition"
                >
                  {hp.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-sm"
                >
                  {hp.saveLog}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
