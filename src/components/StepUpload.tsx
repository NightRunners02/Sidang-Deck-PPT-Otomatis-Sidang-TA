import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Sparkles,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { UMM_LOGO_URL, UMM_LOGO_WHITE_URL } from '../lib/ummLogo.ts';
import { parseJsonResponse } from '../lib/safeJson.ts';
import { normalizeStudyProgram } from '../lib/textNormalize.ts';
import { formatBytes, UMM_INSTITUTION_NAME } from '../themes.ts';
import type { DeckConfig, ExtractedDocument, GenerationProgressEvent } from '../types.ts';
import { ChapterPreviewPanel } from './ChapterPreviewPanel.tsx';
import { ChartSelector } from './ChartSelector.tsx';
import { GoogleDocsPicker } from './GoogleDocsPicker.tsx';

interface StepUploadProps {
  document: ExtractedDocument | null;
  config: DeckConfig;
  onChangeConfig: (patch: Partial<DeckConfig>) => void;
  onChangeChartSelection: (selectedIds: string[], order: string[]) => void;
  onApplyDetectedIdentity: () => void;
  onDocumentReady: (doc: ExtractedDocument) => void;
  onClearDocument: () => void;
  onGenerate: () => void;
  isGenerating: boolean;
  progress: GenerationProgressEvent | null;
  generateError: string | null;
}

