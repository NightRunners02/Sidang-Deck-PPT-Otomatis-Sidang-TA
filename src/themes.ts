import type { FontOption, LayoutStyle, SlideNumberFormat, ThemeId } from './types.ts';

export interface AcademicTheme {
  id: ThemeId;
  name: string;
  tagline: string;
  description: string;
  isDark: boolean;
  coverIsDark: boolean;
  background: string;
  coverBackground: string;
  coverText: string;
  coverSubtext: string;
  surface: string;
  surfaceBorder: string;
  primary: string;
  primaryText: string;
  accent: string;
  text: string;
  mutedText: string;
  footerBackground: string;
  footerText: string;
  chartPalette: string[];
  defaultFont: FontOption;
  defaultLayout: LayoutStyle;
  cssHeadingFont: string;
  cssBodyFont: string;
  pptxFont: string;
}

export const ACADEMIC_THEMES: AcademicTheme[] = [
  {
    id: 'umm-crimson-classic',
    name: 'UMM Akademik Klasik',
    tagline: 'Merah marun & indigo UMM',
    description: 'Identitas resmi Universitas Muhammadiyah Malang dengan latar gading bersih, marun elegan, dan biru akademik.',
    isDark: false,
    coverIsDark: false,
    background: '#FFFFFF',
    coverBackground: '#FAF9F7',
    coverText: '#1A1F4B',
    coverSubtext: '#475569',
    surface: '#F6F4F2',
    surfaceBorder: '#E5DFD9',
    primary: '#9E2A2B',
    primaryText: '#FFFFFF',
    accent: '#23296B',
    text: '#1C2233',
    mutedText: '#525B6C',
    footerBackground: '#F6F4F2',
    footerText: '#4B5563',
    chartPalette: ['#9E2A2B', '#23296B', '#C9972C', '#475569', '#0F766E'],
    defaultFont: 'Source Serif 4',
    defaultLayout: 'classic-academic',
    cssHeadingFont: '"Source Serif 4", Georgia, serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Georgia',
  },
  {
    id: 'umm-indigo-academic',
    name: 'UMM Indigo Modern',
    tagline: 'Biru indigo & aksen emas',
    description: 'Gaya presentasi akademik modern dengan kontras biru tua UMM, permukaan putih jernih, dan garis emas halus.',
    isDark: false,
    coverIsDark: false,
    background: '#FFFFFF',
    coverBackground: '#F7F9FC',
    coverText: '#192154',
    coverSubtext: '#475569',
    surface: '#F1F5FA',
    surfaceBorder: '#D8E1EE',
    primary: '#1E2A6E',
    primaryText: '#FFFFFF',
    accent: '#B3302D',
    text: '#141B34',
    mutedText: '#4D5A73',
    footerBackground: '#F1F5FA',
    footerText: '#4D5A73',
    chartPalette: ['#1E2A6E', '#B3302D', '#2563EB', '#C9972C', '#64748B'],
    defaultFont: 'Plus Jakarta Sans',
    defaultLayout: 'modern-asymmetric',
    cssHeadingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Calibri',
  },
  {
    id: 'umm-slate-engineering',
    name: 'UMM Rekayasa & Teknologi',
    tagline: 'Presisi data & informatika',
    description: 'Desain tegas dan berorientasi data untuk penelitian Teknik, Informatika, AI, dan Sistem Informasi.',
    isDark: false,
    coverIsDark: false,
    background: '#FCFDFF',
    coverBackground: '#F4F7FB',
    coverText: '#0F172A',
    coverSubtext: '#475569',
    surface: '#EFF4F8',
    surfaceBorder: '#D3DEE8',
    primary: '#0F2942',
    primaryText: '#FFFFFF',
    accent: '#A62B2B',
    text: '#0F172A',
    mutedText: '#475569',
    footerBackground: '#EFF4F8',
    footerText: '#475569',
    chartPalette: ['#0F2942', '#A62B2B', '#0284C7', '#0F766E', '#64748B'],
    defaultFont: 'Plus Jakarta Sans',
    defaultLayout: 'data-focused',
    cssHeadingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Calibri',
  },
  {
    id: 'umm-emerald-science',
    name: 'UMM Sains & Kesehatan',
    tagline: 'Ilmiah & eksperimental',
    description: 'Harmoni teal ilmiah dan aksen emas hangat untuk riset Kedokteran, Farmasi, Pertanian, dan Biologi.',
    isDark: false,
    coverIsDark: false,
    background: '#FCFDFE',
    coverBackground: '#F4F9F8',
    coverText: '#102A32',
    coverSubtext: '#41616A',
    surface: '#EDF5F4',
    surfaceBorder: '#CBE0DE',
    primary: '#0F4C5C',
    primaryText: '#FFFFFF',
    accent: '#9E2A2B',
    text: '#102A32',
    mutedText: '#41616A',
    footerBackground: '#EDF5F4',
    footerText: '#3A5A63',
    chartPalette: ['#0F4C5C', '#9E2A2B', '#2C7A7B', '#C9972C', '#475569'],
    defaultFont: 'Plus Jakarta Sans',
    defaultLayout: 'data-focused',
    cssHeadingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Arial',
  },
  {
    id: 'umm-charcoal-minimal',
    name: 'UMM Minimalis Riset',
    tagline: 'Bersih & fokus substansi',
    description: 'Minimalis kontemporer dengan ruang lega untuk bidang Hukum, Ekonomi, Pendidikan, dan Ilmu Sosial.',
    isDark: false,
    coverIsDark: false,
    background: '#FFFFFF',
    coverBackground: '#FAFAFA',
    coverText: '#18181B',
    coverSubtext: '#52525B',
    surface: '#F4F4F5',
    surfaceBorder: '#E4E4E7',
    primary: '#1E2440',
    primaryText: '#FFFFFF',
    accent: '#B3302D',
    text: '#18181B',
    mutedText: '#52525B',
    footerBackground: '#F4F4F5',
    footerText: '#52525B',
    chartPalette: ['#1E2440', '#B3302D', '#52525B', '#0F766E', '#C9972C'],
    defaultFont: 'Source Serif 4',
    defaultLayout: 'minimal-structured',
    cssHeadingFont: '"Source Serif 4", Georgia, serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Georgia',
  },
  {
    id: 'academic-professional',
    name: 'Academic Professional',
    tagline: 'Formal & elegan',
    description: 'Desain sidang klasik bernuansa biru tua dan emas halus.',
    isDark: false,
    coverIsDark: true,
    background: '#FFFFFF',
    coverBackground: '#172E4C',
    coverText: '#FFFFFF',
    coverSubtext: '#CBD5E1',
    surface: '#F4F6F9',
    surfaceBorder: '#D8E0EB',
    primary: '#1E3A5F',
    primaryText: '#FFFFFF',
    accent: '#B48A3E',
    text: '#132238',
    mutedText: '#4F627A',
    footerBackground: '#F4F6F9',
    footerText: '#4F627A',
    chartPalette: ['#1E3A5F', '#B48A3E', '#3B6EA5', '#64748B', '#0F766E'],
    defaultFont: 'Source Serif 4',
    defaultLayout: 'classic-academic',
    cssHeadingFont: '"Source Serif 4", Georgia, serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Georgia',
  },
  {
    id: 'modern-university',
    name: 'Modern University',
    tagline: 'Kampus modern',
    description: 'Nuansa universitas kontemporer.',
    isDark: false,
    coverIsDark: true,
    background: '#F8FAFC',
    coverBackground: '#1E3A8A',
    coverText: '#FFFFFF',
    coverSubtext: '#DBEAFE',
    surface: '#FFFFFF',
    surfaceBorder: '#DBE2EA',
    primary: '#1D4ED8',
    primaryText: '#FFFFFF',
    accent: '#0EA5E9',
    text: '#0F172A',
    mutedText: '#475569',
    footerBackground: '#EEF2F7',
    footerText: '#475569',
    chartPalette: ['#1D4ED8', '#0EA5E9', '#334155', '#0D9488', '#6366F1'],
    defaultFont: 'Plus Jakarta Sans',
    defaultLayout: 'modern-asymmetric',
    cssHeadingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Calibri',
  },
  {
    id: 'minimalist-research',
    name: 'Minimalist Research',
    tagline: 'Bersih & fokus materi',
    description: 'Minimalis dengan aksen teal lembut.',
    isDark: false,
    coverIsDark: false,
    background: '#FFFFFF',
    coverBackground: '#FAFAFA',
    coverText: '#18181B',
    coverSubtext: '#52525B',
    surface: '#F4F4F5',
    surfaceBorder: '#E4E4E7',
    primary: '#18181B',
    primaryText: '#FFFFFF',
    accent: '#0F766E',
    text: '#18181B',
    mutedText: '#52525B',
    footerBackground: '#FFFFFF',
    footerText: '#71717A',
    chartPalette: ['#18181B', '#0F766E', '#52525B', '#0369A1', '#A1A1AA'],
    defaultFont: 'Plus Jakarta Sans',
    defaultLayout: 'minimal-structured',
    cssHeadingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Arial',
  },
  {
    id: 'corporate-academic',
    name: 'Corporate Academic',
    tagline: 'Eksekutif & terstruktur',
    description: 'Gaya presentasi riset profesional.',
    isDark: false,
    coverIsDark: true,
    background: '#FFFFFF',
    coverBackground: '#0F172A',
    coverText: '#F8FAFC',
    coverSubtext: '#94A3B8',
    surface: '#F1F5F9',
    surfaceBorder: '#CBD5E1',
    primary: '#0F172A',
    primaryText: '#FFFFFF',
    accent: '#059669',
    text: '#0F172A',
    mutedText: '#475569',
    footerBackground: '#F1F5F9',
    footerText: '#475569',
    chartPalette: ['#0F172A', '#059669', '#0284C7', '#64748B', '#D97706'],
    defaultFont: 'Calibri',
    defaultLayout: 'data-focused',
    cssHeadingFont: '"Plus Jakarta Sans", Calibri, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", Calibri, sans-serif',
    pptxFont: 'Calibri',
  },
  {
    id: 'dark-technology',
    name: 'Dark Technology',
    tagline: 'Informatika & rekayasa',
    description: 'Tema gelap untuk riset teknologi.',
    isDark: true,
    coverIsDark: true,
    background: '#0B1120',
    coverBackground: '#070C17',
    coverText: '#F8FAFC',
    coverSubtext: '#94A3B8',
    surface: '#131D31',
    surfaceBorder: '#24324D',
    primary: '#38BDF8',
    primaryText: '#0B1120',
    accent: '#22D3EE',
    text: '#F1F5F9',
    mutedText: '#94A3B8',
    footerBackground: '#0F172A',
    footerText: '#94A3B8',
    chartPalette: ['#38BDF8', '#34D399', '#A78BFA', '#FBBF24', '#60A5FA'],
    defaultFont: 'Plus Jakarta Sans',
    defaultLayout: 'modern-asymmetric',
    cssHeadingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Calibri',
  },
  {
    id: 'scientific-presentation',
    name: 'Scientific Presentation',
    tagline: 'Ilmiah & eksperimental',
    description: 'Cocok untuk eksperimen dan analisis data.',
    isDark: false,
    coverIsDark: true,
    background: '#FCFDFE',
    coverBackground: '#0F4C5C',
    coverText: '#FFFFFF',
    coverSubtext: '#CBE4EA',
    surface: '#F0F6F7',
    surfaceBorder: '#CBE0E4',
    primary: '#0F4C5C',
    primaryText: '#FFFFFF',
    accent: '#D97706',
    text: '#102A32',
    mutedText: '#41616A',
    footerBackground: '#EAF3F5',
    footerText: '#3A5A63',
    chartPalette: ['#0F4C5C', '#D97706', '#2C7A7B', '#3182CE', '#718096'],
    defaultFont: 'Plus Jakarta Sans',
    defaultLayout: 'data-focused',
    cssHeadingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Arial',
  },
  {
    id: 'elegant-blue',
    name: 'Elegant Blue',
    tagline: 'Biru, putih & abu-abu',
    description: 'Biru institusi, putih jernih, dan abu-abu sejuk.',
    isDark: false,
    coverIsDark: true,
    background: '#FFFFFF',
    coverBackground: '#1E40AF',
    coverText: '#FFFFFF',
    coverSubtext: '#DBEAFE',
    surface: '#F3F6FB',
    surfaceBorder: '#D6E0F0',
    primary: '#1E40AF',
    primaryText: '#FFFFFF',
    accent: '#3B82F6',
    text: '#1E293B',
    mutedText: '#475569',
    footerBackground: '#F3F6FB',
    footerText: '#475569',
    chartPalette: ['#1E40AF', '#3B82F6', '#60A5FA', '#334155', '#94A3B8'],
    defaultFont: 'Calibri',
    defaultLayout: 'classic-academic',
    cssHeadingFont: '"Plus Jakarta Sans", Calibri, sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", Calibri, sans-serif',
    pptxFont: 'Calibri',
  },
  {
    id: 'premium-thesis-defense',
    name: 'Premium Thesis Defense',
    tagline: 'Eksklusif sidang akhir',
    description: 'Marun akademik dan emas champagne.',
    isDark: false,
    coverIsDark: true,
    background: '#FAF9F6',
    coverBackground: '#421827',
    coverText: '#FAF9F6',
    coverSubtext: '#E6D5D9',
    surface: '#F2EEE8',
    surfaceBorder: '#DDD5C9',
    primary: '#4A1D2F',
    primaryText: '#FFFFFF',
    accent: '#B08D57',
    text: '#23161B',
    mutedText: '#5C4A50',
    footerBackground: '#F2EEE8',
    footerText: '#5C4A50',
    chartPalette: ['#4A1D2F', '#B08D57', '#6E3B4B', '#3D5A6C', '#8C7A6B'],
    defaultFont: 'Source Serif 4',
    defaultLayout: 'classic-academic',
    cssHeadingFont: '"Source Serif 4", Georgia, serif',
    cssBodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    pptxFont: 'Georgia',
  },
];

