import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  PenTool,
  RotateCcw,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { compressStaffImageFile, isValidStaffImageRef } from '../utils/staffProfile';

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  color: string;
  width: number;
  points: Point[];
}

export interface SignaturePadFieldProps {
  value?: string;
  onChange: (nextDataUrl: string, meta?: { cleared?: boolean }) => void;
  title?: string;
  description?: string;
  allowUpload?: boolean;
  defaultOpen?: boolean;
  compact?: boolean;
  disabled?: boolean;
  accentColor?: 'navy' | 'emerald';
  onExplicitSave?: (nextDataUrl: string) => void | Promise<void>;
  explicitSaveLabel?: string;
  isExplicitSaving?: boolean;
  heightClass?: string;
}

const CANVAS_LOGICAL_WIDTH = 560;
const CANVAS_LOGICAL_HEIGHT = 180;

const INK_COLORS = [
  { id: 'navy', value: '#0F1E3D', label: 'নীল কলম' },
  { id: 'black', value: '#111827', label: 'কালো কলম' },
] as const;

export const SignaturePadField: React.FC<SignaturePadFieldProps> = ({
  value = '',
  onChange,
  title = 'ডিজিটাল স্বাক্ষর',
  description = 'আঙুল (মোবাইলে) অথবা মাউস (কম্পিউটারে) দিয়ে সরাসরি স্বাক্ষর আঁকুন।',
  allowUpload = true,
  defaultOpen = false,
  compact = false,
  disabled = false,
  accentColor = 'navy',
  onExplicitSave,
  explicitSaveLabel = 'স্বাক্ষর সংরক্ষণ করুন',
  isExplicitSaving = false,
  heightClass = 'h-36 sm:h-40',
}) => {
  const hasSavedSig = isValidStaffImageRef(value);
  const [isDrawingMode, setIsDrawingMode] = useState<boolean>(defaultOpen || (!hasSavedSig && defaultOpen));
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].value);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [hasUnsavedStroke, setHasUnsavedStroke] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const strokesRef = useRef<Stroke[]>([]);

  const renderStrokesToCanvas = useCallback((list: Stroke[], active?: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = CANVAS_LOGICAL_WIDTH * dpr;
    const targetH = CANVAS_LOGICAL_HEIGHT * dpr;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CANVAS_LOGICAL_WIDTH, CANVAS_LOGICAL_HEIGHT);

    const drawSingleStroke = (stroke: Stroke) => {
      if (stroke.points.length === 0) return;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, stroke.width * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length - 1; i++) {
        const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
        const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
        ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
      }
      const last = stroke.points[stroke.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
      ctx.restore();
    };

    for (const s of list) drawSingleStroke(s);
    if (active) drawSingleStroke(active);
    ctx.restore();
  }, []);

  useEffect(() => {
    if (isDrawingMode) {
      renderStrokesToCanvas(strokesRef.current, currentStrokeRef.current);
    }
  }, [isDrawingMode, renderStrokesToCanvas]);

  const exportTrimmedTransparentPng = useCallback((list: Stroke[]): string => {
    if (list.length === 0) return '';

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = CANVAS_LOGICAL_WIDTH;
    tempCanvas.height = CANVAS_LOGICAL_HEIGHT;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return '';

    let minX = CANVAS_LOGICAL_WIDTH;
    let minY = CANVAS_LOGICAL_HEIGHT;
    let maxX = 0;
    let maxY = 0;

    for (const stroke of list) {
      if (stroke.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const p of stroke.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }

      if (stroke.points.length === 1) {
        ctx.beginPath();
        ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.width * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length - 1; i++) {
          const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
          const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
          ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
        }
        const last = stroke.points[stroke.points.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    const pad = 12;
    const cropX = Math.max(0, Math.floor(minX - pad));
    const cropY = Math.max(0, Math.floor(minY - pad));
    const cropW = Math.min(CANVAS_LOGICAL_WIDTH - cropX, Math.max(60, Math.ceil(maxX - minX + pad * 2)));
    const cropH = Math.min(CANVAS_LOGICAL_HEIGHT - cropY, Math.max(36, Math.ceil(maxY - minY + pad * 2)));

    // Normalize output cleanly to max 420x150 transparent PNG (tiny ~4-20KB, crisp on print)
    const scale = Math.min(1, 420 / cropW, 150 / cropH);
    const outW = Math.max(1, Math.round(cropW * scale));
    const outH = Math.max(1, Math.round(cropH * scale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return tempCanvas.toDataURL('image/png');
    outCtx.drawImage(tempCanvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
    return outCanvas.toDataURL('image/png');
  }, []);

  const getPointerPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_LOGICAL_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * CANVAS_LOGICAL_HEIGHT;
    return {
      x: Math.max(0, Math.min(CANVAS_LOGICAL_WIDTH, x)),
      y: Math.max(0, Math.min(CANVAS_LOGICAL_HEIGHT, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const pt = getPointerPoint(e);
    if (!pt) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable on legacy browser
    }
    setLocalError(null);
    isDrawingRef.current = true;
    const stroke: Stroke = {
      color: inkColor,
      width: e.pointerType === 'pen' ? 2.6 : 3.2,
      points: [pt],
    };
    currentStrokeRef.current = stroke;
    renderStrokesToCanvas(strokesRef.current, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !currentStrokeRef.current || disabled) return;
    const pt = getPointerPoint(e);
    if (!pt) return;
    e.preventDefault();
    const pts = currentStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.2) return;
    pts.push(pt);
    renderStrokesToCanvas(strokesRef.current, currentStrokeRef.current);
  };

  const finishActiveStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (e) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    const active = currentStrokeRef.current;
    currentStrokeRef.current = null;
    if (active && active.points.length > 0) {
      const next = [...strokesRef.current, active];
      strokesRef.current = next;
      setStrokes(next);
      setHasUnsavedStroke(true);
      renderStrokesToCanvas(next, null);
      const dataUrl = exportTrimmedTransparentPng(next);
      if (dataUrl) {
        onChange(dataUrl, { cleared: false });
      }
    }
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    const next = strokesRef.current.slice(0, -1);
    strokesRef.current = next;
    setStrokes(next);
    renderStrokesToCanvas(next, null);
    if (next.length === 0) {
      setHasUnsavedStroke(false);
    } else {
      const dataUrl = exportTrimmedTransparentPng(next);
      onChange(dataUrl, { cleared: false });
    }
  };

  const handleClearCanvas = () => {
    strokesRef.current = [];
    currentStrokeRef.current = null;
    setStrokes([]);
    setHasUnsavedStroke(false);
    setLocalError(null);
    renderStrokesToCanvas([], null);
  };

  const handleRemoveSaved = () => {
    handleClearCanvas();
    onChange('', { cleared: true });
    setIsDrawingMode(true);
  };

  const handleUploadFile = async (file?: File) => {
    if (!file) return;
    setLocalError(null);
    setIsUploading(true);
    try {
      const compressed = await compressStaffImageFile(file, 'signature');
      handleClearCanvas();
      onChange(compressed, { cleared: false });
      setIsDrawingMode(false);
    } catch (err: any) {
      setLocalError(err?.message || 'স্বাক্ষরের ছবি প্রসেস করতে সমস্যা হয়েছে।');
    } finally {
      setIsUploading(false);
    }
  };

  const handleConfirmExplicitSave = async () => {
    const activeData =
      strokesRef.current.length > 0
        ? exportTrimmedTransparentPng(strokesRef.current)
        : value;
    if (!isValidStaffImageRef(activeData)) {
      setLocalError('সংরক্ষণের আগে অনুগ্রহ করে আঙুল দিয়ে স্বাক্ষর আঁকুন অথবা ছবি আপলোড করুন।');
      return;
    }
    setLocalError(null);
    if (onExplicitSave) {
      await onExplicitSave(activeData);
      setHasUnsavedStroke(false);
      setIsDrawingMode(false);
    } else {
      onChange(activeData, { cleared: false });
      setHasUnsavedStroke(false);
      setIsDrawingMode(false);
    }
  };

  const primaryBtnClass =
    accentColor === 'emerald'
      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
      : 'bg-[#0F1E3D] hover:bg-slate-800 text-amber-300';

  const borderHighlightClass =
    accentColor === 'emerald' ? 'border-emerald-300 focus-within:border-emerald-500' : 'border-slate-300 focus-within:border-[#0F1E3D]';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3">
      {/* Header row with preview thumbnail + primary actions */}
      <div className={`flex ${compact ? 'flex-col sm:flex-row' : 'flex-col sm:flex-row'} sm:items-center gap-3`}>
        <div className="w-full sm:w-36 h-16 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
          {hasSavedSig ? (
            <img
              src={value}
              alt={title}
              className="max-w-full max-h-full object-contain"
            />
          ) : (
            <div className="text-center text-slate-400">
              <PenTool className="w-4 h-4 mx-auto text-slate-300" />
              <span className="text-[10px] block mt-0.5">স্বাক্ষর নেই</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-slate-900">{title}</h4>
            {description && (
              <p className="text-[11px] text-slate-600 leading-snug mt-0.5">{description}</p>
            )}
          </div>

          {!disabled && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  setIsDrawingMode((prev) => !prev);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${primaryBtnClass}`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>
                  {isDrawingMode
                    ? 'প্যাড বন্ধ করুন'
                    : hasSavedSig
                    ? 'আঙুলে নতুন স্বাক্ষর আঁকুন'
                    : 'আঙুলে স্বাক্ষর আঁকুন'}
                </span>
              </button>

              {allowUpload && (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploading ? 'প্রসেস হচ্ছে...' : 'ছবি আপলোড'}</span>
                </button>
              )}

              {hasSavedSig && (
                <button
                  type="button"
                  onClick={handleRemoveSaved}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>মুছুন</span>
                </button>
              )}
            </div>
          )}

          {allowUpload && (
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleUploadFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          )}
        </div>
      </div>

      {/* Interactive Finger-Drawing Canvas */}
      {isDrawingMode && !disabled && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-600">কালি:</span>
              {INK_COLORS.map((c) => {
                const active = inkColor === c.value;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setInkColor(c.value)}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 border cursor-pointer transition ${
                      active
                        ? 'border-slate-800 bg-slate-100 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block"
                      style={{ backgroundColor: c.value }}
                    />
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={handleUndo}
                className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                title="শেষ রেখাটি বাতিল করুন"
              >
                <Undo2 className="w-3 h-3" />
                <span>পিছনে</span>
              </button>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={handleClearCanvas}
                className="px-2 py-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>পরিষ্কার</span>
              </button>
            </div>
          </div>

          <div
            className={`relative w-full ${heightClass} rounded-xl border-2 border-dashed ${borderHighlightClass} bg-[#FCFCFA] overflow-hidden select-none`}
          >
            {/* Subtle signature baseline guide */}
            <div className="pointer-events-none absolute inset-x-6 bottom-6 sm:bottom-7 border-b border-dotted border-slate-400/75" />
            {strokes.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400 px-3 text-center">
                <PenTool className="w-5 h-5 mb-1 text-slate-300" />
                <span className="text-xs font-medium">
                  এখানে আঙুল (মোবাইলে) বা মাউস দিয়ে স্বাক্ষর করুন
                </span>
              </div>
            )}
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishActiveStroke}
              onPointerCancel={finishActiveStroke}
              onPointerLeave={(e) => {
                if (isDrawingRef.current) finishActiveStroke(e);
              }}
              className="w-full h-full touch-none cursor-crosshair block"
            />
          </div>

          {localError && (
            <p className="text-[11px] font-bold text-rose-700">{localError}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              {hasUnsavedStroke
                ? 'স্বাক্ষর আঁকা হয়েছে — প্রয়োজনে আরও ঠিক করুন বা নিচের বাটনে নিশ্চিত করুন।'
                : 'রেখার উপর স্বাক্ষর করলে সনদ ও ফলাফল পত্রে সুন্দরভাবে বসবে।'}
            </span>

            {(onExplicitSave || strokes.length > 0) && (
              <button
                type="button"
                disabled={isExplicitSaving || (strokes.length === 0 && !hasSavedSig)}
                onClick={() => void handleConfirmExplicitSave()}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${primaryBtnClass}`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {isExplicitSaving
                    ? 'সংরক্ষণ হচ্ছে...'
                    : onExplicitSave
                    ? explicitSaveLabel
                    : 'স্বাক্ষর ব্যবহার করুন'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
