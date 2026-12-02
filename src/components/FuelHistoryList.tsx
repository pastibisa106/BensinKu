import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Fuel,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  formatDateID,
  formatDistanceID,
  formatIDR,
  formatMonthLabel,
  formatNumberID,
  formatOdometerID,
} from '../utils/fuelCalculations';
import {
  downloadExcelTemplate,
  exportLogsToExcel,
  parseExcelFile,
  type ParsedExcelResult,
} from '../utils/excelFuel';
import type { FuelLog, FuelLogWithMetrics, FuelType } from '../types/fuel';

interface FuelHistoryListProps {
  logs: FuelLogWithMetrics[];
  availableMonths: string[];
  vehicleName: string;
  defaultFuelType: FuelType;
  onEdit: (log: FuelLog) => void;
  onDelete: (id: string) => void;
  onAddNew: () => void;
  onImportLogs: (
    rows: Omit<FuelLog, 'id' | 'createdAt' | 'vehicleId'>[],
    mode: 'append' | 'replace'
  ) => number;
}

export const FuelHistoryList: React.FC<FuelHistoryListProps> = ({
  logs,
  availableMonths,
  vehicleName,
  defaultFuelType,
  onEdit,
  onDelete,
  onAddNew,
  onImportLogs,
}) => {
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<{
    fileName: string;
    result: ParsedExcelResult;
  } | null>(null);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  const filtered = useMemo(() => {
    const reversed = [...logs].reverse();
    return reversed.filter((log) => {
      if (monthFilter !== 'all' && !log.date.startsWith(monthFilter)) {
        return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${log.fuelType} ${log.note ?? ''} ${log.date} ${log.odometer}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [logs, monthFilter, query]);

  const handleExportExcel = () => {
    const suffix = monthFilter === 'all' ? 'semua' : monthFilter;
    const safeVehicle = vehicleName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    exportLogsToExcel(
      filtered,
      vehicleName,
      `bensinku-${safeVehicle}-${suffix}.xlsx`
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsParsing(true);
    setImportFeedback(null);
    try {
      const result = await parseExcelFile(file, defaultFuelType);
      if (result.validRows.length === 0) {
        setImportFeedback({
          type: 'error',
          message:
            result.errors[0] ??
            'Tidak ada baris valid yang dapat diimpor dari file tersebut.',
        });
      } else {
        setImportPreview({ fileName: file.name, result });
      }
    } catch {
      setImportFeedback({
        type: 'error',
        message: 'Gagal membaca file. Pastikan formatnya .xlsx, .xls, atau .csv.',
      });
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirmImport = (mode: 'append' | 'replace') => {
    if (!importPreview) return;
    const count = onImportLogs(importPreview.result.validRows, mode);
    setImportPreview(null);
    setImportFeedback({
      type: 'success',
      message:
        mode === 'replace'
          ? `Riwayat diganti dengan ${count} catatan dari Excel.`
          : count > 0
          ? `Berhasil menambahkan ${count} catatan baru dari Excel.`
          : 'Semua catatan pada file sudah ada di riwayat.',
    });
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
      {/* Hidden file input for Excel/CSV import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Pilih file Excel untuk diimpor"
      />

      {/* Header & Filter Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Riwayat Pengisian BBM
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {filtered.length} catatan ditampilkan
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsing}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
              <span>{isParsing ? 'Membaca...' : 'Impor Excel'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filtered.length === 0}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari BBM / catatan..."
              aria-label="Cari riwayat pengisian"
              className="w-full sm:w-52 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter bulan riwayat"
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">Semua Bulan</option>
            {[...availableMonths].reverse().map((mk) => (
              <option key={mk} value={mk}>
                {formatMonthLabel(mk)}
              </option>
            ))}
          </select>
        </div>

        {/* Feedback Banner */}
        {importFeedback && (
          <div
            role="status"
            className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs ${
              importFeedback.type === 'success'
                ? 'bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300'
                : 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {importFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{importFeedback.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {importFeedback.type === 'error' && (
                <button
                  type="button"
                  onClick={() => downloadExcelTemplate(defaultFuelType)}
                  className="font-semibold underline whitespace-nowrap"
                >
                  Unduh Template
                </button>
              )}
              <button
                type="button"
                onClick={() => setImportFeedback(null)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                aria-label="Tutup pesan"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Belum ada catatan pengisian yang cocok.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Mulai catat pengisian bensin atau impor data dari file Excel (.xlsx).
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onAddNew}
              className="min-h-[42px] px-5 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors"
            >
              Catat Pengisian Pertama
            </button>
            <button
              type="button"
              onClick={() => downloadExcelTemplate(defaultFuelType)}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Unduh Template Excel
            </button>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((log) => {
            const isConfirming = confirmDeleteId === log.id;
            return (
              <li
                key={log.id}
                className="px-4 sm:px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  {/* Left Icon + Details */}
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Fuel className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {formatDateID(log.date)}
                        </span>
                        <span className="text-xs text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          {log.fuelType}
                        </span>
                        {!log.isFullTank && (
                          <>
                            <span className="text-xs text-slate-400" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs text-amber-600 dark:text-amber-400">
                              Isi sebagian
                            </span>
                          </>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        <span>{formatNumberID(log.liters, 2)} L</span>
                        <span aria-hidden="true">·</span>
                        <span>Odo {formatOdometerID(log.odometer)} km</span>
                        {log.distanceFromPrevKm !== null && log.distanceFromPrevKm > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>+{formatDistanceID(log.distanceFromPrevKm)} km</span>
                          </>
                        )}
                      </div>

                      {log.note && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
                          {log.note}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right Price & Efficiency */}
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold font-mono-num text-slate-900 dark:text-slate-100">
                      {formatIDR(log.totalPrice)}
                    </div>
                    <div className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
                      {formatIDR(log.pricePerLiter)}/L
                    </div>
                    <div className="mt-0.5 text-xs font-mono-num font-semibold text-teal-700 dark:text-teal-400">
                      {log.kmPerLiter !== null
                        ? `${formatNumberID(log.kmPerLiter, 1)} km/L`
                        : log.isBaseline
                        ? 'Baseline awal'
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* Action Row */}
                <div className="mt-2.5 pl-12 flex items-center justify-between gap-2">
                  <div className="text-[11px] font-mono-num text-slate-400 dark:text-slate-500">
                    {log.literPerKm !== null && (
                      <span>
                        {formatNumberID(log.literPerKm, 3)} L/km ·{' '}
                        {formatIDR(log.costPerKm ?? 0)}/km
                      </span>
                    )}
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                        Hapus catatan?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(log.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors"
                      >
                        Ya, Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(log)}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        aria-label="Ubah catatan"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Ubah</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(log.id)}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        aria-label="Hapus catatan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Import Preview & Confirmation Modal */}
      {importPreview && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setImportPreview(null)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Konfirmasi Impor Excel
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {importPreview.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup konfirmasi impor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800 px-4 py-3 text-xs text-slate-700 dark:text-slate-200">
                Ditemukan{' '}
                <strong className="font-mono-num text-teal-800 dark:text-teal-300">
                  {importPreview.result.validRows.length} baris
                </strong>{' '}
                catatan pengisian yang valid untuk <strong>{vehicleName}</strong>.
                {importPreview.result.skippedRows > 0 && (
                  <span className="block mt-1 text-amber-700 dark:text-amber-300">
                    {importPreview.result.skippedRows} baris dilewati karena datanya tidak lengkap.
                  </span>
                )}
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Pratinjau Data (maks. 4 baris pertama)
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {importPreview.result.validRows.slice(0, 4).map((row, idx) => (
                    <li
                      key={`${row.date}-${row.odometer}-${idx}`}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-slate-50/50 dark:bg-slate-800/30"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatDateID(row.date)} · {row.fuelType}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 font-mono-num">
                          {formatNumberID(row.liters, 2)} L · Odo{' '}
                          {formatOdometerID(row.odometer)} km
                        </div>
                      </div>
                      <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                        {formatIDR(row.totalPrice)}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-1 pb-safe space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleConfirmImport('append')}
                  className="w-full min-h-[46px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors"
                >
                  Tambahkan ke Riwayat
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmImport('replace')}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Ganti Semua Riwayat Kendaraan Ini
                </button>
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="w-full min-h-[40px] rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
