import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

export interface PDFExportOptions {
  fileName?: string;
  quality?: number; // scale factor, default 2 (high DPI)
  orientation?: 'portrait' | 'landscape';
  format?: 'a4' | 'legal' | 'letter';
  margin?: number; // in mm, default 8
  onProgress?: (current: number, total: number, message: string) => void;
}

const UNSUPPORTED_COLOR_FN_TEST = /(?:oklch|oklab|color-mix|(?<![a-z-])(?:lab|lch|color))\s*\(/i;
const UNSUPPORTED_COLOR_FN_START = /(?:oklch|oklab|color-mix|(?<![a-z-])(?:lab|lch|color))\s*\(/gi;

const COLOR_STYLE_PROPS: Array<{ js: string; css: string }> = [
  { js: 'color', css: 'color' },
  { js: 'backgroundColor', css: 'background-color' },
  { js: 'backgroundImage', css: 'background-image' },
  { js: 'borderTopColor', css: 'border-top-color' },
  { js: 'borderRightColor', css: 'border-right-color' },
  { js: 'borderBottomColor', css: 'border-bottom-color' },
  { js: 'borderLeftColor', css: 'border-left-color' },
  { js: 'outlineColor', css: 'outline-color' },
  { js: 'textDecorationColor', css: 'text-decoration-color' },
  { js: 'boxShadow', css: 'box-shadow' },
  { js: 'textShadow', css: 'text-shadow' },
  { js: 'fill', css: 'fill' },
  { js: 'stroke', css: 'stroke' },
  { js: 'columnRuleColor', css: 'column-rule-color' },
  { js: 'caretColor', css: 'caret-color' },
  { js: 'accentColor', css: 'accent-color' },
];

const colorConversionCache = new Map<string, string>();
let cachedColorCanvasCtx: CanvasRenderingContext2D | null | undefined;

function getColorCanvasCtx(): CanvasRenderingContext2D | null {
  if (cachedColorCanvasCtx !== undefined) return cachedColorCanvasCtx;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    cachedColorCanvasCtx = canvas.getContext('2d', { willReadFrequently: true });
  } catch {
    cachedColorCanvasCtx = null;
  }
  return cachedColorCanvasCtx;
}

function convertUnsupportedColorTokenToRgba(token: string): string {
  const key = token.trim();
  const cached = colorConversionCache.get(key);
  if (cached !== undefined) return cached;

  const ctx = getColorCanvasCtx();
  if (!ctx) return key;

  try {
    // Use an unlikely sentinel to detect whether the browser accepted the color expression
    const sentinel = '#010203';
    ctx.fillStyle = sentinel;
    ctx.fillStyle = key;
    const resolvedStyle = ctx.fillStyle;
    if (resolvedStyle === sentinel && !/010203|1,\s*2,\s*3/.test(key)) {
      colorConversionCache.set(key, key);
      return key;
    }

    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = key;
    ctx.fillRect(0, 0, 1, 1);
    const data = ctx.getImageData(0, 0, 1, 1).data;
    const alpha = Number((data[3] / 255).toFixed(3));
    const result =
      alpha >= 0.999
        ? `rgb(${data[0]}, ${data[1]}, ${data[2]})`
        : `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${alpha})`;
    colorConversionCache.set(key, result);
    return result;
  } catch {
    colorConversionCache.set(key, key);
    return key;
  }
}

function replaceUnsupportedColorFunctions(input: string): string {
  if (!input || !UNSUPPORTED_COLOR_FN_TEST.test(input)) return input;

  let out = '';
  let cursor = 0;
  UNSUPPORTED_COLOR_FN_START.lastIndex = 0;

  while (cursor < input.length) {
    UNSUPPORTED_COLOR_FN_START.lastIndex = cursor;
    const match = UNSUPPORTED_COLOR_FN_START.exec(input);
    if (!match) {
      out += input.slice(cursor);
      break;
    }

    const startIdx = match.index;
    const openParenIdx = input.indexOf('(', startIdx);
    if (openParenIdx === -1) {
      out += input.slice(cursor);
      break;
    }

    // Balance parentheses so nested functions like color-mix(in oklab, oklch(...) 50%, transparent) are handled intact
    let depth = 0;
    let endIdx = -1;
    for (let j = openParenIdx; j < input.length; j++) {
      const ch = input[j];
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) {
          endIdx = j;
          break;
        }
      }
    }

    if (endIdx === -1) {
      out += input.slice(cursor);
      break;
    }

    const token = input.slice(startIdx, endIdx + 1);
    out += input.slice(cursor, startIdx);

    // Avoid breaking unresolved CSS variables inside stylesheets
    if (token.includes('var(')) {
      const fallback = token.toLowerCase().startsWith('color-mix')
        ? 'rgba(0, 0, 0, 0.12)'
        : token;
      out += fallback;
    } else {
      const converted = convertUnsupportedColorTokenToRgba(token);
      out += UNSUPPORTED_COLOR_FN_TEST.test(converted) ? 'rgb(15, 23, 42)' : converted;
    }

    cursor = endIdx + 1;
  }

  return out;
}

