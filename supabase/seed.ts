import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

interface SeedMember {
  name: string;
  jersey_number: number;
  position: string;
  is_captain: boolean;
  is_active: boolean;
}

const SQUAD_SEED: SeedMember[] = [
  { name: "Riski", jersey_number: 7, position: "Pivot", is_captain: true, is_active: true },
  { name: "Ikik", jersey_number: 8, position: "Flank", is_captain: false, is_active: true },
  { name: "Aidil Gk", jersey_number: 1, position: "GK", is_captain: false, is_active: true },
  { name: "Ripat", jersey_number: 9, position: "Pivot", is_captain: false, is_active: true },
  { name: "Adit", jersey_number: 10, position: "Anchor", is_captain: false, is_active: true },
  { name: "Muda", jersey_number: 11, position: "Flank", is_captain: false, is_active: true },
  { name: "Bagus", jersey_number: 20, position: "GK", is_captain: false, is_active: true },
  { name: "Bg piki", jersey_number: 4, position: "Anchor", is_captain: false, is_active: true },
  { name: "Bg igbal", jersey_number: 5, position: "Anchor", is_captain: false, is_active: true },
  { name: "Andra", jersey_number: 6, position: "Flank", is_captain: false, is_active: true },
  { name: "Ataya", jersey_number: 13, position: "Flank", is_captain: false, is_active: true },
  { name: "Fahri", jersey_number: 14, position: "Pivot", is_captain: false, is_active: true },
  { name: "Kacong", jersey_number: 15, position: "Flank", is_captain: false, is_active: true },
  { name: "Novan", jersey_number: 16, position: "Anchor", is_captain: false, is_active: true },
  { name: "Iing", jersey_number: 17, position: "Flank", is_captain: false, is_active: true },
  { name: "Firsya GK", jersey_number: 12, position: "GK", is_captain: false, is_active: true },
  { name: "Agung", jersey_number: 18, position: "Pivot", is_captain: false, is_active: true },
  { name: "Bima", jersey_number: 19, position: "Flank", is_captain: false, is_active: true },
  { name: "Hasen", jersey_number: 21, position: "Anchor", is_captain: false, is_active: true },
];

const PAYMENT_STATUS_MAP: Record<
  string,
  { amount_paid: number; payment_method: string | null }
> = {
  Riski: { amount_paid: 50000, payment_method: "QRIS" },
  Ikik: { amount_paid: 50000, payment_method: "QRIS" },
  "Aidil Gk": { amount_paid: 50000, payment_method: "QRIS" },
  Kacong: { amount_paid: 50000, payment_method: "QRIS" },
  Hasen: { amount_paid: 50000, payment_method: "QRIS" },
  Ripat: { amount_paid: 30000, payment_method: "QRIS" },
  Bagus: { amount_paid: 30000, payment_method: "QRIS" },
  "Bg igbal": { amount_paid: 30000, payment_method: "QRIS" },
  Andra: { amount_paid: 30000, payment_method: "QRIS" },
  Adit: { amount_paid: 25000, payment_method: "QRIS" },
  "Bg piki": { amount_paid: 25000, payment_method: "QRIS" },
  Muda: { amount_paid: 20000, payment_method: "QRIS" },
  Ataya: { amount_paid: 0, payment_method: null },
  Fahri: { amount_paid: 0, payment_method: null },
  Novan: { amount_paid: 0, payment_method: null },
  Iing: { amount_paid: 0, payment_method: null },
  "Firsya GK": { amount_paid: 0, payment_method: null },
  Agung: { amount_paid: 0, payment_method: null },
  Bima: { amount_paid: 0, payment_method: null },
};

async function runSeed(): Promise<void> {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const activeKey = serviceRoleKey || anonKey;

  if (!supabaseUrl || !activeKey) {
    console.error(
      "Error: NEXT_PUBLIC_SUPABASE_URL dan key Supabase belum ditemukan di .env.local."
    );
    process.exit(1);
  }

  console.log(
    `Menghubungkan ke Supabase (${serviceRoleKey ? "SERVICE_ROLE_KEY" : "ANON_KEY"})...`
  );
  const supabase = createClient(supabaseUrl, activeKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Cek idempotensi
  const [squadCheck, matchesCheck] = await Promise.all([
    supabase.from("squad_members").select("id", { count: "exact", head: true }),
    supabase.from("matches").select("id", { count: "exact", head: true }),
  ]);

  if (squadCheck.error) {
    console.error("Gagal memeriksa tabel squad_members:", squadCheck.error.message);
    process.exit(1);
  }
  if (matchesCheck.error) {
    console.error("Gagal memeriksa tabel matches:", matchesCheck.error.message);
    process.exit(1);
  }

  if ((squadCheck.count ?? 0) > 0 || (matchesCheck.count ?? 0) > 0) {
    console.log(
      `Data sudah ada (squad_members: ${squadCheck.count ?? 0}, matches: ${matchesCheck.count ?? 0}). Seeding dihentikan tanpa duplikasi.`
    );
    process.exit(0);
  }

  // 2a. Insert Matchday #12
  console.log("Menambahkan jadwal Matchday #12...");
  const { data: insertedMatch, error: matchErr } = await supabase
    .from("matches")
    .insert({
      match_number: 12,
      title: "Matchday #12 — Rambo FC",
      opponent: "Sparring Partner",
      match_date: "2026-12-12T20:00:00+07:00",
      venue: "Arena Minisoccer Pontianak",
      target_amount: 950000,
      fee_per_player: 50000,
      status: "booked",
    })
    .select("id")
    .single();

  if (matchErr || !insertedMatch) {
    console.error("Gagal insert matches:", matchErr?.message ?? "Unknown error");
    if (
      !serviceRoleKey &&
      matchErr?.message?.toLowerCase().includes("row-level security")
    ) {
      console.error(
        "Diblokir oleh Row Level Security (RLS). Tambahkan SUPABASE_SERVICE_ROLE_KEY di .env.local lalu jalankan ulang npm run seed."
      );
    }
    process.exit(1);
  }

  // 2b. Insert 19 Squad Members
  console.log("Menambahkan 19 pemain ke squad_members...");
  const { data: insertedSquad, error: squadErr } = await supabase
    .from("squad_members")
    .insert(SQUAD_SEED)
    .select("id, name");

  if (squadErr || !insertedSquad) {
    console.error("Gagal insert squad_members:", squadErr?.message ?? "Unknown error");
    process.exit(1);
  }

  // 2c. Insert 19 Payments
  console.log("Menambahkan 19 tagihan pemain ke payments...");
  const paymentRows = insertedSquad.map((member) => {
    const info = PAYMENT_STATUS_MAP[member.name] ?? {
      amount_paid: 0,
      payment_method: null,
    };
    return {
      match_id: insertedMatch.id,
      member_id: member.id,
      amount_due: 50000,
      amount_paid: info.amount_paid,
      payment_method: info.payment_method,
    };
  });

  const { error: payErr } = await supabase.from("payments").insert(paymentRows);
  if (payErr) {
    console.error("Gagal insert payments:", payErr.message);
    process.exit(1);
  }

  console.log(
    `Seeding selesai! Berhasil menambahkan 1 matchday, ${insertedSquad.length} pemain, dan ${paymentRows.length} tagihan.`
  );
}

runSeed().catch((err) => {
  console.error("Terjadi kesalahan saat seeding:", err);
  process.exit(1);
});
