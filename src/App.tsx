import React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AppearanceControls, type UiAppearanceMode } from './components/AppearanceControls.tsx';
import { SlideCanvas } from './components/SlideCanvas.tsx';
import { StepEditor } from './components/StepEditor.tsx';
import { StepExport } from './components/StepExport.tsx';
import { StepUpload } from './components/StepUpload.tsx';
import { exportDeckToPptx } from './lib/pptxExport.ts';
import { filterValidCharts } from './lib/chartUtils.ts';
import { parseJsonResponse } from './lib/safeJson.ts';
import { normalizeStudyProgram } from './lib/textNormalize.ts';
import { UMM_INSTITUTION_NAME } from './themes.ts';
import type {
  AppStep,
  DeckConfig,
  ExtractedDocument,
  GenerationProgressEvent,
  PresentationDeck,
  SlideItem,
} from './types.ts';

const DEFAULT_CONFIG: DeckConfig = {
  presentationTitle: '',
  studentName: '',
  nim: '',
  studyProgram: '',
  faculty: '',
  institution: UMM_INSTITUTION_NAME,
  advisor1: '',
  advisor2: '',
  defenseYear: '',
  themeId: 'umm-crimson-classic',
  fontFamily: 'Source Serif 4',
  fontMode: 'auto',
  layoutStyle: 'classic-academic',
  slideCountMode: 'custom',
  targetSlideCount: 15,
  chapterMode: 'auto',
  enabledChapters: ['bab1', 'bab2', 'bab3', 'bab4', 'bab5'],
  chapterSlideCounts: {},
  chapterMappingOverrides: {},
  selectedSectionIds: [],
  selectedChartIds: [],
  chartOrder: [],
  chartSelectionConfigured: false,
  language: 'id',
  tone: 'akademik',
  showFooter: true,
  showFooterOnCover: false,
  slideNumberFormat: 'padded',
  footerLabel: UMM_INSTITUTION_NAME,
};

const STORAGE_DECK_KEY = 'sidangdeck_umm_deck_v2';
const STORAGE_CONFIG_KEY = 'sidangdeck_umm_config_v1';
const STORAGE_DOC_SIG_KEY = 'sidangdeck_umm_doc_sig_v1';
const STORAGE_CHARTS_MAP_KEY = 'sidangdeck_umm_charts_map_v1';
const STORAGE_APPEARANCE_KEY = 'sidangdeck_ui_appearance_v1';
const DEFAULT_UI_MODE: UiAppearanceMode = 'light';

function loadInitialUiMode(): UiAppearanceMode {
  try {
    const saved = localStorage.getItem(STORAGE_APPEARANCE_KEY);
    return saved === 'dark' ? 'dark' : DEFAULT_UI_MODE;
  } catch {
    return DEFAULT_UI_MODE;
  }
}

interface SavedChartPref {
  selectedIds: string[];
  order: string[];
}

