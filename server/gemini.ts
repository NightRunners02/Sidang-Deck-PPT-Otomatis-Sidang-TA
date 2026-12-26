import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import type {
  ChapterKey,
  ChartCategory,
  ChartTargetPlacement,
  DeckConfig,
  DetectedChartCandidate,
  DocumentChapterDigest,
  ExtractedDocument,
  FontOption,
  LayoutStyle,
  PresentationDeck,
  SlideItem,
  SlideLayoutVariant,
  SlideSectionKey,
  SlideVisual,
  ThemeId,
} from '../src/types.ts';
import {
  CHAPTER_META,
  CHAPTER_ORDER,
  assignChapterRolesToSections,
  buildChapterDigestsFromDocument,
  computeChapterSlideAllocation,
  slideSectionKeyToChapter,
} from '../src/lib/chapterUtils.ts';
import {
  CHART_PLACEMENT_LABELS,
  extractChartsFromDocumentTables,
  filterValidCharts,
  getOrderedSelectedCharts,
} from '../src/lib/chartUtils.ts';
import {
  normalizeProgramWordInText,
  normalizeStudyProgram,
} from '../src/lib/textNormalize.ts';

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum tersedia di server. Periksa panel Settings > Secrets.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

const SLIDE_SCHEMA = {
  type: 'object',
  properties: {
    sectionKey: {
      type: 'string',
      description:
        'One of: cover, identity, background, problem_identification, problem_formulation, objectives, benefits, scope, theory, prior_research, methodology, stages, dataset, algorithm, implementation, results, evaluation, analysis, conclusion, recommendations, closing, custom',
    },
    title: { type: 'string' },
    subtitle: { type: 'string' },
    kicker: { type: 'string' },
    layoutVariant: {
      type: 'string',
      description:
        'One of: cover, identity, bullets, two-column, visual-right, visual-full, stats-bullets, closing',
    },
    bullets: { type: 'array', items: { type: 'string' } },
    secondaryBullets: { type: 'array', items: { type: 'string' } },
    summaryNote: { type: 'string' },
    speakerNotes: { type: 'string' },
    visualKind: {
      type: 'string',
      description: 'One of: none, flow, architecture, table, chart, matrix, stats',
    },
    visualTitle: { type: 'string' },
    visualCaption: { type: 'string' },
    flowSteps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          detail: { type: 'string' },
        },
        required: ['title'],
      },
    },
    architectureLayers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          items: { type: 'array', items: { type: 'string' } },
        },
        required: ['name', 'items'],
      },
    },
    tableHeaders: { type: 'array', items: { type: 'string' } },
    tableRows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
    chartType: { type: 'string', description: 'bar, line, or pie' },
    chartLabels: { type: 'array', items: { type: 'string' } },
    chartSeries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          values: { type: 'array', items: { type: 'number' } },
        },
        required: ['name', 'values'],
      },
    },
    chartUnit: { type: 'string' },
    matrixLabels: { type: 'array', items: { type: 'string' } },
    matrixValues: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
    statItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          value: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['label', 'value'],
      },
    },
  },
  required: ['sectionKey', 'title', 'layoutVariant', 'bullets', 'visualKind'],
};

const DECK_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    designChoice: {
      type: 'object',
      properties: {
        themeId: {
          type: 'string',
          description:
            'Choose best UMM academic palette matching thesis field: umm-crimson-classic, umm-indigo-academic, umm-slate-engineering, umm-emerald-science, or umm-charcoal-minimal',
        },
        fontFamily: {
          type: 'string',
          description: 'One of: Source Serif 4, Plus Jakarta Sans, Calibri, Georgia',
        },
        layoutStyle: {
          type: 'string',
          description: 'One of: classic-academic, modern-asymmetric, minimal-structured, data-focused',
        },
        rationale: {
          type: 'string',
          description: '1 short Indonesian sentence explaining why this design suits the research field.',
        },
      },
      required: ['themeId', 'fontFamily', 'layoutStyle', 'rationale'],
    },
    slides: {
      type: 'array',
      items: SLIDE_SCHEMA,
    },
  },
  required: ['designChoice', 'slides'],
};

const VALID_AUTO_THEMES = new Set<ThemeId>([
  'umm-crimson-classic',
  'umm-indigo-academic',
  'umm-slate-engineering',
  'umm-emerald-science',
  'umm-charcoal-minimal',
]);

const VALID_FONTS = new Set<FontOption>([
  'Plus Jakarta Sans',
  'Source Serif 4',
  'Calibri',
  'Georgia',
  'Arial',
  'Times New Roman',
]);

const VALID_LAYOUT_STYLES = new Set<LayoutStyle>([
  'classic-academic',
  'modern-asymmetric',
  'minimal-structured',
  'data-focused',
]);

const VALID_SECTION_KEYS = new Set<SlideSectionKey>([
  'cover',
  'identity',
  'background',
  'problem_identification',
  'problem_formulation',
  'objectives',
  'benefits',
  'scope',
  'theory',
  'prior_research',
  'methodology',
  'stages',
  'dataset',
  'algorithm',
  'implementation',
  'results',
  'evaluation',
  'analysis',
  'conclusion',
  'recommendations',
  'closing',
  'custom',
]);

const VALID_LAYOUTS = new Set<SlideLayoutVariant>([
  'cover',
  'identity',
  'bullets',
  'two-column',
  'visual-right',
  'visual-full',
  'stats-bullets',
  'closing',
]);

interface RawSlideJson {
  sectionKey?: string;
  title?: string;
  subtitle?: string;
  kicker?: string;
  layoutVariant?: string;
  bullets?: string[];
  secondaryBullets?: string[];
  summaryNote?: string;
  speakerNotes?: string;
  visualKind?: string;
  visualTitle?: string;
  visualCaption?: string;
  flowSteps?: { title: string; detail?: string }[];
  architectureLayers?: { name: string; items: string[] }[];
  tableHeaders?: string[];
  tableRows?: string[][];
  chartType?: string;
  chartLabels?: string[];
  chartSeries?: { name: string; values: number[] }[];
  chartUnit?: string;
  matrixLabels?: string[];
  matrixValues?: number[][];
  statItems?: { label: string; value: string; note?: string }[];
}

function normalizeVisual(raw: RawSlideJson): SlideVisual {
  const kind = raw.visualKind ?? 'none';

  if (kind === 'flow' && Array.isArray(raw.flowSteps) && raw.flowSteps.length >= 2) {
    return {
      kind: 'flow',
      title: raw.visualTitle ? normalizeProgramWordInText(String(raw.visualTitle)) : undefined,
      steps: raw.flowSteps.slice(0, 8).map((s) => ({
        title: normalizeProgramWordInText(String(s.title ?? '')).slice(0, 60),
        detail: s.detail ? normalizeProgramWordInText(String(s.detail)).slice(0, 125) : undefined,
      })),
    };
  }

  if (
    kind === 'architecture' &&
    Array.isArray(raw.architectureLayers) &&
    raw.architectureLayers.length >= 2
  ) {
    return {
      kind: 'architecture',
      title: raw.visualTitle,
      layers: raw.architectureLayers.slice(0, 5).map((l) => ({
        name: String(l.name ?? '').slice(0, 50),
        items: (Array.isArray(l.items) ? l.items : []).slice(0, 6).map((i) => String(i).slice(0, 48)),
      })),
    };
  }

  if (
    kind === 'table' &&
    Array.isArray(raw.tableHeaders) &&
    raw.tableHeaders.length >= 2 &&
    Array.isArray(raw.tableRows) &&
    raw.tableRows.length >= 1
  ) {
    const colCount = Math.min(raw.tableHeaders.length, 6);
    const headers = raw.tableHeaders.slice(0, colCount).map((h) => String(h).slice(0, 48));
    const rows = raw.tableRows.slice(0, 8).map((row) => {
      const cells = Array.isArray(row) ? row : [];
      return Array.from({ length: colCount }, (_, i) => String(cells[i] ?? '').slice(0, 95));
    });
    return {
      kind: 'table',
      title: raw.visualTitle,
      headers,
      rows,
      caption: raw.visualCaption,
    };
  }

  if (
    kind === 'chart' &&
    Array.isArray(raw.chartLabels) &&
    raw.chartLabels.length >= 2 &&
    Array.isArray(raw.chartSeries) &&
    raw.chartSeries.length >= 1
  ) {
    const labels = raw.chartLabels.slice(0, 10).map((l) => String(l).slice(0, 32));
    const series = raw.chartSeries
      .slice(0, 4)
      .map((s) => ({
        name: String(s.name ?? 'Data').slice(0, 32),
        values: labels.map((_, i) => {
          const val = Number(s.values?.[i]);
          return Number.isFinite(val) ? val : 0;
        }),
      }))
      .filter((s) => s.values.some((v) => v !== 0));

    if (series.length > 0) {
      const cType = raw.chartType === 'line' || raw.chartType === 'pie' ? raw.chartType : 'bar';
      return {
        kind: 'chart',
        chartType: cType,
        title: raw.visualTitle || raw.title || 'Grafik Data',
        labels,
        series,
        unit: raw.chartUnit,
        caption: raw.visualCaption,
      };
    }
  }

  if (
    kind === 'matrix' &&
    Array.isArray(raw.matrixLabels) &&
    raw.matrixLabels.length >= 2 &&
    Array.isArray(raw.matrixValues) &&
    raw.matrixValues.length >= 2
  ) {
    const size = Math.min(raw.matrixLabels.length, raw.matrixValues.length, 5);
    const labels = raw.matrixLabels.slice(0, size).map((l) => String(l).slice(0, 22));
    const values = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => {
        const n = Number(raw.matrixValues?.[r]?.[c]);
        return Number.isFinite(n) ? n : 0;
      })
    );
    return {
      kind: 'matrix',
      title: raw.visualTitle || 'Confusion Matrix',
      labels,
      values,
      caption: raw.visualCaption,
    };
  }

  if (kind === 'stats' && Array.isArray(raw.statItems) && raw.statItems.length >= 2) {
    return {
      kind: 'stats',
      title: raw.visualTitle,
      items: raw.statItems.slice(0, 4).map((it) => ({
        label: String(it.label ?? '').slice(0, 48),
        value: String(it.value ?? '').slice(0, 28),
        note: it.note ? String(it.note).slice(0, 65) : undefined,
      })),
    };
  }

  return { kind: 'none' };
}

function normalizeSlide(raw: RawSlideJson, index: number): SlideItem {
  const sectionKey = VALID_SECTION_KEYS.has(raw.sectionKey as SlideSectionKey)
    ? (raw.sectionKey as SlideSectionKey)
    : 'custom';
  const visual = normalizeVisual(raw);
  let layoutVariant = VALID_LAYOUTS.has(raw.layoutVariant as SlideLayoutVariant)
    ? (raw.layoutVariant as SlideLayoutVariant)
    : 'bullets';

  if (visual.kind === 'flow' && (sectionKey === 'methodology' || sectionKey === 'stages')) {
    layoutVariant = 'visual-full';
  } else if (visual.kind !== 'none' && (layoutVariant === 'bullets' || layoutVariant === 'two-column')) {
    layoutVariant = visual.kind === 'stats' ? 'stats-bullets' : 'visual-right';
  }
  if (visual.kind === 'none' && (layoutVariant === 'visual-right' || layoutVariant === 'visual-full')) {
    layoutVariant = 'bullets';
  }

  const isHorizontalTimeline =
    visual.kind === 'flow' && (sectionKey === 'methodology' || sectionKey === 'stages');

  return {
    id: `slide-${crypto.randomUUID().slice(0, 8)}-${index}`,
    sectionKey,
    title: normalizeProgramWordInText(String(raw.title || `Slide ${index + 1}`)).slice(0, 120),
    subtitle: raw.subtitle ? normalizeProgramWordInText(String(raw.subtitle)).slice(0, 180) : undefined,
    kicker: raw.kicker ? normalizeProgramWordInText(String(raw.kicker)).slice(0, 60) : undefined,
    layoutVariant,
    bullets: isHorizontalTimeline
      ? []
      : (Array.isArray(raw.bullets) ? raw.bullets : [])
          .map((b) => normalizeProgramWordInText(String(b).trim()))
          .filter(Boolean)
          .slice(0, 7),
    secondaryBullets: Array.isArray(raw.secondaryBullets)
      ? raw.secondaryBullets
          .map((b) => normalizeProgramWordInText(String(b).trim()))
          .filter(Boolean)
          .slice(0, 6)
      : undefined,
    summaryNote: raw.summaryNote
      ? normalizeProgramWordInText(String(raw.summaryNote)).slice(0, 220)
      : undefined,
    speakerNotes: raw.speakerNotes
      ? normalizeProgramWordInText(String(raw.speakerNotes)).slice(0, 800)
      : undefined,
    visual,
  };
}