export const StepUpload: React.FC<StepUploadProps> = ({
  document,
  config,
  onChangeConfig,
  onChangeChartSelection,
  onApplyDetectedIdentity,
  onDocumentReady,
  onClearDocument,
  onGenerate,
  isGenerating,
  progress,
  generateError,
}) => {
  const [sourceTab, setSourceTab] = React.useState<'file' | 'gdocs'>('file');
  const [isDragging, setIsDragging] = React.useState(false);
  const [isUploading, setIsUploading] = React.useState(false);
  const [uploadStatus, setUploadStatus] = React.useState<string>('');
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [previewTab, setPreviewTab] = React.useState<'sections' | 'tables' | 'figures'>('sections');
  const [expandedSectionIds, setExpandedSectionIds] = React.useState<Set<string>>(() => new Set());
  const [slideCountInput, setSlideCountInput] = React.useState<string>(String(config.targetSlideCount || 15));
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setSlideCountInput(String(config.targetSlideCount || 15));
  }, [config.targetSlideCount]);

  const setTargetSlides = (next: number) => {
    const clamped = Math.max(5, Math.min(50, Math.round(next)));
    setSlideCountInput(String(clamped));
    onChangeConfig({ slideCountMode: 'custom', targetSlideCount: clamped });
  };

  const missingIdentityFields: string[] = [];
  if (!config.studentName.trim()) missingIdentityFields.push('Nama Mahasiswa');
  if (!config.nim.trim()) missingIdentityFields.push('NIM');
  if (!config.advisor1.trim()) missingIdentityFields.push('Dosen Pembimbing 1');
  if (!config.presentationTitle.trim()) missingIdentityFields.push('Judul Lengkap Tugas Akhir');

  const isIdentityComplete =
    config.studentName.trim() !== '' &&
    config.nim.trim() !== '' &&
    config.advisor1.trim() !== '' &&
    config.presentationTitle.trim() !== '';
  const isIdentityConfirmed = isIdentityComplete;

  const handleFileUpload = async (file: File) => {
    setErrorMessage(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setErrorMessage('Format file tidak didukung. Unggah file PDF (.pdf) atau Word (.docx).');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('Ukuran file terlalu besar (maksimal 25 MB).');
      return;
    }

    setIsUploading(true);
    setUploadStatus(`Membaca dan mengekstrak struktur ${file.name}...`);
    const ocrHintTimer = lower.endsWith('.pdf')
      ? window.setTimeout(() => {
          setUploadStatus(
            `Mengekstrak isi ${file.name} (menjalankan OCR AI otomatis apabila PDF berbentuk hasil scan)...`
          );
        }, 3500)
      : null;
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await parseJsonResponse<{ document?: ExtractedDocument; error?: string }>(
        res,
        'Dokumen gagal diproses. Pastikan file tidak rusak.'
      );
      if (!res.ok || !data.document) {
        throw new Error(data.error || 'Dokumen gagal diproses. Pastikan file tidak rusak.');
      }
      onDocumentReady(data.document);
      setPreviewTab('sections');
      setExpandedSectionIds(new Set());
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengunggah dokumen.');
    } finally {
      if (ocrHintTimer !== null) {
        window.clearTimeout(ocrHintTimer);
      }
      setIsUploading(false);
      setUploadStatus('');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) void handleFileUpload(dropped);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      {/* Clean institutional heading with official UMM logo */}
      <div className="flex flex-col justify-between gap-5 border-b border-slate-200 pb-6 md:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <img
            src={UMM_LOGO_URL}
            alt="Logo Resmi Universitas Muhammadiyah Malang"
            className="h-9 w-auto shrink-0 object-contain sm:h-10 dark:hidden"
          />
          <img
            src={UMM_LOGO_WHITE_URL}
            alt="Logo Resmi Universitas Muhammadiyah Malang"
            className="hidden h-9 w-auto shrink-0 object-contain sm:h-10 dark:block"
          />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              PPT Otomatis Sidang TA
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              {UMM_INSTITUTION_NAME} · Unggah PDF atau Google Docs, AI otomatis memilih desain, menyusun Kesimpulan, Saran, dan logo resmi pada cover.
            </p>
          </div>
        </div>
      </div>

      {/* Live Generation Progress Banner */}
      {isGenerating && progress && (
        <div className="rounded-xl border border-slate-300 bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <Loader2 className="h-5 w-5 animate-spin text-[#9E2A2B]" />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {progress.message}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  AI memilih palet akademik UMM terbaik, menyusun diagram & tabel asli, lalu memverifikasi Kesimpulan, Saran, dan slide penutup.
                </div>
              </div>
            </div>
            <span className="font-mono text-sm font-bold text-[#9E2A2B] tabular-nums">
              {progress.progress}%
            </span>
          </div>
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#9E2A2B] transition-all duration-300"
              style={{ width: `${Math.max(5, Math.min(100, progress.progress))}%` }}
            />
          </div>
        </div>
      )}

      {/* Upload / Google Docs Source Selector */}
      <section className="space-y-4">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSourceTab('file')}
            disabled={isGenerating}
            className={`whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
              sourceTab === 'file'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Unggah File (PDF / DOCX)
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('gdocs')}
            disabled={isGenerating}
            className={`whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
              sourceTab === 'gdocs'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Google Docs / Drive
          </button>
        </div>

        {sourceTab === 'file' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isUploading && !isGenerating && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isUploading && !isGenerating) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex min-h-[200px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-9 text-center transition-colors ${
              isDragging
                ? 'border-[#9E2A2B] bg-red-50/40'
                : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                if (chosen) void handleFileUpload(chosen);
                e.target.value = '';
              }}
            />

            {isUploading ? (
              <>
                <Loader2 className="h-7 w-7 animate-spin text-[#9E2A2B]" />
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  {uploadStatus || 'Mengekstrak dokumen...'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Sistem sedang membaca bab, tabel, gambar, dan identitas mahasiswa dari dokumen.
                </p>
              </>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <Upload className="h-6 w-6" />
                </div>
                <p className="mt-3.5 text-sm font-semibold text-slate-900">
                  Tarik & lepas file Tugas Akhir di sini, atau klik untuk memilih
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  PDF (.pdf) atau Word (.docx) · Maksimal 25 MB
                </p>
              </>
            )}
          </div>
        ) : (
          <GoogleDocsPicker
            onDocumentImported={(doc) => {
              onDocumentReady(doc);
              setPreviewTab('sections');
              setExpandedSectionIds(new Set());
              setErrorMessage(null);
            }}
            disabled={isUploading || isGenerating}
          />
        )}

        {(errorMessage || generateError) && (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage || generateError}</span>
          </div>
        )}
      </section>

      {/* Always-visible & Persistent 1. Judul & Identitas Sidang Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-900">
                1. Judul & Identitas Sidang
              </h2>
              {isIdentityConfirmed ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 transition-all duration-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Identitas Terverifikasi
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 transition-all duration-300">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  Perlu Konfirmasi Identitas
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Data yang sudah diisi tersimpan otomatis dan tidak hilang saat ganti dokumen atau memuat ulang halaman.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {document && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={onApplyDetectedIdentity}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Isi Ulang dari Dokumen
              </button>
            )}
            <button
              type="button"
              disabled={!document || isGenerating || !config.presentationTitle.trim()}
              onClick={onGenerate}
              title={!document ? 'Unggah dokumen terlebih dahulu' : undefined}
              className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#9E2A2B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#822223] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyusun Presentasi...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Buat Presentasi Otomatis
                </>
              )}
            </button>
          </div>
        </div>

        {isIdentityConfirmed ? (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 transition-all duration-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div className="space-y-0.5">
              <div className="font-semibold text-emerald-800">Identitas Terverifikasi</div>
              <p className="text-emerald-800/90">
                Seluruh informasi identitas mahasiswa telah lengkap dan siap digunakan untuk membuat presentasi Sidang Tugas Akhir.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 transition-all duration-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-0.5">
              <div className="font-semibold text-amber-800">Perlu Konfirmasi Identitas</div>
              <p>
                Lengkapi kolom wajib yang masih kosong: {missingIdentityFields.join(', ')}.
              </p>
            </div>
          </div>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label htmlFor="umm-title" className="mb-1 block text-xs font-semibold text-slate-700">
              Judul Lengkap Tugas Akhir *
            </label>
            <input
              id="umm-title"
              type="text"
              value={config.presentationTitle}
              onChange={(e) => onChangeConfig({ presentationTitle: e.target.value })}
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>

          <div>
            <label htmlFor="umm-year" className="mb-1 block text-xs font-semibold text-slate-700">
              Tahun Sidang
            </label>
            <input
              id="umm-year"
              type="text"
              value={config.defenseYear}
              onChange={(e) => onChangeConfig({ defenseYear: e.target.value })}
              placeholder="2026"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>

          <div>
            <label htmlFor="umm-name" className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Mahasiswa *
            </label>
            <input
              id="umm-name"
              type="text"
              value={config.studentName}
              onChange={(e) => onChangeConfig({ studentName: e.target.value })}
              placeholder="Isi jika belum terdeteksi"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>

          <div>
            <label htmlFor="umm-nim" className="mb-1 block text-xs font-semibold text-slate-700">
              NIM *
            </label>
            <input
              id="umm-nim"
              type="text"
              value={config.nim}
              onChange={(e) => onChangeConfig({ nim: e.target.value })}
              placeholder="Isi jika belum terdeteksi"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>

          <div>
            <label htmlFor="umm-prodi" className="mb-1 block text-xs font-semibold text-slate-700">
              Program Studi
            </label>
            <input
              id="umm-prodi"
              type="text"
              value={config.studyProgram}
              onChange={(e) => onChangeConfig({ studyProgram: e.target.value })}
              onBlur={(e) =>
                onChangeConfig({ studyProgram: normalizeStudyProgram(e.target.value) })
              }
              placeholder="Contoh: Informatika"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>

          <div>
            <label htmlFor="umm-faculty" className="mb-1 block text-xs font-semibold text-slate-700">
              Fakultas
            </label>
            <input
              id="umm-faculty"
              type="text"
              value={config.faculty}
              onChange={(e) => onChangeConfig({ faculty: e.target.value })}
              placeholder="Contoh: Fakultas Teknik"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>

          <div>
            <label htmlFor="umm-adv1" className="mb-1 block text-xs font-semibold text-slate-700">
              Dosen Pembimbing 1 *
            </label>
            <input
              id="umm-adv1"
              type="text"
              value={config.advisor1}
              onChange={(e) => onChangeConfig({ advisor1: e.target.value })}
              placeholder="Nama lengkap & gelar"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>

          <div>
            <label htmlFor="umm-adv2" className="mb-1 block text-xs font-semibold text-slate-700">
              Dosen Pembimbing 2 (Opsional)
            </label>
            <input
              id="umm-adv2"
              type="text"
              value={config.advisor2}
              onChange={(e) => onChangeConfig({ advisor2: e.target.value })}
              placeholder="Nama lengkap & gelar"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>
        </div>

        {/* Clean 2-Option Font Selection (No theme gallery!) */}
        <div className="mt-5 border-t border-slate-100 pt-5">
          <div className="mb-2.5 text-xs font-semibold text-slate-700">
            Pilihan Font PowerPoint
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() =>
                onChangeConfig({ fontMode: 'times-new-roman', fontFamily: 'Times New Roman' })
              }
              className={`flex flex-col items-start rounded-lg border px-4 py-3 text-left transition-colors ${
                config.fontMode === 'times-new-roman'
                  ? 'border-[#9E2A2B] bg-red-50/40'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span
                className="text-sm font-bold text-slate-900"
                style={{ fontFamily: '"Times New Roman", Georgia, serif' }}
              >
                Times New Roman
              </span>
              <span className="mt-0.5 text-xs text-slate-600">
                Gaya akademik formal untuk seluruh judul, subjudul, isi, tabel, dan footer.
              </span>
            </button>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onChangeConfig({ fontMode: 'auto', fontFamily: 'Source Serif 4' })}
              className={`flex flex-col items-start rounded-lg border px-4 py-3 text-left transition-colors ${
                config.fontMode !== 'times-new-roman'
                  ? 'border-[#9E2A2B] bg-red-50/40'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span className="text-sm font-bold text-slate-900">
                Otomatis – Standar Akademik UMM
              </span>
              <span className="mt-0.5 text-xs text-slate-600">
                AI memilih tipografi akademik profesional yang konsisten dan aman dibuka lintas perangkat.
              </span>
            </button>
          </div>
        </div>

        {/* Modern Range Slider: Total Jumlah Slide (5–50, default 15) */}
        <div className="mt-5 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <label
                htmlFor="umm-slide-slider"
                className="block text-xs font-semibold text-slate-700"
              >
                Total Jumlah Slide
              </label>
              <p className="mt-0.5 text-xs text-slate-500">
                Termasuk slide Cover dan Penutup (Terima Kasih). AI membagi materi secara proporsional.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xl font-bold text-[#9E2A2B] tabular-nums">
                {config.targetSlideCount || 15}
                <span className="ml-1 text-xs font-semibold text-slate-500">slide</span>
              </span>
              <input
                type="number"
                min={5}
                max={50}
                aria-label="Input manual jumlah slide"
                disabled={isGenerating}
                value={slideCountInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSlideCountInput(val);
                  const num = Number(val);
                  if (val !== '' && Number.isFinite(num) && num >= 5 && num <= 50) {
                    onChangeConfig({ slideCountMode: 'custom', targetSlideCount: Math.round(num) });
                  }
                }}
                onBlur={() => {
                  const num = Number(slideCountInput);
                  if (!Number.isFinite(num) || slideCountInput.trim() === '') {
                    setTargetSlides(config.targetSlideCount || 15);
                  } else {
                    setTargetSlides(num);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const num = Number(slideCountInput);
                    setTargetSlides(Number.isFinite(num) ? num : config.targetSlideCount || 15);
                  }
                }}
                className="h-9 w-16 rounded-lg border border-slate-300 px-2 text-center font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#9E2A2B] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]/15 disabled:opacity-60"
              />
            </div>
          </div>

          <div className="mt-3.5">
            <input
              id="umm-slide-slider"
              type="range"
              min={5}
              max={50}
              step={1}
              disabled={isGenerating}
              value={Math.max(5, Math.min(50, config.targetSlideCount || 15))}
              onChange={(e) => setTargetSlides(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #9E2A2B ${
                  (((Math.max(5, Math.min(50, config.targetSlideCount || 15)) - 5) / 45) * 100).toFixed(2)
                }%, #E2E8F0 ${
                  (((Math.max(5, Math.min(50, config.targetSlideCount || 15)) - 5) / 45) * 100).toFixed(2)
                }%)`,
              }}
              className="h-2 w-full cursor-pointer appearance-none rounded-full transition-all focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[#9E2A2B] [&::-moz-range-thumb]:shadow-md [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#9E2A2B] [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110"
            />
            <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
              <span>5</span>
              <span>15</span>
              <span>25</span>
              <span>35</span>
              <span>50</span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs text-slate-500">Pilih cepat:</span>
            {[5, 10, 12, 15, 20, 25, 30].map((preset) => {
              const active = (config.targetSlideCount || 15) === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setTargetSlides(preset)}
                  className={`h-8 whitespace-nowrap rounded-lg border px-3 font-mono text-xs font-semibold tabular-nums transition-colors disabled:opacity-60 ${
                    active
                      ? 'border-[#9E2A2B] bg-[#9E2A2B] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {preset} Slide
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Chapter Structure, Validation & Slide Plan (BAB I–V) */}
      {document && (
        <ChapterPreviewPanel
          document={document}
          config={config}
          disabled={isGenerating}
          onChangeConfig={onChangeConfig}
        />
      )}

      {/* Chart Selection & Preview Section (shown once document is loaded) */}
      {document && (
        <ChartSelector
          charts={document.detectedCharts ?? []}
          figures={document.figures ?? []}
          config={config}
          selectedIds={config.selectedChartIds ?? []}
          chartOrder={config.chartOrder ?? []}
          disabled={isGenerating}
          onChangeSelection={onChangeChartSelection}
        />
      )}

      {/* Extracted Document Preview */}
      {document ? (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-6 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1E2A6E] text-white">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-semibold text-slate-900">
                      {document.fileName}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Terbaca
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="uppercase">{document.sourceType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(document.fileSizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{document.pageCount} halaman</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {document.wordCount.toLocaleString('id-ID')} kata
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{document.sections.length} bagian</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={isGenerating}
                onClick={onClearDocument}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Ganti Dokumen
              </button>
            </div>

            {document.warnings.length > 0 && (
              <div className="border-b border-amber-200 bg-amber-50 px-6 py-2 text-xs text-amber-800">
                {document.warnings.join(' ')}
              </div>
            )}

            <div className="border-b border-slate-100 px-6 py-2.5">
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPreviewTab('sections')}
                  className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                    previewTab === 'sections'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Struktur Bab ({document.sections.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('tables')}
                  className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                    previewTab === 'tables'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tabel ({document.tables.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('figures')}
                  className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                    previewTab === 'figures'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Rujukan Gambar ({document.figures.length})
                </button>
              </div>
            </div>

            {previewTab === 'sections' && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-2">
                <span className="text-xs text-slate-500">
                  Klik judul bagian atau <span className="font-semibold text-slate-700">Baca teks</span> untuk memverifikasi isi lengkap BAB I–V.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (expandedSectionIds.size >= document.sections.length) {
                      setExpandedSectionIds(new Set());
                    } else {
                      setExpandedSectionIds(new Set(document.sections.map((s) => s.id)));
                    }
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {expandedSectionIds.size >= document.sections.length
                    ? 'Ringkas Semua Bab'
                    : 'Tampilkan Teks Semua Bab'}
                </button>
              </div>
            )}

            <div className="max-h-[420px] overflow-y-auto px-6 py-3.5">
              {previewTab === 'sections' && (
                <div className="divide-y divide-slate-100">
                  {document.sections.map((sec) => {
                    const isExpanded = expandedSectionIds.has(sec.id);
                    return (
                      <div key={sec.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedSectionIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(sec.id)) next.delete(sec.id);
                                else next.add(sec.id);
                                return next;
                              });
                            }}
                            className={`text-left text-sm font-medium text-slate-900 hover:text-[#9E2A2B] ${
                              sec.level >= 2 ? 'pl-4 text-slate-700' : 'font-semibold'
                            }`}
                          >
                            {sec.heading}
                          </button>
                          <div className="flex shrink-0 items-center gap-2.5">
                            <span className="font-mono text-xs text-slate-500 tabular-nums">
                              {sec.pageEstimate ? `Hal. ~${sec.pageEstimate} · ` : ''}
                              {sec.wordCount.toLocaleString('id-ID')} kata
                            </span>
                            {sec.fullText && (
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedSectionIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(sec.id)) next.delete(sec.id);
                                    else next.add(sec.id);
                                    return next;
                                  });
                                }}
                                className="text-[11px] font-semibold text-[#9E2A2B] hover:underline"
                              >
                                {isExpanded ? 'Sembunyikan' : 'Baca teks'}
                              </button>
                            )}
                          </div>
                        </div>
                        {sec.fullText && isExpanded ? (
                          <div
                            className={`mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-700 ${
                              sec.level >= 2 ? 'ml-4' : ''
                            }`}
                          >
                            {sec.fullText}
                          </div>
                        ) : (
                          sec.contentPreview && (
                            <p
                              className={`mt-1 text-xs text-slate-600 line-clamp-2 ${
                                sec.level >= 2 ? 'pl-4' : ''
                              }`}
                            >
                              {sec.contentPreview}
                            </p>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {previewTab === 'tables' && (
                <div className="space-y-3">
                  {document.tables.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">
                      Tidak ada tabel yang terdeteksi secara otomatis pada dokumen ini.
                    </p>
                  ) : (
                    document.tables.map((tbl) => (
                      <div key={tbl.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <Table2 className="h-4 w-4 text-slate-500" />
                          <span>{tbl.title}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {previewTab === 'figures' && (
                <div className="divide-y divide-slate-100">
                  {document.figures.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">
                      Tidak ada rujukan gambar (Gambar X.X) yang terdeteksi.
                    </p>
                  ) : (
                    document.figures.map((fig, idx) => (
                      <div key={idx} className="flex items-baseline gap-3 py-2 text-xs">
                        <span className="shrink-0 font-mono font-semibold text-slate-800">
                          {fig.label}
                        </span>
                        <span className="text-slate-600">{fig.caption}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
        </section>
      ) : (
        <section className="grid gap-6 border-t border-slate-200 pt-8 md:grid-cols-3">
          <div>
            <div className="font-mono text-xs font-semibold text-[#9E2A2B]">01</div>
            <h3 className="mt-1 text-sm font-semibold text-slate-900">
              Logo Resmi UMM Otomatis
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Logo resmi Universitas Muhammadiyah Malang terpasang otomatis pada Cover dan Slide Penutup dengan rasio aspek asli.
            </p>
          </div>
          <div>
            <div className="font-mono text-xs font-semibold text-[#9E2A2B]">02</div>
            <h3 className="mt-1 text-sm font-semibold text-slate-900">
              Desain Pilihan AI Tanpa Ribet
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              AI otomatis memilih palet warna, font, dan variasi layout per jenis materi (diagram alur, tabel, grafik nyata).
            </p>
          </div>
          <div>
            <div className="font-mono text-xs font-semibold text-[#9E2A2B]">03</div>
            <h3 className="mt-1 text-sm font-semibold text-slate-900">
              Kesimpulan, Saran & Footer Wajib
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Sistem memverifikasi Kesimpulan, Saran, slide Terima Kasih, footer UMM, dan nomor slide sebelum file PPTX/PDF diunduh.
            </p>
          </div>
        </section>
      )}
    </div>
  );
};
