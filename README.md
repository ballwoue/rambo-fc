# Rambo FC — Tactical Ledger

Aplikasi manajemen kas tim, iuran matchday, daftar skuad, dan transparansi keuangan untuk **Rambo FC**. Dibangun dengan antarmuka modern bernuansa **Royal Purple**, **Pure White**, dan **Obsidian Black** serta terhubung penuh secara *real-time* ke **Supabase**.

---

## Fitur Utama

### 1. Portal Publik Tim (`/`) — Read-Only & Realtime
- **4 Tab Navigasi Responsif:** *Kas & Iuran*, *Jadwal Matchday*, *Daftar Skuad*, dan *Transparansi Kas*.
- **Info Pembayaran QRIS Resmi:** Menampilkan merchant `IQBAL DEV, Service` beserta NMID `ID1026660323639 (Kode: A01)`, modal pop-up kode QRIS (`/qris-iqbal.jpg`) lengkap dengan tombol *Download QRIS*, serta tombol **Salin NMID**.
- **3 KPI Ringkasan Kas:** *Target*, *Terkumpul* (dengan persentase dan *progress bar*), serta *Sisa Piutang*.
- **Filter & Pencarian Pemain:** Filter status (*Semua*, *Lunas*, *Kurang*, *Belum*) dan pencarian nama pemain.
- **Pembaruan Otomatis (Supabase Realtime):** Perubahan status pembayaran dari admin langsung terlihat di portal publik tanpa *refresh*.

### 2. Dashboard Admin / Bendahara (`/admin`) — Full CRUD
- **Proteksi Autentikasi:** Dilindungi login email & password menggunakan **Supabase Auth**.
- **Manajemen Pembayaran (`payments`):** Input cicilan (**+Cicil**), tombol 1-klik **Lunasi**, serta edit nominal, metode pembayaran, dan tagihan.
- **Manajemen Skuad (`squad_members`):** Tambah, edit, hapus, dan atur status aktif/kapten pemain.
- **Manajemen Jadwal (`matches`):** Buat matchday baru yang otomatis men-generate tagihan untuk seluruh anggota skuad aktif.
- **Buku Kas Tim (`cash_ledger`):** Catat, ubah, dan hapus mutasi pemasukan maupun pengeluaran operasional tim.
- **Export WhatsApp:** Otomatis menyalin rekap status pembayaran ke clipboard dengan format emoji `✅` (Lunas), `-20` (Kurang dalam ribuan), dan `??` (Belum Bayar), serta menyediakan modal preview dan tautan kirim ke grup WhatsApp.

---

## Teknologi yang Digunakan

- **Framework:** Next.js 16 (App Router) & React 19
- **Styling:** Tailwind CSS v4 & Lucide React Icons
- **Database, Auth & Realtime:** Supabase (`@supabase/supabase-js`)
- **Deployment:** Vercel

---

## Variabel Environment

Buat file `.env.local` di root proyek dan isi variabel berikut:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key

# Opsional: dibutuhkan saat menjalankan skrip seeding (npm run seed) jika RLS aktif
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

> **Catatan Keamanan:** File `.env.local` sudah masuk dalam `.gitignore` dan tidak boleh di-commit ke repositori.

---

## Panduan Instalasi Lokal

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Siapkan skema database Supabase:**
   Jalankan isi file `supabase/schema.sql` pada **Supabase SQL Editor** untuk membuat tabel `squad_members`, `matches`, `payments`, `cash_ledger`, kebijakan RLS, dan publikasi Realtime.

3. **Buat akun Admin di Supabase:**
   Masuk ke **Supabase Dashboard → Authentication → Users → Add User** untuk membuat email dan password login bendahara di `/admin`.

4. **Isi data awal (Database Seeding):**
   Pastikan `SUPABASE_SERVICE_ROLE_KEY` (atau `NEXT_PUBLIC_SUPABASE_ANON_KEY` jika RLS mengizinkan) sudah ada di `.env.local`, lalu jalankan:
   ```bash
   npm run seed
   ```
   Skrip `supabase/seed.ts` bersifat **idempoten**—jika tabel `squad_members` atau `matches` sudah terisi, proses akan berhenti otomatis tanpa menduplikasi data.

5. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000) untuk Portal Publik dan [http://localhost:3000/admin](http://localhost:3000/admin) untuk Dashboard Admin.

---

## Perintah Tersedia

- `npm run dev` — Menjalankan server development Next.js
- `npm run build` — Membuat build produksi (`next build`)
- `npm run start` — Menjalankan server produksi
- `npm run lint` — Menjalankan pemeriksaan ESLint
- `npm run seed` — Mengisi data awal Matchday #12, 19 pemain skuad, dan 19 tagihan ke Supabase
