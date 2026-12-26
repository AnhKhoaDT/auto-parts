"use client";

import { useRef, useState } from "react";
import { Download, Upload, X, AlertCircle, CheckCircle2 } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminInventoryApi, type ImportProductRow, type ImportProductsResult } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import { readXlsx } from "./readXlsx";
import { parseVnNumber } from "./parseVnNumber";

interface ImportProductsModalProps {
  dict: ReturnType<typeof getDictionary>;
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

// ImportProductsModal lets admins download a template CSV, preview rows, and bulk-upsert spare parts.
export default function ImportProductsModal({
  dict,
  isOpen,
  onClose,
  onImported,
}: ImportProductsModalProps) {
  const fd = dict.fitment;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportProductRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ImportProductsResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState<ImportProductsResult | null>(null);

  if (!isOpen) return null;

  const rowError = (err: ImportProductsResult["errors"][number]) =>
    (fd.importRowErrors as Record<string, string>)[err.code] ?? err.message;

  const handleDownloadTemplate = () => {
    const a = document.createElement("a");
    a.href = "/templates/mau-import-phu-tung.csv";
    a.download = "mau-import-phu-tung.csv";
    a.click();
  };

  const showRows = (table: string[][]) => {
    if (table.length < 2) {
      setRows([]);
      setParseError(fd.importEmptyError);
      return;
    }
    const headers = table[0].map((h) => h.toLowerCase());
    const idx = (key: string) => headers.indexOf(key);
    setPreview(null);
    const parsed: ImportProductRow[] = table.slice(1).map((cols, i) => {
      const get = (key: string) => {
        const pos = idx(key);
        return pos >= 0 ? (cols[pos] ?? "") : "";
      };
      return {
        row: i + 2,
        sku: get("sku"),
        oem_number: get("oem_number"),
        name: get("name"),
        brand: get("brand"),
        category: get("category"),
        grade: get("grade"),
        retail_price: parseVnNumber(get("retail_price")) ?? 0,
        wholesale_price: parseVnNumber(get("wholesale_price")) ?? 0,
        stock_quantity: parseVnNumber(get("stock_quantity")),
        warehouse_location: get("warehouse_location"),
        warranty_months: parseVnNumber(get("warranty_months")),
      };
    });
    setRows(parsed);
    adminInventoryApi
      .importProducts(parsed, true)
      .then(setPreview)
      .catch(() => setParseError(fd.importFailedToast));
  };

  const processFile = (file: File) => {
    setParseError(null);
    setResult(null);
    const name = file.name.toLowerCase();
    if (!name.endsWith(".csv") && !name.endsWith(".xlsx")) {
      setRows([]);
      setFileName("");
      setParseError(fd.importInvalidFileType);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setRows([]);
      setParseError(fd.importFileTooLarge);
      return;
    }
    setFileName(file.name);

    const table = name.endsWith(".xlsx")
      ? file.arrayBuffer().then(readXlsx)
      : file.text().then((raw) => raw.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim().length > 0).map(parseCsvLine));
    table.then(showRows).catch(() => {
      setRows([]);
      setParseError(fd.importUnreadable);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    processFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    processFile(file);
  };

  const handleImport = async () => {
    if (!preview || submitting) return;
    setSubmitting(true);
    try {
      const res = await adminInventoryApi.importProducts(rows);
      setResult(res);
      setPreview(null);
      toast.success(
        fd.importDoneToast
          .replace("{created}", String(res.created))
          .replace("{updated}", String(res.updated))
      );
      if (res.created > 0 || res.updated > 0) {
        onImported();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : fd.importFailedToast);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setRows([]);
    setFileName("");
    setResult(null);
    setPreview(null);
    setParseError(null);
    onClose();
  };

  return (
    <ModalOverlay onClose={handleResetAndClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-lg overflow-hidden text-slate-900"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-black">{fd.importModalTitle}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{fd.importModalHint}</p>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex flex-wrap items-center justify-between gap-3 p-5 rounded-lg border-2 border-dashed transition cursor-pointer ${
              isDragging
                ? "border-sky-500 bg-sky-50"
                : "border-slate-300 bg-slate-50 hover:border-sky-400 hover:bg-slate-100/70"
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-bold text-slate-800">
                {isDragging ? fd.importDropActive : fileName || fd.importChooseFileLabel}
              </p>
              <p className="text-[11px] text-slate-500">{fd.importFormatNote}</p>
            </div>
            <div
              className="flex flex-wrap items-center gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{fd.importDownloadTemplate}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[36px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{fd.importSelectCsv}</span>
              </button>
            </div>
          </div>

          {parseError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {preview && (
            <div role="status" className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <p className="font-bold">
                {fd.importDryRun.replace("{created}", String(preview.created)).replace("{updated}", String(preview.updated))}
              </p>
              {preview.errors.length > 0 && (
                <ul className="space-y-1 text-rose-700 max-h-32 overflow-y-auto">
                  {preview.errors.map((err) => (
                    <li key={err.row}>
                      #{err.row} ({err.sku || "—"}): {rowError(err)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {result && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {fd.importDoneToast
                    .replace("{created}", String(result.created))
                    .replace("{updated}", String(result.updated))}
                </span>
              </div>
              {result.errors.length > 0 && (
                <ul className="space-y-1 text-rose-700 pt-2 border-t border-slate-200 max-h-32 overflow-y-auto">
                  {result.errors.map((err, i) => (
                    <li key={i}>
                      #{err.row} ({err.sku || "—"}): {rowError(err)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {rows.length > 0 && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                {fd.importPreviewCount.replace("{count}", String(rows.length))}
              </div>
              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3">OEM</th>
                      <th className="py-2 px-3">{fd.table.name}</th>
                      <th className="py-2 px-3">{fd.importBrandCol}</th>
                      <th className="py-2 px-3">{fd.importCategoryCol}</th>
                      <th className="py-2 px-3 text-right">{fd.importPriceCol}</th>
                      <th className="py-2 px-3 text-right">{fd.importStockCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(0, 50).map((r) => (
                      <tr key={r.row}>
                        <td className="py-2 px-3 font-mono font-semibold">
                          {r.sku}
                          {preview?.updated_rows.includes(r.row) && (
                            <span className="ml-1 text-[10px] font-bold text-amber-700">{fd.importOverwriteTag}</span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600">{r.oem_number}</td>
                        <td className="py-2 px-3 max-w-[180px] truncate">{r.name}</td>
                        <td className="py-2 px-3">{r.brand}</td>
                        <td className="py-2 px-3">{r.category}</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {r.retail_price > 0 ? `${new Intl.NumberFormat("vi-VN").format(r.retail_price)} đ` : "—"}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{r.stock_quantity === -1 ? "—" : (r.stock_quantity ?? fd.importKeepValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleResetAndClose}
            className="min-h-[38px] px-4 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold transition"
          >
            {fd.importClose}
          </button>
          <button
            type="button"
            disabled={!preview || preview.created + preview.updated === 0 || submitting}
            onClick={handleImport}
            className="min-h-[38px] px-4 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold transition"
          >
            {submitting ? fd.importSubmitting : fd.importConfirmBtn}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
