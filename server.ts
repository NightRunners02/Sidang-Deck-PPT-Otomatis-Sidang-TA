import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  extractDocxDocument,
  extractGoogleDocPayload,
  extractPdfDocument,
  type GoogleDocPayload,
} from './server/extractors.ts';
import {
  detectDocumentChartsWithAI,
  enrichChapterDigestsWithAI,
  enrichDocumentIdentityWithAI,
  generateThesisDeck,
  regenerateSingleSlide,
} from './server/gemini.ts';
import type { DeckConfig, ExtractedDocument, SlideItem } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

// Configure secure in-memory upload limit (25 MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExt = new Set(['.pdf', '.docx']);
    const allowedMime = new Set([
      '',
      'application/pdf',
      'application/x-pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
      'application/x-zip-compressed',
      'application/octet-stream',
    ]);
    if (allowedExt.has(ext) && allowedMime.has((file.mimetype || '').toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Format file tidak didukung. Unggah file PDF (.pdf) atau Word (.docx).'));
    }
  },
});

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 10 ? token : null;
}

const FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

function mapGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/PERMISSION_DENIED|API_KEY_INVALID|403|401/i.test(raw)) {
    return {
      status: 403,
      message:
        'Akses layanan AI ditolak. Pastikan kunci API sudah terkonfigurasi dengan benar di panel Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|RateLimitError|too_many_requests|rate limit/i.test(raw)) {
    return {
      status: 429,
      message:
        'Batas kuota layanan AI tercapai sementara. Tunggu beberapa saat lalu coba Generate Ulang.',
    };
  }
  return {
    status: 500,
    message: raw || 'Terjadi kendala saat memproses permintaan.',
  };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// 1. Upload & extract PDF or DOCX
app.post('/api/documents/upload', (req: Request, res: Response) => {
  upload.single('file')(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'Ukuran file melebihi batas maksimal 25 MB.' });
        return;
      }
      res.status(400).json({
        error: uploadErr instanceof Error ? uploadErr.message : 'Gagal menerima file unggahan.',
      });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Tidak ada file yang diunggah.' });
      return;
    }

    try {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeName = path.basename(file.originalname || 'dokumen-ta').slice(0, 180);
      let extracted: ExtractedDocument;

      if (ext === '.pdf') {
        extracted = await extractPdfDocument(file.buffer, safeName);
      } else if (ext === '.docx') {
        extracted = await extractDocxDocument(file.buffer, safeName);
      } else {
        res.status(400).json({ error: 'Format file tidak didukung. Gunakan PDF (.pdf) atau DOCX (.docx).' });
        return;
      }

      const [enriched, detectedCharts, chapterDigests] = await Promise.all([
        enrichDocumentIdentityWithAI(extracted),
        detectDocumentChartsWithAI(extracted),
        enrichChapterDigestsWithAI(extracted),
      ]);
      res.json({ document: { ...enriched, detectedCharts, chapterDigests } });
    } catch (err: unknown) {
      console.error('[upload] extraction error:', err);
      res.status(422).json({
        error: err instanceof Error ? err.message : 'Dokumen tidak dapat dibaca atau diekstrak.',
      });
    }
  });
});

// 2. Proxy Google Drive API to list user's Google Docs (client sends OAuth Bearer token)
app.get('/api/gdocs/files', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi Google belum terhubung. Silakan masuk dengan akun Google.' });
    return;
  }

  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const escapedSearch = rawQuery.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const driveQuery = escapedSearch
    ? `mimeType='application/vnd.google-apps.document' and trashed=false and name contains '${escapedSearch}'`
    : `mimeType='application/vnd.google-apps.document' and trashed=false`;

  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('q', driveQuery);
  url.searchParams.set('pageSize', '30');
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set('fields', 'files(id,name,modifiedTime,size,owners(displayName,emailAddress),webViewLink)');
  url.searchParams.set('supportsAllDrives', 'true');
  url.searchParams.set('includeItemsFromAllDrives', 'true');

  try {
    const driveRes = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (driveRes.status === 401) {
      res.status(401).json({ error: 'Sesi Google telah berakhir. Silakan hubungkan kembali akun Google.' });
      return;
    }
    if (!driveRes.ok) {
      const errBody = await driveRes.text();
      console.error('[gdocs/files] Drive API error:', driveRes.status, errBody);
      res.status(driveRes.status).json({
        error: 'Gagal mengambil daftar dokumen dari Google Drive. Pastikan izin akses Google Drive telah diberikan.',
      });
      return;
    }

    const data = (await driveRes.json()) as { files?: unknown[] };
    res.json({ files: Array.isArray(data.files) ? data.files : [] });
  } catch (err: unknown) {
    console.error('[gdocs/files] network error:', err);
    res.status(502).json({ error: 'Koneksi ke Google Drive gagal. Periksa koneksi jaringan dan coba lagi.' });
  }
});

