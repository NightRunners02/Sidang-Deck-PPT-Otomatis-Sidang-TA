import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileDown,
  Loader2,
  Maximize2,
  RefreshCw,
} from 'lucide-react';
import { runDeckQualityChecks } from '../lib/deckChecks.ts';
import { exportDeckToPdf } from '../lib/pdfExport.ts';
import { exportDeckToPptx } from '../lib/pptxExport.ts';
import { resolveTheme, UMM_INSTITUTION_NAME } from '../themes.ts';
import type { PresentationDeck } from '../types.ts';
import { SlideCanvas } from './SlideCanvas.tsx';

interface StepExportProps {
  deck: PresentationDeck;
  onBackToEditor: () => void;
  onRegenerateAll: () => void;
  onOpenPresenter: (startIndex: number) => void;
  onNotify: (msg: string, type?: 'info' | 'error') => void;
}

export const StepExport: React.FC<StepExportProps> = ({
  deck,
  onBackToEditor,
  onRegenerateAll,
  onOpenPresenter,
  onNotify,
}) => {
  const [exportingPptx, setExportingPptx] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const theme = resolveTheme(
    deck.config.themeId,
    deck.config.customPrimaryColor,
    deck.config.fontFamily
  );
  const checks = React.useMemo(() => runDeckQualityChecks(deck), [deck]);
  const passedCount = checks.filter((c) => c.status === 'pass').length;

  const handleDownloadPptx = async () => {
    setExportingPptx(true);
    try {
      await exportDeckToPptx(deck);
      onNotify('File PowerPoint (.pptx) berhasil diunduh dan siap diedit.');
    } catch (err: unknown) {
      console.error('PPTX export error:', err);
      onNotify(
        err instanceof Error ? err.message : 'Gagal membuat file PPTX. Silakan coba kembali.',
        'error'
      );
    } finally {
      setExportingPptx(false);
    }
  };

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      await exportDeckToPdf(deck);
      onNotify('File PDF presentasi berhasil diunduh.');
    } catch (err: unknown) {
      console.error('PDF export error:', err);
      onNotify(
        err instanceof Error ? err.message : 'Gagal membuat file PDF. Silakan coba kembali.',
        'error'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const visualCount = deck.slides.filter((s) => s.visual.kind !== 'none').length;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <button
            type="button"
            onClick={onBackToEditor}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Preview & Edit
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Pemeriksaan Akhir & Unduh Presentasi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {UMM_INSTITUTION_NAME} · Seluruh perubahan editor otomatis masuk ke file PPTX dan PDF 16:9.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenPresenter(0)}
            className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Maximize2 className="h-4 w-4" />
            Preview Presentasi
          </button>
          <button
            type="button"
            onClick={onRegenerateAll}
            className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Generate Ulang
          </button>
        </div>
      </div>

      {/* Download Card */}
      <section className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-12">
        <div className="space-y-3 md:col-span-7">
          <div className="text-xs font-medium text-slate-500">Judul Presentasi</div>
          <h2 className="text-lg font-bold text-slate-900">
            {deck.config.presentationTitle}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {deck.slides.length} slide
            </span>
            <span aria-hidden="true">·</span>
            <span>Rasio 16:9 Widescreen</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{visualCount} visual/diagram/tabel</span>
            <span aria-hidden="true">·</span>
            <span>Desain AI: {theme.name}</span>
          </div>
          {deck.config.autoDesignRationale && (
            <p className="text-xs leading-relaxed text-slate-600">
              {deck.config.autoDesignRationale}
            </p>
          )}
        </div>

        <div className="flex flex-col justify-center gap-3 md:col-span-5">
          <button
            type="button"
            disabled={exportingPptx}
            onClick={() => void handleDownloadPptx()}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#9E2A2B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#822223] disabled:opacity-60"
          >
            {exportingPptx ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyiapkan File PPTX...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Download PPTX (Dapat Diedit)
              </>
            )}
          </button>

          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            {exportingPdf ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyiapkan File PDF...
              </>
            ) : (
              <>
                <FileDown className="h-4 w-4" />
                Download PDF
              </>
            )}
          </button>
        </div>
      </section>

      {/* Automated Pre-Export Quality Checklist */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Hasil Pemeriksaan Otomatis Sebelum Unduh
          </h3>
          <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
            {passedCount} / {checks.length} terpenuhi
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {checks.map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/60 px-3.5 py-2.5"
            >
              {item.status === 'pass' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                <div className="mt-0.5 text-xs text-slate-600">{item.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Final Slide Grid Overview */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">
          Pratinjau Seluruh Slide ({deck.slides.length})
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {deck.slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenPresenter(idx)}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-all hover:border-slate-400"
            >
              <div className="overflow-hidden border-b border-slate-100">
                <SlideCanvas
                  slide={s}
                  config={deck.config}
                  index1Based={idx + 1}
                  totalSlides={deck.slides.length}
                />
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                <span className="truncate font-medium text-slate-900">{s.title}</span>
                <span className="shrink-0 font-mono text-slate-500 tabular-nums">
                  {String(idx + 1).padStart(2, '0')} / {String(deck.slides.length).padStart(2, '0')}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
