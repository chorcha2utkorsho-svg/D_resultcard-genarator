import { Student, StudentExamRecord } from '../types';
import { normalizeBengaliDigits } from './bengali';

export interface ParsedCsvAttendanceEntry {
  studentId: string;
  section: string;
  roll: number;
  nameBn: string;
  workingDays?: number;
  attendance?: number;
  absenceDays?: number;
}

export interface UnmatchedCsvAttendanceRow {
  line: number;
  rollRaw: string;
  nameRaw: string;
  reason: string;
}

export interface CsvAttendanceParseResult {
  entries: ParsedCsvAttendanceEntry[];
  unmatchedRows: UnmatchedCsvAttendanceRow[];
  skippedRows: number;
  totalDataRows: number;
  usedHeaderRow: boolean;
  errorMessage?: string;
}

export const MAX_ATTENDANCE_CSV_BYTES = 2 * 1024 * 1024; // 2 MB

function stripBomAndTrim(text: string): string {
  return text.replace(/^\uFEFF/, '').trim();
}

function normalizeHeaderToken(raw: string): string {
  return normalizeBengaliDigits(stripBomAndTrim(raw))
    .toLowerCase()
    .replace(/["'`]/g, '')
    .replace(/[\s_\-().%:/]+/g, '');
}

function normalizeNameForMatch(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ');
}

function parseNonNegInt(raw?: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = normalizeBengaliDigits(raw)
    .replace(/,/g, '')
    .trim();
  if (!cleaned) return undefined;
  // Extract leading/first numeric token (handles e.g. "64 দিন", "91.7%")
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!match) return undefined;
  const num = Number(match[0]);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round(num);
}

function parsePercentageVal(raw?: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = normalizeBengaliDigits(raw).replace(/,/g, '').replace(/%/g, '').trim();
  if (!cleaned) return undefined;
  const match = cleaned.match(/\d+(?:\.\d+)?/);
  if (!match) return undefined;
  const num = Number(match[0]);
  if (!Number.isFinite(num) || num < 0 || num > 100) return undefined;
  return num;
}

function detectDelimiter(sampleLines: string[]): ',' | ';' | '\t' {
  const joined = sampleLines.slice(0, 5).join('\n');
  const commaCount = (joined.match(/,/g) || []).length;
  const tabCount = (joined.match(/\t/g) || []).length;
  const semiCount = (joined.match(/;/g) || []).length;
  if (tabCount > commaCount && tabCount >= semiCount) return '\t';
  if (semiCount > commaCount && semiCount > tabCount) return ';';
  return ',';
}

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, quoted commas,
 * escaped quotes (""), CRLF/LF newlines, and tab/semicolon fallback.
 */
function parseCsvRows(rawText: string): string[][] {
  const text = stripBomAndTrim(rawText);
  if (!text) return [];
  const sampleLines = text.split(/\r\n|\n|\r/).slice(0, 5);
  const delimiter = detectDelimiter(sampleLines);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell !== '')) {
    rows.push(currentRow);
  }

  return rows;
}

type ColumnRole =
  | 'roll'
  | 'name'
  | 'section'
  | 'workingDays'
  | 'attendance'
  | 'absent'
  | 'percentage';