function sanitizeClonedDocumentColors(clonedDoc: Document, clonedElement?: HTMLElement): void {
  // 1. Rewrite Tailwind v4 oklch/oklab/color-mix inside <style> tags in the cloned document
  const styleTags = Array.from(clonedDoc.querySelectorAll('style'));
  for (const styleEl of styleTags) {
    const raw = styleEl.textContent || '';
    if (UNSUPPORTED_COLOR_FN_TEST.test(raw)) {
      styleEl.textContent = replaceUnsupportedColorFunctions(raw);
    }
  }

  // 2. Also sanitize any external <link rel="stylesheet"> we can read
  const linkTags = Array.from(clonedDoc.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[];
  for (const linkEl of linkTags) {
    try {
      const sheet = linkEl.sheet;
      if (!sheet || !sheet.cssRules) continue;
      let combined = '';
      let hasUnsupported = false;
      for (let i = 0; i < sheet.cssRules.length; i++) {
        const ruleText = sheet.cssRules[i].cssText;
        if (UNSUPPORTED_COLOR_FN_TEST.test(ruleText)) hasUnsupported = true;
        combined += ruleText + '\n';
      }
      if (hasUnsupported) {
        const replacement = clonedDoc.createElement('style');
        replacement.textContent = replaceUnsupportedColorFunctions(combined);
        linkEl.parentNode?.insertBefore(replacement, linkEl);
        linkEl.disabled = true;
      }
    } catch {
      // Cross-origin stylesheet — skip safely
    }
  }

  // 3. Inline-resolve any remaining computed unsupported colors on captured elements
  const win = clonedDoc.defaultView;
  if (!win) return;

  const targets: HTMLElement[] = [clonedDoc.documentElement, clonedDoc.body];
  if (clonedElement) {
    targets.push(clonedElement);
    const descendants = clonedElement.querySelectorAll('*');
    for (let i = 0; i < descendants.length; i++) {
      const node = descendants[i];
      if (node instanceof win.HTMLElement || node instanceof win.SVGElement) {
        targets.push(node as HTMLElement);
      }
    }
  }

  for (let i = 0; i < targets.length; i++) {
    const node = targets[i];
    if (!node || !node.style) continue;
    let computed: CSSStyleDeclaration;
    try {
      computed = win.getComputedStyle(node);
    } catch {
      continue;
    }

    for (let p = 0; p < COLOR_STYLE_PROPS.length; p++) {
      const prop = COLOR_STYLE_PROPS[p];
      const val = (computed as unknown as Record<string, string>)[prop.js] || computed.getPropertyValue(prop.css);
      if (val && UNSUPPORTED_COLOR_FN_TEST.test(val)) {
        const safeVal = replaceUnsupportedColorFunctions(val);
        if (safeVal !== val) {
          node.style.setProperty(prop.css, safeVal, 'important');
        }
      }
    }
  }
}

/**
 * Downloads a single HTML element as a high-quality PDF.
 */
export async function exportElementToPDF(
  element: HTMLElement,
  options: PDFExportOptions = {}
): Promise<void> {
  const {
    fileName = 'document.pdf',
    quality = 2.5,
    orientation = 'portrait',
    format = 'a4',
    margin = 8,
  } = options;

  // Clone or capture styles safely
  const originalWidth = element.style.width;
  const originalMaxWidth = element.style.maxWidth;

  try {
    const canvas = await html2canvas(element, {
      scale: quality,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: orientation === 'landscape' ? 1440 : 1024,
      ignoreElements: (el) => el.classList?.contains('no-print'),
      onclone: (clonedDoc, clonedEl) => {
        sanitizeClonedDocumentColors(clonedDoc, clonedEl);
      },
    });

    const imgData = canvas.toDataURL('image/png', 1.0);

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format,
      compress: true,
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    const usableWidth = pdfWidth - margin * 2;
    const usableHeight = pdfHeight - margin * 2;

    const imgProps = pdf.getImageProperties(imgData);
    const imgRatio = imgProps.height / imgProps.width;

    let renderWidth = usableWidth;
    let renderHeight = usableWidth * imgRatio;

    // Scale to fit on single page if needed
    if (renderHeight > usableHeight) {
      renderHeight = usableHeight;
      renderWidth = usableHeight / imgRatio;
    }

    const xOffset = (pdfWidth - renderWidth) / 2;
    const yOffset = margin;

    pdf.addImage(imgData, 'PNG', xOffset, yOffset, renderWidth, renderHeight, undefined, 'FAST');
    pdf.save(fileName);
  } finally {
    element.style.width = originalWidth;
    element.style.maxWidth = originalMaxWidth;
  }
}

/**
 * Exports multiple HTML elements as a combined multi-page PDF document.
 */
export async function exportMultipleElementsToPDF(
  elements: HTMLElement[],
  options: PDFExportOptions = {}
): Promise<void> {
  if (elements.length === 0) return;

  const {
    fileName = 'batch-documents.pdf',
    quality = 2.0,
    orientation = 'portrait',
    format = 'a4',
    margin = 8,
    onProgress,
  } = options;

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format,
    compress: true,
  });

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();
  const usableWidth = pdfWidth - margin * 2;
  const usableHeight = pdfHeight - margin * 2;

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    if (onProgress) {
      onProgress(i + 1, elements.length, `পিডিএফ তৈরি হচ্ছে (${i + 1}/${elements.length})...`);
    }

    // Capture each element
    const canvas = await html2canvas(el, {
      scale: quality,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: orientation === 'landscape' ? 1440 : 1024,
      ignoreElements: (element) => element.classList?.contains('no-print'),
      onclone: (clonedDoc, clonedEl) => {
        sanitizeClonedDocumentColors(clonedDoc, clonedEl);
      },
    });

    const imgData = canvas.toDataURL('image/png', 0.95);
    const imgProps = pdf.getImageProperties(imgData);
    const imgRatio = imgProps.height / imgProps.width;

    let renderWidth = usableWidth;
    let renderHeight = usableWidth * imgRatio;

    if (renderHeight > usableHeight) {
      renderHeight = usableHeight;
      renderWidth = usableHeight / imgRatio;
    }

    const xOffset = (pdfWidth - renderWidth) / 2;
    const yOffset = margin;

    if (i > 0) {
      pdf.addPage(format, orientation);
    }

    pdf.addImage(imgData, 'PNG', xOffset, yOffset, renderWidth, renderHeight, undefined, 'FAST');
  }

  if (onProgress) {
    onProgress(elements.length, elements.length, 'পিডিএফ ফাইল ডাউনলোড হচ্ছে...');
  }

  pdf.save(fileName);
}
