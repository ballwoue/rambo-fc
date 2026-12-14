-- Rambo FC — Tambah Kolom avatar_url pada Tabel squad_members
-- Jalankan script ini di Supabase SQL Editor (jika kolom avatar_url belum ada)

ALTER TABLE public.squad_members
ADD COLUMN IF NOT EXISTS avatar_url TEXT;
