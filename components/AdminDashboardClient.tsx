"use client";

import {
  type FormEvent,
  type TouchEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Flag,
  ImagePlus,
  LogOut,
  MapPin,
  MessageSquare,
  Music,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { compressImageForUpload } from "@/lib/imageUtils";
import {
  type CashLedgerEntry,
  type GalleryCategory,
  type GalleryPhoto,
  type GallerySettings,
  type Matchday,
  type PaymentStatus,
  type PaymentWithMember,
  ROUTINE_SCHEDULE,
  type SquadMember,
  buildWhatsAppInfoAndRecap,
  buildWhatsAppRecap,
  formatJersey,
  formatMatchDate,
  formatRupiah,
  formatShortDate,
  getPaymentStatus,
} from "@/lib/types";

type AdminSection = "kas" | "skuad" | "jadwal" | "riwayat" | "galeri";
type StatusFilter = "all" | PaymentStatus;
type AdminKasSort = "status-unpaid" | "name-asc" | "paid-desc";
type AdminSkuadSort = "name-asc" | "jersey" | "active-first";
type AdminGallerySort = "newest" | "title-asc";

const GALLERY_CATEGORY_LABELS: Record<GalleryCategory, string> = {
  squad: "Foto Bersama",
  matchday: "Aksi Lapangan",
  fun: "Momen Seru",
  player: "Foto Pemain",
};

export default function AdminDashboardClient() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const [activeSection, setActiveSection] = useState<AdminSection>("kas");
  const [matches, setMatches] = useState<Matchday[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>("");
  const [payments, setPayments] = useState<PaymentWithMember[]>([]);
  const [squad, setSquad] = useState<SquadMember[]>([]);
  const [ledger, setLedger] = useState<CashLedgerEntry[]>([]);
  const [gallery, setGallery] = useState<GalleryPhoto[]>([]);
  const [gallerySettings, setGallerySettings] =
    useState<GallerySettings | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    atTop: boolean;
  } | null>(null);
  const isPullingRef = useRef(false);

  // Filters & Sorting
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [kasSort, setKasSort] = useState<AdminKasSort>("status-unpaid");
  const [skuadSearch, setSkuadSearch] = useState("");
  const [skuadSort, setSkuadSort] = useState<AdminSkuadSort>("jersey");
  const [gallerySearch, setGallerySearch] = useState("");
  const [gallerySort, setGallerySort] = useState<AdminGallerySort>("newest");

  // Audio Settings Form
  const [songTitleInput, setSongTitleInput] = useState("");
  const [audioFileInput, setAudioFileInput] = useState<File | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  // Player Avatar Upload Panel
  const [avatarMemberId, setAvatarMemberId] = useState<string>("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string>("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarPanelRef = useRef<HTMLDivElement | null>(null);

  // Modals
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waText, setWaText] = useState("");

  const [paymentModal, setPaymentModal] = useState<{
    open: boolean;
    mode: "cicil" | "edit";
    payment: PaymentWithMember | null;
    amount: string;
    due: string;
    method: string;
    notes: string;
  }>({
    open: false,
    mode: "cicil",
    payment: null,
    amount: "",
    due: "50000",
    method: "QRIS",
    notes: "",
  });

  const [squadModal, setSquadModal] = useState<{
    open: boolean;
    editing: SquadMember | null;
    name: string;
    jersey_number: string;
    position: string;
    phone: string;
    is_captain: boolean;
    is_active: boolean;
  }>({
    open: false,
    editing: null,
    name: "",
    jersey_number: "",
    position: "Flank",
    phone: "",
    is_captain: false,
    is_active: true,
  });

  const [matchModal, setMatchModal] = useState<{
    open: boolean;
    editing: Matchday | null;
    match_number: string;
    title: string;
    opponent: string;
    match_date: string;
    venue: string;
    maps_url: string;
    fee_per_player: string;
    status: "booked" | "scheduled" | "completed";
  }>({
    open: false,
    editing: null,
    match_number: "",
    title: "",
    opponent: "",
    match_date: "",
    venue: "",
    maps_url: "",
    fee_per_player: "50000",
    status: "booked",
  });

  const [ledgerModal, setLedgerModal] = useState<{
    open: boolean;
    editing: CashLedgerEntry | null;
    type: "income" | "expense";
    title: string;
    description: string;
    amount: string;
    transaction_date: string;
    match_id: string;
  }>({
    open: false,
    editing: null,
    type: "expense",
    title: "",
    description: "",
    amount: "",
    transaction_date: "",
    match_id: "",
  });

  const [galleryModal, setGalleryModal] = useState<{
    open: boolean;
    editing: GalleryPhoto | null;
    title: string;
    caption: string;
    category: GalleryCategory;
    selectedPlayerId: string;
    files: Array<{ id: string; file: File; previewUrl: string }>;
    uploading: boolean;
    uploadProgress: string;
  }>({
    open: false,
    editing: null,
    title: "",
    caption: "",
    category: "matchday",
    selectedPlayerId: "",
    files: [],
    uploading: false,
    uploadProgress: "",
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession);
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const fetchAllData = useCallback(async (preferredMatchId?: string) => {
    if (!supabase) return;

    const [matchesRes, squadRes, ledgerRes, galleryRes, settingsRes] =
      await Promise.all([
        supabase
          .from("matches")
          .select("*")
          .order("match_number", { ascending: false }),
        supabase
          .from("squad_members")
          .select("*")
          .order("jersey_number", { ascending: true }),
        supabase
          .from("cash_ledger")
          .select("*")
          .order("transaction_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("gallery_photos")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("gallery_settings")
          .select("*")
          .eq("id", 1)
          .maybeSingle(),
      ]);

    const loadedMatches = (matchesRes.data as Matchday[] | null) ?? [];
    setMatches(loadedMatches);
    const loadedSquad = (squadRes.data as SquadMember[] | null) ?? [];
    setSquad(loadedSquad);
    setAvatarMemberId((prev) =>
      prev && loadedSquad.some((m) => m.id === prev)
        ? prev
        : loadedSquad[0]?.id ?? ""
    );
    setLedger((ledgerRes.data as CashLedgerEntry[] | null) ?? []);
    setGallery((galleryRes.data as GalleryPhoto[] | null) ?? []);
    const loadedSettings = (settingsRes.data as GallerySettings | null) ?? null;
    setGallerySettings(loadedSettings);
    setSongTitleInput(loadedSettings?.song_title ?? "");

    const targetMatchId =
      preferredMatchId && loadedMatches.some((m) => m.id === preferredMatchId)
        ? preferredMatchId
        : loadedMatches[0]?.id ?? "";

    setSelectedMatchId((prev) =>
      preferredMatchId ? targetMatchId : prev || targetMatchId
    );

    const activeId = preferredMatchId || selectedMatchId || targetMatchId;
    if (activeId) {
      const { data: payData } = await supabase
        .from("payments")
        .select("*, squad_members(*)")
        .eq("match_id", activeId);
      setPayments((payData as PaymentWithMember[] | null) ?? []);
    } else {
      setPayments([]);
    }

    setLoadingData(false);
  }, [selectedMatchId]);

  const fetchPaymentsForMatch = useCallback(async (matchId: string) => {
    if (!supabase || !matchId) return;
    const { data } = await supabase
      .from("payments")
      .select("*, squad_members(*)")
      .eq("match_id", matchId);
    setPayments((data as PaymentWithMember[] | null) ?? []);
  }, []);

  useEffect(() => {
    if (!session) return;
    let active = true;
    const load = async () => {
      if (!active) return;
      await fetchAllData();
    };
    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  useEffect(() => {
    if (!session || !selectedMatchId) return;
    let active = true;
    const loadPayments = async () => {
      if (!active) return;
      await fetchPaymentsForMatch(selectedMatchId);
    };
    void loadPayments();
    return () => {
      active = false;
    };
  }, [session, selectedMatchId, fetchPaymentsForMatch]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSigningIn(true);
    setAuthError("");
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setAuthError(error.message);
    }
    setSigningIn(false);
  };

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  };

  const handleManualRefresh = async (
    notice = "Data berhasil diperbarui"
  ) => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await fetchAllData(selectedMatchId);
      showToast(notice);
    } finally {
      setIsRefreshing(false);
      setPullDistance(0);
    }
  };

  const hasOpenModal =
    waModalOpen ||
    paymentModal.open ||
    squadModal.open ||
    matchModal.open ||
    ledgerModal.open ||
    galleryModal.open;

  const handleAdminTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (hasOpenModal || isRefreshing) return;
    const touch = e.touches[0];
    if (touch) {
      isPullingRef.current = false;
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        atTop: window.scrollY <= 0,
      };
    }
  };

  const handleAdminTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || hasOpenModal || isRefreshing) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

    if (
      touchStartRef.current.atTop &&
      window.scrollY <= 0 &&
      dy > 0 &&
      Math.abs(dy) > Math.abs(dx) * 1.2
    ) {
      isPullingRef.current = true;
      setPullDistance(Math.min(105, Math.round(dy * 0.55)));
    } else if (isPullingRef.current && dy <= 0) {
      isPullingRef.current = false;
      setPullDistance(0);
    }
  };

  const handleAdminTouchEnd = () => {
    if (!isPullingRef.current) {
      touchStartRef.current = null;
      return;
    }
    isPullingRef.current = false;
    touchStartRef.current = null;
    if (pullDistance >= 75) {
      void handleManualRefresh("Data terbaru dimuat");
    } else {
      setPullDistance(0);
    }
  };

  const selectedMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) ?? matches[0] ?? null,
    [matches, selectedMatchId]
  );

  const activeSquad = useMemo(
    () => squad.filter((m) => m.is_active),
    [squad]
  );

  const sortedPayments = useMemo(() => {
    const order: Record<PaymentStatus, number> = {
      lunas: 0,
      kurang: 1,
      belum: 2,
    };
    return [...payments].sort((a, b) => {
      const sa = getPaymentStatus(a.amount_paid, a.amount_due);
      const sb = getPaymentStatus(b.amount_paid, b.amount_due);
      if (order[sa] !== order[sb]) return order[sa] - order[sb];
      return (
        (a.squad_members?.jersey_number ?? 99) -
        (b.squad_members?.jersey_number ?? 99)
      );
    });
  }, [payments]);

  const counts = useMemo(() => {
    let lunas = 0;
    let kurang = 0;
    let belum = 0;
    let totalDue = 0;
    let totalPaid = 0;

    for (const p of payments) {
      const st = getPaymentStatus(p.amount_paid, p.amount_due);
      if (st === "lunas") lunas++;
      else if (st === "kurang") kurang++;
      else belum++;
      totalDue += p.amount_due;
      totalPaid += p.amount_paid;
    }

    const target = totalDue > 0 ? totalDue : selectedMatch?.target_amount ?? 0;
    const remaining = Math.max(0, target - totalPaid);
    const pct =
      target > 0 ? Math.min(100, Math.round((totalPaid / target) * 100)) : 0;

    return {
      all: payments.length,
      lunas,
      kurang,
      belum,
      target,
      totalPaid,
      remaining,
      pct,
    };
  }, [payments, selectedMatch]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sortedPayments.filter((p) => {
      const st = getPaymentStatus(p.amount_paid, p.amount_due);
      const matchesStatus = statusFilter === "all" || st === statusFilter;
      const name = (p.squad_members?.name ?? "").toLowerCase();
      const pos = (p.squad_members?.position ?? "").toLowerCase();
      return matchesStatus && (!q || name.includes(q) || pos.includes(q));
    });

    const sorted = [...list];
    if (kasSort === "status-unpaid") {
      const order: Record<PaymentStatus, number> = {
        belum: 0,
        kurang: 1,
        lunas: 2,
      };
      sorted.sort((a, b) => {
        const sa = getPaymentStatus(a.amount_paid, a.amount_due);
        const sb = getPaymentStatus(b.amount_paid, b.amount_due);
        if (order[sa] !== order[sb]) return order[sa] - order[sb];
        return (
          (a.squad_members?.jersey_number ?? 99) -
          (b.squad_members?.jersey_number ?? 99)
        );
      });
    } else if (kasSort === "name-asc") {
      sorted.sort((a, b) =>
        (a.squad_members?.name ?? "").localeCompare(
          b.squad_members?.name ?? "",
          "id"
        )
      );
    } else if (kasSort === "paid-desc") {
      sorted.sort((a, b) => b.amount_paid - a.amount_paid);
    }
    return sorted;
  }, [sortedPayments, statusFilter, searchQuery, kasSort]);

  const filteredSquad = useMemo(() => {
    const q = skuadSearch.trim().toLowerCase();
    const list = squad.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q)
    );
    const sorted = [...list];
    if (skuadSort === "name-asc") {
      sorted.sort((a, b) => a.name.localeCompare(b.name, "id"));
    } else if (skuadSort === "jersey") {
      sorted.sort((a, b) => a.jersey_number - b.jersey_number);
    } else if (skuadSort === "active-first") {
      sorted.sort(
        (a, b) =>
          Number(b.is_active) - Number(a.is_active) ||
          a.jersey_number - b.jersey_number
      );
    }
    return sorted;
  }, [squad, skuadSearch, skuadSort]);

  const filteredGallery = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    const list = gallery.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        (p.caption ?? "").toLowerCase().includes(q)
    );
    const sorted = [...list];
    if (gallerySort === "newest") {
      sorted.sort(
        (a, b) =>
          new Date(b.created_at ?? 0).getTime() -
          new Date(a.created_at ?? 0).getTime()
      );
    } else if (gallerySort === "title-asc") {
      sorted.sort((a, b) => a.title.localeCompare(b.title, "id"));
    }
    return sorted;
  }, [gallery, gallerySearch, gallerySort]);

  const treasurySummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const entry of ledger) {
      if (entry.type === "income") income += entry.amount;
      else expense += entry.amount;
    }
    return { income, expense, balance: income - expense };
  }, [ledger]);

  // --- Payment Actions ---
  const handleQuickLunasi = async (p: PaymentWithMember) => {
    if (!supabase) return;
    const { error } = await supabase
      .from("payments")
      .update({
        amount_paid: p.amount_due,
        payment_method: p.payment_method || "QRIS",
        updated_at: new Date().toISOString(),
      })
      .eq("id", p.id);

    if (error) {
      showToast(`Gagal melunasi: ${error.message}`);
      return;
    }
    showToast(`${p.squad_members?.name ?? "Pemain"} ditandai Lunas`);
    await fetchPaymentsForMatch(p.match_id);
  };

  const openPaymentModal = (
    p: PaymentWithMember,
    mode: "cicil" | "edit"
  ) => {
    setPaymentModal({
      open: true,
      mode,
      payment: p,
      amount:
        mode === "cicil"
          ? String(Math.max(0, p.amount_due - p.amount_paid))
          : String(p.amount_paid),
      due: String(p.amount_due),
      method: p.payment_method || "QRIS",
      notes: p.notes || "",
    });
  };

  const handleSavePayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || !paymentModal.payment) return;

    const p = paymentModal.payment;
    const numericAmount = Math.max(0, Number(paymentModal.amount) || 0);
    const numericDue = Math.max(0, Number(paymentModal.due) || p.amount_due);
    const nextPaid =
      paymentModal.mode === "cicil"
        ? Math.min(numericDue, p.amount_paid + numericAmount)
        : numericAmount;

    const { error } = await supabase
      .from("payments")
      .update({
        amount_paid: nextPaid,
        amount_due: numericDue,
        payment_method: paymentModal.method,
        notes: paymentModal.notes.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", p.id);

    if (error) {
      showToast(`Gagal menyimpan: ${error.message}`);
      return;
    }

    setPaymentModal((prev) => ({ ...prev, open: false }));
    showToast(
      `Pembayaran ${p.squad_members?.name ?? "pemain"} berhasil diperbarui`
    );
    await fetchPaymentsForMatch(p.match_id);
  };

  const handleDeletePayment = async (p: PaymentWithMember) => {
    if (!supabase) return;
    const playerName = p.squad_members?.name ?? "pemain ini";
    if (
      !window.confirm(
        `Hapus ${playerName} dari daftar tagihan matchday ini?`
      )
    )
      return;

    const { error } = await supabase.from("payments").delete().eq("id", p.id);
    if (error) {
      showToast(`Gagal menghapus tagihan: ${error.message}`);
      return;
    }

    // Perbarui target_amount matchday sesuai sisa pemain di daftar tagihan
    if (selectedMatch && selectedMatch.id === p.match_id) {
      const { count } = await supabase
        .from("payments")
        .select("id", { count: "exact", head: true })
        .eq("match_id", p.match_id);
      if (typeof count === "number") {
        await supabase
          .from("matches")
          .update({ target_amount: count * selectedMatch.fee_per_player })
          .eq("id", p.match_id);
      }
    }

    showToast(`${playerName} dihapus dari daftar tagihan`);
    await fetchAllData(p.match_id);
  };

  // --- WhatsApp Export ---
  const handleExportWhatsApp = async () => {
    if (!selectedMatch) {
      showToast("Pilih matchday terlebih dahulu");
      return;
    }
    const text = buildWhatsAppRecap(selectedMatch, payments);
    setWaText(text);
    setWaModalOpen(true);
    try {
      await navigator.clipboard.writeText(text);
      showToast("Rekap WhatsApp otomatis disalin ke clipboard!");
    } catch {
      showToast("Preview WhatsApp dibuka");
    }
  };

  const handleCopyWaInfoAndRecap = async () => {
    const text = buildWhatsAppInfoAndRecap(selectedMatch, payments);
    try {
      await navigator.clipboard.writeText(text);
      showToast("Teks info & rekap WA berhasil disalin!");
    } catch {
      setWaText(text);
      setWaModalOpen(true);
      showToast("Preview info & rekap WA dibuka");
    }
  };

  const isMatchCashUsed = useMemo(() => {
    if (!selectedMatch) return false;
    if (selectedMatch.status === "completed") return true;
    return ledger.some(
      (entry) =>
        entry.type === "expense" && entry.match_id === selectedMatch.id
    );
  }, [selectedMatch, ledger]);

  const handleToggleMatchCashUsed = async () => {
    if (!supabase || !selectedMatch) return;
    const nextStatus =
      selectedMatch.status === "completed" ? "booked" : "completed";
    const { error } = await supabase
      .from("matches")
      .update({ status: nextStatus })
      .eq("id", selectedMatch.id);
    if (error) {
      showToast(`Gagal mengubah status kas: ${error.message}`);
      return;
    }
    showToast(
      nextStatus === "completed"
        ? "Kas matchday ditandai sudah terpakai (Selesai)"
        : "Status kas matchday dibuka kembali"
    );
    await fetchAllData(selectedMatch.id);
  };

  // --- Squad CRUD ---
  const openNewSquadModal = () => {
    const nextJersey =
      squad.reduce((max, m) => Math.max(max, m.jersey_number), 0) + 1;
    setSquadModal({
      open: true,
      editing: null,
      name: "",
      jersey_number: String(nextJersey),
      position: "Flank",
      phone: "",
      is_captain: false,
      is_active: true,
    });
  };

  const openEditSquadModal = (member: SquadMember) => {
    setSquadModal({
      open: true,
      editing: member,
      name: member.name,
      jersey_number: String(member.jersey_number),
      position: member.position,
      phone: member.phone ?? "",
      is_captain: member.is_captain,
      is_active: member.is_active,
    });
  };

  const handleSaveSquad = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const payload = {
      name: squadModal.name.trim(),
      jersey_number: Number(squadModal.jersey_number) || 0,
      position: squadModal.position.trim() || "Flank",
      phone: squadModal.phone.trim() || null,
      is_captain: squadModal.is_captain,
      is_active: squadModal.is_active,
    };

    let savedMemberId: string | null = squadModal.editing?.id ?? null;

    if (squadModal.editing) {
      const { error } = await supabase
        .from("squad_members")
        .update(payload)
        .eq("id", squadModal.editing.id);
      if (error) {
        showToast(`Gagal menyimpan pemain: ${error.message}`);
        return;
      }
    } else {
      const { data: insertedMember, error } = await supabase
        .from("squad_members")
        .insert(payload)
        .select("id")
        .single();
      if (error || !insertedMember) {
        showToast(
          `Gagal menambah pemain: ${error?.message ?? "Unknown error"}`
        );
        return;
      }
      savedMemberId = (insertedMember as { id: string }).id;
    }

    // Sinkronisasi otomatis ke tagihan matchday aktif (status !== 'completed')
    let syncedCount = 0;
    if (savedMemberId && payload.is_active) {
      const openMatches = matches.filter((m) => m.status !== "completed");
      for (const m of openMatches) {
        const { error: payErr } = await supabase.from("payments").upsert(
          {
            match_id: m.id,
            member_id: savedMemberId,
            amount_due: m.fee_per_player,
            amount_paid: 0,
          },
          { onConflict: "match_id,member_id", ignoreDuplicates: true }
        );
        if (!payErr) {
          syncedCount++;
          // Perbarui target_amount agar sesuai total tagihan matchday
          const { count } = await supabase
            .from("payments")
            .select("id", { count: "exact", head: true })
            .eq("match_id", m.id);
          if (typeof count === "number") {
            await supabase
              .from("matches")
              .update({ target_amount: count * m.fee_per_player })
              .eq("id", m.id);
          }
        }
      }
    }

    setSquadModal((prev) => ({ ...prev, open: false }));
    showToast(
      squadModal.editing
        ? "Data pemain diperbarui"
        : syncedCount > 0
          ? `Pemain ditambahkan & masuk tagihan ${syncedCount} matchday aktif`
          : "Pemain baru ditambahkan ke skuad"
    );
    await fetchAllData(selectedMatchId);
  };

  const handleDeleteSquad = async (member: SquadMember) => {
    if (!supabase) return;
    if (
      !window.confirm(
        `Hapus ${member.name} dari daftar skuad? Catatan tagihan/pembayaran terkait pemain ini juga akan dihapus.`
      )
    )
      return;

    // Hapus relasi payments terlebih dahulu agar aman dari constraint FK
    const { error: payErr } = await supabase
      .from("payments")
      .delete()
      .eq("member_id", member.id);
    if (payErr) {
      showToast(`Gagal menghapus tagihan pemain: ${payErr.message}`);
      return;
    }

    const { error } = await supabase
      .from("squad_members")
      .delete()
      .eq("id", member.id);
    if (error) {
      showToast(`Gagal menghapus pemain: ${error.message}`);
      return;
    }

    showToast(`${member.name} dihapus dari skuad`);
    await fetchAllData(selectedMatchId);
  };

  // --- Matchday CRUD (with auto-generate 19 payments) ---
  const openNewMatchModal = () => {
    const nextNum =
      matches.reduce((max, m) => Math.max(max, m.match_number), 0) + 1;
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 7);
    defaultDate.setHours(20, 0, 0, 0);
    const localIso = new Date(
      defaultDate.getTime() - defaultDate.getTimezoneOffset() * 60000
    )
      .toISOString()
      .slice(0, 16);

    setMatchModal({
      open: true,
      editing: null,
      match_number: String(nextNum),
      title: `Rambo FC vs Lawan #${nextNum}`,
      opponent: "",
      match_date: localIso,
      venue: ROUTINE_SCHEDULE.venue,
      maps_url: ROUTINE_SCHEDULE.mapsUrl,
      fee_per_player: "50000",
      status: "booked",
    });
  };

  const openEditMatchModal = (m: Matchday) => {
    const dt = new Date(m.match_date);
    const localIso = Number.isNaN(dt.getTime())
      ? ""
      : new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);

    setMatchModal({
      open: true,
      editing: m,
      match_number: String(m.match_number),
      title: m.title,
      opponent: m.opponent ?? "",
      match_date: localIso,
      venue: m.venue,
      maps_url: m.maps_url ?? "",
      fee_per_player: String(m.fee_per_player),
      status: m.status,
    });
  };

  const handleSaveMatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const fee = Math.max(0, Number(matchModal.fee_per_player) || 50000);
    const activeCount = activeSquad.length || 19;
    const isoDate = matchModal.match_date
      ? new Date(matchModal.match_date).toISOString()
      : new Date().toISOString();

    const payload = {
      match_number: Number(matchModal.match_number) || 1,
      title: matchModal.title.trim(),
      opponent: matchModal.opponent.trim() || null,
      match_date: isoDate,
      venue: matchModal.venue.trim(),
      maps_url: matchModal.maps_url.trim() || null,
      fee_per_player: fee,
      target_amount: activeCount * fee,
      status: matchModal.status,
    };

    if (matchModal.editing) {
      // Hitung jumlah tagihan aktual di matchday ini untuk target_amount yang akurat
      const { count: existingPaymentCount } = await supabase
        .from("payments")
        .select("id", { count: "exact", head: true })
        .eq("match_id", matchModal.editing.id);

      const finalTarget =
        typeof existingPaymentCount === "number" && existingPaymentCount > 0
          ? existingPaymentCount * fee
          : payload.target_amount;

      const { error } = await supabase
        .from("matches")
        .update({ ...payload, target_amount: finalTarget })
        .eq("id", matchModal.editing.id);
      if (error) {
        showToast(`Gagal update matchday: ${error.message}`);
        return;
      }

      // Perbarui amount_due untuk seluruh pemain di matchday ini
      const { error: payUpdateErr } = await supabase
        .from("payments")
        .update({
          amount_due: fee,
          updated_at: new Date().toISOString(),
        })
        .eq("match_id", matchModal.editing.id);

      if (payUpdateErr) {
        showToast(
          `Matchday diperbarui, tapi gagal update tagihan: ${payUpdateErr.message}`
        );
      } else {
        showToast(
          `Matchday & nominal iuran (${formatRupiah(fee)}/pemain) berhasil diperbarui`
        );
      }

      setMatchModal((prev) => ({ ...prev, open: false }));
      await fetchAllData(matchModal.editing.id);
      return;
    }

    // Create new matchday AND auto-generate payments for all active squad_members
    const { data: createdMatch, error: insertError } = await supabase
      .from("matches")
      .insert(payload)
      .select()
      .single();

    if (insertError || !createdMatch) {
      showToast(`Gagal membuat matchday: ${insertError?.message ?? "Error"}`);
      return;
    }

    if (activeSquad.length > 0) {
      const paymentRows = activeSquad.map((member) => ({
        match_id: (createdMatch as Matchday).id,
        member_id: member.id,
        amount_due: fee,
        amount_paid: 0,
      }));
      const { error: payError } = await supabase
        .from("payments")
        .insert(paymentRows);
      if (payError) {
        showToast(
          `Matchday dibuat, tapi gagal generate tagihan: ${payError.message}`
        );
      } else {
        showToast(
          `Matchday #${payload.match_number} dibuat + ${paymentRows.length} tagihan pemain otomatis dibuat!`
        );
      }
    } else {
      showToast(`Matchday #${payload.match_number} dibuat`);
    }

    setMatchModal((prev) => ({ ...prev, open: false }));
    setSelectedMatchId((createdMatch as Matchday).id);
    await fetchAllData((createdMatch as Matchday).id);
  };

  const handleDeleteMatch = async (m: Matchday) => {
    if (!supabase) return;
    if (
      !window.confirm(
        `Hapus Matchday #${m.match_number} (${m.title})? Semua tagihan matchday ini juga akan terhapus.`
      )
    )
      return;

    const { error: payErr } = await supabase
      .from("payments")
      .delete()
      .eq("match_id", m.id);
    if (payErr) {
      showToast(`Gagal menghapus tagihan matchday: ${payErr.message}`);
      return;
    }

    const { error } = await supabase.from("matches").delete().eq("id", m.id);
    if (error) {
      showToast(`Gagal menghapus matchday: ${error.message}`);
      return;
    }
    showToast(`Matchday #${m.match_number} dihapus`);
    const nextMatch = matches.find((item) => item.id !== m.id);
    if (selectedMatchId === m.id) {
      setSelectedMatchId(nextMatch?.id ?? "");
    }
    await fetchAllData(nextMatch?.id);
  };

  // --- Cash Ledger CRUD ---
  const openNewLedgerModal = () => {
    setLedgerModal({
      open: true,
      editing: null,
      type: "expense",
      title: "",
      description: "",
      amount: "",
      transaction_date: new Date().toISOString().slice(0, 10),
      match_id: selectedMatchId || "",
    });
  };

  const openEditLedgerModal = (entry: CashLedgerEntry) => {
    setLedgerModal({
      open: true,
      editing: entry,
      type: entry.type,
      title: entry.title,
      description: entry.description ?? "",
      amount: String(entry.amount),
      transaction_date: entry.transaction_date.slice(0, 10),
      match_id: entry.match_id ?? "",
    });
  };

  const handleSaveLedger = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const payload = {
      type: ledgerModal.type,
      title: ledgerModal.title.trim(),
      description: ledgerModal.description.trim() || null,
      amount: Math.max(0, Number(ledgerModal.amount) || 0),
      transaction_date: ledgerModal.transaction_date,
      match_id: ledgerModal.match_id || null,
    };

    const { error } = ledgerModal.editing
      ? await supabase
          .from("cash_ledger")
          .update(payload)
          .eq("id", ledgerModal.editing.id)
      : await supabase.from("cash_ledger").insert(payload);

    if (error) {
      showToast(`Gagal menyimpan mutasi kas: ${error.message}`);
      return;
    }

    setLedgerModal((prev) => ({ ...prev, open: false }));
    showToast("Mutasi kas berhasil disimpan");
    await fetchAllData(selectedMatchId);
  };

  const handleDeleteLedger = async (entry: CashLedgerEntry) => {
    if (!supabase) return;
    if (!window.confirm(`Hapus catatan "${entry.title}"?`)) return;
    const { error } = await supabase
      .from("cash_ledger")
      .delete()
      .eq("id", entry.id);
    if (error) {
      showToast(`Gagal menghapus: ${error.message}`);
      return;
    }
    showToast("Catatan kas dihapus");
    await fetchAllData(selectedMatchId);
  };

  // --- Gallery CRUD (Multi-Upload Support) ---
  const revokeGalleryPreviews = (
    items: Array<{ id: string; file: File; previewUrl: string }>
  ) => {
    items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
  };

  const closeGalleryModal = () => {
    revokeGalleryPreviews(galleryModal.files);
    setGalleryModal((prev) => ({
      ...prev,
      open: false,
      selectedPlayerId: "",
      files: [],
      uploading: false,
      uploadProgress: "",
    }));
  };

  const openNewGalleryModal = () => {
    setGalleryModal({
      open: true,
      editing: null,
      title: "",
      caption: "",
      category: "matchday",
      selectedPlayerId: "",
      files: [],
      uploading: false,
      uploadProgress: "",
    });
  };

  const openEditGalleryModal = (photo: GalleryPhoto) => {
    setGalleryModal({
      open: true,
      editing: photo,
      title: photo.title,
      caption: photo.caption ?? "",
      category: photo.category,
      selectedPlayerId: "",
      files: [],
      uploading: false,
      uploadProgress: "",
    });
  };

  const handleSaveGallery = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    if (galleryModal.editing) {
      setGalleryModal((prev) => ({ ...prev, uploading: true }));
      const { error } = await supabase
        .from("gallery_photos")
        .update({
          title: galleryModal.title.trim(),
          caption: galleryModal.caption.trim() || null,
          category: galleryModal.category,
        })
        .eq("id", galleryModal.editing.id);

      setGalleryModal((prev) => ({ ...prev, uploading: false }));
      if (error) {
        showToast(`Gagal memperbarui foto: ${error.message}`);
        return;
      }
      setGalleryModal((prev) => ({ ...prev, open: false }));
      showToast("Info foto galeri diperbarui");
      await fetchAllData(selectedMatchId);
      return;
    }

    if (galleryModal.files.length === 0) {
      showToast("Pilih minimal 1 file foto terlebih dahulu");
      return;
    }

    const total = galleryModal.files.length;
    const baseTitle = galleryModal.title.trim();
    const sharedCaption = galleryModal.caption.trim() || null;

    try {
      setGalleryModal((prev) => ({
        ...prev,
        uploading: true,
        uploadProgress: `Mengunggah foto 1 dari ${total}...`,
      }));

      let uploadedCount = 0;

      for (let i = 0; i < total; i++) {
        const item = galleryModal.files[i];
        setGalleryModal((prev) => ({
          ...prev,
          uploadProgress: `Mengunggah foto ${i + 1} dari ${total}...`,
        }));

        const compressedBlob = await compressImageForUpload(item.file);
        const fileName = `rambo-${Date.now()}-${i + 1}-${Math.random().toString(36).slice(2, 7)}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from("rambo-gallery")
          .upload(fileName, compressedBlob, {
            contentType: "image/jpeg",
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Foto ke-${i + 1}: ${uploadError.message}`);
        }

        const { data: publicData } = supabase.storage
          .from("rambo-gallery")
          .getPublicUrl(fileName);

        const fallbackName = item.file.name.replace(/\.[^/.]+$/, "");
        const resolvedTitle = baseTitle
          ? total === 1
            ? baseTitle
            : `${baseTitle} (${i + 1})`
          : fallbackName || `Foto Rambo FC ${i + 1}`;

        const { error: insertError } = await supabase
          .from("gallery_photos")
          .insert({
            title: resolvedTitle,
            caption: sharedCaption,
            category: galleryModal.category,
            image_url: publicData.publicUrl,
          });

        if (insertError) {
          throw new Error(`Foto ke-${i + 1}: ${insertError.message}`);
        }

        uploadedCount++;
      }

      revokeGalleryPreviews(galleryModal.files);
      setGalleryModal((prev) => ({
        ...prev,
        open: false,
        files: [],
        uploading: false,
        uploadProgress: "",
      }));
      showToast(`${uploadedCount} foto berhasil diunggah ke Lensa Rambo!`);
      await fetchAllData(selectedMatchId);
    } catch (err) {
      setGalleryModal((prev) => ({
        ...prev,
        uploading: false,
        uploadProgress: "",
      }));
      showToast(
        err instanceof Error ? err.message : "Gagal mengunggah foto galeri"
      );
    }
  };

  const handleDeleteGallery = async (photo: GalleryPhoto) => {
    if (!supabase) return;
    if (!window.confirm(`Hapus foto "${photo.title}" dari galeri?`)) return;

    const { error } = await supabase
      .from("gallery_photos")
      .delete()
      .eq("id", photo.id);

    if (error) {
      showToast(`Gagal menghapus foto: ${error.message}`);
      return;
    }

    const marker = "/rambo-gallery/";
    const idx = photo.image_url.indexOf(marker);
    if (idx !== -1) {
      const storagePath = decodeURIComponent(
        photo.image_url.slice(idx + marker.length)
      );
      await supabase.storage.from("rambo-gallery").remove([storagePath]);
    }

    showToast("Foto dihapus dari galeri");
    await fetchAllData(selectedMatchId);
  };

  // --- Audio Settings (Lagu Latar Lensa Rambo) ---
  const removeOldAudioFile = async (url: string | null | undefined) => {
    if (!supabase || !url) return;
    const marker = "/rambo-audio/";
    const idx = url.indexOf(marker);
    if (idx !== -1) {
      const oldPath = decodeURIComponent(url.slice(idx + marker.length));
      await supabase.storage.from("rambo-audio").remove([oldPath]);
    }
  };

  const handleSaveAudioSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    if (!audioFileInput && !gallerySettings?.audio_url) {
      showToast("Pilih file audio MP3 terlebih dahulu");
      return;
    }

    if (audioFileInput && audioFileInput.size > 8 * 1024 * 1024) {
      showToast("Ukuran file audio maksimal 8 MB");
      return;
    }

    setUploadingAudio(true);
    try {
      let nextAudioUrl = gallerySettings?.audio_url ?? null;

      if (audioFileInput) {
        await removeOldAudioFile(gallerySettings?.audio_url);
        const ext = audioFileInput.name.split(".").pop() || "mp3";
        const fileName = `rambo-bgm-${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("rambo-audio")
          .upload(fileName, audioFileInput, {
            contentType: audioFileInput.type || "audio/mpeg",
            cacheControl: "3600",
            upsert: false,
          });
        if (uploadErr) {
          throw new Error(uploadErr.message);
        }
        const { data: pubData } = supabase.storage
          .from("rambo-audio")
          .getPublicUrl(fileName);
        nextAudioUrl = pubData.publicUrl;
      }

      const resolvedTitle =
        songTitleInput.trim() ||
        audioFileInput?.name.replace(/\.[^/.]+$/, "") ||
        "Lagu Latar Rambo FC";

      const { error: dbErr } = await supabase.from("gallery_settings").upsert(
        {
          id: 1,
          song_title: resolvedTitle,
          audio_url: nextAudioUrl,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

      if (dbErr) {
        throw new Error(dbErr.message);
      }

      setAudioFileInput(null);
      showToast("Lagu latar Lensa Rambo berhasil disimpan!");
      await fetchAllData(selectedMatchId);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan lagu latar"
      );
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleDeleteAudioSettings = async () => {
    if (!supabase || !gallerySettings?.audio_url) return;
    if (!window.confirm("Hapus lagu latar Lensa Rambo saat ini?")) return;

    setUploadingAudio(true);
    try {
      await removeOldAudioFile(gallerySettings.audio_url);
      const { error } = await supabase.from("gallery_settings").upsert(
        {
          id: 1,
          song_title: null,
          audio_url: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );
      if (error) throw new Error(error.message);
      setSongTitleInput("");
      setAudioFileInput(null);
      showToast("Lagu latar dihapus");
      await fetchAllData(selectedMatchId);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menghapus lagu latar"
      );
    } finally {
      setUploadingAudio(false);
    }
  };

  // --- Player Avatar Upload ---
  const selectedAvatarMember = useMemo(
    () => squad.find((m) => m.id === avatarMemberId) ?? null,
    [squad, avatarMemberId]
  );

  const handleUploadAvatar = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedAvatarMember || !avatarFile) {
      showToast("Pilih pemain dan file foto terlebih dahulu");
      return;
    }

    setUploadingAvatar(true);
    try {
      const compressedBlob = await compressImageForUpload(avatarFile, 800, 0.85);
      const filePath = `avatars/avatar-${selectedAvatarMember.id}-${Date.now()}.jpg`;

      // Hapus avatar lama di rambo-gallery jika ada
      if (selectedAvatarMember.avatar_url) {
        const marker = "/rambo-gallery/";
        const idx = selectedAvatarMember.avatar_url.indexOf(marker);
        if (idx !== -1) {
          const oldPath = decodeURIComponent(
            selectedAvatarMember.avatar_url.slice(idx + marker.length)
          );
          await supabase.storage.from("rambo-gallery").remove([oldPath]);
        }
      }

      const { error: uploadErr } = await supabase.storage
        .from("rambo-gallery")
        .upload(filePath, compressedBlob, {
          contentType: "image/jpeg",
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadErr) {
        throw new Error(uploadErr.message);
      }

      const { data: pubData } = supabase.storage
        .from("rambo-gallery")
        .getPublicUrl(filePath);

      const { error: updateErr } = await supabase
        .from("squad_members")
        .update({ avatar_url: pubData.publicUrl })
        .eq("id", selectedAvatarMember.id);

      if (updateErr) {
        throw new Error(updateErr.message);
      }

      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
      setAvatarFile(null);
      setAvatarPreviewUrl("");
      showToast(`Foto profil ${selectedAvatarMember.name} berhasil diperbarui!`);
      await fetchAllData(selectedMatchId);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mengunggah foto pemain"
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  // --- Auth Gate ---
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface-variant text-[14px]">
        Memeriksa sesi admin...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-light-surface px-gutter-md py-gutter-xl">
        <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-gutter-sm">
              <img
                src="/rambo-fc-logo.svg"
                alt="Logo Rambo FC"
                width={40}
                height={44}
                className="w-10 h-11 object-contain shrink-0"
              />
              <div>
                <h1 className="font-headline text-[20px] font-bold text-light-on-surface">
                  Admin Bendahara
                </h1>
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  Rambo FC Tactical Ledger
                </p>
              </div>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-light-primary hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Portal Publik
            </Link>
          </div>

          {!isSupabaseConfigured && (
            <div className="bg-warning-container text-on-warning-container rounded-lg p-gutter-md text-[12px]">
              Supabase belum dikonfigurasi di <code>.env.local</code>. Isi{" "}
              <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> terlebih dahulu.
            </div>
          )}

          <form onSubmit={handleLogin} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="admin-email"
                className="font-label text-[12px] font-semibold text-light-on-surface"
              >
                Email Bendahara
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="bendahara@rambofc.id"
                className="px-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="admin-password"
                className="font-label text-[12px] font-semibold text-light-on-surface"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="px-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
              />
            </div>

            {authError && (
              <p className="text-[12px] font-medium text-light-error bg-light-error-container px-gutter-sm py-gutter-xs rounded">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={signingIn || !isSupabaseConfigured}
              className="w-full py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-[14px] font-semibold transition-colors duration-120 cursor-pointer"
            >
              {signingIn ? "Memproses..." : "Masuk ke Dashboard"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      onTouchStart={handleAdminTouchStart}
      onTouchMove={handleAdminTouchMove}
      onTouchEnd={handleAdminTouchEnd}
      className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface"
    >
      {/* Pull-to-Refresh Visual Indicator */}
      {(pullDistance > 8 || isRefreshing) && (
        <div
          aria-live="polite"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-transform duration-150"
          style={{
            transform: `translate(-50%, ${isRefreshing ? 12 : Math.min(pullDistance * 0.5, 44)}px)`,
          }}
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-purple-200 shadow-lg text-light-primary text-[12px] font-semibold">
            <span className="w-6 h-6 rounded-full bg-light-surface-container-low flex items-center justify-center">
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                style={
                  !isRefreshing
                    ? {
                        transform: `rotate(${Math.min(pullDistance * 3, 270)}deg)`,
                      }
                    : undefined
                }
                aria-hidden="true"
              />
            </span>
            <span>
              {isRefreshing
                ? "Memuat data terbaru..."
                : pullDistance >= 75
                  ? "Lepaskan untuk memuat ulang"
                  : "Tarik untuk menyegarkan"}
            </span>
          </div>
        </div>
      )}

      {/* Persistent Sticky Left Sidebar (Desktop) */}
      <aside className="hidden lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col lg:justify-between lg:w-64 lg:shrink-0 bg-light-surface-container-lowest border-r border-light-outline-variant p-gutter-lg overflow-y-auto">
        <div className="flex flex-col gap-gutter-xl">
          {/* Brand */}
          <div className="flex items-center gap-gutter-md">
            <img
              src="/rambo-fc-logo.svg"
              alt="Logo Rambo FC"
              width={40}
              height={44}
              className="w-10 h-11 object-contain shrink-0"
            />
            <div className="flex flex-col">
              <span className="font-headline text-[18px] font-bold leading-tight text-light-on-surface">
                Rambo FC
              </span>
              <span className="font-body text-[12px] text-light-on-surface-variant">
                Minisoccer Ledger
              </span>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Navigasi utama" className="flex flex-col gap-gutter-xs">
            {(
              [
                { id: "kas", label: "Kas & Tagihan", icon: Wallet },
                {
                  id: "skuad",
                  label: "Daftar Skuad",
                  icon: Users,
                  badge: activeSquad.length,
                },
                { id: "jadwal", label: "Jadwal Matchday", icon: Calendar },
                { id: "riwayat", label: "Riwayat Kas", icon: ReceiptText },
                {
                  id: "galeri",
                  label: "Kelola Galeri",
                  icon: Camera,
                  badge: gallery.length,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded text-left transition-colors duration-120 cursor-pointer ${
                    active
                      ? "bg-light-surface-container-low text-light-primary border border-light-outline-variant"
                      : "text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface"
                  }`}
                >
                  <span className="flex items-center gap-gutter-sm">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="font-label text-[14px] font-semibold">
                      {item.label}
                    </span>
                  </span>
                  {"badge" in item && typeof item.badge === "number" && (
                    <span className="inline-flex items-center justify-center min-w-6 h-6 px-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-[12px] font-semibold tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Bottom: Active Matchday Card + Actions */}
        <div className="flex flex-col gap-gutter-md">
          {selectedMatch && (
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-[12px] font-semibold text-light-primary uppercase tracking-wider">
                  Matchday #{selectedMatch.match_number}
                </span>
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-success" />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-title text-[14px] font-semibold text-light-on-surface">
                  {selectedMatch.venue}
                </p>
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  {formatMatchDate(selectedMatch.match_date)}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-light-on-surface-variant hover:text-light-primary"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Portal Publik
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-light-error hover:underline cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-md lg:px-gutter-xl py-gutter-md">
          <div className="max-w-7xl mx-auto flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <div>
                  <h1 className="font-headline text-[22px] lg:text-[26px] font-bold text-light-on-surface">
                    {activeSection === "kas" &&
                      (selectedMatch
                        ? `Kas & Skuad Matchday #${selectedMatch.match_number}`
                        : "Kas & Tagihan Skuad")}
                    {activeSection === "skuad" && "Manajemen Anggota Skuad"}
                    {activeSection === "jadwal" && "Manajemen Jadwal Matchday"}
                    {activeSection === "riwayat" && "Buku Kas Tim (Ledger)"}
                    {activeSection === "galeri" && "Kelola Galeri Lensa Rambo"}
                  </h1>
                  <p className="font-body text-[12px] text-light-on-surface-variant">
                    {selectedMatch
                      ? `${formatMatchDate(selectedMatch.match_date)} • ${selectedMatch.venue}`
                      : "Dashboard Admin & Bendahara Rambo FC"}
                  </p>
                </div>
                <div className="flex lg:hidden items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isRefreshing}
                    onClick={() => void handleManualRefresh()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary text-[12px] font-semibold cursor-pointer disabled:opacity-60"
                    aria-label="Refresh data"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                    />
                    <span className="hidden xs:inline">Refresh</span>
                  </button>
                  <Link
                    href="/"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary text-[12px] font-semibold"
                    aria-label="Portal Publik"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Portal</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="p-1.5 rounded border border-light-outline-variant text-light-error cursor-pointer"
                    aria-label="Keluar"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  disabled={isRefreshing}
                  onClick={() => void handleManualRefresh()}
                  className="hidden lg:inline-flex items-center gap-1.5 px-3 py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-label text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  title="Muat ulang data terbaru dari Supabase"
                >
                  <RefreshCw
                    className={`w-4 h-4 text-light-primary ${isRefreshing ? "animate-spin" : ""}`}
                  />
                  <span>Refresh</span>
                </button>

                <Link
                  href="/"
                  className="hidden lg:inline-flex items-center gap-1.5 px-3 py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container font-label text-[13px] font-semibold transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Portal Publik</span>
                </Link>
                {matches.length > 0 && activeSection === "kas" && (
                  <div className="flex items-center gap-gutter-xs">
                    <select
                      value={selectedMatchId}
                      onChange={(e) => setSelectedMatchId(e.target.value)}
                      aria-label="Pilih Matchday"
                      className="px-gutter-sm py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[13px] font-semibold text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    >
                      {matches.map((m) => (
                        <option key={m.id} value={m.id}>
                          MD #{m.match_number} — {m.title}
                        </option>
                      ))}
                    </select>
                    {selectedMatch && (
                      <button
                        type="button"
                        onClick={() => openEditMatchModal(selectedMatch)}
                        className="inline-flex items-center gap-1 px-gutter-sm py-gutter-sm rounded bg-light-surface-container-low text-light-primary border border-light-outline-variant hover:bg-light-surface-container font-label text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
                        title="Edit judul, tanggal, lokasi & nominal iuran matchday"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Matchday</span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={openNewMatchModal}
                  className="inline-flex items-center gap-gutter-xs bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low px-gutter-md py-gutter-sm rounded font-label text-[13px] font-semibold transition-colors duration-120 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Matchday Baru</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportWhatsApp}
                  className="inline-flex items-center gap-gutter-xs bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-md py-gutter-sm rounded font-label text-[13px] font-semibold transition-colors duration-120 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Export WhatsApp</span>
                </button>
              </div>
            </div>

            {/* Mobile Nav Tabs */}
            <nav
              aria-label="Navigasi mobile admin"
              className="grid grid-cols-5 gap-1 p-1 bg-light-surface-variant rounded-lg lg:hidden"
            >
              {(
                [
                  { id: "kas", label: "Kas" },
                  { id: "skuad", label: "Skuad" },
                  { id: "jadwal", label: "Jadwal" },
                  { id: "riwayat", label: "Buku Kas" },
                  { id: "galeri", label: "Galeri" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  className={`py-1.5 px-2 rounded text-[12px] font-semibold transition-colors cursor-pointer ${
                    activeSection === tab.id
                      ? "bg-light-surface-container-lowest text-light-primary"
                      : "text-light-on-surface-variant"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-gutter-md lg:p-gutter-xl">
          <div className="max-w-7xl mx-auto flex flex-col gap-gutter-lg">
            {loadingData && (
              <div className="text-[13px] text-light-on-surface-variant">
                Menyinkronkan data...
              </div>
            )}

            {/* SECTION 1: KAS & TAGIHAN */}
            {activeSection === "kas" && (
              <>
                {/* Bar Operasional: Tandai Dana Terpakai & Salin Info + Rekap WA */}
                {selectedMatch && (
                  <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm">
                      <button
                        type="button"
                        onClick={handleToggleMatchCashUsed}
                        aria-pressed={selectedMatch.status === "completed"}
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded font-label text-[12px] font-semibold border transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                          isMatchCashUsed
                            ? "bg-success-container text-on-success-container border-success/40"
                            : "bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary"
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {selectedMatch.status === "completed"
                            ? "Dana Sudah Terpakai / Selesai (Aktif)"
                            : "Tandai Dana Sudah Terpakai / Selesai"}
                        </span>
                      </button>
                      {isMatchCashUsed &&
                        selectedMatch.status !== "completed" && (
                          <span className="text-[11px] font-semibold text-success">
                            Otomatis aktif dari pengeluaran kas
                          </span>
                        )}
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyWaInfoAndRecap}
                      className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-[12px] font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Info &amp; Rekap WA</span>
                    </button>
                  </section>
                )}

                {/* 3 KPI Cards */}
                <section
                  aria-label="Ringkasan Keuangan"
                  className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch"
                >
                  <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                        Target
                      </h2>
                      <span className="w-8 h-8 rounded bg-light-surface-container-low text-light-primary flex items-center justify-center">
                        <Flag className="w-4 h-4" />
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-headline text-[24px] lg:text-[32px] font-bold text-light-on-surface tabular-nums">
                        {formatRupiah(counts.target)}
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant">
                        {counts.all} pemain skuad •{" "}
                        {formatRupiah(selectedMatch?.fee_per_player ?? 50000)}
                        /pemain
                      </p>
                    </div>
                  </article>

                  <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                        Terkumpul
                      </h2>
                      <span className="w-8 h-8 rounded bg-success-container text-on-success-container flex items-center justify-center">
                        <Wallet className="w-4 h-4" />
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex items-baseline justify-between gap-gutter-sm">
                        <p className="font-headline text-[24px] lg:text-[32px] font-bold text-success tabular-nums">
                          {formatRupiah(counts.totalPaid)}
                        </p>
                        <span className="font-mono text-[13px] font-medium text-success tabular-nums">
                          {counts.pct}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-light-surface-container rounded-full overflow-hidden">
                        <div
                          className="h-full bg-success rounded-full transition-all duration-220"
                          style={{ width: `${counts.pct}%` }}
                        />
                      </div>
                      <p className="font-body text-[12px] text-light-on-surface-variant">
                        {counts.lunas} pemain lunas • {counts.kurang} cicilan
                        masuk
                      </p>
                    </div>
                  </article>

                  <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                        Sisa Piutang
                      </h2>
                      <span className="w-8 h-8 rounded bg-warning-container text-on-warning-container flex items-center justify-center">
                        <Clock className="w-4 h-4" />
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-headline text-[24px] lg:text-[32px] font-bold text-warning tabular-nums">
                        {formatRupiah(counts.remaining)}
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant">
                        {counts.kurang} kurang bayar • {counts.belum} belum
                        bayar
                      </p>
                    </div>
                  </article>
                </section>

                {/* Toolbar & Payment Table */}
                <section className="flex flex-col gap-gutter-md">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      {(
                        [
                          { id: "all", label: "Semua", count: counts.all },
                          { id: "lunas", label: "Lunas", count: counts.lunas },
                          {
                            id: "kurang",
                            label: "Kurang",
                            count: counts.kurang,
                          },
                          {
                            id: "belum",
                            label: "Belum Bayar",
                            count: counts.belum,
                          },
                        ] as const
                      ).map((tab) => {
                        const active = statusFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStatusFilter(tab.id)}
                            className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded font-label text-[12px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? "bg-light-primary text-light-on-primary"
                                : "bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low"
                            }`}
                          >
                            <span>{tab.label}</span>
                            <span className="font-mono text-[12px] tabular-nums opacity-90">
                              ({tab.count})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm w-full md:w-auto">
                      <div className="relative w-full sm:w-64">
                        <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama atau posisi..."
                          className="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                        />
                      </div>
                      <select
                        value={kasSort}
                        onChange={(e) =>
                          setKasSort(e.target.value as AdminKasSort)
                        }
                        aria-label="Urutkan pembayaran"
                        className="px-gutter-sm py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[13px] font-semibold text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                      >
                        <option value="status-unpaid">
                          Urutkan: Belum/Kurang di atas
                        </option>
                        <option value="name-asc">Nama (A–Z)</option>
                        <option value="paid-desc">Nominal Bayar</option>
                      </select>
                    </div>
                  </div>

                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                          <tr>
                            <th className="px-gutter-lg py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                              Pemain
                            </th>
                            <th className="px-gutter-md py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                              Posisi
                            </th>
                            <th className="px-gutter-md py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider min-w-[220px]">
                              Progres Pembayaran
                            </th>
                            <th className="px-gutter-md py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider text-right">
                              Sisa Tagihan
                            </th>
                            <th className="px-gutter-md py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                              Status
                            </th>
                            <th className="px-gutter-lg py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider text-right">
                              Aksi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {filteredPayments.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="px-gutter-lg py-gutter-xl text-center text-[14px] text-light-on-surface-variant"
                              >
                                {payments.length === 0
                                  ? "Belum ada tagihan. Klik 'Matchday Baru' untuk otomatis generate tagihan 19 pemain."
                                  : "Tidak ada data yang sesuai filter."}
                              </td>
                            </tr>
                          ) : (
                            filteredPayments.map((p) => {
                              const status = getPaymentStatus(
                                p.amount_paid,
                                p.amount_due
                              );
                              const pct =
                                p.amount_due > 0
                                  ? Math.min(
                                      100,
                                      Math.round(
                                        (p.amount_paid / p.amount_due) * 100
                                      )
                                    )
                                  : 100;
                              const diff = Math.max(
                                0,
                                p.amount_due - p.amount_paid
                              );
                              const name = p.squad_members?.name ?? "Pemain";
                              const jersey = formatJersey(
                                p.squad_members?.jersey_number ?? 0
                              );

                              return (
                                <tr
                                  key={p.id}
                                  className="hover:bg-light-surface-container-low transition-colors duration-120"
                                >
                                  <td className="px-gutter-lg py-gutter-md">
                                    <div className="flex items-center gap-gutter-md">
                                      <span className="w-9 h-9 rounded-full bg-light-surface-container text-light-primary font-mono text-[13px] font-medium flex items-center justify-center shrink-0 tabular-nums">
                                        {jersey}
                                      </span>
                                      <div className="flex flex-col">
                                        <span className="font-title text-[14px] font-semibold text-light-on-surface">
                                          {name}
                                        </span>
                                        <span className="font-body text-[12px] text-light-on-surface-variant">
                                          {p.payment_method ||
                                            "Menunggu pembayaran"}
                                        </span>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-gutter-md py-gutter-md font-body text-[14px] text-light-on-surface-variant">
                                    {p.squad_members?.position ?? "-"}
                                  </td>
                                  <td className="px-gutter-md py-gutter-md">
                                    <div className="flex flex-col gap-gutter-xs">
                                      <div className="flex items-center justify-between gap-gutter-sm">
                                        <span className="font-body text-[12px] text-light-on-surface tabular-nums">
                                          {formatRupiah(p.amount_paid)} /{" "}
                                          {formatRupiah(p.amount_due)}
                                        </span>
                                        <span
                                          className={`font-mono text-[12px] font-medium tabular-nums ${
                                            status === "lunas"
                                              ? "text-success"
                                              : status === "kurang"
                                                ? "text-warning"
                                                : "text-light-error"
                                          }`}
                                        >
                                          {pct}%
                                        </span>
                                      </div>
                                      <div className="w-full h-2 bg-light-surface-container rounded-full overflow-hidden">
                                        <div
                                          className={`h-full rounded-full ${
                                            status === "lunas"
                                              ? "bg-success"
                                              : status === "kurang"
                                                ? "bg-warning"
                                                : "bg-light-error"
                                          }`}
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-gutter-md py-gutter-md text-right font-body text-[14px] tabular-nums text-light-on-surface-variant">
                                    {formatRupiah(diff)}
                                  </td>
                                  <td className="px-gutter-md py-gutter-md">
                                    {status === "lunas" && (
                                      <span className="inline-flex items-center gap-1.5 bg-success-container text-on-success-container px-2.5 py-1 rounded-full font-label text-[12px] font-semibold">
                                        <span className="w-1.5 h-1.5 rounded-full bg-success" />
                                        Lunas
                                      </span>
                                    )}
                                    {status === "kurang" && (
                                      <span className="inline-flex items-center gap-1.5 bg-warning-container text-on-warning-container px-2.5 py-1 rounded-full font-label text-[12px] font-semibold">
                                        <span className="w-1.5 h-1.5 rounded-full bg-warning" />
                                        Kurang
                                      </span>
                                    )}
                                    {status === "belum" && (
                                      <span className="inline-flex items-center gap-1.5 bg-light-error-container text-light-on-error-container px-2.5 py-1 rounded-full font-label text-[12px] font-semibold">
                                        <span className="w-1.5 h-1.5 rounded-full bg-light-error" />
                                        Belum Bayar
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-gutter-lg py-gutter-md text-right">
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      {status !== "lunas" && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openPaymentModal(p, "cicil")
                                            }
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low font-label text-[12px] font-semibold cursor-pointer"
                                          >
                                            +Cicil
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleQuickLunasi(p)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-[12px] font-semibold cursor-pointer"
                                          >
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            Lunasi
                                          </button>
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openPaymentModal(p, "edit")
                                        }
                                        aria-label={`Edit pembayaran ${name}`}
                                        className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low hover:text-light-on-surface cursor-pointer"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeletePayment(p)}
                                        aria-label={`Hapus ${name} dari tagihan`}
                                        title={`Hapus ${name} dari tagihan matchday`}
                                        className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-surface-container-lowest text-light-error border border-light-outline-variant hover:bg-light-error-container cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              </>
            )}

            {/* SECTION 2: DAFTAR SKUAD (CRUD + FOTO PROFIL POTRET) */}
            {activeSection === "skuad" && (
              <section className="flex flex-col gap-gutter-md">
                {/* Panel Upload / Ganti Foto Pemain */}
                <div
                  ref={avatarPanelRef}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-9 h-9 rounded-lg bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                      <Camera className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-headline text-[16px] font-bold text-light-on-surface">
                        Upload / Ganti Foto Pemain
                      </h2>
                      <p className="text-[12px] text-light-on-surface-variant">
                        Pilih nama pemain dari daftar skuad dan unggah foto potret (rasio 3:4, otomatis dikompres).
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleUploadAvatar}
                    className="flex flex-col md:flex-row items-start md:items-end gap-gutter-md"
                  >
                    {/* Preview Potret 3:4 */}
                    <div className="w-24 aspect-[3/4] rounded-lg overflow-hidden border border-light-outline-variant bg-light-surface-variant shrink-0 flex items-center justify-center">
                      {avatarPreviewUrl || selectedAvatarMember?.avatar_url ? (
                        <img
                          src={
                            avatarPreviewUrl ||
                            selectedAvatarMember?.avatar_url ||
                            ""
                          }
                          alt={selectedAvatarMember?.name ?? "Preview"}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <span className="font-mono text-[14px] font-bold text-light-on-surface-variant">
                          {selectedAvatarMember
                            ? formatJersey(selectedAvatarMember.jersey_number)
                            : "3:4"}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm w-full">
                      <div>
                        <label className="block font-label text-[12px] font-semibold mb-1">
                          Pilih Pemain
                        </label>
                        <select
                          value={avatarMemberId}
                          onChange={(e) => {
                            setAvatarMemberId(e.target.value);
                            if (avatarPreviewUrl) {
                              URL.revokeObjectURL(avatarPreviewUrl);
                            }
                            setAvatarFile(null);
                            setAvatarPreviewUrl("");
                          }}
                          className="w-full px-3 py-2 border border-light-outline-variant rounded text-[13px] font-semibold bg-light-surface-container-lowest"
                        >
                          {squad.map((m) => (
                            <option key={m.id} value={m.id}>
                              {formatJersey(m.jersey_number)} — {m.name} ({m.position})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-label text-[12px] font-semibold mb-1">
                          Pilih File Foto (Potret)
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingAvatar}
                          onChange={(e) => {
                            const file = e.target.files?.[0] ?? null;
                            if (avatarPreviewUrl) {
                              URL.revokeObjectURL(avatarPreviewUrl);
                            }
                            setAvatarFile(file);
                            setAvatarPreviewUrl(
                              file ? URL.createObjectURL(file) : ""
                            );
                          }}
                          className="w-full text-[12px] file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-light-surface-container-low file:text-light-primary file:font-semibold"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={
                        uploadingAvatar || !avatarMemberId || !avatarFile
                      }
                      className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 px-gutter-md py-2 rounded font-label text-[13px] font-semibold cursor-pointer shrink-0"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>
                        {uploadingAvatar ? "Mengunggah..." : "Simpan Foto"}
                      </span>
                    </button>
                  </form>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <p className="text-[14px] text-light-on-surface-variant">
                    Total {activeSquad.length} pemain aktif dari {squad.length}{" "}
                    terdaftar.
                  </p>
                  <button
                    type="button"
                    onClick={openNewSquadModal}
                    className="inline-flex items-center gap-1.5 bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-md py-gutter-sm rounded font-label text-[13px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Pemain
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-gutter-sm">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={skuadSearch}
                      onChange={(e) => setSkuadSearch(e.target.value)}
                      placeholder="Cari nama pemain atau posisi..."
                      className="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </div>
                  <select
                    value={skuadSort}
                    onChange={(e) =>
                      setSkuadSort(e.target.value as AdminSkuadSort)
                    }
                    aria-label="Urutkan skuad"
                    className="sm:w-52 px-gutter-sm py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[13px] font-semibold text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                  >
                    <option value="jersey">Urutkan: Nomor Punggung</option>
                    <option value="name-asc">Nama (A–Z)</option>
                    <option value="active-first">Status Aktif</option>
                  </select>
                </div>

                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                        <tr>
                          <th className="px-gutter-lg py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase">
                            No. Punggung
                          </th>
                          <th className="px-gutter-md py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase">
                            Nama Pemain
                          </th>
                          <th className="px-gutter-md py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase">
                            Posisi
                          </th>
                          <th className="px-gutter-md py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase">
                            WhatsApp
                          </th>
                          <th className="px-gutter-md py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase">
                            Status
                          </th>
                          <th className="px-gutter-lg py-gutter-md font-label text-[12px] font-semibold text-light-on-surface-variant uppercase text-right">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {filteredSquad.map((m) => (
                          <tr
                            key={m.id}
                            className="hover:bg-light-surface-container-low"
                          >
                            <td className="px-gutter-lg py-gutter-md font-mono text-[13px] font-semibold text-light-primary tabular-nums">
                              {formatJersey(m.jersey_number)}
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <div className="flex items-center gap-2.5">
                                {m.avatar_url ? (
                                  <img
                                    src={m.avatar_url}
                                    alt={m.name}
                                    className="w-8 h-8 rounded-full object-cover object-top border border-light-outline-variant shrink-0"
                                  />
                                ) : (
                                  <span className="w-8 h-8 rounded-full bg-light-surface-container-low text-light-primary font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                                    {m.name.slice(0, 2).toUpperCase()}
                                  </span>
                                )}
                                <span className="font-title text-[14px] font-semibold text-light-on-surface">
                                  {m.name}
                                </span>
                                {m.is_captain && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-light-surface-container text-light-primary text-[10px] font-bold">
                                    <Shield className="w-2.5 h-2.5" />
                                    Kapten
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-gutter-md py-gutter-md text-[14px] text-light-on-surface-variant">
                              {m.position}
                            </td>
                            <td className="px-gutter-md py-gutter-md font-mono text-[12px] text-light-on-surface-variant">
                              {m.phone || "-"}
                            </td>
                            <td className="px-gutter-md py-gutter-md">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                  m.is_active
                                    ? "bg-success-container text-on-success-container"
                                    : "bg-light-surface-variant text-light-on-surface-variant"
                                }`}
                              >
                                {m.is_active ? "Aktif" : "Nonaktif"}
                              </span>
                            </td>
                            <td className="px-gutter-lg py-gutter-md text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAvatarMemberId(m.id);
                                    if (avatarPreviewUrl) {
                                      URL.revokeObjectURL(avatarPreviewUrl);
                                    }
                                    setAvatarFile(null);
                                    setAvatarPreviewUrl("");
                                    avatarPanelRef.current?.scrollIntoView({
                                      behavior: "smooth",
                                      block: "center",
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant text-[11px] font-semibold text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                                  title={`Ganti foto ${m.name}`}
                                >
                                  <Camera className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Foto</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditSquadModal(m)}
                                  className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                                  aria-label={`Edit ${m.name}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSquad(m)}
                                  className="p-1.5 rounded border border-light-outline-variant text-light-error hover:bg-light-error-container cursor-pointer"
                                  aria-label={`Hapus ${m.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* SECTION 3: JADWAL MATCHDAY (CRUD) */}
            {activeSection === "jadwal" && (
              <section className="flex flex-col gap-gutter-md">
                {/* Kartu Jadwal Rutin & Lokasi Kandang */}
                <article className="bg-light-surface-container-low border border-light-primary rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-semibold text-light-primary uppercase tracking-wider">
                      Jadwal Rutin &amp; Lokasi Kandang
                    </span>
                    <p className="font-title text-[15px] font-bold text-light-on-surface">
                      {ROUTINE_SCHEDULE.dayAndTime}
                    </p>
                    <p className="font-body text-[13px] text-light-on-surface-variant flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-light-primary shrink-0" />
                      <span>{ROUTINE_SCHEDULE.venue}</span>
                    </p>
                  </div>
                  <a
                    href={ROUTINE_SCHEDULE.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-[12px] font-semibold transition-all duration-200 active:scale-[0.98] shrink-0"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Buka di Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </article>

                <div className="flex items-center justify-between gap-gutter-sm">
                  <p className="text-[14px] text-light-on-surface-variant">
                    Buat matchday baru akan otomatis men-generate tagihan untuk{" "}
                    <strong>{activeSquad.length} pemain aktif</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={openNewMatchModal}
                    className="inline-flex items-center gap-1.5 bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-md py-gutter-sm rounded font-label text-[13px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Buat Matchday Baru
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {matches.map((m) => (
                    <article
                      key={m.id}
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md"
                    >
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div>
                          <span className="font-label text-[12px] font-semibold text-light-primary uppercase">
                            Matchday #{m.match_number}
                          </span>
                          <h3 className="font-title text-[16px] font-semibold text-light-on-surface mt-0.5">
                            {m.title}
                          </h3>
                          <p className="text-[13px] text-light-on-surface-variant mt-1">
                            {formatMatchDate(m.match_date)}
                          </p>
                          <p className="text-[13px] text-light-on-surface-variant">
                            {m.venue}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-light-surface-container-low text-light-primary text-[11px] font-semibold">
                          {m.status === "booked"
                            ? "Lap. Terpesan"
                            : m.status === "completed"
                              ? "Selesai"
                              : "Terjadwal"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant">
                        <span className="text-[12px] font-semibold text-light-on-surface tabular-nums">
                          Target: {formatRupiah(m.target_amount)} (
                          {formatRupiah(m.fee_per_player)}/org)
                        </span>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMatchId(m.id);
                              setActiveSection("kas");
                            }}
                            className="px-2.5 py-1 rounded bg-light-surface-container-low text-light-primary text-[12px] font-semibold cursor-pointer"
                          >
                            Buka Kas
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditMatchModal(m)}
                            className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                            aria-label="Edit Matchday"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMatch(m)}
                            className="p-1.5 rounded border border-light-outline-variant text-light-error hover:bg-light-error-container cursor-pointer"
                            aria-label="Hapus Matchday"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* SECTION 4: RIWAYAT KAS (CASH LEDGER CRUD) */}
            {activeSection === "riwayat" && (
              <section className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  <article className="bg-light-surface-container-low border border-light-primary rounded-lg p-gutter-lg">
                    <span className="font-label text-[12px] font-semibold text-light-primary uppercase">
                      Saldo Kas Tim
                    </span>
                    <p className="font-headline text-[24px] font-bold text-light-on-surface tabular-nums mt-1">
                      {formatRupiah(treasurySummary.balance)}
                    </p>
                  </article>
                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg">
                    <span className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase">
                      Total Pemasukan
                    </span>
                    <p className="font-headline text-[24px] font-bold text-success tabular-nums mt-1">
                      +{formatRupiah(treasurySummary.income)}
                    </p>
                  </article>
                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg">
                    <span className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase">
                      Total Pengeluaran
                    </span>
                    <p className="font-headline text-[24px] font-bold text-light-error tabular-nums mt-1">
                      -{formatRupiah(treasurySummary.expense)}
                    </p>
                  </article>
                </div>

                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                    Mutasi Pemasukan &amp; Pengeluaran
                  </h2>
                  <button
                    type="button"
                    onClick={openNewLedgerModal}
                    className="inline-flex items-center gap-1.5 bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-md py-gutter-sm rounded font-label text-[13px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Catat Mutasi Kas
                  </button>
                </div>

                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant overflow-hidden">
                  {ledger.length === 0 ? (
                    <div className="p-gutter-lg text-center text-[14px] text-light-on-surface-variant">
                      Belum ada mutasi kas.
                    </div>
                  ) : (
                    ledger.map((item) => {
                      const isIncome = item.type === "income";
                      return (
                        <div
                          key={item.id}
                          className="p-gutter-md flex items-center justify-between gap-gutter-md"
                        >
                          <div className="flex items-center gap-gutter-sm">
                            <span
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                isIncome
                                  ? "bg-success-container text-on-success-container"
                                  : "bg-light-error-container text-light-on-error-container"
                              }`}
                            >
                              {isIncome ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </span>
                            <div>
                              <p className="font-title text-[14px] font-semibold text-light-on-surface">
                                {item.title}
                              </p>
                              <p className="text-[12px] text-light-on-surface-variant">
                                {formatShortDate(item.transaction_date)}
                                {item.description
                                  ? ` • ${item.description}`
                                  : ""}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-gutter-sm">
                            <span
                              className={`font-title text-[14px] font-semibold tabular-nums ${
                                isIncome ? "text-success" : "text-light-error"
                              }`}
                            >
                              {isIncome ? "+" : "-"}
                              {formatRupiah(item.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => openEditLedgerModal(item)}
                              className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                              aria-label="Edit mutasi"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLedger(item)}
                              className="p-1.5 rounded border border-light-outline-variant text-light-error hover:bg-light-error-container cursor-pointer"
                              aria-label="Hapus mutasi"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            )}

            {/* SECTION 5: KELOLA GALERI (LENSA RAMBO CRUD + LAGU LATAR) */}
            {activeSection === "galeri" && (
              <section className="flex flex-col gap-gutter-lg">
                {/* Kartu Lagu Latar Lensa Rambo */}
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm">
                      <span className="w-9 h-9 rounded-lg bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                        <Music className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="font-headline text-[16px] font-bold text-light-on-surface">
                          Lagu Latar Lensa Rambo
                        </h2>
                        <p className="text-[12px] text-light-on-surface-variant">
                          {gallerySettings?.song_title
                            ? `Aktif: ${gallerySettings.song_title}`
                            : "Belum ada lagu khusus (menggunakan fallback /rambo-anthem.mp3 jika tersedia)"}
                        </p>
                      </div>
                    </div>

                    {gallerySettings?.audio_url && (
                      <button
                        type="button"
                        disabled={uploadingAudio}
                        onClick={handleDeleteAudioSettings}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant text-[12px] font-semibold text-light-error hover:bg-light-error-container cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus Lagu
                      </button>
                    )}
                  </div>

                  {gallerySettings?.audio_url && (
                    <audio
                      controls
                      src={gallerySettings.audio_url}
                      className="w-full h-10"
                    />
                  )}

                  <form
                    onSubmit={handleSaveAudioSettings}
                    className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm items-end pt-gutter-sm border-t border-light-outline-variant"
                  >
                    <div>
                      <label className="block font-label text-[12px] font-semibold mb-1">
                        Judul Lagu
                      </label>
                      <input
                        type="text"
                        value={songTitleInput}
                        onChange={(e) => setSongTitleInput(e.target.value)}
                        placeholder="Contoh: Anthem Rambo FC"
                        className="w-full px-3 py-2 border border-light-outline-variant rounded text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-[12px] font-semibold mb-1">
                        File Audio (MP3, maks 8MB)
                      </label>
                      <input
                        type="file"
                        accept="audio/mp3,audio/mpeg,audio/*"
                        onChange={(e) =>
                          setAudioFileInput(e.target.files?.[0] ?? null)
                        }
                        className="w-full text-[12px] file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-light-surface-container-low file:text-light-primary file:font-semibold"
                      />
                    </div>
                    <div>
                      <button
                        type="submit"
                        disabled={uploadingAudio}
                        className="w-full inline-flex items-center justify-center gap-1.5 bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 px-gutter-md py-2 rounded font-label text-[13px] font-semibold cursor-pointer"
                      >
                        <Music className="w-4 h-4" />
                        <span>
                          {uploadingAudio ? "Menyimpan..." : "Simpan Lagu Latar"}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <p className="text-[14px] text-light-on-surface-variant">
                    Unggah foto matchday, foto bersama skuad, dan momen seru
                    Rambo FC ({gallery.length} foto tersimpan).
                  </p>
                  <button
                    type="button"
                    onClick={openNewGalleryModal}
                    className="inline-flex items-center gap-1.5 bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-md py-gutter-sm rounded font-label text-[13px] font-semibold cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    Unggah Foto
                  </button>
                </div>

                {/* Search & Sort Galeri */}
                <div className="flex flex-col sm:flex-row gap-gutter-sm">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={gallerySearch}
                      onChange={(e) => setGallerySearch(e.target.value)}
                      placeholder="Cari judul atau caption foto..."
                      className="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </div>
                  <select
                    value={gallerySort}
                    onChange={(e) =>
                      setGallerySort(e.target.value as AdminGallerySort)
                    }
                    aria-label="Urutkan galeri"
                    className="sm:w-48 px-gutter-sm py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[13px] font-semibold text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                  >
                    <option value="newest">Urutkan: Terbaru</option>
                    <option value="title-asc">Judul (A–Z)</option>
                  </select>
                </div>

                {filteredGallery.length === 0 ? (
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm">
                    <span className="w-12 h-12 rounded-full bg-light-surface-container-low text-light-primary flex items-center justify-center">
                      <Camera className="w-5 h-5" />
                    </span>
                    <p className="font-title text-[14px] font-semibold text-light-on-surface">
                      {gallery.length === 0
                        ? "Belum Ada Foto di Galeri"
                        : "Foto Tidak Ditemukan"}
                    </p>
                    <p className="text-[12px] text-light-on-surface-variant max-w-xs">
                      {gallery.length === 0
                        ? 'Klik tombol "Unggah Foto" untuk menambahkan foto langsung dari HP atau laptop.'
                        : "Coba kata kunci pencarian lain."}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                    {filteredGallery.map((photo) => (
                      <article
                        key={photo.id}
                        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          <div className="relative aspect-[4/3] bg-light-surface-variant">
                            <img
                              src={photo.image_url}
                              alt={photo.title}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-light-on-surface/75 text-white text-[10px] font-semibold">
                              {GALLERY_CATEGORY_LABELS[photo.category] ??
                                photo.category}
                            </span>
                          </div>
                          <div className="p-gutter-md">
                            <h3 className="font-title text-[14px] font-semibold text-light-on-surface line-clamp-1">
                              {photo.title}
                            </h3>
                            {photo.caption && (
                              <p className="text-[12px] text-light-on-surface-variant mt-1 line-clamp-2">
                                {photo.caption}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="px-gutter-md py-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditGalleryModal(photo)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant text-[12px] font-semibold text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGallery(photo)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant text-[12px] font-semibold text-light-error hover:bg-light-error-container cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </main>
      </div>

      {/* Gallery Upload (Multi-Upload) / Edit Modal */}
      {galleryModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-on-surface/40">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[18px] font-bold">
                {galleryModal.editing
                  ? "Edit Info Foto Galeri"
                  : "Unggah Foto ke Lensa Rambo"}
              </h2>
              <button
                type="button"
                disabled={galleryModal.uploading}
                onClick={closeGalleryModal}
                className="p-1.5 rounded text-light-on-surface-variant cursor-pointer disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveGallery}
              className="flex flex-col gap-gutter-md"
            >
              {!galleryModal.editing && (
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Pilih Foto (Bisa pilih banyak sekaligus)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={galleryModal.uploading}
                    onChange={(e) => {
                      const selected = Array.from(e.target.files ?? []);
                      if (selected.length === 0) return;
                      const mapped = selected.map((file, idx) => ({
                        id: `${Date.now()}-${idx}-${file.name}`,
                        file,
                        previewUrl: URL.createObjectURL(file),
                      }));
                      setGalleryModal((prev) => ({
                        ...prev,
                        files: [...prev.files, ...mapped],
                      }));
                      e.target.value = "";
                    }}
                    className="w-full text-[13px] file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-light-surface-container-low file:text-light-primary file:font-semibold"
                  />
                </div>
              )}

              {!galleryModal.editing && galleryModal.files.length > 0 && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[12px] font-semibold text-light-primary">
                    <span>{galleryModal.files.length} foto dipilih</span>
                    {!galleryModal.uploading && (
                      <button
                        type="button"
                        onClick={() => {
                          revokeGalleryPreviews(galleryModal.files);
                          setGalleryModal((prev) => ({ ...prev, files: [] }));
                        }}
                        className="text-light-error hover:underline cursor-pointer"
                      >
                        Hapus semua
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto p-1 bg-light-surface-variant rounded-lg">
                    {galleryModal.files.map((item) => (
                      <div
                        key={item.id}
                        className="relative aspect-square rounded overflow-hidden border border-light-outline-variant bg-light-surface-container-lowest"
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="w-full h-full object-cover"
                        />
                        {!galleryModal.uploading && (
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(item.previewUrl);
                              setGalleryModal((prev) => ({
                                ...prev,
                                files: prev.files.filter(
                                  (f) => f.id !== item.id
                                ),
                              }));
                            }}
                            aria-label={`Batalkan ${item.file.name}`}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-light-error cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Kategori
                </label>
                <select
                  disabled={galleryModal.uploading}
                  value={galleryModal.category}
                  onChange={(e) => {
                    const nextCategory = e.target.value as GalleryCategory;
                    setGalleryModal((prev) => ({
                      ...prev,
                      category: nextCategory,
                      selectedPlayerId:
                        nextCategory === "player" ? prev.selectedPlayerId : "",
                    }));
                  }}
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                >
                  <option value="matchday">Aksi Lapangan (Matchday)</option>
                  <option value="squad">Foto Bersama (Squad)</option>
                  <option value="player">Foto Pemain (Player)</option>
                  <option value="fun">Momen Seru (Fun)</option>
                </select>
              </div>

              {galleryModal.category === "player" && (
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Pilih Pemain dari Daftar Skuad
                  </label>
                  <select
                    disabled={galleryModal.uploading}
                    value={galleryModal.selectedPlayerId}
                    onChange={(e) => {
                      const memberId = e.target.value;
                      const chosen = squad.find((m) => m.id === memberId);
                      setGalleryModal((prev) => ({
                        ...prev,
                        selectedPlayerId: memberId,
                        title: chosen
                          ? `${chosen.name} • ${formatJersey(chosen.jersey_number)} ${chosen.position}`
                          : prev.title,
                      }));
                    }}
                    className="w-full px-3 py-2 border border-light-primary/50 bg-light-surface-container-low rounded text-[14px] font-semibold text-light-on-surface"
                  >
                    <option value="">— Pilih nama pemain —</option>
                    {squad.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({formatJersey(m.jersey_number)} - {m.position})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  {galleryModal.editing
                    ? "Judul Foto"
                    : "Judul Dasar (Opsional — otomatis diberi nomor urut)"}
                </label>
                <input
                  type="text"
                  required={Boolean(galleryModal.editing)}
                  disabled={galleryModal.uploading}
                  value={galleryModal.title}
                  onChange={(e) =>
                    setGalleryModal((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  placeholder={
                    galleryModal.editing
                      ? "Contoh: Kemenangan Matchday #12"
                      : galleryModal.category === "player"
                        ? "Otomatis terisi saat memilih pemain di atas"
                        : "Contoh: Matchday #12 (kosongkan = pakai nama file)"
                  }
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                />
              </div>

              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Caption (Opsional)
                </label>
                <textarea
                  rows={2}
                  disabled={galleryModal.uploading}
                  value={galleryModal.caption}
                  onChange={(e) =>
                    setGalleryModal((prev) => ({
                      ...prev,
                      caption: e.target.value,
                    }))
                  }
                  placeholder="Cerita singkat untuk foto ini..."
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                />
              </div>

              {galleryModal.uploading && galleryModal.uploadProgress && (
                <div className="px-3 py-2 rounded bg-light-surface-container-low border border-light-primary/30 text-[12px] font-semibold text-light-primary">
                  {galleryModal.uploadProgress}
                </div>
              )}

              <div className="flex justify-end gap-gutter-sm pt-2">
                <button
                  type="button"
                  disabled={galleryModal.uploading}
                  onClick={closeGalleryModal}
                  className="px-4 py-2 rounded border border-light-outline-variant text-[13px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    galleryModal.uploading ||
                    (!galleryModal.editing && galleryModal.files.length === 0)
                  }
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 text-[13px] font-semibold cursor-pointer"
                >
                  {galleryModal.uploading
                    ? galleryModal.uploadProgress || "Mengunggah..."
                    : galleryModal.editing
                      ? "Simpan Perubahan"
                      : galleryModal.files.length > 1
                        ? `Unggah ${galleryModal.files.length} Foto`
                        : "Unggah Foto"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 bg-light-inverse-surface text-light-inverse-on-surface px-gutter-md py-gutter-sm rounded-lg shadow-lg text-[13px] font-semibold"
        >
          <Check className="w-4 h-4 text-success" />
          <span>{toast}</span>
        </div>
      )}

      {/* WhatsApp Export Modal */}
      {waModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-on-surface/40">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl w-full max-w-lg p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-md">
              <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                Export Rekap ke WhatsApp
              </h2>
              <button
                type="button"
                onClick={() => setWaModalOpen(false)}
                className="p-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              rows={12}
              readOnly
              value={waText}
              className="w-full p-gutter-md bg-light-surface-container-low border border-light-outline-variant rounded font-mono text-[12px] text-light-on-surface focus:outline-none"
            />
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(waText);
                  showToast("Teks disalin ke clipboard");
                }}
                className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-[13px] font-semibold hover:bg-light-surface-container-low cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                Salin Teks
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container text-[13px] font-semibold"
              >
                <ExternalLink className="w-4 h-4" />
                Kirim ke Grup WA
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Payment Cicil / Edit Modal */}
      {paymentModal.open && paymentModal.payment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-on-surface/40">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl w-full max-w-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                {paymentModal.mode === "cicil"
                  ? "Input Cicilan (+Cicil)"
                  : "Edit Pembayaran Pemain"}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setPaymentModal((prev) => ({ ...prev, open: false }))
                }
                className="p-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSavePayment}
              className="flex flex-col gap-gutter-md"
            >
              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Pemain
                </label>
                <input
                  type="text"
                  readOnly
                  value={paymentModal.payment.squad_members?.name ?? ""}
                  className="w-full px-3 py-2 bg-light-surface-container-low border border-light-outline-variant rounded text-[14px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Tagihan (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={paymentModal.due}
                    onChange={(e) =>
                      setPaymentModal((prev) => ({
                        ...prev,
                        due: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    {paymentModal.mode === "cicil"
                      ? "Tambah Bayar (Rp)"
                      : "Total Terbayar (Rp)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    required
                    value={paymentModal.amount}
                    onChange={(e) =>
                      setPaymentModal((prev) => ({
                        ...prev,
                        amount: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded font-mono text-[13px] focus:ring-2 focus:ring-light-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Metode Pembayaran
                </label>
                <select
                  value={paymentModal.method}
                  onChange={(e) =>
                    setPaymentModal((prev) => ({
                      ...prev,
                      method: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                >
                  <option value="QRIS">QRIS</option>
                  <option value="Transfer BCA">Transfer BCA</option>
                  <option value="Tunai">Tunai</option>
                </select>
              </div>

              <div className="flex justify-end gap-gutter-sm pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setPaymentModal((prev) => ({ ...prev, open: false }))
                  }
                  className="px-4 py-2 rounded border border-light-outline-variant text-[13px] font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container text-[13px] font-semibold cursor-pointer"
                >
                  Simpan Pembayaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Squad Modal */}
      {squadModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-on-surface/40">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl w-full max-w-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[18px] font-bold">
                {squadModal.editing ? "Edit Pemain" : "Tambah Pemain Baru"}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setSquadModal((prev) => ({ ...prev, open: false }))
                }
                className="p-1.5 rounded text-light-on-surface-variant cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveSquad}
              className="flex flex-col gap-gutter-md"
            >
              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={squadModal.name}
                  onChange={(e) =>
                    setSquadModal((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    No. Punggung
                  </label>
                  <input
                    type="number"
                    required
                    value={squadModal.jersey_number}
                    onChange={(e) =>
                      setSquadModal((prev) => ({
                        ...prev,
                        jersey_number: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Posisi
                  </label>
                  <select
                    value={squadModal.position}
                    onChange={(e) =>
                      setSquadModal((prev) => ({
                        ...prev,
                        position: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                  >
                    <option value="GK">GK</option>
                    <option value="Anchor">Anchor</option>
                    <option value="Flank">Flank</option>
                    <option value="Pivot">Pivot</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  No. WhatsApp (Opsional)
                </label>
                <input
                  type="text"
                  value={squadModal.phone}
                  onChange={(e) =>
                    setSquadModal((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  placeholder="0812..."
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                />
              </div>
              <div className="flex items-center gap-6">
                <label className="inline-flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    checked={squadModal.is_captain}
                    onChange={(e) =>
                      setSquadModal((prev) => ({
                        ...prev,
                        is_captain: e.target.checked,
                      }))
                    }
                  />
                  Kapten Tim
                </label>
                <label className="inline-flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    checked={squadModal.is_active}
                    onChange={(e) =>
                      setSquadModal((prev) => ({
                        ...prev,
                        is_active: e.target.checked,
                      }))
                    }
                  />
                  Aktif (Masuk Tagihan)
                </label>
              </div>
              <div className="flex justify-end gap-gutter-sm pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setSquadModal((prev) => ({ ...prev, open: false }))
                  }
                  className="px-4 py-2 rounded border border-light-outline-variant text-[13px] font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-semibold cursor-pointer"
                >
                  Simpan Pemain
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Matchday Modal */}
      {matchModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-on-surface/40">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl w-full max-w-lg p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[18px] font-bold">
                {matchModal.editing
                  ? "Edit Jadwal Matchday"
                  : "Buat Matchday Baru"}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setMatchModal((prev) => ({ ...prev, open: false }))
                }
                className="p-1.5 rounded text-light-on-surface-variant cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveMatch}
              className="flex flex-col gap-gutter-md"
            >
              <div className="grid grid-cols-3 gap-gutter-md">
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Matchday #
                  </label>
                  <input
                    type="number"
                    required
                    value={matchModal.match_number}
                    onChange={(e) =>
                      setMatchModal((prev) => ({
                        ...prev,
                        match_number: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded font-mono text-[13px]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Judul Pertandingan
                  </label>
                  <input
                    type="text"
                    required
                    value={matchModal.title}
                    onChange={(e) =>
                      setMatchModal((prev) => ({
                        ...prev,
                        title: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Tanggal &amp; Jam
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={matchModal.match_date}
                    onChange={(e) =>
                      setMatchModal((prev) => ({
                        ...prev,
                        match_date: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded text-[13px]"
                  />
                </div>
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Iuran / Pemain (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1000}
                    value={matchModal.fee_per_player}
                    onChange={(e) =>
                      setMatchModal((prev) => ({
                        ...prev,
                        fee_per_player: e.target.value,
                      }))
                    }
                    placeholder="Contoh: 35000"
                    className="w-full px-3 py-2 border border-light-outline-variant rounded font-mono text-[13px]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Lokasi Lapangan
                </label>
                <input
                  type="text"
                  required
                  value={matchModal.venue}
                  onChange={(e) =>
                    setMatchModal((prev) => ({
                      ...prev,
                      venue: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                />
              </div>
              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Status
                </label>
                <select
                  value={matchModal.status}
                  onChange={(e) =>
                    setMatchModal((prev) => ({
                      ...prev,
                      status: e.target.value as
                        | "booked"
                        | "scheduled"
                        | "completed",
                    }))
                  }
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                >
                  <option value="booked">Lap. Terpesan</option>
                  <option value="scheduled">Terjadwal</option>
                  <option value="completed">Selesai</option>
                </select>
              </div>
              {matchModal.editing ? (
                <p className="text-[12px] text-light-primary bg-light-surface-container-low px-3 py-2 rounded">
                  Mengubah nominal iuran akan otomatis memperbarui tagihan
                  seluruh pemain di matchday ini dan menghitung ulang status
                  Lunas / Kurang / Belum Bayar.
                </p>
              ) : (
                <p className="text-[12px] text-light-primary bg-light-surface-container-low px-3 py-2 rounded">
                  Otomatis membuat {activeSquad.length} tagihan pemain aktif
                  senilai{" "}
                  {formatRupiah(Number(matchModal.fee_per_player) || 50000)}{" "}
                  per pemain.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-2">
                <div>
                  {matchModal.editing && (
                    <button
                      type="button"
                      onClick={async () => {
                        const target = matchModal.editing;
                        if (!target) return;
                        setMatchModal((prev) => ({ ...prev, open: false }));
                        await handleDeleteMatch(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-error/30 bg-light-error-container text-light-on-error-container hover:bg-light-error hover:text-white text-[12px] font-semibold transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Matchday Ini
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() =>
                      setMatchModal((prev) => ({ ...prev, open: false }))
                    }
                    className="px-4 py-2 rounded border border-light-outline-variant text-[13px] font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-semibold cursor-pointer"
                  >
                    Simpan Matchday
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cash Ledger Modal */}
      {ledgerModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-on-surface/40">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl w-full max-w-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[18px] font-bold">
                {ledgerModal.editing ? "Edit Mutasi Kas" : "Catat Mutasi Kas"}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setLedgerModal((prev) => ({ ...prev, open: false }))
                }
                className="p-1.5 rounded text-light-on-surface-variant cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveLedger}
              className="flex flex-col gap-gutter-md"
            >
              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Tipe Transaksi
                  </label>
                  <select
                    value={ledgerModal.type}
                    onChange={(e) =>
                      setLedgerModal((prev) => ({
                        ...prev,
                        type: e.target.value as "income" | "expense",
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                  >
                    <option value="income">Pemasukan (+)</option>
                    <option value="expense">Pengeluaran (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[12px] font-semibold mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={ledgerModal.transaction_date}
                    onChange={(e) =>
                      setLedgerModal((prev) => ({
                        ...prev,
                        transaction_date: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-light-outline-variant rounded text-[13px]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Judul Transaksi
                </label>
                <input
                  type="text"
                  required
                  value={ledgerModal.title}
                  onChange={(e) =>
                    setLedgerModal((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  placeholder="Contoh: Sewa Lapangan Cilandak"
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                />
              </div>
              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  step={1000}
                  value={ledgerModal.amount}
                  onChange={(e) =>
                    setLedgerModal((prev) => ({
                      ...prev,
                      amount: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 border border-light-outline-variant rounded font-mono text-[13px]"
                />
              </div>
              <div>
                <label className="block font-label text-[12px] font-semibold mb-1">
                  Keterangan (Opsional)
                </label>
                <input
                  type="text"
                  value={ledgerModal.description}
                  onChange={(e) =>
                    setLedgerModal((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Matchday #12 • 2 Jam"
                  className="w-full px-3 py-2 border border-light-outline-variant rounded text-[14px]"
                />
              </div>
              <div className="flex justify-end gap-gutter-sm pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setLedgerModal((prev) => ({ ...prev, open: false }))
                  }
                  className="px-4 py-2 rounded border border-light-outline-variant text-[13px] font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-semibold cursor-pointer"
                >
                  Simpan Mutasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
