import PptxGenJS from 'pptxgenjs';
import {
  formatSlideNumber,
  getContrastText,
  hexNoHash,
  lightenHex,
  resolveTheme,
  UMM_COVER_TAGLINE,
  UMM_INSTITUTION_NAME,
  type AcademicTheme,
} from '../themes.ts';
import {
  getUmmLogoDataUrls,
  isDarkLogoBackground,
  UMM_LOGO_ASPECT_RATIO,
  type UmmLogoDataUrls,
} from './ummLogo.ts';
import { normalizeStudyProgram } from './textNormalize.ts';
import { renderChartVisualToDataUrl } from './chartRenderer.ts';
import type { DeckConfig, PresentationDeck, SlideItem, SlideVisual } from '../types.ts';

// Widescreen 16:9 canvas dimensions in inches
const SLIDE_W = 13.333;
const SLIDE_H = 7.5;
const MARGIN_X = 0.65;
const CONTENT_W = SLIDE_W - MARGIN_X * 2;
const HEADER_BOTTOM = 1.48;
const FOOTER_H = 0.46;
const FOOTER_Y = SLIDE_H - FOOTER_H;
const SAFE_BOTTOM = FOOTER_Y - 0.18;

function addFooter(
  slide: PptxGenJS.Slide,
  theme: AcademicTheme,
  config: DeckConfig,
  slideIdx1: number,
  totalSlides: number,
  logoDataUrls: UmmLogoDataUrls
) {
  const numStr = formatSlideNumber(slideIdx1, totalSlides, config.slideNumberFormat);
  const bgHex = theme.footerBackground;

  slide.addShape('rect', {
    x: 0,
    y: FOOTER_Y,
    w: SLIDE_W,
    h: FOOTER_H,
    fill: { color: hexNoHash(bgHex) },
    line: { type: 'none' },
  });

  slide.addShape('line', {
    x: MARGIN_X,
    y: FOOTER_Y,
    w: CONTENT_W,
    h: 0,
    line: { color: hexNoHash(theme.surfaceBorder), width: 0.75 },
  });

  const footerLogo = isDarkLogoBackground(bgHex, theme.isDark)
    ? logoDataUrls.white
    : logoDataUrls.color;
  const footerLogoH = 0.25;
  const footerLogoW = footerLogoH * UMM_LOGO_ASPECT_RATIO;
  slide.addImage({
    data: footerLogo,
    x: MARGIN_X,
    y: FOOTER_Y + (FOOTER_H - footerLogoH) / 2,
    w: footerLogoW,
    h: footerLogoH,
  });

  const sepX = MARGIN_X + footerLogoW + 0.14;
  slide.addShape('line', {
    x: sepX,
    y: FOOTER_Y + 0.14,
    w: 0,
    h: 0.18,
    line: { color: hexNoHash(theme.surfaceBorder), width: 0.75 },
  });

  const footerSubLabel = normalizeStudyProgram(config.studyProgram) || UMM_COVER_TAGLINE;
  slide.addText(footerSubLabel, {
    x: sepX + 0.14,
    y: FOOTER_Y + 0.06,
    w: 7.5,
    h: 0.34,
    fontFace: theme.pptxFont,
    fontSize: 8.5,
    color: hexNoHash(theme.footerText),
    valign: 'middle',
    fit: 'shrink',
    margin: 0,
  });

  slide.addText(numStr, {
    x: SLIDE_W - MARGIN_X - 2.0,
    y: FOOTER_Y + 0.06,
    w: 2.0,
    h: 0.34,
    fontFace: theme.pptxFont,
    fontSize: 9,
    bold: true,
    color: hexNoHash(theme.primary),
    align: 'right',
    valign: 'middle',
    margin: 0,
  });
}

