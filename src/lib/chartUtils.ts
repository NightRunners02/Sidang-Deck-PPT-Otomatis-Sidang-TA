import type {
  ChartCategory,
  ChartTargetPlacement,
  DetectedChartCandidate,
  ExtractedDocument,
  ExtractedTable,
  SlideVisual,
} from '../types.ts';

export const CHART_CATEGORY_LABELS: Record<ChartCategory, string> = {
  data_distribution: 'Distribusi Data Penelitian',
  sentiment_distribution: 'Distribusi Sentimen',
  aspect_distribution: 'Distribusi Aspek',
  sentiment_by_aspect: 'Sentimen Berdasarkan Aspek',
  training_accuracy: 'Akurasi Training & Validation',
  training_loss: 'Loss Training & Validation',
  confusion_matrix: 'Confusion Matrix',
  model_evaluation: 'Hasil Evaluasi Model',
  test_comparison: 'Perbandingan Hasil Pengujian',
  additional: 'Visualisasi Tambahan',
};

export const CHART_PLACEMENT_LABELS: Record<ChartTargetPlacement, string> = {
  methodology: 'Metodologi / Dataset',
  results: 'Hasil Penelitian',
  evaluation: 'Pengujian & Evaluasi Model',
  analysis: 'Pembahasan & Analisis',
};

export function isValidChartVisual(visual: SlideVisual | null | undefined): boolean {
  if (!visual) return false;
  if (visual.kind === 'chart') {
    if (!Array.isArray(visual.labels) || visual.labels.length < 2) return false;
    if (!Array.isArray(visual.series) || visual.series.length === 0) return false;
    const validSeries = visual.series.filter(
      (s) =>
        s &&
        Array.isArray(s.values) &&
        s.values.length === visual.labels.length &&
        s.values.every((v) => typeof v === 'number' && Number.isFinite(v)) &&
        s.values.some((v) => v !== 0)
    );
    if (validSeries.length === 0) return false;
    if (visual.chartType === 'pie') {
      const vals = validSeries[0].values;
      if (vals.some((v) => v < 0)) return false;
      const sum = vals.reduce((a, b) => a + b, 0);
      if (sum <= 0) return false;
    }
    return true;
  }
  if (visual.kind === 'matrix') {
    if (!Array.isArray(visual.labels) || visual.labels.length < 2) return false;
    if (!Array.isArray(visual.values) || visual.values.length !== visual.labels.length) return false;
    const allFinite = visual.values.every(
      (row) =>
        Array.isArray(row) &&
        row.length === visual.labels.length &&
        row.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    );
    if (!allFinite) return false;
    return visual.values.flat().some((v) => v > 0);
  }
  return false;
}

export function filterValidCharts(
  candidates: DetectedChartCandidate[] | undefined | null
): DetectedChartCandidate[] {
  if (!Array.isArray(candidates)) return [];
  const seenIds = new Set<string>();
  const seenFingerprints = new Set<string>();
  const result: DetectedChartCandidate[] = [];

  for (const c of candidates) {
    if (!c || !c.id || !c.name || !isValidChartVisual(c.visual)) continue;
    if (seenIds.has(c.id)) continue;

    // Deduplicate identical data visual payloads
    const fp =
      c.visual.kind === 'chart'
        ? `chart:${c.visual.chartType}:${c.visual.labels.join('|')}:${c.visual.series
            .map((s) => s.values.join(','))
            .join(';')}`
        : c.visual.kind === 'matrix'
        ? `matrix:${c.visual.labels.join('|')}:${c.visual.values.map((r) => r.join(',')).join(';')}`
        : '';
    if (fp && seenFingerprints.has(fp)) continue;

    seenIds.add(c.id);
    if (fp) seenFingerprints.add(fp);
    result.push({
      ...c,
      name: c.name.trim(),
      description: (c.description || '').trim(),
      source: (c.source || 'Dokumen Tugas Akhir').trim(),
      interpretation: (c.interpretation || '').trim(),
    });
  }
  return result;
}