function loadSavedChartPref(sig: string): SavedChartPref | null {
  try {
    const raw = localStorage.getItem(STORAGE_CHARTS_MAP_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, SavedChartPref>;
    const entry = map?.[sig];
    if (entry && Array.isArray(entry.selectedIds) && Array.isArray(entry.order)) {
      return entry;
    }
    return null;
  } catch {
    return null;
  }
}

function saveChartPref(sig: string, pref: SavedChartPref) {
  try {
    const raw = localStorage.getItem(STORAGE_CHARTS_MAP_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, SavedChartPref>) : {};
    map[sig] = pref;
    // Keep only latest 15 documents to stay well under storage quota
    const keys = Object.keys(map);
    if (keys.length > 15) {
      delete map[keys[0]];
    }
    localStorage.setItem(STORAGE_CHARTS_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function sanitizeConfig(raw?: Partial<DeckConfig> | null): DeckConfig {
  if (!raw) return DEFAULT_CONFIG;
  const cleaned = { ...(raw as Partial<DeckConfig> & { shortTitle?: string }) };
  delete cleaned.shortTitle;
  const fontMode: 'auto' | 'times-new-roman' =
    cleaned.fontMode === 'times-new-roman' ? 'times-new-roman' : 'auto';
  const rawCount = Number(cleaned.targetSlideCount);
  const clampedCount = Number.isFinite(rawCount)
    ? Math.max(5, Math.min(50, Math.round(rawCount)))
    : 15;
  return {
    ...DEFAULT_CONFIG,
    ...cleaned,
    slideCountMode: 'custom',
    targetSlideCount: clampedCount,
    studyProgram: cleaned.studyProgram ? normalizeStudyProgram(cleaned.studyProgram) : '',
    fontMode,
    fontFamily: fontMode === 'times-new-roman' ? 'Times New Roman' : cleaned.fontFamily || 'Source Serif 4',
    institution: UMM_INSTITUTION_NAME,
    footerLabel: UMM_INSTITUTION_NAME,
  };
}

function loadInitialDeck(): PresentationDeck | null {
  try {
    const saved = localStorage.getItem(STORAGE_DECK_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as PresentationDeck;
    if (!parsed || !Array.isArray(parsed.slides)) return null;
    return {
      ...parsed,
      config: sanitizeConfig(parsed.config),
    };
  } catch {
    return null;
  }
}

function loadInitialConfig(initialDeck: PresentationDeck | null): DeckConfig {
  try {
    const saved = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (saved) {
      return sanitizeConfig(JSON.parse(saved) as Partial<DeckConfig>);
    }
  } catch {
    // ignore corrupted config
  }
  if (initialDeck?.config) {
    return sanitizeConfig(initialDeck.config);
  }
  return DEFAULT_CONFIG;
}

export default function App() {
  const [step, setStep] = React.useState<AppStep>('upload');
  const [document, setDocument] = React.useState<ExtractedDocument | null>(null);
  const [deck, setDeck] = React.useState<PresentationDeck | null>(() => loadInitialDeck());
  const [config, setConfig] = React.useState<DeckConfig>(() => loadInitialConfig(loadInitialDeck()));

  const [historyPast, setHistoryPast] = React.useState<PresentationDeck[]>([]);
  const [historyFuture, setHistoryFuture] = React.useState<PresentationDeck[]>([]);

  const [isGenerating, setIsGenerating] = React.useState(false);
  const [progress, setProgress] = React.useState<GenerationProgressEvent | null>(null);
  const [generateError, setGenerateError] = React.useState<string | null>(null);

  const [presenterIndex, setPresenterIndex] = React.useState<number | null>(null);
  const [notice, setNotice] = React.useState<{ msg: string; type: 'info' | 'error' } | null>(null);
  const [uiMode, setUiMode] = React.useState<UiAppearanceMode>(() => loadInitialUiMode());

  const notify = React.useCallback((msg: string, type: 'info' | 'error' = 'info') => {
    setNotice({ msg, type });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.msg === msg ? null : curr));
    }, 3600);
  }, []);

  React.useEffect(() => {
    window.document.documentElement.classList.toggle('dark', uiMode === 'dark');
    try {
      localStorage.setItem(STORAGE_APPEARANCE_KEY, uiMode);
    } catch {
      // ignore storage errors
    }
  }, [uiMode]);

  const handleResetAppearance = React.useCallback(() => {
    const wasCustomized = uiMode !== DEFAULT_UI_MODE;
    setUiMode(DEFAULT_UI_MODE);
    notify(
      wasCustomized
        ? 'Pengaturan tampilan dikembalikan ke tema default aplikasi.'
        : 'Tampilan sudah menggunakan tema default aplikasi.'
    );
  }, [uiMode, notify]);

  React.useEffect(() => {
    try {
      if (deck) {
        localStorage.setItem(STORAGE_DECK_KEY, JSON.stringify(deck));
      }
    } catch {
      // ignore quota errors
    }
  }, [deck]);

  React.useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(sanitizeConfig(config)));
    } catch {
      // ignore quota errors
    }
  }, [config]);

  React.useEffect(() => {
    if (presenterIndex === null || !deck) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPresenterIndex(null);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setPresenterIndex((curr) =>
          curr === null ? null : Math.min(deck.slides.length - 1, curr + 1)
        );
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPresenterIndex((curr) => (curr === null ? null : Math.max(0, curr - 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenterIndex, deck]);

  const handleDocumentReady = (doc: ExtractedDocument) => {
    setDocument(doc);
    setGenerateError(null);
    const sig = `${doc.sourceType}:${doc.fileName}:${doc.fileSizeBytes}`;
    let prevSig = '';
    try {
      prevSig = localStorage.getItem(STORAGE_DOC_SIG_KEY) ?? '';
    } catch {
      prevSig = '';
    }
    const isNewDocument = prevSig !== sig;
    try {
      localStorage.setItem(STORAGE_DOC_SIG_KEY, sig);
    } catch {
      // ignore quota errors
    }

    const detectedProgram = normalizeStudyProgram(doc.detectedProgram || '');
    const validCharts = filterValidCharts(doc.detectedCharts);
    const validChartIds = validCharts.map((c) => c.id);
    const validChartIdSet = new Set(validChartIds);

    const savedPref = loadSavedChartPref(sig);
    let initialChartSelected: string[];
    let initialChartOrder: string[];
    if (savedPref) {
      // Restore user's previous selection & order for this exact document
      const keptOrder = savedPref.order.filter((id) => validChartIdSet.has(id));
      const newIds = validChartIds.filter((id) => !keptOrder.includes(id));
      initialChartOrder = [...keptOrder, ...newIds];
      const keptSet = new Set(savedPref.selectedIds.filter((id) => validChartIdSet.has(id)));
      initialChartSelected = initialChartOrder.filter((id) => keptSet.has(id));
    } else {
      // Default on fresh document: all valid detected charts selected
      initialChartOrder = [...validChartIds];
      initialChartSelected = [...validChartIds];
      saveChartPref(sig, { selectedIds: initialChartSelected, order: initialChartOrder });
    }

    setConfig((prev) => {
      if (isNewDocument) {
        // Fresh extraction when replacing/uploading a new document; leave empty if not detected
        return sanitizeConfig({
          ...prev,
          presentationTitle: doc.detectedTitle || '',
          studentName: doc.detectedAuthor || '',
          nim: doc.detectedNim || '',
          studyProgram: detectedProgram,
          faculty: doc.detectedFaculty || '',
          institution: UMM_INSTITUTION_NAME,
          advisor1: doc.detectedAdvisor1 || '',
          advisor2: doc.detectedAdvisor2 || '',
          defenseYear: doc.detectedYear || '',
          chapterMode: 'auto',
          enabledChapters: ['bab1', 'bab2', 'bab3', 'bab4', 'bab5'],
          chapterSlideCounts: {},
          chapterMappingOverrides: {},
          selectedSectionIds: doc.sections.map((s) => s.id),
          selectedChartIds: initialChartSelected,
          chartOrder: initialChartOrder,
          chartSelectionConfigured: true,
        });
      }
      // Same document re-opened: preserve manual user edits & saved chart choices
      return sanitizeConfig({
        ...prev,
        presentationTitle: prev.presentationTitle.trim() ? prev.presentationTitle : doc.detectedTitle,
        studentName: prev.studentName.trim() ? prev.studentName : doc.detectedAuthor,
        nim: prev.nim.trim() ? prev.nim : doc.detectedNim,
        studyProgram: prev.studyProgram.trim()
          ? normalizeStudyProgram(prev.studyProgram)
          : detectedProgram,
        faculty: prev.faculty.trim() ? prev.faculty : doc.detectedFaculty,
        institution: UMM_INSTITUTION_NAME,
        advisor1: prev.advisor1.trim() ? prev.advisor1 : doc.detectedAdvisor1,
        advisor2: prev.advisor2.trim() ? prev.advisor2 : doc.detectedAdvisor2,
        defenseYear: prev.defenseYear.trim() ? prev.defenseYear : doc.detectedYear,
        selectedSectionIds: doc.sections.map((s) => s.id),
        selectedChartIds: initialChartSelected,
        chartOrder: initialChartOrder,
        chartSelectionConfigured: true,
      });
    });

    const effectiveTitle = isNewDocument
      ? doc.detectedTitle || ''
      : config.presentationTitle.trim() || doc.detectedTitle || '';
    const effectiveName = isNewDocument
      ? doc.detectedAuthor || ''
      : config.studentName.trim() || doc.detectedAuthor || '';
    const effectiveNim = isNewDocument
      ? doc.detectedNim || ''
      : config.nim.trim() || doc.detectedNim || '';
    const effectiveAdv1 = isNewDocument
      ? doc.detectedAdvisor1 || ''
      : config.advisor1.trim() || doc.detectedAdvisor1 || '';

    const isMandatoryComplete =
      effectiveTitle.trim() !== '' &&
      effectiveName.trim() !== '' &&
      effectiveNim.trim() !== '' &&
      effectiveAdv1.trim() !== '';

    if (!isMandatoryComplete) {
      notify(
        `Dokumen "${doc.fileName}" terbaca. Lengkapi kolom identitas wajib yang masih kosong pada bagian 1.`
      );
    } else {
      notify(`Dokumen "${doc.fileName}" berhasil dibaca (${doc.sections.length} bagian).`);
    }
  };

  const handleApplyDetectedIdentity = () => {
    if (!document) return;
    const patch: Partial<DeckConfig> = {
      presentationTitle: document.detectedTitle || '',
      studentName: document.detectedAuthor || '',
      nim: document.detectedNim || '',
      studyProgram: normalizeStudyProgram(document.detectedProgram || ''),
      faculty: document.detectedFaculty || '',
      institution: UMM_INSTITUTION_NAME,
      advisor1: document.detectedAdvisor1 || '',
      advisor2: document.detectedAdvisor2 || '',
      defenseYear: document.detectedYear || '',
    };
    setConfig((prev) => sanitizeConfig({ ...prev, ...patch }));
    setDeck((curr) =>
      curr
        ? {
            ...curr,
            config: sanitizeConfig({ ...curr.config, ...patch }),
            updatedAt: new Date().toISOString(),
          }
        : curr
    );
    notify('Identitas sidang diperbarui dari dokumen.');
  };

  const handleClearDocument = () => {
    setDocument(null);
    setGenerateError(null);
  };

  const handleChangeChartSelection = (nextSelectedIds: string[], nextOrder: string[]) => {
    if (document) {
      const sig = `${document.sourceType}:${document.fileName}:${document.fileSizeBytes}`;
      saveChartPref(sig, { selectedIds: nextSelectedIds, order: nextOrder });
    }
    setConfig((prev) =>
      sanitizeConfig({
        ...prev,
        selectedChartIds: nextSelectedIds,
        chartOrder: nextOrder,
        chartSelectionConfigured: true,
      })
    );
  };

  const handleChangeConfig = (patch: Partial<DeckConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      // Preserve live typing in studyProgram input without jarring cursor jump; normalize in sanitizeConfig on save/blur
      return {
        ...sanitizeConfig({ ...next, studyProgram: next.studyProgram }),
        studyProgram:
          patch.studyProgram !== undefined ? patch.studyProgram : normalizeStudyProgram(next.studyProgram),
      };
    });
    setDeck((curr) =>
      curr
        ? {
            ...curr,
            config: sanitizeConfig({
              ...curr.config,
              ...patch,
              studyProgram:
                patch.studyProgram !== undefined
                  ? normalizeStudyProgram(patch.studyProgram)
                  : curr.config.studyProgram,
            }),
            updatedAt: new Date().toISOString(),
          }
        : curr
    );
  };

  const handleGenerateDeck = async () => {
    if (!document || isGenerating) return;
    setIsGenerating(true);
    setGenerateError(null);
    setProgress({
      stage: 'preparing',
      progress: 5,
      message: 'Menghubungkan ke server analisis AI...',
    });

    try {
      const response = await fetch('/api/deck/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document,
          config: {
            ...config,
            institution: UMM_INSTITUTION_NAME,
            chartSelectionConfigured: true,
            selectedChartIds: config.selectedChartIds ?? [],
            chartOrder: config.chartOrder ?? [],
          },
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !response.body || !contentType.includes('text/event-stream')) {
        const errData = await parseJsonResponse<{ error?: string }>(
          response,
          'Gagal memulai pembuatan presentasi.'
        );
        throw new Error(errData.error || 'Gagal memulai pembuatan presentasi.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let finalDeck: PresentationDeck | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const evt = JSON.parse(jsonStr) as GenerationProgressEvent;
            setProgress(evt);
            if (evt.stage === 'error') {
              throw new Error(evt.error || evt.message || 'Gagal menyusun presentasi.');
            }
            if (evt.stage === 'done' && evt.deck) {
              finalDeck = evt.deck;
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && !/JSON/i.test(parseErr.message)) {
              throw parseErr;
            }
          }
        }
      }

      if (!finalDeck) {
        throw new Error('Hasil presentasi belum diterima dari server. Silakan coba lagi.');
      }

      const cleanFinalDeck: PresentationDeck = {
        ...finalDeck,
        config: sanitizeConfig(finalDeck.config),
      };
      setHistoryPast([]);
      setHistoryFuture([]);
      setDeck(cleanFinalDeck);
      setConfig(cleanFinalDeck.config);
      setStep('editor');
      const requestedCount = config.targetSlideCount || 15;
      const chartSlideCount = cleanFinalDeck.slides.filter((s) => Boolean(s.sourceChartId)).length;
      if (cleanFinalDeck.slides.length > requestedCount && chartSlideCount > 0) {
        notify(
          `Berhasil menyusun ${cleanFinalDeck.slides.length} slide (ditambah otomatis untuk memuat ${chartSlideCount} grafik terpilih tanpa berdesakan).`
        );
      } else {
        notify(`Berhasil menyusun ${cleanFinalDeck.slides.length} slide sidang UMM.`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kendala saat membuat presentasi.';
      setGenerateError(msg);
      notify(msg, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUpdateDeck = (nextSlides: SlideItem[], nextConfig?: DeckConfig) => {
    if (!deck) return;
    setHistoryPast((prev) => [...prev.slice(-24), deck]);
    setHistoryFuture([]);
    const updatedConfig = nextConfig ?? deck.config;
    setDeck({
      ...deck,
      slides: nextSlides,
      config: updatedConfig,
      updatedAt: new Date().toISOString(),
    });
    if (nextConfig) setConfig(nextConfig);
  };

  const handleUndo = () => {
    if (historyPast.length === 0 || !deck) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [deck, ...f]);
    setDeck(prev);
    setConfig(prev.config);
  };

  const handleRedo = () => {
    if (historyFuture.length === 0 || !deck) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p, deck]);
    setDeck(next);
    setConfig(next.config);
  };

  const handleQuickExportPptx = async () => {
    if (!deck) return;
    try {
      await exportDeckToPptx(deck);
      notify('File PowerPoint (.pptx) berhasil diunduh.');
    } catch {
      notify('Gagal mengekspor PPTX.', 'error');
    }
  };

  const navItems: { id: AppStep; label: string; enabled: boolean }[] = [
    { id: 'upload', label: 'Dokumen', enabled: true },
    { id: 'editor', label: 'Preview & Edit', enabled: Boolean(deck) },
    { id: 'export', label: 'Periksa & Unduh', enabled: Boolean(deck) },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 transition-colors sm:gap-6 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setStep('upload')}
          className="shrink-0 whitespace-nowrap text-lg font-bold tracking-tight text-[#1E2A6E] dark:text-slate-100"
        >
          SidangDeck
        </button>

        <nav className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => {
            const active = step === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!item.enabled}
                onClick={() => setStep(item.id)}
                className={`shrink-0 whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                  active
                    ? 'border-[#9E2A2B] text-slate-900 dark:text-white'
                    : item.enabled
                    ? 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white'
                    : 'cursor-not-allowed border-transparent text-slate-300 dark:text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <AppearanceControls
            mode={uiMode}
            onChangeMode={setUiMode}
            onResetAppearance={handleResetAppearance}
          />
          {deck ? (
            <button
              type="button"
              onClick={() => void handleQuickExportPptx()}
              className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-[#9E2A2B] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#822223] sm:px-4"
            >
              Download PPTX
            </button>
          ) : (
            <button
              type="button"
              disabled={!document || isGenerating}
              onClick={() => (document ? void handleGenerateDeck() : setStep('upload'))}
              className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-[#9E2A2B] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#822223] disabled:bg-slate-300 sm:px-4 dark:disabled:bg-slate-700"
            >
              {isGenerating ? 'Memproses...' : 'Buat PPT'}
            </button>
          )}
        </div>
      </header>

      {/* Mobile compact nav strip */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 md:hidden">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={!item.enabled}
            onClick={() => setStep(item.id)}
            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium ${
              step === item.id
                ? 'bg-[#9E2A2B] text-white'
                : item.enabled
                ? 'bg-slate-100 text-slate-700'
                : 'text-slate-300 dark:text-slate-600'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Views */}
      {step === 'upload' && (
        <StepUpload
          document={document}
          config={config}
          onChangeConfig={handleChangeConfig}
          onChangeChartSelection={handleChangeChartSelection}
          onApplyDetectedIdentity={handleApplyDetectedIdentity}
          onDocumentReady={handleDocumentReady}
          onClearDocument={handleClearDocument}
          onGenerate={() => void handleGenerateDeck()}
          isGenerating={isGenerating}
          progress={progress}
          generateError={generateError}
        />
      )}

      {step === 'editor' && deck && (
        <StepEditor
          deck={deck}
          document={document}
          canUndo={historyPast.length > 0}
          canRedo={historyFuture.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onUpdateDeck={handleUpdateDeck}
          onGoToExport={() => setStep('export')}
          onOpenPresenter={(idx) => setPresenterIndex(idx)}
          onNotify={notify}
        />
      )}

      {step === 'export' && deck && (
        <StepExport
          deck={deck}
          onBackToEditor={() => setStep('editor')}
          onRegenerateAll={() => {
            if (document) {
              setStep('upload');
              void handleGenerateDeck();
            } else {
              notify('Unggah ulang dokumen sumber untuk membuat versi baru.', 'error');
              setStep('upload');
            }
          }}
          onOpenPresenter={(idx) => setPresenterIndex(idx)}
          onNotify={notify}
        />
      )}

      {/* Fullscreen Presentation Preview Mode */}
      {presenterIndex !== null && deck && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 p-4 md:p-8">
          <div className="mb-3 flex items-center justify-between text-slate-300">
            <span className="truncate text-sm font-medium">{deck.config.presentationTitle}</span>
            <button
              type="button"
              onClick={() => setPresenterIndex(null)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
              Tutup (Esc)
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div className="w-full max-w-6xl overflow-hidden rounded-lg shadow-2xl">
              <SlideCanvas
                slide={deck.slides[presenterIndex]}
                config={deck.config}
                index1Based={presenterIndex + 1}
                totalSlides={deck.slides.length}
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-center gap-6 text-slate-200">
            <button
              type="button"
              disabled={presenterIndex === 0}
              onClick={() => setPresenterIndex(Math.max(0, presenterIndex - 1))}
              className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-4 text-xs font-medium hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Sebelumnya
            </button>
            <span className="font-mono text-sm font-semibold tabular-nums">
              {String(presenterIndex + 1).padStart(2, '0')} /{' '}
              {String(deck.slides.length).padStart(2, '0')}
            </span>
            <button
              type="button"
              disabled={presenterIndex === deck.slides.length - 1}
              onClick={() =>
                setPresenterIndex(Math.min(deck.slides.length - 1, presenterIndex + 1))
              }
              className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-4 text-xs font-medium hover:bg-slate-800 disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-xs font-medium shadow-lg ${
            notice.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-slate-200 bg-slate-900 text-white'
          }`}
        >
          {notice.msg}
        </div>
      )}
    </div>
  );
}
