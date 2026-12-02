import * as XLSX from 'xlsx';
import type { FuelLog, FuelLogWithMetrics, FuelType } from '../types/fuel';
import { FIXED_FUEL_PRICES } from './fuelCalculations';

export interface ParsedExcelResult {
  validRows: Omit<FuelLog, 'id' | 'createdAt' | 'vehicleId'>[];
  skippedRows: number;
  errors: string[];
}

const VALID_FUEL_TYPES: FuelType[] = [
  'Pertalite',
  'Pertamax',
  'Pertamax Turbo',
  'Dexlite / Solar',
  'Shell / BP',
  'Lainnya',
];

function normalizeFuelType(raw: unknown, fallback: FuelType): FuelType {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  const val = raw.trim().toLowerCase();
  if (val.includes('turbo')) return 'Pertamax Turbo';
  if (val.includes('pertamax')) return 'Pertamax';
  if (val.includes('pertalite')) return 'Pertalite';
  if (val.includes('dex') || val.includes('solar') || val.includes('bio')) {
    return 'Dexlite / Solar';
  }
  if (val.includes('shell') || val.includes('bp') || val.includes('vivo')) {
    return 'Shell / BP';
  }
  const exact = VALID_FUEL_TYPES.find((ft) => ft.toLowerCase() === val);
  return exact ?? 'Lainnya';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseExcelDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = raw.getMonth() + 1;
    const d = raw.getDate();
    if (y >= 1990 && y <= 2100) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
    return null;
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y >= 1990 && parsed.y <= 2100) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
    return null;
  }

  if (typeof raw === 'string') {
    const str = raw.trim();
    // YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]);
      const d = Number(isoMatch[3]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${y}-${pad2(m)}-${pad2(d)}`;
      }
    }
    // DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      const d = Number(dmyMatch[1]);
      const m = Number(dmyMatch[2]);
      const y = Number(dmyMatch[3]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${y}-${pad2(m)}-${pad2(d)}`;
      }
    }
  }

  return null;
}

function parsePriceValue(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  const cleaned = raw.replace(/rp/gi, '').replace(/\s+/g, '').trim();
  if (!cleaned) return NaN;

  // Handle "58.500,00" or "58.500"
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
  }
  // Handle "58,500.00" or "58,500"
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/,/g, ''));
  }
  return parseFloat(cleaned.replace(',', '.'));
}

function parseDecimalValue(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  const cleaned = raw.replace(/km|liter|ltr|\s+/gi, '').trim();
  if (!cleaned) return NaN;

  // Indonesian format with thousand dots and decimal comma: "73.152,5"
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
  }
  // English format with thousand commas and decimal dot: "73,152.5"
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/,/g, ''));
  }
  return parseFloat(cleaned.replace(',', '.'));
}

function parseFullTankValue(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw !== 'string' || !raw.trim()) return true;
  const val = raw.trim().toLowerCase();
  if (['tidak', 'no', 'false', '0', 'sebagian', 'partial'].includes(val)) {
    return false;
  }
  return true;
}

function normalizeHeaderKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function pickColumn(
  row: Record<string, unknown>,
  candidates: string[]
): unknown {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const exact = entries.find(([k]) => normalizeHeaderKey(k) === cand);
    if (exact && exact[1] !== undefined && exact[1] !== '') return exact[1];
  }
  for (const cand of candidates) {
    const partial = entries.find(([k]) => normalizeHeaderKey(k).includes(cand));
    if (partial && partial[1] !== undefined && partial[1] !== '') return partial[1];
  }
  return undefined;
}

export function exportLogsToExcel(
  logs: FuelLogWithMetrics[],
  vehicleName: string,
  filename: string
): void {
  const chronological = [...logs].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.odometer - b.odometer;
  });

  const rows = chronological.map((l) => ({
    Tanggal: l.date,
    'Jenis BBM': l.fuelType,
    'Total Harga (Rp)': Math.round(l.totalPrice),
    'Jumlah (Liter)': Number(l.liters.toFixed(3)),
    'Odometer (km)': Number(l.odometer.toFixed(1)),
    'Isi Penuh': l.isFullTank ? 'Ya' : 'Tidak',
    Catatan: l.note ?? '',
    'Harga per Liter (Rp)': Math.round(l.pricePerLiter),
    'Jarak Segmen (km)':
      l.distanceFromPrevKm !== null
        ? Number(l.distanceFromPrevKm.toFixed(1))
        : '',
    'Efisiensi (km/L)':
      l.kmPerLiter !== null ? Number(l.kmPerLiter.toFixed(2)) : '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 13 }, // Tanggal
    { wch: 16 }, // Jenis BBM
    { wch: 17 }, // Total Harga
    { wch: 15 }, // Jumlah Liter
    { wch: 15 }, // Odometer
    { wch: 11 }, // Isi Penuh
    { wch: 24 }, // Catatan
    { wch: 20 }, // Harga/L
    { wch: 18 }, // Jarak Segmen
    { wch: 16 }, // Efisiensi
  ];

  const workbook = XLSX.utils.book_new();
  const safeSheetName = (vehicleName || 'Riwayat BBM')
    .replace(/[\\/?*[\]:]/g, '')
    .slice(0, 31);
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName || 'Riwayat BBM');
  XLSX.writeFile(workbook, filename);
}

