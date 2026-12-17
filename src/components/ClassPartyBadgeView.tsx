import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import {
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderOpen,
  Printer,
  RotateCcw,
  Scissors,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { Student } from '../types';
import { getStudentPortalId, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { idbDelete, idbGet, idbSet } from '../utils/indexedDbStorage';

const DEFAULT_BADGE_TEMPLATE_URL = '/assets/aistudio/Colorful_Class_Party_School_Badge_e375dd46.png';
const CUSTOM_BADGE_TEMPLATE_IDB_KEY = 'dlikon_party_badge_custom_template_v1';
const CUSTOM_BADGE_CONFIG_IDB_KEY = 'dlikon_party_badge_layout_config_v1';

type LayerMode = 'auto' | 'under_template' | 'over_template';

interface BadgeLayoutConfig {
  photoCxPct: number;
  photoCyPct: number;
  photoDiameterPct: number;
  qrCxPct: number;
  qrCyPct: number;
  qrSizePct: number;
  qrBoxWidthPct: number;
  qrBoxHeightPct: number;
  layerMode: LayerMode;
  detectedHasTransparency: boolean;
}

const DEFAULT_LAYOUT_CONFIG: BadgeLayoutConfig = {
  // Exact pixel-calibrated coordinates for 1254x1254 Colorful_Class_Party_School_Badge_e375dd46.png
  photoCxPct: 49.6,
  photoCyPct: 42.15,
  photoDiameterPct: 38.8,
  qrCxPct: 85.29,
  qrCyPct: 56.78,
  qrSizePct: 15.8,
  qrBoxWidthPct: 20.6,
  qrBoxHeightPct: 16.6,
  layerMode: 'auto',
  detectedHasTransparency: true,
};

interface SavedCustomTemplate {
  dataUrl: string;
  fileName: string;
  updatedAt: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src.slice(0, 64)}`));
    img.src = src;
  });
}

function getStudentQrPayload(student: Student): string {
  return (
    student.securityQrCode ||
    `DLIKON-SEC-${(student.classId || 'CLS').toUpperCase()}-${student.roll}-${student.id.slice(-4).toUpperCase()}`
  );
}

/**
 * Inspects a newly uploaded badge template for transparent photo/QR cutouts.
 * Falls back gracefully to calibrated defaults if the image is opaque.
 */
async function detectBadgeCutoutsFromImage(img: HTMLImageElement): Promise<Partial<BadgeLayoutConfig>> {
  const sampleW = 240;
  const sampleH = 240;
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { detectedHasTransparency: false };

  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  // Sample interior pixels (excluding extreme outer circular corners) for transparent regions
  let centerTransparent = 0;
  let cMinX = sampleW;
  let cMaxX = 0;
  let cMinY = sampleH;
  let cMaxY = 0;

  for (let y = Math.floor(sampleH * 0.18); y <= Math.floor(sampleH * 0.72); y++) {
    for (let x = Math.floor(sampleW * 0.22); x <= Math.floor(sampleW * 0.78); x++) {
      const a = data[(y * sampleW + x) * 4 + 3];
      if (a < 80) {
        centerTransparent++;
        if (x < cMinX) cMinX = x;
        if (x > cMaxX) cMaxX = x;
        if (y < cMinY) cMinY = y;
        if (y > cMaxY) cMaxY = y;
      }
    }
  }

  let qrTransparent = 0;
  let qMinX = sampleW;
  let qMaxX = 0;
  let qMinY = sampleH;
  let qMaxY = 0;

  for (let y = Math.floor(sampleH * 0.4); y <= Math.floor(sampleH * 0.78); y++) {
    for (let x = Math.floor(sampleW * 0.7); x <= Math.floor(sampleW * 0.96); x++) {
      const a = data[(y * sampleW + x) * 4 + 3];
      if (a < 80) {
        qrTransparent++;
        if (x < qMinX) qMinX = x;
        if (x > qMaxX) qMaxX = x;
        if (y < qMinY) qMinY = y;
        if (y > qMaxY) qMaxY = y;
      }
    }
  }

  const hasTransparentCenter = centerTransparent > 180 && cMaxX > cMinX && cMaxY > cMinY;
  const hasTransparentQr = qrTransparent > 60 && qMaxX > qMinX && qMaxY > qMinY;

  const updates: Partial<BadgeLayoutConfig> = {
    detectedHasTransparency: hasTransparentCenter || hasTransparentQr,
  };

  if (hasTransparentCenter) {
    const wPct = ((cMaxX - cMinX + 1) / sampleW) * 100;
    const hPct = ((cMaxY - cMinY + 1) / sampleH) * 100;
    updates.photoCxPct = Number((((cMinX + cMaxX) / 2 / sampleW) * 100).toFixed(2));
    updates.photoCyPct = Number((((cMinY + cMaxY) / 2 / sampleH) * 100).toFixed(2));
    updates.photoDiameterPct = Number((Math.max(wPct, hPct) + 0.8).toFixed(2));
  }

  if (hasTransparentQr) {
    const qwPct = ((qMaxX - qMinX + 1) / sampleW) * 100;
    const qhPct = ((qMaxY - qMinY + 1) / sampleH) * 100;
    updates.qrCxPct = Number((((qMinX + qMaxX) / 2 / sampleW) * 100).toFixed(2));
    updates.qrCyPct = Number((((qMinY + qMaxY) / 2 / sampleH) * 100).toFixed(2));
    updates.qrBoxWidthPct = Number((qwPct + 0.6).toFixed(2));
    updates.qrBoxHeightPct = Number((qhPct + 0.6).toFixed(2));
    updates.qrSizePct = Number((Math.min(qwPct, qhPct) * 0.96).toFixed(2));
  }

  return updates;
}

function drawFallbackAvatarOnCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  student: Student
) {
  const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  grad.addColorStop(0, '#E0F2FE');
  grad.addColorStop(1, '#DBEAFE');
  ctx.fillStyle = grad;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // Simple clean silhouette + Bengali initials
  ctx.fillStyle = '#93C5FD';
  ctx.beginPath();
  ctx.arc(cx, cy - radius * 0.16, radius * 0.34, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy + radius * 0.72, radius * 0.64, Math.PI, 0);
  ctx.fill();

  const initial = (student.nameBn || 'শ').trim().slice(0, 1);
  ctx.fillStyle = '#0F1E3D';
  ctx.font = `700 ${Math.round(radius * 0.52)}px "Kalpurush", "Hind Siliguri", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initial, cx, cy - radius * 0.14);
}

