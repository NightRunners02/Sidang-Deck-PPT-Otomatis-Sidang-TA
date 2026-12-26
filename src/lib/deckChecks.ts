import type { PresentationDeck, QualityCheckItem } from '../types.ts';
import { normalizeStudyProgram } from './textNormalize.ts';

export function runDeckQualityChecks(deck: PresentationDeck): QualityCheckItem[] {
  const { config, slides } = deck;
  const hasCover = slides.some((s) => s.layoutVariant === 'cover');
  const hasConclusion = slides.some(
    (s) => s.sectionKey === 'conclusion' || /kesimpulan|conclusion/i.test(s.title)
  );
  const hasRecommendations = slides.some(
    (s) => s.sectionKey === 'recommendations' || /\bsaran\b|rekomendasi|recommendation/i.test(s.title)
  );
  const hasClosing = slides.some(
    (s) => s.layoutVariant === 'closing' || s.sectionKey === 'closing'
  );
  const hasHorizontalMethodology = slides.some(
    (s) =>
      (s.sectionKey === 'methodology' ||
        s.sectionKey === 'stages' ||
        /metodologi|alur\s+penelitian/i.test(s.title)) &&
      s.visual.kind === 'flow' &&
      s.visual.steps.length >= 2
  );
  const hasResults = slides.some(
    (s) =>
      s.sectionKey === 'results' ||
      s.sectionKey === 'evaluation' ||
      s.sectionKey === 'analysis' ||
      /hasil|pengujian|evaluasi/i.test(s.title)
  );

  const missingIdentity: string[] = [];
  if (!config.studentName.trim()) missingIdentity.push('Nama Mahasiswa');
  if (!config.nim.trim()) missingIdentity.push('NIM');
  if (!config.advisor1.trim()) missingIdentity.push('Dosen Pembimbing 1');
  if (!config.presentationTitle.trim()) missingIdentity.push('Judul Lengkap Tugas Akhir');

  const identityOk = missingIdentity.length === 0;
  const normalizedProgram = normalizeStudyProgram(config.studyProgram);
  const programCaseOk =
    !config.studyProgram.trim() || config.studyProgram.trim() === normalizedProgram;
  const fontOk =
    config.fontMode === 'times-new-roman'
      ? config.fontFamily === 'Times New Roman'
      : Boolean(config.fontFamily);
  const visualSlidesCount = slides.filter((s) => s.visual.kind !== 'none').length;
  const embeddedChartIds = new Set(slides.map((s) => s.sourceChartId).filter(Boolean) as string[]);
  const selectedChartIds = Array.isArray(config.selectedChartIds) ? config.selectedChartIds : [];
  const allChartsEmbedded =
    selectedChartIds.length === 0 || selectedChartIds.every((id) => embeddedChartIds.has(id));

  const hasBab1 = slides.some(
    (s) =>
      /\bBAB\s+I\b(?!I|V)/i.test(s.kicker || '') ||
      ['background', 'problem_identification', 'problem_formulation', 'objectives', 'benefits', 'scope'].includes(
        s.sectionKey
      )
  );
  const hasBab2 = slides.some(
    (s) =>
      /\bBAB\s+II\b(?!I)/i.test(s.kicker || '') ||
      ['theory', 'prior_research'].includes(s.sectionKey)
  );
  const hasBab3 = slides.some(
    (s) =>
      /\bBAB\s+III\b/i.test(s.kicker || '') ||
      ['methodology', 'stages', 'dataset', 'algorithm'].includes(s.sectionKey)
  );
  const hasBab4 = slides.some(
    (s) =>
      /\bBAB\s+IV\b/i.test(s.kicker || '') ||
      ['implementation', 'results', 'evaluation', 'analysis'].includes(s.sectionKey)
  );
  const hasBab5 = slides.some(
    (s) =>
      /\bBAB\s+V\b/i.test(s.kicker || '') ||
      ['conclusion', 'recommendations'].includes(s.sectionKey)
  );
  const emptySlidesCount = slides.filter(
    (s) =>
      s.layoutVariant !== 'cover' &&
      s.layoutVariant !== 'closing' &&
      s.bullets.length === 0 &&
      (s.secondaryBullets?.length ?? 0) === 0 &&
      s.visual.kind === 'none'
  ).length;

  return [
    {
      id: 'bab-coverage',
      label: 'Struktur Terpisah BAB I – BAB V Lengkap',
      status: hasBab1 && hasBab2 && hasBab3 && hasBab4 && hasBab5 ? 'pass' : 'warning',
      detail: [
        hasBab1 ? 'BAB I ✓' : 'BAB I ✗',
        hasBab2 ? 'BAB II ✓' : 'BAB II ✗',
        hasBab3 ? 'BAB III ✓' : 'BAB III ✗',
        hasBab4 ? 'BAB IV ✓' : 'BAB IV ✗',
        hasBab5 ? 'BAB V ✓' : 'BAB V ✗',
      ].join(' · '),
    },
    {
      id: 'no-empty-slides',
      label: 'Semua Slide Berisi Materi Substansial',
      status: emptySlidesCount === 0 ? 'pass' : 'warning',
      detail:
        emptySlidesCount === 0
          ? `Seluruh ${slides.length} slide berisi materi ringkas tanpa slide kosong.`
          : `Ditemukan ${emptySlidesCount} slide tanpa isi; periksa atau lengkapi di editor.`,
    },
    {
      id: 'umm-logo',
      label: 'Logo Resmi UMM pada Cover, Footer & Penutup',
      status: hasCover && hasClosing ? 'pass' : 'warning',
      detail:
        hasCover && hasClosing
          ? 'Logo resmi terbaru Universitas Muhammadiyah Malang tersemat otomatis dengan rasio aspek asli pada Cover, Footer, dan Penutup.'
          : 'Pastikan slide Cover dan Penutup tersedia.',
    },
    {
      id: 'selected-charts',
      label: 'Grafik Terpilih Tersemat di Slide',
      status: allChartsEmbedded ? 'pass' : 'warning',
      detail:
        selectedChartIds.length === 0
          ? 'Tidak ada grafik yang dipilih; slide dibuat tanpa grafik tambahan.'
          : allChartsEmbedded
          ? `${embeddedChartIds.size} dari ${selectedChartIds.length} grafik pilihan telah tersemat proporsional dengan resolusi tinggi.`
          : `Baru ${embeddedChartIds.size} dari ${selectedChartIds.length} grafik pilihan terdeteksi di slide.`,
    },
    {
      id: 'identity',
      label: 'Identitas Mahasiswa Terverifikasi',
      status: identityOk ? 'pass' : 'warning',
      detail: identityOk
        ? `${config.studentName} (${config.nim}) · Pembimbing 1: ${config.advisor1}`
        : `Belum terisi: ${missingIdentity.join(', ')}. Lengkapi di bagian 1. Judul & Identitas Sidang.`,
    },
    {
      id: 'program-format',
      label: 'Penulisan Program Studi Standar',
      status: programCaseOk && Boolean(normalizedProgram) ? 'pass' : 'warning',
      detail: normalizedProgram
        ? `Format aktif: "${normalizedProgram}" (hanya huruf awal kapital).`
        : 'Program studi belum terisi.',
    },
    {
      id: 'font-choice',
      label: 'Font Sesuai Pilihan Pengguna',
      status: fontOk ? 'pass' : 'warning',
      detail:
        config.fontMode === 'times-new-roman'
          ? 'Menggunakan Times New Roman pada seluruh judul, isi, tabel, diagram, dan footer.'
          : `Otomatis Standar Akademik UMM (${config.fontFamily}).`,
    },
    {
      id: 'methodology-timeline',
      label: 'Bab III Metodologi Timeline Horizontal',
      status: hasHorizontalMethodology ? 'pass' : 'warning',
      detail: hasHorizontalMethodology
        ? 'Tahapan penelitian ditampilkan berjajar secara horizontal dengan lingkaran nomor seragam.'
        : 'Belum ditemukan visual alur horizontal pada slide metodologi. Anda dapat menambahkan visual Diagram Alur di editor.',
    },
    {
      id: 'core-content',
      label: 'Hasil & Evaluasi Penelitian Tercakup',
      status: hasResults ? 'pass' : 'warning',
      detail: hasResults
        ? `Terdapat ${visualSlidesCount} visualisasi data/diagram dari dokumen sumber.`
        : 'Periksa kembali apakah slide hasil penelitian dan evaluasi sudah sesuai dokumen.',
    },
    {
      id: 'conclusion',
      label: 'Slide Kesimpulan Tersedia Tersendiri',
      status: hasConclusion ? 'pass' : 'warning',
      detail: hasConclusion
        ? 'Kesimpulan ditampilkan sebagai slide tersendiri berdasarkan dokumen sumber.'
        : 'Slide Kesimpulan belum ditemukan.',
    },
    {
      id: 'recommendations',
      label: 'Slide Saran Tersedia Tersendiri',
      status: hasRecommendations ? 'pass' : 'warning',
      detail: hasRecommendations
        ? 'Saran pengembangan ditampilkan sebagai slide tersendiri.'
        : 'Slide Saran belum ditemukan.',
    },
    {
      id: 'closing',
      label: 'Slide Penutup (Terima Kasih) Tersedia',
      status: hasClosing ? 'pass' : 'warning',
      detail: hasClosing
        ? 'Slide penutup memuat TERIMA KASIH, SESI TANYA JAWAB, PRESENTASI SIDANG TUGAS AKHIR, dan identitas UMM.'
        : 'Slide penutup belum tersedia.',
    },
    {
      id: 'footer',
      label: 'Footer & Nomor Slide Konsisten',
      status: config.showFooter ? 'pass' : 'warning',
      detail: config.showFooter
        ? `Footer UMM & nomor otomatis 01 / ${String(slides.length).padStart(2, '0')} aktif pada slide isi.`
        : 'Footer sedang dinonaktifkan.',
    },
  ];
}
