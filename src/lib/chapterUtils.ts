import type {
  ChapterKey,
  DeckConfig,
  DocumentChapterDigest,
  ExtractedDocument,
  ExtractedSection,
  SectionRole,
  SlideItem,
  SlideSectionKey,
} from '../types.ts';

export interface ChapterMeta {
  key: ChapterKey;
  roman: string;
  label: string;
  shortLabel: string;
  kicker: string;
  description: string;
  defaultShare: number;
  minSlides: number;
}

export const CHAPTER_ORDER: ChapterKey[] = ['bab1', 'bab2', 'bab3', 'bab4', 'bab5'];

export const CHAPTER_META: Record<ChapterKey, ChapterMeta> = {
  bab1: {
    key: 'bab1',
    roman: 'I',
    label: 'BAB I – Pendahuluan',
    shortLabel: 'BAB I',
    kicker: 'BAB I • PENDAHULUAN',
    description: 'Latar belakang, identifikasi/rumusan masalah, tujuan, manfaat, dan batasan masalah.',
    defaultShare: 0.2,
    minSlides: 1,
  },
  bab2: {
    key: 'bab2',
    roman: 'II',
    label: 'BAB II – Tinjauan Pustaka',
    shortLabel: 'BAB II',
    kicker: 'BAB II • TINJAUAN PUSTAKA',
    description: 'Penelitian terdahulu, landasan teori, konsep/metode utama, dan kerangka pemikiran.',
    defaultShare: 0.18,
    minSlides: 1,
  },
  bab3: {
    key: 'bab3',
    roman: 'III',
    label: 'BAB III – Metodologi Penelitian',
    shortLabel: 'BAB III',
    kicker: 'BAB III • METODOLOGI PENELITIAN',
    description: 'Pendekatan, objek, sumber & teknik data, tahapan, algoritma/rumus, perancangan, dan evaluasi.',
    defaultShare: 0.22,
    minSlides: 1,
  },
  bab4: {
    key: 'bab4',
    roman: 'IV',
    label: 'BAB IV – Hasil dan Pembahasan',
    shortLabel: 'BAB IV',
    kicker: 'BAB IV • HASIL DAN PEMBAHASAN',
    description: 'Implementasi, pengolahan data, hasil pengujian, analisis, evaluasi model, dan pembahasan.',
    defaultShare: 0.26,
    minSlides: 2,
  },
  bab5: {
    key: 'bab5',
    roman: 'V',
    label: 'BAB V – Penutup',
    shortLabel: 'BAB V',
    kicker: 'BAB V • PENUTUP',
    description: 'Kesimpulan penelitian yang menjawab rumusan masalah, saran, dan pengembangan lanjutan.',
    defaultShare: 0.14,
    minSlides: 2,
  },
};

export const SECTION_ROLE_LABELS: Record<SectionRole, string> = {
  bab1: 'BAB I – Pendahuluan',
  bab2: 'BAB II – Tinjauan Pustaka',
  bab3: 'BAB III – Metodologi Penelitian',
  bab4: 'BAB IV – Hasil & Pembahasan',
  bab5: 'BAB V – Penutup',
  front: 'Bagian Awal / Abstrak / Daftar Isi',
  back: 'Daftar Pustaka / Lampiran',
};

