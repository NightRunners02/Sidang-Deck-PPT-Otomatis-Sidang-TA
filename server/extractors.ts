import crypto from 'crypto';
import mammoth from 'mammoth';
import type {
  ExtractedDocument,
  ExtractedFigure,
  ExtractedSection,
  ExtractedTable,
} from '../src/types.ts';
import {
  assignChapterRolesToSections,
  buildChapterDigestsFromDocument,
} from '../src/lib/chapterUtils.ts';
import { normalizeStudyProgram } from '../src/lib/textNormalize.ts';
import { extractPdfTextWithGeminiOcr } from './gemini.ts';

function normalizeWhitespace(input: string): string {
  return input
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

const CHAPTER_REGEX = /^(BAB\s+[IVXLC0-9]+(?:\s*[:.\-–]?\s*.*)?|CHAPTER\s+[IVXLC0-9]+(?:\s*[:.\-–]?\s*.*)?)$/i;
const SUB_HEADING_REGEX = /^(\d+\.\d+(?:\.\d+)?)\s+([A-ZÀ-Ž][^\n]{2,110})$/;
const LETTER_SUBHEADING_REGEX = /^([A-H]|[1-9])\.\s+([A-ZÀ-Ž][^\n]{3,85})$/;
const STANDALONE_HEADINGS = new Set([
  'ABSTRAK',
  'ABSTRACT',
  'RINGKASAN',
  'PENDAHULUAN',
  'TINJAUAN PUSTAKA',
  'LANDASAN TEORI',
  'KAJIAN PUSTAKA',
  'STUDI LITERATUR',
  'PENELITIAN TERDAHULU',
  'KERANGKA PEMIKIRAN',
  'KERANGKA KONSEPTUAL',
  'METODOLOGI PENELITIAN',
  'METODE PENELITIAN',
  'ANALISIS DAN PERANCANGAN',
  'PERANCANGAN SISTEM',
  'IMPLEMENTASI',
  'IMPLEMENTASI DAN PENGUJIAN',
  'HASIL DAN PEMBAHASAN',
  'HASIL PENELITIAN',
  'PENGUJIAN DAN EVALUASI',
  'KESIMPULAN DAN SARAN',
  'KESIMPULAN',
  'SIMPULAN',
  'PENUTUP',
  'SARAN',
  'DAFTAR PUSTAKA',
  'REFERENSI',
  'LAMPIRAN',
  'KATA PENGANTAR',
  'DAFTAR ISI',
  'DAFTAR GAMBAR',
  'DAFTAR TABEL',
]);

const UNNUMBERED_SUBHEADINGS = new Set([
  'LATAR BELAKANG',
  'LATAR BELAKANG MASALAH',
  'IDENTIFIKASI MASALAH',
  'RUMUSAN MASALAH',
  'BATASAN MASALAH',
  'RUANG LINGKUP',
  'TUJUAN PENELITIAN',
  'MANFAAT PENELITIAN',
  'PENELITIAN TERDAHULU',
  'LANDASAN TEORI',
  'KERANGKA PEMIKIRAN',
  'KERANGKA KONSEPTUAL',
  'JENIS DAN PENDEKATAN PENELITIAN',
  'JENIS PENELITIAN',
  'OBJEK PENELITIAN',
  'SUBJEK PENELITIAN',
  'TEKNIK PENGUMPULAN DATA',
  'SUMBER DATA',
  'TAHAPAN PENELITIAN',
  'ALUR PENELITIAN',
  'ARSITEKTUR SISTEM',
  'DESAIN SISTEM',
  'PENGOLAHAN DATA',
  'PREPROCESSING',
  'TEKNIK PENGUJIAN',
  'SKENARIO PENGUJIAN',
  'EVALUASI MODEL',
  'IMPLEMENTASI SISTEM',
  'HASIL PENGUJIAN',
  'ANALISIS HASIL',
  'PEMBAHASAN',
  'PENGEMBANGAN PENELITIAN SELANJUTNYA',
]);

function normalizeSpacedChapterPrefix(line: string): string {
  return line
    .replace(/^B\s+A\s+B\s+/i, 'BAB ')
    .replace(/^C\s+H\s+A\s+P\s+T\s+E\s+R\s+/i, 'CHAPTER ')
    .trim();
}

function detectHeading(line: string): { heading: string; level: number; chapterCode?: string } | null {
  const trimmed = normalizeSpacedChapterPrefix(line.trim());
  if (trimmed.length < 3 || trimmed.length > 130) return null;

  if (CHAPTER_REGEX.test(trimmed)) {
    const codeMatch = trimmed.match(/^(BAB|CHAPTER)\s+([IVXLC0-9]+)/i);
    return {
      heading: trimmed,
      level: 1,
      chapterCode: codeMatch ? `${codeMatch[1].toUpperCase()} ${codeMatch[2].toUpperCase()}` : undefined,
    };
  }

  const normalizedUpper = trimmed.replace(/[:.\s]+$/, '').toUpperCase();
  if (STANDALONE_HEADINGS.has(normalizedUpper)) {
    return { heading: trimmed, level: 1 };
  }
  if (UNNUMBERED_SUBHEADINGS.has(normalizedUpper)) {
    return { heading: trimmed, level: 2 };
  }

  const subMatch = trimmed.match(SUB_HEADING_REGEX);
  if (subMatch && !/[.,;]$/.test(trimmed)) {
    const code = subMatch[1];
    const dots = (code.match(/\./g) ?? []).length;
    if (dots <= 2 && trimmed.length <= 100) {
      return { heading: trimmed, level: dots + 1, chapterCode: code };
    }
  }

  const letterMatch = trimmed.match(LETTER_SUBHEADING_REGEX);
  if (letterMatch && !/[.,;?!]$/.test(trimmed) && trimmed.split(/\s+/).length <= 9) {
    return { heading: trimmed, level: 2, chapterCode: letterMatch[1] };
  }

  return null;
}

function isLikelyTocLine(text: string, inToc: boolean): boolean {
  if (/(?:\.{2,}|(?:\.\s){2,})\s*(?:\d+|[ivxlcdm]+)$/i.test(text)) return true;
  if (/\s{3,}(?:\d{1,4}|[ivxlcdm]{1,6})$/i.test(text)) return true;
  if (inToc) {
    if (/^(?:BAB|CHAPTER)\s+[IVXLC0-9]+\s*$/i.test(text)) return false;
    // Inside Daftar Isi, lines like "BAB I PENDAHULUAN 1" or "2.1 Tinjauan Pustaka 14" end with a page number
    if (/[A-Za-zÀ-ž]\s+(?:\d{1,4}|[ivxlcdm]{1,6})$/i.test(text) && !/^(?:BAB|CHAPTER)\s+[IVXLC0-9]+$/i.test(text)) {
      return true;
    }
  }
  return false;
}

function buildSectionsFromLines(
  lines: { text: string; page?: number; forceHeadingLevel?: number }[]
): ExtractedSection[] {
  const sections: ExtractedSection[] = [];
  let inToc = false;
  let current: {
    heading: string;
    level: number;
    chapterCode?: string;
    pageEstimate?: number;
    bodyLines: string[];
  } = {
    heading: 'Halaman Awal & Identitas',
    level: 1,
    pageEstimate: lines[0]?.page ?? 1,
    bodyLines: [],
  };

  const flush = () => {
    const fullText = normalizeWhitespace(current.bodyLines.join('\n'));
    if (!fullText && current.heading === 'Halaman Awal & Identitas') return;
    if (!fullText && sections.length > 0 && sections[sections.length - 1].heading === current.heading) return;

    sections.push({
      id: `sec-${sections.length + 1}`,
      heading: current.heading.slice(0, 140),
      level: current.level,
      chapterCode: current.chapterCode,
      pageEstimate: current.pageEstimate,
      wordCount: countWords(fullText),
      contentPreview: fullText.slice(0, 320).replace(/\n+/g, ' '),
      fullText,
    });
  };

  for (const item of lines) {
    const text = item.text.trim();
    if (!text) continue;

    if (item.forceHeadingLevel) {
      const normalized = normalizeSpacedChapterPrefix(text);
      const detected = detectHeading(normalized);
      const tocHeading = /^daftar\s+(isi|tabel|gambar|lampiran)\b/i.test(normalized);
      if (current.bodyLines.length > 0 || current.heading !== 'Halaman Awal & Identitas') {
        flush();
      }
      inToc = tocHeading;
      current = {
        heading: detected?.heading ?? normalized,
        level: detected?.level ?? item.forceHeadingLevel,
        chapterCode: detected?.chapterCode,
        pageEstimate: item.page,
        bodyLines: [],
      };
      continue;
    }

    const normalized = normalizeSpacedChapterPrefix(text);

    // If previous line was bare "BAB I" / "BAB II" / "BAB III" / "BAB IV", merge the next short chapter title line
    if (
      !inToc &&
      current.bodyLines.length === 0 &&
      current.chapterCode &&
      /^(?:BAB|CHAPTER)\s+[IVXLC0-9]+\s*[:.\-–]?$/i.test(current.heading) &&
      normalized.length >= 4 &&
      normalized.length <= 95 &&
      !/^\d+\.\d+/.test(normalized) &&
      !CHAPTER_REGEX.test(normalized) &&
      !isLikelyTocLine(normalized, false)
    ) {
      current.heading = `${current.heading.replace(/[:.\-–]+$/, '').trim()} ${normalized}`.trim();
      continue;
    }

    const isTocEntry = isLikelyTocLine(normalized, inToc);
    if (inToc && !isTocEntry && normalized.length > 100) {
      inToc = false;
    }

    const detected = isTocEntry ? null : detectHeading(normalized);
    if (detected) {
      // Combine "BAB I" followed immediately by standalone heading (e.g. "PENDAHULUAN")
      if (
        current.bodyLines.length === 0 &&
        current.chapterCode &&
        current.heading.length <= 14 &&
        detected.level === 1 &&
        !detected.chapterCode
      ) {
        current.heading = `${current.heading} ${detected.heading}`.trim();
        inToc = false;
        continue;
      }

      if (current.bodyLines.length > 0 || current.heading !== 'Halaman Awal & Identitas') {
        flush();
      }
      inToc = /^daftar\s+(isi|tabel|gambar|lampiran)\b/i.test(detected.heading);
      current = {
        heading: detected.heading,
        level: detected.level,
        chapterCode: detected.chapterCode,
        pageEstimate: item.page,
        bodyLines: [],
      };
    } else {
      current.bodyLines.push(text);
    }
  }
  flush();

  // Merge tiny consecutive heading-only sections or keep clean list without dropping later chapters
  const meaningful = sections.filter((s) => s.wordCount > 0 || s.level === 1);
  if (meaningful.length === 0) {
    const fallbackText = normalizeWhitespace(lines.map((l) => l.text).join('\n'));
    return [
      {
        id: 'sec-1',
        heading: 'Isi Dokumen',
        level: 1,
        pageEstimate: 1,
        wordCount: countWords(fallbackText),
        contentPreview: fallbackText.slice(0, 320).replace(/\n+/g, ' '),
        fullText: fallbackText,
      },
    ];
  }

  // If document has > 140 fine-grained sub-subsections, keep all level 1-2 sections and fold level 3+ so later chapters are never dropped
  let balanced = meaningful;
  if (balanced.length > 140) {
    const folded: ExtractedSection[] = [];
    for (const sec of balanced) {
      if (sec.level >= 3 && folded.length > 0) {
        const prev = folded[folded.length - 1];
        const mergedText = normalizeWhitespace(`${prev.fullText}\n\n${sec.heading}\n${sec.fullText}`);
        prev.fullText = mergedText;
        prev.wordCount = countWords(mergedText);
        prev.contentPreview = mergedText.slice(0, 320).replace(/\n+/g, ' ');
      } else {
        folded.push({ ...sec });
      }
    }
    balanced = folded;
  }

  return balanced.slice(0, 160).map((sec, idx) => ({ ...sec, id: `sec-${idx + 1}` }));
}

function detectFiguresAndTableRefs(fullText: string): {
  figures: ExtractedFigure[];
  tableCaptions: string[];
} {
  const figures: ExtractedFigure[] = [];
  const tableCaptions: string[] = [];
  const seenFig = new Set<string>();
  const seenTbl = new Set<string>();

  const figRegex = /\b((?:Gambar|Figure|Fig\.?)\s+\d+(?:\.\d+)*)\s*[:.\-–]?\s*([^\n]{3,110})/gi;
  let m: RegExpExecArray | null;
  while ((m = figRegex.exec(fullText)) !== null && figures.length < 30) {
    const label = m[1].replace(/\s+/g, ' ').trim();
    const key = label.toLowerCase();
    if (seenFig.has(key)) continue;
    const caption = m[2].replace(/\.{2,}\s*\d+$/, '').trim();
    if (caption.length < 4 || /^\d+$/.test(caption)) continue;
    seenFig.add(key);
    figures.push({ label, caption: caption.slice(0, 120) });
  }

  const tblRegex = /\b((?:Tabel|Table)\s+\d+(?:\.\d+)*)\s*[:.\-–]?\s*([^\n]{3,110})/gi;
  while ((m = tblRegex.exec(fullText)) !== null && tableCaptions.length < 25) {
    const label = m[1].replace(/\s+/g, ' ').trim();
    const key = label.toLowerCase();
    if (seenTbl.has(key)) continue;
    const caption = m[2].replace(/\.{2,}\s*\d+$/, '').trim();
    if (caption.length < 4 || /^\d+$/.test(caption)) continue;
    seenTbl.add(key);
    tableCaptions.push(`${label}: ${caption.slice(0, 100)}`);
  }

  return { figures, tableCaptions };
}

function extractCoverMetadata(fullText: string, fileName: string) {
  // Inspect front matter (cover, identity, approval/persetujuan, validation/pengesahan)
  const head = fullText.slice(0, 12000);
  const coverHead = fullText.slice(0, 3200);
  const lines = coverHead
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Detect NIM / Student ID
  const nimMatch = head.match(
    /(?:NIM|NPM|NRP|No\.?\s*Induk(?:\s*Mahasiswa)?|Student\s*ID)\s*[:.\-]?\s*([0-9][A-Z0-9./-]{5,24})/i
  );
  const detectedNim = nimMatch ? nimMatch[1].trim() : '';

  // Detect Student Name (prioritize explicit cover/identity labels)
  let detectedAuthor = '';
  const authorPatterns = [
    /(?:Disusun\s+Oleh|Oleh|Nama\s*Mahasiswa|Nama\s*Lengkap|Penulis|Author)\s*[:.\-]?\s*\n?\s*([A-ZÀ-Ž][A-Za-zÀ-ž'.,\s]{2,55})/i,
    /(?:Nama)\s*[:.\-]\s*([A-ZÀ-Ž][A-Za-zÀ-ž'.,\s]{2,55})/i,
  ];
  for (const pat of authorPatterns) {
    const m = head.match(pat);
    if (!m) continue;
    const candidate = m[1]
      .split('\n')[0]
      .replace(/\b(NIM|NPM|NRP|Program|Fakultas|Universitas|Dosen)\b.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (
      candidate.length >= 3 &&
      candidate.length <= 55 &&
      !/^(SKRIPSI|TUGAS|PROPOSAL|FAKULTAS|UNIVERSITAS|PROGRAM|JURUSAN|LEMBAR|HALAMAN)/i.test(candidate)
    ) {
      detectedAuthor = candidate;
      break;
    }
  }

  // Detect Advisors strictly excluding examiners (penguji), dean, kaprodi
  const advisorExclusion = /\b(penguji|dekan|ketua\s+program|kaprodi|kajur|mengetahui|menyetujui|sekretaris|nik|nip|nidn)\b/i;
  const lineList = head.split('\n').map((l) => l.trim()).filter(Boolean);
  const advisorCandidates: string[] = [];
  for (let i = 0; i < lineList.length; i++) {
    const line = lineList[i];
    if (advisorExclusion.test(line) && !/pembimbing/i.test(line)) continue;
    const m = line.match(
      /^(?:Dosen\s+Pembimbing(?:\s*(?:I|1|II|2|Utama|Pendamping))?|Pembimbing(?:\s*(?:I|1|II|2|Utama|Pendamping))?|Supervisor)\s*[:.\-]?\s*(.*)$/i
    );
    if (!m) continue;
    if (/penguji/i.test(line)) continue;
    let candidate = m[1].replace(/\b(NIP|NIDN|NIM)\b.*$/i, '').trim();
    // Handle label on one line and name on the next line
    if ((!candidate || /^[:.\-]+$/.test(candidate)) && i + 1 < lineList.length) {
      const next = lineList[i + 1];
      if (!advisorExclusion.test(next) && !/^\d{6,}/.test(next)) {
        candidate = next.replace(/\b(NIP|NIDN|NIM)\b.*$/i, '').trim();
      }
    }
    if (
      candidate.length >= 4 &&
      candidate.length <= 75 &&
      !/^(dan|atau|sebagai|mengetahui|menyetujui)$/i.test(candidate) &&
      !advisorExclusion.test(candidate)
    ) {
      advisorCandidates.push(candidate);
    }
  }
  const uniqueAdvisors = [...new Set(advisorCandidates)];
  const detectedAdvisor1 = uniqueAdvisors[0] ?? '';
  const detectedAdvisor2 = uniqueAdvisors[1] ?? '';

  // Detect Study Program, Faculty, Institution
  const prodiMatch = head.match(
    /(?:Program\s+Studi|Prodi|Jurusan|Department\s+of)\s*[:.\-]?\s*([A-Za-zÀ-ž\s&()-]{3,65})/i
  );
  const rawProgram = prodiMatch
    ? prodiMatch[1].split('\n')[0].replace(/\b(FAKULTAS|UNIVERSITAS|INSTITUT)\b.*$/i, '').trim()
    : '';
  const detectedProgram = normalizeStudyProgram(rawProgram);

  const facMatch = head.match(
    /(FAKULTAS\s+[A-ZÀ-Ž\s&()-]{3,65}|Fakultas\s+[A-Za-zÀ-ž\s&()-]{3,65})/
  );
  const detectedFaculty = facMatch ? facMatch[1].split('\n')[0].trim() : '';

  const instMatch = head.match(
    /((?:UNIVERSITAS|INSTITUT|POLITEKNIK|SEKOLAH\s+TINGGI|UNIVERSITY|INSTITUTE)\s+[A-ZÀ-Ž\s&.'()-]{3,75})/i
  );
  const detectedInstitution = instMatch ? instMatch[1].split('\n')[0].trim() : '';

  // Detect Year (2015–2030); leave empty if genuinely absent
  const yearMatch = coverHead.match(/\b(201[5-9]|202[0-9]|2030)\b/) || head.match(/\b(201[5-9]|202[0-9]|2030)\b/);
  const detectedYear = yearMatch ? yearMatch[1] : '';

  // Detect Title (collect contiguous title block from cover, stop before author/pengesahan/BAB)
  let detectedTitle = '';
  const titleSkip =
    /^(SKRIPSI|TUGAS\s+AKHIR|THESIS|PROPOSAL|LAPORAN|DISUSUN|OLEH|PROGRAM\s+STUDI|PRODI|FAKULTAS|UNIVERSITAS|INSTITUT|POLITEKNIK|KEMENTERIAN|HALAMAN|LEMBAR|ABSTRAK|ABSTRACT|DAFTAR|BAB\s+|DIAJUKAN|SEBAGAI|UNTUK|MEMENUHI|MALANG|PENGESAHAN|PERSETUJUAN|DEKAN|KAPRODI|KETUA\s+PROGRAM)/i;
  const titleStop = /^(OLEH|DISUSUN|PROGRAM\s+STUDI|PRODI|FAKULTAS|UNIVERSITAS|LEMBAR|HALAMAN|ABSTRAK|BAB\s+|PENGAJUAN|DIAJUKAN|PENGESAHAN|PERSETUJUAN)/i;
  const candidateLines: string[] = [];
  for (const l of lines.slice(0, 22)) {
    if (candidateLines.length > 0 && (titleStop.test(l) || /\b(NIM|NPM|NRP|NIP|NIDN|Dosen|Pembimbing|Penguji|Dekan|Kaprodi)\b/i.test(l))) {
      break;
    }
    if (titleSkip.test(l)) continue;
    if (/\b(NIM|NPM|NRP|NIP|NIDN|Dosen|Pembimbing|Penguji|Dekan|Kaprodi|Mengetahui|Menyetujui)\b/i.test(l)) continue;
    if (l.length >= 12 && l.length <= 180 && !/^\d+$/.test(l)) {
      candidateLines.push(l);
      if (candidateLines.length >= 3) break;
    }
  }
  if (candidateLines.length > 0) {
    detectedTitle = candidateLines.join(' ').replace(/\s+/g, ' ').trim();
  }
  if (!detectedTitle) {
    detectedTitle = fileName
      .replace(/\.(pdf|docx?)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();
  }

  return {
    detectedTitle: detectedTitle.slice(0, 260),
    detectedAuthor,
    detectedNim,
    detectedAdvisor1,
    detectedAdvisor2,
    detectedProgram,
    detectedFaculty,
    detectedInstitution,
    detectedYear,
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlTags(str: string): string {
  return decodeHtmlEntities(str.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function extractTablesFromHtml(html: string): ExtractedTable[] {
  const tables: ExtractedTable[] = [];
  const tableMatches = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];

  for (let t = 0; t < tableMatches.length && tables.length < 15; t++) {
    const tblHtml = tableMatches[t];
    const rowMatches = tblHtml.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
    const parsedRows: string[][] = [];

    for (const rHtml of rowMatches) {
      const cellMatches = rHtml.match(/<(?:td|th)[^>]*>[\s\S]*?<\/(?:td|th)>/gi) ?? [];
      const row = cellMatches.map((c) => stripHtmlTags(c).slice(0, 140));
      if (row.some((c) => c.length > 0)) {
        parsedRows.push(row);
      }
    }

    if (parsedRows.length >= 2 && parsedRows[0].length >= 2) {
      tables.push({
        id: `tbl-${tables.length + 1}`,
        title: `Tabel ${tables.length + 1}`,
        headers: parsedRows[0],
        rows: parsedRows.slice(1, 25),
      });
    }
  }
  return tables;
}

function extractPipeTablesFromText(fullText: string): ExtractedTable[] {
  const tables: ExtractedTable[] = [];
  const lines = fullText.split('\n');
  let block: string[][] = [];

  const flushBlock = () => {
    if (block.length >= 2 && block[0].length >= 2 && tables.length < 15) {
      tables.push({
        id: `tbl-${tables.length + 1}`,
        title: `Tabel ${tables.length + 1}`,
        headers: block[0],
        rows: block.slice(1, 25),
      });
    }
    block = [];
  };

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (/^\|.+\|$/.test(trimmed) || (trimmed.split('|').length >= 3 && !trimmed.includes('http'))) {
      const cells = trimmed
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim().slice(0, 140));
      const isSeparator = cells.every((c) => /^[:\-—\s]+$/.test(c));
      if (!isSeparator && cells.some((c) => c.length > 0)) {
        block.push(cells);
      }
    } else if (block.length > 0) {
      flushBlock();
    }
  }
  flushBlock();
  return tables;
}

export async function extractPdfDocument(buffer: Buffer, fileName: string): Promise<ExtractedDocument> {
  const warnings: string[] = [];
  // Load legacy build of pdfjs-dist safely for Node.js ESM
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');

  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    verbosity: 0,
  });
  try {
    doc = await loadingTask.promise;
  } catch (err: unknown) {
    await loadingTask.destroy().catch(() => {});
    const msg = err instanceof Error ? err.message : String(err);
    if (/password/i.test(msg)) {
      throw new Error('File PDF dilindungi kata sandi. Harap hapus proteksi kata sandi terlebih dahulu.');
    }
    throw new Error('File PDF rusak atau tidak dapat dibaca. Pastikan file PDF valid dan tidak korup.');
  }

  const pageCount = doc.numPages;
  if (pageCount <= 0) {
    throw new Error('Dokumen PDF tidak memiliki halaman yang dapat dibaca.');
  }

  const structuredLines: { text: string; page: number; forceHeadingLevel?: number }[] = [];
  const allPageTexts: string[] = [];
  const pageWordCounts: number[] = [];
  const sparseVisualPages: number[] = [];
  const fontSizeSamples: number[] = [];
  const rawLineObjects: { text: string; page: number; maxFontSize: number; isBold: boolean }[] = [];
  let hasVisualContent = false;
  const visualOps = new Set<number>([
    pdfjs.OPS.paintImageXObject,
    pdfjs.OPS.paintInlineImageXObject,
    pdfjs.OPS.paintImageMaskXObject,
    pdfjs.OPS.paintFormXObjectBegin,
    pdfjs.OPS.stroke,
    pdfjs.OPS.fill,
    pdfjs.OPS.eoFill,
  ]);

  for (let p = 1; p <= pageCount; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const styles = (content.styles ?? {}) as Record<string, { fontFamily?: string }>;
    // Group text items by approximate Y coordinate into logical lines
    const lineBuckets = new Map<number, { x: number; str: string; h: number; bold: boolean }[]>();
    for (const rawItem of content.items) {
      if (!('str' in rawItem) || !rawItem.str) continue;
      const y = Math.round(rawItem.transform[5] / 3) * 3;
      const x = rawItem.transform[4];
      const h = Math.max(Math.abs(rawItem.height || 0), Math.hypot(rawItem.transform[0], rawItem.transform[1]));
      if (h > 4 && h < 48 && rawItem.str.trim().length > 2) {
        fontSizeSamples.push(h);
      }
      const styleFont = styles[rawItem.fontName]?.fontFamily ?? '';
      const bold = /bold|black|heavy|demi/i.test(`${rawItem.fontName || ''} ${styleFont}`);
      const bucket = lineBuckets.get(y) ?? [];
      bucket.push({ x, str: rawItem.str, h, bold });
      lineBuckets.set(y, bucket);
    }

    const sortedYs = [...lineBuckets.keys()].sort((a, b) => b - a);
    const pageLines: string[] = [];
    for (const y of sortedYs) {
      const items = lineBuckets.get(y)!.sort((a, b) => a.x - b.x);
      const joined = items
        .map((i) => i.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (joined) {
        const maxFontSize = items.reduce((mx, i) => Math.max(mx, i.h), 0);
        const isBold = items.length > 0 && items.filter((i) => i.bold).length >= Math.ceil(items.length * 0.6);
        pageLines.push(joined);
        rawLineObjects.push({ text: joined, page: p, maxFontSize, isBold });
      }
    }
    const pageJoined = pageLines.join('\n');
    const pWords = countWords(pageJoined);
    allPageTexts.push(pageJoined);
    pageWordCounts.push(pWords);

    if (pWords < 20) {
      const ops = await page.getOperatorList().catch(() => null);
      if (ops && ops.fnArray.some((fn: number) => visualOps.has(fn))) {
        hasVisualContent = true;
        sparseVisualPages.push(p);
      }
    }
  }

  await loadingTask.destroy();

  // Determine median body font size to infer unnumbered bold/large headings cleanly
  let medianFontSize = 11;
  if (fontSizeSamples.length >= 20) {
    const sortedSizes = [...fontSizeSamples].sort((a, b) => a - b);
    medianFontSize = sortedSizes[Math.floor(sortedSizes.length * 0.5)] || 11;
  }
  for (const lineObj of rawLineObjects) {
    let forceHeadingLevel: number | undefined;
    const isShortStandalone =
      lineObj.text.length >= 4 &&
      lineObj.text.length <= 85 &&
      lineObj.text.split(/\s+/).length <= 10 &&
      !/[.,;?!]$/.test(lineObj.text) &&
      !/\.{2,}\s*\d+$/.test(lineObj.text);
    if (isShortStandalone && lineObj.maxFontSize >= medianFontSize * 1.18) {
      forceHeadingLevel = CHAPTER_REGEX.test(normalizeSpacedChapterPrefix(lineObj.text)) ? 1 : 2;
    } else if (
      isShortStandalone &&
      lineObj.isBold &&
      /^(?:[A-ZÀ-Ž0-9.\s:-]+|[A-ZÀ-Ž][a-zà-ž]+(?:\s+(?:dan|yang|atau|dalam|pada|untuk|di|ke|dari|[A-ZÀ-Ž][a-zà-žA-Z0-9-]+)){1,7})$/.test(
        lineObj.text
      ) &&
      detectHeading(lineObj.text)
    ) {
      forceHeadingLevel = detectHeading(lineObj.text)?.level;
    }
    structuredLines.push({ text: lineObj.text, page: lineObj.page, forceHeadingLevel });
  }

  let fullText = normalizeWhitespace(allPageTexts.join('\n\n'));
  let words = countWords(fullText);
  let activeLines = structuredLines;

  if (words < 20 && !hasVisualContent) {
    throw new Error(
      'Dokumen PDF kosong dan tidak berisi teks maupun gambar halaman. Pastikan file berisi naskah Tugas Akhir yang valid.'
    );
  }

  const isSparseOrScanned = words < 40 || (pageCount >= 4 && words / pageCount < 15);
  const isHybridScanned = !isSparseOrScanned && sparseVisualPages.length >= 2;

  if (isSparseOrScanned && hasVisualContent) {
    try {
      const ocrText = await extractPdfTextWithGeminiOcr(buffer, fileName, pageCount);
      const normalizedOcr = normalizeWhitespace(ocrText);
      const ocrWords = countWords(normalizedOcr);
      if (ocrWords > words && ocrWords >= 20) {
        fullText = normalizedOcr;
        words = ocrWords;
        const ocrRawLines = normalizedOcr.split('\n');
        activeLines = ocrRawLines.map((text, idx) => ({
          text,
          page: Math.min(
            pageCount,
            Math.max(1, Math.ceil(((idx + 1) / Math.max(1, ocrRawLines.length)) * pageCount))
          ),
        }));
        warnings.push(
          'PDF terdeteksi sebagai hasil scan/gambar atau minim teks tertanam. Teks seluruh bab diekstrak dengan OCR AI—mohon periksa kembali identitas dan angka sebelum membuat PPT.'
        );
      }
    } catch (ocrErr: unknown) {
      if (words < 20) {
        throw new Error(
          ocrErr instanceof Error
            ? ocrErr.message
            : 'Gagal mengekstrak teks dari PDF hasil scan. Pastikan file jelas atau gunakan DOCX / Google Docs.'
        );
      }
      warnings.push(
        'Sebagian halaman PDF berbentuk scan dan OCR otomatis tidak dapat diselesaikan; ekstraksi menggunakan teks yang tersedia.'
      );
    }
  } else if (isHybridScanned) {
    // Hybrid PDF: some chapters/pages are scanned images while other pages (e.g. BAB IV) have selectable text
    try {
      const ocrText = await extractPdfTextWithGeminiOcr(
        buffer,
        fileName,
        pageCount,
        sparseVisualPages
      );
      const pageBlockRegex = /===\s*HALAMAN\s+(\d+)\s*===/gi;
      const matches = [...ocrText.matchAll(pageBlockRegex)];
      let mergedPages = 0;

      if (matches.length > 0) {
        for (let idx = 0; idx < matches.length; idx++) {
          const pageNum = Number(matches[idx][1]);
          if (!Number.isFinite(pageNum) || pageNum < 1 || pageNum > pageCount) continue;
          const startIdx = (matches[idx].index ?? 0) + matches[idx][0].length;
          const endIdx =
            idx + 1 < matches.length ? (matches[idx + 1].index ?? ocrText.length) : ocrText.length;
          const pageBody = normalizeWhitespace(ocrText.slice(startIdx, endIdx));
          const ocrPageWords = countWords(pageBody);
          if (ocrPageWords > (pageWordCounts[pageNum - 1] ?? 0) && ocrPageWords >= 8) {
            allPageTexts[pageNum - 1] = pageBody;
            pageWordCounts[pageNum - 1] = ocrPageWords;
            mergedPages += 1;
          }
        }
      } else {
        const cleanedOcr = normalizeWhitespace(ocrText);
        if (countWords(cleanedOcr) >= 30) {
          allPageTexts[Math.max(0, sparseVisualPages[0] - 1)] = `${cleanedOcr}\n\n${
            allPageTexts[Math.max(0, sparseVisualPages[0] - 1)] ?? ''
          }`.trim();
          mergedPages = sparseVisualPages.length;
        }
      }

      if (mergedPages > 0) {
        const rebuiltLines: { text: string; page: number }[] = [];
        for (let pIdx = 0; pIdx < allPageTexts.length; pIdx++) {
          const pText = allPageTexts[pIdx];
          if (!pText) continue;
          for (const line of pText.split('\n')) {
            const trimmed = line.trim();
            if (trimmed) rebuiltLines.push({ text: trimmed, page: pIdx + 1 });
          }
        }
        activeLines = rebuiltLines;
        fullText = normalizeWhitespace(allPageTexts.filter(Boolean).join('\n\n'));
        words = countWords(fullText);
        warnings.push(
          `Sebagian halaman PDF (${mergedPages} halaman) berbentuk gambar/scan dan berhasil dilengkapi dengan OCR AI agar seluruh bab terbaca.`
        );
      }
    } catch (hybridErr: unknown) {
      console.warn('[ocr] hybrid page OCR skipped:', hybridErr instanceof Error ? hybridErr.message : hybridErr);
      warnings.push(
        `Terdeteksi ${sparseVisualPages.length} halaman berbentuk gambar/scan yang belum terbaca otomatis; periksa kelengkapan bab sebelum membuat PPT.`
      );
    }
  }

  if (words < 20) {
    throw new Error(
      'Dokumen PDF tampak kosong atau hasil scan tidak terbaca. Pastikan berkas berisi naskah yang jelas, atau unggah format DOCX / Google Docs.'
    );
  }

  if (pageCount > 150) {
    warnings.push(`Dokumen cukup panjang (${pageCount} halaman). Analisis AI akan memproses inti bab secara bertahap.`);
  }

  const sections = assignChapterRolesToSections(buildSectionsFromLines(activeLines));
  const { figures, tableCaptions } = detectFiguresAndTableRefs(fullText);
  const meta = extractCoverMetadata(fullText, fileName);

  const pipeTables = extractPipeTablesFromText(fullText);
  const tables: ExtractedTable[] =
    pipeTables.length > 0
      ? pipeTables.map((t, i) => ({
          ...t,
          title: tableCaptions[i] ?? t.title,
        }))
      : tableCaptions.slice(0, 12).map((cap, idx) => ({
          id: `tbl-ref-${idx + 1}`,
          title: cap,
          headers: [],
          rows: [],
        }));

  const pdfDoc: ExtractedDocument = {
    id: crypto.randomUUID(),
    sourceType: 'pdf',
    fileName,
    fileSizeBytes: buffer.byteLength,
    mimeType: 'application/pdf',
    pageCount,
    wordCount: words,
    charCount: fullText.length,
    ...meta,
    sections,
    tables,
    figures,
    fullText,
    extractedAt: new Date().toISOString(),
    warnings,
  };
  pdfDoc.chapterDigests = buildChapterDigestsFromDocument(pdfDoc);
  return pdfDoc;
}

export async function extractDocxDocument(buffer: Buffer, fileName: string): Promise<ExtractedDocument> {
  const warnings: string[] = [];
  let htmlResult;
  let rawResult;
  try {
    htmlResult = await mammoth.convertToHtml({ buffer });
    rawResult = await mammoth.extractRawText({ buffer });
  } catch {
    throw new Error('File DOCX rusak atau tidak dapat dibaca. Pastikan dokumen dalam format .docx yang valid.');
  }

  const fullText = normalizeWhitespace(rawResult.value ?? '');
  const words = countWords(fullText);
  if (words < 30) {
    throw new Error('Isi dokumen DOCX terlalu sedikit atau tidak terbaca.');
  }

  // Parse headings & paragraphs in original document order from HTML
  const blockRegex = /<(h[1-4]|p)[^>]*>([\s\S]*?)<\/\1>/gi;
  const structuredLines: { text: string; page?: number; forceHeadingLevel?: number }[] = [];
  let match: RegExpExecArray | null;
  let approxWords = 0;
  while ((match = blockRegex.exec(htmlResult.value ?? '')) !== null) {
    const tag = match[1].toLowerCase();
    const text = stripHtmlTags(match[2]);
    if (!text) continue;
    approxWords += countWords(text);
    const estPage = Math.max(1, Math.ceil(approxWords / 320));
    const forceHeadingLevel = tag.startsWith('h') ? Number(tag[1]) : undefined;
    structuredLines.push({ text, page: estPage, forceHeadingLevel });
  }

  const rawSections =
    structuredLines.length > 0
      ? buildSectionsFromLines(structuredLines)
      : buildSectionsFromLines(fullText.split('\n').map((t) => ({ text: t })));
  const sections = assignChapterRolesToSections(rawSections);

  const htmlTables = extractTablesFromHtml(htmlResult.value ?? '');
  const { figures, tableCaptions } = detectFiguresAndTableRefs(fullText);
  const meta = extractCoverMetadata(fullText, fileName);

  const tables: ExtractedTable[] =
    htmlTables.length > 0
      ? htmlTables.map((t, i) => ({
          ...t,
          title: tableCaptions[i] ?? t.title,
        }))
      : tableCaptions.slice(0, 12).map((cap, idx) => ({
          id: `tbl-ref-${idx + 1}`,
          title: cap,
          headers: [],
          rows: [],
        }));

  const estPageCount = Math.max(1, Math.ceil(words / 320));

  const docxDoc: ExtractedDocument = {
    id: crypto.randomUUID(),
    sourceType: 'docx',
    fileName,
    fileSizeBytes: buffer.byteLength,
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pageCount: estPageCount,
    wordCount: words,
    charCount: fullText.length,
    ...meta,
    sections,
    tables,
    figures,
    fullText,
    extractedAt: new Date().toISOString(),
    warnings,
  };
  docxDoc.chapterDigests = buildChapterDigestsFromDocument(docxDoc);
  return docxDoc;
}

interface GoogleDocTextRun {
  content?: string;
}

interface GoogleDocParagraphElement {
  textRun?: GoogleDocTextRun;
}

interface GoogleDocParagraph {
  paragraphStyle?: { namedStyleType?: string };
  elements?: GoogleDocParagraphElement[];
}

interface GoogleDocTableCell {
  content?: GoogleDocStructuralElement[];
}

interface GoogleDocTableRow {
  tableCells?: GoogleDocTableCell[];
}

interface GoogleDocTable {
  tableRows?: GoogleDocTableRow[];
}

interface GoogleDocStructuralElement {
  paragraph?: GoogleDocParagraph;
  table?: GoogleDocTable;
}

export interface GoogleDocPayload {
  title?: string;
  body?: { content?: GoogleDocStructuralElement[] };
}

function readParagraphText(p: GoogleDocParagraph): string {
  return (p.elements ?? [])
    .map((el) => el.textRun?.content ?? '')
    .join('')
    .replace(/\r/g, '')
    .trim();
}

function readCellText(cell: GoogleDocTableCell): string {
  return (cell.content ?? [])
    .map((c) => (c.paragraph ? readParagraphText(c.paragraph) : ''))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractGoogleDocPayload(
  doc: GoogleDocPayload,
  fileName: string,
  fileSizeBytes = 0
): ExtractedDocument {
  const elements = doc.body?.content ?? [];
  const structuredLines: { text: string; page?: number; forceHeadingLevel?: number }[] = [];
  const rawChunks: string[] = [];
  const tables: ExtractedTable[] = [];
  let approxWords = 0;

  for (const el of elements) {
    if (el.paragraph) {
      const text = readParagraphText(el.paragraph);
      if (!text) continue;
      approxWords += countWords(text);
      const estPage = Math.max(1, Math.ceil(approxWords / 320));
      const styleType = el.paragraph.paragraphStyle?.namedStyleType ?? '';
      let level: number | undefined;
      if (styleType === 'TITLE' || styleType === 'HEADING_1') level = 1;
      else if (styleType === 'HEADING_2') level = 2;
      else if (styleType === 'HEADING_3') level = 3;

      structuredLines.push({ text, page: estPage, forceHeadingLevel: level });
      rawChunks.push(text);
    } else if (el.table) {
      const rows = (el.table.tableRows ?? [])
        .map((tr) => (tr.tableCells ?? []).map((cell) => readCellText(cell).slice(0, 140)))
        .filter((row) => row.some((c) => c.length > 0));
      if (rows.length >= 2 && rows[0].length >= 2 && tables.length < 15) {
        tables.push({
          id: `tbl-${tables.length + 1}`,
          title: `Tabel ${tables.length + 1}`,
          headers: rows[0],
          rows: rows.slice(1, 25),
        });
      }
      rawChunks.push(rows.map((r) => r.join(' | ')).join('\n'));
    }
  }

  const fullText = normalizeWhitespace(rawChunks.join('\n\n'));
  const words = countWords(fullText);
  if (words < 20) {
    throw new Error('Dokumen Google Docs ini kosong atau tidak memiliki teks yang dapat diekstrak.');
  }

  const sections = assignChapterRolesToSections(buildSectionsFromLines(structuredLines));
  const { figures, tableCaptions } = detectFiguresAndTableRefs(fullText);
  const meta = extractCoverMetadata(fullText, doc.title || fileName);

  const enrichedTables = tables.map((t, idx) => ({
    ...t,
    title: tableCaptions[idx] ?? t.title,
  }));

  if (enrichedTables.length === 0 && tableCaptions.length > 0) {
    tableCaptions.slice(0, 12).forEach((cap, idx) => {
      enrichedTables.push({ id: `tbl-ref-${idx + 1}`, title: cap, headers: [], rows: [] });
    });
  }

  const gdoc: ExtractedDocument = {
    id: crypto.randomUUID(),
    sourceType: 'gdocs',
    fileName: doc.title || fileName,
    fileSizeBytes: fileSizeBytes || Buffer.byteLength(fullText, 'utf8'),
    mimeType: 'application/vnd.google-apps.document',
    pageCount: Math.max(1, Math.ceil(words / 320)),
    wordCount: words,
    charCount: fullText.length,
    ...meta,
    detectedTitle: meta.detectedTitle || doc.title || fileName,
    sections,
    tables: enrichedTables,
    figures,
    fullText,
    extractedAt: new Date().toISOString(),
    warnings: [],
  };
  gdoc.chapterDigests = buildChapterDigestsFromDocument(gdoc);
  return gdoc;
}
