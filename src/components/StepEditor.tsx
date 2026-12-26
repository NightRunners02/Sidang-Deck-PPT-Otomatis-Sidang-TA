import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Plus,
  Redo2,
  RefreshCw,
  Trash2,
  Undo2,
} from 'lucide-react';
import { formatSlideNumber, resolveTheme } from '../themes.ts';
import type {
  DeckConfig,
  ExtractedDocument,
  PresentationDeck,
  SlideItem,
  SlideLayoutVariant,
} from '../types.ts';
import { parseJsonResponse } from '../lib/safeJson.ts';
import { SlideCanvas } from './SlideCanvas.tsx';

interface StepEditorProps {
  deck: PresentationDeck;
  document: ExtractedDocument | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateDeck: (nextSlides: SlideItem[], nextConfig?: DeckConfig) => void;
  onGoToExport: () => void;
  onOpenPresenter: (startIndex: number) => void;
  onNotify: (msg: string, type?: 'info' | 'error') => void;
}

const LAYOUT_CHOICES: { value: SlideLayoutVariant; label: string }[] = [
  { value: 'bullets', label: 'Poin Standar' },
  { value: 'two-column', label: 'Dua Kolom' },
  { value: 'visual-right', label: 'Teks + Visual Kanan' },
  { value: 'visual-full', label: 'Visual Utama' },
  { value: 'stats-bullets', label: 'Metrik + Poin' },
  { value: 'identity', label: 'Identitas Sidang' },
  { value: 'cover', label: 'Cover' },
  { value: 'closing', label: 'Penutup' },
];