export const UMM_INSTITUTION_NAME = 'Universitas Muhammadiyah Malang';
export const UMM_COVER_TAGLINE = 'PRESENTASI SIDANG TUGAS AKHIR';

export const FONT_OPTIONS: { value: FontOption; label: string; cssFamily: string; pptxName: string }[] = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Modern)', cssFamily: '"Plus Jakarta Sans", system-ui, sans-serif', pptxName: 'Calibri' },
  { value: 'Source Serif 4', label: 'Source Serif 4 (Akademis)', cssFamily: '"Source Serif 4", Georgia, serif', pptxName: 'Georgia' },
  { value: 'Calibri', label: 'Calibri (PowerPoint Standar)', cssFamily: 'Calibri, "Plus Jakarta Sans", sans-serif', pptxName: 'Calibri' },
  { value: 'Georgia', label: 'Georgia (Klasik Serif)', cssFamily: 'Georgia, "Source Serif 4", serif', pptxName: 'Georgia' },
  { value: 'Arial', label: 'Arial (Universal)', cssFamily: 'Arial, Helvetica, sans-serif', pptxName: 'Arial' },
  { value: 'Times New Roman', label: 'Times New Roman (Formal)', cssFamily: '"Times New Roman", Georgia, serif', pptxName: 'Times New Roman' },
];

