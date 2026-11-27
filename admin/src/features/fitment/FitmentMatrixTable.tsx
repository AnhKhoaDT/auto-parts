"use client";

import { useEffect, useState } from "react";
import { Search, Plus, ArrowUpRight, Car, X, Trash2 } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  adminFitmentApi,
  adminVehicleApi,
  FitmentPartItem,
  AdminVehicle,
} from "@/lib/api";
import Pagination from "@/components/ui/Pagination";
import { toast } from "@/components/ui/ToastProvider";

export interface InventoryPart {
  id: string;
  oem: string;
  name: string;
  brand: string;
  compatible: string;
  location: string;
  stock: number;
  minThreshold: number;
  price: number;
}

interface FitmentMatrixTableProps {
  dict: ReturnType<typeof getDictionary>;
  parts?: InventoryPart[];
  onOpenAddModal: () => void;
}

// FitmentMatrixTable renders PostgreSQL-backed spare parts mapped to compatible vehicles.
export default function FitmentMatrixTable({
  dict,
  onOpenAddModal,
}: FitmentMatrixTableProps) {
  const [items, setItems] = useState<FitmentPartItem[]>([]);
  const [vehicles, setVehicles] = useState<AdminVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [partSearch, setPartSearch] = useState<string>("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [activePart, setActivePart] = useState<FitmentPartItem | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [position, setPosition] = useState("");
  const [notes, setNotes] = useState("");
  const [linking, setLinking] = useState(false);

  const loadMatrix = (targetPage = page) => {
    setLoading(true);
    adminFitmentApi
      .getMatrix({
        search: partSearch.trim() || undefined,
        page: targetPage,
        limit: 50,
      })
      .then((res) => {
        setItems(res.items || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
        if (activePart) {
          const refreshed = (res.items || []).find((i) => i.id === activePart.id);
          if (refreshed) setActivePart(refreshed);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    adminVehicleApi
      .getVehicles()
      .then((res) => {
        const list = res.vehicles || [];
        setVehicles(list);
        if (list.length > 0) setSelectedVehicleId(list[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadMatrix(page);
  }, [page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) setPage(1);
    else loadMatrix(1);
  };

  const handleLinkVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePart || !selectedVehicleId) return;
    setLinking(true);
    try {
      await adminFitmentApi.linkVehicle(activePart.id, {
        vehicle_id: selectedVehicleId,
        position: position.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(dict.fitment.linkedToast);
      setPosition("");
      setNotes("");
      loadMatrix(page);
    } catch {
      toast.error(dict.fitment.linkError);
    } finally {
      setLinking(false);
    }
  };

  const handleUnlinkVehicle = async (vehicleId: string) => {
    if (!activePart) return;
    try {
      await adminFitmentApi.unlinkVehicle(activePart.id, vehicleId);
      toast.success(dict.fitment.unlinkedToast);
      loadMatrix(page);
    } catch {
      toast.error(dict.fitment.linkError);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {dict.fitment.title}
          </h1>
          <p className="text-xs text-slate-500">{dict.fitment.subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenAddModal}
            className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-500 shadow-xs transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> {dict.fitment.addPart}
          </button>
        </div>
      </div>

      {/* Search Input */}
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-md">
        <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-2 flex-1">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={partSearch}
            onChange={(e) => setPartSearch(e.target.value)}
            placeholder={dict.fitment.filterPlaceholder}
            className="w-full outline-hidden text-xs text-slate-800"
          />
        </div>
        <button
          type="submit"
          className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
        >
          {dict.audit.searchBtn}
        </button>
      </form>

      {/* Fitment Matrix Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-2.5 px-4">{dict.fitment.table.oem}</th>
                <th className="py-2.5 px-4">{dict.fitment.table.name}</th>
                <th className="py-2.5 px-4">{dict.fitment.table.origin}</th>
                <th className="py-2.5 px-4">{dict.fitment.table.compatible}</th>
                <th className="py-2.5 px-4">{dict.fitment.table.location}</th>
                <th className="py-2.5 px-4">{dict.fitment.table.stock}</th>
                <th className="py-2.5 px-4 text-right">{dict.fitment.table.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                      <span>{dict.auth.loading}</span>
                    </div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {dict.inventory.empty}
                  </td>
                </tr>
              ) : (
                items.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setActivePart(p)}
                    className="hover:bg-sky-50/40 transition cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-sky-700">{p.oem_number}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                    <td className="py-3 px-4">{p.brand_name}</td>
                    <td className="py-3 px-4">
                      {p.compatibilities && p.compatibilities.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {p.compatibilities.slice(0, 2).map((c) => (
                            <span
                              key={c.vehicle_id}
                              className="inline-block bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-medium"
                            >
                              {c.make} {c.model} ({c.year_from}-{c.year_to})
                            </span>
                          ))}
                          {p.compatibilities.length > 2 && (
                            <span className="inline-block bg-sky-50 text-sky-700 px-2 py-0.5 rounded text-[10px] font-bold">
                              +{p.compatibilities.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {dict.fitment.noVehiclesLinked}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500">{p.warehouse_location}</td>
                    <td className="py-3 px-4 font-bold text-emerald-600">
                      {p.stock_quantity} {dict.fitment.table.unit}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePart(p);
                        }}
                        className="text-sky-600 hover:text-sky-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {dict.fitment.manageLinks} <ArrowUpRight className="h-3 w-3" />
                      </button>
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
          labelShowing={dict.pagination.showing}
          labelPrev={dict.pagination.prev}
          labelNext={dict.pagination.next}
        />
      </div>

      {/* Manage Compatible Vehicles Modal */}
      {activePart && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Car className="h-5 w-5 text-sky-600" />
                  <span>{dict.fitment.modalTitle}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  <span className="font-mono font-bold text-sky-700">{activePart.oem_number}</span> — {activePart.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePart(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto my-4 space-y-5 pr-1">
              {/* Link New Vehicle Form */}
              <form
                onSubmit={handleLinkVehicle}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
              >
                <label className="font-bold text-slate-700 block">
                  {dict.fitment.selectVehicle}
                </label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-medium"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      [{v.fuel_type}] {v.make} {v.model} ({v.year_from}-{v.year_to}) — {v.engine}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    placeholder={dict.fitment.positionPlaceholder}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                  />
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={dict.fitment.notesPlaceholder}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={linking || !selectedVehicleId}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{dict.fitment.linkBtn}</span>
                  </button>
                </div>
              </form>

              {/* Linked Vehicles List */}
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                {activePart.compatibilities.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    {dict.fitment.noVehiclesLinked}
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100">
                      {activePart.compatibilities.map((c) => (
                        <tr key={c.vehicle_id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <span className="font-bold text-slate-900 block">
                              {c.make} {c.model} ({c.year_from}-{c.year_to})
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {c.fuel_type} • {c.engine}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-sky-700">
                            {c.position || "—"}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500 text-[11px]">
                            {c.notes || "—"}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleUnlinkVehicle(c.vehicle_id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