function addSlideHeader(slide: PptxGenJS.Slide, item: SlideItem, theme: AcademicTheme, config: DeckConfig) {
  if (config.layoutStyle === 'modern-asymmetric') {
    slide.addShape('rect', {
      x: 0,
      y: 0,
      w: SLIDE_W,
      h: 0.1,
      fill: { color: hexNoHash(theme.primary) },
      line: { type: 'none' },
    });
  } else if (config.layoutStyle === 'classic-academic') {
    slide.addShape('rect', {
      x: MARGIN_X,
      y: 0.34,
      w: 0.58,
      h: 0.055,
      fill: { color: hexNoHash(theme.accent) },
      line: { type: 'none' },
    });
  }

  const kickerY = config.layoutStyle === 'classic-academic' ? 0.44 : 0.3;
  if (item.kicker) {
    slide.addText(item.kicker.toUpperCase(), {
      x: MARGIN_X,
      y: kickerY,
      w: CONTENT_W,
      h: 0.25,
      fontFace: theme.pptxFont,
      fontSize: 9,
      bold: true,
      color: hexNoHash(theme.isDark ? theme.accent : theme.primary),
      charSpacing: 1.5,
      margin: 0,
    });
  }

  const hasSub = Boolean(item.subtitle && item.subtitle.trim());
  slide.addText(item.title, {
    x: MARGIN_X,
    y: item.kicker ? kickerY + 0.24 : 0.36,
    w: CONTENT_W,
    h: hasSub ? 0.52 : 0.62,
    fontFace: theme.pptxFont,
    fontSize: item.title.length > 56 ? 21 : 24,
    bold: true,
    color: hexNoHash(theme.text),
    valign: 'middle',
    fit: 'shrink',
    margin: 0,
  });

  if (hasSub && item.subtitle) {
    slide.addText(item.subtitle, {
      x: MARGIN_X,
      y: (item.kicker ? kickerY + 0.24 : 0.36) + 0.5,
      w: CONTENT_W,
      h: 0.28,
      fontFace: theme.pptxFont,
      fontSize: 10.5,
      color: hexNoHash(theme.mutedText),
      valign: 'middle',
      fit: 'shrink',
      margin: 0,
    });
  }

  slide.addShape('line', {
    x: MARGIN_X,
    y: hasSub ? 1.44 : 1.32,
    w: CONTENT_W,
    h: 0,
    line: { color: hexNoHash(theme.surfaceBorder), width: 1 },
  });
}

function addBulletsBlock(
  slide: PptxGenJS.Slide,
  bullets: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  theme: AcademicTheme,
  fontSize = 14
) {
  if (!bullets || bullets.length === 0) return;

  const textRuns: PptxGenJS.TextProps[] = bullets.map((b, idx) => ({
    text: b,
    options: {
      bullet: { code: '25AA', color: hexNoHash(theme.accent) },
      paraSpaceAfter: bullets.length > 5 ? 7 : 10,
      breakLine: idx < bullets.length - 1,
      fontSize: bullets.length > 5 ? Math.max(11.5, fontSize - 1.5) : fontSize,
      color: hexNoHash(theme.text),
      fontFace: theme.pptxFont,
    },
  }));

  slide.addText(textRuns, {
    x,
    y,
    w,
    h,
    valign: 'top',
    lineSpacingMultiple: 1.22,
    fit: 'shrink',
    margin: [0.05, 0.08, 0.05, 0.08],
  });
}