export function downloadExcelTemplate(defaultFuelType: FuelType): void {
  const samplePrice = FIXED_FUEL_PRICES[defaultFuelType] ?? 10000;
  const rows = [
    {
      Tanggal: '2026-12-01',
      'Jenis BBM': defaultFuelType,
      'Total Harga (Rp)': samplePrice * 3,
      'Jumlah (Liter)': 3,
      'Odometer (km)': 15000.5,
      'Isi Penuh': 'Ya',
      Catatan: 'Contoh baris (hapus atau ganti dengan data Anda)',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 13 },
    { wch: 16 },
    { wch: 17 },
    { wch: 15 },
    { wch: 15 },
    { wch: 11 },
    { wch: 36 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template BensinKu');
  XLSX.writeFile(workbook, 'template-impor-bensinku.xlsx');
}

export async function parseExcelFile(
  file: File,
  defaultFuelType: FuelType
): Promise<ParsedExcelResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    return {
      validRows: [],
      skippedRows: 0,
      errors: ['File Excel tidak memiliki lembar kerja (sheet).'],
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (rawRows.length === 0) {
    return {
      validRows: [],
      skippedRows: 0,
      errors: ['File Excel kosong atau tidak memiliki baris data.'],
    };
  }

  const validRows: Omit<FuelLog, 'id' | 'createdAt' | 'vehicleId'>[] = [];
  let skippedRows = 0;

  for (const row of rawRows) {
    const rawDate = pickColumn(row, ['tanggal', 'tgl', 'date', 'waktu']);
    const rawFuel = pickColumn(row, ['jenis bbm', 'bbm', 'bahan bakar', 'fuel type', 'fuel']);
    const rawPrice = pickColumn(row, [
      'total harga',
      'harga total',
      'total',
      'harga',
      'biaya',
      'pengeluaran',
      'totalprice',
    ]);
    const rawLiters = pickColumn(row, ['jumlah', 'liter', 'liters', 'volume']);
    const rawOdo = pickColumn(row, ['odometer', 'odo', 'kilometer', 'km']);
    const rawFull = pickColumn(row, ['isi penuh', 'full tank', 'fulltank', 'penuh']);
    const rawNote = pickColumn(row, ['catatan', 'keterangan', 'ket', 'note', 'notes']);

    const date = parseExcelDate(rawDate);
    const fuelType = normalizeFuelType(rawFuel, defaultFuelType);
    let totalPrice = parsePriceValue(rawPrice);
    let liters = parseDecimalValue(rawLiters);
    const odometer = parseDecimalValue(rawOdo);
    const isFullTank = parseFullTankValue(rawFull);
    const note =
      typeof rawNote === 'string' && rawNote.trim() ? rawNote.trim() : undefined;

    const fixedPrice = FIXED_FUEL_PRICES[fuelType];
    if ((!Number.isFinite(liters) || liters <= 0) && Number.isFinite(totalPrice) && totalPrice > 0 && fixedPrice) {
      liters = totalPrice / fixedPrice;
    }
    if ((!Number.isFinite(totalPrice) || totalPrice <= 0) && Number.isFinite(liters) && liters > 0 && fixedPrice) {
      totalPrice = liters * fixedPrice;
    }

    if (
      !date ||
      !Number.isFinite(totalPrice) ||
      totalPrice <= 0 ||
      !Number.isFinite(liters) ||
      liters <= 0 ||
      !Number.isFinite(odometer) ||
      odometer <= 0
    ) {
      skippedRows += 1;
      continue;
    }

    validRows.push({
      date,
      fuelType,
      totalPrice: Math.round(totalPrice),
      liters: Math.round(liters * 1000) / 1000,
      odometer: Math.round(odometer * 10) / 10,
      isFullTank,
      note,
    });
  }

  return {
    validRows,
    skippedRows,
    errors:
      validRows.length === 0
        ? [
            'Tidak ada baris valid yang terbaca. Pastikan kolom Tanggal, Total Harga (Rp), Jumlah (Liter), dan Odometer (km) terisi.',
          ]
        : [],
  };
}