// 3. Proxy Google Docs API to read & parse selected Google Doc
app.get('/api/gdocs/files/:fileId', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi Google belum terhubung. Silakan masuk dengan akun Google.' });
    return;
  }

  const fileId = String(req.params.fileId ?? '');
  if (!FILE_ID_REGEX.test(fileId)) {
    res.status(400).json({ error: 'ID dokumen Google Docs tidak valid.' });
    return;
  }

  try {
    const metaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,size&supportsAllDrives=true`;
    const docUrl = `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}`;

    const [metaRes, docRes] = await Promise.all([
      fetch(metaUrl, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(docUrl, { headers: { Authorization: `Bearer ${token}` } }),
    ]);

    if (metaRes.status === 401 || docRes.status === 401) {
      res.status(401).json({ error: 'Sesi Google telah berakhir. Silakan hubungkan ulang akun Google.' });
      return;
    }

    if (!docRes.ok) {
      const errText = await docRes.text();
      console.error('[gdocs/read] Docs API error:', docRes.status, errText);
      res.status(docRes.status).json({
        error:
          'Tidak dapat membaca isi dokumen Google Docs ini. Pastikan file bukan format lain dan Anda memiliki akses baca.',
      });
      return;
    }

    const meta = metaRes.ok ? ((await metaRes.json()) as { name?: string; size?: string }) : {};
    const docPayload = (await docRes.json()) as GoogleDocPayload;
    const sizeBytes = meta.size ? Number(meta.size) || 0 : 0;

    const extracted = extractGoogleDocPayload(docPayload, meta.name || 'Google Docs TA', sizeBytes);
    const [enriched, detectedCharts, chapterDigests] = await Promise.all([
      enrichDocumentIdentityWithAI(extracted),
      detectDocumentChartsWithAI(extracted),
      enrichChapterDigestsWithAI(extracted),
    ]);
    res.json({ document: { ...enriched, detectedCharts, chapterDigests } });
  } catch (err: unknown) {
    console.error('[gdocs/read] error:', err);
    res.status(422).json({
      error: err instanceof Error ? err.message : 'Gagal membaca dokumen Google Docs.',
    });
  }
});

const GenerateBodySchema = z.object({
  document: z.object({
    id: z.string(),
    sourceType: z.enum(['pdf', 'docx', 'gdocs']),
    fileName: z.string().min(1),
    fileSizeBytes: z.number(),
    mimeType: z.string(),
    pageCount: z.number(),
    wordCount: z.number(),
    charCount: z.number(),
    detectedTitle: z.string(),
    detectedAuthor: z.string(),
    detectedNim: z.string(),
    detectedAdvisor1: z.string(),
    detectedAdvisor2: z.string(),
    detectedProgram: z.string(),
    detectedFaculty: z.string(),
    detectedInstitution: z.string(),
    detectedYear: z.string(),
    sections: z.array(z.any()),
    tables: z.array(z.any()),
    figures: z.array(z.any()),
    detectedCharts: z.array(z.any()).optional(),
    fullText: z.string().min(10),
    extractedAt: z.string(),
    warnings: z.array(z.string()),
    identityWarnings: z.array(z.string()).optional(),
  }),
  config: z.object({
    presentationTitle: z.string().min(1),
    studentName: z.string(),
    nim: z.string(),
    studyProgram: z.string(),
    faculty: z.string(),
    institution: z.string(),
    advisor1: z.string(),
    advisor2: z.string(),
    defenseYear: z.string(),
    themeId: z.string().optional(),
    customPrimaryColor: z.string().optional(),
    fontFamily: z.string().optional(),
    fontMode: z.enum(['auto', 'times-new-roman']).default('auto'),
    layoutStyle: z.string().optional(),
    autoDesignRationale: z.string().optional(),
    slideCountMode: z.enum(['auto', 'custom']).default('custom'),
    targetSlideCount: z.number().int().min(5).max(50).default(15),
    chapterMode: z.enum(['auto', 'custom']).optional(),
    enabledChapters: z.array(z.enum(['bab1', 'bab2', 'bab3', 'bab4', 'bab5'])).optional(),
    chapterSlideCounts: z.record(z.string(), z.number().int().min(1).max(15)).optional(),
    chapterMappingOverrides: z
      .record(z.string(), z.enum(['bab1', 'bab2', 'bab3', 'bab4', 'bab5', 'front', 'back']))
      .optional(),
    selectedSectionIds: z.array(z.string()),
    selectedChartIds: z.array(z.string()).optional(),
    chartOrder: z.array(z.string()).optional(),
    chartSelectionConfigured: z.boolean().optional(),
    language: z.enum(['id', 'en']),
    tone: z.enum(['formal', 'akademik', 'ringkas']),
    showFooter: z.boolean(),
    showFooterOnCover: z.boolean(),
    slideNumberFormat: z.enum(['padded', 'simple', 'of_id']),
    footerLabel: z.string(),
  }),
});

// 4. Generate presentation deck with SSE real-time progress
app.post('/api/deck/generate', async (req: Request, res: Response) => {
  const parsed = GenerateBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data konfigurasi presentasi atau dokumen tidak lengkap.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const deck = await generateThesisDeck(
      parsed.data.document as ExtractedDocument,
      parsed.data.config as DeckConfig,
      (message, progress, stage) => {
        sendEvent({ stage, progress, message });
      }
    );

    sendEvent({
      stage: 'done',
      progress: 100,
      message: `Presentasi berhasil disusun (${deck.slides.length} slide siap diedit).`,
      deck,
    });
  } catch (err: unknown) {
    console.error('[deck/generate] error:', err);
    const { message } = mapGeminiErrorMessage(err);
    sendEvent({
      stage: 'error',
      progress: 0,
      message,
      error: message,
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// 5. Regenerate a single slide
app.post('/api/deck/regenerate-slide', async (req: Request, res: Response) => {
  const schema = z.object({
    slide: z.any(),
    document: z.any(),
    config: z.any(),
    instruction: z.string().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !parsed.data.slide || !parsed.data.document?.fullText) {
    res.status(400).json({ error: 'Parameter regenerasi slide tidak lengkap.' });
    return;
  }

  try {
    const updatedSlide = await regenerateSingleSlide(
      parsed.data.slide as SlideItem,
      parsed.data.document as ExtractedDocument,
      parsed.data.config as DeckConfig,
      parsed.data.instruction
    );
    res.json({ slide: updatedSlide });
  } catch (err: unknown) {
    console.error('[deck/regenerate-slide] error:', err);
    const { status, message } = mapGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Always return JSON for unknown /api routes instead of falling through to SPA HTML
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Always return JSON for Express errors on API requests (e.g. body too large / invalid JSON)
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (req.path.startsWith('/api')) {
    const typedErr = err as { status?: number; type?: string; message?: string };
    if (typedErr?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Ukuran data terlalu besar (maksimal 25 MB).' });
      return;
    }
    if (typedErr?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Format data permintaan JSON tidak valid.' });
      return;
    }
    console.error('[api] unhandled error:', err);
    res.status(typedErr?.status && typedErr.status >= 400 ? typedErr.status : 500).json({
      error: typedErr?.message || 'Terjadi kendala pada server.',
    });
    return;
  }
  next(err);
});

// Mount Vite middleware in dev, or serve dist static build in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`SidangDeck server berjalan di http://localhost:${PORT}`);
  });
  server.requestTimeout = 300000;
  server.headersTimeout = 65000;
}

export default app;

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Gagal menjalankan server:', err);
    process.exit(1);
  });
}
