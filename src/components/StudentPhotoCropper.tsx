import { ChangeEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import { Camera, Move, RefreshCw, Trash2, Upload, ZoomIn } from 'lucide-react';
import { Language } from '../types/onnorokom';

export interface CroppedPhotoResult {
  originalDataUrl: string;
  croppedDataUrl: string;
  fileName: string;
  fileSizeBytes: number;
}

interface StudentPhotoCropperProps {
  lang: Language;
  value: CroppedPhotoResult | null;
  onChange: (result: CroppedPhotoResult | null) => void;
  label?: string;
  required?: boolean;
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const CROP_WIDTH = 450; // 3:4 portrait aspect ratio for ID Cards & Certificates
const CROP_HEIGHT = 600;
const VIEW_WIDTH = 210;
const VIEW_HEIGHT = 280;

export function StudentPhotoCropper({
  lang,
  value,
  onChange,
  label,
  required = true,
}: StudentPhotoCropperProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number; startOx: number; startOy: number } | null>(
    null,
  );

  const [rawOriginal, setRawOriginal] = useState<string>(value?.originalDataUrl || '');
  const [fileName, setFileName] = useState<string>(value?.fileName || '');
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(value?.fileSizeBytes || 0);
  const [zoom, setZoom] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0); // normalized -1 to 1
  const [offsetY, setOffsetY] = useState<number>(0); // normalized -1 to 1
  const [error, setError] = useState<string | null>(null);
  const [imgDimensions, setImgDimensions] = useState<{ w: number; h: number } | null>(null);

  const renderCropped = (
    img: HTMLImageElement,
    nextZoom: number,
    nx: number,
    ny: number,
    origUrl: string,
    origName: string,
    origBytes: number,
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = CROP_WIDTH;
    canvas.height = CROP_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CROP_WIDTH, CROP_HEIGHT);

    const baseScale = Math.max(CROP_WIDTH / img.naturalWidth, CROP_HEIGHT / img.naturalHeight);
    const scale = baseScale * nextZoom;
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;

    const maxPanX = Math.max(0, (drawW - CROP_WIDTH) / 2);
    const maxPanY = Math.max(0, (drawH - CROP_HEIGHT) / 2);

    const drawX = (CROP_WIDTH - drawW) / 2 + nx * maxPanX;
    const drawY = (CROP_HEIGHT - drawH) / 2 + ny * maxPanY;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    onChange({
      originalDataUrl: origUrl,
      croppedDataUrl,
      fileName: origName,
      fileSizeBytes: origBytes,
    });
  };

  useEffect(() => {
    if (!rawOriginal) {
      loadedImageRef.current = null;
      setImgDimensions(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      loadedImageRef.current = img;
      setImgDimensions({ w: img.naturalWidth, h: img.naturalHeight });
      renderCropped(img, zoom, offsetX, offsetY, rawOriginal, fileName, fileSizeBytes);
    };
    img.onerror = () => {
      setError(
        lang === 'bn'
          ? 'ছবিটি লোড করা যায়নি। অনুগ্রহ করে সঠিক JPG/PNG/WebP ছবি দিন।'
          : 'Could not decode image file. Please choose a valid JPG, PNG, or WebP photo.',
      );
    };
    img.src = rawOriginal;
  }, [rawOriginal]);

  useEffect(() => {
    if (loadedImageRef.current && rawOriginal) {
      renderCropped(
        loadedImageRef.current,
        zoom,
        offsetX,
        offsetY,
        rawOriginal,
        fileName,
        fileSizeBytes,
      );
    }
  }, [zoom, offsetX, offsetY]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ACCEPTED_TYPES.includes(file.type.toLowerCase())) {
      setError(
        lang === 'bn'
          ? 'শুধুমাত্র JPG, JPEG, PNG বা WebP ফরম্যাটের ছবি অনুমোদিত।'
          : 'Only JPG, JPEG, PNG, or WebP images are accepted.',
      );
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setError(
        lang === 'bn'
          ? 'ছবির ফাইল সাইজ ৫ মেগাবাইটের (5 MB) কম হতে হবে।'
          : 'Photograph must be 5 MB or smaller.',
      );
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setZoom(1.1);
      setOffsetX(0);
      setOffsetY(0);
      setFileName(file.name);
      setFileSizeBytes(file.size);
      setRawOriginal(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleRemove = () => {
    setRawOriginal('');
    setFileName('');
    setFileSizeBytes(0);
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
    onChange(null);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      startOx: offsetX,
      startOy: offsetY,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    const dx = (e.clientX - dragOriginRef.current.x) / 90;
    const dy = (e.clientY - dragOriginRef.current.y) / 90;
    setOffsetX(Math.max(-1, Math.min(1, dragOriginRef.current.startOx + dx)));
    setOffsetY(Math.max(-1, Math.min(1, dragOriginRef.current.startOy + dy)));
  };

  const handlePointerUp = () => {
    dragOriginRef.current = null;
  };

  return (
    <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-sky-50/40 dark:bg-slate-950/60 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="w-4 h-4 text-sky-600" />
          <span className="text-sm font-bold text-[#0B2447] dark:text-white">
            {label ||
              (lang === 'bn'
                ? 'শিক্ষার্থীর পাসপোর্ট সাইজ ছবি আপলোড ও ক্রপ'
                : 'Student Portrait Photograph Upload & Crop')}
            {required ? ' *' : ''}
          </span>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          JPG, JPEG, PNG, WebP · Max 5 MB · 3:4 Portrait (ID Card & Certificate)
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />

      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {!rawOriginal ? (
        <div
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
          className="border-2 border-dashed border-sky-300 dark:border-slate-700 hover:border-sky-500 rounded-xl p-6 text-center cursor-pointer bg-white dark:bg-slate-900 transition-colors"
        >
          <Upload className="w-8 h-8 text-sky-600 mx-auto mb-2" />
          <div className="text-sm font-semibold text-[#0B2447] dark:text-white">
            {lang === 'bn'
              ? 'শিক্ষার্থীর পরিষ্কার পোর্ট্রেট ছবি নির্বাচন করতে ক্লিক করুন'
              : 'Click to upload student portrait photograph'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'bn'
              ? 'এই ছবিটি স্বয়ংক্রিয়ভাবে স্টুডেন্ট আইডি কার্ড ও কোর্স সার্টিফিকেটে ব্যবহৃত হবে'
              : 'This same photo will be used automatically for your Student ID Card and Course Certificate'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Interactive Drag Frame + Cropped Portrait Preview */}
          <div className="md:col-span-5 flex flex-col items-center gap-2">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: `${VIEW_WIDTH}px`, height: `${VIEW_HEIGHT}px` }}
              className="relative overflow-hidden rounded-xl border-2 border-[#0B2447] dark:border-sky-500 bg-white shadow-sm cursor-grab active:cursor-grabbing select-none touch-none"
            >
              {value?.croppedDataUrl && (
                <img
                  src={value.croppedDataUrl}
                  alt="Cropped Student Portrait Preview"
                  className="w-full h-full object-cover pointer-events-none"
                />
              )}
              <div className="absolute bottom-1.5 left-1.5 right-1.5 px-2 py-1 rounded bg-slate-900/70 text-white text-[10px] flex items-center justify-center gap-1 pointer-events-none">
                <Move className="w-3 h-3" />
                <span>{lang === 'bn' ? 'টেনে পজিশন ঠিক করুন' : 'Drag to reposition'}</span>
              </div>
            </div>
            {imgDimensions && (
              <span className="text-[11px] text-slate-500 font-mono break-all text-center max-w-full">
                {fileName} ({Math.round(fileSizeBytes / 1024)} KB) · Output 450×600
              </span>
            )}
          </div>

          {/* Crop, Zoom, Reposition, Replace & Remove Controls */}
          <div className="md:col-span-7 min-w-0 space-y-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold text-[#0B2447] dark:text-sky-400">
              {lang === 'bn'
                ? 'ছবি ক্রপ ও অ্যাডজাস্টমেন্ট (পাসপোর্ট পোর্ট্রেট ৩:৪)'
                : 'Crop & Reposition Controls (3:4 Portrait)'}
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <ZoomIn className="w-3.5 h-3.5 text-sky-600" />
                  {lang === 'bn' ? 'জুম (Zoom)' : 'Zoom'}
                </span>
                <span className="font-mono">{zoom.toFixed(2)}×</span>
              </label>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[#0B2447]"
              />

              <label className="flex items-center justify-between text-slate-600 dark:text-slate-300 pt-1">
                <span>{lang === 'bn' ? 'ডানে-বামে সরান' : 'Horizontal Position'}</span>
                <span className="font-mono">{Math.round(offsetX * 100)}%</span>
              </label>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.02}
                value={offsetX}
                onChange={(e) => setOffsetX(Number(e.target.value))}
                className="w-full accent-[#0B2447]"
              />

              <label className="flex items-center justify-between text-slate-600 dark:text-slate-300 pt-1">
                <span>{lang === 'bn' ? 'উপরে-নিচে সরান' : 'Vertical Position'}</span>
                <span className="font-mono">{Math.round(offsetY * 100)}%</span>
              </label>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.02}
                value={offsetY}
                onChange={(e) => setOffsetY(Number(e.target.value))}
                className="w-full accent-[#0B2447]"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B2447] dark:text-white border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'ছবি পরিবর্তন' : 'Replace Photo'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1.1);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                {lang === 'bn' ? 'রিসেট ক্রপ' : 'Reset Crop'}
              </button>
              <button
                type="button"
                onClick={handleRemove}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'মুছে ফেলুন' : 'Remove'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
