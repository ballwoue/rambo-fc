-- Rambo FC — Migrasi Fitur Galeri "Lensa Rambo"
-- Jalankan script ini di Supabase SQL Editor

-- 1. Tabel gallery_photos
CREATE TABLE IF NOT EXISTS public.gallery_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  caption TEXT,
  category TEXT NOT NULL DEFAULT 'matchday' CHECK (category IN ('matchday', 'squad', 'fun', 'player')),
  image_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.gallery_photos ENABLE ROW LEVEL SECURITY;

-- Public Read-Only Policy
DROP POLICY IF EXISTS "Public read gallery_photos" ON public.gallery_photos;
CREATE POLICY "Public read gallery_photos"
  ON public.gallery_photos
  FOR SELECT
  USING (true);

-- Authenticated Admin Full CRUD Policy
DROP POLICY IF EXISTS "Admin full gallery_photos" ON public.gallery_photos;
CREATE POLICY "Admin full gallery_photos"
  ON public.gallery_photos
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Aktifkan Supabase Realtime untuk gallery_photos
ALTER PUBLICATION supabase_realtime ADD TABLE public.gallery_photos;

-- 2. Bucket Supabase Storage Publik: rambo-gallery
INSERT INTO storage.buckets (id, name, public)
VALUES ('rambo-gallery', 'rambo-gallery', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Kebijakan Storage RLS untuk bucket rambo-gallery
DROP POLICY IF EXISTS "Public read rambo-gallery" ON storage.objects;
CREATE POLICY "Public read rambo-gallery"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'rambo-gallery');

DROP POLICY IF EXISTS "Admin upload rambo-gallery" ON storage.objects;
CREATE POLICY "Admin upload rambo-gallery"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'rambo-gallery');

DROP POLICY IF EXISTS "Admin update rambo-gallery" ON storage.objects;
CREATE POLICY "Admin update rambo-gallery"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'rambo-gallery')
  WITH CHECK (bucket_id = 'rambo-gallery');

DROP POLICY IF EXISTS "Admin delete rambo-gallery" ON storage.objects;
CREATE POLICY "Admin delete rambo-gallery"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'rambo-gallery');