type SupportedGeminiModel = 'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen';

const modelCooldownUntil = new Map<SupportedGeminiModel, number>();

function extractErrorText(err: unknown): string {
  if (err instanceof Error) {
    const anyErr = err as Error & { body?: unknown; status?: unknown };
    const extra = anyErr.body ? ` ${typeof anyErr.body === 'string' ? anyErr.body : JSON.stringify(anyErr.body)}` : '';
    return `${anyErr.status ?? ''} ${err.message}${extra}`;
  }
  return String(err);
}

function isRateLimitError(err: unknown): boolean {
  return /429|RateLimitError|too_many_requests|RESOURCE_EXHAUSTED|rate limit/i.test(extractErrorText(err));
}

function isDailyQuotaError(err: unknown): boolean {
  return /per day|daily|requests per day/i.test(extractErrorText(err));
}

function resolveThinkingLevel(
  model: SupportedGeminiModel,
  desired: 'minimal' | 'low' | 'medium'
): 'minimal' | 'low' | 'medium' {
  if (model === 'gemini-3.5-flash-lite') return 'minimal';
  if (model === 'gemini-4-hydrogen') return desired === 'minimal' ? 'low' : desired;
  return desired;
}

async function callGeminiWithFallback<T>(
  models: SupportedGeminiModel[],
  fn: (model: SupportedGeminiModel) => Promise<T>,
  retriesPerModel = 1
): Promise<T> {
  const now = Date.now();
  const ready = models.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const cooled = models
    .filter((m) => (modelCooldownUntil.get(m) ?? 0) > now)
    .sort((a, b) => (modelCooldownUntil.get(a) ?? 0) - (modelCooldownUntil.get(b) ?? 0));
  const orderedModels = ready.length > 0 ? [...ready, ...cooled] : cooled;

  let lastErr: unknown;
  for (const model of orderedModels) {
    for (let attempt = 0; attempt <= retriesPerModel; attempt++) {
      try {
        return await fn(model);
      } catch (err: unknown) {
        lastErr = err;
        if (isRateLimitError(err)) {
          const cooldownMs = isDailyQuotaError(err) ? 15 * 60_000 : 60_000;
          modelCooldownUntil.set(model, Date.now() + cooldownMs);
          console.warn(`[gemini] ${model} rate-limited, failing over to next model`);
          break; // Immediately fail over to the next model without wasting retries
        }
        const msg = extractErrorText(err);
        const isTransient = /503|500|timeout|network|ECONNRESET/i.test(msg);
        if (!isTransient || attempt === retriesPerModel) break;
        await new Promise((res) => setTimeout(res, 900 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr;
}

function buildSelectedContent(doc: ExtractedDocument, config: DeckConfig): string {
  const selectedIds = new Set(config.selectedSectionIds);
  const allSelected =
    selectedIds.size === 0 || selectedIds.size >= doc.sections.length;
  const roledSections = assignChapterRolesToSections(
    doc.sections,
    config.chapterMappingOverrides
  );
  const chosenSections = allSelected
    ? roledSections
    : roledSections.filter((s) => selectedIds.has(s.id));

  // Keep Daftar Pustaka / Lampiran / Daftar Isi at the end so BAB I-V always stay within prompt priority
  const isBackOrToc = (heading: string) =>
    /^(daftar\s+(isi|tabel|gambar|pustaka)|referensi|lampiran|kata\s+pengantar)\b/i.test(
      heading.trim()
    );
  const primarySections = chosenSections.filter((s) => !isBackOrToc(s.heading));
  const secondarySections = chosenSections.filter((s) => isBackOrToc(s.heading));
  const orderedSections =
    primarySections.length > 0 ? [...primarySections, ...secondarySections] : chosenSections;

  const sectionText = orderedSections
    .map((s) => `\n=== ${s.heading}${s.pageEstimate ? ` (Hal. ~${s.pageEstimate})` : ''} ===\n${s.fullText}`)
    .join('\n');

  const structuredTables = doc.tables
    .filter((t) => t.headers.length > 0 && t.rows.length > 0)
    .map((t) => {
      const head = t.headers.join(' | ');
      const body = t.rows.slice(0, 12).map((r) => r.join(' | ')).join('\n');
      return `\n[TABEL DOKUMEN: ${t.title}]\n${head}\n${body}`;
    })
    .join('\n');

  const figureRefs = doc.figures
    .slice(0, 20)
    .map((f) => `- ${f.label}: ${f.caption}`)
    .join('\n');

  const baseBody =
    allSelected && sectionText.trim().length < doc.fullText.trim().length * 0.65
      ? `${sectionText}\n\n=== TEKS LENGKAP DOKUMEN ===\n${doc.fullText}`
      : sectionText;

  return [
    `NAMA DOKUMEN: ${doc.fileName}`,
    `JUMLAH HALAMAN: ${doc.pageCount} | JUMLAH KATA: ${doc.wordCount}`,
    baseBody,
    structuredTables ? `\n--- TABEL TERSTRUKTUR DARI DOKUMEN ---\n${structuredTables}` : '',
    figureRefs ? `\n--- DAFTAR GAMBAR YANG DIRUJUK ---\n${figureRefs}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function prepareChapterAwareSource(
  ai: GoogleGenAI,
  doc: ExtractedDocument,
  config: DeckConfig,
  enabledChapters: ChapterKey[],
  onProgress: (message: string, progress: number) => void
): Promise<{
  analysisSource: string;
  chapterTexts: Record<ChapterKey, string>;
  detectedEnabledChapters: ChapterKey[];
}> {
  const roledSections = assignChapterRolesToSections(
    doc.sections,
    config.chapterMappingOverrides
  );
  const selectedSet = new Set(config.selectedSectionIds);
  const useAllSections = selectedSet.size === 0 || selectedSet.size >= roledSections.length;
  const activeSections = useAllSections
    ? roledSections
    : roledSections.filter((s) => selectedSet.has(s.id));

  const chapterTexts: Record<ChapterKey, string> = {
    bab1: '',
    bab2: '',
    bab3: '',
    bab4: '',
    bab5: '',
  };

  for (const key of CHAPTER_ORDER) {
    const secs = activeSections.filter((s) => s.chapterGroup === key);
    chapterTexts[key] = secs
      .map((s) => `[${s.heading}${s.pageEstimate ? ` | Hal. ~${s.pageEstimate}` : ''}]\n${s.fullText}`)
      .join('\n\n')
      .trim();
  }

  const enabledSet = new Set(enabledChapters);
  const detectedEnabledChapters = CHAPTER_ORDER.filter(
    (key) => enabledSet.has(key) && chapterTexts[key].length >= 40
  );

  // If no canonical chapters were segmented at all, fall back to whole-document compression
  if (detectedEnabledChapters.length === 0) {
    const rawCombined = buildSelectedContent(doc, config);
    let analysisSource = rawCombined;
    if (rawCombined.length > 72000) {
      const chunks = chunkText(rawCombined, 28000).slice(0, 10);
      onProgress(`Dokumen panjang terdeteksi (${chunks.length} bagian). Memproses seluruh isi bertahap...`, 16);
      analysisSource = await compressChunks(ai, chunks, config.language, onProgress);
    }
    return { analysisSource, chapterTexts, detectedEnabledChapters };
  }

  const frontAbstrak = activeSections
    .filter((s) => s.chapterGroup === 'front' && /abstrak|abstract|ringkasan/i.test(s.heading))
    .map((s) => `[${s.heading}]\n${s.fullText}`)
    .join('\n\n')
    .slice(0, 3500);

  const structuredTables = doc.tables
    .filter((t) => t.headers.length > 0 && t.rows.length > 0)
    .map((t) => {
      const head = t.headers.join(' | ');
      const body = t.rows.slice(0, 12).map((r) => r.join(' | ')).join('\n');
      return `[TABEL DOKUMEN: ${t.title}]\n${head}\n${body}`;
    })
    .join('\n\n')
    .slice(0, 9000);

  const figureRefs = doc.figures
    .slice(0, 20)
    .map((f) => `- ${f.label}: ${f.caption}`)
    .join('\n');

  const totalChapterChars = detectedEnabledChapters.reduce(
    (sum, key) => sum + chapterTexts[key].length,
    0
  );

  const perChapterBudget = Math.max(
    11000,
    Math.floor(72000 / Math.max(1, detectedEnabledChapters.length))
  );

  const formattedChapters: string[] = [];
  if (totalChapterChars <= 72000) {
    for (const key of detectedEnabledChapters) {
      formattedChapters.push(
        `\n==================== ${CHAPTER_META[key].label.toUpperCase()} ====================\n${chapterTexts[key]}`
      );
    }
  } else {
    onProgress(
      `Menyiapkan ringkasan proporsional untuk ${detectedEnabledChapters.length} bab agar tidak ada bab yang terpotong...`,
      16
    );
    for (let i = 0; i < detectedEnabledChapters.length; i++) {
      const key = detectedEnabledChapters[i];
      const rawCh = chapterTexts[key];
      onProgress(
        `Memproses ${CHAPTER_META[key].label} (${i + 1}/${detectedEnabledChapters.length})...`,
        18 + Math.round(((i + 1) / detectedEnabledChapters.length) * 28)
      );
      if (rawCh.length <= perChapterBudget + 1500) {
        formattedChapters.push(
          `\n==================== ${CHAPTER_META[key].label.toUpperCase()} ====================\n${rawCh.slice(0, perChapterBudget + 1500)}`
        );
      } else {
        const subChunks = chunkText(rawCh.slice(0, 56000), 28000);
        const condensed = await compressChunks(
          ai,
          subChunks,
          config.language,
          () => {}
        );
        formattedChapters.push(
          `\n==================== ${CHAPTER_META[key].label.toUpperCase()} (TERKONDENSASI) ====================\n${condensed.slice(0, perChapterBudget)}`
        );
      }
    }
  }

  const analysisSource = [
    `NAMA DOKUMEN: ${doc.fileName} | HALAMAN: ${doc.pageCount} | KATA: ${doc.wordCount}`,
    frontAbstrak ? `--- ABSTRAK / RINGKASAN ---\n${frontAbstrak}` : '',
    ...formattedChapters,
    structuredTables ? `\n--- TABEL TERSTRUKTUR DARI DOKUMEN ---\n${structuredTables}` : '',
    figureRefs ? `\n--- DAFTAR GAMBAR YANG DIRUJUK ---\n${figureRefs}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return { analysisSource, chapterTexts, detectedEnabledChapters };
}

function extractClosingChapterText(doc: ExtractedDocument): string {
  const matching = doc.sections.filter((s) =>
    /kesimpulan|penutup|saran|conclusion|recommendation|bab\s*(v|5|vi|6)\b/i.test(s.heading)
  );
  if (matching.length > 0) {
    return matching
      .map((s) => `=== ${s.heading} ===\n${s.fullText}`)
      .join('\n\n')
      .slice(0, 14000);
  }
  // Fallback: last 10,000 characters of document usually hold Kesimpulan & Saran
  return doc.fullText.slice(-10000);
}

function chunkText(text: string, maxChunkSize = 28000): string[] {
  if (text.length <= maxChunkSize) return [text];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + maxChunkSize);
    if (end < text.length) {
      const lastNewline = text.lastIndexOf('\n', end);
      if (lastNewline > cursor + maxChunkSize * 0.6) {
        end = lastNewline;
      }
    }
    chunks.push(text.slice(cursor, end));
    cursor = end;
  }
  return chunks;
}

async function compressChunks(
  ai: GoogleGenAI,
  chunks: string[],
  language: 'id' | 'en',
  onProgress: (message: string, progress: number) => void
): Promise<string> {
  const summaries: string[] = [];
  const total = chunks.length;

  for (let i = 0; i < total; i++) {
    onProgress(
      `Merangkum bagian dokumen ${i + 1} dari ${total} tanpa mengubah angka dan fakta...`,
      15 + Math.round(((i + 1) / total) * 30)
    );

    const interaction = await callGeminiWithFallback(
      ['gemini-3.5-flash-lite', 'gemini-helium'],
      (model) =>
        ai.interactions.create({
          model,
          input: `Ekstrak SELURUH fakta, substansi, poin penelitian, metodologi, algoritma, rumus, dataset, referensi penelitian terdahulu, hasil pengujian, tabel angka, nilai akurasi/loss/metrik evaluasi, confusion matrix, SELURUH POIN KESIMPULAN, dan SELURUH POIN SARAN dari potongan dokumen Tugas Akhir berikut.\n\nATURAN KERAS:\n- PERTAHANKAN semua angka, persentase, nama metode, jumlah data, tahun, dan penulis persis sesuai teks sumber.\n- JANGAN menghapus atau meringkas bagian Kesimpulan dan Saran secara berlebihan.\n- JANGAN mengarang fakta atau angka yang tidak ada.\n- Bahasa ringkasan: ${language === 'en' ? 'English (academic)' : 'Bahasa Indonesia (akademik)'}.\n- Potongan ${i + 1}/${total}:\n\n${chunks[i]}`,
          system_instruction:
            'Anda adalah analis akademik presisi tinggi. Ekstrak fakta, angka, kesimpulan, dan saran secara akurat tanpa halusinasi.',
          generation_config: { thinking_level: resolveThinkingLevel(model, 'low') },
          store: false,
        })
    );

    const txt = interaction.output_text?.trim();
    if (txt) summaries.push(`--- RINGKASAN BAGIAN ${i + 1}/${total} ---\n${txt}`);
  }

  return summaries.join('\n\n');
}

async function ensureMandatoryClosingSection(
  ai: GoogleGenAI,
  doc: ExtractedDocument,
  config: DeckConfig,
  needConclusion: boolean,
  needRecommendations: boolean
): Promise<SlideItem[]> {
  if (!needConclusion && !needRecommendations) return [];
  const excerpt = extractClosingChapterText(doc);
  const targets = [
    needConclusion ? 'Kesimpulan (sectionKey="conclusion")' : '',
    needRecommendations ? 'Saran (sectionKey="recommendations")' : '',
  ]
    .filter(Boolean)
    .join(' dan ');

  const interaction = await callGeminiWithFallback(
    ['gemini-3.5-flash-lite', 'gemini-helium'],
    (model) =>
      ai.interactions.create({
        model,
        input: `Buat slide khusus yang WAJIB ADA untuk: ${targets}.\n\nATURAN:\n- Ambil langsung dari teks Kesimpulan dan Saran di dokumen Tugas Akhir berikut.\n- Setiap bagian WAJIB menjadi slide terpisah (jangan menggabungkan Kesimpulan dan Saran dalam satu slide).\n- Gunakan bahasa ${config.language === 'en' ? 'English akademik' : 'Bahasa Indonesia akademik'} yang ringkas dan jelas.\n- Jangan mengarang hasil, angka, atau saran yang bertentangan dengan dokumen.\n\nTEKS SUMBER BAB PENUTUP:\n${excerpt}`,
        system_instruction:
          'Anda membuat slide Kesimpulan dan/atau Saran sidang Tugas Akhir UMM yang akurat dalam format JSON.',
        generation_config: { thinking_level: resolveThinkingLevel(model, 'low') },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              slides: { type: 'array', items: SLIDE_SCHEMA },
            },
            required: ['slides'],
          },
        },
        store: false,
      })
  );

  try {
    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as { slides?: RawSlideJson[] };
    return (parsed.slides ?? []).map((s, idx) => normalizeSlide(s, 90 + idx));
  } catch {
    return [];
  }
}

async function generateMissingChapterSlides(
  ai: GoogleGenAI,
  chapterKey: ChapterKey,
  chapterText: string,
  desiredCount: number,
  config: DeckConfig
): Promise<SlideItem[]> {
  if (!chapterText || chapterText.trim().length < 30) return [];
  const meta = CHAPTER_META[chapterKey];
  const count = Math.max(1, Math.min(5, desiredCount || meta.minSlides));

  const guidanceByChapter: Record<ChapterKey, string> = {
    bab1: 'Rangkum Latar Belakang (masalah utama & urgensi), Identifikasi/Rumusan Masalah, Tujuan Penelitian, Manfaat Penelitian, serta Batasan Masalah jika tercantum. Gunakan sectionKey: "background", "problem_formulation", "objectives", "scope".',
    bab2: 'Rangkum Penelitian Terdahulu (tabel perbandingan bila ada minimal 2 referensi), Landasan Teori, Konsep/Metode Utama, serta Kerangka Pemikiran. Gunakan sectionKey: "prior_research", "theory".',
    bab3: 'Rangkum Jenis/Pendekatan, Objek/Subjek, Pengumpulan Data, Tahapan Penelitian (wajib sertakan 1 slide visualKind="flow" horizontal), Metode/Algoritma, Rumus penting jika ada, serta Teknik Pengujian & Evaluasi. Gunakan sectionKey: "methodology", "dataset", "algorithm".',
    bab4: 'Rangkum Implementasi, Pengolahan Data, Hasil Pengujian, Analisis, Evaluasi Metode/Model, dan Pembahasan menggunakan angka & fakta asli dokumen saja. Gunakan sectionKey: "implementation", "results", "evaluation", "analysis".',
    bab5: 'Rangkum Kesimpulan (menjawab rumusan masalah & sesuai BAB IV) dalam slide terpisah dari Saran & Pengembangan Penelitian Selanjutnya. Gunakan sectionKey: "conclusion" dan "recommendations".',
  };

  try {
    const interaction = await callGeminiWithFallback(
      ['gemini-3.5-flash-lite', 'gemini-helium'],
      (model) =>
        ai.interactions.create({
          model,
          input: `Buat TEPAT ${count} slide khusus untuk **${meta.label}** presentasi sidang TA Universitas Muhammadiyah Malang (UMM).

KETENTUAN WAJIB:
- Setiap slide wajib memakai kicker: "${meta.kicker}".
- ${guidanceByChapter[chapterKey]}
- Gunakan poin presentasi akademik yang ringkas (3-5 bullet pendek per slide), jangan menyalin paragraf panjang, jangan mengarang angka/fakta.
- Bahasa: ${config.language === 'en' ? 'English akademik' : 'Bahasa Indonesia akademik'}.

TEKS SUMBER ${meta.label}:
${chapterText.slice(0, 18000)}`,
          system_instruction:
            'Anda menyusun slide khusus satu bab sidang Tugas Akhir UMM yang akurat dari teks asli bab tersebut dalam format JSON.',
          generation_config: { thinking_level: resolveThinkingLevel(model, 'low') },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: { slides: { type: 'array', items: SLIDE_SCHEMA } },
              required: ['slides'],
            },
          },
          store: false,
        })
    );

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as { slides?: RawSlideJson[] };
    return (parsed.slides ?? [])
      .map((s, idx) => {
        const normalized = normalizeSlide(s, 70 + idx);
        return {
          ...normalized,
          kicker: normalized.kicker && /BAB\s+[IVX0-9]+/i.test(normalized.kicker) ? normalized.kicker : meta.kicker,
        };
      })
      .filter((s) => s.bullets.length > 0 || s.visual.kind !== 'none')
      .slice(0, count);
  } catch (err) {
    console.warn(`[chapter-recovery] ${chapterKey} failed:`, err instanceof Error ? err.message : err);
    return [];
  }
}