export function sortChartsByOrder(
  charts: DetectedChartCandidate[],
  order?: string[]
): DetectedChartCandidate[] {
  if (!Array.isArray(order) || order.length === 0) return [...charts];
  const indexMap = new Map(order.map((id, idx) => [id, idx]));
  return [...charts].sort((a, b) => {
    const ai = indexMap.has(a.id) ? indexMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const bi = indexMap.has(b.id) ? indexMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
    return ai - bi;
  });
}

export function getOrderedSelectedCharts(
  availableCharts: DetectedChartCandidate[] | undefined,
  selectedIds: string[] | undefined,
  order: string[] | undefined
): DetectedChartCandidate[] {
  const valid = filterValidCharts(availableCharts);
  if (valid.length === 0) return [];
  const ordered = sortChartsByOrder(valid, order);
  if (!Array.isArray(selectedIds)) return [];
  const idSet = new Set(selectedIds);
  return ordered.filter((c) => idSet.has(c.id));
}

function parseLocaleNumber(raw: string): number | null {
  let cleaned = raw
    .replace(/%/g, '')
    .replace(/\s+/g, '')
    .replace(/[a-zA-Z]+$/g, '')
    .trim();
  if (!cleaned || !/^-?\d/.test(cleaned)) return null;

  // Handle Indonesian thousands/decimal separators (e.g., 1.250 -> 1250, 0,87 -> 0.87, 92,4 -> 92.4)
  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  } else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d+,\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function inferCategoryAndPlacement(
  title: string,
  headers: string[],
  labels: string[]
): { category: ChartCategory; placement: ChartTargetPlacement } {
  const combined = `${title} ${headers.join(' ')} ${labels.join(' ')}`.toLowerCase();

  if (/confusion\s*matrix|matriks\s*konfusi|aktual\s*[\\\/]\s*prediksi/.test(combined)) {
    return { category: 'confusion_matrix', placement: 'evaluation' };
  }
  if (/sentimen.*aspek|aspek.*sentimen/.test(combined)) {
    return { category: 'sentiment_by_aspect', placement: 'results' };
  }
  if (/akurasi.*(train|latih).*(val|validasi)|training.*accuracy|val_acc/.test(combined)) {
    return { category: 'training_accuracy', placement: 'evaluation' };
  }
  if (/loss.*(train|latih).*(val|validasi)|training.*loss|val_loss/.test(combined)) {
    return { category: 'training_loss', placement: 'evaluation' };
  }
  if (/sentimen|positif|negatif|netral/.test(combined) && labels.length <= 6) {
    return { category: 'sentiment_distribution', placement: 'results' };
  }
  if (/aspek|kategori|topik/.test(combined) && /jumlah|distribusi|frekuensi|total|persen/.test(combined)) {
    return { category: 'aspect_distribution', placement: 'results' };
  }
  if (/precision|recall|f1|f-measure|akurasi|accuracy|rmse|mae|mape|auc|evaluasi\s*model/.test(combined)) {
    return { category: 'model_evaluation', placement: 'evaluation' };
  }
  if (/perbandingan|skenario|eksperimen|komparasi|baseline|vs\b|model/.test(combined)) {
    return { category: 'test_comparison', placement: 'analysis' };
  }
  if (/dataset|data\s*latih|data\s*uji|training|testing|validasi|split|distribusi\s*data|jumlah\s*data/.test(combined)) {
    return { category: 'data_distribution', placement: 'methodology' };
  }
  return { category: 'additional', placement: 'results' };
}

