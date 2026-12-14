"use client";

import {
  type TouchEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Lock,
  MapPin,
  Music,
  QrCode,
  ReceiptText,
  RefreshCw,
  Search,
  Shield,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  playPopSound,
  playShutterSound,
  resumeAudioContext,
} from "@/lib/sound";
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
  TREASURER_INFO,
  formatJersey,
  formatMatchDate,
  formatRupiah,
  formatShortDate,
  getPaymentStatus,
} from "@/lib/types";

type PortalTab = "kas" | "jadwal" | "skuad" | "laporan" | "galeri";
const PORTAL_TABS: PortalTab[] = [
  "kas",
  "jadwal",
  "skuad",
  "laporan",
  "galeri",
];
type StatusFilter = "all" | PaymentStatus;
type GalleryFilter = "all" | GalleryCategory;
type KasSortOption =
  | "default"
  | "name-asc"
  | "name-desc"
  | "paid-desc"
  | "remaining-desc";
type SkuadSortOption = "jersey" | "name-asc" | "position";
type GallerySortOption = "newest" | "oldest" | "title-asc";

const GALLERY_CATEGORY_LABELS: Record<GalleryCategory, string> = {
  squad: "Foto Bersama",
  matchday: "Aksi Lapangan",
  player: "Foto Pemain",
  fun: "Momen Seru",
};