function identifyColumnRole(headerCell: string): ColumnRole | null {
  const norm = normalizeHeaderToken(headerCell);
  if (!norm) return null;

  if (
    norm === 'রোল' ||
    norm === 'রোলনং' ||
    norm === 'রোলনম্বর' ||
    norm === 'roll' ||
    norm === 'rollno' ||
    norm === 'rollnumber' ||
    norm === 'ক্রমিক' ||
    norm === 'ক্রমিকনং'
  ) {
    return 'roll';
  }

  if (
    norm === 'নাম' ||
    norm === 'শিক্ষার্থীরনাম' ||
    norm === 'name' ||
    norm === 'studentname' ||
    norm === 'namebn' ||
    norm === 'nameen' ||
    norm === 'শিক্ষার্থী'
  ) {
    return 'name';
  }

  if (norm === 'শাখা' || norm === 'section' || norm === 'sec') {
    return 'section';
  }

  // Must check absent BEFORE attendance because "অনুপস্থিতি" contains "উপস্থিতি" substring!
  if (
    norm === 'অনুপস্থিতি' ||
    norm === 'অনুপস্থিত' ||
    norm === 'অনুপস্থিতদিন' ||
    norm === 'অনুপস্থিতিরদিন' ||
    norm === 'মোটঅনুপস্থিতি' ||
    norm === 'absent' ||
    norm === 'absence' ||
    norm === 'absentdays' ||
    norm === 'absencedays'
  ) {
    return 'absent';
  }

  if (
    norm === 'উপস্থিতিরহার' ||
    norm === 'হার' ||
    norm === 'শতকরা' ||
    norm === 'percentage' ||
    norm === 'attendancepercentage' ||
    norm === 'percent' ||
    norm === 'pct'
  ) {
    return 'percentage';
  }

  if (
    norm === 'মোটকর্মদিবস' ||
    norm === 'মোটকার্যদিবস' ||
    norm === 'মোটকর্ম' ||
    norm === 'মোটকার্য' ||
    norm === 'কর্মদিবস' ||
    norm === 'কার্যদিবস' ||
    norm === 'workingdays' ||
    norm === 'totalworkingdays' ||
    norm === 'workingday'
  ) {
    return 'workingDays';
  }

  if (
    norm === 'উপস্থিতি' ||
    norm === 'উপস্থিত' ||
    norm === 'উপস্থিতদিন' ||
    norm === 'উপস্থিতিরদিন' ||
    norm === 'মোটউপস্থিতি' ||
    norm === 'attendance' ||
    norm === 'attendancedays' ||
    norm === 'present' ||
    norm === 'presentdays'
  ) {
    return 'attendance';
  }

  return null;
}

