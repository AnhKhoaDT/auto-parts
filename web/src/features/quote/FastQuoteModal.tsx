"use client";

import { useHotline } from "@/features/settings/useHotline";
import { useEffect, useRef, useState } from "react";
import { useModalDismiss } from "@/hooks/useModalDismiss";
import {
  Building2,
  X,
  Clock,
  Truck,
  Upload,
  CheckCircle2,
  Send,
  Trash2,
  AlertCircle,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { quoteApi } from "@/lib/api";

const MAX_IMAGES = 3;
const MAX_TOTAL_BYTES = 15 * 1024 * 1024;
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

interface FastQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  dict: ReturnType<typeof getDictionary>;
  initialCar?: string;
}

// FastQuoteModal enables B2B workshops and garages to request rapid wholesale parts quotes within 5 minutes.
export default function FastQuoteModal({
  isOpen,
  onClose,
  dict,
  initialCar = "",
}: FastQuoteModalProps) {
  const qdict = dict.fastQuote;

  const hotline = useHotline();
  const [garageName, setGarageName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicleInfo, setVehicleInfo] = useState(initialCar);
  const [partList, setPartList] = useState("");
  const [isUrgent, setIsUrgent] = useState(true);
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

  useModalDismiss(isOpen, onClose);
  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (incoming.length === 0) return;

    setErrorMsg(null);
    const invalidType = incoming.some((f) => !ALLOWED_IMAGE_TYPES.has(f.type));
    if (invalidType) {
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
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
    setErrorMsg(null);
  };

  const clearSelectedImages = () => {
    selectedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setSelectedImages([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!garageName.trim() || !phone.trim() || !partList.trim()) return;

    setErrorMsg(null);
    setImageUploadWarning(false);
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("garage_name", garageName.trim());
      formData.append("phone", phone.trim());
      formData.append("vehicle_info", vehicleInfo.trim());
      formData.append("part_list", partList.trim());
      formData.append("is_urgent", String(isUrgent));
      selectedImages.forEach((img) => {
        formData.append("images", img.file);
      });

      const { quote } = await quoteApi.create(formData);
      if (selectedImages.length > 0 && (!quote.imageUrls || quote.imageUrls.length === 0)) {
        setImageUploadWarning(true);
      }
      setTicketCode(quote.code);
      clearSelectedImages();
    } catch {
      setErrorMsg(qdict.submitError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setTicketCode(null);
    setErrorMsg(null);
    setImageUploadWarning(false);
    clearSelectedImages();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-xl max-w-lg w-full border border-slate-200 shadow-lg overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <span>{qdict.title}</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                  B2B
                </span>
              </h2>
              <p className="text-[11px] text-slate-500">{qdict.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {ticketCode ? (
          /* Success Screen */
          <div className="p-6 text-center space-y-4">
            <div className="h-14 w-14 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">{qdict.successTitle}</h3>
              <p className="text-xs text-slate-500 mt-1">
                {qdict.successDesc} <strong className="text-sky-700 font-mono text-sm">{ticketCode}</strong>
              </p>
            </div>

            <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 font-medium text-left space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-sky-950">
                <Clock className="h-4 w-4 text-sky-600" />
                <span>Cam kết phản hồi trong 5 phút</span>
              </div>
              <p>{qdict.successNote}</p>
              <div className="pt-2 border-t border-sky-200/60 flex items-center justify-between text-[11px] text-slate-600">
                <span>{hotline && <>Hotline B2B Gara: <strong>{hotline}</strong></>}</span>
                <span className="text-emerald-700 font-bold">Zalo Online 24/7</span>
              </div>
            </div>

            {imageUploadWarning && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium flex items-center gap-2 text-left">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>{qdict.uploadError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleResetAndClose}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-sm"
            >
              {qdict.close}
            </button>
          </div>
        ) : (
          /* Quote Request Form */
          <form onSubmit={handleSubmit} className="px-6 py-4 overflow-y-auto space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {qdict.garageName} *
                </label>
                <input
                  type="text"
                  required
                  value={garageName}
                  onChange={(e) => setGarageName(e.target.value)}
                  placeholder="Gara AutoCare / Anh Dũng"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-sky-600 text-xs font-semibold outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {qdict.phone} *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="098 xxxx xxx"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-sky-600 text-xs font-semibold outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {qdict.vehicleInfo}
              </label>
              <input
                type="text"
                value={vehicleInfo}
                onChange={(e) => setVehicleInfo(e.target.value)}
                placeholder="Toyota Vios (2021) 1.5L hoặc 17 ký tự VIN..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-sky-600 text-xs font-semibold outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {qdict.partList} *
              </label>
              <textarea
                rows={3}
                required
                value={partList}
                onChange={(e) => setPartList(e.target.value)}
                placeholder={qdict.partPlaceholder}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-sky-600 text-xs font-semibold outline-none"
              />
            </div>

            {/* Image file upload */}
            <div className="space-y-2">
              <div className="p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-slate-600 min-w-0">
                  <Upload className="h-4 w-4 text-sky-600 shrink-0" />
                  <span className="text-[11px] font-medium truncate">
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
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-bold hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-2xs shrink-0 min-h-[32px]"
                >
                  {qdict.chooseImages}
                </button>
              </div>

              {selectedImages.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {selectedImages.map((img, idx) => (
                    <div
                      key={`${img.file.name}-${idx}`}
                      className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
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
                        className="absolute top-1 right-1 p-1 rounded-lg bg-slate-900/75 text-white hover:bg-rose-600 transition"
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

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-medium flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Express 2H checkbox */}
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isUrgent}
                onChange={(e) => setIsUrgent(e.target.checked)}
                className="rounded border-amber-300 text-amber-600 focus:ring-amber-500 h-4 w-4"
              />
              <div className="text-xs">
                <span className="font-bold text-amber-900 flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5 text-amber-600" />
                  <span>{qdict.urgent2h}</span>
                </span>
              </div>
            </label>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isSubmitting ? qdict.submitting : qdict.submit}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
