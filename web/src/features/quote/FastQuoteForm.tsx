"use client";

import { useHotline } from "@/features/settings/useHotline";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Minus,
  Trash2,
  Upload,
  Check,
  AlertCircle,
  Send,
  Truck,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { quoteApi } from "@/lib/api";

const MAX_IMAGES = 10;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

interface SelectedImage {
  file: File;
  previewUrl: string;
}

interface QuoteItemRow {
  id: string;
  name: string;
  quantity: number;
}

interface FastQuoteFormProps {
  dict: ReturnType<typeof getDictionary>;
  initialCar?: string;
}

const createEmptyRow = (): QuoteItemRow => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: "",
  quantity: 1,
});

// FastQuoteForm renders the B2B wholesale quote form with dynamic part rows and image uploads.
const VN_PHONE_PATTERN = /^(0|\+84)[0-9]{9,10}$/;
export default function FastQuoteForm({ dict, initialCar = "" }: FastQuoteFormProps) {
  const hotline = useHotline();
  const qdict = dict.fastQuote;

  const [garageName, setGarageName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicleInfo, setVehicleInfo] = useState(initialCar);
  const [items, setItems] = useState<QuoteItemRow[]>(() => [createEmptyRow()]);
  const [isUrgent, setIsUrgent] = useState(false);
  const [selectedImages, setSelectedImages] = useState<SelectedImage[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imageUploadWarning, setImageUploadWarning] = useState(false);
  const [ticketCode, setTicketCode] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedImagesRef = useRef<SelectedImage[]>([]);

  useEffect(() => {
    selectedImagesRef.current = selectedImages;
  }, [selectedImages]);

  // Revoke object URLs on unmount to avoid leaking blob memory.
  useEffect(() => {
    return () => {
      selectedImagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, []);

  const updateItemName = (id: string, name: string) => {
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, name } : row)));
  };

  const updateItemQty = (id: string, nextQty: number) => {
    const safeQty = Math.max(1, Math.min(999, nextQty || 1));
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, quantity: safeQty } : row)));
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, createEmptyRow()]);
  };

  const removeItemRow = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((row) => row.id !== id) : prev));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (incoming.length === 0) return;

    setErrorMsg(null);
    if (incoming.some((f) => !ALLOWED_IMAGE_TYPES.has(f.type))) {
      setErrorMsg(qdict.unsupportedTypeError);
      return;
    }
    if (selectedImages.length + incoming.length > MAX_IMAGES) {
      setErrorMsg(qdict.maxFilesError);
      return;
    }
    const currentBytes = selectedImages.reduce((sum, img) => sum + img.file.size, 0);
    const incomingBytes = incoming.reduce((sum, f) => sum + f.size, 0);
    if (currentBytes + incomingBytes > MAX_TOTAL_BYTES) {
      setErrorMsg(qdict.maxSizeError);
      return;
    }

    const nextItems = incoming.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setSelectedImages((prev) => [...prev, ...nextItems]);
  };

  const handleRemoveImage = (index: number) => {
    setSelectedImages((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
    setErrorMsg(null);
  };

  const clearImages = () => {
    selectedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setSelectedImages([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items
      .map((row) => ({ ...row, name: row.name.trim() }))
      .filter((row) => row.name.length > 0);

    if (!garageName.trim() || !phone.trim()) return;
    if (!VN_PHONE_PATTERN.test(phone.trim())) {
      setErrorMsg(qdict.invalidPhoneError);
      return;
    }
    if (validItems.length === 0) {
      setErrorMsg(qdict.emptyItemsError);
      return;
    }

    // Serialize rows into plain text to stay compatible with the existing admin view.
    const formattedPartList = validItems
      .map((row, idx) => `${idx + 1}. ${row.name} — ${qdict.itemQtyLabel}: ${row.quantity}`)
      .join("\n");

    setErrorMsg(null);
    setImageUploadWarning(false);
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("garage_name", garageName.trim());
      formData.append("phone", phone.trim());
      formData.append("vehicle_info", vehicleInfo.trim());
      formData.append("part_list", formattedPartList);
      formData.append("is_urgent", String(isUrgent));
      selectedImages.forEach((img) => formData.append("images", img.file));

      const { quote } = await quoteApi.create(formData);
      if (selectedImages.length > 0 && (!quote.imageUrls || quote.imageUrls.length === 0)) {
        setImageUploadWarning(true);
      }
      setTicketCode(quote.code);
      clearImages();
    } catch {
      setErrorMsg(qdict.submitError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setTicketCode(null);
    setErrorMsg(null);
    setImageUploadWarning(false);
    setItems([createEmptyRow()]);
    clearImages();
  };

  if (ticketCode) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-xl space-y-5">
        <div className="flex items-start gap-3">
          <Check className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">{qdict.simpleSuccessTitle}</h2>
            <p className="text-sm text-slate-600">
              {qdict.simpleSuccessCode}{" "}
              <span className="font-mono font-semibold text-slate-900">{ticketCode}</span>
            </p>
            <p className="text-sm text-slate-500">{qdict.simpleSuccessNote}</p>
          </div>
        </div>

        {imageUploadWarning && (
          <p className="text-xs text-amber-700 border-t border-slate-100 pt-3">
            {qdict.uploadError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <Link
            href="/ho-so?tab=quotes"
            className="min-h-[40px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center transition"
          >
            {qdict.viewHistory}
          </Link>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[40px] px-4 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-medium transition"
          >
            {qdict.createAnother}
          </button>
          <Link
            href="/"
            className="min-h-[40px] px-4 rounded-lg text-slate-600 hover:text-slate-900 text-sm font-medium inline-flex items-center transition"
          >
            {qdict.backHome}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {qdict.garageName} *
            </label>
            <input
              type="text"
              required
              value={garageName}
              onChange={(e) => setGarageName(e.target.value)}
              placeholder={qdict.garagePlaceholder}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {qdict.phone} *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={qdict.phonePlaceholder}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 text-sm outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {qdict.vehicleInfo}
          </label>
          <input
            type="text"
            value={vehicleInfo}
            onChange={(e) => setVehicleInfo(e.target.value)}
            placeholder={qdict.vehiclePlaceholder}
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 text-sm outline-none"
          />
        </div>

        {/* Dynamic parts list */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">
              {qdict.partList} *
            </label>
            <span className="text-xs text-slate-500">{items.length}</span>
          </div>

          <div className="space-y-2">
            {items.map((row, idx) => (
              <div key={row.id} className="flex items-center gap-2">
                <span className="w-5 text-xs text-slate-500 text-right shrink-0">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  value={row.name}
                  onChange={(e) => updateItemName(row.id, e.target.value)}
                  placeholder={qdict.itemPlaceholder}
                  className="flex-1 min-w-0 min-h-[42px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 text-sm outline-none"
                />
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden shrink-0">
                  <button
                    type="button"
                    aria-label={qdict.qtyDecrease}
                    onClick={() => updateItemQty(row.id, row.quantity - 1)}
                    className="h-[40px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-100 transition"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={row.quantity}
                    onChange={(e) => updateItemQty(row.id, parseInt(e.target.value, 10))}
                    aria-label={qdict.itemQtyLabel}
                    className="w-12 h-[40px] text-center text-sm font-medium text-slate-900 border-x border-slate-200 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    aria-label={qdict.qtyIncrease}
                    onClick={() => updateItemQty(row.id, row.quantity + 1)}
                    className="h-[40px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-100 transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() => removeItemRow(row.id)}
                  aria-label={qdict.removeItemLabel}
                  className="h-[40px] w-9 flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none transition shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addItemRow}
            className="min-h-[38px] px-3 rounded-lg border border-dashed border-slate-300 hover:border-sky-600 text-slate-700 hover:text-sky-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Plus className="h-4 w-4" />
            <span>{qdict.addItemBtn}</span>
          </button>
        </div>

        {/* Multi-image upload (up to 10) */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="p-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-600 min-w-0">
              <Upload className="h-4 w-4 text-sky-600 shrink-0" />
              <span className="text-xs font-medium truncate">
                {selectedImages.length > 0
                  ? qdict.selectedImages.replace("{count}", String(selectedImages.length))
                  : qdict.uploadImages}
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={selectedImages.length >= MAX_IMAGES}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition shrink-0"
            >
              {qdict.chooseImages}
            </button>
          </div>

          {selectedImages.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {selectedImages.map((img, idx) => (
                <div
                  key={`${img.file.name}-${idx}`}
                  className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                >
                  <img
                    src={img.previewUrl}
                    alt={img.file.name}
                    className="w-full h-20 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(idx)}
                    aria-label={qdict.removeImage}
                    title={qdict.removeImage}
                    className="absolute top-1 right-1 p-1 rounded bg-slate-900/75 text-white hover:bg-rose-600 transition"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <p className="px-1.5 py-1 text-[10px] text-slate-600 truncate bg-white">
                    {img.file.name}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={isUrgent}
            onChange={(e) => setIsUrgent(e.target.checked)}
            className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 h-4 w-4"
          />
          <span className="text-sm text-slate-700 flex items-center gap-1.5">
            <Truck className="h-4 w-4 text-slate-500" />
            <span>{qdict.urgent2h}</span>
          </span>
        </label>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full sm:w-auto min-h-[44px] px-6 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-sm font-semibold transition inline-flex items-center justify-center gap-2"
        >
          <Send className="h-4 w-4" />
          <span>{isSubmitting ? qdict.submitting : qdict.submit}</span>
        </button>
      </form>

      <aside className="lg:col-span-4 space-y-4 lg:border-l lg:border-slate-200 lg:pl-8">
        <h2 className="text-sm font-bold text-slate-900">{qdict.infoTitle}</h2>
        <dl className="space-y-3 text-sm">
          {hotline && (
            <div>
              <dt className="text-xs text-slate-500">{qdict.infoHotlineLabel}</dt>
              <dd className="font-semibold text-slate-900">{hotline}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-slate-500">{qdict.infoHoursLabel}</dt>
            <dd className="text-slate-700">{qdict.infoHoursValue}</dd>
          </div>
        </dl>
        <p className="text-xs text-slate-500 leading-relaxed pt-3 border-t border-slate-200">
          {qdict.infoNote}
        </p>
      </aside>
    </div>
  );
}