async function renderBadgeCompositeCanvas(
  student: Student,
  templateImg: HTMLImageElement,
  layout: BadgeLayoutConfig,
  sizePx: number
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sizePx, sizePx);

  const photoCx = (layout.photoCxPct / 100) * sizePx;
  const photoCy = (layout.photoCyPct / 100) * sizePx;
  const photoRadius = ((layout.photoDiameterPct / 100) * sizePx) / 2;

  const qrCx = (layout.qrCxPct / 100) * sizePx;
  const qrCy = (layout.qrCyPct / 100) * sizePx;
  const qrBoxW = (layout.qrBoxWidthPct / 100) * sizePx;
  const qrBoxH = (layout.qrBoxHeightPct / 100) * sizePx;
  const qrDrawSize = (layout.qrSizePct / 100) * sizePx;

  // Prepare QR canvas
  const qrCanvas = document.createElement('canvas');
  const qrPayload = getStudentQrPayload(student);
  await QRCode.toCanvas(qrCanvas, qrPayload, {
    width: Math.max(120, Math.round(qrDrawSize * 1.35)),
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#091E42',
      light: '#FFFFFF',
    },
  });

  // Prepare student photo (best effort)
  let avatarImg: HTMLImageElement | null = null;
  if (student.avatarUrl) {
    try {
      avatarImg = await loadImage(student.avatarUrl);
    } catch {
      avatarImg = null;
    }
  }

  const drawPhotoAndQr = () => {
    // 1. Circular Student Photo
    ctx.save();
    ctx.beginPath();
    ctx.arc(photoCx, photoCy, photoRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(photoCx - photoRadius, photoCy - photoRadius, photoRadius * 2, photoRadius * 2);

    if (avatarImg && avatarImg.naturalWidth > 0 && avatarImg.naturalHeight > 0) {
      const boxSize = photoRadius * 2;
      const imgAspect = avatarImg.naturalWidth / avatarImg.naturalHeight;
      let drawW = boxSize;
      let drawH = boxSize;
      if (imgAspect > 1) {
        drawW = boxSize * imgAspect;
      } else {
        drawH = boxSize / imgAspect;
      }
      // Bias vertical framing slightly toward top so student faces never clip at forehead
      const drawX = photoCx - drawW / 2;
      const drawY = photoCy - drawH * 0.44;
      ctx.drawImage(avatarImg, drawX, drawY, drawW, drawH);
    } else {
      drawFallbackAvatarOnCircle(ctx, photoCx, photoCy, photoRadius, student);
    }
    ctx.restore();

    // 2. White QR Backing + Centered Crisp Square QR Code
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrCx - qrBoxW / 2, qrCy - qrBoxH / 2, qrBoxW, qrBoxH);
    ctx.drawImage(qrCanvas, qrCx - qrDrawSize / 2, qrCy - qrDrawSize / 2, qrDrawSize, qrDrawSize);
    ctx.restore();
  };

  const drawUnderTemplate =
    layout.layerMode === 'under_template' ||
    (layout.layerMode === 'auto' && layout.detectedHasTransparency);

  if (drawUnderTemplate) {
    drawPhotoAndQr();
    ctx.drawImage(templateImg, 0, 0, sizePx, sizePx);
  } else {
    ctx.drawImage(templateImg, 0, 0, sizePx, sizePx);
    drawPhotoAndQr();
  }

  return canvas;
}

function renderStudentCutLabelStrip(
  student: Student,
  classNameBn: string,
  widthPx: number,
  heightPx: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, widthPx, heightPx);

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const name = (student.nameBn || '').trim();
  const meta = `${classNameBn} · রোল ${toBengaliRoll(student.roll)} (${getStudentPortalId(student)})`;

  ctx.font = `700 ${Math.round(heightPx * 0.4)}px "Kalpurush", "Hind Siliguri", sans-serif`;
  ctx.fillText(name, widthPx / 2, heightPx * 0.34, widthPx - 12);

  ctx.fillStyle = '#475569';
  ctx.font = `500 ${Math.round(heightPx * 0.32)}px "Kalpurush", "Hind Siliguri", sans-serif`;
  ctx.fillText(meta, widthPx / 2, heightPx * 0.74, widthPx - 12);

  return canvas;
}

