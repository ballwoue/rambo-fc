# Rambo FC — Official Squad & Matchday Portal

Portal web resmi **Rambo FC** untuk manajemen kas patungan matchday, jadwal rutin, profil skuad, transparansi buku kas, dan galeri dokumentasi **Lensa Rambo**. Dibangun dengan antarmuka responsif *mobile-first* bernuansa **Royal Purple**, **Pure White**, dan **Obsidian Black**, serta terhubung secara *real-time* ke **Supabase**.

- **Live Website:** [https://rambo-fc.vercel.app](https://rambo-fc.vercel.app)
- **Jadwal Rutin:** Setiap Hari Sabtu, Pukul 13.00 WIB
- **Lokasi Kandang:** Lapangan Futsal Tiga Putri — Jl. Wonodadi ([Buka di Google Maps](https://www.google.com/maps/search/?api=1&query=Lapangan+Futsal+Tiga+Putri+Jl+Wonodadi))

---

## Fitur Utama

### 1. Portal Publik Tim (`/`) — Read-Only & Real-Time
- **Kas & Iuran:**
  - Kartu info **QRIS Resmi Bendahara** (`IQBAL DEV, Service`) dengan pop-up kode QR besar dan tombol **Simpan Gambar QRIS** ke galeri HP.
  - Ringkasan KPI (*Target*, *Terkumpul* dengan *progress bar*, *Sisa Piutang*) serta status otomatis **"Kas Matchday Ini Sudah Terpakai (Lunas)"** saat dana telah disalurkan.
  - Pencarian nama pemain, filter status (*Semua*, *Lunas*, *Kurang*, *Belum*), pengurutan (*Sort*), dan pembaruan instan via **Supabase Realtime**.
- **Jadwal Matchday:** Kartu **Jadwal Rutin & Lokasi Kandang** lengkap dengan tautan langsung ke Google Maps, serta daftar jadwal pertandingan tim.
- **Daftar Skuad:** Kartu potret vertikal (`aspect-[3/4]`) bergaya *line-up* sepak bola profesional dengan foto pemain (`object-cover object-top`), nomor punggung, posisi, badge kapten, serta pencarian & filter posisi.
- **Transparansi Kas:** Ringkasan saldo kas tim, total pemasukan, total pengeluaran, dan riwayat mutasi kas yang transparan.
- **Lensa Rambo (Galeri Tim):**
  - Tata letak terpisah dan rapi antara **Skuad & Foto Pemain** (grid potret `3:4` dengan kartu sport gelap & caption utuh) dan **Momen Pertandingan & Kebersamaan** (grid lanskap `4:3`).
  - Filter kategori (*Semua*, *Aksi Lapangan*, *Foto Bersama*, *Foto Pemain*, *Momen Seru*), pencarian, pengurutan, *Lightbox* layar penuh, musik latar otomatis dengan tombol **Suara On / Off**, serta efek suara *shutter* kamera DSLR.
- **Animasi Slide & Touch Swipe Mobile:** Perpindahan antar-tab halus dengan dukungan geser jari (*touch swipe*) kiri/kanan di layar ponsel.

### 2. Dashboard Admin / Bendahara (`/admin`) — Full CRUD
- **Autentikasi Aman:** Dilindungi login email & password menggunakan **Supabase Auth**.
- **Manajemen Kas & Matchday:**
  - **Edit Matchday & Nominal Patungan Bebas:** Ubah judul, tanggal, lokasi, serta nominal iuran per pemain secara bebas (otomatis memperbarui seluruh tagihan & status *Lunas/Kurang/Belum* pemain) dan hapus matchday.
  - Input cicilan (**+Cicil**), tombol 1-klik **Lunasi**, edit nominal pembayaran, dan hapus pemain yang tidak hadir dari daftar tagihan matchday.
  - Toggle **"Tandai Dana Sudah Terpakai / Selesai"** untuk menutup sesi kas matchday.
  - Tombol **"Salin Info & Rekap WA"** & **"Export WhatsApp"** yang otomatis menyalin rekap berformat rapi lengkap dengan jadwal rutin, lokasi Maps, daftar Lunas (`✅`), daftar Belum Lunas (`⏳`), dan tautan portal.
- **Manajemen Skuad & Foto Profil:** Tambah/edit/hapus pemain (otomatis sinkron ke tagihan matchday aktif) serta panel **Upload / Ganti Foto Pemain** dengan kompresi potret otomatis.
- **Buku Kas Tim (`cash_ledger`):** Catat, ubah, dan hapus pemasukan serta pengeluaran operasional tim.
- **Kelola Galeri & Lagu Latar:** Multi-upload banyak foto sekaligus dengan kompresi otomatis, pilihan nama pemain langsung dari skuad untuk kategori *Foto Pemain*, serta unggah & kelola lagu latar **Lensa Rambo**.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) & React 19
- **Bahasa:** TypeScript
- **Styling:** Tailwind CSS v4 & Lucide React Icons
- **Backend & Storage:** Supabase (PostgreSQL, Auth, Storage, Realtime)
- **Deployment:** Vercel

---

## Struktur Folder Proyek

```text
rambo-fc/
├── app/
│   ├── admin/
│   │   └── page.tsx               # Halaman Dashboard Admin (/admin)
│   ├── globals.css                # Design tokens, tema Royal Purple & animasi slide
│   ├── layout.tsx                 # Root layout, font & favicon logo Rambo FC
│   └── page.tsx                   # Halaman Portal Publik (/)
├── components/
│   ├── AdminDashboardClient.tsx   # Komponen lengkap Dashboard Admin & CRUD
│   └── PortalClient.tsx           # Komponen lengkap Portal Publik & Lensa Rambo
├── lib/
│   ├── imageUtils.ts              # Kompresi & validasi gambar sisi klien
│   ├── sound.ts                   # Efek suara shutter kamera & pop (Web Audio API)
│   ├── supabase.ts                # Inisialisasi Supabase client
│   └── types.ts                   # Tipe TypeScript, konstanta jadwal & generator WA
├── public/
│   ├── qris-iqbal.jpg             # Gambar QRIS resmi bendahara
│   ├── rambo-anthem.mp3           # Audio latar default Lensa Rambo
│   └── rambo-fc-logo.svg          # Logo vektor resmi Rambo FC
└── supabase/
    ├── schema.sql                 # Skema tabel utama (squad_members, matches, payments, cash_ledger)
    ├── gallery_migration.sql      # Skema tabel gallery_photos & bucket rambo-gallery
    ├── gallery_player_category.sql# Migrasi kategori 'player' (Foto Pemain)
    ├── avatar_migration.sql       # Migrasi kolom avatar_url pada squad_members
    ├── audio_migration.sql        # Skema tabel gallery_settings & bucket rambo-audio
    └── seed.ts                    # Skrip seeding data awal (idempoten)
```

---

## Panduan Menjalankan Secara Lokal

1. **Clone repositori & install dependencies:**
   ```bash
   git clone https://github.com/ballwoue/rambo-fc.git
   cd rambo-fc
   npm install
   ```

2. **Konfigurasi Environment Variables:**
   Buat file `.env.local` di root proyek dan isi kredensial proyek Supabase Anda:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key

   # Opsional: hanya dibutuhkan jika menjalankan `npm run seed` saat RLS aktif
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   ```

3. **Siapkan Database & Storage Supabase:**
   Jalankan file SQL di folder `supabase/` melalui **Supabase Dashboard → SQL Editor** secara berurutan:
   - `supabase/schema.sql`
   - `supabase/gallery_migration.sql`
   - `supabase/avatar_migration.sql`
   - `supabase/audio_migration.sql`

   Lalu buat akun bendahara di **Supabase Dashboard → Authentication → Users → Add User**.

4. **Jalankan Server Development:**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000) untuk Portal Publik dan [http://localhost:3000/admin](http://localhost:3000/admin) untuk Dashboard Admin.

---

## Perintah NPM

- `npm run dev` — Menjalankan server development
- `npm run build` — Membuat build produksi (`next build`)
- `npm run start` — Menjalankan server produksi
- `npm run lint` — Memeriksa kualitas kode dengan ESLint
- `npm run seed` — Mengisi data awal skuad & matchday ke Supabase
