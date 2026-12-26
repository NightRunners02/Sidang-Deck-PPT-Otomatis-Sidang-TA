export type DocumentSourceType = 'pdf' | 'docx' | 'gdocs';

export type ChapterKey = 'bab1' | 'bab2' | 'bab3' | 'bab4' | 'bab5';

export type SectionRole = ChapterKey | 'front' | 'back';

export interface ExtractedSection {
  id: string;
  heading: string;
  level: number;
  chapterCode?: string;
  chapterGroup?: SectionRole;
  pageEstimate?: number;
  wordCount: number;
  contentPreview: string;
  fullText: string;
}

export interface DocumentChapterDigest {
  key: ChapterKey;
  label: string;
  shortLabel: string;
  detected: boolean;
  wordCount: number;
  subheadings: string[];
  summary: string;
  plannedSlidePreviews: string[];
}

export interface ExtractedTable {
  id: string;
  title: string;
  headers: string[];
  rows: string[][];
}

export interface ExtractedFigure {
  label: string;
  caption: string;
}

export type ChartCategory =
  | 'data_distribution'
  | 'sentiment_distribution'
  | 'aspect_distribution'
  | 'sentiment_by_aspect'
  | 'training_accuracy'
  | 'training_loss'
  | 'confusion_matrix'
  | 'model_evaluation'
  | 'test_comparison'
  | 'additional';

export type ChartTargetPlacement =
  | 'methodology'
  | 'results'
  | 'evaluation'
  | 'analysis';

export interface DetectedChartCandidate {
  id: string;
  category: ChartCategory;
  name: string;
  description: string;
  source: string;
  targetPlacement: ChartTargetPlacement;
  interpretation: string;
  visual: SlideVisual;
}

export interface ExtractedDocument {
  id: string;
  sourceType: DocumentSourceType;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  pageCount: number;
  wordCount: number;
  charCount: number;
  detectedTitle: string;
  detectedAuthor: string;
  detectedNim: string;
  detectedAdvisor1: string;
  detectedAdvisor2: string;
  detectedProgram: string;
  detectedFaculty: string;
  detectedInstitution: string;
  detectedYear: string;
  sections: ExtractedSection[];
  tables: ExtractedTable[];
  figures: ExtractedFigure[];
  detectedCharts?: DetectedChartCandidate[];
  chapterDigests?: DocumentChapterDigest[];
  fullText: string;
  extractedAt: string;
  warnings: string[];
  identityWarnings?: string[];
}

export type ThemeId =
  | 'umm-crimson-classic'
  | 'umm-indigo-academic'
  | 'umm-slate-engineering'
  | 'umm-emerald-science'
  | 'umm-charcoal-minimal'
  | 'academic-professional'
  | 'modern-university'
  | 'minimalist-research'
  | 'corporate-academic'
  | 'dark-technology'
  | 'scientific-presentation'
  | 'elegant-blue'
  | 'premium-thesis-defense';

export type LayoutStyle =
  | 'classic-academic'
  | 'modern-asymmetric'
  | 'minimal-structured'
  | 'data-focused';

export type FontOption =
  | 'Plus Jakarta Sans'
  | 'Source Serif 4'
  | 'Calibri'
  | 'Georgia'
  | 'Arial'
  | 'Times New Roman';

export type SlideNumberFormat = 'padded' | 'simple' | 'of_id';

export type PresentationTone = 'formal' | 'akademik' | 'ringkas';

export type PresentationLanguage = 'id' | 'en';

export type SlideSectionKey =
  | 'cover'
  | 'identity'
  | 'background'
  | 'problem_identification'
  | 'problem_formulation'
  | 'objectives'
  | 'benefits'
  | 'scope'
  | 'theory'
  | 'prior_research'
  | 'methodology'
  | 'stages'
  | 'dataset'
  | 'algorithm'
  | 'implementation'
  | 'results'
  | 'evaluation'
  | 'analysis'
  | 'conclusion'
  | 'recommendations'
  | 'closing'
  | 'custom';

export type SlideLayoutVariant =
  | 'cover'
  | 'identity'
  | 'bullets'
  | 'two-column'
  | 'visual-right'
  | 'visual-full'
  | 'stats-bullets'
  | 'closing';

export interface FlowStep {
  title: string;
  detail?: string;
}

export interface ArchitectureLayer {
  name: string;
  items: string[];
}

export interface ChartSeries {
  name: string;
  values: number[];
}

export interface StatHighlight {
  label: string;
  value: string;
  note?: string;
}

export type SlideVisual =
  | { kind: 'none' }
  | { kind: 'flow'; title?: string; steps: FlowStep[] }
  | { kind: 'architecture'; title?: string; layers: ArchitectureLayer[] }
  | { kind: 'table'; title?: string; headers: string[]; rows: string[][]; caption?: string }
  | {
      kind: 'chart';
      chartType: 'bar' | 'line' | 'pie';
      title: string;
      labels: string[];
      series: ChartSeries[];
      unit?: string;
      caption?: string;
    }
  | {
      kind: 'matrix';
      title?: string;
      labels: string[];
      values: number[][];
      caption?: string;
    }
  | {
      kind: 'stats';
      title?: string;
      items: StatHighlight[];
    };

export interface SlideItem {
  id: string;
  sectionKey: SlideSectionKey;
  title: string;
  subtitle?: string;
  kicker?: string;
  layoutVariant: SlideLayoutVariant;
  bullets: string[];
  secondaryBullets?: string[];
  summaryNote?: string;
  speakerNotes?: string;
  sourceChartId?: string;
  chartSource?: string;
  visual: SlideVisual;
}

export interface DeckConfig {
  presentationTitle: string;
  studentName: string;
  nim: string;
  studyProgram: string;
  faculty: string;
  institution: string;
  advisor1: string;
  advisor2: string;
  defenseYear: string;
  themeId: ThemeId;
  customPrimaryColor?: string;
  fontFamily: FontOption;
  fontMode: 'auto' | 'times-new-roman';
  layoutStyle: LayoutStyle;
  autoDesignRationale?: string;
  slideCountMode: 'auto' | 'custom';
  targetSlideCount: number;
  chapterMode?: 'auto' | 'custom';
  enabledChapters?: ChapterKey[];
  chapterSlideCounts?: Partial<Record<ChapterKey, number>>;
  chapterMappingOverrides?: Record<string, SectionRole>;
  selectedSectionIds: string[];
  selectedChartIds?: string[];
  chartOrder?: string[];
  chartSelectionConfigured?: boolean;
  language: PresentationLanguage;
  tone: PresentationTone;
  showFooter: boolean;
  showFooterOnCover: boolean;
  slideNumberFormat: SlideNumberFormat;
  footerLabel: string;
}

export interface PresentationDeck {
  id: string;
  config: DeckConfig;
  slides: SlideItem[];
  sourceFileName: string;
  sourceType: DocumentSourceType;
  createdAt: string;
  updatedAt: string;
}

export interface GoogleDriveDocFile {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
  owners?: { displayName?: string; emailAddress?: string }[];
  iconLink?: string;
  webViewLink?: string;
}

export interface GenerationProgressEvent {
  stage: 'preparing' | 'chunking' | 'designing' | 'structuring' | 'visualizing' | 'verifying' | 'finalizing' | 'done' | 'error';
  progress: number;
  message: string;
  deck?: PresentationDeck;
  error?: string;
}

export interface QualityCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warning';
  detail: string;
}

export type AppStep = 'upload' | 'editor' | 'export';
