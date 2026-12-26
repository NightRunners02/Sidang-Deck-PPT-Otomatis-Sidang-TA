import ummLogoColorUrl from '../assets/umm-logo.png';
import ummLogoWhiteUrl from '../assets/umm-logo-white.png';
import { getContrastText } from '../themes.ts';

// Official 2025 UMM Brand Identity logos fetched directly from https://umm.ac.id/
// - Color (light backgrounds): Logo-UMM-Text-Universitas-Color-1.png (2738 x 586, RGBA transparent PNG)
// - White (dark backgrounds):  Logo-UMM.png (1000 x 214, RGBA transparent PNG)
export const UMM_LOGO_URL: string = ummLogoColorUrl;
export const UMM_LOGO_WHITE_URL: string = ummLogoWhiteUrl;

export const UMM_LOGO_ASPECT_RATIO = 2738 / 586; // ~4.67235
export const UMM_LOGO_WHITE_ASPECT_RATIO = 1000 / 214; // ~4.6729

export interface UmmLogoDataUrls {
  color: string;
  white: string;
}

let cachedDataUrls: UmmLogoDataUrls | null = null;

export function getUmmLogoUrlForBackground(bgHex: string, fallbackIsDark = false): string {
  const isDarkBg = bgHex ? getContrastText(bgHex) === '#FFFFFF' : fallbackIsDark;
  return isDarkBg ? UMM_LOGO_WHITE_URL : UMM_LOGO_URL;
}

export function isDarkLogoBackground(bgHex: string, fallbackIsDark = false): boolean {
  return bgHex ? getContrastText(bgHex) === '#FFFFFF' : fallbackIsDark;
}

async function assetUrlToDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:image/png;base64,')) {
    return url;
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Gagal memuat aset logo resmi Universitas Muhammadiyah Malang.');
  }
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca data logo UMM.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal mengonversi logo UMM.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Converts bundled official UMM PNG logos (color & white) to base64 data URLs
 * so pptxgenjs and jsPDF embed them reliably with zero external network requests.
 */
export async function getUmmLogoDataUrls(): Promise<UmmLogoDataUrls> {
  if (cachedDataUrls) return cachedDataUrls;

  const [color, white] = await Promise.all([
    assetUrlToDataUrl(UMM_LOGO_URL),
    assetUrlToDataUrl(UMM_LOGO_WHITE_URL),
  ]);

  cachedDataUrls = { color, white };
  return cachedDataUrls;
}

export async function getUmmLogoDataUrl(): Promise<string> {
  const urls = await getUmmLogoDataUrls();
  return urls.color;
}
