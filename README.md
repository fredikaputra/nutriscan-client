# NutriScan Client

![Live Demo - Sedang Disiapkan](https://img.shields.io/badge/Live%20Demo-Sedang%20Disiapkan-eab308?style=for-the-badge)

*Aplikasi web untuk memindai label makanan dan menilai kesehatan produk secara cepat.*

## Fitur Utama

### Pemindaian Produk
* **Scan & Input Barcode:** Pengguna bisa memindai barcode lewat kamera (jika browser mendukung `BarcodeDetector`) atau mengetik angka barcode secara manual.
* **Cari Nama Produk:** Pengguna bisa mencari produk langsung dari Open Food Facts untuk mengisi bahan secara otomatis.
* **Foto Label (OCR di Browser):** Pengguna bisa memotret atau mengunggah foto komposisi produk. Teks bahan langsung dibaca di browser memakai `tesseract.js` tanpa mengunggah foto ke server.
* **Input Text:** Semua hasil dari barcode, pencarian, foto OCR, atau ketikan manual masuk ke satu `textarea` yang bisa diedit sebelum dianalisis.

### Hasil Analisis Real-Time
* **Progres Langsung (SSE):** Saat dianalisis, aplikasi menampilkan tahapan pemeriksaan secara langsung melalui Server-Sent Events (SSE).
* **Keputusan Keamanan:** Hasil menampilkan status `SAFE`, `CAUTION`, atau `AVOID`, skor kesehatan (`0–100`), daftar bahan/aditif yang perlu diwaspadai, dan saran alternatif yang lebih sehat.

### Profil Diet, Privasi & Berbagi
* **Simpan Lokal (`localStorage`):** Profil alergi, aturan diet, dan riwayat pemindaian disimpan di browser pengguna sendiri tanpa perlu membuat akun.
* **Bagikan Profil via QR Code:** Profil diet bisa dibagikan ke keluarga atau teman menggunakan QR code.
* **Pindah Perangkat (Kode 6 Digit):** Profil dan riwayat bisa dipindahkan ke perangkat lain memakai kode 6 digit sementara yang berlaku 10 menit.

### Statistik Komunitas & Mode Offline
* **Community Pulse:** Menampilkan produk paling sering dipindai, skor kesehatan tertinggi, dan produk paling sering ditandai.
* **Riwayat & Filter:** Pengguna bisa mencari dan memfilter riwayat scan berdasarkan status `ALL`, `SAFE`, `CAUTION`, atau `AVOID`.

## Teknologi yang Digunakan

* **Frontend:** Vite, React 19, TypeScript (strict), Tailwind CSS v4
* **Ikon & Validasi:** Lucide React, Zod
* **OCR & QR Code:** `tesseract.js`, `qrcode.react`
* **Pengujian (*Testing*):** Vitest (`vp test`), Testing Library, jsdom