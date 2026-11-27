"use client";

import { useEffect, useState, useTransition } from "react";
import { Plus, Edit2, Trash2, Car, X, Filter, Search } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminVehicleApi, AdminVehicle } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";

interface VehiclesManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

// VehiclesManager provides master automotive vehicle registry controls with year ranges and engines.
export default function VehiclesManager({ dict }: VehiclesManagerProps) {
  const [vehicles, setVehicles] = useState<AdminVehicle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingVehicle, setEditingVehicle] = useState<AdminVehicle | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedMakeFilter, setSelectedMakeFilter] = useState("");
  const [fuelFilter, setFuelFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isPending, startTransition] = useTransition();

  const [formMake, setFormMake] = useState("");
  const [formModel, setFormModel] = useState("");
  const [formYearFrom, setFormYearFrom] = useState(2018);
  const [formYearTo, setFormYearTo] = useState(2024);
  const [formEngine, setFormEngine] = useState("");
  const [formFuelType, setFormFuelType] = useState("GASOLINE");

  const fetchVehicles = async (make?: string) => {
    try {
      setIsLoading(true);
      const res = await adminVehicleApi.getVehicles(make);
      setVehicles(res.vehicles || []);
    } catch {
      // Retain existing vehicles
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles(selectedMakeFilter);
  }, [selectedMakeFilter]);

  const handleOpenCreateModal = () => {
    setEditingVehicle(null);
    setFormMake(selectedMakeFilter || "Toyota");
    setFormModel("");
    setFormYearFrom(2018);
    setFormYearTo(2024);
    setFormEngine("1.5L 2NR-FE (Xăng)");
    setFormFuelType("GASOLINE");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (v: AdminVehicle) => {
    setEditingVehicle(v);
    setFormMake(v.make);
    setFormModel(v.model);
    setFormYearFrom(v.year_from);
    setFormYearTo(v.year_to);
    setFormEngine(v.engine);
    setFormFuelType(v.fuel_type || "GASOLINE");
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(dict.vehicleManager.deleteConfirm)) return;
    try {
      await adminVehicleApi.deleteVehicle(id);
      setVehicles((prev) => prev.filter((v) => v.id !== id));
      toast.success(dict.toast.vehicleDeleted);
    } catch {
      toast.error(dict.toast.vehicleError);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formMake.trim() || !formModel.trim() || !formEngine.trim()) return;

    startTransition(async () => {
      try {
        if (editingVehicle) {
          const res = await adminVehicleApi.updateVehicle(editingVehicle.id, {
            make: formMake.trim(),
            model: formModel.trim(),
            year_from: Number(formYearFrom) || 2000,
            year_to: Number(formYearTo) || 2024,
            engine: formEngine.trim(),
            fuel_type: formFuelType,
          });
          setVehicles((prev) =>
            prev.map((v) => (v.id === editingVehicle.id ? res.vehicle : v))
          );
        } else {
          const res = await adminVehicleApi.createVehicle({
            make: formMake.trim(),
            model: formModel.trim(),
            year_from: Number(formYearFrom) || 2000,
            year_to: Number(formYearTo) || 2024,
            engine: formEngine.trim(),
            fuel_type: formFuelType,
          });
          setVehicles((prev) => [...prev, res.vehicle]);
        }
        toast.success(dict.toast.vehicleSaved);
        setIsModalOpen(false);
      } catch {
        toast.error(dict.toast.vehicleError);
      }
    });
  };

  const makes = Array.from(new Set(vehicles.map((v) => v.make))).sort();
  const filteredVehicles = vehicles.filter((v) => {
    if (fuelFilter !== "ALL" && v.fuel_type !== fuelFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      if (
        !v.make.toLowerCase().includes(q) &&
        !v.model.toLowerCase().includes(q) &&
        !v.engine.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Car className="h-5 w-5 text-sky-600" />
            {dict.vehicleManager.title}
          </h2>
          <p className="text-xs text-slate-500 mt-1">{dict.vehicleManager.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-white border border-slate-300 focus-within:border-sky-600 rounded-lg px-2.5 py-1.5 text-xs transition">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={dict.filters.searchKeyword}
              className="w-36 sm:w-44 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-xs text-slate-800 placeholder-slate-400"
            />
          </div>
          <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={selectedMakeFilter}
              onChange={(e) => setSelectedMakeFilter(e.target.value)}
              className="bg-transparent text-slate-700 font-semibold outline-none cursor-pointer"
            >
              <option value="">{dict.fitment.filterPlaceholder}</option>
              {makes.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <select
            value={fuelFilter}
            onChange={(e) => setFuelFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 font-semibold outline-none cursor-pointer"
          >
            <option value="ALL">{dict.filters.allFuels}</option>
            <option value="GASOLINE">GASOLINE</option>
            <option value="DIESEL">DIESEL</option>
            <option value="HYBRID">HYBRID</option>
            <option value="EV">EV</option>
          </select>
          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {dict.vehicleManager.addVehicle}
          </button>
        </div>
      </div>

      {/* Vehicles Content: Mobile Cards + Desktop Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Mobile View (< 640px) */}
        <div className="block sm:hidden divide-y divide-slate-100">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400">...</div>
          ) : filteredVehicles.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs px-4">
              {dict.vehicleManager.empty}
            </div>
          ) : (
            filteredVehicles.map((v) => (
              <div key={v.id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-md text-xs">
                      {v.make}
                    </span>
                    <span className="font-black text-slate-900 text-sm">{v.model}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditModal(v)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                      title={dict.vehicleManager.edit}
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(v.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title={dict.vehicleManager.delete}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="text-xs text-slate-600 font-medium">
                  {v.engine}
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="font-mono bg-slate-100 px-2 py-0.5 rounded-md font-bold">
                    {v.year_from} - {v.year_to}
                  </span>
                  <span className="uppercase text-[10px] tracking-wider font-bold bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                    {v.fuel_type}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop View (>= 640px) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[760px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-32 whitespace-nowrap">{dict.vehicleManager.make}</th>
                <th className="py-3 px-4 w-36 whitespace-nowrap">{dict.vehicleManager.model}</th>
                <th className="py-3 px-4 w-32 whitespace-nowrap">{dict.vehicleManager.yearRange}</th>
                <th className="py-3 px-4 whitespace-nowrap">{dict.vehicleManager.engine}</th>
                <th className="py-3 px-4 w-28 whitespace-nowrap">{dict.vehicleManager.fuelType}</th>
                <th className="py-3 px-4 w-24 text-right whitespace-nowrap">{dict.vehicleManager.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    ...
                  </td>
                </tr>
              ) : filteredVehicles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    {dict.vehicleManager.empty}
                  </td>
                </tr>
              ) : (
                filteredVehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-md text-[11px]">
                        {v.make}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {v.model}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-600 whitespace-nowrap">
                      {v.year_from} - {v.year_to}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {v.engine}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="uppercase text-[10px] tracking-wider font-bold bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                        {v.fuel_type}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEditModal(v)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title={dict.vehicleManager.edit}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(v.id)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title={dict.vehicleManager.delete}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black uppercase text-slate-900 tracking-wider flex items-center gap-2">
                <Car className="h-4 w-4 text-sky-600" />
                {editingVehicle ? dict.vehicleManager.editVehicle : dict.vehicleManager.addVehicle}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="my-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.vehicleManager.make} *</label>
                  <input
                    type="text"
                    required
                    placeholder="Toyota / Honda / Ford..."
                    value={formMake}
                    onChange={(e) => setFormMake(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.vehicleManager.model} *</label>
                  <input
                    type="text"
                    required
                    placeholder="Vios / Camry / Ranger..."
                    value={formModel}
                    onChange={(e) => setFormModel(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.vehicleManager.yearFrom}</label>
                  <input
                    type="number"
                    min={1970}
                    max={2030}
                    value={formYearFrom}
                    onChange={(e) => setFormYearFrom(Number(e.target.value) || 2000)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.vehicleManager.yearTo}</label>
                  <input
                    type="number"
                    min={1970}
                    max={2030}
                    value={formYearTo}
                    onChange={(e) => setFormYearTo(Number(e.target.value) || 2024)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.vehicleManager.engine} *</label>
                <input
                  type="text"
                  required
                  placeholder="VD: 1.5L 2NR-FE (Xăng) / 2.0L Turbo..."
                  value={formEngine}
                  onChange={(e) => setFormEngine(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.vehicleManager.fuelType}</label>
                <select
                  value={formFuelType}
                  onChange={(e) => setFormFuelType(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-bold"
                >
                  <option value="GASOLINE">GASOLINE (Xăng)</option>
                  <option value="DIESEL">DIESEL (Dầu)</option>
                  <option value="HYBRID">HYBRID (Xăng lai Điện)</option>
                  <option value="ELECTRIC">ELECTRIC (Thuần Điện)</option>
                </select>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold rounded-xl transition cursor-pointer"
                >
                  {dict.vehicleManager.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isPending || !formMake.trim() || !formModel.trim() || !formEngine.trim()}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-xl transition cursor-pointer shadow-xs"
                >
                  {dict.vehicleManager.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
