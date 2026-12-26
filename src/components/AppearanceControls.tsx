import React from 'react';
import { Moon, RotateCcw, Sun } from 'lucide-react';

export type UiAppearanceMode = 'light' | 'dark';

interface AppearanceControlsProps {
  mode: UiAppearanceMode;
  onChangeMode: (next: UiAppearanceMode) => void;
  onResetAppearance: () => void;
}

export const AppearanceControls: React.FC<AppearanceControlsProps> = ({
  mode,
  onChangeMode,
  onResetAppearance,
}) => {
  const [isSpinning, setIsSpinning] = React.useState(false);
  const timerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleResetClick = () => {
    setIsSpinning(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
    }, 480);
    onResetAppearance();
  };

  const isDark = mode === 'dark';

  return (
    <div
      role="group"
      aria-label="Pengaturan Tampilan"
      className="inline-flex shrink-0 items-center gap-1"
    >
      {/* Circular Sun & Moon Icon-Only Theme Switcher */}
      <div className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-100/90 p-0.5 transition-colors duration-200 dark:border-slate-700 dark:bg-slate-800/90">
        {/* Sun Icon -> Mode Terang */}
        <div className="group relative flex items-center">
          <button
            type="button"
            onClick={() => onChangeMode('light')}
            aria-pressed={!isDark}
            aria-label="Mode Terang"
            title="Mode Terang"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-all duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9E2A2B] ${
              !isDark
                ? 'bg-white text-amber-500 shadow-xs ring-1 ring-slate-200/80'
                : 'text-slate-400 hover:bg-slate-700/60 hover:text-amber-300'
            }`}
          >
            <Sun
              strokeWidth={2}
              className={`h-3.5 w-3.5 transition-transform duration-300 ease-out ${
                !isDark ? 'rotate-0 scale-105' : '-rotate-45 scale-90'
              }`}
            />
          </button>
          <span
            role="tooltip"
            className="pointer-events-none invisible absolute left-1/2 top-full z-50 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-slate-200 bg-slate-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 dark:border-slate-700 dark:bg-slate-800"
          >
            Mode Terang
          </span>
        </div>

        {/* Moon Icon -> Mode Gelap */}
        <div className="group relative flex items-center">
          <button
            type="button"
            onClick={() => onChangeMode('dark')}
            aria-pressed={isDark}
            aria-label="Mode Gelap"
            title="Mode Gelap"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-all duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9E2A2B] ${
              isDark
                ? 'bg-slate-950 text-sky-300 shadow-xs ring-1 ring-slate-700'
                : 'text-slate-500 hover:bg-white/80 hover:text-indigo-600'
            }`}
          >
            <Moon
              strokeWidth={2}
              className={`h-3.5 w-3.5 transition-transform duration-300 ease-out ${
                isDark ? 'rotate-0 scale-105' : 'rotate-45 scale-90'
              }`}
            />
          </button>
          <span
            role="tooltip"
            className="pointer-events-none invisible absolute left-1/2 top-full z-50 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-slate-200 bg-slate-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 dark:border-slate-700 dark:bg-slate-800"
          >
            Mode Gelap
          </span>
        </div>
      </div>

      {/* Tiny minimalist icon-only reset button beside the theme buttons */}
      <div className="group relative flex items-center">
        <button
          type="button"
          onClick={handleResetClick}
          title="Reset Pengaturan Tampilan"
          aria-label="Reset Pengaturan Tampilan"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition-colors duration-200 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9E2A2B] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <RotateCcw
            strokeWidth={2}
            className={`h-3 w-3 transition-transform duration-450 ease-out ${
              isSpinning ? 'animate-spin-ccw' : ''
            }`}
          />
        </button>

        {/* Clean visual tooltip on hover/focus */}
        <span
          role="tooltip"
          className="pointer-events-none invisible absolute right-0 top-full z-50 mt-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 dark:border-slate-700 dark:bg-slate-800"
        >
          Reset Pengaturan Tampilan
        </span>
      </div>
    </div>
  );
};
