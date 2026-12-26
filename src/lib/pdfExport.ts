import { jsPDF } from 'jspdf';
import {
  formatSlideNumber,
  getContrastText,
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
import type { DeckConfig, PresentationDeck, SlideVisual } from '../types.ts';

// Landscape widescreen 16:9 in mm
const W = 297;
const H = 167.06;
const MX = 14.5;
const CW = W - MX * 2;
const FOOTER_H = 10.5;
const FOOTER_Y = H - FOOTER_H;
const SAFE_BOTTOM = FOOTER_Y - 4;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [15, 23, 42];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function pdfFontFamily(theme: AcademicTheme): 'helvetica' | 'times' {
  const f = theme.pptxFont.toLowerCase();
  return f.includes('georgia') || f.includes('times') || f.includes('serif') ? 'times' : 'helvetica';
}

function drawFooter(
  pdf: jsPDF,
  theme: AcademicTheme,
  config: DeckConfig,
  index1: number,
  total: number,
  logoDataUrls: UmmLogoDataUrls
) {
  const font = pdfFontFamily(theme);
  pdf.setFillColor(...hexToRgb(theme.footerBackground));
  pdf.rect(0, FOOTER_Y, W, FOOTER_H, 'F');
  pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
  pdf.setLineWidth(0.25);
  pdf.line(MX, FOOTER_Y, W - MX, FOOTER_Y);

  const footerLogo = isDarkLogoBackground(theme.footerBackground, theme.isDark)
    ? logoDataUrls.white
    : logoDataUrls.color;
  const logoH = 5.6;
  const logoW = logoH * UMM_LOGO_ASPECT_RATIO;
  pdf.addImage(footerLogo, 'PNG', MX, FOOTER_Y + (FOOTER_H - logoH) / 2, logoW, logoH);

  const sepX = MX + logoW + 3;
  pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
  pdf.setLineWidth(0.25);
  pdf.line(sepX, FOOTER_Y + 3, sepX, FOOTER_Y + FOOTER_H - 3);

  const footerLabel = normalizeStudyProgram(config.studyProgram) || UMM_COVER_TAGLINE;
  pdf.setFont(font, 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(...hexToRgb(theme.footerText));
  pdf.text(footerLabel, sepX + 3, FOOTER_Y + 6.4);

  const numText = formatSlideNumber(index1, total, config.slideNumberFormat);
  pdf.setFont(font, 'bold');
  pdf.setFontSize(7.8);
  pdf.setTextColor(...hexToRgb(theme.primary));
  pdf.text(numText, W - MX, FOOTER_Y + 6.4, { align: 'right' });
}

function drawBullets(
  pdf: jsPDF,
  bullets: string[],
  x: number,
  y: number,
  w: number,
  maxH: number,
  theme: AcademicTheme,
  fontSize = 11.5
) {
  const font = pdfFontFamily(theme);
  pdf.setFont(font, 'normal');
  pdf.setFontSize(fontSize);

  let cy = y + 4;
  for (const b of bullets) {
    if (cy > y + maxH - 3) break;
    pdf.setFillColor(...hexToRgb(theme.accent));
    pdf.rect(x, cy - 2.3, 1.8, 1.8, 'F');
    pdf.setTextColor(...hexToRgb(theme.text));
    const lines = pdf.splitTextToSize(b, w - 5.5) as string[];
    const limited = lines.slice(0, 3);
    pdf.text(limited, x + 4.8, cy);
    cy += limited.length * (fontSize * 0.48) + 4.2;
  }
}

function drawVisualPdf(
  pdf: jsPDF,
  visual: SlideVisual,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: AcademicTheme
) {
  const font = pdfFontFamily(theme);
  if (visual.kind === 'none') return;
  let cy = y;
  let ah = h;

  if (visual.title && visual.kind !== 'chart' && visual.kind !== 'matrix') {
    pdf.setFont(font, 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(...hexToRgb(theme.mutedText));
    pdf.text(visual.title, x, cy + 4);
    cy += 7;
    ah -= 7;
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

    const r = useTwoRows ? 6.6 : steps.length === 6 ? 7.2 : 8.2;
    const d = r * 2;
    const rowGap = useTwoRows ? 10 : 0;
    const cardH = useTwoRows ? 27 : Math.min(48, Math.max(33, ah - d - 12));
    const singleRowH = d + 5.5 + cardH;
    const totalH = useTwoRows ? singleRowH * 2 + rowGap : singleRowH;
    const startY = cy + Math.max(2, (ah - totalH) / 2);

    rows.forEach((row, rIdx) => {
      const count = row.items.length;
      const gap = count >= 6 ? 3.8 : 5.2;
      const colW = (w - gap * (count - 1)) / count;
      const rowY = startY + rIdx * (singleRowH + rowGap);
      const centerY = rowY + r;

      if (count > 1) {
        pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
        pdf.setLineWidth(0.7);
        pdf.line(x + colW / 2, centerY, x + (count - 1) * (colW + gap) + colW / 2, centerY);
      }

      row.items.forEach((st, localIdx) => {
        const globalIdx = row.startIndex + localIdx;
        const isLast = globalIdx === steps.length - 1;
        const nodeColor = isLast ? theme.accent : theme.primary;
        const colX = x + localIdx * (colW + gap);
        const cx = colX + colW / 2;

        if (localIdx < count - 1) {
          pdf.setFont(font, 'bold');
          pdf.setFontSize(11);
          pdf.setTextColor(...hexToRgb(globalIdx + 1 === steps.length - 1 ? theme.accent : theme.primary));
          pdf.text('›', colX + colW + gap / 2, centerY + 1.2, { align: 'center' });
        }

        pdf.setFillColor(...hexToRgb(nodeColor));
        pdf.setDrawColor(...hexToRgb(theme.background));
        pdf.setLineWidth(0.7);
        pdf.circle(cx, centerY, r, 'FD');

        pdf.setFont(font, 'bold');
        pdf.setFontSize(useTwoRows ? 8.8 : 10);
        pdf.setTextColor(...hexToRgb(getContrastText(nodeColor)));
        pdf.text(String(globalIdx + 1).padStart(2, '0'), cx, centerY + 1.2, { align: 'center' });

        pdf.setDrawColor(...hexToRgb(lightenHex(nodeColor, 0.45)));
        pdf.setLineWidth(0.4);
        pdf.line(cx, rowY + d + 0.5, cx, rowY + d + 5);

        const cardY = rowY + d + 5.5;
        pdf.setFillColor(...hexToRgb(isLast ? lightenHex(theme.accent, 0.92) : theme.surface));
        pdf.setDrawColor(...hexToRgb(isLast ? lightenHex(theme.accent, 0.55) : theme.surfaceBorder));
        pdf.setLineWidth(0.35);
        pdf.roundedRect(colX, cardY, colW, cardH, 2.2, 2.2, 'FD');

        pdf.setFont(font, 'bold');
        pdf.setFontSize(useTwoRows || steps.length === 6 ? 8.2 : 9);
        pdf.setTextColor(...hexToRgb(isLast ? theme.accent : theme.text));
        const tLines = pdf.splitTextToSize(st.title, colW - 5) as string[];
        pdf.text(tLines.slice(0, 2), cx, cardY + 6.5, { align: 'center' });

        if (st.detail) {
          pdf.setFont(font, 'normal');
          pdf.setFontSize(useTwoRows || steps.length === 6 ? 6.8 : 7.4);
          pdf.setTextColor(...hexToRgb(theme.mutedText));
          const dLines = pdf.splitTextToSize(st.detail, colW - 5) as string[];
          pdf.text(dLines.slice(0, useTwoRows ? 3 : 4), cx, cardY + (tLines.length > 1 ? 15 : 12.5), {
            align: 'center',
          });
        }
      });

      if (useTwoRows && rIdx === 0) {
        pdf.setFont(font, 'bold');
        pdf.setFontSize(6.5);
        pdf.setTextColor(...hexToRgb(theme.mutedText));
        pdf.text('LANJUTAN TAHAPAN  ↓', W / 2, rowY + singleRowH + 6, { align: 'center' });
      }
    });
    return;
  }

  if (visual.kind === 'architecture') {
    const layers = visual.layers.slice(0, 5);
    const gap = 4;
    const lh = Math.min(21, (ah - gap * (layers.length - 1)) / layers.length);
    layers.forEach((layer, idx) => {
      const ly = cy + idx * (lh + gap);
      pdf.setFillColor(...hexToRgb(theme.surface));
      pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
      pdf.roundedRect(x, ly, w, lh, 2, 2, 'FD');

      const labelW = Math.min(46, w * 0.27);
      pdf.setFillColor(...hexToRgb(theme.primary));
      pdf.roundedRect(x + 2, ly + 2, labelW, lh - 4, 1.5, 1.5, 'F');
      pdf.setFont(font, 'bold');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...hexToRgb(getContrastText(theme.primary)));
      pdf.text(pdf.splitTextToSize(layer.name, labelW - 4).slice(0, 2), x + 2 + labelW / 2, ly + lh / 2 + 0.5, {
        align: 'center',
      });

      const items = layer.items.slice(0, 5);
      if (items.length > 0) {
        const ix = x + labelW + 5;
        const iw = w - labelW - 8;
        const igap = 2.5;
        const bw = (iw - igap * (items.length - 1)) / items.length;
        items.forEach((it, i) => {
          pdf.setFillColor(...hexToRgb('#FFFFFF'));
          pdf.setDrawColor(...hexToRgb(theme.accent));
          pdf.roundedRect(ix + i * (bw + igap), ly + 3, bw, lh - 6, 1.2, 1.2, 'FD');
          pdf.setFont(font, 'bold');
          pdf.setFontSize(7.5);
          pdf.setTextColor(...hexToRgb(theme.text));
          pdf.text(pdf.splitTextToSize(it, bw - 3).slice(0, 2), ix + i * (bw + igap) + bw / 2, ly + lh / 2 + 0.5, {
            align: 'center',
          });
        });
      }
    });
    return;
  }

  if (visual.kind === 'table') {
    const cols = visual.headers.length;
    const rows = visual.rows.slice(0, 8);
    const colW = w / cols;
    const rowH = Math.min(11.5, (ah - 6) / (rows.length + 1));

    visual.headers.forEach((hd, c) => {
      pdf.setFillColor(...hexToRgb(theme.primary));
      pdf.rect(x + c * colW, cy, colW, rowH, 'F');
      pdf.setFont(font, 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(...hexToRgb(getContrastText(theme.primary)));
      pdf.text(hd.slice(0, 28), x + c * colW + 2, cy + rowH * 0.65);
    });

    rows.forEach((r, rIdx) => {
      const ry = cy + (rIdx + 1) * rowH;
      visual.headers.forEach((_, c) => {
        pdf.setFillColor(...hexToRgb(rIdx % 2 === 0 ? '#FFFFFF' : theme.surface));
        pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
        pdf.rect(x + c * colW, ry, colW, rowH, 'FD');
        pdf.setFont(font, 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(...hexToRgb(theme.text));
        pdf.text((r[c] ?? '').slice(0, 32), x + c * colW + 2, ry + rowH * 0.65);
      });
    });
    return;
  }

  if (visual.kind === 'chart' || visual.kind === 'matrix') {
    const imgW = 1600;
    const imgH = 920;
    const aspect = imgW / imgH;
    const dataUrl = renderChartVisualToDataUrl(visual, theme, { width: imgW, height: imgH });
    if (dataUrl) {
      let dw = w;
      let dh = dw / aspect;
      if (dh > ah) {
        dh = ah;
        dw = dh * aspect;
      }
      const dx = x + (w - dw) / 2;
      const dy = cy + (ah - dh) / 2;
      pdf.addImage(dataUrl, 'PNG', dx, dy, dw, dh);
      return;
    }
  }

  if (visual.kind === 'stats') {
    const items = visual.items.slice(0, 4);
    const cols = items.length <= 2 ? items.length : items.length === 3 ? 3 : 2;
    const rows = Math.ceil(items.length / cols);
    const gap = 5;
    const cw = (w - gap * (cols - 1)) / cols;
    const ch = Math.min(36, (ah - gap * (rows - 1)) / rows);

    items.forEach((it, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = x + col * (cw + gap);
      const by = cy + row * (ch + gap);

      pdf.setFillColor(...hexToRgb(theme.surface));
      pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
      pdf.roundedRect(bx, by, cw, ch, 2, 2, 'FD');

      pdf.setFont(font, 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...hexToRgb(theme.mutedText));
      pdf.text(it.label.slice(0, 32), bx + 4.5, by + 8.5);

      pdf.setFont(font, 'bold');
      pdf.setFontSize(19);
      pdf.setTextColor(...hexToRgb(theme.primary));
      pdf.text(it.value.slice(0, 18), bx + 4.5, by + 20.5);

      if (it.note) {
        pdf.setFont(font, 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(...hexToRgb(theme.mutedText));
        pdf.text(it.note.slice(0, 40), bx + 4.5, by + ch - 5);
      }
    });
  }
}

export async function exportDeckToPdf(deck: PresentationDeck): Promise<void> {
  const { config, slides } = deck;
  const theme = resolveTheme(config.themeId, config.customPrimaryColor, config.fontFamily);
  const logoDataUrls = await getUmmLogoDataUrls();
  const font = pdfFontFamily(theme);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [W, H],
  });

  const total = slides.length;

  slides.forEach((item, idx) => {
    if (idx > 0) pdf.addPage([W, H], 'landscape');

    if (item.layoutVariant === 'cover') {
      pdf.setFillColor(...hexToRgb(theme.coverBackground));
      pdf.rect(0, 0, W, H, 'F');
      pdf.setFillColor(...hexToRgb(theme.primary));
      pdf.rect(0, 0, W, 3.2, 'F');
      pdf.setFillColor(...hexToRgb(theme.accent));
      pdf.rect(0, H - 2.8, W, 2.8, 'F');

      // Official latest UMM 2025 Logo top-center, exact aspect ratio
      const coverLogo = isDarkLogoBackground(theme.coverBackground, theme.coverIsDark)
        ? logoDataUrls.white
        : logoDataUrls.color;
      const logoH = 17.4;
      const logoW = logoH * UMM_LOGO_ASPECT_RATIO;
      const logoX = (W - logoW) / 2;
      pdf.addImage(coverLogo, 'PNG', logoX, 10.5, logoW, logoH);

      const coverTagColor = theme.coverIsDark ? theme.accent : theme.primary;
      pdf.setFont(font, 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(...hexToRgb(coverTagColor));
      pdf.text(UMM_COVER_TAGLINE, W / 2, 37.5, { align: 'center' });

      pdf.setDrawColor(...hexToRgb(theme.accent));
      pdf.setLineWidth(0.5);
      pdf.line(W / 2 - 26, 42, W / 2 + 26, 42);

      pdf.setFont(font, 'bold');
      const titleSize = item.title.length > 105 ? 17.5 : item.title.length > 72 ? 20 : 22.5;
      pdf.setFontSize(titleSize);
      pdf.setTextColor(...hexToRgb(theme.coverText));
      const titleLines = pdf.splitTextToSize(item.title, CW - 26) as string[];
      pdf.text(titleLines.slice(0, 4), W / 2, 62, { align: 'center' });

      // Identity plate
      const plateX = 24;
      const plateY = 104;
      const plateW = W - 48;
      const plateH = 44;
      pdf.setFillColor(...hexToRgb(theme.coverIsDark ? '#1E293B' : '#FFFFFF'));
      pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
      pdf.roundedRect(plateX, plateY, plateW, plateH, 3, 3, 'FD');

      const advisorText = [config.advisor1, config.advisor2].filter(Boolean).join(' · ') || '—';
      const rows = [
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
            value: advisorText,
          },
        ],
      ];

      const colW = (plateW - 14) / 3;
      rows.forEach((rowItems, rIdx) => {
        const ry = plateY + 9.5 + rIdx * 18.5;
        rowItems.forEach((cell, cIdx) => {
          const cx = plateX + 7 + cIdx * colW;
          pdf.setFont(font, 'bold');
          pdf.setFontSize(6.8);
          pdf.setTextColor(...hexToRgb(theme.mutedText));
          pdf.text(cell.label, cx, ry);
          pdf.setFont(font, rIdx === 0 && cIdx === 0 ? 'bold' : 'normal');
          pdf.setFontSize(9.2);
          pdf.setTextColor(...hexToRgb(theme.coverText));
          pdf.text(pdf.splitTextToSize(cell.value, colW - 5).slice(0, 2), cx, ry + 5.2);
        });
      });

      pdf.setFont(font, 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(...hexToRgb(theme.coverIsDark ? theme.coverSubtext : theme.mutedText));
      pdf.text(UMM_INSTITUTION_NAME, W / 2, 157, { align: 'center' });
      return;
    }

    if (item.layoutVariant === 'closing') {
      pdf.setFillColor(...hexToRgb(theme.coverBackground));
      pdf.rect(0, 0, W, H, 'F');
      pdf.setFillColor(...hexToRgb(theme.primary));
      pdf.rect(0, 0, W, 3.2, 'F');
      pdf.setFillColor(...hexToRgb(theme.accent));
      pdf.rect(0, H - 3.2, W, 3.2, 'F');

      const closingLogo = isDarkLogoBackground(theme.coverBackground, theme.coverIsDark)
        ? logoDataUrls.white
        : logoDataUrls.color;
      const logoH = 18.2;
      const logoW = logoH * UMM_LOGO_ASPECT_RATIO;
      const logoX = (W - logoW) / 2;
      pdf.addImage(closingLogo, 'PNG', logoX, 24, logoW, logoH);

      const closingTagColor = theme.coverIsDark ? theme.accent : theme.primary;
      pdf.setFont(font, 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(...hexToRgb(closingTagColor));
      pdf.text(UMM_COVER_TAGLINE, W / 2, 54, { align: 'center' });

      pdf.setFont(font, 'bold');
      pdf.setFontSize(34);
      pdf.setTextColor(...hexToRgb(theme.coverText));
      pdf.text(item.title || 'TERIMA KASIH', W / 2, 76, { align: 'center' });

      pdf.setDrawColor(...hexToRgb(theme.accent));
      pdf.setLineWidth(0.5);
      pdf.line(W / 2 - 24, 85, W / 2 + 24, 85);

      if (item.subtitle) {
        pdf.setFont(font, 'normal');
        pdf.setFontSize(12);
        pdf.setTextColor(...hexToRgb(theme.coverSubtext));
        pdf.text(pdf.splitTextToSize(item.subtitle, 190).slice(0, 2), W / 2, 97, { align: 'center' });
      }

      const idSummary = [config.studentName, config.nim ? `NIM ${config.nim}` : '', normalizeStudyProgram(config.studyProgram)]
        .filter(Boolean)
        .join('   ·   ');
      if (idSummary) {
        pdf.setFont(font, 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(...hexToRgb(theme.coverText));
        pdf.text(idSummary, W / 2, 128, { align: 'center' });
      }

      pdf.setFont(font, 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(...hexToRgb(theme.coverIsDark ? theme.coverSubtext : theme.mutedText));
      pdf.text(UMM_INSTITUTION_NAME, W / 2, 150, { align: 'center' });
      return;
    }

    // Content Slide
    pdf.setFillColor(...hexToRgb(theme.background));
    pdf.rect(0, 0, W, H, 'F');

    if (config.layoutStyle === 'modern-asymmetric') {
      pdf.setFillColor(...hexToRgb(theme.primary));
      pdf.rect(0, 0, W, 2.5, 'F');
    } else if (config.layoutStyle === 'classic-academic') {
      pdf.setFillColor(...hexToRgb(theme.accent));
      pdf.rect(MX, 8, 12, 1.3, 'F');
    }

    if (item.kicker) {
      pdf.setFont(font, 'bold');
      pdf.setFontSize(7.8);
      pdf.setTextColor(...hexToRgb(theme.isDark ? theme.accent : theme.primary));
      pdf.text(item.kicker.toUpperCase(), MX, 14.5);
    }

    const hasSub = Boolean(item.subtitle && item.subtitle.trim());
    pdf.setFont(font, 'bold');
    pdf.setFontSize(item.title.length > 52 ? 16 : 18.5);
    pdf.setTextColor(...hexToRgb(theme.text));
    pdf.text(pdf.splitTextToSize(item.title, CW).slice(0, 1), MX, item.kicker ? 22.5 : 18.5);

    if (hasSub && item.subtitle) {
      pdf.setFont(font, 'normal');
      pdf.setFontSize(8.8);
      pdf.setTextColor(...hexToRgb(theme.mutedText));
      pdf.text(pdf.splitTextToSize(item.subtitle, CW).slice(0, 1), MX, item.kicker ? 28.2 : 24.5);
    }

    const lineY = hasSub ? 32 : 29.5;
    pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
    pdf.setLineWidth(0.3);
    pdf.line(MX, lineY, W - MX, lineY);

    const bodyY = lineY + 4;
    const summaryH = item.summaryNote ? 13 : 0;
    const bodyH = SAFE_BOTTOM - bodyY - (summaryH ? summaryH + 3 : 0);

    if (item.layoutVariant === 'visual-full' && item.visual.kind !== 'none') {
      if (item.bullets.length > 0) {
        drawBullets(pdf, item.bullets.slice(0, 2), MX, bodyY, CW, 20, theme, 10);
        drawVisualPdf(pdf, item.visual, MX, bodyY + 22, CW, bodyH - 22, theme);
      } else {
        drawVisualPdf(pdf, item.visual, MX, bodyY, CW, bodyH, theme);
      }
    } else if (item.layoutVariant === 'visual-right' && item.visual.kind !== 'none') {
      const leftW = CW * 0.41;
      drawBullets(pdf, item.bullets, MX, bodyY, leftW, bodyH, theme, 10.5);
      drawVisualPdf(pdf, item.visual, MX + leftW + 9, bodyY, CW - leftW - 9, bodyH, theme);
    } else if (item.layoutVariant === 'stats-bullets' && item.visual.kind === 'stats') {
      const topH = Math.min(40, bodyH * 0.43);
      drawVisualPdf(pdf, item.visual, MX, bodyY, CW, topH, theme);
      drawBullets(pdf, item.bullets, MX, bodyY + topH + 6, CW, bodyH - topH - 6, theme, 10.5);
    } else if (item.layoutVariant === 'two-column') {
      const colW = (CW - 10) / 2;
      const left = item.secondaryBullets?.length
        ? item.bullets
        : item.bullets.slice(0, Math.ceil(item.bullets.length / 2));
      const right = item.secondaryBullets?.length
        ? item.secondaryBullets
        : item.bullets.slice(Math.ceil(item.bullets.length / 2));
      pdf.setFillColor(...hexToRgb(theme.surface));
      pdf.setDrawColor(...hexToRgb(theme.surfaceBorder));
      pdf.roundedRect(MX, bodyY + 2, colW, bodyH - 4, 2, 2, 'FD');
      pdf.roundedRect(MX + colW + 10, bodyY + 2, colW, bodyH - 4, 2, 2, 'FD');
      drawBullets(pdf, left, MX + 5, bodyY + 8, colW - 10, bodyH - 14, theme, 10.5);
      drawBullets(pdf, right, MX + colW + 15, bodyY + 8, colW - 10, bodyH - 14, theme, 10.5);
    } else {
      drawBullets(pdf, item.bullets, MX, bodyY + 2, CW, bodyH - 4, theme, 11.5);
    }

    if (item.summaryNote) {
      const sy = SAFE_BOTTOM - summaryH;
      pdf.setFillColor(...hexToRgb(theme.surface));
      pdf.setDrawColor(...hexToRgb(theme.accent));
      pdf.roundedRect(MX, sy, CW, summaryH, 1.8, 1.8, 'FD');
      pdf.setFont(font, 'italic');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...hexToRgb(theme.text));
      pdf.text(pdf.splitTextToSize(item.summaryNote, CW - 10).slice(0, 2), MX + 5, sy + 6.5);
    }

    if (config.showFooter) {
      drawFooter(pdf, theme, config, idx + 1, total, logoDataUrls);
    }
  });

  const safeBase = (config.presentationTitle || 'Sidang-TA-UMM')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);

  pdf.save(`${safeBase || 'Sidang-TA-UMM'}.pdf`);
}
