import React from 'react';
import { renderChartVisualToDataUrl } from '../lib/chartRenderer.ts';
import type { AcademicTheme } from '../themes.ts';
import type { SlideVisual } from '../types.ts';

interface RenderedChartImageProps {
  visual: SlideVisual;
  theme: AcademicTheme;
  width?: number;
  height?: number;
  compact?: boolean;
  hideCaption?: boolean;
  alt?: string;
  className?: string;
}

export const RenderedChartImage: React.FC<RenderedChartImageProps> = ({
  visual,
  theme,
  width = 1600,
  height = 920,
  compact = false,
  hideCaption = false,
  alt,
  className,
}) => {
  const dataUrl = React.useMemo(
    () =>
      renderChartVisualToDataUrl(visual, theme, {
        width,
        height,
        compact,
        hideCaption,
      }),
    [visual, theme, width, height, compact, hideCaption]
  );

  if (!dataUrl) return null;

  return (
    <img
      src={dataUrl}
      alt={alt ?? (visual.kind !== 'none' ? visual.title : 'Visualisasi grafik') ?? 'Visualisasi grafik'}
      className={className ?? 'h-full w-full rounded-xl object-contain'}
      draggable={false}
    />
  );
};
