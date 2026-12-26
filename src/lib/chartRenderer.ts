import { getContrastText, lightenHex, type AcademicTheme } from '../themes.ts';
import type { SlideVisual } from '../types.ts';

interface RenderOptions {
  width?: number;
  height?: number;
  hideCaption?: boolean;
  compact?: boolean;
}

const imageCache = new Map<string, string>();

function formatTickValue(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val) >= 10000) return `${(val / 1000).toFixed(0)}k`;
  if (Math.abs(val) >= 1000) return val.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(Math.abs(val) < 1 ? 2 : 1);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0 || !text.trim()) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const joined = lines[maxLines - 1];
    if (ctx.measureText(joined).width > maxWidth) {
      let truncated = joined;
      while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
        truncated = truncated.slice(0, -1);
      }
      lines[maxLines - 1] = `${truncated}…`;
    }
  }
  return lines;
}

function drawRoundedTopRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h);
  if (radius <= 0) {
    ctx.fillRect(x, y, w, h);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
}

function resolveCanvasFont(theme: AcademicTheme): string {
  const f = (theme.pptxFont || 'Source Serif 4').toLowerCase();
  if (f.includes('times')) return '"Times New Roman", Georgia, serif';
  if (f.includes('georgia') || f.includes('serif')) return 'Georgia, "Times New Roman", serif';
  return '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
}