function addVisualToSlide(
  slide: PptxGenJS.Slide,
  visual: SlideVisual,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: AcademicTheme
) {
  if (visual.kind === 'none') return;

  let cursorY = y;
  let availH = h;

  if (visual.title && visual.kind !== 'chart' && visual.kind !== 'matrix') {
    slide.addText(visual.title, {
      x,
      y: cursorY,
      w,
      h: 0.3,
      fontFace: theme.pptxFont,
      fontSize: 11,
      bold: true,
      color: hexNoHash(theme.mutedText),
      margin: 0,
    });
    cursorY += 0.34;
    availH -= 0.34;
  }

  if (visual.kind === 'flow') {
    const steps = visual.steps.slice(0, 8);
    if (steps.length === 0) return;

    const useTwoRows = steps.length >= 7;
    const splitAt = useTwoRows ? Math.ceil(steps.length / 2) : steps.length;
    const rows = useTwoRows
      ? [
          { items: steps.slice(0, splitAt), startIndex: 0 },
          { items: steps.slice(splitAt), startIndex: splitAt },
        ]
      : [{ items: steps, startIndex: 0 }];

    const circleD = useTwoRows ? 0.56 : steps.length === 6 ? 0.62 : 0.72;
    const rowGap = useTwoRows ? 0.42 : 0;
    const cardH = useTwoRows ? 1.18 : Math.min(2.05, Math.max(1.45, availH - circleD - 0.55));
    const singleRowH = circleD + 0.22 + cardH;
    const totalH = useTwoRows ? singleRowH * 2 + rowGap : singleRowH;
    const startY = cursorY + Math.max(0.08, (availH - totalH) / 2);

    rows.forEach((row, rIdx) => {
      const count = row.items.length;
      const gap = count >= 6 ? 0.16 : 0.24;
      const colW = (w - gap * (count - 1)) / count;
      const rowY = startY + rIdx * (singleRowH + rowGap);
      const centerY = rowY + circleD / 2;

      // Clean straight horizontal connecting line across circular nodes
      if (count > 1) {
        const lineStartX = x + colW / 2;
        const lineEndX = x + (count - 1) * (colW + gap) + colW / 2;
        slide.addShape('line', {
          x: lineStartX,
          y: centerY,
          w: lineEndX - lineStartX,
          h: 0,
          line: { color: hexNoHash(theme.surfaceBorder), width: 2.2 },
        });
      }

      row.items.forEach((step, localIdx) => {
        const globalIdx = row.startIndex + localIdx;
        const isLast = globalIdx === steps.length - 1;
        const nodeColor = isLast ? theme.accent : theme.primary;
        const nodeFg = getContrastText(nodeColor);
        const colX = x + localIdx * (colW + gap);
        const circleX = colX + (colW - circleD) / 2;

        // Subtle chevron arrow between circles
        if (localIdx < count - 1) {
          slide.addText('›', {
            x: colX + colW,
            y: centerY - 0.16,
            w: gap,
            h: 0.32,
            fontFace: theme.pptxFont,
            fontSize: 16,
            bold: true,
            color: hexNoHash(globalIdx + 1 === steps.length - 1 ? theme.accent : theme.primary),
            align: 'center',
            valign: 'middle',
            margin: 0,
          });
        }

        // Uniform circular numbered node
        slide.addShape('ellipse', {
          x: circleX,
          y: rowY,
          w: circleD,
          h: circleD,
          fill: { color: hexNoHash(nodeColor) },
          line: { color: hexNoHash(theme.background), width: 2 },
        });
        slide.addText(String(globalIdx + 1).padStart(2, '0'), {
          x: circleX,
          y: rowY,
          w: circleD,
          h: circleD,
          fontFace: theme.pptxFont,
          fontSize: useTwoRows ? 11.5 : 13,
          bold: true,
          color: hexNoHash(nodeFg),
          align: 'center',
          valign: 'middle',
          margin: 0,
        });

        // Short vertical connector tick
        slide.addShape('line', {
          x: colX + colW / 2,
          y: rowY + circleD + 0.02,
          w: 0,
          h: 0.18,
          line: { color: hexNoHash(lightenHex(nodeColor, 0.45)), width: 1.2 },
        });

        // Clean airy stage detail card beneath each circle
        const cardY = rowY + circleD + 0.22;
        slide.addShape('roundRect', {
          x: colX,
          y: cardY,
          w: colW,
          h: cardH,
          rectRadius: 0.08,
          fill: { color: hexNoHash(isLast ? lightenHex(theme.accent, 0.92) : theme.surface) },
          line: {
            color: hexNoHash(isLast ? lightenHex(theme.accent, 0.55) : theme.surfaceBorder),
            width: 0.9,
          },
        });

        slide.addText(step.title, {
          x: colX + 0.12,
          y: cardY + 0.12,
          w: colW - 0.24,
          h: useTwoRows ? 0.42 : 0.54,
          fontFace: theme.pptxFont,
          fontSize: useTwoRows || steps.length === 6 ? 10.5 : 11.5,
          bold: true,
          color: hexNoHash(isLast ? theme.accent : theme.text),
          align: 'center',
          valign: 'middle',
          fit: 'shrink',
          margin: 0,
        });

        if (step.detail) {
          slide.addText(step.detail, {
            x: colX + 0.12,
            y: cardY + (useTwoRows ? 0.54 : 0.68),
            w: colW - 0.24,
            h: cardH - (useTwoRows ? 0.64 : 0.8),
            fontFace: theme.pptxFont,
            fontSize: useTwoRows || steps.length === 6 ? 8.8 : 9.4,
            color: hexNoHash(theme.mutedText),
            align: 'center',
            valign: 'top',
            fit: 'shrink',
            margin: 0,
          });
        }
      });

      if (useTwoRows && rIdx === 0) {
        slide.addText('LANJUTAN TAHAPAN  ↓', {
          x: SLIDE_W / 2 - 1.6,
          y: rowY + singleRowH + 0.08,
          w: 3.2,
          h: 0.24,
          fontFace: theme.pptxFont,
          fontSize: 8,
          bold: true,
          color: hexNoHash(theme.mutedText),
          align: 'center',
          valign: 'middle',
          charSpacing: 1.2,
          margin: 0,
        });
      }
    });
    return;
  }

  if (visual.kind === 'architecture') {
    const layers = visual.layers.slice(0, 5);
    if (layers.length === 0) return;
    const gap = 0.18;
    const layerH = Math.min(1.02, (availH - gap * (layers.length - 1)) / layers.length);

    layers.forEach((layer, lIdx) => {
      const ly = cursorY + lIdx * (layerH + gap);
      slide.addShape('roundRect', {
        x,
        y: ly,
        w,
        h: layerH,
        rectRadius: 0.07,
        fill: { color: hexNoHash(theme.surface) },
        line: { color: hexNoHash(theme.surfaceBorder), width: 1 },
      });

      const labelW = Math.min(2.1, w * 0.28);
      slide.addShape('roundRect', {
        x: x + 0.1,
        y: ly + 0.1,
        w: labelW,
        h: layerH - 0.2,
        rectRadius: 0.05,
        fill: { color: hexNoHash(theme.primary) },
        line: { type: 'none' },
      });
      slide.addText(layer.name, {
        x: x + 0.16,
        y: ly + 0.1,
        w: labelW - 0.12,
        h: layerH - 0.2,
        fontFace: theme.pptxFont,
        fontSize: 10.5,
        bold: true,
        color: hexNoHash(getContrastText(theme.primary)),
        align: 'center',
        valign: 'middle',
        fit: 'shrink',
        margin: 0,
      });

      const items = layer.items.slice(0, 5);
      if (items.length > 0) {
        const innerX = x + labelW + 0.22;
        const innerW = w - labelW - 0.34;
        const itemGap = 0.12;
        const itemW = (innerW - itemGap * (items.length - 1)) / items.length;
        items.forEach((it, iIdx) => {
          slide.addShape('roundRect', {
            x: innerX + iIdx * (itemW + itemGap),
            y: ly + 0.14,
            w: itemW,
            h: layerH - 0.28,
            rectRadius: 0.04,
            fill: { color: hexNoHash(theme.isDark ? '#1E293B' : '#FFFFFF') },
            line: { color: hexNoHash(theme.accent), width: 0.85 },
          });
          slide.addText(it, {
            x: innerX + iIdx * (itemW + itemGap) + 0.06,
            y: ly + 0.14,
            w: itemW - 0.12,
            h: layerH - 0.28,
            fontFace: theme.pptxFont,
            fontSize: 9.5,
            bold: true,
            color: hexNoHash(theme.text),
            align: 'center',
            valign: 'middle',
            fit: 'shrink',
            margin: 0,
          });
        });
      }
    });
    return;
  }

  if (visual.kind === 'table') {
    const captionH = visual.caption ? 0.28 : 0;
    const headerRow: PptxGenJS.TableRow = visual.headers.map((hd) => ({
      text: hd,
      options: {
        fill: { color: hexNoHash(theme.primary) },
        color: hexNoHash(getContrastText(theme.primary)),
        bold: true,
        fontSize: 10.5,
        fontFace: theme.pptxFont,
        valign: 'middle',
        align: 'left',
        margin: [0.06, 0.08, 0.06, 0.08],
      },
    }));

    const dataRows: PptxGenJS.TableRow[] = visual.rows.slice(0, 8).map((row, rIdx) =>
      visual.headers.map((_, cIdx) => ({
        text: row[cIdx] ?? '',
        options: {
          fill: {
            color: hexNoHash(rIdx % 2 === 0 ? (theme.isDark ? '#131D31' : '#FFFFFF') : theme.surface),
          },
          color: hexNoHash(theme.text),
          fontSize: 9.5,
          fontFace: theme.pptxFont,
          valign: 'middle',
          margin: [0.05, 0.08, 0.05, 0.08],
        },
      }))
    );

    slide.addTable([headerRow, ...dataRows], {
      x,
      y: cursorY,
      w,
      h: Math.min(availH - captionH, (dataRows.length + 1) * 0.56),
      border: { pt: 0.5, color: hexNoHash(theme.surfaceBorder) },
      autoPage: false,
    });

    if (visual.caption) {
      slide.addText(visual.caption, {
        x,
        y: cursorY + availH - 0.24,
        w,
        h: 0.24,
        fontFace: theme.pptxFont,
        fontSize: 8.5,
        italic: true,
        color: hexNoHash(theme.mutedText),
        margin: 0,
      });
    }
    return;
  }

  if (visual.kind === 'chart' || visual.kind === 'matrix') {
    const imgW = 1600;
    const imgH = 920;
    const imgAspect = imgW / imgH;
    const dataUrl = renderChartVisualToDataUrl(visual, theme, { width: imgW, height: imgH });
    if (dataUrl) {
      let drawW = w;
      let drawH = drawW / imgAspect;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * imgAspect;
      }
      const drawX = x + (w - drawW) / 2;
      const drawY = cursorY + (availH - drawH) / 2;
      slide.addImage({
        data: dataUrl,
        x: drawX,
        y: drawY,
        w: drawW,
        h: drawH,
      });
      return;
    }
  }

  if (visual.kind === 'stats') {
    const items = visual.items.slice(0, 4);
    const gap = 0.22;
    const cols = items.length <= 2 ? items.length : items.length === 3 ? 3 : 2;
    const rows = Math.ceil(items.length / cols);
    const cardW = (w - gap * (cols - 1)) / cols;
    const cardH = Math.min(1.85, (availH - gap * (rows - 1)) / rows);

    items.forEach((stat, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = x + col * (cardW + gap);
      const cy = cursorY + row * (cardH + gap);

      slide.addShape('roundRect', {
        x: cx,
        y: cy,
        w: cardW,
        h: cardH,
        rectRadius: 0.08,
        fill: { color: hexNoHash(theme.surface) },
        line: { color: hexNoHash(theme.surfaceBorder), width: 1 },
      });

      slide.addText(stat.label, {
        x: cx + 0.2,
        y: cy + 0.2,
        w: cardW - 0.4,
        h: 0.3,
        fontFace: theme.pptxFont,
        fontSize: 10.5,
        color: hexNoHash(theme.mutedText),
        margin: 0,
      });
      slide.addText(stat.value, {
        x: cx + 0.2,
        y: cy + 0.54,
        w: cardW - 0.4,
        h: 0.65,
        fontFace: theme.pptxFont,
        fontSize: 28,
        bold: true,
        color: hexNoHash(theme.primary),
        fit: 'shrink',
        margin: 0,
      });
      if (stat.note) {
        slide.addText(stat.note, {
          x: cx + 0.2,
          y: cy + cardH - 0.42,
          w: cardW - 0.4,
          h: 0.3,
          fontFace: theme.pptxFont,
          fontSize: 9.5,
          color: hexNoHash(theme.mutedText),
          fit: 'shrink',
          margin: 0,
        });
      }
    });
  }
}

