-- Rambo FC — Migrasi Pengaturan Lagu Latar Lensa Rambo
-- Jalankan script ini di Supabase SQL Editor

-- 1. Tabel gallery_settings (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.gallery_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  song_title TEXT,
  audio_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.gallery_settings (id, song_title, audio_url)
VALUES (1, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- Enable Row Level Security (RLS)
ALTER TABLE public.gallery_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read gallery_settings" ON public.gallery_settings;
CREATE POLICY "Public read gallery_settings"
  ON public.gallery_settings
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin full gallery_settings" ON public.gallery_settings;
CREATE POLICY "Admin full gallery_settings"
  ON public.gallery_settings
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.gallery_settings;

-- 2. Bucket Supabase Storage Publik: rambo-audio
INSERT INTO storage.buckets (id, name, public)
VALUES ('rambo-audio', 'rambo-audio', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read rambo-audio" ON storage.objects;
CREATE POLICY "Public read rambo-audio"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'rambo-audio');

DROP POLICY IF EXISTS "Admin upload rambo-audio" ON storage.objects;
CREATE POLICY "Admin upload rambo-audio"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'rambo-audio');

DROP POLICY IF EXISTS "Admin update rambo-audio" ON storage.objects;
CREATE POLICY "Admin update rambo-audio"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'rambo-audio')
  WITH CHECK (bucket_id = 'rambo-audio');

DROP POLICY IF EXISTS "Admin delete rambo-audio" ON storage.objects;
CREATE POLICY "Admin delete rambo-audio"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'rambo-audio');
