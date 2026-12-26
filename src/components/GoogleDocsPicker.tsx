import React from 'react';
import type { User } from 'firebase/auth';
import { AlertCircle, FileText, Loader2, LogOut, RefreshCw, Search } from 'lucide-react';
import {
  clearInMemoryAccessToken,
  initGoogleAuth,
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
} from '../lib/firebaseAuth.ts';
import { formatBytes } from '../themes.ts';
import type { ExtractedDocument, GoogleDriveDocFile } from '../types.ts';
import { parseJsonResponse } from '../lib/safeJson.ts';

interface GoogleDocsPickerProps {
  onDocumentImported: (doc: ExtractedDocument) => void;
  disabled?: boolean;
}

export const GoogleDocsPicker: React.FC<GoogleDocsPickerProps> = ({
  onDocumentImported,
  disabled = false,
}) => {
  const [isCheckingAuth, setIsCheckingAuth] = React.useState(true);
  const [user, setUser] = React.useState<User | null>(null);
  const [accessToken, setAccessToken] = React.useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = React.useState(false);

  const [files, setFiles] = React.useState<GoogleDriveDocFile[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = React.useState(false);
  const [importingId, setImportingId] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = React.useState(false);

  React.useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const fetchFiles = React.useCallback(async (token: string, query: string) => {
    setIsLoadingFiles(true);
    setErrorMessage(null);
    setNeedsReconnect(false);
    try {
      const url = new URL('/api/gdocs/files', window.location.origin);
      if (query.trim()) url.searchParams.set('q', query.trim());
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        clearInMemoryAccessToken();
        setAccessToken(null);
        setNeedsReconnect(true);
        setFiles([]);
        setErrorMessage('Sesi akses Google Drive telah berakhir. Silakan masuk kembali dengan akun Google.');
        return;
      }
      const data = await parseJsonResponse<{ files?: GoogleDriveDocFile[]; error?: string }>(
        res,
        'Gagal memuat daftar dokumen Google Docs.'
      );
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuat daftar dokumen Google Docs.');
      }
      setFiles(Array.isArray(data.files) ? data.files : []);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal terhubung ke Google Drive.');
    } finally {
      setIsLoadingFiles(false);
    }
  }, []);

  React.useEffect(() => {
    if (accessToken) {
      const timer = setTimeout(() => {
        void fetchFiles(accessToken, searchQuery);
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [accessToken, searchQuery, fetchFiles]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMessage(null);
    setNeedsReconnect(false);
    try {
      const result = await signInWithGoogleWorkspace();
      setUser(result.user);
      setAccessToken(result.accessToken);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (/popup-closed-by-user|cancelled/i.test(msg)) {
        setErrorMessage('Jendela masuk Google ditutup sebelum selesai. Silakan coba lagi.');
      } else if (/popup-blocked/i.test(msg)) {
        setErrorMessage('Pop-up masuk diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.');
      } else {
        setErrorMessage(msg || 'Gagal menghubungkan akun Google. Silakan coba lagi.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleDisconnect = async () => {
    await signOutGoogleWorkspace();
    setUser(null);
    setAccessToken(null);
    setFiles([]);
    setSearchQuery('');
    setErrorMessage(null);
  };

  const handleSelectFile = async (file: GoogleDriveDocFile) => {
    if (!accessToken || importingId) return;
    setImportingId(file.id);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/gdocs/files/${encodeURIComponent(file.id)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.status === 401) {
        clearInMemoryAccessToken();
        setAccessToken(null);
        setNeedsReconnect(true);
        throw new Error('Sesi Google telah berakhir. Silakan hubungkan kembali akun Google.');
      }
      const data = await parseJsonResponse<{ document?: ExtractedDocument; error?: string }>(
        res,
        'Gagal membaca isi dokumen Google Docs.'
      );
      if (!res.ok || !data.document) {
        throw new Error(data.error || 'Gagal membaca isi dokumen Google Docs.');
      }
      onDocumentImported(data.document);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengimpor dokumen Google Docs.');
    } finally {
      setImportingId(null);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        <p className="mt-3 text-sm text-slate-600">Memeriksa koneksi Google Workspace...</p>
      </div>
    );
  }

  if (!accessToken || needsReconnect) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
          <FileText className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-base font-semibold text-slate-900">
          Hubungkan Akun Google Docs & Google Drive
        </h3>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          Masuk dengan akun Google Anda untuk melihat daftar dan membaca langsung dokumen Tugas Akhir di Google Docs (akses baca saja, tanpa mengubah file Anda).
        </p>

        {errorMessage && (
          <div className="mt-4 flex max-w-md items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={isSigningIn || disabled}
          className="gsi-material-button mt-6"
        >
          <div className="gsi-material-button-content-wrapper">
            <div className="gsi-material-button-icon">
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                style={{ display: 'block' }}
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
            </div>
            <span className="gsi-material-button-contents">
              {isSigningIn ? 'Menghubungkan...' : 'Sign in with Google'}
            </span>
          </div>
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      {/* Connected user bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">
            {user?.displayName || 'Akun Google'}
          </span>
          {user?.email && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="truncate text-xs text-slate-500">{user.email}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchFiles(accessToken, searchQuery)}
            disabled={isLoadingFiles}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
          <button
            type="button"
            onClick={() => void handleDisconnect()}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-red-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Putuskan
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div className="border-b border-slate-100 px-5 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul dokumen Google Docs di Drive..."
            className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
      </div>

      {errorMessage && (
        <div className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Document list */}
      <div className="max-h-[320px] divide-y divide-slate-100 overflow-y-auto px-2 py-2">
        {isLoadingFiles ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between px-3 py-3">
              <div className="space-y-2">
                <div className="h-4 w-56 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-36 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
            </div>
          ))
        ) : files.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <FileText className="h-7 w-7 text-slate-300" />
            <p className="mt-2.5 text-sm font-medium text-slate-700">
              {searchQuery.trim()
                ? 'Tidak ada dokumen Google Docs yang cocok'
                : 'Belum ada dokumen Google Docs di akun ini'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {searchQuery.trim()
                ? 'Coba kata kunci lain atau kosongkan pencarian.'
                : 'Buat atau simpan dokumen Tugas Akhir di Google Docs lalu muat ulang daftar ini.'}
            </p>
          </div>
        ) : (
          files.map((file) => {
            const isImporting = importingId === file.id;
            const modDate = file.modifiedTime
              ? new Date(file.modifiedTime).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : null;
            const owner = file.owners?.[0]?.displayName;
            const sizeLabel = file.size ? formatBytes(Number(file.size)) : null;

            return (
              <div
                key={file.id}
                className="flex items-center justify-between gap-4 rounded-lg px-3 py-2.5 hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {file.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {modDate && <span>Diubah {modDate}</span>}
                    {sizeLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{sizeLabel}</span>
                      </>
                    )}
                    {owner && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{owner}</span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(importingId) || disabled}
                  onClick={() => void handleSelectFile(file)}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#152B47] disabled:opacity-60"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Membaca...
                    </>
                  ) : (
                    'Pilih Dokumen'
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
