import React from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  CHAPTER_META,
  CHAPTER_ORDER,
  SECTION_ROLE_LABELS,
  assignChapterRolesToSections,
  buildChapterDigestsFromDocument,
  computeChapterSlideAllocation,
} from '../lib/chapterUtils.ts';
import type {
  ChapterKey,
  DeckConfig,
  ExtractedDocument,
  SectionRole,
} from '../types.ts';

interface ChapterPreviewPanelProps {
  document: ExtractedDocument;
  config: DeckConfig;
  disabled?: boolean;
  onChangeConfig: (patch: Partial<DeckConfig>) => void;
}

export const ChapterPreviewPanel: React.FC<ChapterPreviewPanelProps> = ({
  document,
  config,
  disabled = false,
  onChangeConfig,
}) => {
  const [showMapper, setShowMapper] = React.useState(false);
  const [expandedTextChapter, setExpandedTextChapter] = React.useState<ChapterKey | null>(null);

  const chapterMode: 'auto' | 'custom' = config.chapterMode === 'custom' ? 'custom' : 'auto';
  const enabledChapters = React.useMemo<ChapterKey[]>(
    () =>
      Array.isArray(config.enabledChapters) && config.enabledChapters.length > 0
        ? config.enabledChapters
        : [...CHAPTER_ORDER],
    [config.enabledChapters]
  );
  const enabledSet = React.useMemo(() => new Set(enabledChapters), [enabledChapters]);

  const roledSections = React.useMemo(
    () => assignChapterRolesToSections(document.sections, config.chapterMappingOverrides),
    [document.sections, config.chapterMappingOverrides]
  );

  const digests = React.useMemo(
    () => buildChapterDigestsFromDocument(document, config),
    [document, config]
  );

  const allocation = React.useMemo(
    () =>
      computeChapterSlideAllocation(
        digests,
        config.targetSlideCount || 15,
        enabledChapters,
        config.chapterSlideCounts,
        chapterMode
      ),
    [digests, config.targetSlideCount, enabledChapters, config.chapterSlideCounts, chapterMode]
  );

  const missingChapters = digests.filter((d) => !d.detected);
  const totalSubheadings = digests.reduce((acc, d) => acc + d.subheadings.length, 0);
  const detectedChaptersCount = digests.filter((d) => d.detected).length;
  const totalPlannedBodySlides = CHAPTER_ORDER.reduce(
    (sum, k) => sum + (enabledSet.has(k) ? allocation[k] || 0 : 0),
    0
  );

  const toggleChapterEnabled = (key: ChapterKey) => {
    if (disabled) return;
    const next = new Set(enabledChapters);
    if (next.has(key)) {
      if (next.size <= 1) return; // Keep at least 1 chapter active
      next.delete(key);
    } else {
      next.add(key);
    }
    const ordered = CHAPTER_ORDER.filter((k) => next.has(k));
    onChangeConfig({ enabledChapters: ordered });
  };

  const adjustChapterSlides = (key: ChapterKey, delta: number) => {
    if (disabled) return;
    const currentBase = allocation[key] || CHAPTER_META[key].minSlides;
    const nextVal = Math.max(1, Math.min(15, currentBase + delta));
    const nextCounts: Partial<Record<ChapterKey, number>> = {
      ...(config.chapterSlideCounts ?? {}),
    };
    for (const k of CHAPTER_ORDER) {
      if (nextCounts[k] === undefined) {
        nextCounts[k] = allocation[k] || CHAPTER_META[k].minSlides;
      }
    }
    nextCounts[key] = nextVal;

    const newSum = CHAPTER_ORDER.reduce(
      (sum, k) => sum + (enabledSet.has(k) ? nextCounts[k] || 1 : 0),
      0
    );
    onChangeConfig({
      chapterMode: 'custom',
      chapterSlideCounts: nextCounts,
      slideCountMode: 'custom',
      targetSlideCount: Math.max(5, Math.min(50, newSum + 2)),
    });
  };

  const switchMode = (mode: 'auto' | 'custom') => {
    if (disabled) return;
    if (mode === 'auto') {
      onChangeConfig({ chapterMode: 'auto' });
    } else {
      const seeded: Partial<Record<ChapterKey, number>> = {};
      for (const k of CHAPTER_ORDER) {
        seeded[k] = allocation[k] || CHAPTER_META[k].minSlides;
      }
      onChangeConfig({ chapterMode: 'custom', chapterSlideCounts: seeded });
    }
  };

  const handleOverrideSection = (sectionId: string, role: SectionRole) => {
    if (disabled) return;
    const nextOverrides: Record<string, SectionRole> = {
      ...(config.chapterMappingOverrides ?? {}),
      [sectionId]: role,
    };
    onChangeConfig({ chapterMappingOverrides: nextOverrides });
  };

  const handleResetMapping = () => {
    if (disabled) return;
    onChangeConfig({ chapterMappingOverrides: undefined });
  };

  const validChartsCount = (document.detectedCharts ?? []).length;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            2. Pilihan & Preview Bab (BAB I – BAB V)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Setiap bab yang terbaca dibuatkan slide tersendiri secara berurutan ({totalPlannedBodySlides} slide isi + Cover + Penutup &amp; Tanya Jawab).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              disabled={disabled}
              onClick={() => switchMode('auto')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                chapterMode === 'auto'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Otomatis (Default)
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => switchMode('custom')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                chapterMode === 'custom'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Atur Slide per Bab
            </button>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowMapper((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <GitBranch className="h-3.5 w-3.5" />
            {showMapper ? 'Tutup Pemetaan Bab' : 'Perbaiki Pemetaan Bab'}
          </button>
        </div>
      </div>

      {/* Pre-generate validation checklist (Requirement #8) */}
      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800">
            Validasi Kelengkapan Dokumen Sebelum Generate
          </span>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {detectedChaptersCount} / 5 bab utama · {totalSubheadings} subbab · {document.tables.length} tabel · {validChartsCount} grafik
          </span>
        </div>
        <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-4">
          {digests.map((d) => (
            <div key={d.key} className="flex items-center gap-2 text-xs">
              {d.detected ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              )}
              <span className={d.detected ? 'text-slate-700' : 'font-medium text-amber-800'}>
                {d.shortLabel} {d.detected ? 'terbaca' : 'belum terdeteksi'}
              </span>
            </div>
          ))}
          <div className="flex items-center gap-2 text-xs">
            {totalSubheadings > 0 ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            )}
            <span className="text-slate-700">
              Subbab terpetakan ({totalSubheadings})
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {document.tables.length + validChartsCount > 0 ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
            <span className="text-slate-700">
              Tabel &amp; grafik ({document.tables.length + validChartsCount})
            </span>
          </div>
        </div>
      </div>

      {/* Missing chapter warning */}
      {missingChapters.length > 0 && (
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold text-amber-900">
                Peringatan Pembacaan Bab:{' '}
              </span>
              <span>
                {missingChapters.map((m) => m.shortLabel).join(', ')} belum ditemukan atau teksnya masih kosong. Sistem tidak akan mengarang isi bab yang belum terbaca. Jika bab tersebut ada dengan format judul berbeda, klik{' '}
                <button
                  type="button"
                  onClick={() => setShowMapper(true)}
                  className="font-semibold text-[#9E2A2B] underline hover:no-underline"
                >
                  Perbaiki Pemetaan Bab
                </button>
                .
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Optional inline section-to-chapter mapper */}
      {showMapper && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Pemetaan Manual Bagian Dokumen ke BAB I–V
              </div>
              <div className="text-[11px] text-slate-500">
                Sesuaikan apabila ada bab/subbab pada dokumen Anda yang memakai penomoran khusus dan belum masuk ke bab yang tepat.
              </div>
            </div>
            {config.chapterMappingOverrides &&
              Object.keys(config.chapterMappingOverrides).length > 0 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={handleResetMapping}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Pemetaan
                </button>
              )}
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {roledSections.map((sec) => (
              <div
                key={sec.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-slate-800">{sec.heading}</div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {sec.pageEstimate ? `Hal. ~${sec.pageEstimate} · ` : ''}
                    {sec.wordCount.toLocaleString('id-ID')} kata
                  </div>
                </div>
                <select
                  aria-label={`Pemetaan bab untuk ${sec.heading}`}
                  disabled={disabled}
                  value={sec.chapterGroup ?? 'front'}
                  onChange={(e) => handleOverrideSection(sec.id, e.target.value as SectionRole)}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#9E2A2B] focus:outline-none"
                >
                  {(Object.keys(SECTION_ROLE_LABELS) as SectionRole[]).map((role) => (
                    <option key={role} value={role}>
                      {SECTION_ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BAB I–V Chapter Breakdown Cards */}
      <div className="mt-5 divide-y divide-slate-200 rounded-xl border border-slate-200">
        {digests.map((digest) => {
          const isEnabled = enabledSet.has(digest.key);
          const plannedCount = allocation[digest.key] || 0;
          const chapterSections = roledSections.filter((s) => s.chapterGroup === digest.key);
          const chapterFullText = chapterSections
            .map((s) => `[${s.heading}]\n${s.fullText}`)
            .join('\n\n')
            .trim();
          const isExpanded = expandedTextChapter === digest.key;

          return (
            <div key={digest.key} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isEnabled}
                    aria-label={`Sertakan ${digest.label}`}
                    disabled={disabled}
                    onClick={() => toggleChapterEnabled(digest.key)}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                      isEnabled
                        ? 'border-[#9E2A2B] bg-[#9E2A2B] text-white'
                        : 'border-slate-300 bg-white text-transparent hover:border-slate-400'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <h3 className="text-sm font-semibold text-slate-900">{digest.label}</h3>
                      <span
                        className={`text-xs font-medium ${
                          digest.detected ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {digest.detected ? 'Berhasil dibaca' : 'Belum terdeteksi'}
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        · {digest.wordCount.toLocaleString('id-ID')} kata · {digest.subheadings.length} subbab
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {digest.summary}
                    </p>

                    {digest.subheadings.length > 0 && (
                      <div className="mt-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">Subbab ditemukan: </span>
                        <span>{digest.subheadings.slice(0, 6).join(' · ')}</span>
                        {digest.subheadings.length > 6 && (
                          <span> · +{digest.subheadings.length - 6} lainnya</span>
                        )}
                      </div>
                    )}

                    {isEnabled && digest.detected && digest.plannedSlidePreviews.length > 0 && (
                      <div className="mt-2.5 text-xs text-slate-600">
                        <span className="font-medium text-slate-700">Rencana isi slide: </span>
                        <span>
                          {digest.plannedSlidePreviews
                            .slice(0, Math.max(1, plannedCount))
                            .map((t, idx) => `${String(idx + 1).padStart(2, '0')}. ${t}`)
                            .join(' · ')}
                        </span>
                      </div>
                    )}

                    {chapterFullText && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTextChapter((curr) =>
                              curr === digest.key ? null : digest.key
                            )
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9E2A2B] hover:underline"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              Sembunyikan teks {digest.shortLabel}
                            </>
                          ) : (
                            <>
                              <ChevronRight className="h-3.5 w-3.5" />
                              Preview teks terbaca {digest.shortLabel}
                            </>
                          )}
                        </button>
                        {isExpanded && (
                          <div className="mt-2 max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                            {chapterFullText}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Per-chapter slide count control */}
                <div className="flex shrink-0 items-center gap-2">
                  {isEnabled ? (
                    chapterMode === 'custom' ? (
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          disabled={disabled || plannedCount <= 1}
                          aria-label={`Kurangi slide ${digest.shortLabel}`}
                          onClick={() => adjustChapterSlides(digest.key, -1)}
                          className="flex h-8 w-8 items-center justify-center text-slate-600 hover:text-slate-900 disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[64px] text-center font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {plannedCount} slide
                        </span>
                        <button
                          type="button"
                          disabled={disabled || plannedCount >= 15}
                          aria-label={`Tambah slide ${digest.shortLabel}`}
                          onClick={() => adjustChapterSlides(digest.key, 1)}
                          className="flex h-8 w-8 items-center justify-center text-slate-600 hover:text-slate-900 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        {plannedCount} slide (otomatis)
                      </span>
                    )
                  ) : (
                    <span className="text-xs text-slate-400">Tidak disertakan</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