export function inferSectionRoleFromHeading(
  heading: string,
  chapterCode?: string,
  prevRole?: SectionRole
): SectionRole {
  const clean = heading.replace(/\s+/g, ' ').trim();
  const code = (chapterCode || '').toUpperCase().trim();

  // Explicit Back / Front matter
  if (
    /^(daftar\s+pustaka|referensi|bibliography|lampiran|appendix)/i.test(clean)
  ) {
    return 'back';
  }
  if (
    /^(halaman\s+awal|cover|lembar\s+(?:pengesahan|persetujuan)|kata\s+pengantar|daftar\s+(?:isi|tabel|gambar)|abstrak|abstract|ringkasan)\b/i.test(
      clean
    )
  ) {
    return 'front';
  }

  // Explicit BAB / CHAPTER Roman or Arabic numbering
  const babMatch =
    `${code} ${clean}`.match(/\b(?:BAB|CHAPTER)\s+(I{1,3}|IV|V|[1-5])\b/i);
  if (babMatch) {
    const num = babMatch[1].toUpperCase();
    if (num === 'I' || num === '1') return 'bab1';
    if (num === 'II' || num === '2') return 'bab2';
    if (num === 'III' || num === '3') return 'bab3';
    if (num === 'IV' || num === '4') return 'bab4';
    if (num === 'V' || num === '5') return 'bab5';
  }

  // Numbered sub-headings like 1.1, 2.3, 3.1.2, 4.2, 5.1
  const subNumMatch = `${code} ${clean}`.match(/\b([1-5])\.\d+/);
  if (subNumMatch) {
    const d = subNumMatch[1];
    if (d === '1') return 'bab1';
    if (d === '2') return 'bab2';
    if (d === '3') return 'bab3';
    if (d === '4') return 'bab4';
    if (d === '5') return 'bab5';
  }

  // Semantic thesis headings (for documents without "BAB X" prefixes)
  if (
    /^(?:pendahuluan|latar\s+belakang|rumusan\s+masalah|identifikasi\s+masalah|tujuan\s+penelitian|manfaat\s+penelitian|batasan\s+masalah)\b/i.test(
      clean
    )
  ) {
    return 'bab1';
  }
  if (
    /^(?:tinjauan\s+pustaka|landasan\s+teori|kajian\s+(?:pustaka|literatur|teori)|studi\s+literatur|penelitian\s+terdahulu|kerangka\s+(?:pemikiran|konseptual))\b/i.test(
      clean
    )
  ) {
    return 'bab2';
  }
  if (
    /^(?:metodologi(?:\s+penelitian)?|metode\s+penelitian|analisis\s+dan\s+perancangan|perancangan\s+sistem|desain\s+penelitian|alur\s+penelitian)\b/i.test(
      clean
    )
  ) {
    return 'bab3';
  }
  if (
    /^(?:hasil\s+(?:dan\s+)?pembahasan|hasil\s+penelitian|implementasi(?:\s+dan\s+pengujian)?|pengujian\s+dan\s+evaluasi|pembahasan|analisis\s+hasil)\b/i.test(
      clean
    )
  ) {
    return 'bab4';
  }
  if (
    /^(?:penutup|kesimpulan\s+dan\s+saran|kesimpulan|simpulan|saran)\b/i.test(clean)
  ) {
    return 'bab5';
  }

  if (prevRole && prevRole !== 'front' && prevRole !== 'back') {
    return prevRole;
  }

  // Deeper semantic check in heading
  if (/latar\s+belakang|rumusan\s+masalah|tujuan\s+penelitian|batasan/i.test(clean)) return 'bab1';
  if (/tinjauan\s+pustaka|landasan\s+teori|penelitian\s+terdahulu|teori/i.test(clean)) return 'bab2';
  if (/metodologi|pengumpulan\s+data|tahapan\s+penelitian|perancangan|arsitektur/i.test(clean)) return 'bab3';
  if (/implementasi|pengujian|evaluasi|hasil|pembahasan/i.test(clean)) return 'bab4';
  if (/kesimpulan|simpulan|saran|penutup/i.test(clean)) return 'bab5';

  return prevRole ?? 'front';
}

export function assignChapterRolesToSections(
  sections: ExtractedSection[],
  overrides?: Record<string, SectionRole>
): ExtractedSection[] {
  let prevRole: SectionRole = 'front';
  return sections.map((sec) => {
    const manual = overrides?.[sec.id];
    const role = manual ?? sec.chapterGroup ?? inferSectionRoleFromHeading(sec.heading, sec.chapterCode, prevRole);
    if (!manual) {
      prevRole = role;
    } else {
      prevRole = manual;
    }
    return {
      ...sec,
      chapterGroup: role,
    };
  });
}