export async function generateThesisDeck(
  doc: ExtractedDocument,
  config: DeckConfig,
  onProgress: (
    message: string,
    progress: number,
    stage: 'preparing' | 'chunking' | 'designing' | 'structuring' | 'visualizing' | 'verifying' | 'finalizing'
  ) => void
): Promise<PresentationDeck> {
  const ai = getGeminiClient();

  onProgress('Membaca seluruh bab dokumen (BAB I–V) dan identitas mahasiswa...', 8, 'preparing');
  const enabledChapters: ChapterKey[] =
    Array.isArray(config.enabledChapters) && config.enabledChapters.length > 0
      ? config.enabledChapters
      : [...CHAPTER_ORDER];

  const { analysisSource, chapterTexts, detectedEnabledChapters } = await prepareChapterAwareSource(
    ai,
    doc,
    config,
    enabledChapters,
    (msg, pct) => onProgress(msg, pct, 'chunking')
  );

  const effectiveInstitution = config.institution?.trim() || 'Universitas Muhammadiyah Malang';
  const effectiveTitle = config.presentationTitle?.trim() || doc.detectedTitle;
  const effectiveProgram = normalizeStudyProgram(config.studyProgram || doc.detectedProgram || '');
  const forceTimesNewRoman = config.fontMode === 'times-new-roman';

  const digests = buildChapterDigestsFromDocument(doc, config);
  const rawRequestedTotal = Math.max(5, Math.min(50, Math.round(config.targetSlideCount || 15)));
  const chapterTargets = computeChapterSlideAllocation(
    digests,
    rawRequestedTotal,
    enabledChapters,
    config.chapterSlideCounts,
    config.chapterMode ?? 'auto'
  );

  const customSum = CHAPTER_ORDER.reduce((acc, k) => acc + (chapterTargets[k] || 0), 0);
  const targetTotal =
    config.chapterMode === 'custom'
      ? Math.max(5, Math.min(50, customSum + 2))
      : rawRequestedTotal;
  const targetContentSlides = targetTotal - 2; // Exclude Cover (1) and Closing (1)

  const chapterPlanLines = CHAPTER_ORDER.map((key) => {
    const meta = CHAPTER_META[key];
    const hasText = detectedEnabledChapters.includes(key);
    const isEnabled = enabledChapters.includes(key);
    if (!isEnabled) return `- ${meta.label}: DINONAKTIFKAN oleh pengguna (jangan dibuat).`;
    if (!hasText) {
      return `- ${meta.label}: TIDAK TERDETEKSI di dokumen (JANGAN mengarang isi atau membuat slide fiktif untuk bab ini!).`;
    }
    return `- **${meta.label}** → Alokasi: **${chapterTargets[key]} slide** (kicker wajib: "${meta.kicker}") · Fokus: ${meta.description}`;
  }).join('\n');

  const availableValidCharts = filterValidCharts(doc.detectedCharts);
  const enforceChartSelection =
    Boolean(config.chartSelectionConfigured) || Array.isArray(config.selectedChartIds);
  const selectedCharts = enforceChartSelection
    ? getOrderedSelectedCharts(availableValidCharts, config.selectedChartIds, config.chartOrder)
    : [];
  const chartInstructionBlock = enforceChartSelection
    ? selectedCharts.length > 0
      ? `\nGRAFIK TERPILIH OLEH PENGGUNA (WAJIB DIPERHATIKAN — JANGAN DUPLIKASI DATA GRAFIK INI SECARA MANUAL, SISTEM AKAN MENYISIPKAN SLIDE GRAFIK RESOLUSI TINGGI OTOMATIS):\n${selectedCharts
          .map(
            (c, i) =>
              `${i + 1}. "${c.name}" → bagian ${CHART_PLACEMENT_LABELS[c.targetPlacement]} (sumber: ${c.source})`
          )
          .join('\n')}\nFokuskan slide teks/narasi Anda untuk menjelaskan konteks, temuan, dan pembahasan tanpa menggandakan grafik dengan judul/data yang sama.`
      : `\nCATATAN GRAFIK: Pengguna TIDAK memilih grafik apa pun untuk dimasukkan. JANGAN menambahkan visualKind='chart' atau 'matrix' pada slide.`
    : '';
  const identityLines = [
    `Judul Lengkap TA: ${effectiveTitle}`,
    `Institusi: ${effectiveInstitution}`,
    config.studentName ? `Nama Mahasiswa: ${config.studentName}` : 'Nama Mahasiswa: (kosong - jangan dikarang)',
    config.nim ? `NIM: ${config.nim}` : 'NIM: (kosong - jangan dikarang)',
    effectiveProgram ? `Program Studi: ${effectiveProgram}` : 'Program Studi: (kosong - jangan dikarang)',
    config.faculty ? `Fakultas: ${config.faculty}` : 'Fakultas: (kosong - jangan dikarang)',
    config.advisor1 ? `Dosen Pembimbing 1: ${config.advisor1}` : 'Dosen Pembimbing 1: (kosong - jangan dikarang)',
    config.advisor2 ? `Dosen Pembimbing 2: ${config.advisor2}` : '',
    config.defenseYear ? `Tahun Sidang: ${config.defenseYear}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  onProgress(`AI menyusun presentasi lengkap BAB I–V (${targetTotal} slide terstruktur)...`, 56, 'designing');

  const prompt = `Anda merancang presentasi PowerPoint sidang Tugas Akhir resmi untuk **Universitas Muhammadiyah Malang (UMM)** berdasarkan dokumen sumber BAB I sampai BAB V di bawah ini.

TARGET JUMLAH & PEMBAGIAN SLIDE PER BAB (WAJIB TEPAT):
- **Total slide keseluruhan = ${targetTotal} slide** (1 Cover + ${targetContentSlides} slide isi BAB I–V + 1 Penutup/Terima Kasih & Tanya Jawab).
- Jadi hasilkan **TEPAT ${targetTotal} elemen** di dalam array "slides".
- Rencana wajib per bab:
${chapterPlanLines}

ATURAN STRUKTUR BAB TERPISAH (KRITIS):
- **JANGAN PERNAH menggabungkan BAB I, BAB II, BAB III, BAB IV, dan BAB V menjadi satu atau dua slide!**
- Setiap bab yang terdeteksi di dokumen WAJIB memiliki slide tersendiri secara berurutan dan memakai **kicker BAB yang konsisten**:
  1. **COVER** (layoutVariant="cover", judul lengkap TA, subtitle prodi/fakultas).
  2. **BAB I • PENDAHULUAN**: Latar Belakang (masalah utama, urgensi), Identifikasi/Rumusan Masalah, Tujuan Penelitian, Manfaat, dan Batasan Masalah (jika tersedia).
  3. **BAB II • TINJAUAN PUSTAKA**: Penelitian Terdahulu (gunakan visualKind="table" perbandingan bila >= 2 penelitian), Landasan Teori, Konsep/Metode Utama, Kerangka Pemikiran/Konseptual (jika tersedia).
  4. **BAB III • METODOLOGI PENELITIAN**:
     - Jenis & Pendekatan Penelitian, Objek/Subjek, Sumber & Teknik Pengumpulan Data, Proses Pengolahan Data, Perancangan Sistem/Arsitektur, Rumus/Persamaan penting jika tercantum, Teknik Pengujian & Evaluasi.
     - WAJIB minimal 1 slide **Timeline Horizontal Tahapan Penelitian** dengan: sectionKey="methodology", kicker="BAB III • METODOLOGI PENELITIAN", layoutVariant="visual-full", visualKind="flow", bullets=[], dan 5–8 flowSteps nyata dari Bab III!
  5. **BAB IV • HASIL DAN PEMBAHASAN**:
     - Implementasi Penelitian, Hasil Pengolahan Data, Hasil Pengujian, Evaluasi Metode/Model, Hasil Analisis, dan Pembahasan Hasil Penelitian.
     - Ubah tabel hasil penting menjadi visualKind="table" yang rapi. Gunakan angka & fakta asli dokumen!
  6. **BAB V • PENUTUP**:
     - **Slide Kesimpulan** (sectionKey="conclusion", kicker="BAB V • PENUTUP") — WAJIB menjawab rumusan masalah & selaras dengan hasil BAB IV.
     - **Slide Saran** (sectionKey="recommendations", kicker="BAB V • PENUTUP") — saran & pengembangan penelitian selanjutnya (WAJIB TERPISAH dari Kesimpulan!).
  7. **PENUTUP** (layoutVariant="closing", title="TERIMA KASIH", subtitle berisi Sesi Tanya Jawab & Diskusi).

TUGAS 1 — PILIH DESAIN OTOMATIS (designChoice):
- 'umm-crimson-classic' | 'umm-indigo-academic' | 'umm-slate-engineering' | 'umm-emerald-science' | 'umm-charcoal-minimal'
${forceTimesNewRoman ? 'fontFamily WAJIB: "Times New Roman" (pilihan pengguna).' : 'Pilih fontFamily: Source Serif 4 atau Plus Jakarta Sans.'}
Pilih layoutStyle: classic-academic, modern-asymmetric, minimal-structured, atau data-focused.

DATA IDENTITAS (hanya gunakan ini, JANGAN mengarang yang kosong):
${identityLines}

ATURAN PENULISAN PROGRAM STUDI:
Selalu tulis "Informatika" (hanya huruf pertama kapital), BUKAN "INFORMATIKA".

ATURAN ANTI-HALUSINASI & RINGKASAN AKADEMIK:
1. DILARANG mengarang angka, persentase, metrik evaluasi, rumus, referensi, atau isi bab yang tidak ada di dokumen.
2. JANGAN menyalin paragraf panjang bulat-bulat; rangkum menjadi 3–5 bullet poin akademik yang padat, ilmiah, dan mudah dibaca di proyektor.
3. Pertahankan rumus/persamaan atau istilah metode kunci jika tercantum dalam dokumen.
4. Berikan speakerNotes singkat (1–2 kalimat panduan bicara sidang) pada setiap slide.
${chartInstructionBlock}

DOKUMEN SUMBER (BAB I–V):
${analysisSource.slice(0, 90000)}`;

  const interaction = await callGeminiWithFallback(
    ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
    (model) =>
      ai.interactions.create({
        model,
        input: prompt,
        system_instruction:
          'Anda adalah desainer presentasi akademik profesional Universitas Muhammadiyah Malang (UMM). Anda menghasilkan JSON presentasi sidang TA dengan BAB I, BAB II, BAB III, BAB IV, dan BAB V yang terpisah, lengkap, akurat tanpa halusinasi, serta Kesimpulan, Saran, dan Terima Kasih/Tanya Jawab yang terstruktur.',
        generation_config: { thinking_level: resolveThinkingLevel(model, 'medium') },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DECK_RESPONSE_SCHEMA,
        },
        store: false,
      })
  );

  onProgress('Menyusun diagram, tabel, grafik, dan tata letak slide...', 76, 'visualizing');

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('AI tidak mengembalikan struktur slide. Silakan coba lagi.');
  }

  let parsed: {
    designChoice?: {
      themeId?: string;
      fontFamily?: string;
      layoutStyle?: string;
      rationale?: string;
    };
    slides?: RawSlideJson[];
  };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Format hasil analisis AI tidak valid. Silakan coba Generate Ulang.');
  }

  if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
    throw new Error('Tidak ada slide yang berhasil disusun dari dokumen ini.');
  }

  // Apply AI's automatic design choice
  const rawThemeId = parsed.designChoice?.themeId as ThemeId | undefined;
  const chosenThemeId: ThemeId = rawThemeId && VALID_AUTO_THEMES.has(rawThemeId)
    ? rawThemeId
    : 'umm-crimson-classic';
  const rawFont = parsed.designChoice?.fontFamily as FontOption | undefined;
  const chosenFont: FontOption = forceTimesNewRoman
    ? 'Times New Roman'
    : rawFont && VALID_FONTS.has(rawFont)
    ? rawFont
    : 'Source Serif 4';
  const rawLayout = parsed.designChoice?.layoutStyle as LayoutStyle | undefined;
  const chosenLayout: LayoutStyle = rawLayout && VALID_LAYOUT_STYLES.has(rawLayout)
    ? rawLayout
    : 'classic-academic';
  const autoRationale = forceTimesNewRoman
    ? 'Menggunakan tipografi formal Times New Roman sesuai pilihan Anda dengan palet warna dan variasi layout otomatis AI.'
    : parsed.designChoice?.rationale?.trim() ||
      'Desain akademik UMM dipilih otomatis mengikuti bidang ilmu dan komposisi materi penelitian.';

  const finalConfig: DeckConfig = {
    ...config,
    studyProgram: effectiveProgram,
    institution: effectiveInstitution,
    themeId: chosenThemeId,
    customPrimaryColor: undefined,
    fontFamily: chosenFont,
    fontMode: forceTimesNewRoman ? 'times-new-roman' : 'auto',
    layoutStyle: chosenLayout,
    autoDesignRationale: autoRationale,
    showFooter: true,
    showFooterOnCover: false,
    slideNumberFormat: 'padded',
    footerLabel: 'Universitas Muhammadiyah Malang',
  };

  let slides = parsed.slides.map((s, idx) => normalizeSlide(s, idx));

  // Verify mandatory BAB I–V coverage, Kesimpulan, and Saran before finalizing!
  onProgress('Memeriksa kelengkapan BAB I–V, Kesimpulan, Saran, dan struktur UMM...', 86, 'verifying');

  // Remove any misplaced closing slides so we can place one authoritative closing slide at the end
  slides = slides.filter((s) => s.sectionKey !== 'closing' && s.layoutVariant !== 'closing');

  // Normalize canonical BAB kickers onto body slides
  slides = slides.map((s) => {
    if (s.sectionKey === 'cover' || s.layoutVariant === 'cover') return s;
    const chKey = slideSectionKeyToChapter(s.sectionKey, s.kicker, s.title);
    if (chKey && (!s.kicker || !/\bBAB\s+[IVX0-9]+/i.test(s.kicker))) {
      return { ...s, kicker: CHAPTER_META[chKey].kicker };
    }
    return s;
  });

  const bab5ActiveOrPresent =
    enabledChapters.includes('bab5') &&
    (detectedEnabledChapters.includes('bab5') || extractClosingChapterText(doc).trim().length >= 40);

  if (bab5ActiveOrPresent) {
    const hasConclusion = slides.some(
      (s) => s.sectionKey === 'conclusion' || /kesimpulan|conclusion/i.test(s.title)
    );
    const hasRecommendations = slides.some(
      (s) => s.sectionKey === 'recommendations' || /\bsaran\b|rekomendasi|recommendation/i.test(s.title)
    );

    if (!hasConclusion || !hasRecommendations) {
      const recoveredSlides = await ensureMandatoryClosingSection(
        ai,
        doc,
        finalConfig,
        !hasConclusion,
        !hasRecommendations
      );
      slides.push(
        ...recoveredSlides.map((rs) => ({
          ...rs,
          kicker: rs.kicker && /\bBAB\s+V\b/i.test(rs.kicker) ? rs.kicker : CHAPTER_META.bab5.kicker,
        }))
      );
    }
  }

  // Reconcile body slides (non-empty only)
  let bodySlides = slides.filter(
    (s) =>
      s.sectionKey !== 'cover' &&
      s.layoutVariant !== 'cover' &&
      s.sectionKey !== 'closing' &&
      s.layoutVariant !== 'closing' &&
      (s.bullets.length > 0 || (s.secondaryBullets?.length ?? 0) > 0 || s.visual.kind !== 'none')
  );

  // Recover any detected & enabled chapter (BAB I–V) that still has 0 slides
  for (const chKey of detectedEnabledChapters) {
    const hasChapterSlide = bodySlides.some(
      (s) => slideSectionKeyToChapter(s.sectionKey, s.kicker, s.title) === chKey
    );
    if (!hasChapterSlide && chapterTexts[chKey].length >= 40) {
      const recovered = await generateMissingChapterSlides(
        ai,
        chKey,
        chapterTexts[chKey],
        chapterTargets[chKey] || 1,
        finalConfig
      );
      bodySlides.push(...recovered);
    }
  }

  // Sort body slides cleanly by canonical BAB I -> BAB II -> BAB III -> BAB IV -> BAB V progression
  const chapterRank = (s: SlideItem): number => {
    const ch = slideSectionKeyToChapter(s.sectionKey, s.kicker, s.title);
    if (!ch) return 3; // generic mid-content before BAB V
    if (s.sectionKey === 'recommendations') return 4.5; // Saran strictly after Kesimpulan
    return CHAPTER_ORDER.indexOf(ch);
  };
  bodySlides = bodySlides
    .map((s, originalIndex) => ({ s, originalIndex, rank: chapterRank(s) }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.originalIndex - b.originalIndex))
    .map((item) => item.s);

  // Deduplicate identical titles
  const seenTitles = new Set<string>();
  bodySlides = bodySlides.filter((s) => {
    const key = s.title.toLowerCase().trim();
    if (seenTitles.has(key)) return false;
    seenTitles.add(key);
    return true;
  });

  // Apply user's explicit chart selection deterministically (respects exact order & placement)
  if (enforceChartSelection) {
    bodySlides = applySelectedChartsToBodySlides(bodySlides, selectedCharts, true);
  }

  // Ensure slide count respects targetTotal while NEVER dropping any selected chart slide or chapter!
  const requiredMinBody = Math.max(
    targetContentSlides,
    bodySlides.filter((s) => Boolean(s.sourceChartId)).length +
      detectedEnabledChapters.filter((k) => k !== 'bab5').length +
      Math.min(2, bodySlides.filter((s) => s.sectionKey === 'conclusion' || s.sectionKey === 'recommendations').length)
  );

  if (bodySlides.length < requiredMinBody) {
    const missing = requiredMinBody - bodySlides.length;
    onProgress(`Menyesuaikan distribusi BAB I–V agar tepat ${requiredMinBody + 2} slide...`, 92, 'verifying');
    const extraSlides = await generateSupplementalSlides(
      ai,
      analysisSource,
      bodySlides,
      missing,
      finalConfig
    );
    const conclusionIdx = bodySlides.findIndex(
      (s) => s.sectionKey === 'conclusion' || s.sectionKey === 'recommendations'
    );
    if (conclusionIdx >= 0) {
      bodySlides.splice(conclusionIdx, 0, ...extraSlides);
    } else {
      bodySlides.push(...extraSlides);
    }
  }

  if (bodySlides.length > requiredMinBody) {
    bodySlides = trimBodySlidesToTarget(bodySlides, requiredMinBody, detectedEnabledChapters);
  }

  // Re-guarantee chart ordering & presence after trimming
  if (enforceChartSelection && selectedCharts.length > 0) {
    const presentIds = new Set(bodySlides.map((s) => s.sourceChartId).filter(Boolean));
    const missingCharts = selectedCharts.filter((c) => !presentIds.has(c.id));
    if (missingCharts.length > 0) {
      bodySlides = applySelectedChartsToBodySlides(bodySlides, selectedCharts, true);
    }
  }

  // Always place official UMM Cover first and Closing (Terima Kasih & Tanya Jawab) last
  const coverTitle = finalConfig.presentationTitle || doc.detectedTitle;
  const coverSubtitle = [finalConfig.studyProgram, finalConfig.faculty]
    .filter(Boolean)
    .join(' · ');

  const coverSlide: SlideItem = {
    id: slides[0]?.sectionKey === 'cover' ? slides[0].id : `slide-cover-${crypto.randomUUID().slice(0, 6)}`,
    sectionKey: 'cover',
    kicker: 'PRESENTASI SIDANG TUGAS AKHIR',
    title: coverTitle,
    subtitle: coverSubtitle || effectiveInstitution,
    layoutVariant: 'cover',
    bullets: [],
    speakerNotes:
      'Buka sidang dengan salam hormat kepada dewan penguji, sampaikan judul lengkap Tugas Akhir dan identitas mahasiswa.',
    visual: { kind: 'none' },
  };

  const closingSlide: SlideItem = {
    id: `slide-closing-${crypto.randomUUID().slice(0, 6)}`,
    sectionKey: 'closing',
    kicker: 'SESI TANYA JAWAB & PENUTUP',
    title: 'TERIMA KASIH',
    subtitle:
      finalConfig.language === 'en'
        ? 'Question & Answer Session · Thank you to the examination committee for your time and guidance.'
        : 'Sesi Tanya Jawab & Diskusi · Atas perhatian dan bimbingan Dewan Penguji kami ucapkan terima kasih.',
    layoutVariant: 'closing',
    bullets: [
      finalConfig.studentName,
      finalConfig.nim ? `NIM ${finalConfig.nim}` : '',
      finalConfig.studyProgram,
      finalConfig.language === 'en' ? 'Open for Q&A Session' : 'Sesi Tanya Jawab',
    ].filter(Boolean),
    speakerNotes:
      'Tutup presentasi dengan ucapan terima kasih kepada dosen pembimbing dan penguji, lalu persilakan sesi tanya jawab.',
    visual: { kind: 'none' },
  };

  const effectiveMaxBody = Math.max(targetContentSlides, bodySlides.length);
  slides = [coverSlide, ...bodySlides.slice(0, effectiveMaxBody), closingSlide];

  finalConfig.slideCountMode = 'custom';
  finalConfig.targetSlideCount = slides.length;

  onProgress('Menyiapkan pratinjau presentasi dan hasil pemeriksaan...', 96, 'finalizing');

  return {
    id: crypto.randomUUID(),
    config: finalConfig,
    slides,
    sourceFileName: doc.fileName,
    sourceType: doc.sourceType,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function regenerateSingleSlide(
  slide: SlideItem,
  doc: ExtractedDocument,
  config: DeckConfig,
  instruction?: string
): Promise<SlideItem> {
  const ai = getGeminiClient();
  const isClosingSection = slide.sectionKey === 'conclusion' || slide.sectionKey === 'recommendations';
  const excerpt = isClosingSection ? extractClosingChapterText(doc) : doc.fullText.slice(0, 28000);

  const prompt = `Perbarui SATU slide sidang Tugas Akhir Universitas Muhammadiyah Malang (UMM) berikut ini.

SLIDE SAAT INI:
${JSON.stringify({
  sectionKey: slide.sectionKey,
  title: slide.title,
  subtitle: slide.subtitle,
  kicker: slide.kicker,
  layoutVariant: slide.layoutVariant,
  bullets: slide.bullets,
  secondaryBullets: slide.secondaryBullets,
  summaryNote: slide.summaryNote,
  visual: slide.visual,
})}

INSTRUKSI TAMBAHAN PENGGUNA:
${instruction?.trim() || 'Buat penyampaian lebih ringkas, akademis, dan proporsional tanpa menghilangkan angka atau fakta penting.'}

ATURAN:
- Pertahankan sectionKey (${slide.sectionKey}).
- Jangan mengarang angka, hasil penelitian, atau referensi baru. Gunakan hanya fakta dari dokumen sumber.

KUTIPAN DOKUMEN SUMBER:
${excerpt}`;

  const interaction = await callGeminiWithFallback(
    ['gemini-helium', 'gemini-3.5-flash-lite'],
    (model) =>
      ai.interactions.create({
        model,
        input: prompt,
        system_instruction:
          'Anda memperbaiki satu slide presentasi sidang Tugas Akhir UMM dalam format JSON terstruktur tanpa halusinasi.',
        generation_config: { thinking_level: resolveThinkingLevel(model, 'low') },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SLIDE_SCHEMA,
        },
        store: false,
      })
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gagal memperbarui slide dari AI.');
  }

  let parsed: RawSlideJson;
  try {
    parsed = JSON.parse(rawText) as RawSlideJson;
  } catch {
    throw new Error('Format hasil regenerasi AI tidak valid. Silakan coba lagi.');
  }
  const updated = normalizeSlide(parsed, 0);
  return {
    ...updated,
    id: slide.id,
    sectionKey: slide.sectionKey,
  };
}

const IDENTITY_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    studentName: { type: 'string' },
    nim: { type: 'string' },
    advisor1: { type: 'string' },
    advisor2: { type: 'string' },
    studyProgram: { type: 'string' },
    faculty: { type: 'string' },
    defenseYear: { type: 'string' },
    warnings: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'title',
    'studentName',
    'nim',
    'advisor1',
    'advisor2',
    'studyProgram',
    'faculty',
    'defenseYear',
    'warnings',
  ],
};

/**
 * Extracts student identity strictly from front-matter pages (Cover, Halaman Identitas,
 * Lembar Persetujuan, Lembar Pengesahan) using Gemini structured output so Dosen Pembimbing 1
 * is never confused with examiners (penguji) or officials (dekan/kaprodi).
 * Falls back silently to regex-extracted values if the API call fails.
 */
export async function enrichDocumentIdentityWithAI(
  doc: ExtractedDocument
): Promise<ExtractedDocument> {
  if (!process.env.GEMINI_API_KEY) return doc;
  const frontMatter = buildFrontMatterExcerpt(doc);
  if (frontMatter.length < 40) return doc;

  try {
    const ai = getGeminiClient();
    const prompt = `Ekstrak identitas resmi Tugas Akhir dari potongan halaman awal dokumen (cover, halaman identitas, lembar persetujuan, lembar pengesahan) berikut ini.

ATURAN KETAT:
1. Baca isi dokumen dengan cermat, JANGAN menebak atau mengarang data yang tidak tercantum (isi string kosong "" jika tidak ditemukan).
2. "advisor1" HARUS **Dosen Pembimbing 1 / Pembimbing Utama / Pembimbing** mahasiswa — JANGAN pernah mengambil nama Dosen Penguji, Penguji I/II, Dekan, atau Ketua Program Studi!
3. "advisor2" adalah Dosen Pembimbing 2 / Pembimbing Pendamping jika ada, selain itu "".
4. "title" adalah judul lengkap Tugas Akhir sesuai dokumen asli (pertahankan kalimat lengkap, rapikan spasi/baris patah).
5. "studyProgram" gunakan format Title Case (contoh: "INFORMATIKA" -> "Informatika", "TEKNIK INFORMATIKA" -> "Teknik Informatika").
6. "faculty" pertahankan nama resmi fakultas (contoh: "Fakultas Teknik").
7. Jika ada perbedaan informasi nyata antara halaman cover dan lembar persetujuan/pengesahan, prioritaskan halaman identitas resmi/pengesahan dan catat perbedaannya dalam array "warnings" dalam Bahasa Indonesia singkat. JANGAN menambahkan peringatan hanya karena lembar persetujuan/pengesahan tidak ditemukan atau karena Dosen Pembimbing 2 kosong (biarkan "warnings" kosong []).

TEKS HALAMAN AWAL DOKUMEN:
${frontMatter}`;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const interaction = await Promise.race([
      callGeminiWithFallback(
        ['gemini-3.5-flash-lite', 'gemini-helium'],
        (model) =>
          ai.interactions.create({
            model,
            input: prompt,
            system_instruction:
              'Anda adalah ekstraktor metadata akademik presisi tinggi untuk dokumen skripsi/tugas akhir Universitas Muhammadiyah Malang. Anda hanya mengembalikan fakta eksplisit dari dokumen dalam format JSON.',
            generation_config: { thinking_level: resolveThinkingLevel(model, 'minimal') },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: IDENTITY_EXTRACTION_SCHEMA,
            },
            store: false,
          }),
        0
      ),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('identity_timeout')), 12000);
      }),
    ]).finally(() => {
      if (timeoutId) clearTimeout(timeoutId);
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) return doc;
    const parsed = JSON.parse(rawText) as {
      title?: string;
      studentName?: string;
      nim?: string;
      advisor1?: string;
      advisor2?: string;
      studyProgram?: string;
      faculty?: string;
      defenseYear?: string;
      warnings?: string[];
    };

    const cleanVal = (v?: string) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
    const aiTitle = cleanVal(parsed.title);
    const aiName = cleanVal(parsed.studentName);
    const aiNim = cleanVal(parsed.nim);
    const aiAdv1 = cleanVal(parsed.advisor1);
    const aiAdv2 = cleanVal(parsed.advisor2);
    const aiProgram = normalizeStudyProgram(cleanVal(parsed.studyProgram));
    const aiFaculty = cleanVal(parsed.faculty);
    const aiYear = cleanVal(parsed.defenseYear);
    const identityWarnings = Array.isArray(parsed.warnings)
      ? parsed.warnings.map((w) => cleanVal(String(w))).filter(Boolean).slice(0, 5)
      : [];

    return {
      ...doc,
      detectedTitle: aiTitle || doc.detectedTitle,
      detectedAuthor: aiName || doc.detectedAuthor,
      detectedNim: aiNim || doc.detectedNim,
      detectedAdvisor1: aiAdv1 || doc.detectedAdvisor1,
      detectedAdvisor2: aiAdv2 || doc.detectedAdvisor2,
      detectedProgram: aiProgram || normalizeStudyProgram(doc.detectedProgram),
      detectedFaculty: aiFaculty || doc.detectedFaculty,
      detectedYear: /^\d{4}$/.test(aiYear) ? aiYear : doc.detectedYear,
      identityWarnings,
    };
  } catch (err) {
    console.warn('[identity] Gemini enrichment skipped:', err instanceof Error ? err.message : err);
    return {
      ...doc,
      detectedProgram: normalizeStudyProgram(doc.detectedProgram),
    };
  }
}

function buildFrontMatterExcerpt(doc: ExtractedDocument): string {
  const parts: string[] = [doc.fullText.slice(0, 9000)];
  for (const sec of doc.sections) {
    if (
      /pengesahan|persetujuan|identitas|pernyataan|halaman\s+judul|halaman\s+awal|cover/i.test(
        sec.heading
      )
    ) {
      const snippet = `[${sec.heading}]\n${sec.fullText.slice(0, 3000)}`;
      if (!parts[0].includes(sec.fullText.slice(0, 120))) {
        parts.push(snippet);
      }
    }
  }
  return parts.join('\n\n').slice(0, 15000);
}

function trimBodySlidesToTarget(
  bodySlides: SlideItem[],
  targetCount: number,
  protectedChapters: ChapterKey[] = []
): SlideItem[] {
  const result = [...bodySlides];
  const protectedChapterSet = new Set(protectedChapters);
  const countSlidesForChapter = (ch: ChapterKey) =>
    result.filter((s) => slideSectionKeyToChapter(s.sectionKey, s.kicker, s.title) === ch).length;

  const isSoleSlideOfProtectedChapter = (s: SlideItem) => {
    const ch = slideSectionKeyToChapter(s.sectionKey, s.kicker, s.title);
    if (!ch || !protectedChapterSet.has(ch)) return false;
    return countSlidesForChapter(ch) <= 1;
  };

  const protectedKeys = new Set<SlideSectionKey>([
    'conclusion',
    'recommendations',
    'methodology',
    'results',
    'evaluation',
  ]);
  const isProtected = (s: SlideItem) =>
    Boolean(s.sourceChartId) || protectedKeys.has(s.sectionKey) || isSoleSlideOfProtectedChapter(s);

  const dropPriority: SlideSectionKey[] = [
    'custom',
    'identity',
    'benefits',
    'scope',
    'problem_identification',
    'prior_research',
    'theory',
    'implementation',
    'analysis',
    'dataset',
    'algorithm',
    'stages',
    'objectives',
    'problem_formulation',
    'background',
  ];

  // First pass: trim low-priority optional slides without dropping the last slide of any detected chapter
  for (const key of dropPriority) {
    while (result.length > targetCount) {
      const idx = result.findIndex(
        (s) => s.sectionKey === key && !s.sourceChartId && !isSoleSlideOfProtectedChapter(s)
      );
      if (idx === -1) break;
      result.splice(idx, 1);
    }
    if (result.length <= targetCount) return result;
  }

  // Second pass: trim duplicate section keys excluding selected chart slides and sole chapter slides
  while (result.length > targetCount) {
    const dupIdx = result.findIndex(
      (s, i) =>
        !s.sourceChartId &&
        !isSoleSlideOfProtectedChapter(s) &&
        result.findIndex((other) => other.sectionKey === s.sectionKey && !other.sourceChartId) !== i
    );
    if (dupIdx !== -1) {
      result.splice(dupIdx, 1);
      continue;
    }
    // Third pass: drop any unprotected non-chart slide
    const fallbackIdx = result.findIndex((s) => !isProtected(s));
    if (fallbackIdx !== -1) {
      result.splice(fallbackIdx, 1);
    } else {
      const nonSoleIdx = result.findIndex(
        (s) =>
          !s.sourceChartId &&
          !isSoleSlideOfProtectedChapter(s) &&
          s.sectionKey !== 'conclusion' &&
          s.sectionKey !== 'recommendations'
      );
      if (nonSoleIdx !== -1) {
        result.splice(nonSoleIdx, 1);
      } else {
        // Cannot trim further without dropping a chapter's sole slide, selected chart, or Conclusion/Recommendations
        break;
      }
    }
  }
  return result;
}

const CHAPTER_DIGEST_SCHEMA = {
  type: 'object',
  properties: {
    chapters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', enum: ['bab1', 'bab2', 'bab3', 'bab4', 'bab5'] },
          summary: { type: 'string' },
          slideTitles: { type: 'array', items: { type: 'string' } },
        },
        required: ['key', 'summary', 'slideTitles'],
      },
    },
  },
  required: ['chapters'],
};

/**
 * Generates crisp Indonesian academic chapter summaries and planned slide title previews
 * for each detected chapter (BAB I–V) on upload, with deterministic fallback.
 */
export async function enrichChapterDigestsWithAI(
  doc: ExtractedDocument
): Promise<DocumentChapterDigest[]> {
  const baseDigests = buildChapterDigestsFromDocument(doc);
  if (!process.env.GEMINI_API_KEY) return baseDigests;

  const detected = baseDigests.filter((d) => d.detected);
  if (detected.length === 0) return baseDigests;

  const roled = assignChapterRolesToSections(doc.sections);
  const snippets = detected
    .map((d) => {
      const text = roled
        .filter((s) => s.chapterGroup === d.key)
        .map((s) => `${s.heading}: ${s.fullText}`)
        .join('\n')
        .slice(0, 2400);
      return `=== ${d.key.toUpperCase()} (${d.label}) ===\n${text}`;
    })
    .join('\n\n');

  try {
    const ai = getGeminiClient();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const interaction = await Promise.race([
      callGeminiWithFallback(
        ['gemini-3.5-flash-lite', 'gemini-helium'],
        (model) =>
          ai.interactions.create({
            model,
            input: `Buat ringkasan akademik singkat (1–2 kalimat faktual) dan 2–3 rencana judul slide presentasi untuk setiap bab yang ditemukan di bawah ini.

ATURAN:
- Ambil HANYA dari teks bab masing-masing, jangan mengarang angka/fakta.
- Kembalikan key tepat sesuai daftar ("bab1", "bab2", "bab3", "bab4", "bab5").

${snippets}`,
            system_instruction:
              'Anda merangkum materi tiap bab skripsi (BAB I–V) secara ringkas dan faktual dalam format JSON.',
            generation_config: { thinking_level: resolveThinkingLevel(model, 'minimal') },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: CHAPTER_DIGEST_SCHEMA,
            },
            store: false,
          }),
        0
      ),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('chapter_digest_timeout')), 12000);
      }),
    ]).finally(() => {
      if (timeoutId) clearTimeout(timeoutId);
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
      chapters?: Array<{ key?: string; summary?: string; slideTitles?: string[] }>;
    };
    const aiMap = new Map(
      (parsed.chapters ?? [])
        .filter((c) => c && c.key && c.summary)
        .map((c) => [c.key!, c])
    );

    return baseDigests.map((d) => {
      const hit = aiMap.get(d.key);
      if (!hit || !d.detected) return d;
      const cleanSummary = normalizeProgramWordInText(String(hit.summary || '').trim()).slice(0, 320);
      const cleanTitles = Array.isArray(hit.slideTitles)
        ? hit.slideTitles.map((t) => normalizeProgramWordInText(String(t).trim()).slice(0, 72)).filter(Boolean).slice(0, 4)
        : [];
      return {
        ...d,
        summary: cleanSummary || d.summary,
        plannedSlidePreviews: cleanTitles.length > 0 ? cleanTitles : d.plannedSlidePreviews,
      };
    });
  } catch (err) {
    console.warn('[chapters] Gemini digest enrichment skipped:', err instanceof Error ? err.message : err);
    return baseDigests;
  }
}

async function generateSupplementalSlides(
  ai: GoogleGenAI,
  sourceText: string,
  existingSlides: SlideItem[],
  missingCount: number,
  config: DeckConfig
): Promise<SlideItem[]> {
  if (missingCount <= 0) return [];
  const collected: SlideItem[] = [];
  const existingTitles = existingSlides.map((s) => s.title);

  // Batch up to 12 supplemental slides per Gemini call to stay accurate even for 50-slide decks
  let remaining = missingCount;
  let round = 0;
  while (remaining > 0 && round < 4) {
    round += 1;
    const batch = Math.min(12, remaining);
    const prompt = `Tambahkan TEPAT ${batch} slide lanjutan yang substansial, unik, dan mendalam untuk presentasi sidang TA Universitas Muhammadiyah Malang agar total slide tepat sesuai permintaan (${config.targetSlideCount} slide).

JUDUL SLIDE YANG SUDAH ADA (JANGAN DUPLIKASI):
${existingTitles.map((t, i) => `${i + 1}. ${t}`).join('\n')}

ATURAN KETAT:
1. Hasilkan TEPAT ${batch} slide baru di dalam array "slides".
2. Semua isi HARUS bersumber dari dokumen asli di bawah ini (pecah subbab, konsep teori, skenario pengujian, detail dataset, implementasi modul, atau analisis pembahasan).
3. DILARANG mengarang angka, tabel, atau referensi fiktif.
4. DILARANG membuat slide cover, closing, atau slide kosong.
5. Gunakan variasi layout (two-column, visual-right, bullets, stats-bullets) dan tulis Program Studi "Informatika" (hanya huruf awal kapital).

DOKUMEN SUMBER:
${sourceText.slice(0, 65000)}`;

    try {
      const interaction = await callGeminiWithFallback(
        ['gemini-3.5-flash-lite', 'gemini-helium'],
        (model) =>
          ai.interactions.create({
            model,
            input: prompt,
            system_instruction:
              'Anda memperluas presentasi sidang TA UMM dengan slide lanjutan yang padat, akurat, dan bebas halusinasi dalam format JSON.',
            generation_config: { thinking_level: resolveThinkingLevel(model, 'low') },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: { slides: { type: 'array', items: SLIDE_SCHEMA } },
                required: ['slides'],
              },
            },
            store: false,
          })
      );

      const raw = interaction.output_text?.trim();
      if (!raw) break;
      const parsed = JSON.parse(raw) as { slides?: RawSlideJson[] };
      const normalized = (parsed.slides ?? [])
        .map((s, idx) => normalizeSlide(s, 100 + collected.length + idx))
        .filter(
          (s) =>
            s.sectionKey !== 'cover' &&
            s.sectionKey !== 'closing' &&
            s.layoutVariant !== 'cover' &&
            s.layoutVariant !== 'closing' &&
            !existingTitles.includes(s.title) &&
            (s.bullets.length > 0 || s.visual.kind !== 'none')
        );

      if (normalized.length === 0) break;
      for (const s of normalized.slice(0, batch)) {
        collected.push(s);
        existingTitles.push(s.title);
      }
      remaining = missingCount - collected.length;
    } catch (err) {
      console.warn('[deck] supplemental expansion failed:', err instanceof Error ? err.message : err);
      break;
    }
  }
  return collected.slice(0, missingCount);
}

const CHART_DETECTION_SCHEMA = {
  type: 'object',
  properties: {
    charts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: [
              'data_distribution',
              'sentiment_distribution',
              'aspect_distribution',
              'sentiment_by_aspect',
              'training_accuracy',
              'training_loss',
              'confusion_matrix',
              'model_evaluation',
              'test_comparison',
              'additional',
            ],
          },
          name: { type: 'string' },
          description: { type: 'string' },
          source: { type: 'string' },
          targetPlacement: {
            type: 'string',
            enum: ['methodology', 'results', 'evaluation', 'analysis'],
          },
          interpretation: { type: 'string' },
          visualKind: { type: 'string', enum: ['chart', 'matrix'] },
          chartType: { type: 'string', enum: ['bar', 'line', 'pie'] },
          title: { type: 'string' },
          labels: { type: 'array', items: { type: 'string' } },
          series: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                values: { type: 'array', items: { type: 'number' } },
              },
              required: ['name', 'values'],
            },
          },
          matrixValues: {
            type: 'array',
            items: {
              type: 'array',
              items: { type: 'number' },
            },
          },
          unit: { type: 'string' },
        },
        required: [
          'category',
          'name',
          'description',
          'source',
          'targetPlacement',
          'interpretation',
          'visualKind',
          'title',
          'labels',
        ],
      },
    },
  },
  required: ['charts'],
};

const VALID_CHART_CATEGORIES = new Set<ChartCategory>([
  'data_distribution',
  'sentiment_distribution',
  'aspect_distribution',
  'sentiment_by_aspect',
  'training_accuracy',
  'training_loss',
  'confusion_matrix',
  'model_evaluation',
  'test_comparison',
  'additional',
]);

const VALID_PLACEMENTS = new Set<ChartTargetPlacement>([
  'methodology',
  'results',
  'evaluation',
  'analysis',
]);

function buildChartDetectionSource(doc: ExtractedDocument): string {
  const parts: string[] = [];

  if (doc.tables.length > 0) {
    parts.push('=== TABEL TERDETEKSI ===');
    for (const tbl of doc.tables.slice(0, 14)) {
      const header = tbl.headers.length > 0 ? tbl.headers.join(' | ') : '(header tidak terstruktur)';
      const rows = tbl.rows
        .slice(0, 22)
        .map((r) => r.join(' | '))
        .join('\n');
      parts.push(`[${tbl.title}]\n${header}${rows ? `\n${rows}` : ''}`);
    }
  }

  // Prioritize sections across BAB I–IV & V likely to contain dataset, pre-research, results, or comparisons
  const dataSections = doc.sections.filter((s) =>
    /pendahuluan|bab\s*(i|1|ii|2|iii|3|iv|4)\b|dataset|data|metodologi|hasil|pengujian|evaluasi|analisis|pembahasan|sentimen|aspek|confusion|akurasi|loss|tabel/i.test(
      `${s.heading} ${s.contentPreview}`
    )
  );
  const chosenSections = dataSections.length > 0 ? dataSections : doc.sections.slice(0, 16);

  parts.push('\n=== ISI BAGIAN PENELITIAN & HASIL ===');
  let budget = 42000;
  for (const s of chosenSections) {
    if (budget <= 0) break;
    const chunk = `[${s.heading}]\n${s.fullText.slice(0, Math.min(7000, budget))}`;
    parts.push(chunk);
    budget -= chunk.length;
  }

  return parts.join('\n\n').slice(0, 48000);
}

/**
 * Extracts real, data-backed chart candidates strictly from document tables and quantitative text.
 * Never fabricates numbers or missing categories; falls back cleanly to deterministic table parsing.
 */
export async function detectDocumentChartsWithAI(
  doc: ExtractedDocument
): Promise<DetectedChartCandidate[]> {
  const tableFallback = extractChartsFromDocumentTables(doc);
  if (!process.env.GEMINI_API_KEY) {
    return tableFallback;
  }

  const excerpt = buildChartDetectionSource(doc);
  if (excerpt.length < 60) {
    return tableFallback;
  }

  try {
    const ai = getGeminiClient();
    const prompt = `Identifikasi SEMUA grafik atau visualisasi kuantitatif yang **BENAR-BENAR MEMILIKI DATA ANGKA NYATA** di dalam dokumen Tugas Akhir berikut.

ATURAN ANTI-HALUSINASI (WAJIB DIPATUHI):
1. HANYA ekstrak grafik jika seluruh label kategori dan angka-angkanya BENAR-BENAR TERCANTUM secara eksplisit di dalam tabel atau teks dokumen!
2. DILARANG KERAS mengarang, menebak, mengestimasi, atau melengkapi angka yang tidak tertulis di dokumen.
3. Jika sebuah jenis grafik (misal Distribusi Sentimen, Akurasi Training/Validation, Loss, Confusion Matrix) TIDAK memiliki data angka eksplisit di dokumen, JANGAN memasukkannya ke output!
4. Jika tidak ada data grafik sama sekali dalam dokumen, kembalikan {"charts": []}.
5. Pilih "category" yang paling sesuai:
   - data_distribution: jumlah/split dataset (mis. training/validation/testing)
   - sentiment_distribution: distribusi sentimen (positif/negatif/netral)
   - aspect_distribution: distribusi aspek/kategori
   - sentiment_by_aspect: perbandingan sentimen per aspek (multi-series)
   - training_accuracy: kurva akurasi training & validation per epoch
   - training_loss: kurva loss training & validation per epoch
   - confusion_matrix: matriks konfusi (visualKind="matrix", matrixValues persegi n×n)
   - model_evaluation: metrik evaluasi model (Precision, Recall, F1, Accuracy, RMSE, dll.)
   - test_comparison: perbandingan hasil pengujian antar skenario/model
   - additional: grafik/tabel numerik penting lainnya di dokumen
6. "targetPlacement":
   - data_distribution → "methodology"
   - sentiment_distribution, aspect_distribution, sentiment_by_aspect, additional → "results"
   - training_accuracy, training_loss, confusion_matrix, model_evaluation → "evaluation"
   - test_comparison → "analysis"
7. Untuk visualKind="chart", pastikan panjang setiap array "series[].values" SAMA PERSIS dengan panjang "labels".
8. Untuk visualKind="matrix", pastikan "matrixValues" berukuran N×N sama dengan panjang "labels" (urutan baris = aktual, kolom = prediksi).
9. "interpretation" berisi 1 kalimat interpretasi faktual singkat dalam Bahasa Indonesia yang strictly merujuk angka asli tersebut.
10. "source" menyebutkan sumber akurat (contoh: "Tabel 4.2", "Bab IV – Hasil Pengujian").

DOKUMEN:
${excerpt}`;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const interaction = await Promise.race([
      callGeminiWithFallback(
        ['gemini-3.5-flash-lite', 'gemini-helium'],
        (model) =>
          ai.interactions.create({
            model,
            input: prompt,
            system_instruction:
              'Anda adalah analis data akademik presisi tinggi yang hanya mengekstrak visualisasi/grafik dari angka eksplisit di dokumen skripsi tanpa mengarang satu angka pun.',
            generation_config: { thinking_level: resolveThinkingLevel(model, 'minimal') },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: CHART_DETECTION_SCHEMA,
            },
            store: false,
          }),
        0
      ),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('timeout')), 18000);
      }),
    ]).finally(() => {
      if (timeoutId) clearTimeout(timeoutId);
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) return tableFallback;

    const parsed = JSON.parse(rawText) as {
      charts?: Array<{
        category?: string;
        name?: string;
        description?: string;
        source?: string;
        targetPlacement?: string;
        interpretation?: string;
        visualKind?: string;
        chartType?: string;
        title?: string;
        labels?: string[];
        series?: { name: string; values: number[] }[];
        matrixValues?: number[][];
        unit?: string;
      }>;
    };

    const aiCandidates: DetectedChartCandidate[] = [];
    for (let i = 0; i < (parsed.charts ?? []).length; i++) {
      const item = parsed.charts![i];
      if (!item || !item.name || !Array.isArray(item.labels) || item.labels.length < 2) continue;
      const category: ChartCategory = VALID_CHART_CATEGORIES.has(item.category as ChartCategory)
        ? (item.category as ChartCategory)
        : 'additional';
      const targetPlacement: ChartTargetPlacement = VALID_PLACEMENTS.has(
        item.targetPlacement as ChartTargetPlacement
      )
        ? (item.targetPlacement as ChartTargetPlacement)
        : 'results';
      const labels = item.labels.map((l) => String(l).trim()).filter(Boolean);
      const source = (item.source || 'Dokumen Tugas Akhir').trim();

      let visual: SlideVisual;
      if (item.visualKind === 'matrix' && Array.isArray(item.matrixValues)) {
        visual = {
          kind: 'matrix',
          title: (item.title || item.name).trim(),
          labels,
          values: item.matrixValues.map((row) =>
            Array.isArray(row) ? row.map((v) => Number(v)) : []
          ),
          caption: `Sumber: ${source}`,
        };
      } else {
        const chartType =
          item.chartType === 'line'
            ? 'line'
            : item.chartType === 'pie'
            ? 'pie'
            : 'bar';
        const series = (item.series ?? [])
          .filter((s) => s && Array.isArray(s.values))
          .map((s) => ({
            name: String(s.name || 'Nilai').trim(),
            values: s.values.map((v) => Number(v)),
          }));
        visual = {
          kind: 'chart',
          chartType,
          title: (item.title || item.name).trim(),
          labels,
          series,
          unit: item.unit?.trim() || undefined,
          caption: `Sumber: ${source}`,
        };
      }

      aiCandidates.push({
        id: `chart-ai-${i + 1}-${category}`,
        category,
        name: normalizeProgramWordInText(item.name.trim()).slice(0, 80),
        description: normalizeProgramWordInText((item.description || '').trim()).slice(0, 180),
        source,
        targetPlacement,
        interpretation: normalizeProgramWordInText((item.interpretation || '').trim()).slice(0, 240),
        visual,
      });
    }

    // Merge AI candidates first (richer titles/interpretations) with table fallback (deduped by data fingerprint)
    return filterValidCharts([...aiCandidates, ...tableFallback]).slice(0, 14);
  } catch (err) {
    console.warn('[charts] Gemini detection skipped:', err instanceof Error ? err.message : err);
    return tableFallback;
  }
}

function chartPlacementToSectionKey(placement: ChartTargetPlacement): SlideSectionKey {
  if (placement === 'methodology') return 'methodology';
  if (placement === 'evaluation') return 'evaluation';
  if (placement === 'analysis') return 'analysis';
  return 'results';
}

function chartPlacementToKicker(placement: ChartTargetPlacement): string {
  if (placement === 'methodology') return 'BAB III • DISTRIBUSI DATA & METODOLOGI';
  if (placement === 'evaluation') return 'BAB IV • PENGUJIAN & EVALUASI MODEL';
  if (placement === 'analysis') return 'BAB IV • PEMBAHASAN & ANALISIS';
  return 'BAB IV • HASIL PENELITIAN';
}

function createSlideFromChartCandidate(chart: DetectedChartCandidate): SlideItem {
  const sectionKey = chartPlacementToSectionKey(chart.targetPlacement);
  return {
    id: `slide-chart-${chart.id}`,
    sectionKey,
    kicker: chartPlacementToKicker(chart.targetPlacement),
    title: chart.name,
    subtitle: `${chart.description ? `${chart.description} · ` : ''}Sumber: ${chart.source}`,
    layoutVariant: 'visual-full',
    bullets: [],
    summaryNote: chart.interpretation || `Visualisasi bersumber langsung dari ${chart.source}.`,
    speakerNotes:
      chart.interpretation
        ? `Jelaskan visualisasi ${chart.name} berdasarkan ${chart.source}: ${chart.interpretation}`
        : `Uraikan temuan utama dari ${chart.name} (${chart.source}) kepada dewan penguji.`,
    sourceChartId: chart.id,
    chartSource: chart.source,
    visual: chart.visual,
  };
}

/**
 * Deterministically embeds every selected chart into its appropriate academic section
 * in the exact user-chosen order (one crisp visual per slide to avoid crowding).
 * If enforceSelection is true and selectedCharts is empty, strips unrequested chart/matrix visuals.
 */
export function applySelectedChartsToBodySlides(
  bodySlides: SlideItem[],
  selectedCharts: DetectedChartCandidate[],
  enforceSelection: boolean
): SlideItem[] {
  if (!enforceSelection) return bodySlides;

  // Strip any pre-existing auto chart/matrix visuals (and prior injected chart slides)
  // so only user-selected charts appear and nothing is duplicated.
  const cleaned: SlideItem[] = bodySlides
    .filter((s) => !s.sourceChartId)
    .map((s) => {
      if (s.visual.kind === 'chart' || s.visual.kind === 'matrix') {
        return {
          ...s,
          layoutVariant: s.bullets.length >= 4 ? 'two-column' : 'bullets',
          visual: { kind: 'none' } as SlideVisual,
        };
      }
      return s;
    });

  if (selectedCharts.length === 0) {
    return cleaned;
  }

  // Group selected charts by academic placement while preserving exact user order inside each group
  const byPlacement: Record<ChartTargetPlacement, SlideItem[]> = {
    methodology: [],
    results: [],
    evaluation: [],
    analysis: [],
  };
  for (const chart of selectedCharts) {
    byPlacement[chart.targetPlacement].push(createSlideFromChartCandidate(chart));
  }

  const findInsertIndex = (target: ChartTargetPlacement, current: SlideItem[]): number => {
    const conclusionIdx = current.findIndex(
      (s) => s.sectionKey === 'conclusion' || s.sectionKey === 'recommendations'
    );
    const maxIdx = conclusionIdx >= 0 ? conclusionIdx : current.length;

    const findLastMatching = (keys: SlideSectionKey[]) => {
      for (let i = maxIdx - 1; i >= 0; i--) {
        if (keys.includes(current[i].sectionKey)) return i + 1;
      }
      return -1;
    };

    if (target === 'methodology') {
      const mIdx = findLastMatching(['methodology', 'stages', 'dataset']);
      if (mIdx >= 0) return mIdx;
      const tIdx = findLastMatching(['prior_research', 'theory', 'scope', 'objectives']);
      return tIdx >= 0 ? tIdx : Math.min(2, maxIdx);
    }
    if (target === 'results') {
      const rIdx = findLastMatching(['results', 'implementation']);
      if (rIdx >= 0) return rIdx;
      const mIdx = findLastMatching(['algorithm', 'dataset', 'methodology']);
      return mIdx >= 0 ? mIdx : maxIdx;
    }
    if (target === 'evaluation') {
      const eIdx = findLastMatching(['evaluation', 'results']);
      if (eIdx >= 0) return eIdx;
      return maxIdx;
    }
    // analysis
    const aIdx = findLastMatching(['analysis', 'evaluation', 'results']);
    return aIdx >= 0 ? aIdx : maxIdx;
  };

  let result = [...cleaned];
  const order: ChartTargetPlacement[] = ['methodology', 'results', 'evaluation', 'analysis'];
  for (const placement of order) {
    const toInsert = byPlacement[placement];
    if (toInsert.length === 0) continue;
    const insertAt = findInsertIndex(placement, result);
    result.splice(insertAt, 0, ...toInsert);
  }
  return result;
}

async function runStreamedPdfOcr(
  ai: GoogleGenAI,
  model: 'gemini-3.5-flash-lite' | 'gemini-helium',
  base64Pdf: string,
  prompt: string,
  inactivityTimeoutMs = 35000,
  maxTotalMs = 95000
): Promise<string> {
  let out = '';
  let lastActivityAt = Date.now();
  const startedAt = Date.now();
  let settled = false;

  const streamPromise = (async () => {
    const stream = await ai.interactions.create({
      model,
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: base64Pdf,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      system_instruction:
        'Anda adalah mesin OCR & ekstraksi naskah akademik presisi tinggi. Transkripsikan identitas, struktur bab, isi inti, dan tabel angka dari PDF apa adanya tanpa mengarang data.',
      generation_config: { thinking_level: 'minimal' },
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (settled) break;
      lastActivityAt = Date.now();
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        out += event.delta.text;
      }
    }
    return out;
  })();

  let pollId: ReturnType<typeof setInterval> | undefined;
  const timeoutPromise = new Promise<string>((resolve, reject) => {
    pollId = setInterval(() => {
      const now = Date.now();
      const idle = now - lastActivityAt;
      const elapsed = now - startedAt;
      if (idle >= inactivityTimeoutMs || elapsed >= maxTotalMs) {
        settled = true;
        const wordCount = out.trim() ? out.trim().split(/\s+/).length : 0;
        if (wordCount >= 80) {
          resolve(out);
        } else {
          reject(new Error('Waktu tunggu OCR PDF habis (timeout).'));
        }
      }
    }, 500);
  });

  try {
    return await Promise.race([streamPromise, timeoutPromise]);
  } finally {
    settled = true;
    if (pollId) clearInterval(pollId);
  }
}

/**
 * Fallback OCR / multimodal PDF extractor using Gemini Interactions API (streamed)
 * when pdfjs-dist extracts sparse or empty text (e.g. scanned PDFs or image-flattened exports).
 */
export async function extractPdfTextWithGeminiOcr(
  buffer: Buffer,
  fileName: string,
  pageCount: number,
  targetPages?: number[]
): Promise<string> {
  if (buffer.byteLength > 20 * 1024 * 1024) {
    throw new Error(
      'PDF hasil scan berukuran lebih dari 20 MB sehingga tidak dapat diproses OCR otomatis. Kompres PDF di bawah 20 MB atau unggah file DOCX / Google Docs.'
    );
  }

  const ai = getGeminiClient();
  const base64Pdf = buffer.toString('base64');
  const hasTargetedPages = Array.isArray(targetPages) && targetPages.length > 0;
  const isLargePdf = !hasTargetedPages && (pageCount > 8 || buffer.byteLength > 2 * 1024 * 1024);

  const pageRangeSummary = hasTargetedPages
    ? targetPages.slice(0, 80).join(', ')
    : '';

  const prompt = hasTargetedPages
    ? `Dokumen PDF terlampir ("${fileName}", ${pageCount} halaman) memiliki halaman-halaman yang berbentuk gambar/scan tanpa lapisan teks pada halaman: ${pageRangeSummary}.

Tugas Anda: Lakukan OCR pada HALAMAN-HALAMAN TERSEBUT (${pageRangeSummary}) agar seluruh bab (termasuk BAB I Pendahuluan, BAB II Tinjauan Pustaka/Landasan Teori, BAB III Metodologi, BAB IV Hasil & Pembahasan, dan BAB V Kesimpulan & Saran) terbaca lengkap.

Ketentuan wajib:
1. Awali teks setiap halaman yang Anda OCR dengan baris penanda tepat:
=== HALAMAN <nomor> ===
2. Transkripsikan teks asli pada halaman tersebut secara lengkap dan akurat, pertahankan judul BAB / sub-bab pada baris tersendiri (contoh: "BAB I PENDAHULUAN", "1.1 Latar Belakang", "BAB II TINJAUAN PUSTAKA", "BAB III METODOLOGI PENELITIAN", "BAB IV HASIL DAN PEMBAHASAN", "BAB V KESIMPULAN DAN SARAN").
3. Untuk tabel data atau hasil penelitian yang berisi angka, tulis ulang memakai pemisah "|".
4. Langsung keluarkan hasil transkripsi per halaman tanpa komentar pengantar. Jika seluruh halaman target benar-benar kosong, tulis tepat: [KOSONG]`
    : isLargePdf
    ? `Dokumen PDF terlampir ("${fileName}", ${pageCount} halaman) adalah naskah Tugas Akhir / Skripsi berbentuk scan/gambar.

Tugas Anda: Ekstrak isi SELURUH BAB dokumen secara seimbang, lengkap secara substansi, dan akurat tanpa mengarang informasi apa pun.

Ketentuan wajib:
1. Halaman Sampul, Identitas, Lembar Persetujuan, Lembar Pengesahan, dan Abstrak: transkripsikan identitas secara akurat (Judul Lengkap, Nama Mahasiswa, NIM, Program Studi, Fakultas, Universitas, Dosen Pembimbing 1 & 2, Tahun).
2. WAJIB mencakup SEMUA BAB (BAB I, BAB II, BAB III, BAB IV, dan BAB V): pertahankan setiap judul BAB & sub-bab penting pada baris tersendiri (misal "BAB I PENDAHULUAN", "BAB II TINJAUAN PUSTAKA", "BAB III METODOLOGI PENELITIAN", "BAB IV HASIL DAN PEMBAHASAN", "BAB V KESIMPULAN DAN SARAN"). Ekstrak teks dan poin inti dari BAB I (latar belakang, rumusan, tujuan, batasan), BAB II (landasan teori, penelitian terdahulu), BAB III (metodologi, dataset, perancangan), BAB IV (hasil, pengujian, pembahasan), dan BAB V (kesimpulan, saran) secara merata! Abaikan Daftar Pustaka dan Lampiran panjang.
3. Seluruh Tabel Data, Metrik Evaluasi, dan Confusion Matrix dengan angka nyata: transkripsikan ulang tabel tersebut secara utuh memakai pemisah "|" (contoh: "| Model | Akurasi | F1-Score |").
4. Langsung keluarkan teks hasil ekstraksi tanpa pengantar. Jika benar-benar kosong/tidak terbaca, tulis tepat: [KOSONG]`
    : `Dokumen PDF terlampir ("${fileName}", ${pageCount} halaman) adalah naskah Tugas Akhir / Skripsi berbentuk scan/gambar.

Tugas Anda: Lakukan OCR dan transkripsi teks yang benar-benar terlihat di dalam dokumen PDF secara akurat tanpa mengarang informasi apa pun.

Ketentuan format output:
1. Ekstrak secara berurutan: halaman sampul (Judul Lengkap, Nama Mahasiswa, NIM, Program Studi, Fakultas, Universitas, Dosen Pembimbing, Tahun), lembar persetujuan/pengesahan, abstrak, serta isi lengkap semua bab (BAB I, BAB II, BAB III, BAB IV, BAB V).
2. Pertahankan judul BAB / sub-bab pada baris tersendiri (contoh: "BAB I PENDAHULUAN", "1.1 Latar Belakang", "BAB II TINJAUAN PUSTAKA", "BAB III METODOLOGI PENELITIAN", "BAB IV HASIL DAN PEMBAHASAN", "BAB V KESIMPULAN DAN SARAN").
3. Untuk tabel data atau hasil penelitian yang berisi angka, tulis ulang memakai pemisah tanda pipa "|" (contoh: "| Kelas | Precision | Recall |").
4. Langsung keluarkan teks hasil ekstraksi tanpa komentar pengantar. Jika kosong/tidak terbaca sama sekali, tulis tepat: [KOSONG]`;

  let rawText = '';
  try {
    rawText = await runStreamedPdfOcr(ai, 'gemini-3.5-flash-lite', base64Pdf, prompt);
  } catch (primaryErr) {
    console.warn(
      '[ocr] gemini-3.5-flash-lite failed, retrying with gemini-helium:',
      primaryErr instanceof Error ? primaryErr.message : primaryErr
    );
    rawText = await runStreamedPdfOcr(ai, 'gemini-helium', base64Pdf, prompt);
  }

  const text = rawText.trim();
  if (!text || /^\[KOSONG\]$/i.test(text)) {
    return '';
  }
  return text;
}