export default function PortalClient() {
  const [activeTab, setActiveTab] = useState<PortalTab>("kas");
  const [matches, setMatches] = useState<Matchday[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>("");
  const [payments, setPayments] = useState<PaymentWithMember[]>([]);
  const [squad, setSquad] = useState<SquadMember[]>([]);
  const [ledger, setLedger] = useState<CashLedgerEntry[]>([]);
  const [gallery, setGallery] = useState<GalleryPhoto[]>([]);
  const [gallerySettings, setGallerySettings] =
    useState<GallerySettings | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [kasSort, setKasSort] = useState<KasSortOption>("default");
  const [posFilter, setPosFilter] = useState<string>("all");
  const [skuadSearch, setSkuadSearch] = useState("");
  const [skuadSort, setSkuadSort] = useState<SkuadSortOption>("jersey");
  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>("all");
  const [gallerySearch, setGallerySearch] = useState("");
  const [gallerySort, setGallerySort] = useState<GallerySortOption>("newest");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [expandedCaptions, setExpandedCaptions] = useState<
    Record<string, boolean>
  >({});
  const [qrisModalOpen, setQrisModalOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [slideDirection, setSlideDirection] = useState<
    "right" | "left" | "none"
  >("none");
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    atTop: boolean;
  } | null>(null);
  const isPullingRef = useRef(false);

  const fetchAllData = useCallback(async (preferredMatchId?: string) => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    const [matchesRes, squadRes, ledgerRes, galleryRes, settingsRes] =
      await Promise.all([
        supabase
          .from("matches")
          .select("*")
          .order("match_number", { ascending: false }),
        supabase
          .from("squad_members")
          .select("*")
          .eq("is_active", true)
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
    setSquad((squadRes.data as SquadMember[] | null) ?? []);
    setLedger((ledgerRes.data as CashLedgerEntry[] | null) ?? []);
    setGallery((galleryRes.data as GalleryPhoto[] | null) ?? []);
    setGallerySettings((settingsRes.data as GallerySettings | null) ?? null);

    const activeId =
      preferredMatchId && loadedMatches.some((m) => m.id === preferredMatchId)
        ? preferredMatchId
        : loadedMatches[0]?.id ?? "";

    setSelectedMatchId((prev) => prev || activeId);

    const targetMatchId = preferredMatchId || activeId;
    if (targetMatchId) {
      const { data: payData } = await supabase
        .from("payments")
        .select("*, squad_members(*)")
        .eq("match_id", targetMatchId);
      setPayments((payData as PaymentWithMember[] | null) ?? []);
    } else {
      setPayments([]);
    }

    setLoading(false);
  }, []);

  const fetchPaymentsForMatch = useCallback(async (matchId: string) => {
    if (!supabase || !matchId) return;
    const { data } = await supabase
      .from("payments")
      .select("*, squad_members(*)")
      .eq("match_id", matchId);
    setPayments((data as PaymentWithMember[] | null) ?? []);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const load = async () => {
      if (!active) return;
      await fetchAllData();
    };
    void load();
    return () => {
      active = false;
    };
  }, [fetchAllData]);

  useEffect(() => {
    if (!supabase || !selectedMatchId) return;
    let active = true;
    const loadPayments = async () => {
      if (!active) return;
      await fetchPaymentsForMatch(selectedMatchId);
    };
    void loadPayments();
    return () => {
      active = false;
    };
  }, [selectedMatchId, fetchPaymentsForMatch]);

  // Supabase Realtime subscriptions for live updates
  useEffect(() => {
    if (!supabase) return;

    const channel = supabase
      .channel("rambo-fc-public-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => {
          if (selectedMatchId) {
            fetchPaymentsForMatch(selectedMatchId);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matches" },
        () => {
          fetchAllData(selectedMatchId);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "squad_members" },
        () => {
          fetchAllData(selectedMatchId);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cash_ledger" },
        () => {
          fetchAllData(selectedMatchId);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gallery_photos" },
        () => {
          fetchAllData(selectedMatchId);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gallery_settings" },
        () => {
          fetchAllData(selectedMatchId);
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [selectedMatchId, fetchAllData, fetchPaymentsForMatch]);

  const selectedMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) ?? matches[0] ?? null,
    [matches, selectedMatchId]
  );

  // Sort payments: Kurang -> Belum -> Lunas, then jersey number
  const sortedPayments = useMemo(() => {
    const order: Record<PaymentStatus, number> = {
      kurang: 0,
      belum: 1,
      lunas: 2,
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
      notLunas: kurang + belum,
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
      const matchesQuery = !q || name.includes(q) || pos.includes(q);
      return matchesStatus && matchesQuery;
    });

    const sorted = [...list];
    if (kasSort === "default") {
      sorted.sort(
        (a, b) =>
          (a.squad_members?.jersey_number ?? 99) -
          (b.squad_members?.jersey_number ?? 99)
      );
    } else if (kasSort === "name-asc") {
      sorted.sort((a, b) =>
        (a.squad_members?.name ?? "").localeCompare(
          b.squad_members?.name ?? "",
          "id"
        )
      );
    } else if (kasSort === "name-desc") {
      sorted.sort((a, b) =>
        (b.squad_members?.name ?? "").localeCompare(
          a.squad_members?.name ?? "",
          "id"
        )
      );
    } else if (kasSort === "paid-desc") {
      sorted.sort((a, b) => b.amount_paid - a.amount_paid);
    } else if (kasSort === "remaining-desc") {
      sorted.sort(
        (a, b) =>
          b.amount_due - b.amount_paid - (a.amount_due - a.amount_paid)
      );
    }
    return sorted;
  }, [sortedPayments, statusFilter, searchQuery, kasSort]);

  const filteredSquad = useMemo(() => {
    const q = skuadSearch.trim().toLowerCase();
    const list = squad.filter((m) => {
      const matchesPos =
        posFilter === "all" ||
        m.position.toLowerCase().includes(posFilter.toLowerCase());
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q);
      return matchesPos && matchesQuery;
    });

    const sorted = [...list];
    if (skuadSort === "jersey") {
      sorted.sort((a, b) => a.jersey_number - b.jersey_number);
    } else if (skuadSort === "name-asc") {
      sorted.sort((a, b) => a.name.localeCompare(b.name, "id"));
    } else if (skuadSort === "position") {
      sorted.sort(
        (a, b) =>
          a.position.localeCompare(b.position, "id") ||
          a.jersey_number - b.jersey_number
      );
    }
    return sorted;
  }, [squad, posFilter, skuadSearch, skuadSort]);

  const treasurySummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const entry of ledger) {
      if (entry.type === "income") income += entry.amount;
      else expense += entry.amount;
    }
    return {
      income,
      expense,
      balance: income - expense,
    };
  }, [ledger]);

  const filteredGallery = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    const list = gallery.filter((item) => {
      const matchesCat =
        galleryFilter === "all" || item.category === galleryFilter;
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.caption ?? "").toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });

    const sorted = [...list];
    if (gallerySort === "newest") {
      sorted.sort(
        (a, b) =>
          new Date(b.created_at ?? 0).getTime() -
          new Date(a.created_at ?? 0).getTime()
      );
    } else if (gallerySort === "oldest") {
      sorted.sort(
        (a, b) =>
          new Date(a.created_at ?? 0).getTime() -
          new Date(b.created_at ?? 0).getTime()
      );
    } else if (gallerySort === "title-asc") {
      sorted.sort((a, b) => a.title.localeCompare(b.title, "id"));
    }
    return sorted;
  }, [gallery, galleryFilter, gallerySearch, gallerySort]);

  const playerGalleryPhotos = useMemo(
    () => filteredGallery.filter((p) => p.category === "player"),
    [filteredGallery]
  );

  const momentGalleryPhotos = useMemo(
    () => filteredGallery.filter((p) => p.category !== "player"),
    [filteredGallery]
  );

  const orderedGallery = useMemo(
    () => [...playerGalleryPhotos, ...momentGalleryPhotos],
    [playerGalleryPhotos, momentGalleryPhotos]
  );

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIndex(null);
      } else if (e.key === "ArrowLeft") {
        if (soundEnabled) playPopSound();
        setLightboxIndex((prev) =>
          prev === null || orderedGallery.length === 0
            ? null
            : (prev - 1 + orderedGallery.length) % orderedGallery.length
        );
      } else if (e.key === "ArrowRight") {
        if (soundEnabled) playPopSound();
        setLightboxIndex((prev) =>
          prev === null || orderedGallery.length === 0
            ? null
            : (prev + 1) % orderedGallery.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, orderedGallery.length, soundEnabled]);

  const isMatchCashUsed = useMemo(() => {
    if (!selectedMatch) return false;
    if (selectedMatch.status === "completed") return true;
    return ledger.some(
      (entry) =>
        entry.type === "expense" && entry.match_id === selectedMatch.id
    );
  }, [selectedMatch, ledger]);

  const openLensaRamboWithAudio = () => {
    const prevIdx = PORTAL_TABS.indexOf(activeTab);
    const nextIdx = PORTAL_TABS.indexOf("galeri");
    setSlideDirection(
      nextIdx > prevIdx ? "right" : nextIdx < prevIdx ? "left" : "none"
    );
    setActiveTab("galeri");
    setSoundEnabled(true);
    void resumeAudioContext();
    playPopSound();
    if (audioRef.current) {
      audioRef.current.volume = 0.35;
      audioRef.current.play().catch(() => {
        // Abaikan secara halus jika file audio belum tersedia atau diblokir
      });
    }
  };

  const toggleCaption = (photoId: string) => {
    setExpandedCaptions((prev) => ({
      ...prev,
      [photoId]: !prev[photoId],
    }));
  };

  const handleToggleGallerySound = () => {
    if (!soundEnabled) {
      setSoundEnabled(true);
      void resumeAudioContext();
      playPopSound();
      if (audioRef.current) {
        audioRef.current.volume = 0.35;
        audioRef.current.play().catch(() => {
          // Abaikan secara halus jika file audio belum tersedia
        });
      }
    } else {
      audioRef.current?.pause();
      setSoundEnabled(false);
    }
  };

  const handleSelectTab = (tab: PortalTab) => {
    if (tab === activeTab) return;
    const prevIdx = PORTAL_TABS.indexOf(activeTab);
    const nextIdx = PORTAL_TABS.indexOf(tab);
    setSlideDirection(nextIdx > prevIdx ? "right" : "left");

    if (tab === "galeri") {
      setActiveTab("galeri");
      setSoundEnabled(true);
      void resumeAudioContext();
      playPopSound();
      if (audioRef.current) {
        audioRef.current.volume = 0.35;
        audioRef.current.play().catch(() => {});
      }
      return;
    }
    audioRef.current?.pause();
    setSoundEnabled(false);
    setActiveTab(tab);
  };

  const triggerPullRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await fetchAllData(selectedMatchId);
      setRefreshNotice("Data terbaru dimuat");
      setTimeout(() => {
        setRefreshNotice((prev) =>
          prev === "Data terbaru dimuat" ? null : prev
        );
      }, 2200);
    } finally {
      setIsRefreshing(false);
      setPullDistance(0);
    }
  };

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (lightboxIndex !== null || qrisModalOpen || isRefreshing) return;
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

  const handleTouchMove = (e: TouchEvent<HTMLElement>) => {
    if (
      !touchStartRef.current ||
      lightboxIndex !== null ||
      qrisModalOpen ||
      isRefreshing
    ) {
      return;
    }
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
      const damped = Math.min(105, Math.round(dy * 0.55));
      setPullDistance(damped);
    } else if (isPullingRef.current && dy <= 0) {
      isPullingRef.current = false;
      setPullDistance(0);
    }
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    if (!touchStartRef.current || lightboxIndex !== null || qrisModalOpen) {
      touchStartRef.current = null;
      isPullingRef.current = false;
      setPullDistance(0);
      return;
    }

    if (isPullingRef.current) {
      isPullingRef.current = false;
      touchStartRef.current = null;
      if (pullDistance >= 75) {
        void triggerPullRefresh();
      } else {
        setPullDistance(0);
      }
      return;
    }

    const touch = e.changedTouches[0];
    if (!touch) {
      touchStartRef.current = null;
      return;
    }
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) >= 65 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      const currentIdx = PORTAL_TABS.indexOf(activeTab);
      if (dx < 0 && currentIdx < PORTAL_TABS.length - 1) {
        handleSelectTab(PORTAL_TABS[currentIdx + 1]);
      } else if (dx > 0 && currentIdx > 0) {
        handleSelectTab(PORTAL_TABS[currentIdx - 1]);
      }
    }
  };

  const slideClass =
    slideDirection === "right"
      ? "animate-slide-in-right"
      : slideDirection === "left"
        ? "animate-slide-in-left"
        : "";

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface overflow-x-hidden">
      {/* Top Header */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-md sm:px-gutter-lg py-gutter-md">
        <div className="max-w-3xl mx-auto flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            {/* Rambo FC Crest & Title */}
            <div className="flex items-center gap-gutter-sm">
              <img
                src="/rambo-fc-logo.svg"
                alt="Logo Rambo FC"
                width={38}
                height={42}
                className="w-9 h-10 object-contain shrink-0"
              />
              <div className="flex items-center gap-2">
                <span className="font-headline text-[18px] font-bold leading-tight text-light-on-surface">
                  Rambo FC
                </span>
                {realtimeConnected && (
                  <span
                    title="Terhubung ke Supabase Realtime"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-semibold"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                    Live
                  </span>
                )}
              </div>
            </div>

            {/* Subtle Admin Login Link */}
            <Link
              href="/admin"
              className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant hover:text-light-primary font-label text-[12px] font-semibold transition-colors duration-120"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin Login</span>
            </Link>
          </div>

          {/* Matchday Selector Dropdown */}
          {matches.length > 0 && (
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="matchday-select" className="sr-only">
                Pilih Matchday
              </label>
              <select
                id="matchday-select"
                value={selectedMatchId}
                onChange={(e) => setSelectedMatchId(e.target.value)}
                aria-label="Pilih Matchday"
                className="w-full px-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] font-semibold text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus:border-light-primary"
              >
                {matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    Matchday #{m.match_number} — {formatMatchDate(m.match_date)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Desktop Segmented Navigation Tabs */}
          <nav
            aria-label="Navigasi portal desktop"
            className="hidden md:grid md:grid-cols-5 gap-gutter-xs p-gutter-xs bg-light-surface-variant rounded-lg"
          >
            {(
              [
                { id: "kas", label: "Kas & Iuran", icon: Wallet },
                { id: "jadwal", label: "Jadwal Matchday", icon: Calendar },
                {
                  id: "skuad",
                  label: `Daftar Skuad (${squad.length})`,
                  icon: Users,
                },
                { id: "laporan", label: "Transparansi Kas", icon: ReceiptText },
                { id: "galeri", label: "Lensa Rambo", icon: Camera },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded font-label text-[12px] font-semibold transition-colors duration-120 cursor-pointer ${
                    isActive
                      ? "bg-light-surface-container-lowest text-light-primary shadow-2xs"
                      : "text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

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
                    ? { transform: `rotate(${Math.min(pullDistance * 3, 270)}deg)` }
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

      {/* Brief Refresh Notice Toast */}
      {refreshNotice && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-inverse-surface text-light-inverse-on-surface shadow-lg text-[12px] font-semibold"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>{refreshNotice}</span>
        </div>
      )}

      {/* Main Content (Swipeable + Pull-to-Refresh on Mobile) */}
      <main
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex-1 px-gutter-md sm:px-gutter-lg pt-gutter-lg pb-24 md:pb-gutter-lg"
      >
        <div className="max-w-3xl mx-auto flex flex-col gap-gutter-lg">
          {!isSupabaseConfigured && (
            <div className="bg-warning-container border border-warning/30 text-on-warning-container rounded-lg p-gutter-md text-[14px]">
              <p className="font-semibold">Konfigurasi Supabase Belum Diisi</p>
              <p className="text-[12px] mt-1">
                Tambahkan <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> pada file{" "}
                <code>.env.local</code> lalu jalankan SQL schema di{" "}
                <code>supabase/schema.sql</code>.
              </p>
            </div>
          )}

          {loading ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl text-center text-light-on-surface-variant text-[14px]">
              Memuat data kas &amp; skuad Rambo FC...
            </div>
          ) : (
            <div key={activeTab} className={slideClass}>
              {/* TAB 1: KAS & IURAN */}
              {activeTab === "kas" && (
                <div className="flex flex-col gap-gutter-lg">
                  {/* Payment Info Banner (Clean & Minimal) */}
                  <section
                    aria-label="Informasi Pembayaran QRIS Bendahara"
                    className="bg-light-surface-container-low border border-light-primary rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-xs min-w-0">
                      <div className="flex items-center gap-gutter-xs text-light-primary">
                        <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="font-label text-[12px] font-semibold uppercase tracking-wider">
                          Info Transfer &amp; QRIS
                        </span>
                      </div>
                      <p className="font-title text-[16px] font-semibold text-light-on-surface">
                        {TREASURER_INFO.merchantName}
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant">
                        Scan QRIS (Semua Bank &amp; E-Wallet) · Sertakan nama di
                        catatan
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setQrisModalOpen(true)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-md py-gutter-sm rounded font-label text-[14px] font-semibold transition-all duration-200 active:scale-[0.98] cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
                    >
                      <QrCode className="w-4 h-4" aria-hidden="true" />
                      <span>Tampilkan QRIS</span>
                    </button>
                  </section>

                  {/* Banner Ajakan Lensa Rambo */}
                  <button
                    type="button"
                    onClick={openLensaRamboWithAudio}
                    className="group w-full text-left bg-gradient-to-r from-light-primary to-light-primary-container text-light-on-primary rounded-lg p-gutter-md flex items-center justify-between gap-gutter-sm sm:gap-gutter-md shadow-xs hover:shadow-md transition-all duration-200 active:scale-[0.98] cursor-pointer"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                        <Camera className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-[13px] sm:text-[14px] font-semibold leading-snug">
                          Lensa Rambo — Lihat Momen Pertandingan &amp; Foto Skuad
                          Terbaru
                        </span>
                        <span className="font-body text-[12px] text-white/80">
                          {gallery.length > 0
                            ? `${gallery.length} foto dokumentasi tim siap dilihat`
                            : "Galeri momen terbaik & aksi lapangan Rambo FC"}
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-light-primary font-label text-[11px] sm:text-[12px] font-bold shrink-0 group-hover:translate-x-0.5 transition-transform">
                      <span>Buka Galeri</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </button>

                  {/* 3 KPI Cards (or Status Kas Terpakai / Selesai) */}
                  {isMatchCashUsed ? (
                    <section
                      aria-label="Status Kas Matchday Selesai"
                      className="flex flex-col gap-gutter-sm"
                    >
                      <div className="bg-success-container/70 border border-success/30 rounded-lg p-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
                        <div className="flex items-center gap-gutter-sm">
                          <span className="w-9 h-9 rounded-full bg-success text-white flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                          </span>
                          <div className="flex flex-col">
                            <span className="font-title text-[14px] font-bold text-on-success-container">
                              Kas Matchday Ini Sudah Terpakai (Lunas)
                            </span>
                            <span className="font-body text-[12px] text-on-success-container/80">
                              Dana iuran telah disalurkan untuk sewa lapangan.
                              Saldo aktif direset hingga sesi tagihan baru
                              dibuka.
                            </span>
                          </div>
                        </div>
                        <span className="self-start sm:self-center px-3 py-1 rounded-full bg-success text-white font-label text-[11px] font-bold uppercase shrink-0">
                          Selesai
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm sm:gap-gutter-md items-stretch">
                        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-xs">
                          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                            Target Sesi
                          </span>
                          <p className="font-headline text-[22px] sm:text-[24px] font-bold leading-[30px] text-light-on-surface tabular-nums">
                            {formatRupiah(counts.target)}
                          </p>
                          <span className="font-body text-[12px] text-light-on-surface-variant">
                            {counts.all || squad.length} pemain
                          </span>
                        </article>

                        <article className="h-full sm:order-3 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-xs">
                          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                            Sisa Piutang
                          </span>
                          <p className="font-headline text-[22px] sm:text-[24px] font-bold leading-[30px] text-success tabular-nums">
                            {formatRupiah(counts.remaining)}
                          </p>
                          <span className="font-body text-[12px] text-light-on-surface-variant">
                            {counts.notLunas === 0
                              ? "Semua lunas"
                              : `${counts.notLunas} belum lunas`}
                          </span>
                        </article>

                        <article className="col-span-2 sm:col-span-1 sm:order-2 h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-xs">
                          <div className="flex items-center justify-between gap-gutter-xs">
                            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                              Saldo Aktif
                            </span>
                            <span className="font-mono text-[12px] font-semibold text-success">
                              Terpakai
                            </span>
                          </div>
                          <p className="font-headline text-[22px] sm:text-[24px] font-bold leading-[30px] text-light-on-surface tabular-nums">
                            Rp 0
                          </p>
                          <span className="font-body text-[12px] text-light-on-surface-variant">
                            Menunggu sesi tagihan berikutnya
                          </span>
                        </article>
                      </div>
                    </section>
                  ) : (
                    <section
                      aria-label="Ringkasan Kas Matchday"
                      className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm sm:gap-gutter-md items-stretch"
                    >
                      {/* KPI 1: Target */}
                      <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-xs">
                        <span className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                          Target
                        </span>
                        <p className="font-headline text-[22px] sm:text-[24px] font-bold leading-[30px] text-light-on-surface tabular-nums">
                          {formatRupiah(counts.target)}
                        </p>
                        <span className="font-body text-[12px] text-light-on-surface-variant">
                          {counts.all || squad.length} pemain
                        </span>
                      </article>

                      {/* KPI 3: Sisa Piutang */}
                      <article className="h-full sm:order-3 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-xs">
                        <span className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                          Sisa Piutang
                        </span>
                        <p className="font-headline text-[22px] sm:text-[24px] font-bold leading-[30px] text-warning tabular-nums">
                          {formatRupiah(counts.remaining)}
                        </p>
                        <span className="font-body text-[12px] text-light-on-surface-variant">
                          {counts.notLunas} belum lunas
                        </span>
                      </article>

                      {/* KPI 2: Terkumpul */}
                      <article className="col-span-2 sm:col-span-1 sm:order-2 h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-xs">
                        <div className="flex items-center justify-between gap-gutter-xs">
                          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant uppercase tracking-wider">
                            Terkumpul
                          </span>
                          <span className="font-mono text-[13px] font-medium text-success tabular-nums">
                            {counts.pct}%
                          </span>
                        </div>
                        <p className="font-headline text-[22px] sm:text-[24px] font-bold leading-[30px] text-success tabular-nums">
                          {formatRupiah(counts.totalPaid)}
                        </p>
                        <div
                          className="w-full h-2 bg-light-surface-container-high rounded-full overflow-hidden"
                          role="progressbar"
                          aria-valuenow={counts.pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label="Progres kas terkumpul"
                        >
                          <div
                            className="h-full bg-success rounded-full transition-all duration-220"
                            style={{ width: `${counts.pct}%` }}
                          />
                        </div>
                      </article>
                    </section>
                  )}

                  {/* Search & Filter Pills + Player List */}
                  <section
                    aria-label="Status Pembayaran Pemain"
                    className="flex flex-col gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex flex-col sm:flex-row gap-gutter-sm">
                        <div className="relative flex-1">
                          <Search
                            className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Cari nama pemain..."
                            aria-label="Cari nama pemain"
                            className="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus:border-light-primary"
                          />
                        </div>
                        <select
                          value={kasSort}
                          onChange={(e) =>
                            setKasSort(e.target.value as KasSortOption)
                          }
                          aria-label="Urutkan daftar iuran"
                          className="sm:w-56 px-gutter-sm py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[13px] font-semibold text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                        >
                          <option value="default">Urutkan: Nomor Punggung</option>
                          <option value="name-asc">Nama Pemain (A–Z)</option>
                          <option value="name-desc">Nama Pemain (Z–A)</option>
                          <option value="paid-desc">
                            Tagihan Terlunas (Terbesar)
                          </option>
                          <option value="remaining-desc">
                            Sisa Tagihan Terbanyak
                          </option>
                        </select>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-gutter-xs"
                        role="tablist"
                        aria-label="Filter status pembayaran"
                      >
                        {(
                          [
                            { id: "all", label: `Semua (${counts.all})`, dot: "" },
                            {
                              id: "lunas",
                              label: `Lunas (${counts.lunas})`,
                              dot: "bg-success",
                            },
                            {
                              id: "kurang",
                              label: `Kurang (${counts.kurang})`,
                              dot: "bg-warning",
                            },
                            {
                              id: "belum",
                              label: `Belum (${counts.belum})`,
                              dot: "bg-light-error",
                            },
                          ] as const
                        ).map((f) => {
                          const active = statusFilter === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setStatusFilter(f.id)}
                              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full font-label text-[12px] font-semibold transition-colors duration-120 cursor-pointer ${
                                active
                                  ? "bg-light-primary text-light-on-primary"
                                  : "bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low"
                              }`}
                            >
                              {f.dot && (
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    active ? "bg-white" : f.dot
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                              <span>{f.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Player List Container */}
                    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant overflow-hidden">
                      {filteredPayments.length === 0 ? (
                        <div className="p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm">
                          <span className="w-12 h-12 rounded-full bg-light-surface-container-low text-light-primary flex items-center justify-center">
                            <Wallet className="w-5 h-5" aria-hidden="true" />
                          </span>
                          <p className="font-title text-[14px] font-semibold text-light-on-surface">
                            {payments.length === 0
                              ? "Belum Ada Tagihan Matchday"
                              : "Pemain Tidak Ditemukan"}
                          </p>
                          <p className="font-body text-[12px] text-light-on-surface-variant max-w-xs">
                            {payments.length === 0
                              ? "Tagihan iuran akan muncul otomatis setelah bendahara membuat jadwal matchday."
                              : "Coba ubah kata kunci pencarian atau pilih filter status lainnya."}
                          </p>
                        </div>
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
                                  Math.round((p.amount_paid / p.amount_due) * 100)
                                )
                              : 100;
                          const diff = Math.max(0, p.amount_due - p.amount_paid);
                          const memberName = p.squad_members?.name ?? "Pemain";
                          const jersey = formatJersey(
                            p.squad_members?.jersey_number ?? 0
                          );

                          return (
                            <div
                              key={p.id}
                              className="p-gutter-md flex flex-col gap-gutter-sm"
                            >
                              <div className="flex items-center justify-between gap-gutter-sm">
                                <div className="flex items-center gap-gutter-sm">
                                  {p.squad_members?.avatar_url ? (
                                    <img
                                      src={p.squad_members.avatar_url}
                                      alt={memberName}
                                      className="w-9 h-9 rounded-full object-cover object-top border border-light-outline-variant shrink-0"
                                    />
                                  ) : (
                                    <span className="w-9 h-9 rounded-full bg-light-surface-container-low text-light-primary font-mono text-[13px] font-medium flex items-center justify-center shrink-0 tabular-nums">
                                      {jersey}
                                    </span>
                                  )}
                                  <div className="flex flex-col">
                                    <span className="font-title text-[14px] font-semibold text-light-on-surface">
                                      {memberName}
                                    </span>
                                    {p.squad_members?.position && (
                                      <span className="text-[11px] text-light-on-surface-variant">
                                        {p.squad_members.position}
                                        {p.payment_method
                                          ? ` · ${p.payment_method}`
                                          : ""}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {status === "lunas" && (
                                  <span
                                    role="status"
                                    className="inline-flex items-center gap-gutter-xs bg-success-container text-on-success-container px-gutter-sm py-gutter-xs rounded-full font-label text-[12px] font-semibold"
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-success" />
                                    Lunas
                                  </span>
                                )}
                                {status === "kurang" && (
                                  <span
                                    role="status"
                                    className="inline-flex items-center gap-gutter-xs bg-warning-container text-on-warning-container px-gutter-sm py-gutter-xs rounded-full font-label text-[12px] font-semibold"
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-warning" />
                                    Kurang
                                  </span>
                                )}
                                {status === "belum" && (
                                  <span
                                    role="status"
                                    className="inline-flex items-center gap-gutter-xs bg-light-error-container text-light-on-error-container px-gutter-sm py-gutter-xs rounded-full font-label text-[12px] font-semibold"
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-light-error" />
                                    Belum Bayar
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-gutter-md">
                                <span className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
                                  {formatRupiah(p.amount_paid)} /{" "}
                                  {formatRupiah(p.amount_due)}
                                </span>
                                <span
                                  className={`font-title text-[14px] font-semibold tabular-nums ${
                                    status === "lunas"
                                      ? "text-success"
                                      : status === "kurang"
                                        ? "text-warning"
                                        : "text-light-error"
                                  }`}
                                >
                                  {diff === 0 ? "Rp 0" : `-${formatRupiah(diff)}`}
                                </span>
                              </div>

                              <div className="w-full h-2 bg-light-surface-container-high rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-220 ${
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
                          );
                        })
                      )}
                    </div>
                  </section>
                </div>
              )}

              {/* TAB 2: JADWAL MATCHDAY */}
              {activeTab === "jadwal" && (
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                      Jadwal Matchday
                    </h2>
                    <span className="font-label text-[12px] font-semibold text-light-primary bg-light-surface-container-low px-gutter-sm py-gutter-xs rounded-full">
                      {matches.length} Jadwal
                    </span>
                  </div>

                  {/* Kartu Jadwal Rutin & Lokasi Kandang */}
                  <article className="bg-light-surface-container-low border border-light-primary rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-[12px] font-semibold text-light-primary uppercase tracking-wider">
                          Jadwal Rutin &amp; Lokasi Kandang
                        </span>
                        <h3 className="font-title text-[16px] font-bold text-light-on-surface">
                          Rambo FC Weekly Match
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-[11px] font-semibold shrink-0">
                        Rutin
                      </span>
                    </div>

                    <div className="flex flex-col gap-gutter-xs text-light-on-surface">
                      <div className="flex items-center gap-gutter-sm">
                        <Clock
                          className="w-4 h-4 text-light-primary shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-body text-[14px] font-semibold">
                          {ROUTINE_SCHEDULE.dayAndTime}
                        </span>
                      </div>
                      <div className="flex items-center gap-gutter-sm">
                        <MapPin
                          className="w-4 h-4 text-light-primary shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-body text-[14px] text-light-on-surface-variant">
                          {ROUTINE_SCHEDULE.venue}
                        </span>
                      </div>
                    </div>

                    <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                      <span className="font-body text-[12px] text-light-on-surface-variant">
                        Kumpul 15 menit sebelum kick-off
                      </span>
                      <a
                        href={ROUTINE_SCHEDULE.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-[12px] font-semibold transition-all duration-200 active:scale-[0.98] shrink-0"
                      >
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Buka di Google Maps</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </article>

                  {matches.length === 0 ? (
                    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm">
                      <span className="w-12 h-12 rounded-full bg-light-surface-container-low text-light-primary flex items-center justify-center">
                        <Calendar className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <p className="font-title text-[14px] font-semibold text-light-on-surface">
                        Belum Ada Jadwal Matchday
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant max-w-xs">
                        Jadwal pertandingan mendatang akan tampil di sini setelah ditambahkan oleh admin.
                      </p>
                    </div>
                  ) : (
                    matches.map((m, idx) => (
                      <article
                        key={m.id}
                        className={`bg-light-surface-container-lowest rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md border ${
                          idx === 0
                            ? "border-light-primary"
                            : "border-light-outline-variant"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-gutter-sm">
                          <div className="flex flex-col gap-gutter-xs">
                            <span
                              className={`font-label text-[12px] font-semibold uppercase tracking-wider ${
                                idx === 0
                                  ? "text-light-primary"
                                  : "text-light-on-surface-variant"
                              }`}
                            >
                              Matchday #{m.match_number}
                              {idx === 0 ? " • Terbaru" : ""}
                            </span>
                            <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                              {m.title}
                            </h3>
                          </div>

                          <span
                            className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full font-label text-[12px] font-semibold shrink-0 ${
                              m.status === "booked"
                                ? "bg-success-container text-on-success-container"
                                : m.status === "completed"
                                  ? "bg-light-surface-container text-light-primary"
                                  : "bg-light-surface-variant text-light-on-surface-variant"
                            }`}
                          >
                            {m.status === "booked" && (
                              <span className="w-1.5 h-1.5 rounded-full bg-success" />
                            )}
                            {m.status === "booked"
                              ? "Lap. Terpesan"
                              : m.status === "completed"
                                ? "Selesai"
                                : "Terjadwal"}
                          </span>
                        </div>

                        <div className="flex flex-col gap-gutter-xs text-light-on-surface-variant">
                          <div className="flex items-center gap-gutter-sm">
                            <Calendar
                              className="w-4 h-4 text-light-primary shrink-0"
                              aria-hidden="true"
                            />
                            <span className="font-body text-[14px] text-light-on-surface">
                              {formatMatchDate(m.match_date)}
                            </span>
                          </div>
                          <div className="flex items-center gap-gutter-sm">
                            <MapPin
                              className="w-4 h-4 text-light-primary shrink-0"
                              aria-hidden="true"
                            />
                            <span className="font-body text-[14px] text-light-on-surface-variant">
                              {m.venue}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                          <span className="font-label text-[12px] font-semibold text-light-on-surface">
                            Target Kas:{" "}
                            <strong className="text-light-primary tabular-nums">
                              {formatRupiah(m.target_amount)}
                            </strong>{" "}
                            <span className="text-light-on-surface-variant font-normal">
                              ({formatRupiah(m.fee_per_player)}/pemain)
                            </span>
                          </span>

                          <a
                            href={
                              m.maps_url ||
                              `https://maps.google.com/?q=${encodeURIComponent(m.venue)}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-primary border border-light-outline-variant hover:bg-light-surface-container font-label text-[12px] font-semibold transition-colors duration-120"
                          >
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Maps</span>
                          </a>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}

              {/* TAB 3: DAFTAR 19 SKUAD */}
              {activeTab === "skuad" && (
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                      Daftar Skuad Rambo FC
                    </h2>
                    <span className="font-label text-[12px] font-semibold text-light-primary bg-light-surface-container-low px-gutter-sm py-gutter-xs rounded-full tabular-nums">
                      {squad.length} Pemain
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-gutter-sm">
                    <div className="relative flex-1">
                      <Search
                        className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={skuadSearch}
                        onChange={(e) => setSkuadSearch(e.target.value)}
                        placeholder="Cari nama atau posisi (GK, Anchor, Flank, Pivot)..."
                        aria-label="Cari anggota skuad"
                        className="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus:border-light-primary"
                      />
                    </div>
                    <select
                      value={skuadSort}
                      onChange={(e) =>
                        setSkuadSort(e.target.value as SkuadSortOption)
                      }
                      aria-label="Urutkan daftar skuad"
                      className="sm:w-52 px-gutter-sm py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[13px] font-semibold text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                    >
                      <option value="jersey">Urutkan: Nomor Punggung</option>
                      <option value="name-asc">Nama (A–Z)</option>
                      <option value="position">Posisi</option>
                    </select>
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-gutter-xs"
                    role="tablist"
                    aria-label="Filter posisi skuad"
                  >
                    {["all", "GK", "Anchor", "Flank", "Pivot"].map((pos) => {
                      const active = posFilter === pos;
                      return (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => setPosFilter(pos)}
                          className={`px-gutter-md py-gutter-xs rounded-full font-label text-[12px] font-semibold transition-colors duration-120 cursor-pointer ${
                            active
                              ? "bg-light-primary text-light-on-primary"
                              : "bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low"
                          }`}
                        >
                          {pos === "all" ? "Semua" : pos}
                        </button>
                      );
                    })}
                  </div>

                  {filteredSquad.length === 0 ? (
                    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm">
                      <span className="w-12 h-12 rounded-full bg-light-surface-container-low text-light-primary flex items-center justify-center">
                        <Users className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <p className="font-title text-[14px] font-semibold text-light-on-surface">
                        {squad.length === 0
                          ? "Daftar Skuad Masih Kosong"
                          : "Tidak Ada Pemain di Posisi Ini"}
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant max-w-xs">
                        {squad.length === 0
                          ? "Data anggota skuad aktif akan otomatis muncul setelah didaftarkan oleh admin."
                          : "Pilih filter posisi lain untuk melihat anggota skuad Rambo FC."}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-gutter-sm sm:gap-gutter-md">
                      {filteredSquad.map((member) => {
                        const initials = member.name
                          .split(" ")
                          .slice(0, 2)
                          .map((w) => w[0] ?? "")
                          .join("")
                          .toUpperCase();
                        return (
                          <article
                            key={member.id}
                            className="group relative aspect-[3/4] rounded-xl overflow-hidden border border-light-outline-variant bg-[#09090B] shadow-xs hover:border-light-primary transition-all duration-150"
                          >
                            {member.avatar_url ? (
                              <img
                                src={member.avatar_url}
                                alt={member.name}
                                className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-[#18181B] via-[#2E1065] to-[#09090B] flex flex-col items-center justify-center relative overflow-hidden">
                                <span className="font-headline text-[72px] font-extrabold text-white/5 select-none leading-none tabular-nums">
                                  {member.jersey_number}
                                </span>
                                <span className="absolute w-16 h-16 rounded-full bg-white/10 border border-white/20 text-white font-headline text-[22px] font-bold flex items-center justify-center">
                                  {initials || "?"}
                                </span>
                              </div>
                            )}

                            {/* Top Badges: Nomor Punggung & Kapten */}
                            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1 pointer-events-none">
                              <span className="font-headline text-[22px] sm:text-[24px] font-extrabold text-white leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] tabular-nums">
                                {formatJersey(member.jersey_number)}
                              </span>
                              {member.is_captain && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-primary text-white text-[10px] font-bold uppercase shadow">
                                  <Shield className="w-2.5 h-2.5" />
                                  C
                                </span>
                              )}
                            </div>

                            {/* Bottom Dark Gradient Overlay: Nama & Posisi */}
                            <div className="absolute inset-x-0 bottom-0 pt-10 pb-3 px-3 bg-gradient-to-t from-black/90 via-black/35 to-transparent flex flex-col gap-1">
                              <span className="font-headline text-[14px] sm:text-[15px] font-bold text-white leading-tight line-clamp-1 drop-shadow">
                                {member.name}
                              </span>
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-block px-2 py-0.5 rounded-full bg-light-primary/90 text-white font-label text-[10px] font-semibold uppercase tracking-wide">
                                  {member.position}
                                </span>
                                <span className="w-2 h-2 rounded-full bg-emerald-400" title="Aktif" />
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: TRANSPARANSI KAS */}
              {activeTab === "laporan" && (
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                      Transparansi Kas Tim
                    </h2>
                    <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                      {ledger.length} Mutasi
                    </span>
                  </div>

                  {/* Treasury Balance Card */}
                  <article className="bg-light-surface-container-low border border-light-primary rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-[12px] font-semibold text-light-primary uppercase tracking-wider">
                          Saldo Kas Tim Saat Ini
                        </span>
                        <p className="font-headline text-[24px] sm:text-[32px] font-bold text-light-on-surface tabular-nums">
                          {formatRupiah(treasurySummary.balance)}
                        </p>
                      </div>
                      <span className="w-10 h-10 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                        <Wallet className="w-5 h-5" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-body text-[12px] text-light-on-surface-variant">
                          Total Pemasukan
                        </span>
                        <span className="font-title text-[14px] font-semibold text-success tabular-nums">
                          +{formatRupiah(treasurySummary.income)}
                        </span>
                      </div>
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-body text-[12px] text-light-on-surface-variant">
                          Total Pengeluaran
                        </span>
                        <span className="font-title text-[14px] font-semibold text-light-error tabular-nums">
                          -{formatRupiah(treasurySummary.expense)}
                        </span>
                      </div>
                    </div>
                  </article>

                  {/* Ledger List */}
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant overflow-hidden">
                    <div className="px-gutter-md py-gutter-sm bg-light-surface-container-low">
                      <span className="font-label text-[12px] font-semibold text-light-primary uppercase tracking-wider">
                        Mutasi Kas Terbaru
                      </span>
                    </div>

                    {ledger.length === 0 ? (
                      <div className="p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm">
                        <span className="w-12 h-12 rounded-full bg-light-surface-container-low text-light-primary flex items-center justify-center">
                          <ReceiptText className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <p className="font-title text-[14px] font-semibold text-light-on-surface">
                          Belum Ada Mutasi Kas
                        </p>
                        <p className="font-body text-[12px] text-light-on-surface-variant max-w-xs">
                          Catatan pemasukan iuran dan pengeluaran operasional tim akan tercatat transparan di sini.
                        </p>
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
                              <div className="flex flex-col">
                                <span className="font-title text-[14px] font-semibold text-light-on-surface">
                                  {item.title}
                                </span>
                                <span className="font-body text-[12px] text-light-on-surface-variant">
                                  {formatShortDate(item.transaction_date)}
                                  {item.description
                                    ? ` • ${item.description}`
                                    : ""}
                                </span>
                              </div>
                            </div>
                            <span
                              className={`font-title text-[14px] font-semibold tabular-nums shrink-0 ${
                                isIncome ? "text-success" : "text-light-error"
                              }`}
                            >
                              {isIncome ? "+" : "-"}
                              {formatRupiah(item.amount)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: LENSA RAMBO (GALERI TIM) */}
              {activeTab === "galeri" && (
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                      Lensa Rambo FC
                    </h2>
                    <span className="font-label text-[12px] font-semibold text-light-primary bg-light-surface-container-low px-gutter-sm py-gutter-xs rounded-full tabular-nums">
                      {gallery.length} Foto
                    </span>
                  </div>

                  {/* Search & Sort Galeri */}
                  <div className="flex flex-col sm:flex-row gap-gutter-sm">
                    <div className="relative flex-1">
                      <Search
                        className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={gallerySearch}
                        onChange={(e) => setGallerySearch(e.target.value)}
                        placeholder="Cari judul atau keterangan foto..."
                        aria-label="Cari foto galeri"
                        className="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[14px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus:border-light-primary"
                      />
                    </div>
                    <select
                      value={gallerySort}
                      onChange={(e) =>
                        setGallerySort(e.target.value as GallerySortOption)
                      }
                      aria-label="Urutkan galeri"
                      className="sm:w-48 px-gutter-sm py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant rounded text-[13px] font-semibold text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                    >
                      <option value="newest">Terbaru (Newest)</option>
                      <option value="oldest">Terlama (Oldest)</option>
                      <option value="title-asc">Judul (A–Z)</option>
                    </select>
                  </div>

                  {/* Filter Kategori Galeri & Kontrol Suara Lensa Rambo */}
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div
                      className="flex flex-wrap items-center gap-gutter-xs"
                      role="tablist"
                      aria-label="Filter kategori galeri"
                    >
                      {(
                        [
                          { id: "all", label: "Semua" },
                          { id: "matchday", label: "Aksi Lapangan" },
                          { id: "squad", label: "Foto Bersama" },
                          { id: "player", label: "Foto Pemain" },
                          { id: "fun", label: "Momen Seru" },
                        ] as const
                      ).map((cat) => {
                        const active = galleryFilter === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              if (soundEnabled) playPopSound();
                              setGalleryFilter(cat.id);
                            }}
                            className={`px-gutter-md py-gutter-xs rounded-full font-label text-[12px] font-semibold transition-colors duration-120 cursor-pointer ${
                              active
                                ? "bg-light-primary text-light-on-primary"
                                : "bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low"
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      {gallerySettings?.song_title && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant text-[11px] font-semibold text-light-primary max-w-[180px]">
                          <Music className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {gallerySettings.song_title}
                          </span>
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={handleToggleGallerySound}
                        aria-pressed={soundEnabled}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-label text-[12px] font-semibold transition-colors duration-120 cursor-pointer shrink-0 ${
                          soundEnabled
                            ? "bg-light-primary text-light-on-primary border-light-primary hover:bg-light-primary-container"
                            : "bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-low"
                        }`}
                      >
                        {soundEnabled ? (
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{soundEnabled ? "Suara On" : "Suara Off"}</span>
                      </button>
                    </div>
                  </div>

                  {filteredGallery.length === 0 ? (
                    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm">
                      <span className="w-12 h-12 rounded-full bg-light-surface-container-low text-light-primary flex items-center justify-center">
                        <Camera className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <p className="font-title text-[14px] font-semibold text-light-on-surface">
                        {gallery.length === 0
                          ? "Galeri Lensa Rambo Masih Kosong"
                          : "Belum Ada Foto di Kategori Ini"}
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant max-w-xs">
                        Momen kebersamaan dan aksi lapangan Rambo FC akan tampil
                        di sini setelah diunggah admin.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-gutter-lg">
                      {/* SEKSI ATAS: SKUAD & FOTO PEMAIN (PORTRAIT GRID) */}
                      {playerGalleryPhotos.length > 0 && (
                        <div className="flex flex-col gap-gutter-sm">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-1.5 h-5 rounded-full bg-light-primary" />
                              <h3 className="font-headline text-[15px] font-bold text-light-on-surface">
                                Skuad &amp; Foto Pemain
                              </h3>
                            </div>
                            <span className="font-mono text-[11px] font-semibold text-light-primary bg-light-surface-container-low px-2.5 py-0.5 rounded-full tabular-nums">
                              {playerGalleryPhotos.length} Foto
                            </span>
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 items-stretch">
                            {playerGalleryPhotos.map((photo, idx) => {
                              const [rawName, rawMeta] =
                                photo.title.split("•").map((s) => s.trim());
                              const isExpanded = Boolean(
                                expandedCaptions[photo.id]
                              );
                              const captionText = photo.caption?.trim() ?? "";
                              const isLongCaption =
                                captionText.length > 52 ||
                                captionText.includes("\n");

                              const handleOpenPhoto = () => {
                                if (soundEnabled) playShutterSound();
                                setLightboxIndex(idx);
                              };

                              return (
                                <article
                                  key={photo.id}
                                  className="group h-full flex flex-col bg-white border-2 border-slate-200 hover:border-purple-400 shadow-sm hover:shadow-md rounded-2xl overflow-hidden transition-all duration-200"
                                >
                                  <button
                                    type="button"
                                    onClick={handleOpenPhoto}
                                    className="relative aspect-[3/4] w-full bg-slate-100 overflow-hidden cursor-pointer block shrink-0"
                                  >
                                    <img
                                      src={photo.image_url}
                                      alt={photo.title}
                                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                                    />
                                    <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-light-primary/90 text-white text-[10px] font-bold shadow-xs">
                                      Foto Pemain
                                    </span>
                                  </button>

                                  <div className="flex-1 flex flex-col justify-between gap-2.5 p-3 border-t border-slate-200/80 bg-white">
                                    <button
                                      type="button"
                                      onClick={handleOpenPhoto}
                                      className="text-left flex flex-col gap-1.5 cursor-pointer"
                                    >
                                      <p className="font-headline text-[14px] font-extrabold text-slate-900 leading-snug">
                                        {rawName || photo.title}
                                      </p>
                                      {rawMeta && (
                                        <span className="self-start inline-flex items-center px-2.5 py-0.5 rounded-full bg-purple-600 text-white font-mono text-[10px] font-bold tracking-wide">
                                          {rawMeta}
                                        </span>
                                      )}
                                    </button>

                                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 text-xs text-slate-600 min-h-[3.25rem] flex flex-col justify-between gap-1">
                                      {captionText ? (
                                        <>
                                          <p
                                            className={
                                              isExpanded
                                                ? "leading-relaxed whitespace-pre-line"
                                                : "line-clamp-2 leading-relaxed"
                                            }
                                          >
                                            {captionText}
                                          </p>
                                          {isLongCaption && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                toggleCaption(photo.id);
                                              }}
                                              className="self-start text-[11px] font-bold text-purple-700 hover:text-purple-900 hover:underline cursor-pointer mt-0.5"
                                            >
                                              {isExpanded
                                                ? "Tutup"
                                                : "Selengkapnya..."}
                                            </button>
                                          )}
                                        </>
                                      ) : (
                                        <p className="text-[11px] text-slate-400 italic">
                                          Skuad Rambo FC
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* SEKSI BAWAH: MOMEN PERTANDINGAN & KEBERSAMAAN (LANDSCAPE GRID) */}
                      {momentGalleryPhotos.length > 0 && (
                        <div
                          className={`flex flex-col gap-gutter-sm ${
                            playerGalleryPhotos.length > 0
                              ? "pt-gutter-lg border-t border-light-outline-variant"
                              : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-1.5 h-5 rounded-full bg-light-primary" />
                              <h3 className="font-headline text-[15px] font-bold text-light-on-surface">
                                Momen Pertandingan &amp; Kebersamaan
                              </h3>
                            </div>
                            <span className="font-mono text-[11px] font-semibold text-light-primary bg-light-surface-container-low px-2.5 py-0.5 rounded-full tabular-nums">
                              {momentGalleryPhotos.length} Foto
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                            {momentGalleryPhotos.map((photo, idx) => {
                              const lightboxPos =
                                playerGalleryPhotos.length + idx;
                              const badgeStyle =
                                photo.category === "matchday"
                                  ? "bg-light-primary/10 text-light-primary border-light-primary/20"
                                  : photo.category === "squad"
                                    ? "bg-success-container text-on-success-container border-success/20"
                                    : "bg-warning-container text-on-warning-container border-warning/20";

                              return (
                                <button
                                  key={photo.id}
                                  type="button"
                                  onClick={() => {
                                    if (soundEnabled) playShutterSound();
                                    setLightboxIndex(lightboxPos);
                                  }}
                                  className="group text-left bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden hover:border-light-primary shadow-xs hover:shadow-md transition-all duration-200 active:scale-[0.98] cursor-pointer flex flex-col"
                                >
                                  <div className="relative aspect-[4/3] w-full bg-light-surface-variant overflow-hidden">
                                    <img
                                      src={photo.image_url}
                                      alt={photo.title}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                    />
                                  </div>

                                  <div className="p-3.5 flex flex-col gap-2">
                                    <div className="flex items-center justify-between gap-2">
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded-full border font-label text-[10px] font-bold uppercase tracking-wide ${badgeStyle}`}
                                      >
                                        {GALLERY_CATEGORY_LABELS[
                                          photo.category
                                        ] ?? photo.category}
                                      </span>
                                    </div>
                                    <p className="font-headline text-[14px] font-bold text-light-on-surface leading-snug">
                                      {photo.title}
                                    </p>
                                    {photo.caption && (
                                      <p className="bg-light-surface-container-low/80 border-l-2 border-light-primary/60 px-2.5 py-1.5 rounded-r font-body text-[12px] text-light-on-surface-variant leading-relaxed whitespace-pre-line">
                                        {photo.caption}
                                      </p>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* QRIS Pop-up Modal */}
      {qrisModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qris-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-on-surface/50"
          onClick={() => setQrisModalOpen(false)}
        >
          <div
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl w-full max-w-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col">
                <h2
                  id="qris-modal-title"
                  className="font-headline text-[18px] font-bold text-light-on-surface"
                >
                  QRIS Resmi Bendahara
                </h2>
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  {TREASURER_INFO.merchantName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrisModalOpen(false)}
                aria-label="Tutup modal QRIS"
                className="p-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-gutter-sm flex items-center justify-center">
              <img
                src="/qris-iqbal.jpg"
                alt="QRIS IQBAL DEV, Service"
                className="w-full max-h-[60vh] object-contain rounded"
              />
            </div>

            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setQrisModalOpen(false)}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-[13px] font-semibold text-light-on-surface hover:bg-light-surface-container-low transition-all duration-200 active:scale-[0.98] cursor-pointer"
              >
                Tutup
              </button>
              <a
                href="/qris-iqbal.jpg"
                download="QRIS-IQBAL-DEV-RamboFC.jpg"
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container text-[13px] font-semibold transition-all duration-200 active:scale-[0.98]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Simpan Gambar QRIS</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Foto Modal */}
      {lightboxIndex !== null && orderedGallery[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={orderedGallery[lightboxIndex].title}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-gutter-md bg-black/90"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Tutup lightbox"
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>

          <div
            className="relative w-full max-w-4xl flex flex-col items-center gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative w-full flex items-center justify-center">
              {orderedGallery.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playPopSound();
                    setLightboxIndex(
                      (lightboxIndex - 1 + orderedGallery.length) %
                        orderedGallery.length
                    );
                  }}
                  aria-label="Foto sebelumnya"
                  className="absolute left-2 z-10 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <img
                src={orderedGallery[lightboxIndex].image_url}
                alt={orderedGallery[lightboxIndex].title}
                className="max-h-[75vh] w-auto max-w-full object-contain rounded-lg"
              />

              {orderedGallery.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playPopSound();
                    setLightboxIndex(
                      (lightboxIndex + 1) % orderedGallery.length
                    );
                  }}
                  aria-label="Foto berikutnya"
                  className="absolute right-2 z-10 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            <div className="text-center text-white max-w-xl px-4">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-light-primary text-white text-[11px] font-semibold mb-1">
                {GALLERY_CATEGORY_LABELS[
                  orderedGallery[lightboxIndex].category
                ] ?? orderedGallery[lightboxIndex].category}
              </span>
              <h3 className="font-headline text-[18px] font-bold">
                {orderedGallery[lightboxIndex].title}
              </h3>
              {orderedGallery[lightboxIndex].caption && (
                <p className="font-body text-[13px] text-white/85 mt-1 whitespace-pre-line">
                  {orderedGallery[lightboxIndex].caption}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Elemen Audio Khusus Tab Lensa Rambo */}
      <audio
        ref={audioRef}
        src={gallerySettings?.audio_url || "/rambo-anthem.mp3"}
        loop
        preload="none"
      />

      {/* Mobile Pill-Shaped Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi portal mobile"
        className="md:hidden fixed bottom-4 left-3 right-3 z-40"
      >
        <div className="max-w-md mx-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-full p-gutter-xs shadow-md grid grid-cols-5 gap-1">
          {(
            [
              { id: "kas", label: "Kas", icon: Wallet },
              { id: "jadwal", label: "Jadwal", icon: Calendar },
              { id: "skuad", label: "Skuad", icon: Users },
              { id: "laporan", label: "Laporan", icon: ReceiptText },
              { id: "galeri", label: "Galeri", icon: Camera },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 py-gutter-xs px-1 rounded-full transition-colors duration-120 cursor-pointer ${
                  active
                    ? "bg-light-primary text-light-on-primary"
                    : "text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-[10px] font-semibold">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