function buildFallbackSummary(chapterKey: ChapterKey, sections: ExtractedSection[]): string {
  const combined = sections
    .map((s) => s.fullText)
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!combined) {
    return `${CHAPTER_META[chapterKey].label} belum terdeteksi atau belum memiliki teks isi yang terbaca.`;
  }
  const sentences = combined
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);
  if (sentences.length > 0) {
    return sentences.slice(0, 2).join(' ').slice(0, 280);
  }
  return combined.slice(0, 280);
}

function buildPlannedSlideTitles(
  chapterKey: ChapterKey,
  subheadings: string[],
  count: number
): string[] {
  const defaults: Record<ChapterKey, string[]> = {
    bab1: [
      'Latar Belakang & Konteks Masalah',
      'Rumusan Masalah, Tujuan & Batasan',
      'Manfaat & Kontribusi Penelitian',
    ],
    bab2: [
      'Penelitian Terdahulu & State of the Art',
      'Landasan Teori & Metode Utama',
      'Kerangka Pemikiran Penelitian',
    ],
    bab3: [
      'Alur Metodologi & Tahapan Penelitian',
      'Dataset, Metode & Perancangan Sistem',
      'Teknik Pengujian & Metrik Evaluasi',
    ],
    bab4: [
      'Implementasi & Pengolahan Data',
      'Hasil Pengujian & Visualisasi Data',
      'Evaluasi Model & Pembahasan Hasil',
    ],
    bab5: [
      'Kesimpulan Penelitian',
      'Saran & Pengembangan Lanjutan',
    ],
  };

  const base = [...defaults[chapterKey]];
  if (subheadings.length > 0 && count > base.length) {
    for (const sub of subheadings) {
      if (base.length >= count) break;
      const cleanSub = sub.replace(/^\d+(?:\.\d+)*\s*/, '').trim();
      if (cleanSub && !base.some((b) => b.toLowerCase().includes(cleanSub.toLowerCase()))) {
        base.push(cleanSub);
      }
    }
  }
  return base.slice(0, Math.max(1, count));
}

export function computeChapterSlideAllocation(
  digests: DocumentChapterDigest[],
  totalSlides: number,
  enabledChapters?: ChapterKey[],
  customCounts?: Partial<Record<ChapterKey, number>>,
  chapterMode: 'auto' | 'custom' = 'auto'
): Record<ChapterKey, number> {
  const enabledSet = new Set<ChapterKey>(
    enabledChapters && enabledChapters.length > 0 ? enabledChapters : CHAPTER_ORDER
  );
  // Reserve 2 slides for Cover + Closing (Terima Kasih / Tanya Jawab)
  const bodyBudget = Math.max(5, Math.round(totalSlides || 15) - 2);

  if (chapterMode === 'custom' && customCounts) {
    const out: Record<ChapterKey, number> = { bab1: 0, bab2: 0, bab3: 0, bab4: 0, bab5: 0 };
    for (const key of CHAPTER_ORDER) {
      if (!enabledSet.has(key)) continue;
      const val = Number(customCounts[key]);
      out[key] = Number.isFinite(val) && val >= 1 ? Math.min(15, Math.round(val)) : CHAPTER_META[key].minSlides;
    }
    return out;
  }

  const activeKeys = CHAPTER_ORDER.filter((key) => enabledSet.has(key));
  const out: Record<ChapterKey, number> = { bab1: 0, bab2: 0, bab3: 0, bab4: 0, bab5: 0 };
  if (activeKeys.length === 0) return out;

  const wordMap = new Map<ChapterKey, number>();
  let totalWords = 0;
  for (const key of activeKeys) {
    const d = digests.find((item) => item.key === key);
    const w = d && d.detected ? Math.max(120, d.wordCount) : 120;
    wordMap.set(key, w);
    totalWords += w;
  }

  // First allocate minimum slides per active chapter (ensuring BAB V gets 2 for Kesimpulan & Saran when budget >= 7)
  let remaining = bodyBudget;
  for (const key of activeKeys) {
    const min =
      key === 'bab5' && bodyBudget >= 7 ? 2 : key === 'bab4' && bodyBudget >= 9 ? 2 : 1;
    const give = Math.min(min, Math.max(1, remaining));
    out[key] = give;
    remaining = Math.max(0, remaining - give);
  }

  // Distribute remaining slides proportionally blending default thesis weighting + chapter word count
  while (remaining > 0) {
    let bestKey = activeKeys[0];
    let bestScore = -1;
    for (const key of activeKeys) {
      const wordWeight = (wordMap.get(key) ?? 120) / Math.max(1, totalWords);
      const targetWeight = CHAPTER_META[key].defaultShare * 0.55 + wordWeight * 0.45;
      const desiredSlides = targetWeight * bodyBudget;
      const deficit = desiredSlides - out[key];
      if (deficit > bestScore) {
        bestScore = deficit;
        bestKey = key;
      }
    }
    out[bestKey] += 1;
    remaining -= 1;
  }

  return out;
}