function buildFactualInterpretation(
  title: string,
  visual: SlideVisual
): string {
  if (visual.kind === 'chart') {
    const primary = visual.series[0];
    if (!primary || primary.values.length === 0) return '';
    let maxIdx = 0;
    let minIdx = 0;
    for (let i = 1; i < primary.values.length; i++) {
      if (primary.values[i] > primary.values[maxIdx]) maxIdx = i;
      if (primary.values[i] < primary.values[minIdx]) minIdx = i;
    }
    const unit = visual.unit ? ` ${visual.unit}` : '';
    const maxLbl = visual.labels[maxIdx];
    const maxVal = primary.values[maxIdx];
    const minLbl = visual.labels[minIdx];
    const minVal = primary.values[minIdx];
    if (visual.chartType === 'pie') {
      const total = primary.values.reduce((a, b) => a + Math.max(0, b), 0);
      const pct = total > 0 ? ((maxVal / total) * 100).toFixed(1) : '0';
      return `Nilai tertinggi pada ${title} tercatat di "${maxLbl}" sebesar ${maxVal}${unit} (${pct}% dari total ${total}${unit}).`;
    }
    if (visual.chartType === 'line') {
      const first = primary.values[0];
      const last = primary.values[primary.values.length - 1];
      const trend = last > first ? 'meningkat' : last < first ? 'menurun' : 'stabil';
      return `${primary.name} cenderung ${trend} dari ${first}${unit} (${visual.labels[0]}) hingga ${last}${unit} (${visual.labels[visual.labels.length - 1]}).`;
    }
    if (visual.labels.length >= 2 && maxVal !== minVal) {
      return `Berdasarkan data "${primary.name}", nilai tertinggi terdapat pada "${maxLbl}" (${maxVal}${unit}) dan terendah pada "${minLbl}" (${minVal}${unit}).`;
    }
    return `Visualisasi ${title} menyajikan ${visual.labels.length} kategori dengan ${visual.series.length} seri data dari dokumen.`;
  }

  if (visual.kind === 'matrix') {
    const n = visual.labels.length;
    let diagSum = 0;
    let total = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const v = visual.values[r]?.[c] ?? 0;
        total += v;
        if (r === c) diagSum += v;
      }
    }
    if (total > 0) {
      const acc = ((diagSum / total) * 100).toFixed(1);
      return `Dari total ${total} sampel evaluasi, ${diagSum} prediksi berada pada diagonal benar (${acc}%).`;
    }
  }
  return '';
}