export function parseAttendanceCsvText(
  csvText: string,
  targetStudents: Student[]
): CsvAttendanceParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    return {
      entries: [],
      unmatchedRows: [],
      skippedRows: 0,
      totalDataRows: 0,
      usedHeaderRow: false,
      errorMessage: 'সিএসভি ফাইলটি খালি বা কোনো ডেটা পাওয়া যায়নি।',
    };
  }

  const headerRow = rows[0];
  const colIndex: Partial<Record<ColumnRole, number>> = {};
  let detectedHeaderRoles = 0;

  headerRow.forEach((cell, idx) => {
    const role = identifyColumnRole(cell);
    if (role && colIndex[role] === undefined) {
      colIndex[role] = idx;
      detectedHeaderRoles++;
    }
  });

  // Determine whether row 0 is an actual header or headerless data
  const firstCellAsInt = parseNonNegInt(headerRow[0]);
  const usedHeaderRow = detectedHeaderRoles >= 2 || (detectedHeaderRoles >= 1 && firstCellAsInt === undefined);

  if (!usedHeaderRow) {
    // Positional fallback if no header row:
    // If 3 cols and col[1] is numeric => [roll, workingDays, attendance]
    // Otherwise standard export order => [roll, name, workingDays, attendance, absent]
    const col1IsNum = parseNonNegInt(headerRow[1]) !== undefined;
    if (headerRow.length === 3 && col1IsNum) {
      colIndex.roll = 0;
      colIndex.workingDays = 1;
      colIndex.attendance = 2;
    } else {
      colIndex.roll = 0;
      colIndex.name = 1;
      colIndex.workingDays = 2;
      colIndex.attendance = 3;
      colIndex.absent = 4;
    }
  }

  if (
    colIndex.workingDays === undefined &&
    colIndex.attendance === undefined &&
    colIndex.absent === undefined
  ) {
    return {
      entries: [],
      unmatchedRows: [],
      skippedRows: 0,
      totalDataRows: 0,
      usedHeaderRow,
      errorMessage:
        'সিএসভি কলাম শনাক্ত করা যায়নি। অনুগ্রহ করে কলামে "রোল", "নাম", "মোট কর্মদিবস" এবং "উপস্থিতি" রাখুন অথবা নমুনা সিএসভি ডাউনলোড করে ব্যবহার করুন।',
    };
  }

  const dataRows = usedHeaderRow ? rows.slice(1) : rows;
  if (dataRows.length === 0) {
    return {
      entries: [],
      unmatchedRows: [],
      skippedRows: 0,
      totalDataRows: 0,
      usedHeaderRow,
      errorMessage: 'হেডার ছাড়া শিক্ষার্থীর কোনো সারি সিএসভি ফাইলে পাওয়া যায়নি।',
    };
  }

  // Build student lookup maps
  const byRoll = new Map<number, Student[]>();
  const byName = new Map<string, Student[]>();

  for (const stu of targetStudents) {
    const rollList = byRoll.get(stu.roll) || [];
    rollList.push(stu);
    byRoll.set(stu.roll, rollList);

    const bnKey = normalizeNameForMatch(stu.nameBn);
    if (bnKey) {
      const list = byName.get(bnKey) || [];
      list.push(stu);
      byName.set(bnKey, list);
    }

    const enKey = normalizeNameForMatch(stu.nameEn);
    if (enKey) {
      const list = byName.get(enKey) || [];
      list.push(stu);
      byName.set(enKey, list);
    }
  }

  const matchedMap = new Map<string, ParsedCsvAttendanceEntry>();
  const unmatchedRows: UnmatchedCsvAttendanceRow[] = [];
  let skippedRows = 0;

  dataRows.forEach((row, idx) => {
    const lineNum = usedHeaderRow ? idx + 2 : idx + 1;
    const rollRaw = colIndex.roll !== undefined ? row[colIndex.roll] || '' : '';
    const nameRaw = colIndex.name !== undefined ? row[colIndex.name] || '' : '';
    const sectionRaw = colIndex.section !== undefined ? row[colIndex.section] || '' : '';

    const rollNum = parseNonNegInt(rollRaw);
    const normName = normalizeNameForMatch(nameRaw);
    const normSec = normalizeNameForMatch(sectionRaw);

    let wdVal = colIndex.workingDays !== undefined ? parseNonNegInt(row[colIndex.workingDays]) : undefined;
    let attVal = colIndex.attendance !== undefined ? parseNonNegInt(row[colIndex.attendance]) : undefined;
    const absVal = colIndex.absent !== undefined ? parseNonNegInt(row[colIndex.absent]) : undefined;
    const pctVal = colIndex.percentage !== undefined ? parsePercentageVal(row[colIndex.percentage]) : undefined;

    // Cross-derive missing attendance or workingDays safely
    if (wdVal !== undefined && attVal === undefined && absVal !== undefined) {
      attVal = Math.max(0, wdVal - absVal);
    } else if (wdVal !== undefined && attVal === undefined && pctVal !== undefined) {
      attVal = Math.round((pctVal / 100) * wdVal);
    } else if (wdVal === undefined && attVal !== undefined && absVal !== undefined) {
      wdVal = attVal + absVal;
    }

    if (wdVal === undefined && attVal === undefined) {
      skippedRows++;
      return;
    }

    // Clamp to valid academic year day limits
    if (wdVal !== undefined) {
      wdVal = Math.min(366, Math.max(0, wdVal));
    }
    if (attVal !== undefined) {
      attVal = Math.min(366, Math.max(0, attVal));
      if (wdVal !== undefined && attVal > wdVal) {
        attVal = wdVal;
      }
    }

    // Match target student
    let matchedStudent: Student | undefined;
    if (rollNum !== undefined) {
      const candidates = byRoll.get(rollNum) || [];
      if (candidates.length === 1) {
        matchedStudent = candidates[0];
      } else if (candidates.length > 1) {
        let filtered = candidates;
        if (normSec) {
          const secMatches = filtered.filter((s) => normalizeNameForMatch(s.section) === normSec);
          if (secMatches.length > 0) filtered = secMatches;
        }
        if (filtered.length > 1 && normName) {
          const exactNameMatches = filtered.filter(
            (s) =>
              normalizeNameForMatch(s.nameBn) === normName ||
              normalizeNameForMatch(s.nameEn) === normName
          );
          if (exactNameMatches.length > 0) {
            filtered = exactNameMatches;
          } else {
            const partialMatches = filtered.filter(
              (s) =>
                normalizeNameForMatch(s.nameBn).includes(normName) ||
                normName.includes(normalizeNameForMatch(s.nameBn))
            );
            if (partialMatches.length > 0) filtered = partialMatches;
          }
        }
        matchedStudent = filtered[0];
      }
    }

    if (!matchedStudent && normName) {
      const nameMatches = byName.get(normName) || [];
      if (nameMatches.length === 1) {
        matchedStudent = nameMatches[0];
      } else if (nameMatches.length > 1 && normSec) {
        matchedStudent = nameMatches.find((s) => normalizeNameForMatch(s.section) === normSec) || nameMatches[0];
      } else if (nameMatches.length > 1) {
        matchedStudent = nameMatches[0];
      }
    }

    if (!matchedStudent) {
      unmatchedRows.push({
        line: lineNum,
        rollRaw: rollRaw || '—',
        nameRaw: nameRaw || '—',
        reason: 'নির্বাচিত শ্রেণিতে মিল পাওয়া যায়নি',
      });
      return;
    }

    const absenceDays =
      wdVal !== undefined && attVal !== undefined ? Math.max(0, wdVal - attVal) : undefined;

    matchedMap.set(matchedStudent.id, {
      studentId: matchedStudent.id,
      section: matchedStudent.section || 'ক',
      roll: matchedStudent.roll,
      nameBn: matchedStudent.nameBn,
      ...(wdVal !== undefined ? { workingDays: wdVal } : {}),
      ...(attVal !== undefined ? { attendance: attVal } : {}),
      ...(absenceDays !== undefined ? { absenceDays } : {}),
    });
  });

  return {
    entries: Array.from(matchedMap.values()),
    unmatchedRows,
    skippedRows,
    totalDataRows: dataRows.length,
    usedHeaderRow,
  };
}