export const StepEditor: React.FC<StepEditorProps> = ({
  deck,
  document,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onUpdateDeck,
  onGoToExport,
  onOpenPresenter,
  onNotify,
}) => {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [inspectorTab, setInspectorTab] = React.useState<'content' | 'visual' | 'notes'>('content');
  const [regenPrompt, setRegenPrompt] = React.useState('');
  const [isRegenerating, setIsRegenerating] = React.useState(false);

  const safeIndex = Math.min(activeIndex, Math.max(0, deck.slides.length - 1));
  const currentSlide = deck.slides[safeIndex];
  const activeTheme = resolveTheme(
    deck.config.themeId,
    deck.config.customPrimaryColor,
    deck.config.fontFamily
  );

  React.useEffect(() => {
    if (activeIndex !== safeIndex) setActiveIndex(safeIndex);
  }, [activeIndex, safeIndex]);

  const updateCurrentSlide = (patch: Partial<SlideItem>) => {
    const next = deck.slides.map((s, idx) => (idx === safeIndex ? { ...s, ...patch } : s));
    onUpdateDeck(next);
  };

  const moveSlide = (from: number, to: number) => {
    if (to < 0 || to >= deck.slides.length) return;
    const copy = [...deck.slides];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    onUpdateDeck(copy);
    setActiveIndex(to);
  };

  const addSlide = () => {
    const newSlide: SlideItem = {
      id: `slide-custom-${Date.now()}`,
      sectionKey: 'custom',
      kicker: 'TAMBAHAN',
      title: 'Judul Slide Baru',
      layoutVariant: 'bullets',
      bullets: ['Tambahkan poin pembahasan utama di sini.'],
      speakerNotes: '',
      visual: { kind: 'none' },
    };
    const insertAt = Math.min(deck.slides.length, safeIndex + 1);
    const copy = [...deck.slides];
    copy.splice(insertAt, 0, newSlide);
    onUpdateDeck(copy);
    setActiveIndex(insertAt);
    onNotify('Slide baru ditambahkan.');
  };

  const deleteSlide = (index: number) => {
    if (deck.slides.length <= 1) {
      onNotify('Presentasi minimal harus memiliki 1 slide.', 'error');
      return;
    }
    const copy = deck.slides.filter((_, idx) => idx !== index);
    onUpdateDeck(copy);
    setActiveIndex(Math.max(0, index - 1));
    onNotify('Slide dihapus. Gunakan Undo jika ingin mengembalikan.');
  };

  const handleRegenerateSlide = async () => {
    if (!document || !currentSlide || isRegenerating) return;
    setIsRegenerating(true);
    try {
      const res = await fetch('/api/deck/regenerate-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slide: currentSlide,
          document,
          config: deck.config,
          instruction: regenPrompt,
        }),
      });
      const data = await parseJsonResponse<{ slide?: SlideItem; error?: string }>(
        res,
        'Gagal memperbarui slide.'
      );
      if (!res.ok || !data.slide) {
        throw new Error(data.error || 'Gagal memperbarui slide.');
      }
      const copy = deck.slides.map((s, idx) => (idx === safeIndex ? data.slide! : s));
      onUpdateDeck(copy);
      setRegenPrompt('');
      onNotify(`Slide ${safeIndex + 1} berhasil diperbarui.`);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Gagal regenerasi slide.', 'error');
    } finally {
      setIsRegenerating(false);
    }
  };

  const updateBullet = (bIdx: number, val: string) => {
    const next = [...currentSlide.bullets];
    next[bIdx] = val;
    updateCurrentSlide({ bullets: next });
  };

  const addBullet = () => {
    updateCurrentSlide({ bullets: [...currentSlide.bullets, 'Poin pembahasan baru'] });
  };

  const removeBullet = (bIdx: number) => {
    updateCurrentSlide({ bullets: currentSlide.bullets.filter((_, i) => i !== bIdx) });
  };

  const updateSecondaryBullet = (bIdx: number, val: string) => {
    const next = [...(currentSlide.secondaryBullets ?? [])];
    next[bIdx] = val;
    updateCurrentSlide({ secondaryBullets: next });
  };

  if (!currentSlide) return null;

  return (
    <div className="flex h-[calc(100vh-61px)] flex-col bg-slate-100">
      {/* Sub-toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Urungkan (Undo)"
            className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Ulangi (Redo)"
            className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
            Redo
          </button>
          <span aria-hidden="true" className="mx-1 h-4 w-[1px] bg-slate-200" />
          <span
            className="hidden whitespace-nowrap text-xs text-slate-600 sm:inline"
            title={deck.config.autoDesignRationale}
          >
            Desain AI: <strong className="font-semibold text-slate-900">{activeTheme.name}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenPresenter(safeIndex)}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Preview Presentasi
          </button>
          <button
            type="button"
            onClick={onGoToExport}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#9E2A2B] px-3.5 text-xs font-semibold text-white hover:bg-[#822223]"
          >
            <Download className="h-3.5 w-3.5" />
            Periksa & Unduh
          </button>
        </div>
      </div>

      {/* Main 3-pane editor workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left Rail: Slide Thumbnails */}
        <aside className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white lg:w-64 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-slate-700">
              Slide ({deck.slides.length})
            </span>
            <button
              type="button"
              onClick={addSlide}
              className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto p-3 lg:flex-1 lg:flex-col lg:overflow-y-auto">
            {deck.slides.map((s, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <div
                  key={s.id}
                  onClick={() => setActiveIndex(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveIndex(idx);
                    }
                  }}
                  className={`group shrink-0 cursor-pointer rounded-lg border p-1.5 transition-colors w-40 lg:w-full ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="overflow-hidden rounded border border-slate-200">
                    <SlideCanvas
                      slide={s}
                      config={deck.config}
                      index1Based={idx + 1}
                      totalSlides={deck.slides.length}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
                    <span className="truncate font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                      {String(idx + 1).padStart(2, '0')} · {s.title}
                    </span>
                    <div
                      className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => moveSlide(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label="Geser ke atas"
                        className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSlide(idx, idx + 1)}
                        disabled={idx === deck.slides.length - 1}
                        aria-label="Geser ke bawah"
                        className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSlide(idx)}
                        aria-label="Hapus slide"
                        className="rounded p-0.5 text-slate-500 hover:bg-red-100 hover:text-red-700"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center Stage: Live 16:9 Canvas */}
        <main className="flex min-w-0 flex-1 flex-col items-center justify-center overflow-auto p-6">
          <div className="w-full max-w-4xl">
            <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
              <SlideCanvas
                slide={currentSlide}
                config={deck.config}
                index1Based={safeIndex + 1}
                totalSlides={deck.slides.length}
              />
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
              <button
                type="button"
                onClick={() => setActiveIndex(Math.max(0, safeIndex - 1))}
                disabled={safeIndex === 0}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </button>
              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                {formatSlideNumber(safeIndex + 1, deck.slides.length, deck.config.slideNumberFormat)}
              </span>
              <button
                type="button"
                onClick={() => setActiveIndex(Math.min(deck.slides.length - 1, safeIndex + 1))}
                disabled={safeIndex === deck.slides.length - 1}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </main>

        {/* Right Panel: Slide Inspector & AI Regenerate */}
        <aside className="flex w-full shrink-0 flex-col border-t border-slate-200 bg-white lg:w-88 lg:border-l lg:border-t-0">
          <div className="border-b border-slate-200 px-4 py-2.5">
            <div className="inline-flex w-full rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setInspectorTab('content')}
                className={`flex-1 rounded-md py-1.5 text-xs font-semibold ${
                  inspectorTab === 'content' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Konten
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('visual')}
                className={`flex-1 rounded-md py-1.5 text-xs font-semibold ${
                  inspectorTab === 'visual' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Visual
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('notes')}
                className={`flex-1 rounded-md py-1.5 text-xs font-semibold ${
                  inspectorTab === 'notes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Catatan & AI
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {inspectorTab === 'content' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Layout Slide
                  </label>
                  <select
                    value={currentSlide.layoutVariant}
                    onChange={(e) =>
                      updateCurrentSlide({ layoutVariant: e.target.value as SlideLayoutVariant })
                    }
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                  >
                    {LAYOUT_CHOICES.map((lc) => (
                      <option key={lc.value} value={lc.value}>
                        {lc.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Kicker / Label Bab
                  </label>
                  <input
                    type="text"
                    value={currentSlide.kicker ?? ''}
                    onChange={(e) => updateCurrentSlide({ kicker: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Judul Slide
                  </label>
                  <textarea
                    rows={2}
                    value={currentSlide.title}
                    onChange={(e) => updateCurrentSlide({ title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-medium text-slate-900"
                  />
                </div>

                {(currentSlide.layoutVariant === 'cover' ||
                  currentSlide.layoutVariant === 'closing' ||
                  currentSlide.subtitle) && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Subjudul
                    </label>
                    <textarea
                      rows={2}
                      value={currentSlide.subtitle ?? ''}
                      onChange={(e) => updateCurrentSlide({ subtitle: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    />
                  </div>
                )}

                {currentSlide.layoutVariant !== 'cover' && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">
                        Poin Utama ({currentSlide.bullets.length})
                      </label>
                      <button
                        type="button"
                        onClick={addBullet}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        + Tambah Poin
                      </button>
                    </div>
                    <div className="space-y-2">
                      {currentSlide.bullets.map((b, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <textarea
                            rows={2}
                            value={b}
                            onChange={(e) => updateBullet(idx, e.target.value)}
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs leading-relaxed text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => removeBullet(idx)}
                            aria-label="Hapus poin"
                            className="mt-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(currentSlide.layoutVariant === 'identity' ||
                  currentSlide.layoutVariant === 'two-column') &&
                  currentSlide.secondaryBullets && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700">
                          Kolom Kanan
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateCurrentSlide({
                              secondaryBullets: [...(currentSlide.secondaryBullets ?? []), 'Poin baru'],
                            })
                          }
                          className="text-xs font-medium text-blue-700 hover:underline"
                        >
                          + Tambah
                        </button>
                      </div>
                      <div className="space-y-2">
                        {currentSlide.secondaryBullets.map((b, idx) => (
                          <div key={idx} className="flex items-start gap-1.5">
                            <input
                              type="text"
                              value={b}
                              onChange={(e) => updateSecondaryBullet(idx, e.target.value)}
                              className="h-8 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrentSlide({
                                  secondaryBullets: currentSlide.secondaryBullets?.filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              aria-label="Hapus poin kanan"
                              className="mt-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {currentSlide.layoutVariant !== 'cover' &&
                  currentSlide.layoutVariant !== 'closing' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Catatan Ringkas / Kesimpulan Slide
                      </label>
                      <textarea
                        rows={2}
                        value={currentSlide.summaryNote ?? ''}
                        onChange={(e) => updateCurrentSlide({ summaryNote: e.target.value })}
                        placeholder="Opsional: satu kalimat inti di bawah konten"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                      />
                    </div>
                  )}
              </>
            )}

            {inspectorTab === 'visual' && (
              <div className="space-y-4">
                {currentSlide.visual.kind === 'none' ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    Slide ini tidak memakai diagram, tabel, atau grafik. Untuk menambahkan visualisasi otomatis dari dokumen, gunakan tab <strong>Catatan & AI</strong> dan minta regenerasi dengan tabel/diagram jika datanya ada di dokumen sumber.
                  </p>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 uppercase">
                        Jenis Visual: {currentSlide.visual.kind}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentSlide({
                            visual: { kind: 'none' },
                            layoutVariant: 'bullets',
                          })
                        }
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        Hapus Visual
                      </button>
                    </div>

                    {currentSlide.visual.kind === 'flow' && (
                      <div className="space-y-2.5">
                        {currentSlide.visual.steps.map((st, idx) => (
                          <div key={idx} className="space-y-1 rounded-lg border border-slate-200 p-2.5">
                            <input
                              type="text"
                              value={st.title}
                              onChange={(e) => {
                                if (currentSlide.visual.kind !== 'flow') return;
                                const next = currentSlide.visual.steps.map((x, i) =>
                                  i === idx ? { ...x, title: e.target.value } : x
                                );
                                updateCurrentSlide({
                                  visual: { ...currentSlide.visual, steps: next },
                                });
                              }}
                              className="h-8 w-full rounded border border-slate-200 px-2 text-xs font-semibold"
                            />
                            <input
                              type="text"
                              value={st.detail ?? ''}
                              placeholder="Keterangan singkat"
                              onChange={(e) => {
                                if (currentSlide.visual.kind !== 'flow') return;
                                const next = currentSlide.visual.steps.map((x, i) =>
                                  i === idx ? { ...x, detail: e.target.value } : x
                                );
                                updateCurrentSlide({
                                  visual: { ...currentSlide.visual, steps: next },
                                });
                              }}
                              className="h-8 w-full rounded border border-slate-200 px-2 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {currentSlide.visual.kind === 'table' && (
                      <div className="space-y-2">
                        <p className="text-xs text-slate-500">Edit sel tabel secara langsung:</p>
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-xs">
                            <thead>
                              <tr>
                                {currentSlide.visual.headers.map((hd, c) => (
                                  <th key={c} className="p-0.5">
                                    <input
                                      type="text"
                                      value={hd}
                                      onChange={(e) => {
                                        if (currentSlide.visual.kind !== 'table') return;
                                        const headers = currentSlide.visual.headers.map((v, i) =>
                                          i === c ? e.target.value : v
                                        );
                                        updateCurrentSlide({
                                          visual: { ...currentSlide.visual, headers },
                                        });
                                      }}
                                      className="h-7 w-full min-w-[70px] rounded border border-slate-300 bg-slate-100 px-1.5 font-semibold"
                                    />
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {currentSlide.visual.rows.map((row, r) => (
                                <tr key={r}>
                                  {currentSlide.visual.kind === 'table' &&
                                    currentSlide.visual.headers.map((_, c) => (
                                      <td key={c} className="p-0.5">
                                        <input
                                          type="text"
                                          value={row[c] ?? ''}
                                          onChange={(e) => {
                                            if (currentSlide.visual.kind !== 'table') return;
                                            const rows = currentSlide.visual.rows.map((rw, ri) =>
                                              ri === r
                                                ? rw.map((cell, ci) => (ci === c ? e.target.value : cell))
                                                : rw
                                            );
                                            updateCurrentSlide({
                                              visual: { ...currentSlide.visual, rows },
                                            });
                                          }}
                                          className="h-7 w-full min-w-[70px] rounded border border-slate-200 px-1.5"
                                        />
                                      </td>
                                    ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {currentSlide.visual.kind === 'chart' && (
                      <div className="space-y-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Tipe Grafik
                          </label>
                          <select
                            value={currentSlide.visual.chartType}
                            onChange={(e) => {
                              if (currentSlide.visual.kind !== 'chart') return;
                              updateCurrentSlide({
                                visual: {
                                  ...currentSlide.visual,
                                  chartType: e.target.value as 'bar' | 'line' | 'pie',
                                },
                              });
                            }}
                            className="h-8 w-full rounded border border-slate-300 px-2 text-xs"
                          >
                            <option value="bar">Batang (Bar)</option>
                            <option value="line">Garis (Line)</option>
                            <option value="pie">Lingkaran (Pie)</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-xs font-semibold text-slate-700">Data Grafik</div>
                          {currentSlide.visual.labels.map((lbl, lIdx) => (
                            <div key={lIdx} className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={lbl}
                                onChange={(e) => {
                                  if (currentSlide.visual.kind !== 'chart') return;
                                  const labels = currentSlide.visual.labels.map((v, i) =>
                                    i === lIdx ? e.target.value : v
                                  );
                                  updateCurrentSlide({
                                    visual: { ...currentSlide.visual, labels },
                                  });
                                }}
                                className="h-7 flex-1 rounded border border-slate-200 px-2 text-xs"
                              />
                              {currentSlide.visual.kind === 'chart' &&
                                currentSlide.visual.series.map((s, sIdx) => (
                                  <input
                                    key={sIdx}
                                    type="number"
                                    value={s.values[lIdx] ?? 0}
                                    onChange={(e) => {
                                      if (currentSlide.visual.kind !== 'chart') return;
                                      const val = Number(e.target.value);
                                      const series = currentSlide.visual.series.map((sr, si) =>
                                        si === sIdx
                                          ? {
                                              ...sr,
                                              values: sr.values.map((nv, vi) =>
                                                vi === lIdx ? (Number.isFinite(val) ? val : 0) : nv
                                              ),
                                            }
                                          : sr
                                      );
                                      updateCurrentSlide({
                                        visual: { ...currentSlide.visual, series },
                                      });
                                    }}
                                    className="h-7 w-16 rounded border border-slate-200 px-1.5 font-mono text-xs tabular-nums"
                                  />
                                ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {currentSlide.visual.kind === 'stats' && (
                      <div className="space-y-2">
                        {currentSlide.visual.items.map((st, idx) => (
                          <div key={idx} className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 p-2">
                            <input
                              type="text"
                              value={st.label}
                              onChange={(e) => {
                                if (currentSlide.visual.kind !== 'stats') return;
                                const items = currentSlide.visual.items.map((x, i) =>
                                  i === idx ? { ...x, label: e.target.value } : x
                                );
                                updateCurrentSlide({
                                  visual: { ...currentSlide.visual, items },
                                });
                              }}
                              className="h-7 rounded border border-slate-200 px-2 text-xs"
                            />
                            <input
                              type="text"
                              value={st.value}
                              onChange={(e) => {
                                if (currentSlide.visual.kind !== 'stats') return;
                                const items = currentSlide.visual.items.map((x, i) =>
                                  i === idx ? { ...x, value: e.target.value } : x
                                );
                                updateCurrentSlide({
                                  visual: { ...currentSlide.visual, items },
                                });
                              }}
                              className="h-7 rounded border border-slate-200 px-2 font-mono text-xs font-semibold"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {inspectorTab === 'notes' && (
              <div className="space-y-5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Catatan Pembicara (Speaker Notes)
                  </label>
                  <textarea
                    rows={5}
                    value={currentSlide.speakerNotes ?? ''}
                    onChange={(e) => updateCurrentSlide({ speakerNotes: e.target.value })}
                    placeholder="Panduan bicara saat sidang (juga tersimpan ke dalam file PPTX)."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed text-slate-900"
                  />
                </div>

                {document && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-xs font-semibold text-slate-900">
                      Ulangi Pembuatan Slide Ini
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Minta AI menyusun ulang slide #{safeIndex + 1} agar lebih ringkas, formal, atau berformat tabel/diagram sesuai dokumen asli.
                    </p>
                    <textarea
                      rows={3}
                      value={regenPrompt}
                      onChange={(e) => setRegenPrompt(e.target.value)}
                      placeholder="Contoh: Jadikan lebih ringkas menjadi 4 poin tajam."
                      className="mt-2.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={isRegenerating}
                      onClick={() => void handleRegenerateSlide()}
                      className="mt-2.5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-3 text-xs font-semibold text-white hover:bg-[#152B47] disabled:opacity-60"
                    >
                      {isRegenerating ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Memperbarui Slide...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          Regenerate Slide Ini
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
