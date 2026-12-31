"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  X,
  Scan,
  CheckCircle2,
  ArrowRight,
  Upload,
  Loader2,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { decodeVin, SAMPLE_VINS, DecodedVehicle } from "./vinDecoder";
import { toast } from "@/components/ui/ToastProvider";
import { useModalDismiss } from "@/hooks/useModalDismiss";

interface VinScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectVehicle: (carString: string, vehicle: DecodedVehicle) => void;
  dict: ReturnType<typeof getDictionary>;
}

function extractVinFromText(rawText: string): string | null {
  const upper = rawText.toUpperCase().replace(/[^A-Z0-9\s]/g, " ");
  const directMatch = upper.match(/\b[A-HJ-NPR-Z0-9]{17}\b/);
  if (directMatch) return directMatch[0];

  // Fallback: normalize common OCR look-alikes (O->0, I->1, Q->0) and scan contiguous tokens.
  const tokens = upper.split(/\s+/).filter((t) => t.length === 17);
  for (const token of tokens) {
    const normalized = token.replace(/O/g, "0").replace(/I/g, "1").replace(/Q/g, "0");
    if (/^[A-HJ-NPR-Z0-9]{17}$/.test(normalized)) {
      return normalized;
    }
  }
  return null;
}

// VinScannerModal decodes 17-character VINs manually or via real camera/photo OCR with tesseract.js.
export default function VinScannerModal({
  isOpen,
  onClose,
  onSelectVehicle,
  dict,
}: VinScannerModalProps) {
  const vdict = dict.vinScanner;
  const [mode, setMode] = useState<"MANUAL" | "CAMERA">("MANUAL");
  const [vinInput, setVinInput] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [decoded, setDecoded] = useState<DecodedVehicle | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useModalDismiss(isOpen, onClose);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setIsScanning(false);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    if (mode !== "CAMERA") {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, mode]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const handleDecode = (input: string) => {
    const clean = input.trim().toUpperCase();
    setVinInput(clean);

    if (clean.length === 17) {
      const res = decodeVin(clean);
      if (res) {
        setDecoded(res);
        return;
      }
      setDecoded(null);
      toast.error(vdict.notRecognised);
    }

    if (clean.length > 0 && clean.length !== 17) {
      setDecoded(null);
    }
  };

  const runOcr = async (source: File | Blob | string) => {
    setIsScanning(true);
    setScanProgress(0);
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng", 1, {
        logger: (m) => {
          if (m.status === "recognizing text" && typeof m.progress === "number") {
            setScanProgress(Math.round(m.progress * 100));
          }
        },
      });
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ",
      });
      const { data } = await worker.recognize(source);
      await worker.terminate();

      const foundVin = extractVinFromText(data.text || "");
      if (!foundVin) {
        toast.error(vdict.ocrNotFound);
        return;
      }
      handleDecode(foundVin);
      setMode("MANUAL");
      toast.success(vdict.ocrFound.replace("{vin}", foundVin));
    } catch {
      toast.error(vdict.ocrNotFound);
    } finally {
      setIsScanning(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    await runOcr(file);
  };

  const handleOpenCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error(vdict.cameraError);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      toast.error(vdict.cameraError);
    }
  };

  const handleCaptureAndScan = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92)
    );
    stopCamera();
    if (!blob) {
      toast.error(vdict.ocrNotFound);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(blob));
    await runOcr(blob);
  };

  const handleApply = () => {
    if (!decoded) return;
    const formatted = `${decoded.make} ${decoded.model} (${decoded.year}) ${decoded.engine}`;
    toast.success(`${dict.toast.vinDecoded}: ${formatted}`);
    onSelectVehicle(formatted, decoded);
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl max-w-xl w-full border border-slate-200 shadow-lg overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-sky-600 text-white flex items-center justify-center">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900">{vdict.title}</h2>
              <p className="text-[11px] text-slate-500">{vdict.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="px-6 pt-4 pb-2">
          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl text-xs font-bold text-slate-700">
            <button
              type="button"
              onClick={() => setMode("MANUAL")}
              className={`py-2 rounded-lg transition ${
                mode === "MANUAL" ? "bg-white text-sky-700 shadow-xs" : "hover:text-slate-900"
              }`}
            >
              {vdict.tabInput}
            </button>
            <button
              type="button"
              onClick={() => setMode("CAMERA")}
              className={`py-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
                mode === "CAMERA" ? "bg-white text-sky-700 shadow-xs" : "hover:text-slate-900"
              }`}
            >
              <Scan className="h-3.5 w-3.5 text-sky-600" />
              <span>{vdict.tabScan}</span>
            </button>
          </div>
        </div>

        {/* Body content */}
        <div className="px-6 py-3 overflow-y-auto space-y-4">
          {mode === "MANUAL" ? (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  17 Ký Tự Số Khung VIN (Vehicle Identification Number)
                </label>
                <input
                  type="text"
                  maxLength={17}
                  value={vinInput}
                  onChange={(e) => handleDecode(e.target.value)}
                  placeholder={vdict.vinPlaceholder}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:border-sky-600 text-sm font-mono font-bold tracking-widest text-slate-900 uppercase outline-none transition"
                />
                <div className="flex justify-between items-center mt-1.5 text-[11px] text-slate-500 font-medium">
                  <span>ISO 3779 (I, O, Q)</span>
                  <span className={vinInput.length === 17 ? "text-emerald-600 font-bold" : "text-slate-500"}>
                    {vinInput.length}/17
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-2">{vdict.sampleVins}</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SAMPLE_VINS.map((s) => (
                    <button
                      key={s.vin}
                      type="button"
                      onClick={() => handleDecode(s.vin)}
                      className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-sky-500 hover:bg-sky-50/50 transition group"
                    >
                      <div className="text-xs font-bold text-slate-800 group-hover:text-sky-700">{s.label}</div>
                      <div className="text-[10px] font-mono text-slate-500">{s.vin}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 flex flex-col items-center justify-center min-h-[220px] text-center gap-3 overflow-hidden">
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full max-h-[260px] rounded-xl object-cover bg-black"
                  />
                ) : previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="VIN"
                    className="w-full max-h-[220px] rounded-xl object-contain bg-slate-950"
                  />
                ) : (
                  <p className="text-xs text-slate-300 max-w-sm leading-relaxed px-4">
                    {vdict.scanHint}
                  </p>
                )}

                {isScanning && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{vdict.scanningOcr.replace("{progress}", String(scanProgress))}</span>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {cameraActive ? (
                    <>
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={handleCaptureAndScan}
                        className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                      >
                        <Scan className="h-4 w-4" />
                        <span>{vdict.captureBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="min-h-[40px] px-4 rounded-xl border border-slate-600 text-slate-200 hover:bg-slate-800 text-xs font-bold transition"
                      >
                        {vdict.stopCameraBtn}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                      >
                        <Upload className="h-4 w-4" />
                        <span>{vdict.uploadPhoto}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={handleOpenCamera}
                        className="min-h-[40px] px-4 rounded-xl border border-slate-600 text-slate-200 hover:text-white hover:border-slate-400 disabled:opacity-60 text-xs font-bold inline-flex items-center gap-1.5 transition"
                      >
                        <Camera className="h-4 w-4" />
                        <span>{vdict.openCameraBtn}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {decoded && (
            <div className="p-4 rounded-xl bg-sky-50/80 border border-sky-200">
              <div className="flex items-center gap-2 pb-2.5 border-b border-sky-200/80 text-sky-900 font-bold text-xs">
                <CheckCircle2 className="h-4 w-4 text-sky-600" />
                <span>{vdict.decodedTitle}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-3 text-xs">
                <div>
                  <span className="text-slate-500 text-[11px] block">{vdict.make} &amp; {vdict.model}</span>
                  <strong className="text-slate-900 text-sm font-black">{decoded.make} {decoded.model}</strong>
                </div>
                <div>
                  <span className="text-slate-500 text-[11px] block">{vdict.year}</span>
                  <strong className="text-slate-900 text-sm font-black">{decoded.year}</strong>
                </div>
                <div>
                  <span className="text-slate-500 text-[11px] block">{vdict.engine}</span>
                  <strong className="text-slate-800 font-bold">{decoded.engine}</strong>
                </div>
                <div>
                  <span className="text-slate-500 text-[11px] block">{vdict.country}</span>
                  <strong className="text-slate-800 font-bold">{decoded.country}</strong>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition"
          >
            {vdict.close}
          </button>
          <button
            type="button"
            disabled={!decoded}
            onClick={handleApply}
            className={`min-h-[40px] px-5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              decoded
                ? "bg-sky-600 hover:bg-sky-800 text-white cursor-pointer"
                : "bg-slate-200 text-slate-500 cursor-not-allowed"
            }`}
          >
            <span>{vdict.applyFilter}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