/**
 * Generates an Excel-compatible UTF-8 BOM CSV template matching the exact
 * AttendanceView export schema: রোল, নাম, মোট কর্মদিবস, উপস্থিতি, অনুপস্থিতি, দেরিতে, ছুটি, উপস্থিতির হার (%)
 */
export function buildSampleAttendanceCsv(params: {
  students: Student[];
  examRecords?: Record<string, StudentExamRecord>;
  examId?: string;
  academicYear?: string;
}): string {
  const { students, examRecords, examId, academicYear } = params;
  const header = [
    'রোল',
    'নাম',
    'মোট কর্মদিবস',
    'উপস্থিতি',
    'অনুপস্থিতি',
    'দেরিতে',
    'ছুটি',
    'উপস্থিতির হার (%)',
  ];

  const sorted = [...students].sort((a, b) => a.roll - b.roll);
  const rows = sorted.map((stu) => {
    const rec =
      examRecords && examId && academicYear
        ? examRecords[`${stu.id}_${examId}_${academicYear}`]
        : undefined;
    const wd = rec?.workingDays ?? '';
    const att = rec?.attendance ?? '';
    const abs =
      typeof wd === 'number' && typeof att === 'number' ? Math.max(0, wd - att) : '';
    const pct =
      typeof wd === 'number' && wd > 0 && typeof att === 'number'
        ? `${Math.round((att / wd) * 100)}%`
        : '';
    const safeName = `"${String(stu.nameBn || '').replace(/"/g, '""')}"`;
    return [stu.roll, safeName, wd, att, abs, 0, 0, pct].join(',');
  });

  return '\uFEFF' + [header.join(','), ...rows].join('\n');
}

export function triggerCsvFileDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
