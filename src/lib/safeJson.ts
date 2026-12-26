/**
 * Safely parses a fetch Response as JSON.
 * Prevents raw "Unexpected token '<', '<!doctype ...' is not valid JSON" errors
 * when a proxy timeout, payload limit, or SPA fallback returns HTML instead of JSON.
 */
export async function parseJsonResponse<T>(
  res: Response,
  fallbackError = 'Respons server tidak valid. Silakan coba kembali.'
): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();

  const looksLikeHtml = /^\s*<!doctype|^\s*<html/i.test(text);
  if (looksLikeHtml || !contentType.toLowerCase().includes('application/json')) {
    if (looksLikeHtml) {
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        throw new Error(
          'Server sedang sibuk atau waktu pemrosesan habis. Tunggu beberapa detik lalu coba lagi.'
        );
      }
      if (res.status === 413) {
        throw new Error('Ukuran dokumen atau data terlalu besar untuk diproses.');
      }
      throw new Error(
        'Server mengembalikan halaman HTML bukan data JSON. Pastikan layanan aktif, muat ulang halaman, lalu coba kembali.'
      );
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error(text.trim().slice(0, 180) || fallbackError);
    }
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(fallbackError);
  }
}
