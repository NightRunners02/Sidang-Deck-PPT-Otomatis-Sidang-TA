<div align="center">

# 🎓 SidangDeck — Generator PPT Otomatis Sidang TA (UMM)

**Platform penyusun presentasi sidang Tugas Akhir berbasis analisis dokumen terstruktur untuk menghasilkan berkas PowerPoint (`.pptx`) dan PDF berkualitas akademik secara otomatis.**

[![React](https://img.shields.io/badge/React-19.0-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Gemini API](https://img.shields.io/badge/Gemini_SDK-2.4-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![PptxGenJS](https://img.shields.io/badge/PptxGenJS-4.0-D24726?style=for-the-badge&logo=microsoftpowerpoint&logoColor=white)](https://gitbrent.github.io/PptxGenJS/)
[![jsPDF](https://img.shields.io/badge/jsPDF-4.2-EC1C24?style=for-the-badge&logo=adobeacrobatreader&logoColor=white)](https://rawgit.com/MrRio/jsPDF/master/docs/)
[![Firebase](https://img.shields.io/badge/Firebase_Auth-13.5-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![License](https://img.shields.io/badge/Academic_Use-UMM_Standard-9E2A2B?style=for-the-badge)](#)

</div>

---

## Daftar Isi

1. [Ringkasan Eksekutif](#ringkasan-eksekutif)
2. [Fitur Utama](#fitur-utama)
3. [Arsitektur Sistem & Alur Kerja](#arsitektur-sistem--alur-kerja)
4. [Tumpukan Teknologi (Tech Stack)](#tumpukan-teknologi-tech-stack)
5. [Struktur Direktori Proyek](#struktur-direktori-proyek)
6. [Referensi API Backend](#referensi-api-backend)
7. [Instalasi & Konfigurasi Lokal](#instalasi--konfigurasi-lokal)
8. [Panduan Penggunaan](#panduan-penggunaan)
9. [Standarisasi Akademik & Kepatuhan Visual](#standarisasi-akademik--kepatuhan-visual)
10. [Daftar Pustaka](#daftar-pustaka)

---

## Ringkasan Eksekutif

**SidangDeck** dirancang untuk membantu mahasiswa tingkat akhir—khususnya di lingkungan **Universitas Muhammadiyah Malang (UMM)**—mengonversi naskah Tugas Akhir / Skripsi berformat **PDF (`.pdf`)**, **Microsoft Word (`.docx`)**, maupun **Google Docs** menjadi dek presentasi sidang berstandar akademik (`16:9`) secara cepat, akurat, dan siap ekspor.

Sistem memadukan ekstraksi dokumen multi-format di sisi server, validasi identitas mahasiswa *real-time*, deteksi data numerik dan grafik berbasis naskah asli, pemilihan tata letak serta palet desain otomatis oleh AI, pratinjau kanvas interaktif lengkap dengan catatan presenter, hingga ekspor langsung ke **`.pptx`** dan **`.pdf`**.

---

## Fitur Utama

### 1. Ekstraksi Multi-Sumber & Deteksi Identitas Otomatis
- Mendukung unggah lokal berkas **`.pdf`** (`pdfjs-dist`), **`.docx`** (`mammoth`), serta impor langsung dari **Google Drive / Google Docs** melalui otentikasi OAuth 2.0 berbasis Firebase.
- Mendeteksi otomatis metadata sidang dari halaman sampul, halaman identitas, lembar persetujuan, dan lembar pengesahan:
  - **Judul Lengkap Tugas Akhir**
  - **Nama Mahasiswa & NIM**
  - **Dosen Pembimbing 1** *(wajib)* & **Dosen Pembimbing 2** *(opsional)*
  - **Program Studi, Fakultas, dan Tahun Pelaksanaan Sidang**
- Indikator status verifikasi **real-time** (*Identitas Terverifikasi* vs *Perlu Konfirmasi Identitas*) tanpa mewajibkan lembar pengesahan apabila 4 kolom wajib sudah terisi atau terkonfirmasi.

### 2. Identitas Visual & Sampul Resmi UMM Otomatis
- Menyematkan aset **Logo Resmi Universitas Muhammadiyah Malang** beresolusi tinggi dengan rasio aspek asli (tanpa distorsi) pada posisi proporsional di slide Cover.
- Menampilkan struktur sampul akademik lengkap: Logo UMM, label `PRESENTASI SIDANG TUGAS AKHIR`, judul lengkap, nama & NIM mahasiswa, program studi, fakultas, nama dosen pembimbing, serta tahun sidang.

### 3. Desain Otomatis & Pengaturan Slide Presisi
- **Desain Adaptif Otomatis**: AI menentukan kombinasi palet warna akademik, tipografi (termasuk opsi khusus *Times New Roman* standar akademik UMM), dan variasi tata letak slide (*split*, *card grid*, *timeline*, *diagram alur*, *metric callout*, *comparison*, *chart*) berdasarkan karakteristik riset.
- **Range Slider Total Jumlah Slide**: Pengaturan interaktif rentang **5–50 slide** (default **15 slide**), dilengkapi tombol pilihan cepat (`5`, `10`, `12`, `15`, `20`, `25`, `30`) dan input manual tervalidasi agar jumlah slide akhir presisi termasuk Cover dan Penutup.

### 4. Seleksi & Rendering Grafik Berbasis Data Naskah Asli
- Mendeteksi secara otomatis grafik/visualisasi yang benar-benar didukung oleh tabel atau angka nyata di dalam dokumen (seperti distribusi data, sentimen, akurasi/loss training-validation, *confusion matrix*, atau perbandingan evaluasi model) tanpa fabrikasi data.
- Panel **Grafik dan Visualisasi yang Akan Dimasukkan ke PPT** dilengkapi *checkbox* multi-pilih, tombol **Pilih Semua / Hapus Semua Pilihan**, indikator jumlah terpilih, kontrol urutan (*drag-and-drop* / naik-turun), serta modal pratinjau resolusi tinggi (`1600×920` DPI tinggi via HTML5 Canvas).

### 5. Editor Interaktif, Mode Siang/Malam, & Ekspor Multi-Format
- **Progres Real-Time (SSE)**: Pemantauan tahapan penyusunan slide secara langsung melalui *Server-Sent Events*.
- **Editor Kanvas Slide & Mode Presenter**: Edit judul, poin isi, tata letak, catatan presenter (*speaker notes*), serta regenerasi ulang slide satuan dengan instruksi khusus.
- **Kontrol Tampilan UI**: Toggle **Mode Siang** dan **Mode Malam** disertai ikon **Reset Pengaturan Tampilan** (`RotateCcw`) beranimasi rotasi untuk mengembalikan tema antarmuka tanpa memengaruhi dokumen atau konfigurasi PPT.
- **Ekspor Presisi**: Unduh hasil akhir sebagai **PowerPoint (`.pptx`)** yang dapat disunting penuh via `PptxGenJS` dan **PDF (`.pdf`)** beresolusi tinggi via `jsPDF`.

---

## Arsitektur Sistem & Alur Kerja

```mermaid
flowchart LR
    A[PDF / DOCX / Google Docs] --> B[Express Server & Extractors]
    B --> C[Deteksi Identitas & Grafik AI/Tabel]
    C --> D[Konfigurasi Identitas, Slider & Grafik]
    D --> E["SSE /api/deck/generate (Gemini API)"]
    E --> F[Editor Kanvas 16:9 & Verifikasi Dek]
    F --> G1[Ekspor .PPTX - PptxGenJS]
    F --> G2[Ekspor .PDF - jsPDF]
```

| Tahap | Komponen Utama | Tanggung Jawab |
| :--- | :--- | :--- |
| **1. Ingesti** | `server/extractors.ts` | Parsing teks, heading, tabel, dan metadata dari buffer PDF/DOCX atau payload Google Docs API. |
| **2. Analisis** | `server/gemini.ts` | Pengayaan identitas mahasiswa, ekstraksi kandidat grafik valid (`detectDocumentChartsWithAI`), serta penyusunan struktur dek proporsional terhadap target slider. |
| **3. Konfigurasi** | `StepUpload.tsx`, `ChartSelector.tsx` | Validasi kolom wajib, slider jumlah slide (5–50), pemilihan bahasa/nada, dan pengurutan grafik. |
| **4. Kurasi & Render** | `SlideCanvas.tsx`, `chartRenderer.ts` | Pratinjau interaktif 16:9, rendering grafik kanvas deterministik bebas *clipping*, dan regenerasi slide individual. |
| **5. Ekspor** | `pptxExport.ts`, `pdfExport.ts` | Pembangunan file OOXML `.pptx` terstruktur dan dokumen `.pdf` siap cetak/presentasi. |

---

## Tumpukan Teknologi (Tech Stack)

| Kategori | Teknologi / Pustaka | Versi | Peran dalam Aplikasi |
| :--- | :--- | :--- | :--- |
| **Frontend Core** | React + TypeScript | `19.0.1` / `7.0.2` | Antarmuka SPA modular dengan *type-safety* penuh |
| **Build & Bundler** | Vite + `@vitejs/plugin-react` | `8.3.0` / `6.1.1` | Server pengembangan HMR terintegrasi & bundling produksi |
| **Styling & Ikon** | Tailwind CSS + Lucide React | `4.3.3` / `0.546.0` | Sistem desain utilitas, Mode Siang/Malam, dan ikonografi UI |
| **Backend Server** | Express + Multer + Zod | `4.21.2` / `2.5.0` / `4.6.7` | API REST & SSE, upload memori aman (maks. 25 MB), validasi skema |
| **Kecerdasan Buatan** | `@google/genai` | `2.4.0` | Analisis semantik naskah, desain otomatis, dan penyusunan dek |
| **Parsing Dokumen** | `pdfjs-dist` + `mammoth` | `6.5.438` / `1.13.1` | Ekstraksi teks & struktur PDF maupun Microsoft Word (`.docx`) |
| **Ekspor Presentasi** | `pptxgenjs` + `jsPDF` | `4.0.1` / `4.2.1` | Generasi berkas `.pptx` OOXML dan `.pdf` vektor/kanvas |
| **Integrasi Cloud** | Firebase + Google Drive/Docs API | `13.5.1` | Autentikasi OAuth 2.0 klien dan pembacaan Google Docs pengguna |

---

## Struktur Direktori Proyek

```text
.
├── .env.example                    # Template variabel lingkungan (GEMINI_API_KEY, APP_URL)
├── index.html                      # Entry HTML utama
├── metadata.json                   # Metadata dan kapabilitas aplikasi
├── package.json                    # Definisi dependensi & skrip NPM
├── server.ts                       # Server Express (API REST, SSE, middleware Vite)
├── tsconfig.json                   # Konfigurasi TypeScript
├── vite.config.ts                  # Konfigurasi Vite
├── server/
│   ├── extractors.ts               # Ekstraktor dokumen PDF, DOCX, dan Google Docs
│   └── gemini.ts                   # Integrasi Gemini API, perancangan dek, & injeksi grafik
└── src/
    ├── App.tsx                     # Root aplikasi, navigasi 3 langkah, & kontrol tema UI
    ├── index.css                   # Tailwind CSS v4, variabel mode malam, & animasi UI
    ├── main.tsx                    # Entry point React DOM
    ├── themes.ts                   # Definisi palet tema akademik & tipografi presentasi
    ├── types.ts                    # Definisi kontrak tipe TypeScript (Deck, Slide, Chart)
    ├── assets/
    │   └── umm-logo.png            # Aset resmi Logo Universitas Muhammadiyah Malang
    ├── components/
    │   ├── AppearanceControls.tsx  # Toggle Mode Siang/Malam & tombol Reset Pengaturan Tampilan
    │   ├── ChartSelector.tsx       # Panel pemilihan, pengurutan, dan pratinjau grafik
    │   ├── GoogleDocsPicker.tsx    # Modal pemilihan dokumen Google Docs berbasis OAuth
    │   ├── RenderedChartImage.tsx  # Komponen gambar grafik resolusi tinggi
    │   ├── SlideCanvas.tsx         # Renderer kanvas slide 16:9 dengan dukungan multi-layout
    │   ├── StepEditor.tsx          # Antarmuka editor slide, speaker notes, & presenter mode
    │   ├── StepExport.tsx          # Halaman verifikasi kualitas dek & ekspor PPTX/PDF
    │   └── StepUpload.tsx          # Unggah dokumen, konfirmasi identitas, & pengaturan dek
    └── lib/
        ├── chartRenderer.ts        # Engine HTML5 Canvas untuk grafik & confusion matrix
        ├── chartUtils.ts           # Validasi angka nyata, ekstraksi tabel, & pengurutan grafik
        ├── deckChecks.ts           # Audit kelengkapan akademik & validasi dek pra-ekspor
        ├── firebaseAuth.ts         # Klien Firebase Auth & token OAuth Google Workspace
        ├── pdfExport.ts            # Generator dokumen PDF dari slide & grafik
        ├── pptxExport.ts           # Generator PowerPoint (.pptx) native PptxGenJS
        ├── safeJson.ts             # Parser JSON defensif untuk respons API & SSE
        ├── textNormalize.ts        # Normalisasi penulisan program studi & metadata akademik
        └── ummLogo.ts              # Loader & utilitas aset logo UMM untuk kanvas & ekspor
```

---

## Referensi API Backend

Seluruh endpoint `/api/*` mengembalikan respons JSON terstruktur (atau aliran `text/event-stream` untuk generasi dek) dengan penanganan error terpusat.

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Pemeriksaan status server (`{ ok: true }`). |
| `POST` | `/api/documents/upload` | Menerima unggahan `.pdf` atau `.docx` (`multipart/form-data`, maks. 25 MB), mengekstrak teks/tabel, memperkaya identitas, dan mendeteksi kandidat grafik. |
| `GET` | `/api/gdocs/files` | Mengambil daftar dokumen Google Docs dari Google Drive API menggunakan token `Bearer` dari pengguna. |
| `GET` | `/api/gdocs/files/:fileId` | Membaca isi Google Docs berdasarkan ID file melalui Google Docs API, lalu menjalankan ekstraksi identitas & grafik. |
| `POST` | `/api/deck/generate` | Menghasilkan dek presentasi lengkap sesuai target jumlah slide & grafik terpilih melalui aliran progres *Server-Sent Events* (SSE). |
| `POST` | `/api/deck/regenerate-slide` | Memperbarui satu slide spesifik berdasarkan konteks naskah dan instruksi pengguna. |

---

## Instalasi & Konfigurasi Lokal

### Prasyarat
- **Node.js** `>= 20.x`
- **npm** / **bun**
- Kunci API Gemini (`GEMINI_API_KEY`) yang valid

### Langkah Penyiapan

1. **Salin dan konfigurasikan variabel lingkungan**
   ```bash
   cp .env.example .env
   ```
   Isi nilai `GEMINI_API_KEY` dan `APP_URL` di dalam `.env`:
   ```env
   GEMINI_API_KEY="kunci_api_gemini_anda"
   APP_URL="http://localhost:3000"
   ```

2. **Pasang seluruh dependensi**
   ```bash
   npm install
   ```

3. **Jalankan server pengembangan (Port `3000`)**
   ```bash
   npm run dev
   ```
   Aplikasi akan tersedia di `http://localhost:3000`.

4. **Verifikasi tipe TypeScript & build produksi**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## Panduan Penggunaan

1. **Unggah Naskah Tugas Akhir**: Pilih berkas `.pdf`, `.docx`, atau hubungkan akun Google untuk memilih dokumen dari **Google Docs**.
2. **Verifikasi Identitas Sidang**: Periksa hasil ekstraksi otomatis (*Judul Lengkap*, *Nama Mahasiswa*, *NIM*, *Dosen Pembimbing 1*, *Program Studi*, *Fakultas*, dan *Tahun*). Pastikan status menampilkan badge hijau **Identitas Terverifikasi**.
3. **Atur Jumlah Slide & Pilihan Grafik**:
   - Geser slider **Total Jumlah Slide** (`5–50` slide) atau klik angka cepat sesuai durasi sidang.
   - Centang grafik berbasis data nyata yang ingin disisipkan, ubah urutannya bila perlu, dan tinjau hasil visualnya melalui tombol **Preview**.
4. **Susun & Sunting Dek**: Klik **Buat PPT**, tinjau setiap slide pada editor interaktif (termasuk *speaker notes* dan *Mode Presenter*), atau lakukan regenerasi slide tertentu.
5. **Ekspor Presentasi**: Unduh file **`.pptx`** untuk pengeditan lanjutan di Microsoft PowerPoint / LibreOffice Impress atau **`.pdf`** untuk distribusi cepat.

---

## Standarisasi Akademik & Kepatuhan Visual

- **Integritas Data Ilmiah**: Sistem menerapkan validasi ketat agar angka statistik, metrik evaluasi model, dan grafik yang disematkan ke dalam presentasi bersumber langsung dari naskah yang diunggah (*anti-hallucination safeguard*).
- **Identitas Institusi UMM**: Menggunakan aset resmi logo Universitas Muhammadiyah Malang tanpa rekayasa visual serta menormalisasi penamaan program studi dan fakultas sesuai konvensi penulisan akademik Indonesia.
- **Keterbacaan & Tata Letak**: Grafik dirender ke gambar beresolusi tinggi dengan margin sumbu dinamis agar label tidak terpotong (*clipping*) baik pada pratinjau web maupun hasil ekspor PPTX/PDF.

---

## Daftar Pustaka

1. **React Team**. (2025). *React Documentation (v19)*. Meta Platforms, Inc. Tersedia pada: https://react.dev/
2. **Microsoft Corporation**. (2025). *TypeScript Handbook & Language Specification*. Tersedia pada: https://www.typescriptlang.org/docs/
3. **Evan You & Vite Contributors**. (2025). *Vite: Next Generation Frontend Tooling Documentation*. Tersedia pada: https://vite.dev/guide/
4. **Tailwind Labs**. (2025). *Tailwind CSS v4 Documentation*. Tersedia pada: https://tailwindcss.com/docs
5. **OpenJS Foundation**. (2024). *Express.js Web Application Framework API Reference (v4.x)*. Tersedia pada: https://expressjs.com/
6. **Google AI**. (2025). *Google GenAI TypeScript SDK (`@google/genai`) & Structured Outputs Documentation*. Google LLC. Tersedia pada: https://ai.google.dev/gemini-api/docs
7. **Mozilla Foundation**. (2025). *PDF.js (`pdfjs-dist`): A General-Purpose, Web Standards-Based Platform for Parsing and Rendering PDFs*. Tersedia pada: https://mozilla.github.io/pdf.js/
8. **Williamson, M.** (2024). *Mammoth.js: Convert Word Documents (.docx) to HTML and Structured Text*. Tersedia pada: https://github.com/mwilliamson/mammoth.js
9. **Ely, B.** (2025). *PptxGenJS: JavaScript PowerPoint Generation Library Documentation (v4.x)*. Tersedia pada: https://gitbrent.github.io/PptxGenJS/
10. **Parallax & jsPDF Contributors**. (2025). *jsPDF: Client-Side JavaScript PDF Generation Library*. Tersedia pada: https://github.com/parallax/jsPDF
11. **Google Developers**. (2025). *Google Drive API v3 & Google Docs API v1 REST Reference*. Google LLC. Tersedia pada: https://developers.google.com/workspace
12. **Google Firebase**. (2025). *Firebase Authentication Web SDK Documentation*. Google LLC. Tersedia pada: https://firebase.google.com/docs/auth
13. **McDonnell, C.** (2025). *Zod: TypeScript-First Schema Validation with Static Type Inference*. Tersedia pada: https://zod.dev/
14. **Ecma International**. (2021). *ECMA-376: Office Open XML File Formats (PresentationML & WordprocessingML)* (Edisi ke-5). Geneva: Ecma International. Tersedia pada: https://ecma-international.org/publications-and-standards/standards/ecma-376/
15. **WHATWG**. (2025). *HTML Living Standard — Server-Sent Events (EventSource) & Canvas 2D Context*. Tersedia pada: https://html.spec.whatwg.org/
16. **Universitas Muhammadiyah Malang**. (2023). *Pedoman Penulisan Tugas Akhir / Skripsi dan Tata Letak Karya Ilmiah Akademik*. Malang: Direktorat Akademik Universitas Muhammadiyah Malang.