export function resolveTheme(themeId: ThemeId, customPrimaryColor?: string, fontFamily?: FontOption): AcademicTheme {
  const base = ACADEMIC_THEMES.find((t) => t.id === themeId) ?? ACADEMIC_THEMES[0];
  const primary = customPrimaryColor && /^#[0-9A-Fa-f]{6}$/.test(customPrimaryColor) ? customPrimaryColor : base.primary;
  const coverBackground =
    customPrimaryColor && /^#[0-9A-Fa-f]{6}$/.test(customPrimaryColor) && base.coverIsDark
      ? customPrimaryColor
      : base.coverBackground;
  const effectiveFont = fontFamily ?? base.defaultFont;
  const fontMeta = FONT_OPTIONS.find((f) => f.value === effectiveFont);
  const chartPalette =
    primary !== base.primary ? [primary, ...base.chartPalette.slice(1)] : base.chartPalette;
  const isUnifiedBodyFont =
    effectiveFont === 'Times New Roman' ||
    effectiveFont === 'Calibri' ||
    effectiveFont === 'Arial' ||
    effectiveFont === 'Georgia';

  return {
    ...base,
    primary,
    coverBackground,
    chartPalette,
    cssHeadingFont: fontMeta?.cssFamily ?? base.cssHeadingFont,
    cssBodyFont: isUnifiedBodyFont
      ? fontMeta?.cssFamily ?? base.cssBodyFont
      : base.cssBodyFont,
    pptxFont: fontMeta?.pptxName ?? base.pptxFont,
  };
}

export function formatSlideNumber(index1Based: number, total: number, format: SlideNumberFormat): string {
  if (format === 'simple') return `${index1Based} / ${total}`;
  if (format === 'of_id') return `Slide ${index1Based} dari ${total}`;
  const pad = Math.max(2, String(total).length);
  return `${String(index1Based).padStart(pad, '0')} / ${String(total).padStart(pad, '0')}`;
}

export function hexNoHash(hex: string): string {
  return hex.replace('#', '').toUpperCase();
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function lightenHex(hex: string, amount = 0.85): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#F1F5F9';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const nr = Math.round(r + (255 - r) * amount);
  const ng = Math.round(g + (255 - g) * amount);
  const nb = Math.round(b + (255 - b) * amount);
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

export function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#0F172A';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58 ? '#0F172A' : '#FFFFFF';
}