function drawLegendWrapped(
  ctx: CanvasRenderingContext2D,
  items: { label: string; color: string }[],
  x: number,
  y: number,
  maxWidth: number,
  fontSize: number,
  fontFamily: string,
  textColor: string
): number {
  ctx.font = `600 ${fontSize}px ${fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const swatch = Math.round(fontSize * 0.9);
  const gapItem = Math.round(fontSize * 1.6);
  const rowH = Math.round(fontSize * 1.7);

  // Group into balanced centered rows
  const rows: { items: { label: string; color: string; w: number }[]; totalW: number }[] = [];
  let currentRow: { label: string; color: string; w: number }[] = [];
  let currentW = 0;

  for (const item of items) {
    const labelW = ctx.measureText(item.label).width;
    const itemW = swatch + 10 + labelW;
    if (currentRow.length > 0 && currentW + gapItem + itemW > maxWidth) {
      rows.push({ items: currentRow, totalW: currentW });
      currentRow = [{ ...item, w: itemW }];
      currentW = itemW;
    } else {
      currentW = currentRow.length === 0 ? itemW : currentW + gapItem + itemW;
      currentRow.push({ ...item, w: itemW });
    }
  }
  if (currentRow.length > 0) rows.push({ items: currentRow, totalW: currentW });

  rows.forEach((row, rIdx) => {
    let cursorX = x + (maxWidth - row.totalW) / 2;
    const cy = y + rIdx * rowH + rowH / 2;
    for (const it of row.items) {
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.roundRect(cursorX, cy - swatch / 2, swatch, swatch, 4);
      ctx.fill();

      ctx.fillStyle = textColor;
      ctx.fillText(it.label, cursorX + swatch + 10, cy + 1);
      cursorX += it.w + gapItem;
    }
  });

  return rows.length * rowH;
}

export function renderChartVisualToDataUrl(
  visual: SlideVisual,
  theme: AcademicTheme,
  options: RenderOptions = {}
): string | null {
  if (typeof document === 'undefined') return null;
  if (visual.kind !== 'chart' && visual.kind !== 'matrix') return null;

  const width = options.width ?? 1600;
  const height = options.height ?? 920;
  const compact = Boolean(options.compact);
  const hideCaption = Boolean(options.hideCaption);

  const cacheKey = JSON.stringify({
    v: visual,
    t: {
      bg: theme.background,
      isDark: theme.isDark,
      p: theme.primary,
      a: theme.accent,
      tx: theme.text,
      mt: theme.mutedText,
      sb: theme.surfaceBorder,
      sf: theme.surface,
      cp: theme.chartPalette,
      f: theme.pptxFont,
    },
    width,
    height,
    compact,
    hideCaption,
  });
  const cached = imageCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const fontFamily = resolveCanvasFont(theme);
  const cardBg = theme.isDark ? '#111A2C' : '#FFFFFF';
  const gridColor = theme.isDark ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.32)';
  const axisColor = theme.isDark ? 'rgba(148,163,184,0.45)' : 'rgba(100,116,139,0.45)';

  // Crisp card background with subtle border
  ctx.fillStyle = cardBg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = theme.surfaceBorder;
  ctx.lineWidth = Math.max(2, width / 600);
  ctx.strokeRect(1, 1, width - 2, height - 2);

  const padX = Math.round(width * (compact ? 0.05 : 0.055));
  const padTop = Math.round(height * (compact ? 0.06 : 0.065));
  const padBottom = Math.round(height * (compact ? 0.05 : 0.055));
  let cursorY = padTop;

  // Title + unit
  if (visual.title && !compact) {
    const titleText =
      visual.kind === 'chart' && visual.unit
        ? `${visual.title} (${visual.unit})`
        : visual.title;
    const titleFontSize = Math.round(height * 0.042);
    ctx.font = `700 ${titleFontSize}px ${fontFamily}`;
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titleLines = wrapTextLines(ctx, titleText, width - padX * 2, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, padX, cursorY + idx * (titleFontSize * 1.28));
    });
    cursorY += titleLines.length * (titleFontSize * 1.28) + Math.round(height * 0.025);
  } else if (visual.title && compact) {
    const titleFontSize = Math.round(height * 0.048);
    ctx.font = `700 ${titleFontSize}px ${fontFamily}`;
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const line = wrapTextLines(ctx, visual.title, width - padX * 2, 1)[0] ?? visual.title;
    ctx.fillText(line, padX, cursorY);
    cursorY += titleFontSize * 1.35 + 10;
  }

  // Reserve bottom caption space if present
  const captionFontSize = Math.round(height * 0.022);
  let captionReserve = 0;
  let captionLines: string[] = [];
  if (!hideCaption && !compact && visual.caption) {
    ctx.font = `italic 400 ${captionFontSize}px ${fontFamily}`;
    captionLines = wrapTextLines(ctx, visual.caption, width - padX * 2, 2);
    captionReserve = captionLines.length * (captionFontSize * 1.35) + Math.round(height * 0.015);
  }

  const contentBottom = height - padBottom - captionReserve;

  if (visual.kind === 'chart') {
    const labels = visual.labels;
    const series = visual.series;
    const palette = theme.chartPalette;

    if (visual.chartType === 'pie') {
      const vals = (series[0]?.values ?? []).map((v) => Math.max(0, v));
      const total = Math.max(0.0001, vals.reduce((a, b) => a + b, 0));

      const availW = width - padX * 2;
      const availH = contentBottom - cursorY;
      const radius = Math.min(availH * 0.42, availW * 0.26);
      const centerX = compact ? width * 0.5 : padX + radius + availW * 0.06;
      const centerY = cursorY + availH * 0.5;

      let startAngle = -Math.PI / 2;
      vals.forEach((v, i) => {
        const sliceAngle = (v / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, startAngle + sliceAngle);
        ctx.closePath();
        ctx.fillStyle = palette[i % palette.length];
        ctx.fill();
        ctx.lineWidth = Math.max(3, width / 400);
        ctx.strokeStyle = cardBg;
        ctx.stroke();

        // Percentage inside slice when large enough
        if (!compact && sliceAngle > 0.32) {
          const mid = startAngle + sliceAngle / 2;
          const lx = centerX + radius * 0.63 * Math.cos(mid);
          const ly = centerY + radius * 0.63 * Math.sin(mid);
          const pct = `${((v / total) * 100).toFixed(1)}%`;
          ctx.font = `700 ${Math.round(height * 0.028)}px ${fontFamily}`;
          ctx.fillStyle = getContrastText(palette[i % palette.length]);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pct, lx, ly);
        }
        startAngle += sliceAngle;
      });

      if (!compact) {
        // Right-side publication-grade legend with value & percentage
        const legendX = centerX + radius + availW * 0.08;
        const legendW = width - padX - legendX;
        const itemFont = Math.round(height * 0.029);
        const subFont = Math.round(height * 0.023);
        const rowH = Math.min(Math.round(availH / Math.max(1, labels.length)), Math.round(height * 0.095));
        const totalLegendH = labels.length * rowH;
        let ly = cursorY + Math.max(0, (availH - totalLegendH) / 2);

        labels.forEach((lbl, i) => {
          const val = vals[i] ?? 0;
          const pct = ((val / total) * 100).toFixed(1);
          const swatchSize = Math.round(itemFont * 0.92);

          ctx.fillStyle = palette[i % palette.length];
          ctx.beginPath();
          ctx.roundRect(legendX, ly + rowH * 0.5 - swatchSize / 2, swatchSize, swatchSize, 6);
          ctx.fill();

          ctx.font = `700 ${itemFont}px ${fontFamily}`;
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const lblWrapped = wrapTextLines(ctx, lbl, legendW - swatchSize - 24, 1)[0] ?? lbl;
          ctx.fillText(lblWrapped, legendX + swatchSize + 18, ly + rowH * 0.36);

          ctx.font = `600 ${subFont}px ${fontFamily}`;
          ctx.fillStyle = theme.mutedText;
          ctx.fillText(
            `${formatTickValue(val)}${visual.unit ? ` ${visual.unit}` : ''}  (${pct}%)`,
            legendX + swatchSize + 18,
            ly + rowH * 0.7
          );
          ly += rowH;
        });
      }
    } else {
      // Reserve legend height when multiple series
      const legendFont = Math.round(height * 0.026);
      let legendReserve = 0;
      if (!compact && series.length > 1) {
        // Measure rows
        ctx.font = `600 ${legendFont}px ${fontFamily}`;
        const tmpMax = width - padX * 2;
        let estRows = 1;
        let cw = 0;
        for (const s of series) {
          const iw = Math.round(legendFont * 0.9) + 10 + ctx.measureText(s.name).width;
          if (cw > 0 && cw + Math.round(legendFont * 1.6) + iw > tmpMax) {
            estRows++;
            cw = iw;
          } else {
            cw = cw === 0 ? iw : cw + Math.round(legendFont * 1.6) + iw;
          }
        }
        legendReserve = estRows * Math.round(legendFont * 1.7) + Math.round(height * 0.02);
      }

      const allVals = series.flatMap((s) => s.values);
      const rawMax = Math.max(...allVals, 1);
      const rawMin = Math.min(...allVals, 0);
      const minVal = rawMin < 0 ? rawMin * 1.12 : 0;
      const maxVal = rawMax > 0 ? rawMax * 1.14 : 1;
      const span = Math.max(0.0001, maxVal - minVal);

      const tickFont = Math.round(height * (compact ? 0.036 : 0.025));
      ctx.font = `500 ${tickFont}px ${fontFamily}`;
      const longestYLabel = formatTickValue(maxVal);
      const yLabelW = compact
        ? Math.round(width * 0.09)
        : Math.max(Math.round(width * 0.065), Math.ceil(ctx.measureText(longestYLabel).width) + 26);

      const plotX = padX + yLabelW;
      const plotW = width - padX - plotX - Math.round(width * 0.015);

      const maxLabelLen = Math.max(...labels.map((l) => l.length), 1);
      const rotateXLabels =
        !compact && (labels.length > 7 || (labels.length > 4 && maxLabelLen > 14));
      const xAxisReserve = compact
        ? Math.round(height * 0.08)
        : rotateXLabels
        ? Math.round(height * 0.165)
        : Math.round(height * 0.095);

      const plotY = cursorY + Math.round(height * 0.02);
      const plotH = Math.max(80, contentBottom - legendReserve - xAxisReserve - plotY);

      const valToY = (val: number) => plotY + plotH * (1 - (val - minVal) / span);

      // Horizontal gridlines & Y ticks
      const steps = compact ? 3 : 5;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const val = minVal + span * t;
        const gy = valToY(val);

        ctx.beginPath();
        ctx.strokeStyle = i === 0 ? axisColor : gridColor;
        ctx.lineWidth = i === 0 ? Math.max(2, width / 650) : Math.max(1.5, width / 900);
        if (i !== 0) ctx.setLineDash([8, 8]);
        else ctx.setLineDash([]);
        ctx.moveTo(plotX, gy);
        ctx.lineTo(plotX + plotW, gy);
        ctx.stroke();
        ctx.setLineDash([]);

        if (!compact) {
          ctx.fillStyle = theme.mutedText;
          ctx.font = `500 ${tickFont}px ${fontFamily}`;
          ctx.fillText(formatTickValue(val), plotX - 18, gy);
        }
      }

      // Draw bars or lines
      if (visual.chartType === 'line') {
        const stepX = plotW / Math.max(1, labels.length);
        series.forEach((s, sIdx) => {
          const color = palette[sIdx % palette.length];
          const pts = labels.map((_, i) => ({
            x: plotX + stepX * (i + 0.5),
            y: valToY(s.values[i] ?? 0),
            val: s.values[i] ?? 0,
          }));

          // Stroke line
          ctx.beginPath();
          pts.forEach((p, i) => {
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(3, width / 260);
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke();

          // Data markers & selective value labels
          const showPointLabels = !compact && labels.length <= 10 && series.length <= 2;
          pts.forEach((p) => {
            const r = compact ? 5 : labels.length > 16 ? 5 : 8;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.lineWidth = Math.max(2, width / 550);
            ctx.strokeStyle = cardBg;
            ctx.stroke();

            if (showPointLabels) {
              ctx.font = `700 ${Math.round(height * 0.021)}px ${fontFamily}`;
              ctx.fillStyle = theme.text;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              ctx.fillText(formatTickValue(p.val), p.x, p.y - r - 6);
            }
          });
        });
      } else {
        // Grouped bar chart
        const groupW = plotW / Math.max(1, labels.length);
        const innerW = Math.min(groupW * 0.72, plotW * 0.48);
        const barGap = series.length > 1 ? Math.max(3, Math.round(innerW * 0.06)) : 0;
        const barW = Math.max(6, (innerW - barGap * (series.length - 1)) / series.length);
        const zeroY = valToY(0);

        labels.forEach((_, i) => {
          const groupLeft = plotX + groupW * i + (groupW - innerW) / 2;
          series.forEach((s, sIdx) => {
            const val = s.values[i] ?? 0;
            const yVal = valToY(val);
            const bx = groupLeft + sIdx * (barW + barGap);
            const by = Math.min(yVal, zeroY);
            const bh = Math.max(2, Math.abs(zeroY - yVal));

            ctx.fillStyle = palette[sIdx % palette.length];
            drawRoundedTopRect(ctx, bx, by, barW, bh, compact ? 4 : 8);

            if (!compact && labels.length <= 8 && series.length <= 3) {
              ctx.font = `700 ${Math.round(height * 0.021)}px ${fontFamily}`;
              ctx.fillStyle = theme.text;
              ctx.textAlign = 'center';
              ctx.textBaseline = val >= 0 ? 'bottom' : 'top';
              ctx.fillText(
                formatTickValue(val),
                bx + barW / 2,
                val >= 0 ? by - 8 : by + bh + 8
              );
            }
          });
        });
      }

      // X-axis labels (never clipped!)
      if (!compact) {
        const stepX = plotW / Math.max(1, labels.length);
        const skipEvery = labels.length > 16 ? Math.ceil(labels.length / 10) : 1;
        const xFont = Math.round(height * 0.023);
        ctx.font = `500 ${xFont}px ${fontFamily}`;
        ctx.fillStyle = theme.mutedText;

        labels.forEach((lbl, i) => {
          if (i % skipEvery !== 0 && i !== labels.length - 1) return;
          const cx = plotX + stepX * (i + 0.5);
          if (rotateXLabels) {
            ctx.save();
            ctx.translate(cx, plotY + plotH + 18);
            ctx.rotate(-Math.PI / 5);
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            const txt = lbl.length > 22 ? `${lbl.slice(0, 21)}…` : lbl;
            ctx.fillText(txt, 0, 0);
            ctx.restore();
          } else {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            const wrapped = wrapTextLines(ctx, lbl, stepX * 0.92, 2);
            wrapped.forEach((line, lIdx) => {
              ctx.fillText(line, cx, plotY + plotH + 16 + lIdx * (xFont * 1.24));
            });
          }
        });
      }

      // Bottom legend
      if (!compact && series.length > 1) {
        drawLegendWrapped(
          ctx,
          series.map((s, sIdx) => ({
            label: s.name,
            color: palette[sIdx % palette.length],
          })),
          padX,
          contentBottom - legendReserve + Math.round(height * 0.01),
          width - padX * 2,
          legendFont,
          fontFamily,
          theme.mutedText
        );
      }
    }
  } else if (visual.kind === 'matrix') {
    const labels = visual.labels;
    const n = labels.length;
    const vals = visual.values;
    const allVals = vals.flat();
    const maxVal = Math.max(1, ...allVals);

    const availW = width - padX * 2;
    const availH = contentBottom - cursorY;

    const topAxisReserve = compact ? 0 : Math.round(height * 0.048);
    const leftAxisReserve = compact ? 0 : Math.round(width * 0.04);
    const headerW = compact ? Math.round(availW * 0.16) : Math.max(Math.round(availW * 0.18), 160);
    const headerH = compact ? Math.round(availH * 0.16) : Math.max(Math.round(availH * 0.13), 68);

    const gridX = padX + leftAxisReserve + headerW;
    const gridY = cursorY + topAxisReserve + headerH;
    const gridW = availW - leftAxisReserve - headerW;
    const gridH = availH - topAxisReserve - headerH;
    const cellW = gridW / Math.max(1, n);
    const cellH = gridH / Math.max(1, n);

    if (!compact) {
      // Axis headers
      ctx.font = `700 ${Math.round(height * 0.025)}px ${fontFamily}`;
      ctx.fillStyle = theme.mutedText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Label Prediksi', gridX + gridW / 2, cursorY + topAxisReserve / 2);

      ctx.save();
      ctx.translate(padX + leftAxisReserve / 2, gridY + gridH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('Label Aktual', 0, 0);
      ctx.restore();
    }

    // Top-left corner cell
    ctx.fillStyle = theme.primary;
    ctx.fillRect(padX + leftAxisReserve, cursorY + topAxisReserve, headerW, headerH);
    ctx.strokeStyle = cardBg;
    ctx.lineWidth = Math.max(2, width / 500);
    ctx.strokeRect(padX + leftAxisReserve, cursorY + topAxisReserve, headerW, headerH);

    if (!compact) {
      ctx.fillStyle = getContrastText(theme.primary);
      ctx.font = `700 ${Math.round(height * 0.022)}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'Aktual \\ Pred.',
        padX + leftAxisReserve + headerW / 2,
        cursorY + topAxisReserve + headerH / 2
      );
    }

    const colHdrFont = Math.min(Math.round(height * 0.026), Math.round(cellW * 0.22));
    labels.forEach((lbl, cIdx) => {
      const cx = gridX + cIdx * cellW;
      const cy = cursorY + topAxisReserve;
      ctx.fillStyle = theme.primary;
      ctx.fillRect(cx, cy, cellW, headerH);
      ctx.strokeStyle = cardBg;
      ctx.lineWidth = Math.max(2, width / 500);
      ctx.strokeRect(cx, cy, cellW, headerH);

      if (!compact) {
        ctx.fillStyle = getContrastText(theme.primary);
        ctx.font = `700 ${Math.max(14, colHdrFont)}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const wrapped = wrapTextLines(ctx, lbl, cellW - 14, 2);
        const lh = Math.max(16, colHdrFont * 1.18);
        wrapped.forEach((line, lIdx) => {
          ctx.fillText(line, cx + cellW / 2, cy + headerH / 2 + (lIdx - (wrapped.length - 1) / 2) * lh);
        });
      }
    });

    labels.forEach((rLbl, rIdx) => {
      const ry = gridY + rIdx * cellH;
      const rx = padX + leftAxisReserve;
      const rowTotal = (vals[rIdx] ?? []).reduce((a, b) => a + Math.max(0, b), 0);

      // Row header
      ctx.fillStyle = theme.surface;
      ctx.fillRect(rx, ry, headerW, cellH);
      ctx.strokeStyle = cardBg;
      ctx.lineWidth = Math.max(2, width / 500);
      ctx.strokeRect(rx, ry, headerW, cellH);

      if (!compact) {
        ctx.fillStyle = theme.text;
        ctx.font = `700 ${Math.max(14, Math.min(Math.round(height * 0.026), Math.round(cellH * 0.28)))}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const wrapped = wrapTextLines(ctx, rLbl, headerW - 16, 2);
        const lh = Math.max(16, Math.round(height * 0.029));
        wrapped.forEach((line, lIdx) => {
          ctx.fillText(line, rx + headerW / 2, ry + cellH / 2 + (lIdx - (wrapped.length - 1) / 2) * lh);
        });
      }

      labels.forEach((_, cIdx) => {
        const val = vals[rIdx]?.[cIdx] ?? 0;
        const ratio = Math.max(0, Math.min(1, val / maxVal));
        const bg =
          ratio > 0.55
            ? theme.primary
            : lightenHex(theme.primary, 0.92 - ratio * 0.56);
        const fg = ratio > 0.55 ? getContrastText(theme.primary) : '#0F172A';
        const cx = gridX + cIdx * cellW;

        ctx.fillStyle = bg;
        ctx.fillRect(cx, ry, cellW, cellH);
        ctx.strokeStyle = cardBg;
        ctx.lineWidth = Math.max(2, width / 500);
        ctx.strokeRect(cx, ry, cellW, cellH);

        if (!compact) {
          const valFont = Math.max(18, Math.min(Math.round(height * 0.056), Math.round(Math.min(cellW, cellH) * 0.36)));
          ctx.fillStyle = fg;
          ctx.font = `${rIdx === cIdx ? 800 : 600} ${valFont}px "Plus Jakarta Sans", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const showPct = rowTotal > 0 && n <= 6 && cellH >= 72;
          ctx.fillText(
            formatTickValue(val),
            cx + cellW / 2,
            ry + cellH / 2 - (showPct ? valFont * 0.25 : 0)
          );
          if (showPct) {
            ctx.font = `600 ${Math.max(13, Math.round(valFont * 0.42))}px ${fontFamily}`;
            ctx.fillStyle = ratio > 0.55 ? 'rgba(255,255,255,0.85)' : '#475569';
            ctx.fillText(
              `${((val / rowTotal) * 100).toFixed(1)}%`,
              cx + cellW / 2,
              ry + cellH / 2 + valFont * 0.45
            );
          }
        }
      });
    });
  }

  // Bottom caption
  if (!hideCaption && !compact && captionLines.length > 0) {
    ctx.font = `italic 400 ${captionFontSize}px ${fontFamily}`;
    ctx.fillStyle = theme.mutedText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    const startCapY = height - padBottom - (captionLines.length - 1) * (captionFontSize * 1.35);
    captionLines.forEach((line, idx) => {
      ctx.fillText(line, padX, startCapY + idx * (captionFontSize * 1.35));
    });
  }

  const dataUrl = canvas.toDataURL('image/png');
  if (imageCache.size > 60) {
    const firstKey = imageCache.keys().next().value;
    if (firstKey) imageCache.delete(firstKey);
  }
  imageCache.set(cacheKey, dataUrl);
  return dataUrl;
}
