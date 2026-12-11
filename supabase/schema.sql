-- Rambo FC Tactical Ledger — Supabase Schema & Seed
-- Jalankan script ini di Supabase SQL Editor

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabel Anggota Skuad (19 Pemain Aktif)
CREATE TABLE IF NOT EXISTS public.squad_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  jersey_number INTEGER NOT NULL,
  position TEXT NOT NULL DEFAULT 'Flank',
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_captain BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tabel Jadwal Matchday
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  opponent TEXT,
  match_date TIMESTAMPTZ NOT NULL,
  venue TEXT NOT NULL,
  maps_url TEXT,
  target_amount INTEGER NOT NULL DEFAULT 950000,
  fee_per_player INTEGER NOT NULL DEFAULT 50000,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'scheduled', 'completed')),
  rsvp_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Tabel Pembayaran Iuran per Matchday
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.squad_members(id) ON DELETE CASCADE,
  amount_due INTEGER NOT NULL DEFAULT 50000,
  amount_paid INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, member_id)
);

-- 4. Tabel Mutasi Kas Tim (Transparansi Pemasukan & Pengeluaran)
CREATE TABLE IF NOT EXISTS public.cash_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  title TEXT NOT NULL,
  description TEXT,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.squad_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_ledger ENABLE ROW LEVEL SECURITY;

-- Public Read-Only Policies (Portal Publik)
CREATE POLICY "Public read squad_members" ON public.squad_members FOR SELECT USING (true);
CREATE POLICY "Public read matches" ON public.matches FOR SELECT USING (true);
CREATE POLICY "Public read payments" ON public.payments FOR SELECT USING (true);
CREATE POLICY "Public read cash_ledger" ON public.cash_ledger FOR SELECT USING (true);

-- Authenticated Admin Full CRUD Policies
CREATE POLICY "Admin full squad_members" ON public.squad_members FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Admin full matches" ON public.matches FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Admin full payments" ON public.payments FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Admin full cash_ledger" ON public.cash_ledger FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Aktifkan Supabase Realtime untuk update otomatis di Portal Publik
ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
ALTER PUBLICATION supabase_realtime ADD TABLE public.squad_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cash_ledger;
