import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  Eye,
  GripVertical,
  Info,
  X,
} from 'lucide-react';
import {
  CHART_CATEGORY_LABELS,
  CHART_PLACEMENT_LABELS,
  filterValidCharts,
  sortChartsByOrder,
} from '../lib/chartUtils.ts';
import { resolveTheme } from '../themes.ts';
import type { DeckConfig, DetectedChartCandidate, ExtractedFigure } from '../types.ts';
import { RenderedChartImage } from './RenderedChartImage.tsx';

interface ChartSelectorProps {
  charts: DetectedChartCandidate[];
  figures: ExtractedFigure[];
  config: DeckConfig;
  selectedIds: string[];
  chartOrder: string[];
  disabled?: boolean;
  onChangeSelection: (nextSelectedIds: string[], nextOrder: string[]) => void;
}

export const ChartSelector: React.FC<ChartSelectorProps> = ({
  charts,
  figures,
  config,
  selectedIds,
  chartOrder,
  disabled = false,
  onChangeSelection,
}) => {
  const [previewChart, setPreviewChart] = React.useState<DetectedChartCandidate | null>(null);
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [dragOverId, setDragOverId] = React.useState<string | null>(null);

  const theme = React.useMemo(
    () => resolveTheme(config.themeId, config.customPrimaryColor, config.fontFamily),
    [config.themeId, config.customPrimaryColor, config.fontFamily]
  );

  const validCharts = React.useMemo(() => filterValidCharts(charts), [charts]);
  const orderedCharts = React.useMemo(
    () => sortChartsByOrder(validCharts, chartOrder),
    [validCharts, chartOrder]
  );

  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);
  const orderedSelectedCount = orderedCharts.filter((c) => selectedSet.has(c.id)).length;

  React.useEffect(() => {
    if (!previewChart) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewChart(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewChart]);

  const currentOrderIds = orderedCharts.map((c) => c.id);

  const toggleChart = (id: string) => {
    if (disabled) return;
    const nextSet = new Set(selectedIds);
    if (nextSet.has(id)) nextSet.delete(id);
    else nextSet.add(id);
    // Keep selectedIds ordered consistently with chart order
    const nextSelected = currentOrderIds.filter((cid) => nextSet.has(cid));
    onChangeSelection(nextSelected, currentOrderIds);
  };

  const handleSelectAll = () => {
    if (disabled) return;
    onChangeSelection([...currentOrderIds], [...currentOrderIds]);
  };

  const handleClearAll = () => {
    if (disabled) return;
    onChangeSelection([], [...currentOrderIds]);
  };

  const moveChart = (id: string, delta: -1 | 1) => {
    if (disabled) return;
    const idx = currentOrderIds.indexOf(id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= currentOrderIds.length) return;
    const nextOrder = [...currentOrderIds];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(targetIdx, 0, moved);
    const nextSelected = nextOrder.filter((cid) => selectedSet.has(cid));
    onChangeSelection(nextSelected, nextOrder);
  };

  const handleDropReorder = (targetId: string) => {
    if (disabled || !draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = currentOrderIds.indexOf(draggedId);
    const toIdx = currentOrderIds.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const nextOrder = [...currentOrderIds];
    const [moved] = nextOrder.splice(fromIdx, 1);
    nextOrder.splice(toIdx, 0, moved);
    const nextSelected = nextOrder.filter((cid) => selectedSet.has(cid));
    onChangeSelection(nextSelected, nextOrder);
    setDraggedId(null);
    setDragOverId(null);
  };

  const getSelectedRank = (id: string): number => {
    const selectedOrdered = currentOrderIds.filter((cid) => selectedSet.has(cid));
    return selectedOrdered.indexOf(id) + 1;
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-semibold text-slate-900">
              Grafik dan Visualisasi yang Akan Dimasukkan ke PPT
            </h2>
            {orderedCharts.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                Grafik dipilih: {orderedSelectedCount} dari {orderedCharts.length}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Hanya grafik dengan data asli dari dokumen yang ditampilkan. Centang untuk memilih, lalu atur urutan dengan geser atau tombol naik/turun.
          </p>
        </div>

        {orderedCharts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || orderedSelectedCount === orderedCharts.length}
              onClick={handleSelectAll}
              className="h-9 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Pilih Semua
            </button>
            <button
              type="button"
              disabled={disabled || orderedSelectedCount === 0}
              onClick={handleClearAll}
              className="h-9 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Hapus Semua Pilihan
            </button>
          </div>
        )}
      </div>

      {orderedCharts.length === 0 ? (
        <div className="mt-4 flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-4 text-xs text-slate-600">
          <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
          <div className="space-y-1">
            <div className="font-semibold text-slate-800">
              Tidak ada grafik berbasis data numerik yang ditemukan pada dokumen ini
            </div>
            <p className="leading-relaxed">
              Sistem tidak menampilkan pilihan grafik buatan agar isi presentasi tetap akurat. PowerPoint tetap dapat dibuat dengan struktur slide, tabel teks, dan diagram alur metodologi yang valid.
            </p>
            {figures.length > 0 && (
              <p className="flex items-start gap-1.5 pt-1 text-slate-500">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Ditemukan {figures.length} rujukan gambar di dokumen, namun datanya berupa gambar statis tanpa tabel angka sehingga belum dapat dirender ulang otomatis sebagai grafik.
                </span>
              </p>
            )}
          </div>
        </div>
      ) : (
        <>
          {orderedSelectedCount === 0 && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
              <Info className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Tidak ada grafik yang dipilih saat ini. Presentasi akan dibuat tanpa menyisipkan grafik otomatis dari daftar di bawah.
              </span>
            </div>
          )}

          <div className="mt-4 space-y-3">
            {orderedCharts.map((chart, idx) => {
              const isSelected = selectedSet.has(chart.id);
              const rank = isSelected ? getSelectedRank(chart.id) : 0;
              const isDragTarget = dragOverId === chart.id && draggedId !== chart.id;

              return (
                <div
                  key={chart.id}
                  draggable={!disabled}
                  onDragStart={() => setDraggedId(chart.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (draggedId && draggedId !== chart.id) setDragOverId(chart.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverId === chart.id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropReorder(chart.id);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`flex flex-col gap-3 rounded-xl border p-3.5 transition-all sm:flex-row sm:items-center ${
                    isDragTarget
                      ? 'border-[#9E2A2B] bg-red-50/40 ring-2 ring-[#9E2A2B]/20'
                      : isSelected
                      ? 'border-[#9E2A2B]/50 bg-red-50/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  } ${draggedId === chart.id ? 'opacity-60' : ''}`}
                >
                  {/* Drag Handle + Checkbox */}
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span
                      title="Seret untuk mengubah urutan"
                      className="hidden cursor-grab text-slate-400 active:cursor-grabbing sm:inline-flex"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>

                    <label className="relative flex cursor-pointer items-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={disabled}
                        onChange={() => toggleChart(chart.id)}
                        className="peer sr-only"
                      />
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                          isSelected
                            ? 'border-[#9E2A2B] bg-[#9E2A2B] text-white'
                            : 'border-slate-300 bg-white hover:border-slate-400'
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </span>
                    </label>
                  </div>

                  {/* Identical High-DPI Thumbnail */}
                  <button
                    type="button"
                    onClick={() => setPreviewChart(chart)}
                    title="Klik untuk memperbesar preview grafik"
                    className="group relative h-20 w-full shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white transition-colors hover:border-[#9E2A2B] sm:w-36"
                  >
                    <RenderedChartImage
                      visual={chart.visual}
                      theme={theme}
                      width={480}
                      height={276}
                      compact
                      hideCaption
                      alt={`Thumbnail ${chart.name}`}
                      className="h-full w-full object-contain"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 text-white opacity-0 transition-all group-hover:bg-slate-900/35 group-hover:opacity-100">
                      <Eye className="h-4 w-4" />
                    </span>
                  </button>

                  {/* Chart Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {isSelected && (
                        <span className="inline-flex h-5 items-center rounded bg-[#9E2A2B] px-1.5 font-mono text-[11px] font-bold text-white tabular-nums">
                          #{rank}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleChart(chart.id)}
                        className="text-left text-sm font-semibold text-slate-900 hover:text-[#9E2A2B]"
                      >
                        {chart.name}
                      </button>
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {CHART_PLACEMENT_LABELS[chart.targetPlacement]}
                      </span>
                    </div>

                    <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                      {chart.description || CHART_CATEGORY_LABELS[chart.category]}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Sumber: <strong className="font-medium text-slate-700">{chart.source}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Tipe:{' '}
                        <strong className="font-medium text-slate-700">
                          {chart.visual.kind === 'matrix'
                            ? 'Confusion Matrix'
                            : chart.visual.kind === 'chart' && chart.visual.chartType === 'line'
                            ? 'Grafik Garis'
                            : chart.visual.kind === 'chart' && chart.visual.chartType === 'pie'
                            ? 'Diagram Lingkaran'
                            : 'Grafik Batang'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Actions: Preview & Move Up/Down */}
                  <div className="flex shrink-0 items-center justify-end gap-1.5 sm:flex-col sm:items-end md:flex-row md:items-center">
                    <button
                      type="button"
                      onClick={() => setPreviewChart(chart)}
                      className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#9E2A2B] hover:text-[#9E2A2B]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview Grafik
                    </button>

                    <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                      <button
                        type="button"
                        disabled={disabled || idx === 0}
                        onClick={() => moveChart(chart.id, -1)}
                        title="Geser ke atas"
                        aria-label={`Geser ${chart.name} ke atas`}
                        className="flex h-8 w-8 items-center justify-center text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={disabled || idx === orderedCharts.length - 1}
                        onClick={() => moveChart(chart.id, 1)}
                        title="Geser ke bawah"
                        aria-label={`Geser ${chart.name} ke bawah`}
                        className="flex h-8 w-8 items-center justify-center border-l border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {orderedCharts.length > 0 && figures.length > orderedCharts.length && (
            <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Catatan: Terdapat rujukan gambar lain dalam dokumen ({figures.length} gambar terdeteksi) yang tidak memiliki tabel data angka sehingga tidak ditampilkan sebagai pilihan grafik.
              </span>
            </p>
          )}
        </>
      )}

      {/* High-Resolution Preview Modal (Exact same rendered image embedded in PPTX) */}
      {previewChart && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => setPreviewChart(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">{previewChart.name}</h3>
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    Bagian: {CHART_PLACEMENT_LABELS[previewChart.targetPlacement]}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sumber data: {previewChart.source} · Tampilan identik dengan hasil ekspor PowerPoint & PDF
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewChart(null)}
                aria-label="Tutup preview"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto bg-slate-50 p-6">
              <div className="mx-auto aspect-[1600/920] w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <RenderedChartImage
                  visual={previewChart.visual}
                  theme={theme}
                  width={1600}
                  height={920}
                  alt={previewChart.name}
                  className="h-full w-full object-contain"
                />
              </div>

              {(previewChart.description || previewChart.interpretation) && (
                <div className="mx-auto mt-4 max-w-3xl space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-700">
                  {previewChart.description && (
                    <p>
                      <strong className="font-semibold text-slate-900">Deskripsi:</strong>{' '}
                      {previewChart.description}
                    </p>
                  )}
                  {previewChart.interpretation && (
                    <p>
                      <strong className="font-semibold text-slate-900">Interpretasi Data:</strong>{' '}
                      {previewChart.interpretation}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-3.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={selectedSet.has(previewChart.id)}
                  disabled={disabled}
                  onChange={() => toggleChart(previewChart.id)}
                  className="h-4 w-4 rounded border-slate-300 text-[#9E2A2B] accent-[#9E2A2B]"
                />
                <span>Masukkan grafik ini ke dalam PowerPoint</span>
              </label>

              <button
                type="button"
                onClick={() => setPreviewChart(null)}
                className="h-9 rounded-lg bg-[#9E2A2B] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#822223]"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