interface BadgeCardPreviewProps {
  student: Student;
  classNameBn: string;
  templateSrc: string;
  layout: BadgeLayoutConfig;
  showStudentLabel: boolean;
  compact?: boolean;
}

const BadgePreviewGraphic: React.FC<BadgeCardPreviewProps> = ({
  student,
  classNameBn,
  templateSrc,
  layout,
  showStudentLabel,
  compact = false,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const qrPayload = useMemo(() => getStudentQrPayload(student), [student]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#091E42', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const drawUnderTemplate =
    layout.layerMode === 'under_template' ||
    (layout.layerMode === 'auto' && layout.detectedHasTransparency);

  const initial = (student.nameBn || 'শ').trim().slice(0, 1);

  return (
    <div className="flex flex-col items-center w-full">
      <div className="relative w-full aspect-square overflow-hidden bg-white select-none">
        {!drawUnderTemplate && (
          <img
            src={templateSrc}
            alt="ক্লাস পার্টি ব্যাজ ফ্রেম"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          />
        )}

        {/* Center Circular Photo */}
        <div
          className="absolute rounded-full overflow-hidden bg-sky-50 flex items-center justify-center"
          style={{
            width: `${layout.photoDiameterPct}%`,
            height: `${layout.photoDiameterPct}%`,
            left: `${layout.photoCxPct}%`,
            top: `${layout.photoCyPct}%`,
            transform: 'translate(-50%, -50%)',
            zIndex: drawUnderTemplate ? 1 : 2,
          }}
        >
          {student.avatarUrl ? (
            <img
              src={student.avatarUrl}
              alt={student.nameBn}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-[50%_22%]"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-sky-100 to-blue-100 flex items-center justify-center">
              <span
                className={`font-bold text-[#0F1E3D] ${
                  compact ? 'text-xl sm:text-2xl' : 'text-4xl'
                }`}
              >
                {initial}
              </span>
            </div>
          )}
        </div>

        {/* Right QR Code Box */}
        <div
          className="absolute bg-white flex items-center justify-center"
          style={{
            width: `${layout.qrBoxWidthPct}%`,
            height: `${layout.qrBoxHeightPct}%`,
            left: `${layout.qrCxPct}%`,
            top: `${layout.qrCyPct}%`,
            transform: 'translate(-50%, -50%)',
            zIndex: drawUnderTemplate ? 1 : 2,
          }}
        >
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR ${student.nameBn}`}
              style={{
                width: `${(layout.qrSizePct / Math.max(1, layout.qrBoxWidthPct)) * 100}%`,
                height: `${(layout.qrSizePct / Math.max(1, layout.qrBoxHeightPct)) * 100}%`,
              }}
              className="object-contain"
            />
          )}
        </div>

        {drawUnderTemplate && (
          <img
            src={templateSrc}
            alt="ক্লাস পার্টি ব্যাজ ফ্রেম"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-contain pointer-events-none"
            style={{ zIndex: 3 }}
          />
        )}
      </div>

      {showStudentLabel && (
        <div className={`w-full text-center leading-tight ${compact ? 'pt-1' : 'pt-2'}`}>
          <div
            className={`font-bold text-slate-900 truncate ${
              compact ? 'text-[10px]' : 'text-xs'
            }`}
          >
            {student.nameBn}
          </div>
          <div
            className={`text-slate-600 tabular-nums truncate ${
              compact ? 'text-[9px]' : 'text-[11px]'
            }`}
          >
            {classNameBn} · রোল {toBengaliRoll(student.roll)}
          </div>
        </div>
      )}
    </div>
  );
};

export const ClassPartyBadgeView: React.FC<{ readOnly?: boolean }> = ({
  readOnly = false,
}) => {
  const { classes, students } = useSchool();

  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyWithPhoto, setOnlyWithPhoto] = useState<boolean>(false);
  const [showStudentLabel, setShowStudentLabel] = useState<boolean>(true);
  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);

  const [templateSrc, setTemplateSrc] = useState<string>(DEFAULT_BADGE_TEMPLATE_URL);
  const [templateFileName, setTemplateFileName] = useState<string>(
    'Colorful_Class_Party_School_Badge_e375dd46.png'
  );
  const [isCustomTemplate, setIsCustomTemplate] = useState<boolean>(false);
  const [layoutConfig, setLayoutConfig] = useState<BadgeLayoutConfig>(DEFAULT_LAYOUT_CONFIG);

  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [hasInitializedSelection, setHasInitializedSelection] = useState<boolean>(false);
  const [previewPageIndex, setPreviewPageIndex] = useState<number>(0);

  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [pdfProgressText, setPdfProgressText] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const templateFileInputRef = useRef<HTMLInputElement | null>(null);

  // Restore saved custom template & layout config from IndexedDB
  useEffect(() => {
    let active = true;
    Promise.all([
      idbGet<SavedCustomTemplate>(CUSTOM_BADGE_TEMPLATE_IDB_KEY).catch(() => null),
      idbGet<BadgeLayoutConfig>(CUSTOM_BADGE_CONFIG_IDB_KEY).catch(() => null),
    ]).then(([savedTpl, savedCfg]) => {
      if (!active) return;
      if (savedTpl?.dataUrl) {
        setTemplateSrc(savedTpl.dataUrl);
        setTemplateFileName(savedTpl.fileName || 'custom-badge.png');
        setIsCustomTemplate(true);
      }
      if (savedCfg && typeof savedCfg === 'object') {
        setLayoutConfig({ ...DEFAULT_LAYOUT_CONFIG, ...savedCfg });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const classMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of classes) {
      map.set(c.id, c.nameBn);
    }
    return map;
  }, [classes]);

  const classOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    classes.forEach((c, idx) => map.set(c.id, idx));
    return map;
  }, [classes]);

  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) => {
      const ca = classOrderMap.get(a.classId) ?? 999;
      const cb = classOrderMap.get(b.classId) ?? 999;
      if (ca !== cb) return ca - cb;
      return (Number(a.roll) || 0) - (Number(b.roll) || 0);
    });
  }, [students, classOrderMap]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedStudents.filter((s) => {
      if (selectedClassId !== 'all' && s.classId !== selectedClassId) return false;
      if (onlyWithPhoto && !s.avatarUrl) return false;
      if (!q) return true;
      const clsName = (classMap.get(s.classId) || '').toLowerCase();
      const portalId = getStudentPortalId(s).toLowerCase();
      return (
        (s.nameBn || '').toLowerCase().includes(q) ||
        String(s.roll).includes(q) ||
        toBengaliRoll(s.roll).includes(q) ||
        clsName.includes(q) ||
        portalId.includes(q)
      );
    });
  }, [sortedStudents, selectedClassId, onlyWithPhoto, searchQuery, classMap]);

  // Select all students initially on first load
  useEffect(() => {
    if (!hasInitializedSelection && sortedStudents.length > 0) {
      setSelectedStudentIds(new Set(sortedStudents.map((s) => s.id)));
      setHasInitializedSelection(true);
    }
  }, [sortedStudents, hasInitializedSelection]);

  // Whenever class filter changes, automatically select all matching filtered students for convenience
  const handleClassFilterChange = (nextClassId: string) => {
    setSelectedClassId(nextClassId);
    setPreviewPageIndex(0);
    const nextMatching = sortedStudents.filter((s) => {
      if (nextClassId !== 'all' && s.classId !== nextClassId) return false;
      if (onlyWithPhoto && !s.avatarUrl) return false;
      return true;
    });
    setSelectedStudentIds(new Set(nextMatching.map((s) => s.id)));
  };

  const selectedStudents = useMemo(
    () => sortedStudents.filter((s) => selectedStudentIds.has(s.id)),
    [sortedStudents, selectedStudentIds]
  );

  // Strictly 12 badges per A4 page (3 columns x 4 rows)
  const pages = useMemo(() => {
    const chunked: Student[][] = [];
    for (let i = 0; i < selectedStudents.length; i += 12) {
      chunked.push(selectedStudents.slice(i, i + 12));
    }
    return chunked;
  }, [selectedStudents]);

  useEffect(() => {
    if (previewPageIndex >= pages.length && pages.length > 0) {
      setPreviewPageIndex(pages.length - 1);
    } else if (pages.length === 0 && previewPageIndex !== 0) {
      setPreviewPageIndex(0);
    }
  }, [pages.length, previewPageIndex]);

  const activePreviewPage = pages[previewPageIndex] || [];
  const heroSampleStudent = selectedStudents[0] || filteredStudents[0] || sortedStudents[0] || null;

  const updateLayoutField = useCallback(
    <K extends keyof BadgeLayoutConfig>(key: K, value: BadgeLayoutConfig[K]) => {
      setLayoutConfig((prev) => {
        const next = { ...prev, [key]: value };
        void idbSet(CUSTOM_BADGE_CONFIG_IDB_KEY, next);
        return next;
      });
    },
    []
  );

  const handleBrowseTemplateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);

    if (!file.type.startsWith('image/')) {
      setErrorMessage('অনুগ্রহ করে PNG, JPG বা WEBP ফরম্যাটের ব্যাজ ছবি নির্বাচন করুন।');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      try {
        const img = await loadImage(dataUrl);
        const detected = await detectBadgeCutoutsFromImage(img);
        const nextLayout: BadgeLayoutConfig = {
          ...DEFAULT_LAYOUT_CONFIG,
          ...detected,
        };
        setTemplateSrc(dataUrl);
        setTemplateFileName(file.name);
        setIsCustomTemplate(true);
        setLayoutConfig(nextLayout);
        await idbSet(CUSTOM_BADGE_TEMPLATE_IDB_KEY, {
          dataUrl,
          fileName: file.name,
          updatedAt: new Date().toISOString(),
        });
        await idbSet(CUSTOM_BADGE_CONFIG_IDB_KEY, nextLayout);
        setStatusMessage(
          `নতুন ব্যাজ টেমপ্লেট "${file.name}" লোড হয়েছে। প্রয়োজনে অবস্থান/সাইজ থেকে সামান্য মিলিয়ে নিতে পারেন।`
        );
      } catch {
        setErrorMessage('নির্বাচিত ছবিটি পড়া যায়নি। অনুগ্রহ করে অন্য একটি PNG বা JPG ফাইল দিন।');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetDefaultTemplate = async () => {
    setTemplateSrc(DEFAULT_BADGE_TEMPLATE_URL);
    setTemplateFileName('Colorful_Class_Party_School_Badge_e375dd46.png');
    setIsCustomTemplate(false);
    setLayoutConfig(DEFAULT_LAYOUT_CONFIG);
    setErrorMessage(null);
    await Promise.all([
      idbDelete(CUSTOM_BADGE_TEMPLATE_IDB_KEY),
      idbDelete(CUSTOM_BADGE_CONFIG_IDB_KEY),
    ]);
    setStatusMessage('ডিফল্ট ক্লাস পার্টি ব্যাজ ডিজাইনে ফিরিয়ে আনা হয়েছে।');
  };

  const toggleStudentSelection = (studentId: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      for (const s of filteredStudents) next.add(s.id);
      return next;
    });
  };

  const handleClearFilteredSelection = () => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      for (const s of filteredStudents) next.delete(s.id);
      return next;
    });
  };

  /**
   * Direct High-DPI Canvas-to-jsPDF generator:
   * Strictly 3 columns x 4 rows = 12 badges per A4 portrait page (210mm x 297mm).
   */
  const handleDownloadA4Pdf = async () => {
    if (selectedStudents.length === 0) {
      setErrorMessage('পিডিএফ ডাউনলোডের আগে কমপক্ষে ১ জন শিক্ষার্থী নির্বাচন করুন।');
      return;
    }

    setIsGeneratingPdf(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setPdfProgressText(`প্রস্তুত হচ্ছে (০ / ${toBengaliNumber(selectedStudents.length)})...`);

    try {
      const templateImg = await loadImage(templateSrc);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pageW = 210;
      const pageH = 297;
      const cols = 3;
      const rows = 4;
      const badgesPerPage = cols * rows; // 12 per A4 sheet

      const badgeSizeMm = 60;
      const labelHeightMm = showStudentLabel ? 6.5 : 0;
      const colGapMm = 6; // 3*60 + 2*6 = 192mm -> 9mm left/right margins
      const rowGapMm = showStudentLabel ? 3.5 : 9; // 4*(60+6.5)+3*3.5 = 276.5mm -> ~10.25mm top/bottom
      const gridTotalW = cols * badgeSizeMm + (cols - 1) * colGapMm;
      const gridTotalH = rows * (badgeSizeMm + labelHeightMm) + (rows - 1) * rowGapMm;
      const marginLeftMm = (pageW - gridTotalW) / 2;
      const marginTopMm = (pageH - gridTotalH) / 2;

      const total = selectedStudents.length;
      const totalPages = Math.ceil(total / badgesPerPage);

      for (let pIdx = 0; pIdx < totalPages; pIdx++) {
        if (pIdx > 0) {
          pdf.addPage('a4', 'portrait');
        }

        // Light dashed A4 cut guides between rows and columns
        if (showCutGuides) {
          pdf.setDrawColor(203, 213, 225);
          pdf.setLineWidth(0.2);
          (pdf as any).setLineDashPattern?.([1.5, 1.5], 0);

          for (let c = 1; c < cols; c++) {
            const xGuide = marginLeftMm + c * badgeSizeMm + (c - 0.5) * colGapMm;
            pdf.line(xGuide, marginTopMm - 3, xGuide, marginTopMm + gridTotalH + 3);
          }
          for (let r = 1; r < rows; r++) {
            const yGuide =
              marginTopMm + r * (badgeSizeMm + labelHeightMm) + (r - 0.5) * rowGapMm;
            pdf.line(marginLeftMm - 3, yGuide, marginLeftMm + gridTotalW + 3, yGuide);
          }
          (pdf as any).setLineDashPattern?.([], 0);
        }

        const pageSlice = selectedStudents.slice(pIdx * badgesPerPage, (pIdx + 1) * badgesPerPage);
        for (let slot = 0; slot < pageSlice.length; slot++) {
          const student = pageSlice[slot];
          const globalIdx = pIdx * badgesPerPage + slot + 1;
          setPdfProgressText(
            `ব্যাজ তৈরি হচ্ছে (${toBengaliNumber(globalIdx)} / ${toBengaliNumber(total)})...`
          );

          const col = slot % cols;
          const row = Math.floor(slot / cols);
          const xMm = marginLeftMm + col * (badgeSizeMm + colGapMm);
          const yMm = marginTopMm + row * (badgeSizeMm + labelHeightMm + rowGapMm);

          // 680x680px ~ 288 DPI at 60mm
          const compositeCanvas = await renderBadgeCompositeCanvas(
            student,
            templateImg,
            layoutConfig,
            680
          );
          const badgeDataUrl = compositeCanvas.toDataURL('image/png', 0.96);
          pdf.addImage(
            badgeDataUrl,
            'PNG',
            xMm,
            yMm,
            badgeSizeMm,
            badgeSizeMm,
            undefined,
            'FAST'
          );

          if (showStudentLabel) {
            const clsName = classMap.get(student.classId) || student.classId;
            const labelCanvas = renderStudentCutLabelStrip(student, clsName, 600, 65);
            const labelUrl = labelCanvas.toDataURL('image/png', 0.95);
            pdf.addImage(
              labelUrl,
              'PNG',
              xMm,
              yMm + badgeSizeMm + 0.5,
              badgeSizeMm,
              labelHeightMm - 0.5,
              undefined,
              'FAST'
            );
          }
        }
      }

      const clsTag =
        selectedClassId === 'all'
          ? 'all-classes'
          : (classMap.get(selectedClassId) || selectedClassId).replace(/\s+/g, '-');
      const fileName = `class-party-badges-${clsTag}-12perA4.pdf`;
      pdf.save(fileName);

      setStatusMessage(
        `মোট ${toBengaliNumber(total)} জন শিক্ষার্থীর জন্য ${toBengaliNumber(totalPages)} পাতার A4 পিডিএফ (${fileName}) ডাউনলোড হয়েছে।`
      );
    } catch (err) {
      console.error('Class Party Badge PDF generation failed:', err);
      setErrorMessage('পিডিএফ তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgressText('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action & Context Header */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>ডি-লিকন মডেল একাডেমী</span>
              <span aria-hidden="true">·</span>
              <span>ক্লাস পার্টি ব্যাজ স্টুডিও</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">১ পাতায় ৩×৪ = ১২টি ব্যাজ (A4)</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#0F1E3D] text-balance">
              ক্লাস পার্টি স্টুডেন্ট ব্যাজ ও A4 প্রিন্টযোগ্য পিডিএফ জেনারেটর
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              মাঝের বৃত্তাকার ফ্রেমে শিক্ষার্থীর ছবি ও পাশের বক্সে স্বয়ংক্রিয়ভাবে শিক্ষার্থীর QR কোড বসিয়ে প্রতি A4 পাতায় ৩টি করে ৪ লাইনে ১২টি ব্যাজসহ প্রিন্টযোগ্য PDF তৈরি করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!readOnly && (
              <>
                <input
                  ref={templateFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleBrowseTemplateFile}
                  className="hidden"
                  data-testid="party-badge-browse-input"
                />
                <button
                  type="button"
                  data-testid="party-badge-browse-btn"
                  onClick={() => templateFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="w-4 h-4 text-[#0F1E3D]" />
                  <span>ব্রাউজ করে ব্যাজ পরিবর্তন</span>
                </button>
              </>
            )}

            <button
              type="button"
              data-testid="party-badge-print-btn"
              onClick={() => window.print()}
              disabled={selectedStudents.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>প্রিন্ট</span>
            </button>

            <button
              type="button"
              data-testid="party-badge-download-pdf-btn"
              onClick={handleDownloadA4Pdf}
              disabled={isGeneratingPdf || selectedStudents.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Download className="w-4 h-4 text-amber-300" />
              <span>
                {isGeneratingPdf
                  ? pdfProgressText || 'পিডিএফ তৈরি হচ্ছে...'
                  : 'PDF ডাউনলোড করুন (১২টি/A4)'}
              </span>
            </button>
          </div>
        </div>

        {(statusMessage || errorMessage) && (
          <div
            className={`mt-4 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-medium ${
              errorMessage
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            {errorMessage || statusMessage}
          </div>
        )}
      </div>

      {/* Main Split Workspace: Controls + Student Selection on Left, Live Sample + A4 12-per-page Preview on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar (4 cols): Template Info, Alignment Tuning, & Student Selector */}
        <aside className="no-print lg:col-span-4 space-y-5">
          {/* Template & Fine-Tuning Control */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>সক্রিয় ব্যাজ ডিজাইন</span>
                </h2>
                <p className="text-xs text-slate-500 truncate mt-0.5" title={templateFileName}>
                  {templateFileName}
                </p>
              </div>
              {!readOnly && isCustomTemplate && (
                <button
                  type="button"
                  onClick={handleResetDefaultTemplate}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ডিফল্ট</span>
                </button>
              )}
            </div>

            {/* Live Single Composite Card Preview */}
            {heroSampleStudent && (
              <div className="bg-slate-50 rounded-lg border border-slate-200 p-3 flex flex-col items-center">
                <div className="w-52 max-w-full">
                  <BadgePreviewGraphic
                    student={heroSampleStudent}
                    classNameBn={
                      classMap.get(heroSampleStudent.classId) || heroSampleStudent.classId
                    }
                    templateSrc={templateSrc}
                    layout={layoutConfig}
                    showStudentLabel={false}
                  />
                </div>
                <div className="text-center mt-2 text-xs text-slate-600 tabular-nums">
                  প্রিভিউ: <strong className="text-slate-900">{heroSampleStudent.nameBn}</strong> (
                  {classMap.get(heroSampleStudent.classId) || heroSampleStudent.classId} · রোল{' '}
                  {toBengaliRoll(heroSampleStudent.roll)})
                </div>
              </div>
            )}

            {/* Toggleable Print Options */}
            <div className="space-y-2 pt-1 border-t border-slate-100 text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                <span className="font-medium text-slate-700">প্রতি ব্যাজের নিচে নাম ও রোল দেখান</span>
                <input
                  type="checkbox"
                  checked={showStudentLabel}
                  onChange={(e) => setShowStudentLabel(e.target.checked)}
                  className="w-4 h-4 accent-[#0F1E3D]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                <span className="font-medium text-slate-700 flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-slate-500" />
                  <span>A4 কাটিং গাইড দাগ দেখান</span>
                </span>
                <input
                  type="checkbox"
                  checked={showCutGuides}
                  onChange={(e) => setShowCutGuides(e.target.checked)}
                  className="w-4 h-4 accent-[#0F1E3D]"
                />
              </label>
            </div>

            {/* Optional Fine-Tuning for Custom Uploaded Templates */}
            {!readOnly && (
              <div className="border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdjustPanel((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-[#0F1E3D] py-1.5 cursor-pointer"
                >
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>নতুন টেমপ্লেটের ছবি/QR অবস্থান সমন্বয়</span>
                </span>
                <span>{showAdjustPanel ? 'বন্ধ করুন' : 'খুলুন'}</span>
              </button>

              {showAdjustPanel && (
                <div className="mt-2 pt-2 border-t border-slate-100 space-y-2.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-medium">লেয়ার মোড</span>
                    <select
                      value={layoutConfig.layerMode}
                      onChange={(e) =>
                        updateLayoutField('layerMode', e.target.value as LayerMode)
                      }
                      className="px-2 py-1 rounded border border-slate-300 bg-white text-xs text-slate-800"
                    >
                      <option value="auto">স্বয়ংক্রিয়</option>
                      <option value="under_template">ফ্রেমের পেছনে (PNG কাটআউট)</option>
                      <option value="over_template">ফ্রেমের উপরে (সলিড JPG/PNG)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-600 mb-0.5">
                      <span>ছবির X / Y / সাইজ</span>
                      <span>
                        {layoutConfig.photoCxPct}% · {layoutConfig.photoCyPct}% ·{' '}
                        {layoutConfig.photoDiameterPct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="range"
                        min={15}
                        max={85}
                        step={0.5}
                        value={layoutConfig.photoCxPct}
                        onChange={(e) =>
                          updateLayoutField('photoCxPct', Number(e.target.value))
                        }
                        title="ছবি অনুভূমিক অবস্থান"
                      />
                      <input
                        type="range"
                        min={15}
                        max={85}
                        step={0.5}
                        value={layoutConfig.photoCyPct}
                        onChange={(e) =>
                          updateLayoutField('photoCyPct', Number(e.target.value))
                        }
                        title="ছবি উল্লম্ব অবস্থান"
                      />
                      <input
                        type="range"
                        min={20}
                        max={60}
                        step={0.5}
                        value={layoutConfig.photoDiameterPct}
                        onChange={(e) =>
                          updateLayoutField('photoDiameterPct', Number(e.target.value))
                        }
                        title="ছবির বৃত্তাকার ব্যাস"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-600 mb-0.5">
                      <span>QR কোডের X / Y / সাইজ</span>
                      <span>
                        {layoutConfig.qrCxPct}% · {layoutConfig.qrCyPct}% ·{' '}
                        {layoutConfig.qrSizePct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="range"
                        min={10}
                        max={92}
                        step={0.5}
                        value={layoutConfig.qrCxPct}
                        onChange={(e) => updateLayoutField('qrCxPct', Number(e.target.value))}
                        title="QR অনুভূমিক অবস্থান"
                      />
                      <input
                        type="range"
                        min={10}
                        max={92}
                        step={0.5}
                        value={layoutConfig.qrCyPct}
                        onChange={(e) => updateLayoutField('qrCyPct', Number(e.target.value))}
                        title="QR উল্লম্ব অবস্থান"
                      />
                      <input
                        type="range"
                        min={8}
                        max={30}
                        step={0.5}
                        value={layoutConfig.qrSizePct}
                        onChange={(e) =>
                          updateLayoutField('qrSizePct', Number(e.target.value))
                        }
                        title="QR কোড সাইজ"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setLayoutConfig(DEFAULT_LAYOUT_CONFIG);
                      void idbSet(CUSTOM_BADGE_CONFIG_IDB_KEY, DEFAULT_LAYOUT_CONFIG);
                    }}
                    className="text-xs text-[#0F1E3D] font-semibold hover:underline cursor-pointer"
                  >
                  মাপ ডিফল্টে রিসেট করুন
                  </button>
                </div>
              )}
              </div>
            )}
          </div>

          {/* Student Filter & Checkbox List */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0F1E3D]" />
                <span>শিক্ষার্থী নির্বাচন</span>
              </h2>
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                {toBengaliNumber(selectedStudents.length)} জন নির্বাচিত ·{' '}
                {toBengaliNumber(pages.length)} পাতা
              </span>
            </div>

            <div className="space-y-2">
              <select
                value={selectedClassId}
                onChange={(e) => handleClassFilterChange(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
              >
                <option value="all">
                  সকল শ্রেণি ({toBengaliNumber(students.length)} জন)
                </option>
                {classes.map((cls) => {
                  const cnt = students.filter((s) => s.classId === cls.id).length;
                  return (
                    <option key={cls.id} value={cls.id}>
                      {cls.nameBn} ({toBengaliNumber(cnt)} জন)
                    </option>
                  );
                })}
              </select>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="নাম, রোল বা আইডি দিয়ে খুঁজুন..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                />
              </div>

              <label className="flex items-center justify-between text-xs text-slate-600 cursor-pointer pt-0.5">
                <span>কেবল ছবি আপলোড করা শিক্ষার্থী দেখান</span>
                <input
                  type="checkbox"
                  checked={onlyWithPhoto}
                  onChange={(e) => setOnlyWithPhoto(e.target.checked)}
                  className="w-4 h-4 accent-[#0F1E3D]"
                />
              </label>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                >
                  ফিল্টারকৃত সবাই নির্বাচন
                </button>
                <button
                  type="button"
                  onClick={handleClearFilteredSelection}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-xs font-semibold text-slate-700 hover:text-rose-700 cursor-pointer whitespace-nowrap"
                >
                  বাতিল
                </button>
              </div>
            </div>

            <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {filteredStudents.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  কোনো শিক্ষার্থী পাওয়া যায়নি।
                </div>
              ) : (
                filteredStudents.map((s) => {
                  const checked = selectedStudentIds.has(s.id);
                  const clsName = classMap.get(s.classId) || s.classId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleStudentSelection(s.id)}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                        checked ? 'bg-indigo-50/60' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#0F1E3D] border-[#0F1E3D] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        {s.avatarUrl ? (
                          <img
                            src={s.avatarUrl}
                            alt={s.nameBn}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-bold text-slate-600 shrink-0">
                            {(s.nameBn || 'শ').slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {s.nameBn}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums truncate">
                            {clsName} · রোল {toBengaliRoll(s.roll)}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {getStudentPortalId(s)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Right Panel (8 cols): A4 Sheet Preview (3 Columns x 4 Rows = 12 Badges per Page) */}
        <section className="lg:col-span-8 space-y-4">
          <div className="no-print bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-slate-700 tabular-nums">
              <strong className="text-[#0F1E3D]">A4 শিট প্রিভিউ:</strong> প্রতি পাতায় ৩টি × ৪ লাইন ={' '}
              <strong>১২টি</strong> ব্যাজ
              {pages.length > 0 && (
                <>
                  {' '}
                  · পৃষ্ঠা <strong>{toBengaliNumber(previewPageIndex + 1)}</strong> /{' '}
                  {toBengaliNumber(pages.length)}
                </>
              )}
            </div>

            {pages.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={previewPageIndex === 0}
                  onClick={() => setPreviewPageIndex((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>আগের পাতা</span>
                </button>
                <button
                  type="button"
                  disabled={previewPageIndex >= pages.length - 1}
                  onClick={() => setPreviewPageIndex((p) => Math.min(pages.length - 1, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-40"
                >
                  <span>পরের পাতা</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {pages.length === 0 ? (
            <div className="no-print bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                কোনো শিক্ষার্থী নির্বাচিত নেই
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                বাম পাশের তালিকা থেকে শ্রেণি বা শিক্ষার্থী নির্বাচন করুন। প্রতি পাতায় ১২টি করে A4 শিট এখানে দেখা যাবে।
              </p>
            </div>
          ) : (
            <>
              {/* Interactive On-Screen Preview of Current A4 Page (3x4 = 12 badges) */}
              <div className="no-print bg-slate-200/70 rounded-xl p-3 sm:p-5 overflow-x-auto">
                <div
                  className="mx-auto bg-white shadow-sm border border-slate-300"
                  style={{
                    width: '100%',
                    maxWidth: '794px',
                    aspectRatio: '210 / 297',
                    padding: '4.5% 4.2%',
                  }}
                >
                  <div className="grid grid-cols-3 grid-rows-4 gap-x-3 gap-y-2.5 h-full">
                    {Array.from({ length: 12 }).map((_, slotIdx) => {
                      const std = activePreviewPage[slotIdx];
                      if (!std) {
                        return (
                          <div
                            key={`empty-${slotIdx}`}
                            className="border border-dashed border-slate-200 rounded-lg"
                          />
                        );
                      }
                      return (
                        <div
                          key={std.id}
                          className={`flex flex-col items-center justify-center p-1 ${
                            showCutGuides ? 'border border-dashed border-slate-300/80' : ''
                          }`}
                        >
                          <BadgePreviewGraphic
                            student={std}
                            classNameBn={classMap.get(std.classId) || std.classId}
                            templateSrc={templateSrc}
                            layout={layoutConfig}
                            showStudentLabel={showStudentLabel}
                            compact
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Hidden-on-screen Print-Only All A4 Pages for Browser Print (window.print) */}
              <div className="hidden print:block space-y-0">
                {pages.map((pageStudents, pIdx) => (
                  <div
                    key={`print-page-${pIdx}`}
                    className="bg-white break-after-page"
                    style={{
                      width: '210mm',
                      height: '297mm',
                      padding: '11mm 9mm',
                      boxSizing: 'border-box',
                    }}
                  >
                    <div
                      className="grid grid-cols-3 grid-rows-4"
                      style={{
                        columnGap: '6mm',
                        rowGap: showStudentLabel ? '3.5mm' : '8mm',
                        width: '100%',
                        height: '100%',
                      }}
                    >
                      {pageStudents.map((std) => (
                        <div
                          key={`print-${std.id}`}
                          className={`flex flex-col items-center justify-start ${
                            showCutGuides ? 'border border-dashed border-slate-300' : ''
                          }`}
                        >
                          <div style={{ width: '58mm', height: '58mm' }}>
                            <BadgePreviewGraphic
                              student={std}
                              classNameBn={classMap.get(std.classId) || std.classId}
                              templateSrc={templateSrc}
                              layout={layoutConfig}
                              showStudentLabel={showStudentLabel}
                              compact
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