function tryConvertTableToChart(table: ExtractedTable, index: number): DetectedChartCandidate | null {
  if (!table || !Array.isArray(table.headers) || table.headers.length < 2) return null;
  if (!Array.isArray(table.rows) || table.rows.length < 2) return null;

  const cleanTitle = (table.title || `Tabel ${index + 1}`).replace(/^(Tabel|Table)\s+\d+(?:\.\d+)*\s*[:.\-–]?\s*/i, '').trim() || `Tabel ${index + 1}`;
  const fullSource = table.title || `Tabel ${index + 1}`;
  const headers = table.headers.map((h) => (h || '').trim());
  const rows = table.rows.filter((r) => Array.isArray(r) && r.some((cell) => (cell || '').trim().length > 0));
  if (rows.length < 2) return null;

  // 1. Check if table is a square Confusion Matrix
  const isMatrixHeader =
    /confusion|konfusi|aktual|prediksi/i.test(`${fullSource} ${headers[0]}`) ||
    (rows.length === headers.length - 1 &&
      rows.every((r, idx) => r[0]?.trim().toLowerCase() === headers[idx + 1]?.trim().toLowerCase()));

  if (isMatrixHeader && rows.length >= 2 && rows.length <= 8 && headers.length - 1 === rows.length) {
    const labels = headers.slice(1).map((h) => h.slice(0, 24));
    const matrixValues: number[][] = [];
    let validMatrix = true;
    for (let r = 0; r < rows.length; r++) {
      const rowVals: number[] = [];
      for (let c = 1; c < headers.length; c++) {
        const parsed = parseLocaleNumber(rows[r]?.[c] ?? '');
        if (parsed === null || parsed < 0) {
          validMatrix = false;
          break;
        }
        rowVals.push(parsed);
      }
      if (!validMatrix) break;
      matrixValues.push(rowVals);
    }
    if (validMatrix && matrixValues.flat().some((v) => v > 0)) {
      const visual: SlideVisual = {
        kind: 'matrix',
        title: cleanTitle,
        labels,
        values: matrixValues,
        caption: `Sumber: ${fullSource}`,
      };
      return {
        id: `chart-tbl-matrix-${index + 1}`,
        category: 'confusion_matrix',
        name: /confusion/i.test(cleanTitle) ? cleanTitle : `Confusion Matrix – ${cleanTitle}`,
        description: `Matriks evaluasi ${labels.length}×${labels.length} kelas dari dokumen (${labels.join(', ')}).`,
        source: fullSource,
        targetPlacement: 'evaluation',
        interpretation: buildFactualInterpretation(cleanTitle, visual),
        visual,
      };
    }
  }

  // 2. General numeric table -> bar / line / pie chart
  const filteredRows = rows.filter((r) => !/^(total|jumlah\s+keseluruhan|rata-rata\s+total)$/i.test((r[0] || '').trim()));
  if (filteredRows.length < 2) return null;

  const labels = filteredRows.slice(0, 20).map((r, i) => (r[0] || `Item ${i + 1}`).trim().slice(0, 32));
  const numericCols: { name: string; values: number[]; hasPercent: boolean }[] = [];

  for (let c = 1; c < headers.length; c++) {
    const colVals: number[] = [];
    let hasPercent = false;
    let valid = true;
    for (let r = 0; r < labels.length; r++) {
      const rawCell = filteredRows[r]?.[c] ?? '';
      if (rawCell.includes('%')) hasPercent = true;
      const num = parseLocaleNumber(rawCell);
      if (num === null) {
        valid = false;
        break;
      }
      colVals.push(num);
    }
    if (valid && colVals.some((v) => v !== 0)) {
      numericCols.push({
        name: headers[c] || `Seri ${c}`,
        values: colVals,
        hasPercent,
      });
    }
  }

  if (numericCols.length === 0) return null;

  // Limit to at most 4 clearest series for readability
  const chosenSeries = numericCols.slice(0, 4).map((col) => ({
    name: col.name.slice(0, 28),
    values: col.values,
  }));

  const { category, placement } = inferCategoryAndPlacement(cleanTitle, headers, labels);
  const isEpochLine =
    category === 'training_accuracy' ||
    category === 'training_loss' ||
    /epoch|iterasi|step|fold/i.test(headers[0] || '');
  const isPieCandidate =
    chosenSeries.length === 1 &&
    (category === 'sentiment_distribution' || category === 'data_distribution') &&
    labels.length >= 2 &&
    labels.length <= 5 &&
    chosenSeries[0].values.every((v) => v >= 0);

  const unit = numericCols.every((c) => c.hasPercent) ? '%' : undefined;
  const chartType: 'bar' | 'line' | 'pie' = isEpochLine ? 'line' : isPieCandidate ? 'pie' : 'bar';
  const visual: SlideVisual = {
    kind: 'chart',
    chartType,
    title: cleanTitle,
    labels,
    series: chosenSeries,
    unit,
    caption: `Sumber: ${fullSource}`,
  };

  if (!isValidChartVisual(visual)) return null;

  const friendlyName =
    category !== 'additional' && !cleanTitle.toLowerCase().includes(CHART_CATEGORY_LABELS[category].toLowerCase().slice(0, 8))
      ? `Grafik ${CHART_CATEGORY_LABELS[category]}`
      : cleanTitle.startsWith('Grafik')
      ? cleanTitle
      : `Grafik ${cleanTitle}`;

  return {
    id: `chart-tbl-${index + 1}`,
    category,
    name: friendlyName.slice(0, 72),
    description: `${chosenSeries.length} seri data (${chosenSeries.map((s) => s.name).join(', ')}) pada ${labels.length} kategori.`,
    source: fullSource,
    targetPlacement: placement,
    interpretation: buildFactualInterpretation(friendlyName, visual),
    visual,
  };
}

export function extractChartsFromDocumentTables(doc: ExtractedDocument): DetectedChartCandidate[] {
  const candidates: DetectedChartCandidate[] = [];
  const tables = Array.isArray(doc.tables) ? doc.tables : [];
  for (let i = 0; i < tables.length; i++) {
    const c = tryConvertTableToChart(tables[i], i);
    if (c) candidates.push(c);
  }
  return filterValidCharts(candidates);
}
