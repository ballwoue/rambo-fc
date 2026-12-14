-- Rambo FC — Tambah Kategori 'player' (Foto Pemain) pada tabel gallery_photos
-- Jalankan script ini di Supabase SQL Editor jika tabel gallery_photos sudah dibuat sebelumnya

ALTER TABLE public.gallery_photos
DROP CONSTRAINT IF EXISTS gallery_photos_category_check;

ALTER TABLE public.gallery_photos
ADD CONSTRAINT gallery_photos_category_check
CHECK (category IN ('matchday', 'squad', 'fun', 'player'));
