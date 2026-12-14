export type PaymentStatus = "lunas" | "kurang" | "belum";

export interface SquadMember {
  id: string;
  name: string;
  jersey_number: number;
  position: string;
  phone: string | null;
  is_active: boolean;
  is_captain: boolean;
  avatar_url?: string | null;
  created_at?: string;
}

export interface Matchday {
  id: string;
  match_number: number;
  title: string;
  opponent: string | null;
  match_date: string;
  venue: string;
  maps_url: string | null;
  target_amount: number;
  fee_per_player: number;
  status: "booked" | "scheduled" | "completed";
  rsvp_count: number;
  created_at?: string;
}

export interface PaymentRecord {
  id: string;
  match_id: string;
  member_id: string;
  amount_due: number;
  amount_paid: number;
  payment_method: string | null;
  notes: string | null;
  updated_at?: string;
  created_at?: string;
}

export interface PaymentWithMember extends PaymentRecord {
  squad_members: SquadMember | null;
}

export interface CashLedgerEntry {
  id: string;
  match_id: string | null;
  type: "income" | "expense";
  title: string;
  description: string | null;
  amount: number;
  transaction_date: string;
  created_at?: string;
}

export type GalleryCategory = "matchday" | "squad" | "fun" | "player";

export interface GalleryPhoto {
  id: string;
  title: string;
  caption: string | null;
  category: GalleryCategory;
  image_url: string;
  created_at?: string;
}

export interface GallerySettings {
  id: number;
  song_title: string | null;
  audio_url: string | null;
  updated_at?: string;
}

export const TREASURER_INFO = {
  merchantName: "IQBAL DEV, Service",
  nmid: "ID1026660323639",
  nmidCode: "A01",
  defaultFee: 50000,
};

export const ROUTINE_SCHEDULE = {
  dayAndTime: "Setiap Hari Sabtu, Pukul 13.00 WIB",
  shortTime: "Sabtu, 13.00 WIB",
  venue: "Lapangan Futsal Tiga Putri — Jl. Wonodadi",
  venueShort: "Lapangan Futsal Tiga Putri, Jl. Wonodadi",
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=Lapangan+Futsal+Tiga+Putri+Jl+Wonodadi",
  portalUrl: "https://rambo-fc.vercel.app",
};