export async function exportDeckToPptx(deck: PresentationDeck): Promise<void> {
  const { config, slides } = deck;
  const theme = resolveTheme(config.themeId, config.customPrimaryColor, config.fontFamily);
  const logoDataUrls = await getUmmLogoDataUrls();
  const pptx = new PptxGenJS();

  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pptx.author = config.studentName || UMM_INSTITUTION_NAME;
  pptx.subject = config.presentationTitle;
  pptx.title = config.presentationTitle;

  const totalSlides = slides.length;

  slides.forEach((item, index) => {
    const slide = pptx.addSlide();
    if (item.speakerNotes) {
      slide.addNotes(item.speakerNotes);
    }

    if (item.layoutVariant === 'cover') {
      slide.background = { color: hexNoHash(theme.coverBackground) };

      // Top & bottom architectural academic bars (UMM Maroon + Indigo)
      slide.addShape('rect', {
        x: 0,
        y: 0,
        w: SLIDE_W,
        h: 0.14,
        fill: { color: hexNoHash(theme.primary) },
        line: { type: 'none' },
      });
      slide.addShape('rect', {
        x: 0,
        y: SLIDE_H - 0.12,
        w: SLIDE_W,
        h: 0.12,
        fill: { color: hexNoHash(theme.accent) },
        line: { type: 'none' },
      });

      // Official latest UMM 2025 Logo top-center, exact aspect ratio preserved
      const coverLogo = isDarkLogoBackground(theme.coverBackground, theme.coverIsDark)
        ? logoDataUrls.white
        : logoDataUrls.color;
      const logoH = 0.78;
      const logoW = logoH * UMM_LOGO_ASPECT_RATIO; // ~3.64 in
      const logoX = (SLIDE_W - logoW) / 2;
      slide.addImage({
        data: coverLogo,
        x: logoX,
        y: 0.48,
        w: logoW,
        h: logoH,
      });

      // Tagline: PRESENTASI SIDANG TUGAS AKHIR
      const coverTagColor = theme.coverIsDark ? theme.accent : theme.primary;
      slide.addText(UMM_COVER_TAGLINE, {
        x: MARGIN_X,
        y: 1.5,
        w: CONTENT_W,
        h: 0.32,
        fontFace: theme.pptxFont,
        fontSize: 11,
        bold: true,
        color: hexNoHash(coverTagColor),
        align: 'center',
        charSpacing: 2.2,
        margin: 0,
      });

      // Thin divider line
      slide.addShape('line', {
        x: SLIDE_W / 2 - 1.2,
        y: 1.9,
        w: 2.4,
        h: 0,
        line: { color: hexNoHash(theme.accent), width: 1.5 },
      });

      // Full Thesis Title
      slide.addText(item.title, {
        x: 1.1,
        y: 2.1,
        w: SLIDE_W - 2.2,
        h: 2.2,
        fontFace: theme.pptxFont,
        fontSize: item.title.length > 105 ? 23 : item.title.length > 72 ? 26 : 30,
        bold: true,
        color: hexNoHash(theme.coverText),
        align: 'center',
        valign: 'middle',
        fit: 'shrink',
        lineSpacingMultiple: 1.18,
        margin: 0,
      });

      // Structured Identity Plate (All required cover items)
      const advisorText = [config.advisor1, config.advisor2].filter(Boolean).join('  ·  ');
      const plateY = 4.65;
      const plateH = 2.02;
      slide.addShape('roundRect', {
        x: 1.1,
        y: plateY,
        w: SLIDE_W - 2.2,
        h: plateH,
        rectRadius: 0.1,
        fill: { color: hexNoHash(theme.coverIsDark ? '#1E293B' : '#FFFFFF') },
        line: { color: hexNoHash(theme.surfaceBorder), width: 0.85 },
      });

      const identityRows = [
        [
          { label: 'NAMA MAHASISWA', value: config.studentName || '—' },
          { label: 'NIM', value: config.nim || '—' },
          { label: 'TAHUN SIDANG', value: config.defenseYear || '—' },
        ],
        [
          { label: 'PROGRAM STUDI', value: normalizeStudyProgram(config.studyProgram) || '—' },
          { label: 'FAKULTAS', value: config.faculty || '—' },
          {
            label: config.advisor2 ? 'DOSEN PEMBIMBING' : 'DOSEN PEMBIMBING 1',
            value: advisorText || '—',
          },
        ],
      ];

      const colW = (SLIDE_W - 2.8) / 3;
      identityRows.forEach((rowItems, rIdx) => {
        const ry = plateY + 0.24 + rIdx * 0.84;
        rowItems.forEach((cell, cIdx) => {
          const cx = 1.4 + cIdx * colW;
          slide.addText(cell.label, {
            x: cx,
            y: ry,
            w: colW - 0.18,
            h: 0.22,
            fontFace: theme.pptxFont,
            fontSize: 8,
            bold: true,
            color: hexNoHash(theme.mutedText),
            charSpacing: 0.8,
            margin: 0,
          });
          slide.addText(cell.value, {
            x: cx,
            y: ry + 0.22,
            w: colW - 0.18,
            h: 0.48,
            fontFace: theme.pptxFont,
            fontSize: 11.5,
            bold: rIdx === 0 && cIdx === 0,
            color: hexNoHash(theme.coverText),
            fit: 'shrink',
            valign: 'top',
            margin: 0,
          });
        });
      });

      // Clean subtle institutional line at bottom
      slide.addText(UMM_INSTITUTION_NAME, {
        x: MARGIN_X,
        y: 6.84,
        w: CONTENT_W,
        h: 0.34,
        fontFace: theme.pptxFont,
        fontSize: 9.5,
        bold: true,
        color: hexNoHash(theme.coverIsDark ? theme.coverSubtext : theme.mutedText),
        align: 'center',
        margin: 0,
      });
      return;
    }

    if (item.layoutVariant === 'closing') {
      slide.background = { color: hexNoHash(theme.coverBackground) };
      slide.addShape('rect', {
        x: 0,
        y: 0,
        w: SLIDE_W,
        h: 0.14,
        fill: { color: hexNoHash(theme.primary) },
        line: { type: 'none' },
      });
      slide.addShape('rect', {
        x: 0,
        y: SLIDE_H - 0.14,
        w: SLIDE_W,
        h: 0.14,
        fill: { color: hexNoHash(theme.accent) },
        line: { type: 'none' },
      });

      const closingLogo = isDarkLogoBackground(theme.coverBackground, theme.coverIsDark)
        ? logoDataUrls.white
        : logoDataUrls.color;
      const logoH = 0.82;
      const logoW = logoH * UMM_LOGO_ASPECT_RATIO;
      const logoX = (SLIDE_W - logoW) / 2;
      slide.addImage({
        data: closingLogo,
        x: logoX,
        y: 1.12,
        w: logoW,
        h: logoH,
      });

      const closingTagColor = theme.coverIsDark ? theme.accent : theme.primary;
      slide.addText(UMM_COVER_TAGLINE, {
        x: MARGIN_X,
        y: 2.38,
        w: CONTENT_W,
        h: 0.34,
        fontFace: theme.pptxFont,
        fontSize: 11,
        bold: true,
        color: hexNoHash(closingTagColor),
        align: 'center',
        charSpacing: 2.2,
        margin: 0,
      });

      slide.addText(item.title || 'TERIMA KASIH', {
        x: MARGIN_X,
        y: 2.98,
        w: CONTENT_W,
        h: 1.15,
        fontFace: theme.pptxFont,
        fontSize: 44,
        bold: true,
        color: hexNoHash(theme.coverText),
        align: 'center',
        valign: 'middle',
        margin: 0,
      });

      slide.addShape('line', {
        x: SLIDE_W / 2 - 1.1,
        y: 4.18,
        w: 2.2,
        h: 0,
        line: { color: hexNoHash(theme.accent), width: 1.5 },
      });

      if (item.subtitle) {
        slide.addText(item.subtitle, {
          x: 1.6,
          y: 4.42,
          w: SLIDE_W - 3.2,
          h: 0.8,
          fontFace: theme.pptxFont,
          fontSize: 16,
          color: hexNoHash(theme.coverSubtext),
          align: 'center',
          valign: 'top',
          margin: 0,
        });
      }

      const idSummary = [
        config.studentName,
        config.nim ? `NIM ${config.nim}` : '',
        normalizeStudyProgram(config.studyProgram),
      ]
        .filter(Boolean)
        .join('   ·   ');

      if (idSummary) {
        slide.addText(idSummary, {
          x: MARGIN_X,
          y: 5.7,
          w: CONTENT_W,
          h: 0.4,
          fontFace: theme.pptxFont,
          fontSize: 12,
          bold: true,
          color: hexNoHash(theme.coverText),
          align: 'center',
          margin: 0,
        });
      }

      slide.addText(UMM_INSTITUTION_NAME, {
        x: MARGIN_X,
        y: 6.55,
        w: CONTENT_W,
        h: 0.36,
        fontFace: theme.pptxFont,
        fontSize: 9.5,
        bold: true,
        color: hexNoHash(theme.coverIsDark ? theme.coverSubtext : theme.mutedText),
        align: 'center',
        margin: 0,
      });
      return;
    }

    // Standard Content Slide
    slide.background = { color: hexNoHash(theme.background) };
    addSlideHeader(slide, item, theme, config);

    const bodyY = HEADER_BOTTOM + 0.08;
    const summaryH = item.summaryNote ? 0.62 : 0;
    const bodyH = SAFE_BOTTOM - bodyY - (summaryH ? summaryH + 0.14 : 0);

    if (item.layoutVariant === 'visual-full' && item.visual.kind !== 'none') {
      if (item.bullets.length > 0) {
        addBulletsBlock(slide, item.bullets.slice(0, 2), MARGIN_X, bodyY, CONTENT_W, 0.9, theme, 12.5);
        addVisualToSlide(slide, item.visual, MARGIN_X, bodyY + 1.0, CONTENT_W, bodyH - 1.0, theme);
      } else {
        addVisualToSlide(slide, item.visual, MARGIN_X, bodyY, CONTENT_W, bodyH, theme);
      }
    } else if (item.layoutVariant === 'visual-right' && item.visual.kind !== 'none') {
      const leftW = CONTENT_W * 0.42;
      const rightW = CONTENT_W - leftW - 0.42;
      addBulletsBlock(slide, item.bullets, MARGIN_X, bodyY + 0.05, leftW, bodyH - 0.05, theme, 13);
      addVisualToSlide(slide, item.visual, MARGIN_X + leftW + 0.42, bodyY, rightW, bodyH, theme);
    } else if (item.layoutVariant === 'stats-bullets' && item.visual.kind === 'stats') {
      const topH = Math.min(2.0, bodyH * 0.45);
      addVisualToSlide(slide, item.visual, MARGIN_X, bodyY, CONTENT_W, topH, theme);
      addBulletsBlock(slide, item.bullets, MARGIN_X, bodyY + topH + 0.25, CONTENT_W, bodyH - topH - 0.25, theme, 13.5);
    } else if (item.layoutVariant === 'two-column') {
      const half =
        item.secondaryBullets && item.secondaryBullets.length > 0
          ? [item.bullets, item.secondaryBullets]
          : [
              item.bullets.slice(0, Math.ceil(item.bullets.length / 2)),
              item.bullets.slice(Math.ceil(item.bullets.length / 2)),
            ];
      const colW = (CONTENT_W - 0.55) / 2;
      slide.addShape('roundRect', {
        x: MARGIN_X,
        y: bodyY + 0.08,
        w: colW,
        h: bodyH - 0.16,
        rectRadius: 0.07,
        fill: { color: hexNoHash(theme.surface) },
        line: { color: hexNoHash(theme.surfaceBorder), width: 0.8 },
      });
      addBulletsBlock(slide, half[0], MARGIN_X + 0.22, bodyY + 0.28, colW - 0.44, bodyH - 0.56, theme, 13.5);

      const rx = MARGIN_X + colW + 0.55;
      slide.addShape('roundRect', {
        x: rx,
        y: bodyY + 0.08,
        w: colW,
        h: bodyH - 0.16,
        rectRadius: 0.07,
        fill: { color: hexNoHash(theme.surface) },
        line: { color: hexNoHash(theme.surfaceBorder), width: 0.8 },
      });
      addBulletsBlock(slide, half[1], rx + 0.22, bodyY + 0.28, colW - 0.44, bodyH - 0.56, theme, 13.5);
    } else {
      addBulletsBlock(slide, item.bullets, MARGIN_X, bodyY + 0.08, CONTENT_W, bodyH - 0.16, theme, 14.5);
      if (item.visual.kind !== 'none') {
        addVisualToSlide(slide, item.visual, MARGIN_X, bodyY + bodyH * 0.48, CONTENT_W, bodyH * 0.5, theme);
      }
    }

    if (item.summaryNote) {
      const sy = SAFE_BOTTOM - summaryH;
      slide.addShape('roundRect', {
        x: MARGIN_X,
        y: sy,
        w: CONTENT_W,
        h: summaryH,
        rectRadius: 0.06,
        fill: { color: hexNoHash(theme.surface) },
        line: { color: hexNoHash(theme.accent), width: 0.85 },
      });
      slide.addText(item.summaryNote, {
        x: MARGIN_X + 0.22,
        y: sy + 0.06,
        w: CONTENT_W - 0.44,
        h: summaryH - 0.12,
        fontFace: theme.pptxFont,
        fontSize: 10.5,
        italic: true,
        color: hexNoHash(theme.text),
        valign: 'middle',
        fit: 'shrink',
        margin: 0,
      });
    }

    if (config.showFooter) {
      addFooter(slide, theme, config, index + 1, totalSlides, logoDataUrls);
    }
  });

  const safeBase = (config.presentationTitle || 'Sidang-TA-UMM')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);

  await pptx.writeFile({ fileName: `${safeBase || 'Sidang-TA-UMM'}.pptx` });
}
