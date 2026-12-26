import React from 'react';
import {
  formatSlideNumber,
  getContrastText,
  lightenHex,
  resolveTheme,
  UMM_COVER_TAGLINE,
  UMM_INSTITUTION_NAME,
  type AcademicTheme,
} from '../themes.ts';
import { getUmmLogoUrlForBackground } from '../lib/ummLogo.ts';
import { normalizeStudyProgram } from '../lib/textNormalize.ts';
import { RenderedChartImage } from './RenderedChartImage.tsx';
import type { DeckConfig, SlideItem, SlideVisual } from '../types.ts';

interface SlideCanvasProps {
  slide: SlideItem;
  config: DeckConfig;
  index1Based: number;
  totalSlides: number;
  className?: string;
}

const CANVAS_W = 1280;
const CANVAS_H = 720;

function VisualRenderer({ visual, theme }: { visual: SlideVisual; theme: AcademicTheme }) {
  if (visual.kind === 'none') return null;

  if (visual.kind === 'flow') {
    const steps = visual.steps.slice(0, 8);
    if (steps.length === 0) return null;

    // Split into 2 balanced horizontal rows only when 7–8 stages so fonts stay large and legible
    const useTwoRows = steps.length >= 7;
    const splitAt = useTwoRows ? Math.ceil(steps.length / 2) : steps.length;
    const rows = useTwoRows
      ? [
          { items: steps.slice(0, splitAt), startIndex: 0 },
          { items: steps.slice(splitAt), startIndex: splitAt },
        ]
      : [{ items: steps, startIndex: 0 }];

    const circleSize = useTwoRows ? 54 : steps.length === 6 ? 58 : 66;
    const titleClass = useTwoRows
      ? 'text-[15px] font-bold leading-snug'
      : steps.length === 6
      ? 'text-[15px] font-bold leading-snug'
      : 'text-[16px] font-bold leading-snug';
    const detailClass = useTwoRows
      ? 'mt-1.5 text-[12.5px] leading-relaxed line-clamp-3'
      : steps.length === 6
      ? 'mt-2 text-[12.5px] leading-relaxed line-clamp-4'
      : 'mt-2 text-[13.5px] leading-relaxed line-clamp-4';

    return (
      <div className="flex h-full w-full flex-col justify-center gap-6 px-1">
        {visual.title && (
          <div
            className="text-center text-xs font-semibold tracking-[0.08em] uppercase"
            style={{ color: theme.mutedText }}
          >
            {visual.title}
          </div>
        )}
        <div className={`flex flex-col ${useTwoRows ? 'gap-7' : 'gap-0'}`}>
          {rows.map((row, rowIdx) => {
            const count = row.items.length;
            const halfColPct = count > 0 ? 50 / count : 0;
            return (
              <React.Fragment key={rowIdx}>
                <div className="relative">
                  {/* Straight horizontal connecting line through the vertical center of circles */}
                  {count > 1 && (
                    <div
                      aria-hidden="true"
                      className="absolute h-[2.5px]"
                      style={{
                        top: circleSize / 2 - 1.25,
                        left: `${halfColPct}%`,
                        right: `${halfColPct}%`,
                        backgroundColor: theme.surfaceBorder,
                      }}
                    />
                  )}
                  <div
                    className="relative grid gap-4"
                    style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
                  >
                    {row.items.map((step, localIdx) => {
                      const globalIdx = row.startIndex + localIdx;
                      const isLast = globalIdx === steps.length - 1;
                      const nodeColor = isLast ? theme.accent : theme.primary;
                      const nodeFg = getContrastText(nodeColor);
                      return (
                        <div
                          key={globalIdx}
                          className="relative flex flex-col items-center text-center"
                        >
                          {/* Subtle directional arrow between circles */}
                          {localIdx < count - 1 && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute font-bold"
                              style={{
                                top: circleSize / 2 - 12,
                                right: -16,
                                fontSize: 18,
                                color: globalIdx + 1 === steps.length - 1 ? theme.accent : theme.primary,
                              }}
                            >
                              ›
                            </span>
                          )}
                          <div
                            className="relative z-10 flex shrink-0 items-center justify-center rounded-full font-mono font-bold tabular-nums shadow-sm"
                            style={{
                              width: circleSize,
                              height: circleSize,
                              fontSize: useTwoRows ? 17 : 19,
                              backgroundColor: nodeColor,
                              color: nodeFg,
                              border: `3px solid ${theme.background}`,
                              boxShadow: `0 0 0 1.5px ${lightenHex(nodeColor, 0.55)}`,
                            }}
                          >
                            {String(globalIdx + 1).padStart(2, '0')}
                          </div>
                          <div
                            aria-hidden="true"
                            className="h-3.5 w-[1.5px]"
                            style={{ backgroundColor: lightenHex(nodeColor, 0.45) }}
                          />
                          <div
                            className="w-full rounded-xl border px-3 py-3"
                            style={{
                              backgroundColor: isLast ? lightenHex(theme.accent, 0.92) : theme.surface,
                              borderColor: isLast ? lightenHex(theme.accent, 0.55) : theme.surfaceBorder,
                              minHeight: useTwoRows ? 104 : 138,
                            }}
                          >
                            <div
                              className={titleClass}
                              style={{ color: isLast ? theme.accent : theme.text }}
                            >
                              {step.title}
                            </div>
                            {step.detail && (
                              <div className={detailClass} style={{ color: theme.mutedText }}>
                                {step.detail}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {useTwoRows && rowIdx === 0 && (
                  <div
                    aria-hidden="true"
                    className="-my-4 flex items-center justify-center gap-2 text-[11px] font-semibold tracking-[0.1em] uppercase"
                    style={{ color: theme.mutedText }}
                  >
                    <span className="h-[1px] w-16" style={{ backgroundColor: theme.surfaceBorder }} />
                    <span>Lanjutan Tahapan ↓</span>
                    <span className="h-[1px] w-16" style={{ backgroundColor: theme.surfaceBorder }} />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  if (visual.kind === 'architecture') {
    const layers = visual.layers.slice(0, 5);
    return (
      <div className="flex h-full w-full flex-col justify-center gap-3">
        {visual.title && (
          <div className="text-sm font-semibold" style={{ color: theme.mutedText }}>
            {visual.title}
          </div>
        )}
        <div className="flex flex-col gap-3">
          {layers.map((layer, lIdx) => (
            <div
              key={lIdx}
              className="flex items-stretch gap-3 rounded-xl border p-2.5"
              style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder }}
            >
              <div
                className="flex w-44 shrink-0 items-center justify-center rounded-lg px-3 py-2 text-center text-xs font-semibold leading-snug"
                style={{
                  backgroundColor: theme.primary,
                  color: getContrastText(theme.primary),
                }}
              >
                {layer.name}
              </div>
              <div className="flex flex-1 flex-wrap items-center gap-2">
                {layer.items.slice(0, 5).map((item, iIdx) => (
                  <div
                    key={iIdx}
                    className="flex min-w-[100px] flex-1 items-center justify-center rounded-lg border px-3 py-2.5 text-center text-xs font-medium"
                    style={{
                      backgroundColor: theme.isDark ? '#1E293B' : '#FFFFFF',
                      borderColor: theme.accent,
                      color: theme.text,
                    }}
                  >
                    {item}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (visual.kind === 'table') {
    return (
      <div className="flex h-full w-full flex-col justify-center gap-2.5">
        {visual.title && (
          <div className="text-sm font-semibold" style={{ color: theme.mutedText }}>
            {visual.title}
          </div>
        )}
        <div
          className="overflow-hidden rounded-lg border"
          style={{ borderColor: theme.surfaceBorder }}
        >
          <table className="w-full border-collapse text-left">
            <thead>
              <tr style={{ backgroundColor: theme.primary }}>
                {visual.headers.map((hd, i) => (
                  <th
                    key={i}
                    className="px-3.5 py-2.5 text-xs font-semibold"
                    style={{ color: getContrastText(theme.primary) }}
                  >
                    {hd}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visual.rows.slice(0, 8).map((row, rIdx) => (
                <tr
                  key={rIdx}
                  style={{
                    backgroundColor:
                      rIdx % 2 === 0
                        ? theme.isDark
                          ? '#131D31'
                          : '#FFFFFF'
                        : theme.surface,
                    borderTop: `1px solid ${theme.surfaceBorder}`,
                  }}
                >
                  {visual.headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3.5 py-2 text-xs leading-snug tabular-nums"
                      style={{ color: theme.text }}
                    >
                      {row[cIdx] ?? ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visual.caption && (
          <div className="text-xs italic" style={{ color: theme.mutedText }}>
            {visual.caption}
          </div>
        )}
      </div>
    );
  }

  if (visual.kind === 'chart' || visual.kind === 'matrix') {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <RenderedChartImage
          visual={visual}
          theme={theme}
          width={1600}
          height={920}
          className="h-full w-full rounded-xl object-contain"
        />
      </div>
    );
  }

  if (visual.kind === 'stats') {
    const items = visual.items.slice(0, 4);
    const cols = items.length === 3 ? 'grid-cols-3' : 'grid-cols-2';
    return (
      <div className={`grid h-full w-full gap-4 ${cols}`}>
        {items.map((st, idx) => (
          <div
            key={idx}
            className="flex flex-col justify-between rounded-xl border p-5"
            style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder }}
          >
            <div className="text-xs font-medium" style={{ color: theme.mutedText }}>
              {st.label}
            </div>
            <div
              className="my-1.5 font-mono text-3xl font-bold tracking-tight tabular-nums"
              style={{ color: theme.primary }}
            >
              {st.value}
            </div>
            {st.note && (
              <div className="text-xs leading-snug" style={{ color: theme.mutedText }}>
                {st.note}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  return null;
}

export const SlideCanvas: React.FC<SlideCanvasProps> = ({
  slide,
  config,
  index1Based,
  totalSlides,
  className = '',
}) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(0.5);
  const theme = resolveTheme(config.themeId, config.customPrimaryColor, config.fontFamily);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setScale(rect.width / CANVAS_W);
      }
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const numText = formatSlideNumber(index1Based, totalSlides, config.slideNumberFormat);

  const renderFooter = () => {
    const footerLogoUrl = getUmmLogoUrlForBackground(theme.footerBackground, theme.isDark);
    const programLabel = normalizeStudyProgram(config.studyProgram) || UMM_COVER_TAGLINE;

    return (
      <div
        className="absolute bottom-0 left-0 right-0 flex h-[44px] items-center justify-between px-14 text-[12px]"
        style={{ backgroundColor: theme.footerBackground, color: theme.footerText }}
      >
        <div
          className="absolute left-14 right-14 top-0 h-[1px]"
          style={{ backgroundColor: theme.surfaceBorder }}
        />
        <div className="flex min-w-0 items-center gap-3 truncate">
          <img
            src={footerLogoUrl}
            alt="Logo Resmi Universitas Muhammadiyah Malang"
            className="h-[22px] w-auto shrink-0 object-contain"
          />
          <span
            aria-hidden="true"
            className="h-3.5 w-[1px] shrink-0"
            style={{ backgroundColor: theme.surfaceBorder }}
          />
          <span className="truncate font-medium" style={{ color: theme.footerText }}>
            {programLabel}
          </span>
        </div>
        <div
          className="shrink-0 whitespace-nowrap font-mono text-[12px] font-bold tabular-nums"
          style={{ color: theme.primary }}
        >
          {numText}
        </div>
      </div>
    );
  };

  const renderBody = () => {
    if (slide.layoutVariant === 'cover') {
      const advisorText = [config.advisor1, config.advisor2].filter(Boolean).join(' · ') || '—';
      const coverLogoUrl = getUmmLogoUrlForBackground(theme.coverBackground, theme.coverIsDark);
      const coverTagColor = theme.coverIsDark ? theme.accent : theme.primary;

      return (
        <div
          className="relative flex h-full w-full flex-col items-center justify-between px-20 pb-8 pt-10 text-center"
          style={{ backgroundColor: theme.coverBackground, fontFamily: theme.cssBodyFont }}
        >
          {/* Top & bottom UMM architectural accent bars */}
          <div
            className="absolute left-0 right-0 top-0 h-3.5"
            style={{ backgroundColor: theme.primary }}
          />
          <div
            className="absolute bottom-0 left-0 right-0 h-3"
            style={{ backgroundColor: theme.accent }}
          />

          {/* Official latest UMM 2025 Logo top-center, original aspect ratio preserved */}
          <div className="flex flex-col items-center">
            <img
              src={coverLogoUrl}
              alt="Logo Resmi Universitas Muhammadiyah Malang"
              className="h-[76px] w-auto object-contain"
            />

            <div
              className="mt-4 text-[14px] font-bold tracking-[0.2em] uppercase"
              style={{ color: coverTagColor }}
            >
              {UMM_COVER_TAGLINE}
            </div>
            <div
              className="mt-2.5 h-[2px] w-48"
              style={{ backgroundColor: theme.accent }}
            />
          </div>

          {/* Full Thesis Title */}
          <h1
            className="my-4 max-w-5xl font-bold leading-[1.18]"
            style={{
              fontFamily: theme.cssHeadingFont,
              fontSize: slide.title.length > 105 ? 32 : slide.title.length > 72 ? 36 : 42,
              color: theme.coverText,
            }}
          >
            {slide.title}
          </h1>

          {/* Structured Identity Plate with all required fields */}
          <div className="w-full max-w-5xl space-y-3">
            <div
              className="grid grid-cols-3 gap-x-8 gap-y-4 rounded-xl border px-8 py-5 text-left"
              style={{
                backgroundColor: theme.coverIsDark ? '#1E293B' : '#FFFFFF',
                borderColor: theme.surfaceBorder,
              }}
            >
              <div>
                <div
                  className="text-[10px] font-bold tracking-[0.12em] uppercase"
                  style={{ color: theme.mutedText }}
                >
                  Nama Mahasiswa
                </div>
                <div
                  className="mt-0.5 text-[15px] font-bold"
                  style={{ color: theme.coverText }}
                >
                  {config.studentName || '—'}
                </div>
              </div>
              <div>
                <div
                  className="text-[10px] font-bold tracking-[0.12em] uppercase"
                  style={{ color: theme.mutedText }}
                >
                  NIM
                </div>
                <div
                  className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums"
                  style={{ color: theme.coverText }}
                >
                  {config.nim || '—'}
                </div>
              </div>
              <div>
                <div
                  className="text-[10px] font-bold tracking-[0.12em] uppercase"
                  style={{ color: theme.mutedText }}
                >
                  Tahun Sidang
                </div>
                <div
                  className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums"
                  style={{ color: theme.coverText }}
                >
                  {config.defenseYear || String(new Date().getFullYear())}
                </div>
              </div>
              <div>
                <div
                  className="text-[10px] font-bold tracking-[0.12em] uppercase"
                  style={{ color: theme.mutedText }}
                >
                  Program Studi
                </div>
                <div
                  className="mt-0.5 text-[14px] font-medium"
                  style={{ color: theme.coverText }}
                >
                  {normalizeStudyProgram(config.studyProgram) || '—'}
                </div>
              </div>
              <div>
                <div
                  className="text-[10px] font-bold tracking-[0.12em] uppercase"
                  style={{ color: theme.mutedText }}
                >
                  Fakultas
                </div>
                <div
                  className="mt-0.5 text-[14px] font-medium"
                  style={{ color: theme.coverText }}
                >
                  {config.faculty || '—'}
                </div>
              </div>
              <div>
                <div
                  className="text-[10px] font-bold tracking-[0.12em] uppercase"
                  style={{ color: theme.mutedText }}
                >
                  {config.advisor2 ? 'Dosen Pembimbing' : 'Dosen Pembimbing 1'}
                </div>
                <div
                  className="mt-0.5 line-clamp-2 text-[14px] font-medium leading-snug"
                  style={{ color: theme.coverText }}
                >
                  {advisorText}
                </div>
              </div>
            </div>

            <div
              className="text-[13px] font-semibold tracking-wide"
              style={{ color: theme.coverIsDark ? theme.coverSubtext : theme.mutedText }}
            >
              {UMM_INSTITUTION_NAME}
            </div>
          </div>
        </div>
      );
    }

    if (slide.layoutVariant === 'closing') {
      const idLine = [
        config.studentName,
        config.nim ? `NIM ${config.nim}` : '',
        normalizeStudyProgram(config.studyProgram),
      ]
        .filter(Boolean)
        .join('   ·   ');
      const closingLogoUrl = getUmmLogoUrlForBackground(theme.coverBackground, theme.coverIsDark);
      const closingTagColor = theme.coverIsDark ? theme.accent : theme.primary;

      return (
        <div
          className="relative flex h-full w-full flex-col items-center justify-center px-20 text-center"
          style={{ backgroundColor: theme.coverBackground, fontFamily: theme.cssBodyFont }}
        >
          <div
            className="absolute left-0 right-0 top-0 h-3.5"
            style={{ backgroundColor: theme.primary }}
          />
          <div
            className="absolute bottom-0 left-0 right-0 h-3.5"
            style={{ backgroundColor: theme.accent }}
          />

          <img
            src={closingLogoUrl}
            alt="Logo Resmi Universitas Muhammadiyah Malang"
            className="mb-7 h-[78px] w-auto object-contain"
          />

          <div
            className="text-[14px] font-bold tracking-[0.2em] uppercase"
            style={{ color: closingTagColor }}
          >
            {UMM_COVER_TAGLINE}
          </div>

          <h1
            className="mt-3 text-[62px] font-bold tracking-tight"
            style={{ fontFamily: theme.cssHeadingFont, color: theme.coverText }}
          >
            {slide.title || 'TERIMA KASIH'}
          </h1>

          <div
            className="my-5 h-[2px] w-44"
            style={{ backgroundColor: theme.accent }}
          />

          {slide.subtitle && (
            <p
              className="max-w-3xl text-[22px] leading-relaxed"
              style={{ color: theme.coverSubtext }}
            >
              {slide.subtitle}
            </p>
          )}

          {idLine && (
            <div
              className="mt-10 text-[16px] font-semibold"
              style={{ color: theme.coverText }}
            >
              {idLine}
            </div>
          )}

          <div
            className="absolute bottom-9 text-[13px] font-semibold tracking-wide"
            style={{ color: theme.coverIsDark ? theme.coverSubtext : theme.mutedText }}
          >
            {UMM_INSTITUTION_NAME}
          </div>
        </div>
      );
    }

    const bulletList = (items: string[], sizeClass = 'text-[20px]') => (
      <ul className="space-y-4">
        {items.map((b, i) => (
          <li
            key={i}
            className={`flex items-start gap-3.5 leading-[1.45] ${sizeClass}`}
            style={{ color: theme.text }}
          >
            <span
              aria-hidden="true"
              className="mt-2.5 h-2.5 w-2.5 shrink-0 rounded-[2px]"
              style={{ backgroundColor: theme.accent }}
            />
            <span>{b}</span>
          </li>
        ))}
      </ul>
    );

    return (
      <div
        className="relative flex h-full w-full flex-col px-14 pt-10"
        style={{
          backgroundColor: theme.background,
          fontFamily: theme.cssBodyFont,
          paddingBottom: config.showFooter ? 64 : 36,
        }}
      >
        {config.layoutStyle === 'modern-asymmetric' && (
          <div
            className="absolute left-0 right-0 top-0 h-2.5"
            style={{ backgroundColor: theme.primary }}
          />
        )}
        {config.layoutStyle === 'classic-academic' && (
          <div className="mb-2 h-1.5 w-14" style={{ backgroundColor: theme.accent }} />
        )}

        <header
          className="shrink-0 border-b pb-4"
          style={{ borderColor: theme.surfaceBorder }}
        >
          {slide.kicker && (
            <div
              className="mb-1 text-[12px] font-semibold tracking-[0.14em] uppercase"
              style={{ color: theme.isDark ? theme.accent : theme.primary }}
            >
              {slide.kicker}
            </div>
          )}
          <h2
            className="line-clamp-1 font-bold tracking-tight"
            style={{
              fontFamily: theme.cssHeadingFont,
              fontSize: slide.title.length > 56 ? 30 : 35,
              color: theme.text,
            }}
          >
            {slide.title}
          </h2>
          {slide.subtitle && (
            <p
              className="mt-1 line-clamp-1 text-[15px] leading-snug"
              style={{ color: theme.mutedText }}
            >
              {slide.subtitle}
            </p>
          )}
        </header>

        <main className="mt-5 flex min-h-0 flex-1 flex-col justify-between gap-4">
          {slide.layoutVariant === 'identity' ? (
            <div className="grid flex-1 grid-cols-2 items-stretch gap-8 py-4">
              <div
                className="flex flex-col justify-start rounded-xl border p-8"
                style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder }}
              >
                <div
                  className="mb-5 text-xs font-bold tracking-[0.14em] uppercase"
                  style={{ color: theme.primary }}
                >
                  Peneliti & Program Studi
                </div>
                {bulletList(slide.bullets, 'text-[19px]')}
              </div>
              <div
                className="flex flex-col justify-start rounded-xl border p-8"
                style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder }}
              >
                <div
                  className="mb-5 text-xs font-bold tracking-[0.14em] uppercase"
                  style={{ color: theme.primary }}
                >
                  Dosen Pembimbing
                </div>
                {bulletList(
                  slide.secondaryBullets?.length ? slide.secondaryBullets : ['Belum dicantumkan'],
                  'text-[19px]'
                )}
              </div>
            </div>
          ) : slide.layoutVariant === 'visual-full' && slide.visual.kind !== 'none' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-4">
              {slide.bullets.length > 0 && bulletList(slide.bullets.slice(0, 2), 'text-[17px]')}
              <div className="min-h-0 flex-1">
                <VisualRenderer visual={slide.visual} theme={theme} />
              </div>
            </div>
          ) : slide.layoutVariant === 'visual-right' && slide.visual.kind !== 'none' ? (
            <div className="grid min-h-0 flex-1 grid-cols-12 items-center gap-8">
              <div className="col-span-5">{bulletList(slide.bullets, 'text-[18px]')}</div>
              <div className="col-span-7 h-full min-h-0">
                <VisualRenderer visual={slide.visual} theme={theme} />
              </div>
            </div>
          ) : slide.layoutVariant === 'stats-bullets' && slide.visual.kind === 'stats' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-6">
              <div className="h-44 shrink-0">
                <VisualRenderer visual={slide.visual} theme={theme} />
              </div>
              <div className="flex-1">{bulletList(slide.bullets, 'text-[19px]')}</div>
            </div>
          ) : slide.layoutVariant === 'two-column' ? (
            <div className="grid flex-1 grid-cols-2 items-stretch gap-7 py-2">
              <div
                className="rounded-xl border p-7"
                style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder }}
              >
                {bulletList(
                  slide.secondaryBullets?.length
                    ? slide.bullets
                    : slide.bullets.slice(0, Math.ceil(slide.bullets.length / 2)),
                  'text-[18px]'
                )}
              </div>
              <div
                className="rounded-xl border p-7"
                style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder }}
              >
                {bulletList(
                  slide.secondaryBullets?.length
                    ? slide.secondaryBullets
                    : slide.bullets.slice(Math.ceil(slide.bullets.length / 2)),
                  'text-[18px]'
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col justify-center gap-6">
              {bulletList(slide.bullets, 'text-[21px]')}
              {slide.visual.kind !== 'none' && (
                <div className="h-56 shrink-0">
                  <VisualRenderer visual={slide.visual} theme={theme} />
                </div>
              )}
            </div>
          )}

          {slide.summaryNote && (
            <div
              className="shrink-0 rounded-lg border px-5 py-3 text-[15px] italic"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.accent,
                color: theme.text,
              }}
            >
              {slide.summaryNote}
            </div>
          )}
        </main>

        {config.showFooter && renderFooter()}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      data-slide-canvas="true"
      className={`relative aspect-video w-full overflow-hidden select-none ${className}`}
      style={{ backgroundColor: theme.background }}
    >
      <div
        style={{
          width: CANVAS_W,
          height: CANVAS_H,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {renderBody()}
      </div>
    </div>
  );
};