export function formatRupiah(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return amount < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function formatJersey(num: number): string {
  return `#${String(num).padStart(2, "0")}`;
}

export function getPaymentStatus(
  amountPaid: number,
  amountDue: number
): PaymentStatus {
  if (amountDue > 0 && amountPaid <= 0) return "belum";
  if (amountPaid > 0 && amountPaid < amountDue) return "kurang";
  return "lunas";
}

export function formatMatchDate(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  const formattedDate = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
  const formattedTime = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(".", ":");
  return `${formattedDate} • ${formattedTime} WIB`;
}

export function formatShortDate(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function buildWhatsAppRecap(
  match: Matchday,
  payments: PaymentWithMember[]
): string {
  const totalDue = payments.reduce((sum, p) => sum + p.amount_due, 0);
  const totalPaid = payments.reduce((sum, p) => sum + p.amount_paid, 0);
  const remaining = Math.max(0, totalDue - totalPaid);
  const pct = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;

  const sorted = [...payments].sort((a, b) => {
    const statusOrder: Record<PaymentStatus, number> = {
      lunas: 0,
      kurang: 1,
      belum: 2,
    };
    const sa = getPaymentStatus(a.amount_paid, a.amount_due);
    const sb = getPaymentStatus(b.amount_paid, b.amount_due);
    if (statusOrder[sa] !== statusOrder[sb]) {
      return statusOrder[sa] - statusOrder[sb];
    }
    return (
      (a.squad_members?.jersey_number ?? 99) -
      (b.squad_members?.jersey_number ?? 99)
    );
  });

  const lines = sorted.map((p, idx) => {
    const name = p.squad_members?.name ?? "Pemain";
    const status = getPaymentStatus(p.amount_paid, p.amount_due);
    if (status === "lunas") {
      return `${idx + 1}. ${name} ✅`;
    }
    if (status === "kurang") {
      const diff = Math.max(0, p.amount_due - p.amount_paid);
      const minusShort =
        diff >= 1000 ? `-${Math.round(diff / 1000)}` : `-${diff}`;
      return `${idx + 1}. ${name} ${minusShort}`;
    }
    return `${idx + 1}. ${name} ??`;
  });

  return [
    `*REKAP KAS RAMBO FC — MATCHDAY #${match.match_number}*`,
    `${match.title}`,
    `${formatMatchDate(match.match_date)}`,
    `${match.venue}`,
    "",
    `Target: ${formatRupiah(totalDue || match.target_amount)}`,
    `Terkumpul: ${formatRupiah(totalPaid)} (${pct}%)`,
    `Sisa Piutang: ${formatRupiah(remaining)}`,
    "",
    "*STATUS PEMBAYARAN SKUAD:*",
    ...lines,
    "",
    `QRIS: ${TREASURER_INFO.merchantName} (NMID: ${TREASURER_INFO.nmid})`,
    "Keterangan: ✅ Lunas | -20 Kurang (ribu) | ?? Belum Bayar",
  ].join("\n");
}

export function buildWhatsAppInfoAndRecap(
  match: Matchday | null,
  payments: PaymentWithMember[]
): string {
  const sorted = [...payments].sort(
    (a, b) =>
      (a.squad_members?.jersey_number ?? 99) -
      (b.squad_members?.jersey_number ?? 99)
  );

  const lunasList = sorted.filter(
    (p) => getPaymentStatus(p.amount_paid, p.amount_due) === "lunas"
  );
  const belumLunasList = sorted.filter(
    (p) => getPaymentStatus(p.amount_paid, p.amount_due) !== "lunas"
  );

  const lunasLines =
    lunasList.length > 0
      ? lunasList.map((p, idx) => {
          const name = p.squad_members?.name ?? "Pemain";
          const method = p.payment_method ? ` (${p.payment_method})` : "";
          return `${idx + 1}. ${name}${method} ✅`;
        })
      : ["- Belum ada"];

  const belumLunasLines =
    belumLunasList.length > 0
      ? belumLunasList.map((p, idx) => {
          const name = p.squad_members?.name ?? "Pemain";
          const status = getPaymentStatus(p.amount_paid, p.amount_due);
          if (status === "kurang") {
            const diff = Math.max(0, p.amount_due - p.amount_paid);
            return `${idx + 1}. ${name} — Kurang ${formatRupiah(diff)} ⏳`;
          }
          return `${idx + 1}. ${name} — ${formatRupiah(p.amount_due)} ⏳`;
        })
      : ["- Semua sudah lunas 🎉"];

  const headerTitle = match
    ? `*INFO & REKAP KAS RAMBO FC — MATCHDAY #${match.match_number}*`
    : "*INFO & REKAP KAS RAMBO FC*";

  return [
    headerTitle,
    `🗓️ Jadwal Rutin: ${ROUTINE_SCHEDULE.shortTime}`,
    `📍 Lokasi: ${ROUTINE_SCHEDULE.venueShort}`,
    `🗺️ Google Maps: ${ROUTINE_SCHEDULE.mapsUrl}`,
    "",
    `*SUDAH LUNAS (${lunasList.length}) ✅*`,
    ...lunasLines,
    "",
    `*BAYAR DI LAPANGAN / BELUM LUNAS (${belumLunasList.length}) ⏳*`,
    ...belumLunasLines,
    "",
    "💬 *Catatan:* Pembayaran bisa dilakukan tunai (cash) di lapangan saat kumpul pukul 13.00 WIB atau lewat QRIS melalui portal resmi tim:",
    `🔗 ${ROUTINE_SCHEDULE.portalUrl}`,
  ].join("\n");
}