export function buildChapterDigestsFromDocument(
  doc: ExtractedDocument,
  config?: Partial<DeckConfig>
): DocumentChapterDigest[] {
  const sections = assignChapterRolesToSections(
    doc.sections,
    config?.chapterMappingOverrides
  );
  const existingSummaryMap = new Map(
    (doc.chapterDigests ?? []).map((d) => [d.key, d.summary])
  );

  const rawDigests: DocumentChapterDigest[] = CHAPTER_ORDER.map((key) => {
    const matched = sections.filter((s) => s.chapterGroup === key);
    const wordCount = matched.reduce((acc, s) => acc + (s.wordCount || 0), 0);
    const detected = matched.length > 0 && (wordCount >= 15 || matched.some((m) => m.fullText.trim().length >= 30));
    const subheadings = matched
      .filter((s) => s.level >= 2 || (matched.length > 1 && !/^(?:BAB|CHAPTER)\s+[IVXLC0-9]+$/i.test(s.heading)))
      .map((s) => s.heading)
      .slice(0, 12);

    const existingSummary = existingSummaryMap.get(key);
    const summary =
      detected && existingSummary && !existingSummary.includes('belum terdeteksi')
        ? existingSummary
        : buildFallbackSummary(key, matched);

    return {
      key,
      label: CHAPTER_META[key].label,
      shortLabel: CHAPTER_META[key].shortLabel,
      detected,
      wordCount,
      subheadings,
      summary,
      plannedSlidePreviews: [],
    };
  });

  const alloc = computeChapterSlideAllocation(
    rawDigests,
    config?.targetSlideCount ?? 15,
    config?.enabledChapters,
    config?.chapterSlideCounts,
    config?.chapterMode ?? 'auto'
  );

  return rawDigests.map((d) => ({
    ...d,
    plannedSlidePreviews: buildPlannedSlideTitles(d.key, d.subheadings, alloc[d.key] || 1),
  }));
}

export function slideSectionKeyToChapter(
  sectionKey: SlideSectionKey,
  kicker?: string,
  title?: string
): ChapterKey | null {
  const combinedKicker = `${kicker || ''} ${title || ''}`.toUpperCase();
  if (/\bBAB\s+I\b(?!I|V)/.test(combinedKicker)) return 'bab1';
  if (/\bBAB\s+II\b(?!I)/.test(combinedKicker)) return 'bab2';
  if (/\bBAB\s+III\b/.test(combinedKicker)) return 'bab3';
  if (/\bBAB\s+IV\b/.test(combinedKicker)) return 'bab4';
  if (/\bBAB\s+V\b/.test(combinedKicker)) return 'bab5';

  switch (sectionKey) {
    case 'background':
    case 'problem_identification':
    case 'problem_formulation':
    case 'objectives':
    case 'benefits':
    case 'scope':
      return 'bab1';
    case 'theory':
    case 'prior_research':
      return 'bab2';
    case 'methodology':
    case 'stages':
    case 'dataset':
    case 'algorithm':
      return 'bab3';
    case 'implementation':
    case 'results':
    case 'evaluation':
    case 'analysis':
      return 'bab4';
    case 'conclusion':
    case 'recommendations':
      return 'bab5';
    default:
      return null;
  }
}
