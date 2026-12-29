"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  Check,
  BarChart3,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  Trees,
  Wrench,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Filter,
  FolderPlus,
  GripVertical,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Video,
  Users,
  X,
  Zap,
} from "lucide-react";
import { mapAydinlatmaRows, MappedAydinlatmaRow, parseExcelOrCsvFile, ParsedExcelSheet } from "@/lib/excelParser";
import { exportRowsToXlsx } from "@/lib/excelExport";
import IslemGecmisiTab from "@/components/IslemGecmisiTab";
import CopKutusuTab from "@/components/CopKutusuTab";
import IlceKarnesiView from "@/components/IlceKarnesiView";
import RaporOnizlemeModal, { RaporPreviewData } from "@/components/RaporOnizlemeModal";
import loginBg from "@/assets/login-bg.jpg";

type Ilce = { id: number; ad: string };
type SecenekRow = { id: number; kategori: string; deger: string; sira: number };
type DinamikModul = { id: number; modul_kodu: string; ad: string; aciklama: string | null; sira: number };
type DinamikAlan = {
  id: number;
  modul_kodu: string;
  alan_kodu: string;
  alan_adi: string;
  alan_tipi: "text" | "number" | "date" | "select";
  secenekler: string[];
  sira: number;
};
type DinamikKayit = {
  id: number;
  modul_kodu: string;
  ilce_id: number | null;
  ilce: string | null;
  veriler: Record<string, string>;
  olusturma_tarihi?: string;
  guncelleme_tarihi?: string;
};

const LISTE_KATEGORILERI = [
  { id: "CRM_SUREC", label: "CRM Süreçleri" },
  { id: "CRM_DURUM", label: "CRM Durumları" },
  { id: "AYDINLATMA_DURUM", label: "Aydınlatma Durumları" },
  { id: "HUCRE_TIPI", label: "Arızalı Hücre Tipleri" },
  { id: "HUCRE_DURUM", label: "Arızalı Hücre Durumları" },
];

const SABIT_MODULLER = [
  { id: "crm", label: "CRM Süreçleri" },
  { id: "aydinlatma", label: "Bekleyen Aydınlatmalar" },
  { id: "hucreler", label: "Arızalı Hücreler" },
];

type SessionUser = {
  id: string;
  ad_soyad: string;
  eposta: string;
  rol: "admin" | "operator" | "izleyici";
  sorumlu_ilce_id: number | null;
  sorumlu_ilce_ad: string | null;
  aktif: boolean;
};

type AdminUserRow = SessionUser & { olusturma_tarihi: string };

type AydinlatmaRow = {
  id: number;
  is_emri_no: string;
  ilce: string;
  ilce_id: number;
  adres: string | null;
  bekleme_suresi_gun: number;
  durum: string;
  aciklama: string | null;
  ek_alanlar?: Record<string, string>;
  olusturma_tarihi?: string;
  guncelleme_tarihi?: string;
};

type HucreRow = {
  id: number;
  sira_no: number | null;
  ilce: string;
  ilce_id: number;
  trafo_id: string;
  trafo_adi: string;
  hucre_tipi: string;
  durum: string;
  aciklama: string | null;
  ek_alanlar?: Record<string, string>;
  olusturma_tarihi?: string;
  guncelleme_tarihi?: string;
};

type CrmRow = {
  id: number;
  talep_no: string;
  ilce: string;
  ilce_id: number;
  mahalle: string | null;
  trafo_adi: string | null;
  talep_tarihi: string | null;
  surec: string;
  durum: string;
  aciklama: string | null;
  ek_alanlar?: Record<string, string>;
  olusturma_tarihi?: string;
  guncelleme_tarihi?: string;
};

type GtPerson = { ok: number; nok: number; name: string; business: string; suitable: number; unsuitable: number };
type GtBusiness = { ok: number; nok: number; name: string; suitable: number; unsuitable: number };
type GtDetail = { date: string; note: string; person: string; business: string; workOrder: string };
type GtPayload = {
  id?: string;
  week?: number;
  year?: number;
  label?: string;
  range?: string;
  totals?: { ok: number; nok: number; total: number; suitable: number; unsuitable: number };
  businesses?: GtBusiness[];
  people?: GtPerson[];
  badDetails?: GtDetail[];
  nokDetails?: GtDetail[];
};
type GoruntuluTeyitHafta = {
  id: number;
  week_id: string;
  yil: number;
  hafta: number;
  etiket: string;
  tarih_araligi: string | null;
  hedef_eslesme: number;
  hedef_uygunluk: number;
  payload: GtPayload;
};

const SUREC_SECENEKLERI = ["GÜÇ ARTIŞI", "İLAVE TRAFO", "AG KOL İLAVE", "AG KOL KAPASİTE ARTIŞI", "EMNİYET MESAFESİ"];
const AYDINLATMA_DURUMLAR = ["BEKLEMEDE", "EKİP YÖNLENDİRİLDİ", "TAMAMLANDI", "İPTAL"];
const HUCRE_DURUMLAR = ["ARIZALI", "PARÇA BEKLİYOR", "ONARIMDA", "GİDERİLDİ"];
const HUCRE_TIPLERI = [
  "GİRİŞ HÜCRESİ",
  "ÇIKIŞ HÜCRESİ",
  "TRAFO KORUMA HÜCRESİ",
  "ÖLÇÜ HÜCRESİ",
  "KUPLAJ HÜCRESİ",
  "GERİLİM TRAFOSU HÜCRESİ",
  "DİĞER",
];
const CRM_DURUMLAR = ["AÇIK", "İNCELEMEDE", "ONAYLANDI", "TAMAMLANDI", "İPTAL"];

function parseSayiDegeri(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const s = String(raw).trim();
  if (!s) return null;
  // Tarih formatlarını sayı sanma (ör. 16.12.2026)
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(s)) return null;
  // Bilimsel gösterim (ör. 2.55E-2, 1,71E-4)
  if (/^[+-]?\d+(?:[.,]\d+)?[eE][+-]?\d+$/.test(s)) {
    const n = Number(s.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  // Türkçe binlik + ondalık (ör. 1.579,33)
  if (/^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/.test(s)) {
    const n = Number(s.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  // Tek virgüllü ondalık (ör. 0,0255)
  if (/^[+-]?\d+,\d+$/.test(s)) {
    const n = Number(s.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  // İngilizce ondalık veya tam sayı (ör. 0.231179942, 459.47, 635)
  if (/^[+-]?\d+(?:\.\d+)?$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function isSayisalSutun(rawValues: unknown[]): boolean {
  let dolu = 0;
  let sayisal = 0;
  for (const rv of rawValues) {
    const s = String(rv ?? "").trim();
    if (!s) continue;
    dolu++;
    if (parseSayiDegeri(s) !== null) sayisal++;
  }
  return dolu > 0 && sayisal / dolu >= 0.8;
}

function formatSayiHucre(raw: unknown): string {
  if (raw === null || raw === undefined) return "-";
  const s = String(raw).trim();
  if (!s) return "-";
  // ISO tarih (YYYY-MM-DD veya YYYY-MM-DDTHH:mm...) -> Türkçe GG.AA.YYYY formatı
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}.*)?$/);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  // Sadece bilimsel gösterim (ör. 2.55E-2) veya 3+ ondalıklı ham Excel float sayılarını biçimlendir
  const isSci = /^[+-]?\d+(?:[.,]\d+)?[eE][+-]?\d+$/.test(s);
  const isLongFloat = /^[+-]?\d+[.,]\d{3,}$/.test(s);
  if (!isSci && !isLongFloat) return s;
  const n = Number(s.replace(",", "."));
  if (!Number.isFinite(n)) return s;
  const abs = Math.abs(n);
  if (abs === 0) return "0";
  let maxDecimals = 2;
  if (abs < 0.001) maxDecimals = 6;
  else if (abs < 1) maxDecimals = 4;
  return n.toLocaleString("tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

function parseTrDateNum(d: string | null | undefined): number {
  if (!d) return 0;
  const trimmed = d.trim();
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(trimmed)) {
    const [gun, ay, yil] = trimmed.split(".");
    return Number(`${yil}${ay}${gun}`);
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return Number(trimmed.slice(0, 10).replace(/-/g, ""));
  }
  return 0;
}

function durumRenkSinifi(durum: string): string {
  const d = (durum || "").trim().toLocaleUpperCase("tr-TR");
  if (d === "TAMAMLANDI" || d === "GİDERİLDİ" || d === "YAPILDI" || d === "VAR" || d === "EVET") {
    return "bg-emerald-100 text-emerald-800 border-emerald-300";
  }
  if (d === "ONAYLANDI") return "bg-teal-100 text-teal-800 border-teal-300";
  if (d === "İNCELEMEDE" || d === "ONARIMDA" || d === "EKİP YÖNLENDİRİLDİ") return "bg-amber-100 text-amber-800 border-amber-300";
  if (d === "BEKLEMEDE" || d === "PARÇA BEKLİYOR") return "bg-orange-100 text-orange-800 border-orange-300";
  if (d === "AÇIK") return "bg-sky-100 text-sky-800 border-sky-300";
  if (d === "İPTAL" || d === "ARIZALI" || d === "YAPILMADI" || d === "YOK" || d === "HAYIR") {
    return "bg-rose-100 text-rose-800 border-rose-300";
  }
  return "bg-slate-100 text-slate-800 border-slate-300";
}

function surecRenkSinifi(surec: string): string {
  const s = (surec || "").trim().toLocaleUpperCase("tr-TR");
  if (s === "GÜÇ ARTIŞI") return "bg-blue-100 text-blue-800 border-blue-300";
  if (s === "İLAVE TRAFO") return "bg-purple-100 text-purple-800 border-purple-300";
  if (s.startsWith("AG KOL")) return "bg-cyan-100 text-cyan-800 border-cyan-300";
  if (s === "EMNİYET MESAFESİ") return "bg-amber-100 text-amber-800 border-amber-300";
  return "bg-indigo-50 text-indigo-800 border-indigo-200";
}

function extractYear(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const mIso = s.match(/^(\d{4})[-/.]/);
  if (mIso) {
    const y = Number(mIso[1]);
    if (y >= 2000 && y <= 2100) return String(y);
  }
  const mTr = s.match(/\b(\d{4})\b/);
  if (mTr) {
    const y = Number(mTr[1]);
    if (y >= 2000 && y <= 2100) return String(y);
  }
  return null;
}

function isMahalleAlani(a: { alan_kodu?: string; alan_adi?: string }): boolean {
  const kod = String(a.alan_kodu || "").toLocaleLowerCase("tr-TR");
  const ad = String(a.alan_adi || "").toLocaleLowerCase("tr-TR");
  return kod.includes("mahalle") || kod.includes("koy") || ad.includes("mahalle") || ad.includes("köy") || ad.includes("koy");
}

function isSokakAlani(a: { alan_kodu?: string; alan_adi?: string }): boolean {
  const kod = String(a.alan_kodu || "").toLocaleLowerCase("tr-TR");
  const ad = String(a.alan_adi || "").toLocaleLowerCase("tr-TR");
  return kod.includes("sokak") || kod.includes("cadde") || kod.includes("bulvar") || ad.includes("sokak") || ad.includes("cadde") || ad.includes("bulvar");
}

export default function PortalApp() {
  const [oturumKontrol, setOturumKontrol] = useState(true);
  const [kullanici, setKullanici] = useState<SessionUser | null>(null);

  const [loginEposta, setLoginEposta] = useState("");
  const [loginSifre, setLoginSifre] = useState("");
  const [loginHata, setLoginHata] = useState<string | null>(null);
  const [girisYapiliyor, setGirisYapiliyor] = useState(false);
  const [sifreGoster, setSifreGoster] = useState(false);

  const [aktifGorunum, setAktifGorunum] = useState<string>("genel");
  const [mobilMenuAcik, setMobilMenuAcik] = useState(false);

  const [ilceler, setIlceler] = useState<Ilce[]>([]);
  const [aydinlatmalar, setAydinlatmalar] = useState<AydinlatmaRow[]>([]);
  const [hucreler, setHucreler] = useState<HucreRow[]>([]);
  const [crmler, setCrmler] = useState<CrmRow[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [secenekler, setSecenekler] = useState<SecenekRow[]>([]);
  const [dinamikModuller, setDinamikModuller] = useState<DinamikModul[]>([]);
  const [dinamikAlanlar, setDinamikAlanlar] = useState<DinamikAlan[]>([]);
  const [dinamikKayitlar, setDinamikKayitlar] = useState<DinamikKayit[]>([]);
  const [dinamikKayitSayilari, setDinamikKayitSayilari] = useState<Record<string, number>>({});
  const [modulArama, setModulArama] = useState("");
  const [goruntuluTeyitler, setGoruntuluTeyitler] = useState<GoruntuluTeyitHafta[]>([]);
  const [seciliGtHafta, setSeciliGtHafta] = useState<string>("");
  const [gtAltSekme, setGtAltSekme] = useState<"ilce" | "personel" | "detay">("ilce");
  const [gtSyncYukleniyor, setGtSyncYukleniyor] = useState(false);
  const [gtSyncMesaj, setGtSyncMesaj] = useState<string | null>(null);
  const [gtIlceSirala, setGtIlceSirala] = useState<{
    alan: "name" | "total" | "ok" | "nok" | "eslesme" | "suitable" | "unsuitable" | "uygunluk";
    yon: "asc" | "desc";
  }>({ alan: "uygunluk", yon: "desc" });
  const [gtPersonelSirala, setGtPersonelSirala] = useState<{
    alan: "name" | "business" | "ok" | "nok" | "suitable" | "unsuitable";
    yon: "asc" | "desc";
  }>({ alan: "nok", yon: "desc" });

  const [adminAltSekme, setAdminAltSekme] = useState<"listeler" | "tasarimci" | "loglar" | "cop">("listeler");
  const [adminAktiviteLoglar, setAdminAktiviteLoglar] = useState<Array<{ kullanici_id?: number | string | null; kullanici_ad?: string | null; kullanici_eposta?: string | null; islem_turu?: string | null; created_at?: string | null; tarih?: string | null }>>([]);
  const [adminAktiviteYukleniyor, setAdminAktiviteYukleniyor] = useState(false);
  const [kopyaBildirim, setKopyaBildirim] = useState<string | null>(null);
  const [uzunHucre, setUzunHucre] = useState<{ baslik: string; metin: string } | null>(null);
  const [formKirli, setFormKirli] = useState(false);
  const formKirliRef = useRef(false);
  const [geriAlBildirim, setGeriAlBildirim] = useState<{ etiket: string; endpoint: string; payload: Record<string, unknown> } | null>(null);
  const [geriAlYukleniyor, setGeriAlYukleniyor] = useState(false);
  const [sadeceCiftKayit, setSadeceCiftKayit] = useState(false);
  const [menuDar, setMenuDar] = useState(false);
  const [menuTooltip, setMenuTooltip] = useState<{ label: string; badge?: number; top: number; left: number } | null>(null);
  const [yukariButonGoster, setYukariButonGoster] = useState(false);
  const [sonModuller, setSonModuller] = useState<string[]>([]);
  const [sonYenileme, setSonYenileme] = useState<string>("");
  const [modulSiralama, setModulSiralama] = useState<"varsayilan" | "adet_desc" | "ad_asc">("varsayilan");
  const [sadeceKayitOlanlar, setSadeceKayitOlanlar] = useState(false);
  const [grafikModLimit, setGrafikModLimit] = useState<"top10" | "tumu">("top10");
  const [grafikIlceLimit, setGrafikIlceLimit] = useState<"top6" | "tumu">("tumu");
  const [kullaniciGizliSutunlar, setKullaniciGizliSutunlar] = useState<Record<string, string[]>>({});
  const [sutunMenuAcik, setSutunMenuAcik] = useState<string | null>(null);
  const [kisayolModalAcik, setKisayolModalAcik] = useState(false);
  const [cevrimici, setCevrimici] = useState(true);
  const [hucreKopyaBtn, setHucreKopyaBtn] = useState<{
    top: number;
    left: number;
    text: string;
  } | null>(null);
  const [hucreKopyalandi, setHucreKopyalandi] = useState(false);
  const hucreKopyaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [topluOnay, setTopluOnay] = useState<{
    tip: "sil" | "guncelle";
    endpoint: string;
    payload?: Record<string, unknown>;
    ozet: string;
    adet: number;
    ilceler: Array<[string, number]>;
  } | null>(null);
  const kaydetVeYeniRef = useRef(false);
  const [koyuMod, setKoyuMod] = useState(false);
  const [profilMenuAcik, setProfilMenuAcik] = useState(false);
  const [seciliIds, setSeciliIds] = useState<number[]>([]);
  const [topluDurum, setTopluDurum] = useState("");
  const [topluAlanKod, setTopluAlanKod] = useState("");
  const [topluIslemYukleniyor, setTopluIslemYukleniyor] = useState(false);
  const [seciliKategori, setSeciliKategori] = useState("HUCRE_TIPI");
  const [yeniSecenek, setYeniSecenek] = useState("");

  // Tasarımcı state
  const [yeniModulAd, setYeniModulAd] = useState("");
  const [yeniModulAciklama, setYeniModulAciklama] = useState("");
  const [tasarimModul, setTasarimModul] = useState("hucreler");
  const [yeniAlanAd, setYeniAlanAd] = useState("");
  const [yeniAlanTip, setYeniAlanTip] = useState<"text" | "number" | "date" | "select">("select");
  const [yeniAlanSecenekler, setYeniAlanSecenekler] = useState("");
  const [duzenlenenAlanId, setDuzenlenenAlanId] = useState<number | null>(null);
  const [suruklenenSabit, setSuruklenenSabit] = useState<string | null>(null);
  const [suruklenenBirlesik, setSuruklenenBirlesik] = useState<string | null>(null);
  const [hedefBirlesik, setHedefBirlesik] = useState<string | null>(null);
  const [suruklenenModul, setSuruklenenModul] = useState<string | null>(null);
  const [hedefModul, setHedefModul] = useState<string | null>(null);
  const [hedefSabit, setHedefSabit] = useState<string | null>(null);
  const [suruklenenOzel, setSuruklenenOzel] = useState<number | null>(null);
  const [hedefOzel, setHedefOzel] = useState<number | null>(null);

  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [arama, setArama] = useState("");
  const [komutAcik, setKomutAcik] = useState(false);
  const [komutArama, setKomutArama] = useState("");
  const [detayHedef, setDetayHedef] = useState<{ modul: string; id: number } | null>(null);
  const [detayKopyalandi, setDetayKopyalandi] = useState(false);
  const [acikIslemMenu, setAcikIslemMenu] = useState<{
    key: string;
    top: number;
    left: number;
    modul: string;
    id: number;
    row: Record<string, unknown>;
    endpoint: string;
    etiket?: string;
  } | null>(null);
  const [raporOnizleme, setRaporOnizleme] = useState<{ data: RaporPreviewData; mod: "pdf" | "excel"; sadeceSecili: boolean } | null>(null);
  const [ilceFiltre, setIlceFiltre] = useState("TÜMÜ");
  const [yilFiltre, setYilFiltre] = useState("TÜMÜ");
  const [surecFiltre, setSurecFiltre] = useState("TÜMÜ");
  const [crmSirala, setCrmSirala] = useState<
    "tarih_desc" | "tarih_asc" | "ilce_asc" | "surec_asc" | "durum_asc" | "talep_asc" | "talep_desc"
  >("tarih_desc");
  const [aydDurumFiltre, setAydDurumFiltre] = useState("TÜMÜ");
  const [aydSirala, setAydSirala] = useState<
    "bekleme_desc" | "bekleme_asc" | "is_emri_asc" | "is_emri_desc" | "ilce_asc" | "durum_asc"
  >("bekleme_desc");
  const [hucreDurumFiltre, setHucreDurumFiltre] = useState("TÜMÜ");
  const [hucreSirala, setHucreSirala] = useState<
    "id_desc" | "id_asc" | "ilce_asc" | "trafo_asc" | "tip_asc" | "durum_asc"
  >("id_asc");
  const [dinamikAlanFiltre, setDinamikAlanFiltre] = useState<Record<string, string>>({});
  const [dinamikSirala, setDinamikSirala] = useState<{ alan: string; yon: "asc" | "desc" }>({
    alan: "__id",
    yon: "asc",
  });

  const [modalAcik, setModalAcik] = useState(false);
  const [duzenlenenId, setDuzenlenenId] = useState<number | null>(null);
  const [duzenlenenGuncellemeTarihi, setDuzenlenenGuncellemeTarihi] = useState<string | null>(null);
  const [formHata, setFormHata] = useState<string | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [ekFormData, setEkFormData] = useState<Record<string, string>>({});
  const [mahalleOnerileri, setMahalleOnerileri] = useState<string[]>([]);
  const [sokakOnerileri, setSokakOnerileri] = useState<string[]>([]);
  const [mahalleYukleniyor, setMahalleYukleniyor] = useState(false);
  const [sokakYukleniyor, setSokakYukleniyor] = useState(false);

  const [sifreModalAcik, setSifreModalAcik] = useState(false);
  const [mevcutSifre, setMevcutSifre] = useState("");
  const [yeniSifre, setYeniSifre] = useState("");
  const [yeniSifreTekrar, setYeniSifreTekrar] = useState("");
  const [sifreHata, setSifreHata] = useState<string | null>(null);
  const [sifreBasari, setSifreBasari] = useState<string | null>(null);
  const [sifreKaydediliyor, setSifreKaydediliyor] = useState(false);

  const [excelModalAcik, setExcelModalAcik] = useState(false);
  const [excelDosyaAdi, setExcelDosyaAdi] = useState("");
  const [excelMod, setExcelMod] = useState<"yenile" | "guncelle">("yenile");
  const [excelSatirlar, setExcelSatirlar] = useState<MappedAydinlatmaRow[]>([]);
  const [excelHata, setExcelHata] = useState<string | null>(null);
  const [excelSonuc, setExcelSonuc] = useState<string | null>(null);
  const [excelYukleniyor, setExcelYukleniyor] = useState(false);

  const [dinamikExcelModalAcik, setDinamikExcelModalAcik] = useState(false);
  const [dinamikExcelDosyaAdi, setDinamikExcelDosyaAdi] = useState("");
  const [dinamikExcelMod, setDinamikExcelMod] = useState<"ekle" | "yenile">("ekle");
  const [dinamikExcelOtomatikSutun, setDinamikExcelOtomatikSutun] = useState(true);
  const [dinamikExcelBasliklar, setDinamikExcelBasliklar] = useState<string[]>([]);
  const [dinamikExcelSayfalar, setDinamikExcelSayfalar] = useState<ParsedExcelSheet[]>([]);
  const [dinamikExcelAktifSayfa, setDinamikExcelAktifSayfa] = useState<string>("");
  const [topluDegistirAlan, setTopluDegistirAlan] = useState<string>("");
  const [topluDegistirEski, setTopluDegistirEski] = useState<string>("");
  const [topluDegistirYeni, setTopluDegistirYeni] = useState<string>("");
  const [topluDegistirYukleniyor, setTopluDegistirYukleniyor] = useState<boolean>(false);
  const [siraDuzenleniyor, setSiraDuzenleniyor] = useState<boolean>(false);
  const [dinamikExcelSatirlar, setDinamikExcelSatirlar] = useState<Record<string, string>[]>([]);
  const [dinamikExcelHata, setDinamikExcelHata] = useState<string | null>(null);
  const [dinamikExcelSonuc, setDinamikExcelSonuc] = useState<string | null>(null);
  const [dinamikExcelYukleniyor, setDinamikExcelYukleniyor] = useState(false);
  const [dinamikExcelColumnMap, setDinamikExcelColumnMap] = useState<Record<string, string>>({});
  const [dinamikExcelMapAcik, setDinamikExcelMapAcik] = useState(false);
  const [dinamikExcelHedef, setDinamikExcelHedef] = useState<{ modul: string; ad: string; isBuiltin: boolean } | null>(null);
  const [ekAlanFiltre, setEkAlanFiltre] = useState<Record<string, string>>({});
  const [sutunFiltreler, setSutunFiltreler] = useState<Record<string, string[]>>({});
  const [sutunAralikFiltreler, setSutunAralikFiltreler] = useState<Record<string, { min?: string; max?: string }>>({});
  const [acikSutunFiltre, setAcikSutunFiltre] = useState<{
    key: string;
    label: string;
    top: number;
    left: number;
    values: { val: string; count: number }[];
    sayisalMod?: boolean;
    sortAsc?: () => void;
    sortDesc?: () => void;
    sortAscLabel?: string;
    sortDescLabel?: string;
  } | null>(null);
  const [sutunFiltreArama, setSutunFiltreArama] = useState("");
  const [detayGecmisAcik, setDetayGecmisAcik] = useState(false);
  const [detayLoglar, setDetayLoglar] = useState<
    { id: number; islem_turu: string; kullanici_adi: string | null; tarih: string; yeni_deger: unknown }[]
  >([]);
  const [detayLogYukleniyor, setDetayLogYukleniyor] = useState(false);

  async function oturumuKontrolEt() {
    setOturumKontrol(true);
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const json = await res.json();
        setKullanici(json.user);
      } else {
        setKullanici(null);
      }
    } catch {
      setKullanici(null);
    } finally {
      setOturumKontrol(false);
    }
  }

  async function dinamikKayitlariYukle(modulKodu: string) {
    const res = await fetch(`/api/dinamik/kayitlar?modul=${encodeURIComponent(modulKodu)}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setDinamikKayitlar(json.rows || []);
    }
  }

  async function verileriYukle(me: SessionUser) {
    setYukleniyor(true);
    setHata(null);
    try {
      const reqs = [
        fetch("/api/ilceler", { cache: "no-store" }),
        fetch("/api/aydinlatma", { cache: "no-store" }),
        fetch("/api/hucreler", { cache: "no-store" }),
        fetch("/api/crm", { cache: "no-store" }),
        fetch("/api/secenekler", { cache: "no-store" }),
        fetch("/api/dinamik/yapi", { cache: "no-store" }),
        fetch("/api/goruntulu-teyit", { cache: "no-store" }),
      ];
      if (me.rol === "admin") {
        reqs.push(fetch("/api/admin/kullanicilar", { cache: "no-store" }));
      }
      const responses = await Promise.all(reqs);
      if (responses.some((r) => r.status === 401)) {
        setKullanici(null);
        return;
      }
      const [ilceJson, aydJson, hucJson, crmJson, secJson, yapiJson, gtJson, adminJson] = await Promise.all(
        responses.map((r) => r.json())
      );
      setIlceler(ilceJson.ilceler || []);
      setAydinlatmalar(aydJson.rows || []);
      setHucreler(hucJson.rows || []);
      setCrmler(crmJson.rows || []);
      setSecenekler(secJson?.secenekler || []);
      setDinamikModuller(yapiJson?.moduller || []);
      setDinamikAlanlar(yapiJson?.alanlar || []);
      setDinamikKayitSayilari(yapiJson?.kayitSayilari || {});
      const gtRows: GoruntuluTeyitHafta[] = gtJson?.rows || [];
      setGoruntuluTeyitler(gtRows);
      if (gtRows.length > 0 && !seciliGtHafta) {
        setSeciliGtHafta(gtRows[0].week_id);
      }
      if (adminJson?.kullanicilar) {
        setAdminUsers(adminJson.kullanicilar);
      }
      if (!["genel", "ilce_karnesi", "crm", "aydinlatma", "hucreler", "goruntulu_teyit", "admin"].includes(aktifGorunum)) {
        await dinamikKayitlariYukle(aktifGorunum);
      }
    } catch {
      setHata("Veriler alınırken bağlantı hatası oluştu.");
    } finally {
      const now = new Date();
      setSonYenileme(now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }));
      setYukleniyor(false);
    }
  }

  useEffect(() => {
    oturumuKontrolEt();
  }, []);

  useEffect(() => {
    if (kullanici) {
      verileriYukle(kullanici);
    }
  }, [kullanici]);

  useEffect(() => {
    if (!acikSutunFiltre) return;
    const kapat = () => setAcikSutunFiltre(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcikSutunFiltre(null);
    };
    window.addEventListener("click", kapat);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", kapat);
      window.removeEventListener("keydown", onKey);
    };
  }, [acikSutunFiltre]);

  async function girisYap(e: React.FormEvent) {
    e.preventDefault();
    setGirisYapiliyor(true);
    setLoginHata(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eposta: loginEposta, sifre: loginSifre }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Giriş başarısız.");
      await oturumuKontrolEt();
    } catch (err: unknown) {
      setLoginHata(err instanceof Error ? err.message : "Hata oluştu.");
    } finally {
      setGirisYapiliyor(false);
    }
  }

  async function cikisYap() {
    await fetch("/api/auth/logout", { method: "POST" });
    setKullanici(null);
    setAktifGorunum("genel");
  }

  const crmSurecListesi = useMemo(() => {
    const db = secenekler.filter((s) => s.kategori === "CRM_SUREC").map((s) => s.deger);
    return db.length ? db : SUREC_SECENEKLERI;
  }, [secenekler]);
  const crmDurumListesi = useMemo(() => {
    const db = secenekler.filter((s) => s.kategori === "CRM_DURUM").map((s) => s.deger);
    return db.length ? db : CRM_DURUMLAR;
  }, [secenekler]);
  const aydDurumListesi = useMemo(() => {
    const db = secenekler.filter((s) => s.kategori === "AYDINLATMA_DURUM").map((s) => s.deger);
    return db.length ? db : AYDINLATMA_DURUMLAR;
  }, [secenekler]);
  const hucreTipListesi = useMemo(() => {
    const db = secenekler.filter((s) => s.kategori === "HUCRE_TIPI").map((s) => s.deger);
    return db.length ? db : HUCRE_TIPLERI;
  }, [secenekler]);
  const hucreDurumListesi = useMemo(() => {
    const db = secenekler.filter((s) => s.kategori === "HUCRE_DURUM").map((s) => s.deger);
    return db.length ? db : HUCRE_DURUMLAR;
  }, [secenekler]);

  const gizliSutunMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of secenekler) {
      if (s.kategori === "GIZLI_SUTUN") {
        map.set(s.deger.toLocaleUpperCase("tr-TR"), s.id);
      }
    }
    return map;
  }, [secenekler]);

  function sutunGorunurMu(modul: string, kod: string): boolean {
    return !gizliSutunMap.has(`${modul}:${kod}`.toLocaleUpperCase("tr-TR"));
  }

  async function sabitSutunToggle(modul: string, kod: string) {
    if (!kullanici) return;
    const anahtar = `${modul}:${kod}`.toLocaleUpperCase("tr-TR");
    const mevcutId = gizliSutunMap.get(anahtar);
    if (mevcutId !== undefined) {
      const res = await fetch("/api/secenekler", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: mevcutId }),
      });
      if (res.ok) await verileriYukle(kullanici);
    } else {
      const res = await fetch("/api/secenekler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kategori: "GIZLI_SUTUN", deger: anahtar }),
      });
      if (res.ok) await verileriYukle(kullanici);
    }
  }

  const SABIT_SUTUN_TANIMLARI: Record<string, Array<{ kod: string; ad: string; tip: string; kategori?: string }>> = {
    crm: [
      { kod: "talep_no", ad: "Talep No", tip: "sabit metin" },
      { kod: "ilce", ad: "İlçe", tip: "liste" },
      { kod: "mahalle", ad: "Mahalle", tip: "sabit metin" },
      { kod: "trafo_adi", ad: "Trafo / Tesis", tip: "sabit metin" },
      { kod: "talep_tarihi", ad: "Tarih", tip: "tarih" },
      { kod: "surec", ad: "Süreç", tip: "combobox", kategori: "CRM_SUREC" },
      { kod: "durum", ad: "Durum", tip: "combobox", kategori: "CRM_DURUM" },
    ],
    aydinlatma: [
      { kod: "is_emri_no", ad: "İş Emri No", tip: "sabit metin" },
      { kod: "ilce", ad: "İlçe", tip: "liste" },
      { kod: "adres", ad: "Mahalle / Köy", tip: "sabit metin" },
      { kod: "bekleme_suresi_gun", ad: "Bekleme (Gün)", tip: "sayı" },
      { kod: "durum", ad: "Durum", tip: "combobox", kategori: "AYDINLATMA_DURUM" },
    ],
    hucreler: [
      { kod: "sira_no", ad: "Sıra No", tip: "otomatik" },
      { kod: "ilce", ad: "İlçe", tip: "liste" },
      { kod: "trafo_id", ad: "Trafo ID", tip: "sabit metin" },
      { kod: "trafo_adi", ad: "Trafo Adı", tip: "sabit metin" },
      { kod: "hucre_tipi", ad: "Hücre Tipi", tip: "combobox", kategori: "HUCRE_TIPI" },
      { kod: "durum", ad: "Durum", tip: "combobox", kategori: "HUCRE_DURUM" },
    ],
  };

  function siraliSabitSutunlar(modul: string) {
    const base = SABIT_SUTUN_TANIMLARI[modul] || [];
    const prefix = `${modul.toLocaleUpperCase("tr-TR")}:`;
    const kayit = secenekler.find(
      (s) => s.kategori === "SUTUN_SIRA" && s.deger.toLocaleUpperCase("tr-TR").startsWith(prefix)
    );
    if (!kayit) return base;
    const kodlar = kayit.deger
      .slice(prefix.length)
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    const ordered: typeof base = [];
    for (const k of kodlar) {
      const found = base.find((b) => b.kod === k);
      if (found) ordered.push(found);
    }
    for (const b of base) {
      if (!ordered.some((o) => o.kod === b.kod)) ordered.push(b);
    }
    return ordered;
  }

  function birlesikSutunlar(modul: string): Array<
    | { tur: "sabit"; key: string; sabit: { kod: string; ad: string; tip: string; kategori?: string } }
    | { tur: "ozel"; key: string; alan: DinamikAlan }
  > {
    const sabitler = siraliSabitSutunlar(modul)
      .filter((s) => sutunGorunurMu(modul, s.kod))
      .map((s) => ({ tur: "sabit" as const, key: `sabit:${s.kod}`, sabit: s }));
    const ozeller = modulAlanlari(modul).map((a) => ({
      tur: "ozel" as const,
      key: `ozel:${a.id}`,
      alan: a,
    }));
    const base = [...sabitler, ...ozeller];
    const prefix = `${modul.toLocaleUpperCase("tr-TR")}:`;
    const kayit = secenekler.find(
      (s) => s.kategori === "BIRLESIK_SUTUN_SIRA" && s.deger.toLocaleUpperCase("tr-TR").startsWith(prefix)
    );
    if (!kayit) return base;
    const keys = kayit.deger
      .slice(prefix.length)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const ordered: typeof base = [];
    for (const k of keys) {
      const kUp = k.toLocaleUpperCase("tr-TR");
      const found = base.find((b) => b.key.toLocaleUpperCase("tr-TR") === kUp);
      if (found) ordered.push(found);
    }
    for (const b of base) {
      if (!ordered.some((o) => o.key === b.key)) ordered.push(b);
    }
    return ordered;
  }

  async function birlesikSutunBirak(modul: string, kaynakKey: string, hedefKey: string) {
    if (!kullanici || kaynakKey === hedefKey) return;
    const liste = birlesikSutunlar(modul);
    const kIdx = liste.findIndex((x) => x.key === kaynakKey);
    const hIdx = liste.findIndex((x) => x.key === hedefKey);
    if (kIdx < 0 || hIdx < 0) return;
    const kopya = [...liste];
    const [item] = kopya.splice(kIdx, 1);
    kopya.splice(hIdx, 0, item);

    const prefix = `${modul.toLocaleUpperCase("tr-TR")}:`;
    const eskiler = secenekler.filter(
      (s) => s.kategori === "BIRLESIK_SUTUN_SIRA" && s.deger.toLocaleUpperCase("tr-TR").startsWith(prefix)
    );
    for (const e of eskiler) {
      await fetch("/api/secenekler", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: e.id }),
      });
    }
    const yeniDeger = `${prefix}${kopya.map((x) => x.key).join(",")}`;
    const res = await fetch("/api/secenekler", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "BIRLESIK_SUTUN_SIRA", deger: yeniDeger }),
    });
    if (res.ok) await verileriYukle(kullanici);
  }


  async function sabitSutunTasi(modul: string, kod: string, yon: -1 | 1) {
    if (!kullanici) return;
    const liste = siraliSabitSutunlar(modul);
    const idx = liste.findIndex((x) => x.kod === kod);
    const yeniIdx = idx + yon;
    if (idx < 0 || yeniIdx < 0 || yeniIdx >= liste.length) return;
    const kopya = [...liste];
    const [item] = kopya.splice(idx, 1);
    kopya.splice(yeniIdx, 0, item);

    const prefix = `${modul.toLocaleUpperCase("tr-TR")}:`;
    const eskiler = secenekler.filter(
      (s) => s.kategori === "SUTUN_SIRA" && s.deger.toLocaleUpperCase("tr-TR").startsWith(prefix)
    );
    for (const e of eskiler) {
      await fetch("/api/secenekler", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: e.id }),
      });
    }
    const yeniDeger = `${prefix}${kopya.map((x) => x.kod).join(",")}`;
    const res = await fetch("/api/secenekler", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "SUTUN_SIRA", deger: yeniDeger }),
    });
    if (res.ok) await verileriYukle(kullanici);
  }

  function siralaModuller<T extends { id: string }>(liste: T[]): T[] {
    const kayitlar = secenekler.filter((s) => s.kategori === "MODUL_SIRA");
    if (kayitlar.length === 0) return liste;
    const siraMap = new Map<string, number>();
    // Yeni kısa format: "00:CRM", "01:AYDINLATMA" ...
    for (const k of kayitlar) {
      const val = String(k.deger || "").trim();
      const m = val.match(/^(\d+):(.+)$/);
      if (m && m[2].trim().toLocaleUpperCase("tr-TR") !== "") {
        const key = m[2].trim().toLocaleUpperCase("tr-TR");
        if (!key.includes(",")) {
          siraMap.set(key, Number(m[1]));
        }
      }
    }
    // Eski SIDEBAR: virgüllü format desteği
    if (siraMap.size === 0) {
      const rec = kayitlar.find((s) => s.deger.toLocaleUpperCase("tr-TR").startsWith("SIDEBAR:"));
      if (rec) {
        rec.deger
          .slice("SIDEBAR:".length)
          .split(",")
          .map((x) => x.trim().toLocaleUpperCase("tr-TR"))
          .filter(Boolean)
          .forEach((id, idx) => siraMap.set(id, idx));
      }
    }
    if (siraMap.size === 0) return liste;
    return [...liste].sort((a, b) => {
      const ia = siraMap.get(a.id.toLocaleUpperCase("tr-TR")) ?? 9999;
      const ib = siraMap.get(b.id.toLocaleUpperCase("tr-TR")) ?? 9999;
      return ia - ib;
    });
  }

  async function modulSirasiKaydet(mevcutIds: string[], kaynakId: string, hedefId: string) {
    if (!kullanici || kullanici.rol !== "admin") return;
    if (!kaynakId || !hedefId || kaynakId === hedefId) return;
    const kopya = [...mevcutIds];
    const fromIdx = kopya.indexOf(kaynakId);
    const toIdx = kopya.indexOf(hedefId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [tasinan] = kopya.splice(fromIdx, 1);
    kopya.splice(toIdx, 0, tasinan);

    // Anında ekranda göster (optimistik güncelleme)
    const digerSecenekler = secenekler.filter((s) => s.kategori !== "MODUL_SIRA");
    const geciciYeni = kopya.map((id, idx) => ({
      id: -(idx + 1),
      kategori: "MODUL_SIRA",
      deger: `${String(idx).padStart(2, "0")}:${id.toLocaleUpperCase("tr-TR")}`,
      sira: idx,
    }));
    const eskiKayitlar = secenekler.filter((s) => s.kategori === "MODUL_SIRA");
    setSecenekler([...digerSecenekler, ...geciciYeni]);

    try {
      for (const e of eskiKayitlar) {
        if (e.id > 0) {
          await fetch("/api/secenekler", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: e.id }),
          });
        }
      }
      for (let i = 0; i < kopya.length; i++) {
        const deger = `${String(i).padStart(2, "0")}:${kopya[i].toLocaleUpperCase("tr-TR")}`;
        const res = await fetch("/api/secenekler", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kategori: "MODUL_SIRA", deger }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error || "Sıralama kaydedilemedi.");
        }
      }
      await verileriYukle(kullanici);
    } catch (err: unknown) {
      setSecenekler(secenekler);
      alert(err instanceof Error ? err.message : "Modül sıralaması kaydedilirken hata oluştu.");
    }
  }

  const gizliModulIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of secenekler) {
      if (s.kategori === "MODUL_GIZLI") {
        const key = String(s.deger || "").trim().toLocaleUpperCase("tr-TR");
        if (key) set.add(key);
      }
    }
    return set;
  }, [secenekler]);

  function modulGizliMi(id: string): boolean {
    return gizliModulIdSet.has(id.toLocaleUpperCase("tr-TR"));
  }

  const kaldirilanModulIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of secenekler) {
      if (s.kategori === "MODUL_KALDIRILDI") {
        const key = String(s.deger || "").trim().toLocaleUpperCase("tr-TR");
        if (key) set.add(key);
      }
    }
    return set;
  }, [secenekler]);

  function modulKaldirildiMi(id: string): boolean {
    return kaldirilanModulIdSet.has(id.toLocaleUpperCase("tr-TR"));
  }

  async function sabitModulKaldir(id: string, ad: string) {
    if (!kullanici || kullanici.rol !== "admin") return;
    if (!confirm(`"${ad}" modülünü kaldırmak istediğinize emin misiniz?\n\nNot: Kayıtlı verileriniz veritabanında korunur, isterseniz daha sonra geri açabilirsiniz.`)) {
      return;
    }
    const key = id.toLocaleUpperCase("tr-TR");
    const onceki = secenekler;
    setSecenekler([
      ...secenekler,
      { id: -Date.now(), kategori: "MODUL_KALDIRILDI", deger: key, sira: secenekler.length },
    ]);
    if (aktifGorunum === id) setAktifGorunum("genel");
    try {
      const res = await fetch("/api/secenekler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kategori: "MODUL_KALDIRILDI", deger: key }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Modül kaldırılamadı.");
      }
      await verileriYukle(kullanici);
    } catch (err: unknown) {
      setSecenekler(onceki);
      alert(err instanceof Error ? err.message : "Modül kaldırılırken hata oluştu.");
    }
  }

  async function sabitModulGeriGetir(id: string) {
    if (!kullanici || kullanici.rol !== "admin") return;
    const key = id.toLocaleUpperCase("tr-TR");
    const mevcut = secenekler.find(
      (s) => s.kategori === "MODUL_KALDIRILDI" && String(s.deger || "").trim().toLocaleUpperCase("tr-TR") === key
    );
    if (!mevcut) return;
    const onceki = secenekler;
    setSecenekler(secenekler.filter((s) => s.id !== mevcut.id));
    try {
      if (mevcut.id > 0) {
        const res = await fetch("/api/secenekler", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: mevcut.id }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error || "Modül geri getirilemedi.");
        }
      }
      await verileriYukle(kullanici);
    } catch (err: unknown) {
      setSecenekler(onceki);
      alert(err instanceof Error ? err.message : "Modül geri getirilirken hata oluştu.");
    }
  }

  async function modulGorunurlukDegistir(id: string) {
    if (!kullanici || kullanici.rol !== "admin") return;
    const key = id.toLocaleUpperCase("tr-TR");
    const mevcut = secenekler.find(
      (s) => s.kategori === "MODUL_GIZLI" && String(s.deger || "").trim().toLocaleUpperCase("tr-TR") === key
    );
    const onceki = secenekler;
    if (mevcut) {
      setSecenekler(secenekler.filter((s) => s.id !== mevcut.id));
    } else {
      setSecenekler([
        ...secenekler,
        { id: -Date.now(), kategori: "MODUL_GIZLI", deger: key, sira: secenekler.length },
      ]);
    }
    try {
      if (mevcut && mevcut.id > 0) {
        const res = await fetch("/api/secenekler", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: mevcut.id }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error || "Görünürlük güncellenemedi.");
        }
      } else if (!mevcut) {
        const res = await fetch("/api/secenekler", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kategori: "MODUL_GIZLI", deger: key }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error || "Görünürlük güncellenemedi.");
        }
      }
      await verileriYukle(kullanici);
    } catch (err: unknown) {
      setSecenekler(onceki);
      alert(err instanceof Error ? err.message : "Modül görünürlüğü güncellenirken hata oluştu.");
    }
  }

  function modulAlanlari(kod: string): DinamikAlan[] {
    const base = dinamikAlanlar.filter((a) => a.modul_kodu === kod);
    const prefix = `${kod.toLocaleUpperCase("tr-TR")}:`;
    const kayit = secenekler.find(
      (s) => s.kategori === "OZEL_SUTUN_SIRA" && s.deger.toLocaleUpperCase("tr-TR").startsWith(prefix)
    );
    if (!kayit) return base;
    const idler = kayit.deger
      .slice(prefix.length)
      .split(",")
      .map((x) => Number(x.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0);
    const ordered: DinamikAlan[] = [];
    for (const id of idler) {
      const found = base.find((b) => b.id === id);
      if (found) ordered.push(found);
    }
    for (const b of base) {
      if (!ordered.some((o) => o.id === b.id)) ordered.push(b);
    }
    return ordered;
  }

  async function sabitSutunBirak(modul: string, kaynakKod: string, hedefKod: string) {
    if (!kullanici || kaynakKod === hedefKod) return;
    const liste = siraliSabitSutunlar(modul);
    const kIdx = liste.findIndex((x) => x.kod === kaynakKod);
    const hIdx = liste.findIndex((x) => x.kod === hedefKod);
    if (kIdx < 0 || hIdx < 0) return;
    const kopya = [...liste];
    const [item] = kopya.splice(kIdx, 1);
    kopya.splice(hIdx, 0, item);

    const prefix = `${modul.toLocaleUpperCase("tr-TR")}:`;
    const eskiler = secenekler.filter(
      (s) => s.kategori === "SUTUN_SIRA" && s.deger.toLocaleUpperCase("tr-TR").startsWith(prefix)
    );
    for (const e of eskiler) {
      await fetch("/api/secenekler", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: e.id }),
      });
    }
    const yeniDeger = `${prefix}${kopya.map((x) => x.kod).join(",")}`;
    const res = await fetch("/api/secenekler", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "SUTUN_SIRA", deger: yeniDeger }),
    });
    if (res.ok) await verileriYukle(kullanici);
  }

  async function ozelSutunBirak(modul: string, kaynakId: number, hedefId: number) {
    if (!kullanici || kaynakId === hedefId) return;
    const liste = modulAlanlari(modul);
    const kIdx = liste.findIndex((x) => x.id === kaynakId);
    const hIdx = liste.findIndex((x) => x.id === hedefId);
    if (kIdx < 0 || hIdx < 0) return;
    const kopya = [...liste];
    const [item] = kopya.splice(kIdx, 1);
    kopya.splice(hIdx, 0, item);

    const prefix = `${modul.toLocaleUpperCase("tr-TR")}:`;
    const eskiler = secenekler.filter(
      (s) => s.kategori === "OZEL_SUTUN_SIRA" && s.deger.toLocaleUpperCase("tr-TR").startsWith(prefix)
    );
    for (const e of eskiler) {
      await fetch("/api/secenekler", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: e.id }),
      });
    }
    const yeniDeger = `${prefix}${kopya.map((x) => x.id).join(",")}`;
    const res = await fetch("/api/secenekler", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "OZEL_SUTUN_SIRA", deger: yeniDeger }),
    });
    if (res.ok) await verileriYukle(kullanici);
  }

  async function ozelSutunTasi(modul: string, id: number, yon: -1 | 1) {
    if (!kullanici) return;
    const liste = modulAlanlari(modul);
    const idx = liste.findIndex((x) => x.id === id);
    const yeniIdx = idx + yon;
    if (idx < 0 || yeniIdx < 0 || yeniIdx >= liste.length) return;
    const kopya = [...liste];
    const [item] = kopya.splice(idx, 1);
    kopya.splice(yeniIdx, 0, item);

    const prefix = `${modul.toLocaleUpperCase("tr-TR")}:`;
    const eskiler = secenekler.filter(
      (s) => s.kategori === "OZEL_SUTUN_SIRA" && s.deger.toLocaleUpperCase("tr-TR").startsWith(prefix)
    );
    for (const e of eskiler) {
      await fetch("/api/secenekler", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: e.id }),
      });
    }
    const yeniDeger = `${prefix}${kopya.map((x) => x.id).join(",")}`;
    const res = await fetch("/api/secenekler", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "OZEL_SUTUN_SIRA", deger: yeniDeger }),
    });
    if (res.ok) await verileriYukle(kullanici);
  }

  function isIlceAlani(a: DinamikAlan) {
    const ad = String(a.alan_adi || "").trim().toLocaleUpperCase("tr-TR");
    return (
      ["ilce", "ilce_adi", "i_lce", "i_l_e"].includes(a.alan_kodu) ||
      ["İLÇE", "İLÇE ADI", "ILCE", "ILCE ADI"].includes(ad)
    );
  }

  function isSiraAlani(a: DinamikAlan) {
    const ad = String(a.alan_adi || "").trim().toLocaleUpperCase("tr-TR");
    return (
      ["sira_no", "sira_numarasi", "sira"].includes(a.alan_kodu) ||
      ["SIRA NO", "SIRA NUMARASI", "SIRA"].includes(ad)
    );
  }

  async function secenekEkle(e: React.FormEvent) {
    e.preventDefault();
    if (!yeniSecenek.trim()) return;
    const res = await fetch("/api/secenekler", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: seciliKategori, deger: yeniSecenek }),
    });
    if (res.ok) {
      setYeniSecenek("");
      if (kullanici) await verileriYukle(kullanici);
    }
  }

  async function secenekSil(id: number) {
    const res = await fetch("/api/secenekler", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok && kullanici) await verileriYukle(kullanici);
  }

  async function modulOlustur(e: React.FormEvent) {
    e.preventDefault();
    if (!yeniModulAd.trim()) return;
    const res = await fetch("/api/dinamik/yapi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tur: "modul", ad: yeniModulAd, aciklama: yeniModulAciklama }),
    });
    if (res.ok) {
      setYeniModulAd("");
      setYeniModulAciklama("");
      if (kullanici) await verileriYukle(kullanici);
    } else {
      alert("Modül oluşturulamadı.");
    }
  }

  async function alanOlustur(e: React.FormEvent) {
    e.preventDefault();
    if (!yeniAlanAd.trim()) return;
    const secList = yeniAlanSecenekler
      .split(",")
      .map((s) => s.trim().toLocaleUpperCase("tr-TR"))
      .filter(Boolean);
    const res = duzenlenenAlanId
      ? await fetch("/api/dinamik/yapi", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: duzenlenenAlanId,
            alan_adi: yeniAlanAd,
            alan_tipi: yeniAlanTip,
            secenekler: secList,
          }),
        })
      : await fetch("/api/dinamik/yapi", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tur: "alan",
            modul_kodu: tasarimModul,
            alan_adi: yeniAlanAd,
            alan_tipi: yeniAlanTip,
            secenekler: secList,
          }),
        });
    if (res.ok) {
      setDuzenlenenAlanId(null);
      setYeniAlanAd("");
      setYeniAlanSecenekler("");
      setYeniAlanTip("select");
      if (kullanici) await verileriYukle(kullanici);
    } else {
      alert(duzenlenenAlanId ? "Sütun güncellenemedi." : "Sütun eklenemedi.");
    }
  }

  async function siraNoDuzenle(modulKodu: string) {
    if (!kullanici || !confirm("Sıra numaraları 1'den başlayarak ardışık (1, 2, 3...) yeniden düzenlensin mi?")) return;
    setSiraDuzenleniyor(true);
    try {
      const res = await fetch("/api/dinamik/yapi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tur: "sirala_numara", modul_kodu: modulKodu }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sıra numaraları düzenlenemedi.");
      await verileriYukle(kullanici);
      if (modulKodu !== "hucreler") {
        await dinamikKayitlariYukle(modulKodu);
      }
      alert(`${json.guncellenen ?? 0} kaydın Sıra No değeri 1'den başlayarak düzenlendi.`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Sıra No düzenleme hatası.");
    } finally {
      setSiraDuzenleniyor(false);
    }
  }

  async function degerTopluDegistir(e: React.FormEvent) {
    e.preventDefault();
    if (!kullanici || !topluDegistirAlan || !topluDegistirEski.trim()) return;
    if (!confirm(`"${topluDegistirEski.trim()}" değerine sahip tüm kayıtlar "${topluDegistirYeni.trim()}" olarak güncellensin mi?`)) {
      return;
    }
    setTopluDegistirYukleniyor(true);
    try {
      const res = await fetch("/api/dinamik/yapi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tur: "deger_degistir",
          modul_kodu: tasarimModul,
          alan_kodu: topluDegistirAlan,
          eski_deger: topluDegistirEski.trim(),
          yeni_deger: topluDegistirYeni.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Toplu değer değiştirilemedi.");
      setTopluDegistirEski("");
      setTopluDegistirYeni("");
      await verileriYukle(kullanici);
      if (aktifGorunum === tasarimModul) {
        await dinamikKayitlariYukle(tasarimModul);
      }
      alert(`${json.guncellenen ?? 0} kayıt güncellendi.`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Toplu değer değiştirme hatası.");
    } finally {
      setTopluDegistirYukleniyor(false);
    }
  }

  async function yapiSil(tur: "alan" | "modul", idOrKod: number | string) {
    if (!confirm("Bu öğeyi silmek istediğinize emin misiniz?")) return;
    const payload = tur === "alan" ? { tur, id: idOrKod } : { tur, modul_kodu: idOrKod };
    const res = await fetch("/api/dinamik/yapi", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok && kullanici) await verileriYukle(kullanici);
  }

  const getDinamikTarihKodlari = (modulKodu: string) =>
    dinamikAlanlar
      .filter((a) => {
        if (a.modul_kodu !== modulKodu) return false;
        if (a.alan_tipi === "date") return true;
        const kod = String(a.alan_kodu || "").toLowerCase();
        const ad = String(a.alan_adi || "").toLocaleLowerCase("tr-TR");
        return kod.includes("tarih") || kod.includes("yil") || ad.includes("tarih") || ad.includes("yıl") || ad.includes("yil");
      })
      .map((a) => a.alan_kodu);

  const yilSecenekleri = useMemo(() => {
    const simdi = new Date().getFullYear();
    const set = new Set<string>([String(simdi), String(simdi + 1)]);
    crmler.forEach((r) => {
      const y = extractYear(r.talep_tarihi) || extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
      if (y) set.add(y);
    });
    aydinlatmalar.forEach((r) => {
      const y = extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
      if (y) set.add(y);
    });
    hucreler.forEach((r) => {
      const y = extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
      if (y) set.add(y);
    });
    goruntuluTeyitler.forEach((h) => {
      if (h.yil && h.yil >= 2000 && h.yil <= 2100) set.add(String(h.yil));
    });
    dinamikKayitlar.forEach((r) => {
      const tKodlar = getDinamikTarihKodlari(r.modul_kodu);
      const val = tKodlar.map((k) => r.veriler?.[k]).find((v) => v && String(v).trim() !== "");
      const y = extractYear(val) || extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
      if (y) set.add(y);
    });
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [crmler, aydinlatmalar, hucreler, goruntuluTeyitler, dinamikKayitlar, dinamikAlanlar]);

  const yilCrmler = useMemo(() => {
    if (yilFiltre === "TÜMÜ") return crmler;
    return crmler.filter((r) => {
      const y = extractYear(r.talep_tarihi) || extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
      return y === yilFiltre;
    });
  }, [crmler, yilFiltre]);

  const yilAydinlatmalar = useMemo(() => {
    if (yilFiltre === "TÜMÜ") return aydinlatmalar;
    return aydinlatmalar.filter((r) => {
      const y = extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
      return y === yilFiltre;
    });
  }, [aydinlatmalar, yilFiltre]);

  const yilHucreler = useMemo(() => {
    if (yilFiltre === "TÜMÜ") return hucreler;
    return hucreler.filter((r) => {
      const y = extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
      return y === yilFiltre;
    });
  }, [hucreler, yilFiltre]);

  const modalSeciliIlce = useMemo(() => {
    if (!modalAcik || aktifGorunum === "admin") return "";
    if (["crm", "aydinlatma", "hucreler"].includes(aktifGorunum)) {
      const idStr = formData.ilce_id || (kullanici?.sorumlu_ilce_id ? String(kullanici.sorumlu_ilce_id) : "");
      const obj = ilceler.find((i) => String(i.id) === String(idStr));
      return obj?.ad || kullanici?.sorumlu_ilce_ad || "";
    }
    const alanlar = dinamikAlanlar.filter((a) => a.modul_kodu === aktifGorunum);
    const ilceAlan = alanlar.find((a) => isIlceAlani(a));
    return (ilceAlan ? ekFormData[ilceAlan.alan_kodu] : "") || kullanici?.sorumlu_ilce_ad || "";
  }, [modalAcik, aktifGorunum, formData.ilce_id, ekFormData, ilceler, dinamikAlanlar, kullanici]);

  const modalSeciliMahalle = useMemo(() => {
    if (!modalAcik || aktifGorunum === "admin") return "";
    if (aktifGorunum === "crm" && formData.mahalle) return formData.mahalle;
    if (aktifGorunum === "aydinlatma" && formData.adres) return formData.adres;
    const alanlar = dinamikAlanlar.filter((a) => a.modul_kodu === aktifGorunum);
    const mahAlan = alanlar.find((a) => isMahalleAlani(a));
    return mahAlan ? ekFormData[mahAlan.alan_kodu] || "" : "";
  }, [modalAcik, aktifGorunum, formData.mahalle, formData.adres, ekFormData, dinamikAlanlar]);

  useEffect(() => {
    if (!modalAcik || !modalSeciliIlce) {
      setMahalleOnerileri([]);
      setSokakOnerileri([]);
      return;
    }
    let iptal = false;
    setMahalleOnerileri([]);
    setSokakOnerileri([]);
    setMahalleYukleniyor(true);
    fetch(`/api/adres-oner?tur=mahalle&ilce=${encodeURIComponent(modalSeciliIlce)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { mahalleler: [] }))
      .then((j) => {
        if (!iptal) setMahalleOnerileri(Array.isArray(j.mahalleler) ? j.mahalleler : []);
      })
      .catch(() => {
        if (!iptal) setMahalleOnerileri([]);
      })
      .finally(() => {
        if (!iptal) setMahalleYukleniyor(false);
      });
    return () => {
      iptal = true;
    };
  }, [modalAcik, modalSeciliIlce]);

  // Sokak otomatik öneri devre dışı — sokak bilgisi doğrudan elle girilir.

  useEffect(() => {
    if (!kullanici) return;
    const qs = yilFiltre !== "TÜMÜ" ? `?yil=${encodeURIComponent(yilFiltre)}` : "";
    fetch(`/api/dinamik/yapi${qs}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.kayitSayilari) setDinamikKayitSayilari(json.kayitSayilari);
      })
      .catch(() => {});
  }, [yilFiltre, kullanici]);

  const yilGoruntuluTeyitler = useMemo(() => {
    if (yilFiltre === "TÜMÜ") return goruntuluTeyitler;
    return goruntuluTeyitler.filter((h) => String(h.yil) === yilFiltre);
  }, [goruntuluTeyitler, yilFiltre]);

  const crmOzet = useMemo(() => {
    const guc = yilCrmler.filter((r) => r.surec === "GÜÇ ARTIŞI").length;
    const ilave = yilCrmler.filter((r) => r.surec === "İLAVE TRAFO").length;
    const ag = yilCrmler.filter((r) => r.surec.startsWith("AG KOL")).length;
    const emniyet = yilCrmler.filter((r) => r.surec === "EMNİYET MESAFESİ").length;
    const ilceSayilari: Record<string, number> = {};
    yilCrmler.forEach((r) => {
      ilceSayilari[r.ilce] = (ilceSayilari[r.ilce] || 0) + 1;
    });
    const topIlceler = Object.entries(ilceSayilari).sort((a, b) => b[1] - a[1]);
    return { guc, ilave, ag, emniyet, topIlceler };
  }, [yilCrmler]);

  const aydOzet = useMemo(() => {
    const bekleyen = yilAydinlatmalar.filter((r) => r.durum === "BEKLEMEDE");
    const list = bekleyen.length > 0 ? bekleyen : yilAydinlatmalar;
    const sureler = list.map((r) => Number(r.bekleme_suresi_gun || 0));
    const ort = sureler.length ? sureler.reduce((a, b) => a + b, 0) / sureler.length : 0;
    const maks = sureler.length ? Math.max(...sureler) : 0;
    const ilceMap: Record<string, { adet: number; toplam: number; maks: number }> = {};
    list.forEach((r) => {
      const s = Number(r.bekleme_suresi_gun || 0);
      if (!ilceMap[r.ilce]) ilceMap[r.ilce] = { adet: 0, toplam: 0, maks: 0 };
      ilceMap[r.ilce].adet += 1;
      ilceMap[r.ilce].toplam += s;
      if (s > ilceMap[r.ilce].maks) ilceMap[r.ilce].maks = s;
    });
    const ilceSatirlari = Object.entries(ilceMap)
      .map(([ilce, v]) => ({ ilce, adet: v.adet, ort: v.toplam / v.adet, maks: v.maks }))
      .sort((a, b) => b.adet - a.adet);
    return { toplam: yilAydinlatmalar.length, ort, maks, ilceSayisi: ilceSatirlari.length, ilceSatirlari };
  }, [yilAydinlatmalar]);

  const hucreOzet = useMemo(() => {
    return {
      toplam: yilHucreler.length,
      arizali: yilHucreler.filter((r) => r.durum === "ARIZALI").length,
      parca: yilHucreler.filter((r) => r.durum === "PARÇA BEKLİYOR").length,
      onarim: yilHucreler.filter((r) => r.durum === "ONARIMDA").length,
      giderildi: yilHucreler.filter((r) => r.durum === "GİDERİLDİ").length,
    };
  }, [yilHucreler]);

  const toplamDinamikKayit = useMemo(
    () => Object.values(dinamikKayitSayilari).reduce((acc, v) => acc + Number(v || 0), 0),
    [dinamikKayitSayilari]
  );

  const ilceYogunluk = useMemo(() => {
    const map: Record<string, { crm: number; ayd: number; huc: number; toplam: number }> = {};
    const add = (ilce: string, key: "crm" | "ayd" | "huc") => {
      if (!ilce) return;
      if (!map[ilce]) map[ilce] = { crm: 0, ayd: 0, huc: 0, toplam: 0 };
      map[ilce][key] += 1;
      map[ilce].toplam += 1;
    };
    crmler.forEach((r) => add(r.ilce, "crm"));
    aydinlatmalar.forEach((r) => add(r.ilce, "ayd"));
    hucreler.forEach((r) => add(r.ilce, "huc"));
    return Object.entries(map)
      .map(([ilce, v]) => ({ ilce, ...v }))
      .sort((a, b) => b.toplam - a.toplam);
  }, [crmler, aydinlatmalar, hucreler]);

  const BOS_FILTRE = "(Boş)";
  const sutunFiltreUygun = (rawVal: unknown, secilen?: string[]) => {
    if (!secilen || secilen.length === 0) return true;
    const s = String(rawVal ?? "").trim();
    return secilen.includes(s === "" ? BOS_FILTRE : s);
  };

  const sutunAralikUygun = (rawVal: unknown, aralik?: { min?: string; max?: string }) => {
    if (!aralik) return true;
    const minStr = (aralik.min ?? "").trim();
    const maxStr = (aralik.max ?? "").trim();
    if (!minStr && !maxStr) return true;
    const minNum = minStr ? parseSayiDegeri(minStr) : null;
    const maxNum = maxStr ? parseSayiDegeri(maxStr) : null;
    if (minNum === null && maxNum === null) return true;
    const valNum = parseSayiDegeri(rawVal);
    if (valNum === null) return false;
    if (minNum !== null && valNum < minNum) return false;
    if (maxNum !== null && valNum > maxNum) return false;
    return true;
  };

  const sutunOzetHesapla = (rawValues: unknown[]): { toplam: number; ort: number; adet: number } | null => {
    if (!isSayisalSutun(rawValues)) return null;
    let toplam = 0;
    let adet = 0;
    for (const rv of rawValues) {
      const n = parseSayiDegeri(rv);
      if (n !== null) {
        toplam += n;
        adet += 1;
      }
    }
    if (adet === 0) return null;
    return { toplam, ort: toplam / adet, adet };
  };

  const formatOzetSayi = (n: number): string => {
    if (!Number.isFinite(n)) return "-";
    if (Number.isInteger(n)) return n.toLocaleString("tr-TR");
    const abs = Math.abs(n);
    const digits = abs < 0.001 ? 6 : abs < 1 ? 4 : 2;
    return n.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: digits });
  };

  const ciftKayitIds = useMemo(() => {
    const norm = (v: unknown) => String(v ?? "").trim().toLocaleUpperCase("tr-TR");
    const bul = <T extends { id: number }>(rows: T[], keyFn: (r: T) => string[]) => {
      const freq = new Map<string, number>();
      rows.forEach((r) => {
        keyFn(r).forEach((k) => {
          if (k) freq.set(k, (freq.get(k) || 0) + 1);
        });
      });
      const dup = new Set<number>();
      rows.forEach((r) => {
        if (keyFn(r).some((k) => k && (freq.get(k) || 0) > 1)) dup.add(Number(r.id));
      });
      return dup;
    };

    const crmSet = bul(yilCrmler, (r) => {
      const v = norm(r.talep_no);
      return v ? [`t:${v}`] : [];
    });
    const aydSet = bul(yilAydinlatmalar, (r) => {
      const v = norm(r.is_emri_no);
      return v ? [`i:${v}`] : [];
    });
    const hucSet = bul(yilHucreler, (r) => {
      const v = norm(r.trafo_id);
      return v ? [`h:${v}`] : [];
    });

    const idRegex = /(\bno\b|_no\b|numara|numarası|numarasi|\bid\b|_id\b|\bkod\b|kodu|kofra|direk[\s_]*id|abone|talep|iş[\s_]*emri|is[\s_]*emri|tesisat|saya[cç]|sayac|seri|barkod|ihbar|cbs)/i;
    const dislaRegex = /(ilce|ilçe|tarih|durum|mahalle|sokak|cadde|aciklama|açıklama|\bnot\b|sira|sıra|telefon|tel\b|iletisim|iletişim|ad[\s_]*soyad|isim|bölge|bolge|isletme|işletme|tipi|cinsi|cesidi|çeşidi|sonuc|sonuç|nedeni|sebep|kaynak[\s_]*id|hat[\s_]*id|fider|adi$|adı$)/i;
    const dynFields = !["genel", "ilce_karnesi", "goruntulu_teyit", "crm", "aydinlatma", "hucreler", "admin"].includes(aktifGorunum)
      ? modulAlanlari(aktifGorunum).filter((a) => {
          const b = `${a.alan_adi} ${a.alan_kodu}`;
          return idRegex.test(b) && !dislaRegex.test(b);
        })
      : [];
    const dynSet = dynFields.length > 0
      ? bul(
          dinamikKayitlar.filter((r) => r.modul_kodu === aktifGorunum),
          (r) =>
            dynFields
              .map((a) => {
                const v = norm((r.veriler || {})[a.alan_kodu]);
                if (!v || v === "-" || v === "0" || v === "VAR" || v === "YOK" || v === "EVET" || v === "HAYIR") return "";
                return `${a.alan_kodu}:${v}`;
              })
              .filter(Boolean)
        )
      : new Set<number>();

    return { crm: crmSet, aydinlatma: aydSet, hucreler: hucSet, dinamik: dynSet };
  }, [yilCrmler, yilAydinlatmalar, yilHucreler, dinamikKayitlar, aktifGorunum, dinamikAlanlar]);

  const filtreliCrm = useMemo(() => {
    const q = arama.trim().toLowerCase();
    const aktifEkFiltreler = Object.entries(ekAlanFiltre).filter(([, v]) => v && v !== "TÜMÜ");
    const aktifSutunlar = Object.entries(sutunFiltreler).filter(([, arr]) => arr.length > 0);
    const list = yilCrmler.filter((r) => {
      if (sadeceCiftKayit && !ciftKayitIds.crm.has(Number(r.id))) return false;
      if (ilceFiltre !== "TÜMÜ" && r.ilce !== ilceFiltre) return false;
      if (surecFiltre !== "TÜMÜ" && r.surec !== surecFiltre) return false;
      for (const [k, v] of aktifEkFiltreler) {
        if ((r.ek_alanlar?.[k] || "") !== v) return false;
      }
      for (const [fk, fArr] of aktifSutunlar) {
        const val = fk.startsWith("ek:")
          ? r.ek_alanlar?.[fk.slice(3)]
          : (r as Record<string, unknown>)[fk];
        if (!sutunFiltreUygun(val, fArr)) return false;
      }
      for (const [fk, aralik] of Object.entries(sutunAralikFiltreler)) {
        if (!aralik?.min && !aralik?.max) continue;
        const val = fk.startsWith("ek:")
          ? r.ek_alanlar?.[fk.slice(3)]
          : (r as Record<string, unknown>)[fk];
        if (!sutunAralikUygun(val, aralik)) return false;
      }
      if (!q) return true;
      return (
        r.talep_no.toLowerCase().includes(q) ||
        r.ilce.toLowerCase().includes(q) ||
        (r.mahalle || "").toLowerCase().includes(q) ||
        (r.trafo_adi || "").toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (crmSirala === "tarih_desc") return parseTrDateNum(b.talep_tarihi) - parseTrDateNum(a.talep_tarihi) || b.id - a.id;
      if (crmSirala === "tarih_asc") return parseTrDateNum(a.talep_tarihi) - parseTrDateNum(b.talep_tarihi) || a.id - b.id;
      if (crmSirala === "ilce_asc") return a.ilce.localeCompare(b.ilce, "tr-TR");
      if (crmSirala === "surec_asc") return a.surec.localeCompare(b.surec, "tr-TR");
      if (crmSirala === "durum_asc") return a.durum.localeCompare(b.durum, "tr-TR");
      if (crmSirala === "talep_asc") return a.talep_no.localeCompare(b.talep_no, "tr-TR", { numeric: true });
      if (crmSirala === "talep_desc") return b.talep_no.localeCompare(a.talep_no, "tr-TR", { numeric: true });
      return 0;
    });
  }, [yilCrmler, arama, ilceFiltre, surecFiltre, crmSirala, ekAlanFiltre, sutunFiltreler, sutunAralikFiltreler, sadeceCiftKayit, ciftKayitIds.crm]);

  const filtreliAydinlatma = useMemo(() => {
    const q = arama.trim().toLowerCase();
    const aktifEkFiltreler = Object.entries(ekAlanFiltre).filter(([, v]) => v && v !== "TÜMÜ");
    const aktifSutunlar = Object.entries(sutunFiltreler).filter(([, arr]) => arr.length > 0);
    const list = yilAydinlatmalar.filter((r) => {
      if (sadeceCiftKayit && !ciftKayitIds.aydinlatma.has(Number(r.id))) return false;
      if (ilceFiltre !== "TÜMÜ" && r.ilce !== ilceFiltre) return false;
      if (aydDurumFiltre !== "TÜMÜ" && r.durum !== aydDurumFiltre) return false;
      for (const [k, v] of aktifEkFiltreler) {
        if ((r.ek_alanlar?.[k] || "") !== v) return false;
      }
      for (const [fk, fArr] of aktifSutunlar) {
        const val = fk.startsWith("ek:")
          ? r.ek_alanlar?.[fk.slice(3)]
          : (r as Record<string, unknown>)[fk];
        if (!sutunFiltreUygun(val, fArr)) return false;
      }
      for (const [fk, aralik] of Object.entries(sutunAralikFiltreler)) {
        if (!aralik?.min && !aralik?.max) continue;
        const val = fk.startsWith("ek:")
          ? r.ek_alanlar?.[fk.slice(3)]
          : (r as Record<string, unknown>)[fk];
        if (!sutunAralikUygun(val, aralik)) return false;
      }
      if (!q) return true;
      return (
        r.is_emri_no.toLowerCase().includes(q) ||
        r.ilce.toLowerCase().includes(q) ||
        (r.adres || "").toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (aydSirala === "bekleme_desc") return Number(b.bekleme_suresi_gun) - Number(a.bekleme_suresi_gun) || b.id - a.id;
      if (aydSirala === "bekleme_asc") return Number(a.bekleme_suresi_gun) - Number(b.bekleme_suresi_gun) || a.id - b.id;
      if (aydSirala === "is_emri_asc") return a.is_emri_no.localeCompare(b.is_emri_no, "tr-TR", { numeric: true });
      if (aydSirala === "is_emri_desc") return b.is_emri_no.localeCompare(a.is_emri_no, "tr-TR", { numeric: true });
      if (aydSirala === "ilce_asc") return a.ilce.localeCompare(b.ilce, "tr-TR");
      if (aydSirala === "durum_asc") return a.durum.localeCompare(b.durum, "tr-TR");
      return 0;
    });
  }, [yilAydinlatmalar, arama, ilceFiltre, aydDurumFiltre, aydSirala, ekAlanFiltre, sutunFiltreler, sutunAralikFiltreler, sadeceCiftKayit, ciftKayitIds.aydinlatma]);

  const filtreliHucreler = useMemo(() => {
    const q = arama.trim().toLowerCase();
    const aktifEkFiltreler = Object.entries(ekAlanFiltre).filter(([, v]) => v && v !== "TÜMÜ");
    const aktifSutunlar = Object.entries(sutunFiltreler).filter(([, arr]) => arr.length > 0);
    const list = yilHucreler.filter((r) => {
      if (sadeceCiftKayit && !ciftKayitIds.hucreler.has(Number(r.id))) return false;
      if (ilceFiltre !== "TÜMÜ" && r.ilce !== ilceFiltre) return false;
      if (hucreDurumFiltre !== "TÜMÜ" && r.durum !== hucreDurumFiltre) return false;
      for (const [k, v] of aktifEkFiltreler) {
        if ((r.ek_alanlar?.[k] || "") !== v) return false;
      }
      for (const [fk, fArr] of aktifSutunlar) {
        const val = fk.startsWith("ek:")
          ? r.ek_alanlar?.[fk.slice(3)]
          : (r as Record<string, unknown>)[fk];
        if (!sutunFiltreUygun(val, fArr)) return false;
      }
      for (const [fk, aralik] of Object.entries(sutunAralikFiltreler)) {
        if (!aralik?.min && !aralik?.max) continue;
        const val = fk.startsWith("ek:")
          ? r.ek_alanlar?.[fk.slice(3)]
          : (r as Record<string, unknown>)[fk];
        if (!sutunAralikUygun(val, aralik)) return false;
      }
      if (!q) return true;
      return (
        r.trafo_id.toLowerCase().includes(q) ||
        r.trafo_adi.toLowerCase().includes(q) ||
        r.hucre_tipi.toLowerCase().includes(q) ||
        r.ilce.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (hucreSirala === "id_desc") return b.id - a.id;
      if (hucreSirala === "id_asc") return a.id - b.id;
      if (hucreSirala === "ilce_asc") return a.ilce.localeCompare(b.ilce, "tr-TR");
      if (hucreSirala === "trafo_asc") return a.trafo_adi.localeCompare(b.trafo_adi, "tr-TR", { numeric: true });
      if (hucreSirala === "tip_asc") return a.hucre_tipi.localeCompare(b.hucre_tipi, "tr-TR");
      if (hucreSirala === "durum_asc") return a.durum.localeCompare(b.durum, "tr-TR");
      return 0;
    });
  }, [yilHucreler, arama, ilceFiltre, hucreDurumFiltre, hucreSirala, ekAlanFiltre, sutunFiltreler, sutunAralikFiltreler, sadeceCiftKayit, ciftKayitIds.hucreler]);

  const filtreliDinamik = useMemo(() => {
    const q = arama.trim().toLowerCase();
    const alanlar = dinamikAlanlar.filter((a) => a.modul_kodu === aktifGorunum);
    const ilceAlanKodlari = alanlar.filter((a) => isIlceAlani(a)).map((a) => a.alan_kodu);
    const tarihAlanKodlari = getDinamikTarihKodlari(aktifGorunum);

    const list = dinamikKayitlar.filter((r) => {
      if (yilFiltre !== "TÜMÜ") {
        const val = tarihAlanKodlari.map((k) => r.veriler?.[k]).find((v) => v && String(v).trim() !== "");
        const y = extractYear(val) || extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
        if (y !== yilFiltre) return false;
      }
      if (sadeceCiftKayit && !ciftKayitIds.dinamik.has(Number(r.id))) return false;
      if (ilceFiltre !== "TÜMÜ") {
        const satirIlce =
          r.ilce ||
          ilceAlanKodlari.map((k) => r.veriler?.[k]).find((v) => v && String(v).trim() !== "") ||
          "";
        if (String(satirIlce).trim().toLocaleUpperCase("tr-TR") !== ilceFiltre.trim().toLocaleUpperCase("tr-TR")) {
          return false;
        }
      }
      for (const [kod, fVal] of Object.entries(dinamikAlanFiltre)) {
        if (fVal && fVal !== "TÜMÜ") {
          if (String(r.veriler?.[kod] || "") !== fVal) return false;
        }
      }
      for (const [fk, fArr] of Object.entries(sutunFiltreler)) {
        if (fArr.length > 0 && fk.startsWith("dyn:")) {
          const val = r.veriler?.[fk.slice(4)];
          if (!sutunFiltreUygun(val, fArr)) return false;
        }
      }
      for (const [fk, aralik] of Object.entries(sutunAralikFiltreler)) {
        if (fk.startsWith("dyn:") && (aralik?.min || aralik?.max)) {
          const val = r.veriler?.[fk.slice(4)];
          if (!sutunAralikUygun(val, aralik)) return false;
        }
      }
      if (!q) return true;
      return (
        (r.ilce || "").toLowerCase().includes(q) ||
        Object.values(r.veriler || {}).some((v) => String(v).toLowerCase().includes(q))
      );
    });

    const seciliAlan = alanlar.find((a) => a.alan_kodu === dinamikSirala.alan);
    const dir = dinamikSirala.yon === "asc" ? 1 : -1;

    return [...list].sort((a, b) => {
      if (dinamikSirala.alan === "__id") {
        return dir * (a.id - b.id);
      }
      const valA = String(a.veriler?.[dinamikSirala.alan] || "").trim();
      const valB = String(b.veriler?.[dinamikSirala.alan] || "").trim();
      if (!valA && !valB) return 0;
      if (!valA) return 1;
      if (!valB) return -1;

      if (seciliAlan?.alan_tipi === "date") {
        return dir * (parseTrDateNum(valA) - parseTrDateNum(valB));
      }
      const numA = parseSayiDegeri(valA);
      const numB = parseSayiDegeri(valB);
      if (numA !== null && numB !== null) {
        return dir * (numA - numB);
      }
      return dir * valA.localeCompare(valB, "tr-TR", { numeric: true });
    });
  }, [dinamikKayitlar, dinamikAlanlar, aktifGorunum, arama, ilceFiltre, yilFiltre, dinamikAlanFiltre, dinamikSirala, sutunFiltreler, sutunAralikFiltreler, sadeceCiftKayit, ciftKayitIds.dinamik]);

  async function guncelle(endpoint: string, payload: Record<string, unknown>) {
    const id = payload.id !== undefined && payload.id !== null ? Number(payload.id) : null;
    const eskiCrm = id && endpoint === "/api/crm" ? crmler.find((r) => Number(r.id) === id) : undefined;
    const eskiAyd = id && endpoint === "/api/aydinlatma" ? aydinlatmalar.find((r) => Number(r.id) === id) : undefined;
    const eskiHuc = id && endpoint === "/api/hucreler" ? hucreler.find((r) => Number(r.id) === id) : undefined;
    const eskiDyn = id && endpoint === "/api/dinamik/kayitlar" ? dinamikKayitlar.find((r) => Number(r.id) === id) : undefined;

    // Anında ekranda göster (Number() karşılaştırmasıyla string/number ID uyuşmazlığını önler)
    if (id !== null && endpoint === "/api/crm") {
      setCrmler((prev) =>
        prev.map((r) =>
          Number(r.id) === id
            ? {
                ...r,
                ...(payload.surec !== undefined ? { surec: String(payload.surec) } : {}),
                ...(payload.durum !== undefined ? { durum: String(payload.durum) } : {}),
              }
            : r
        )
      );
    } else if (id !== null && endpoint === "/api/aydinlatma") {
      setAydinlatmalar((prev) =>
        prev.map((r) =>
          Number(r.id) === id
            ? {
                ...r,
                ...(payload.durum !== undefined ? { durum: String(payload.durum) } : {}),
              }
            : r
        )
      );
    } else if (id !== null && endpoint === "/api/hucreler") {
      setHucreler((prev) =>
        prev.map((r) =>
          Number(r.id) === id
            ? {
                ...r,
                ...(payload.hucre_tipi !== undefined ? { hucre_tipi: String(payload.hucre_tipi) } : {}),
                ...(payload.durum !== undefined ? { durum: String(payload.durum) } : {}),
              }
            : r
        )
      );
    } else if (id !== null && endpoint === "/api/dinamik/kayitlar" && payload.veriler && typeof payload.veriler === "object") {
      const yeniAlanlar = payload.veriler as Record<string, string>;
      setDinamikKayitlar((prev) =>
        prev.map((r) =>
          Number(r.id) === id
            ? {
                ...r,
                veriler: { ...(r.veriler || {}), ...yeniAlanlar },
              }
            : r
        )
      );
    }

    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Güncelleme başarısız");

      if (id !== null && json.guncelleme_tarihi) {
        const yeniTarih = String(json.guncelleme_tarihi);
        if (endpoint === "/api/crm") {
          setCrmler((prev) => prev.map((r) => (Number(r.id) === id ? { ...r, guncelleme_tarihi: yeniTarih } : r)));
        } else if (endpoint === "/api/aydinlatma") {
          setAydinlatmalar((prev) => prev.map((r) => (Number(r.id) === id ? { ...r, guncelleme_tarihi: yeniTarih } : r)));
        } else if (endpoint === "/api/hucreler") {
          setHucreler((prev) => prev.map((r) => (Number(r.id) === id ? { ...r, guncelleme_tarihi: yeniTarih } : r)));
        } else if (endpoint === "/api/dinamik/kayitlar") {
          setDinamikKayitlar((prev) => prev.map((r) => (Number(r.id) === id ? { ...r, guncelleme_tarihi: yeniTarih } : r)));
        }
      } else if (endpoint === "/api/admin/kullanicilar" && kullanici) {
        await verileriYukle(kullanici);
      }
    } catch (err: unknown) {
      if (id !== null && endpoint === "/api/crm" && eskiCrm) {
        setCrmler((prev) => prev.map((r) => (Number(r.id) === id ? eskiCrm : r)));
      } else if (id !== null && endpoint === "/api/aydinlatma" && eskiAyd) {
        setAydinlatmalar((prev) => prev.map((r) => (Number(r.id) === id ? eskiAyd : r)));
      } else if (id !== null && endpoint === "/api/hucreler" && eskiHuc) {
        setHucreler((prev) => prev.map((r) => (Number(r.id) === id ? eskiHuc : r)));
      } else if (id !== null && endpoint === "/api/dinamik/kayitlar" && eskiDyn) {
        setDinamikKayitlar((prev) => prev.map((r) => (Number(r.id) === id ? eskiDyn : r)));
      }
      alert(err instanceof Error ? err.message : "Güncelleme sırasında hata oluştu.");
    }
  }

  async function gtSenkronizeEt() {
    setGtSyncYukleniyor(true);
    setGtSyncMesaj(null);
    try {
      const res = await fetch("/api/goruntulu-teyit/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Senkronizasyon başarısız.");
      setGtSyncMesaj(
        `Supabase senkronizasyonu tamamlandı: ${json.toplamSupabase} hafta tarandı (${json.eklenen} yeni, ${json.guncellenen} güncellendi).`
      );
      if (kullanici) await verileriYukle(kullanici);
    } catch (err: unknown) {
      setGtSyncMesaj(err instanceof Error ? err.message : "Senkronizasyon hatası.");
    } finally {
      setGtSyncYukleniyor(false);
    }
  }

  async function kayitSil(endpoint: string, id: number, etiket?: string) {
    if (!confirm(`${etiket ? `"${etiket}" kaydını` : "Bu kaydı"} silmek istediğinize emin misiniz?`)) return;
    let geriPayload: Record<string, unknown> | null = null;
    if (endpoint === "/api/crm") {
      const r = crmler.find((x) => Number(x.id) === Number(id));
      if (r) {
        const ilceObj = ilceler.find((i) => i.ad === r.ilce);
        geriPayload = {
          ilce_id: r.ilce_id ?? ilceObj?.id ?? "",
          talep_no: r.talep_no,
          mahalle: r.mahalle || "",
          trafo_adi: r.trafo_adi || "",
          talep_tarihi: r.talep_tarihi || "",
          surec: r.surec,
          durum: r.durum,
          ek_alanlar: r.ek_alanlar || {},
        };
      }
    } else if (endpoint === "/api/aydinlatma") {
      const r = aydinlatmalar.find((x) => Number(x.id) === Number(id));
      if (r) {
        const ilceObj = ilceler.find((i) => i.ad === r.ilce);
        geriPayload = {
          ilce_id: r.ilce_id ?? ilceObj?.id ?? "",
          is_emri_no: r.is_emri_no,
          adres: r.adres || "",
          bekleme_suresi_gun: r.bekleme_suresi_gun ?? 0,
          durum: r.durum,
          ek_alanlar: r.ek_alanlar || {},
        };
      }
    } else if (endpoint === "/api/hucreler") {
      const r = hucreler.find((x) => Number(x.id) === Number(id));
      if (r) {
        const ilceObj = ilceler.find((i) => i.ad === r.ilce);
        geriPayload = {
          ilce_id: r.ilce_id ?? ilceObj?.id ?? "",
          trafo_id: r.trafo_id,
          trafo_adi: r.trafo_adi,
          hucre_tipi: r.hucre_tipi,
          durum: r.durum,
          ek_alanlar: r.ek_alanlar || {},
        };
      }
    } else if (endpoint === "/api/dinamik/kayitlar") {
      const r = dinamikKayitlar.find((x) => Number(x.id) === Number(id));
      if (r) {
        geriPayload = {
          modul_kodu: r.modul_kodu,
          ilce_id: r.ilce_id ?? "",
          veriler: r.veriler || {},
        };
      }
    }

    try {
      const res = await fetch(endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kayıt silinemedi.");
      if (kullanici) await verileriYukle(kullanici);
      if (geriPayload) {
        setGeriAlBildirim({
          etiket: etiket || "Kayıt",
          endpoint,
          payload: geriPayload,
        });
        setTimeout(() => {
          setGeriAlBildirim((cur) => (cur && cur.payload === geriPayload ? null : cur));
        }, 8500);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Silme sırasında hata oluştu.");
    }
  }

  function toggleSecili(id: number) {
    setSeciliIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleTumunuSec(gorunenIds: number[]) {
    const hepsiSecili = gorunenIds.length > 0 && gorunenIds.every((id) => seciliIds.includes(id));
    setSeciliIds(hepsiSecili ? [] : gorunenIds);
  }

  function seciliIlceOzeti(endpoint: string): Array<[string, number]> {
    const idSet = new Set(seciliIds);
    const kaynak: Array<{ id: number; ilce?: string | null }> =
      endpoint.includes("/api/crm")
        ? crmler
        : endpoint.includes("/api/aydinlatma")
        ? aydinlatmalar
        : endpoint.includes("/api/hucreler")
        ? hucreler
        : dinamikKayitlar;
    const map = new Map<string, number>();
    kaynak.forEach((r) => {
      if (!idSet.has(r.id)) return;
      const ad = String(r.ilce || "BELİRSİZ").trim().toLocaleUpperCase("tr-TR") || "BELİRSİZ";
      map.set(ad, (map.get(ad) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr-TR"));
  }

  function topluSil(endpoint: string) {
    if (seciliIds.length === 0) return;
    setTopluOnay({
      tip: "sil",
      endpoint,
      ozet: "Seçili kayıtlar kalıcı olarak silinecek.",
      adet: seciliIds.length,
      ilceler: seciliIlceOzeti(endpoint),
    });
  }

  function topluGuncelle(endpoint: string, payload: Record<string, unknown>) {
    if (seciliIds.length === 0) return;
    let ozet = "Seçili kayıtlar toplu olarak güncellenecek.";
    if (typeof payload.durum === "string" && payload.durum) {
      ozet = `Durum → "${payload.durum}" olarak güncellenecek.`;
    } else if (payload.veriler && typeof payload.veriler === "object") {
      const entries = Object.entries(payload.veriler as Record<string, unknown>);
      if (entries.length > 0) {
        const [k, v] = entries[0];
        const alanAd = modulAlanlari(aktifGorunum).find((a) => a.alan_kodu === k)?.alan_adi || k;
        ozet = `${alanAd} → "${String(v || "(Boş)")}" olarak güncellenecek.`;
      }
    }
    setTopluOnay({
      tip: "guncelle",
      endpoint,
      payload,
      ozet,
      adet: seciliIds.length,
      ilceler: seciliIlceOzeti(endpoint),
    });
  }

  async function topluOnayYurut() {
    if (!topluOnay) return;
    const islem = topluOnay;
    setTopluOnay(null);
    setTopluIslemYukleniyor(true);
    try {
      const res = await fetch(islem.endpoint, {
        method: islem.tip === "sil" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          islem.tip === "sil" ? { ids: seciliIds } : { ids: seciliIds, ...(islem.payload || {}) }
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || (islem.tip === "sil" ? "Toplu silme başarısız." : "Toplu güncelleme başarısız."));
      setSeciliIds([]);
      if (islem.tip === "sil") {
        setSadeceCiftKayit(false);
      } else {
        setTopluDurum("");
      }
      if (kullanici) await verileriYukle(kullanici);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Toplu işlem sırasında hata oluştu.");
    } finally {
      setTopluIslemYukleniyor(false);
    }
  }

  function excelDisaAktar(modul: string, sadeceSecili = false) {
    const tarihDamga = new Date().toISOString().slice(0, 10);
    const seciliSet = new Set(seciliIds);
    const seciliMod = sadeceSecili && seciliSet.size > 0;
    const dosyaEk = seciliMod ? "_Secili" : "";
    const kapsamEtiket = seciliMod ? `Seçili Kayıtlar` : `İlçe Filtresi: ${ilceFiltre}`;
    if (modul === "crm") {
      const kaynak = seciliMod ? filtreliCrm.filter((r) => seciliSet.has(r.id)) : filtreliCrm;
      const ekAlanlar = modulAlanlari("crm");
      const headers = ["Talep No", "İlçe", "Mahalle", "Trafo / Tesis", "Tarih", "Süreç", "Durum", ...ekAlanlar.map((a) => a.alan_adi)];
      const rows = kaynak.map((r) => [
        r.talep_no,
        r.ilce,
        r.mahalle || "",
        r.trafo_adi || "",
        r.talep_tarihi || "",
        r.surec,
        r.durum,
        ...ekAlanlar.map((a) => r.ek_alanlar?.[a.alan_kodu] || ""),
      ]);
      exportRowsToXlsx(`CRM_Surecleri${dosyaEk}_${tarihDamga}.xlsx`, headers, rows, {
        title: "SİSTEM İŞLETME PORTALI — CRM SÜREÇLERİ",
        subtitle: `Tarih: ${tarihDamga} • Kayıt Sayısı: ${rows.length} • ${kapsamEtiket}`,
        theme: "sky",
        sheetName: "CRM Süreçleri",
        summaryRow: ["TOPLAM", `${rows.length} Talep`, "", "", "", "", ""],
      });
    } else if (modul === "aydinlatma") {
      const kaynak = seciliMod ? filtreliAydinlatma.filter((r) => seciliSet.has(r.id)) : filtreliAydinlatma;
      const ekAlanlar = modulAlanlari("aydinlatma");
      const headers = ["İş Emri No", "İlçe", "Mahalle / Köy", "Bekleme (Gün)", "Durum", ...ekAlanlar.map((a) => a.alan_adi)];
      const rows = kaynak.map((r) => [
        r.is_emri_no,
        r.ilce,
        r.adres || "",
        Number(r.bekleme_suresi_gun || 0),
        r.durum,
        ...ekAlanlar.map((a) => r.ek_alanlar?.[a.alan_kodu] || ""),
      ]);
      const toplamBekleme = rows.reduce((s, r) => s + (typeof r[3] === "number" ? r[3] : 0), 0);
      const ortBekleme = rows.length > 0 ? Math.round((toplamBekleme / rows.length) * 100) / 100 : 0;
      exportRowsToXlsx(`Bekleyen_Aydinlatmalar${dosyaEk}_${tarihDamga}.xlsx`, headers, rows, {
        title: "SİSTEM İŞLETME PORTALI — BEKLEYEN AYDINLATMALAR",
        subtitle: `Tarih: ${tarihDamga} • Toplam İş Emri: ${rows.length} • ${kapsamEtiket}`,
        theme: "amber",
        sheetName: "Aydınlatmalar",
        summaryRow: ["TOPLAM", `${rows.length} İş Emri`, "", `Ort: ${ortBekleme} gün`, ""],
      });
    } else if (modul === "hucreler") {
      const kaynak = seciliMod ? filtreliHucreler.filter((r) => seciliSet.has(r.id)) : filtreliHucreler;
      const ekAlanlar = modulAlanlari("hucreler");
      const headers = ["Sıra No", "İlçe", "Trafo ID", "Trafo Adı", "Hücre Tipi", "Durum", ...ekAlanlar.map((a) => a.alan_adi)];
      const rows = kaynak.map((r, idx) => [
        idx + 1,
        r.ilce,
        r.trafo_id,
        r.trafo_adi,
        r.hucre_tipi,
        r.durum,
        ...ekAlanlar.map((a) => r.ek_alanlar?.[a.alan_kodu] || ""),
      ]);
      exportRowsToXlsx(`Arizali_Hucreler${dosyaEk}_${tarihDamga}.xlsx`, headers, rows, {
        title: "SİSTEM İŞLETME PORTALI — ARIZALI HÜCRELER",
        subtitle: `Tarih: ${tarihDamga} • Kayıt Sayısı: ${rows.length} • ${kapsamEtiket}`,
        theme: "rose",
        sheetName: "Arızalı Hücreler",
        summaryRow: ["TOPLAM", `${rows.length} Arıza`, "", "", "", ""],
      });
    } else {
      const modObj = dinamikModuller.find((m) => m.modul_kodu === modul);
      const alanlar = modulAlanlari(modul);
      const headers = alanlar.map((a) => a.alan_adi);
      const kaynak = seciliMod ? filtreliDinamik.filter((r) => seciliSet.has(r.id)) : filtreliDinamik;
      const rows = kaynak.map((r) => alanlar.map((a) => r.veriler?.[a.alan_kodu] || ""));
      const dynSummary = alanlar.map((a, idx) => {
        const ozet = sutunOzetHesapla(kaynak.map((r) => r.veriler?.[a.alan_kodu]));
        if (ozet) return `Σ ${formatOzetSayi(ozet.toplam)} (Ort: ${formatOzetSayi(ozet.ort)})`;
        if (idx === 0) return `TOPLAM (${rows.length} kayıt)`;
        return "";
      });
      exportRowsToXlsx(`${(modObj?.ad || modul).replace(/\s+/g, "_")}${dosyaEk}_${tarihDamga}.xlsx`, headers, rows, {
        title: `SİSTEM İŞLETME PORTALI — ${(modObj?.ad || modul).toLocaleUpperCase("tr-TR")}`,
        subtitle: `Tarih: ${tarihDamga} • Kayıt Sayısı: ${rows.length} • ${kapsamEtiket}`,
        theme: "emerald",
        sheetName: (modObj?.ad || modul).slice(0, 31),
        summaryRow: dynSummary,
      });
    }
  }

  function raporOnizlemeAc(modul: string, mod: "pdf" | "excel", sadeceSecili = false) {
    const seciliSet = new Set(seciliIds);
    const seciliMod = sadeceSecili && seciliSet.size > 0;
    const filtreOzet: string[] = [];
    if (yilFiltre && yilFiltre !== "TÜMÜ") filtreOzet.push(`Yıl: ${yilFiltre}`);
    if (ilceFiltre && ilceFiltre !== "TÜMÜ") filtreOzet.push(`İlçe: ${ilceFiltre}`);
    if (arama.trim()) filtreOzet.push(`Arama: "${arama.trim()}"`);
    if (seciliMod) filtreOzet.push(`Sadece Seçili (${seciliSet.size} kayıt)`);

    const hazirlayan = kullanici?.ad_soyad || kullanici?.eposta || "Sistem Kullanıcısı";

    let data: RaporPreviewData;
    if (modul === "crm") {
      const kaynak = seciliMod ? filtreliCrm.filter((r) => seciliSet.has(r.id)) : filtreliCrm;
      const ekAlanlar = modulAlanlari("crm");
      const headers = ["Talep No", "İlçe", "Mahalle", "Trafo / Tesis", "Tarih", "Süreç", "Durum", ...ekAlanlar.map((a) => a.alan_adi)];
      const rows = kaynak.map((r) => [
        String(r.talep_no || ""),
        String(r.ilce || ""),
        String(r.mahalle || ""),
        String(r.trafo_adi || ""),
        formatSayiHucre(r.talep_tarihi),
        String(r.surec || ""),
        String(r.durum || ""),
        ...ekAlanlar.map((a) => formatSayiHucre(r.ek_alanlar?.[a.alan_kodu])),
      ]);
      data = {
        modul,
        modulBaslik: "CRM SÜREÇLERİ",
        altBaslik: "İlave trafo, güç artışı, AG kol ve emniyet mesafesi takibi",
        headers,
        rows,
        filtreOzet,
        hazirlayan,
        sadeceSecili: seciliMod,
      };
    } else if (modul === "aydinlatma") {
      const kaynak = seciliMod ? filtreliAydinlatma.filter((r) => seciliSet.has(r.id)) : filtreliAydinlatma;
      const ekAlanlar = modulAlanlari("aydinlatma");
      const headers = ["İş Emri No", "İlçe", "Mahalle / Köy", "Bekleme (Gün)", "Durum", ...ekAlanlar.map((a) => a.alan_adi)];
      const rows = kaynak.map((r) => [
        String(r.is_emri_no || ""),
        String(r.ilce || ""),
        String(r.adres || ""),
        String(Number(r.bekleme_suresi_gun || 0)),
        String(r.durum || ""),
        ...ekAlanlar.map((a) => formatSayiHucre(r.ek_alanlar?.[a.alan_kodu])),
      ]);
      data = {
        modul,
        modulBaslik: "BEKLEYEN AYDINLATMALAR",
        altBaslik: "Günlük bekleyen aydınlatma iş emirleri ve ilçe bekleme metrikleri",
        headers,
        rows,
        filtreOzet,
        hazirlayan,
        sadeceSecili: seciliMod,
      };
    } else if (modul === "hucreler") {
      const kaynak = seciliMod ? filtreliHucreler.filter((r) => seciliSet.has(r.id)) : filtreliHucreler;
      const ekAlanlar = modulAlanlari("hucreler");
      const headers = ["Sıra No", "İlçe", "Trafo ID", "Trafo Adı", "Hücre Tipi", "Durum", ...ekAlanlar.map((a) => a.alan_adi)];
      const rows = kaynak.map((r, idx) => [
        String(idx + 1),
        String(r.ilce || ""),
        String(r.trafo_id || ""),
        String(r.trafo_adi || ""),
        String(r.hucre_tipi || ""),
        String(r.durum || ""),
        ...ekAlanlar.map((a) => formatSayiHucre(r.ek_alanlar?.[a.alan_kodu])),
      ]);
      data = {
        modul,
        modulBaslik: "ARIZALI HÜCRELER",
        altBaslik: "Trafo bazlı arızalı hücre envanteri ve onarım durumu",
        headers,
        rows,
        filtreOzet,
        hazirlayan,
        sadeceSecili: seciliMod,
      };
    } else {
      const modObj = dinamikModuller.find((m) => m.modul_kodu === modul);
      const alanlar = modulAlanlari(modul);
      const headers = alanlar.map((a) => a.alan_adi);
      const kaynak = seciliMod ? filtreliDinamik.filter((r) => seciliSet.has(r.id)) : filtreliDinamik;
      const rows = kaynak.map((r) => alanlar.map((a) => formatSayiHucre(r.veriler?.[a.alan_kodu])));
      data = {
        modul,
        modulBaslik: (modObj?.ad || modul).toLocaleUpperCase("tr-TR"),
        altBaslik: modObj?.aciklama || "Özel operasyon modülü",
        headers,
        rows,
        filtreOzet,
        hazirlayan,
        sadeceSecili: seciliMod,
      };
    }

    setRaporOnizleme({ data, mod, sadeceSecili: seciliMod });
  }

  function raporIndirDropdown(modul: string) {
    return (
      <button
        type="button"
        onClick={() => raporOnizlemeAc(modul, "pdf")}
        className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-medium px-3.5 py-2.5 rounded-xl transition-colors"
      >
        <Download className="w-4 h-4" />
        Rapor İndir
      </button>
    );
  }

  function genelOzetRaporAc() {
    const hazirlayan = kullanici?.ad_soyad || kullanici?.eposta || "Sistem Kullanıcısı";
    const filtreOzet: string[] = [];
    if (yilFiltre && yilFiltre !== "TÜMÜ") filtreOzet.push(`Yıl: ${yilFiltre}`);
    if (ilceFiltre && ilceFiltre !== "TÜMÜ") filtreOzet.push(`İlçe: ${ilceFiltre}`);
    const headers = ["Modül", "Kayıt Sayısı", "Durum Özeti"];
    const rows: string[][] = [
      ["CRM SÜREÇLERİ", String(yilCrmler.length), `Güç Artışı: ${crmOzet.guc} • İlave Trafo: ${crmOzet.ilave}`],
      ["BEKLEYEN AYDINLATMALAR", String(yilAydinlatmalar.length), `Ort: ${aydOzet.ort.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} gün • Maks: ${aydOzet.maks.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} gün`],
      ["ARIZALI HÜCRELER", String(yilHucreler.length), "Trafo bazlı arızalı hücre envanteri"],
      ...dinamikModuller.map((m) => [
        m.ad,
        String(dinamikKayitSayilari[m.modul_kodu] ?? 0),
        m.aciklama || "Özel operasyon modülü",
      ]),
    ];
    setRaporOnizleme({
      data: {
        modul: "genel",
        modulBaslik: "DASHBOARD ÖZET RAPORU",
        altBaslik: "Tüm aktif modüllerin güncel kayıt özeti",
        headers,
        rows,
        filtreOzet,
        hazirlayan,
      },
      mod: "pdf",
      sadeceSecili: false,
    });
  }

  function satirBilgileriniKopyala(modul: string, row: Record<string, unknown>) {
    const satirlar: string[] = [];
    if (modul === "crm") {
      satirlar.push("*CRM SÜREÇLERİ*");
      const pairs: Array<[string, unknown]> = [
        ["Talep No", row.talep_no],
        ["İlçe", row.ilce],
        ["Mahalle", row.mahalle],
        ["Trafo / Tesis", row.trafo_adi],
        ["Tarih", formatSayiHucre(row.talep_tarihi)],
        ["Süreç", row.surec],
        ["Durum", row.durum],
      ];
      pairs.forEach(([k, v]) => {
        const val = String(v ?? "").trim();
        if (val && val !== "-") satirlar.push(`• ${k}: ${val}`);
      });
      const ek = (row.ek_alanlar || {}) as Record<string, unknown>;
      modulAlanlari("crm").forEach((a) => {
        const val = formatSayiHucre(ek[a.alan_kodu]).trim();
        if (val && val !== "-") satirlar.push(`• ${a.alan_adi}: ${val}`);
      });
    } else if (modul === "aydinlatma") {
      satirlar.push("*BEKLEYEN AYDINLATMA*");
      const pairs: Array<[string, unknown]> = [
        ["İş Emri No", row.is_emri_no],
        ["İlçe", row.ilce],
        ["Mahalle / Köy", row.adres],
        ["Bekleme (Gün)", row.bekleme_suresi_gun],
        ["Durum", row.durum],
      ];
      pairs.forEach(([k, v]) => {
        const val = String(v ?? "").trim();
        if (val && val !== "-") satirlar.push(`• ${k}: ${val}`);
      });
      const ek = (row.ek_alanlar || {}) as Record<string, unknown>;
      modulAlanlari("aydinlatma").forEach((a) => {
        const val = formatSayiHucre(ek[a.alan_kodu]).trim();
        if (val && val !== "-") satirlar.push(`• ${a.alan_adi}: ${val}`);
      });
    } else if (modul === "hucreler") {
      satirlar.push("*ARIZALI HÜCRE*");
      const pairs: Array<[string, unknown]> = [
        ["İlçe", row.ilce],
        ["Trafo ID", row.trafo_id],
        ["Trafo Adı", row.trafo_adi],
        ["Hücre Tipi", row.hucre_tipi],
        ["Durum", row.durum],
      ];
      pairs.forEach(([k, v]) => {
        const val = String(v ?? "").trim();
        if (val && val !== "-") satirlar.push(`• ${k}: ${val}`);
      });
      const ek = (row.ek_alanlar || {}) as Record<string, unknown>;
      modulAlanlari("hucreler").forEach((a) => {
        const val = formatSayiHucre(ek[a.alan_kodu]).trim();
        if (val && val !== "-") satirlar.push(`• ${a.alan_adi}: ${val}`);
      });
    } else {
      const modObj = dinamikModuller.find((m) => m.modul_kodu === modul);
      satirlar.push(`*${(modObj?.ad || modul).toLocaleUpperCase("tr-TR")}*`);
      const veriler = (row.veriler || {}) as Record<string, unknown>;
      modulAlanlari(modul).forEach((a) => {
        const val = formatSayiHucre(veriler[a.alan_kodu]).trim();
        if (val && val !== "-") satirlar.push(`• ${a.alan_adi}: ${val}`);
      });
    }
    const metin = satirlar.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(metin).then(
        () => { setKopyaBildirim("Kayıt bilgileri panoya kopyalandı."); setTimeout(() => setKopyaBildirim(null), 2600); },
        () => { setKopyaBildirim("Kopyalama başarısız oldu."); setTimeout(() => setKopyaBildirim(null), 2600); }
      );
    } else {
      setKopyaBildirim("Tarayıcı pano kopyalamayı desteklemiyor.");
    }
  }

  function hucreKopyaGizleGecikmeli() {
    if (hucreKopyaTimerRef.current) clearTimeout(hucreKopyaTimerRef.current);
    hucreKopyaTimerRef.current = setTimeout(() => {
      setHucreKopyaBtn(null);
    }, 150);
  }

  function hucreKopyaZamanlayiciIptal() {
    if (hucreKopyaTimerRef.current) {
      clearTimeout(hucreKopyaTimerRef.current);
      hucreKopyaTimerRef.current = null;
    }
  }

  async function metinPanoyaKopyala(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  function tabloHucreHover(e: React.MouseEvent<HTMLElement>) {
    hucreKopyaZamanlayiciIptal();
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest("[data-hucre-kopya-btn]")) return;
    const td = target.closest("tbody td") as HTMLTableCellElement | null;
    if (!td || td.colSpan > 1) {
      hucreKopyaGizleGecikmeli();
      return;
    }
    if (td.querySelector("input, select, button, textarea")) {
      hucreKopyaGizleGecikmeli();
      return;
    }
    const text = (td.innerText || td.textContent || "").trim();
    if (!text || text === "-" || text === "—") {
      hucreKopyaGizleGecikmeli();
      return;
    }
    const rect = td.getBoundingClientRect();
    if (rect.width < 48 || rect.height < 20) {
      hucreKopyaGizleGecikmeli();
      return;
    }
    setHucreKopyalandi(false);
    setHucreKopyaBtn({
      top: Math.max(8, Math.round(rect.top + rect.height / 2 - 12)),
      left: Math.min(window.innerWidth - 32, Math.round(rect.right - 28)),
      text,
    });
  }

  function tabloHucreTikla(e: React.MouseEvent<HTMLElement>) {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    // Dropdown, checkbox, buton ve link etkileşimlerini hiç bozma
    if (target.closest("button, input, select, textarea, a, label")) return;
    const td = target.closest("td") as HTMLTableCellElement | null;
    if (!td) return;
    // Boş tablo / yüklenme (colSpan) satırlarını yoksay
    if (td.colSpan > 1) return;
    const text = (td.textContent || "").trim();
    if (!text || text === "-") return;
    // Sadece gerçekten hücreye / satıra sığmayan (kesilen) metinlerde aç
    const icTasmaVar = Array.from(td.querySelectorAll("*")).some((el) => {
      const h = el as HTMLElement;
      return h.scrollWidth > h.clientWidth + 2 || h.scrollHeight > h.clientHeight + 2;
    });
    const tasmaVar = td.scrollWidth > td.clientWidth + 2 || td.scrollHeight > td.clientHeight + 2 || icTasmaVar;
    if (!tasmaVar) return;
    const table = td.closest("table");
    const th = table?.querySelectorAll("thead th")[td.cellIndex];
    const baslik = (th?.textContent || "Hücre İçeriği").replace(/[↑↓▲▼]/g, "").trim() || "Hücre İçeriği";
    setUzunHucre({ baslik, metin: text });
  }

  async function excelDosyaSec(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setExcelHata(null);
    setExcelSonuc(null);
    if (!file) return;
    setExcelDosyaAdi(file.name);
    try {
      const parsed = await parseExcelOrCsvFile(file);
      const mapped = mapAydinlatmaRows(parsed.rows);
      if (mapped.length === 0) {
        setExcelSatirlar([]);
        setExcelHata("Dosyada geçerli satır bulunamadı. 'İŞ EMRİ NO' ve 'İLÇE' sütunlarının olduğundan emin olun.");
        return;
      }
      setExcelSatirlar(mapped);
    } catch (err: unknown) {
      setExcelSatirlar([]);
      setExcelHata(err instanceof Error ? err.message : "Excel dosyası okunamadı.");
    }
  }

  async function excelVeritabaninaAktar() {
    if (excelSatirlar.length === 0) return;
    setExcelYukleniyor(true);
    setExcelHata(null);
    setExcelSonuc(null);
    try {
      const res = await fetch("/api/aydinlatma/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: excelSatirlar, mod: excelMod }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Aktarım başarısız.");
      const uyari = json.hataliIlceler?.length
        ? ` (Eşleşmeyen ilçeler: ${json.hataliIlceler.join(", ")})`
        : "";
      setExcelSonuc(
        `Aktarım tamamlandı: ${json.eklenen} eklendi, ${json.guncellenen} güncellendi, ${json.silinen} eski kayıt temizlendi, ${json.atlanan} atlandı.${uyari}`
      );
      if (kullanici) await verileriYukle(kullanici);
    } catch (err: unknown) {
      setExcelHata(err instanceof Error ? err.message : "Aktarım sırasında hata oluştu.");
    } finally {
      setExcelYukleniyor(false);
    }
  }

  useEffect(() => {
    if (!detayHedef) {
      setDetayLoglar([]);
      return;
    }
    let iptal = false;
    setDetayLogYukleniyor(true);
    fetch(`/api/kayit-log?modul=${encodeURIComponent(detayHedef.modul)}&id=${encodeURIComponent(String(detayHedef.id))}`)
      .then((r) => (r.ok ? r.json() : { rows: [] }))
      .then((d) => {
        if (!iptal) setDetayLoglar(Array.isArray(d?.rows) ? d.rows : []);
      })
      .catch(() => {
        if (!iptal) setDetayLoglar([]);
      })
      .finally(() => {
        if (!iptal) setDetayLogYukleniyor(false);
      });
    return () => {
      iptal = true;
    };
  }, [detayHedef]);

  function evrenselExcelAc(modul: string, ad: string, isBuiltin: boolean) {
    setDinamikExcelHedef({ modul, ad, isBuiltin });
    setDinamikExcelDosyaAdi("");
    setDinamikExcelSayfalar([]);
    setDinamikExcelAktifSayfa("");
    setDinamikExcelBasliklar([]);
    setDinamikExcelSatirlar([]);
    setDinamikExcelHata(null);
    setDinamikExcelSonuc(null);
    setDinamikExcelMod("ekle");
    setDinamikExcelOtomatikSutun(true);
    setDinamikExcelModalAcik(true);
  }

  async function dinamikExcelDosyaSec(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setDinamikExcelHata(null);
    setDinamikExcelSonuc(null);
    if (!file) return;
    setDinamikExcelDosyaAdi(file.name);
    try {
      const parsed = await parseExcelOrCsvFile(file);
      if (parsed.rows.length === 0) {
        setDinamikExcelBasliklar([]);
        setDinamikExcelSatirlar([]);
        setDinamikExcelHata("Dosyada geçerli satır bulunamadı.");
        return;
      }
      setDinamikExcelSayfalar(parsed.sheets || []);
      setDinamikExcelAktifSayfa(parsed.activeSheet || "");
      setDinamikExcelColumnMap({});
      setDinamikExcelMapAcik(false);
      setDinamikExcelBasliklar(parsed.headers);
      setDinamikExcelSatirlar(parsed.rows);
    } catch (err: unknown) {
      setDinamikExcelBasliklar([]);
      setDinamikExcelSatirlar([]);
      setDinamikExcelHata(err instanceof Error ? err.message : "Excel dosyası okunamadı.");
    }
  }

  async function dinamikExcelVeritabaninaAktar(modulKodu: string, isBuiltin = false) {
    if (dinamikExcelSatirlar.length === 0) return;
    setDinamikExcelYukleniyor(true);
    setDinamikExcelHata(null);
    setDinamikExcelSonuc(null);
    try {
      const endpoint = isBuiltin ? "/api/modul/import" : "/api/dinamik/import";
      const payload = isBuiltin
        ? {
            modul: modulKodu,
            headers: dinamikExcelBasliklar,
            rows: dinamikExcelSatirlar,
            mod: dinamikExcelMod,
            otomatikSutun: dinamikExcelOtomatikSutun,
          }
        : {
            modul_kodu: modulKodu,
            headers: dinamikExcelBasliklar,
            rows: dinamikExcelSatirlar,
            mod: dinamikExcelMod,
            otomatikSutun: dinamikExcelOtomatikSutun,
            columnMap: dinamikExcelColumnMap,
          };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Aktarım başarısız.");
      const sutunBilgi = json.eklenenSutunlar > 0 ? `, ${json.eklenenSutunlar} yeni sütun oluşturuldu` : "";
      const silBilgi = json.silinen > 0 ? `, ${json.silinen} eski kayıt temizlendi` : "";
      setDinamikExcelSonuc(
        `Aktarım tamamlandı: ${json.eklenen} kayıt eklendi${silBilgi}${sutunBilgi}, ${json.atlanan} satır atlandı.`
      );
      if (kullanici) await verileriYukle(kullanici);
      if (!isBuiltin) await dinamikKayitlariYukle(modulKodu);
    } catch (err: unknown) {
      setDinamikExcelHata(err instanceof Error ? err.message : "Aktarım sırasında hata oluştu.");
    } finally {
      setDinamikExcelYukleniyor(false);
    }
  }

  const mukerrerUyarilar = useMemo(() => {
    if (!modalAcik || aktifGorunum === "admin") return [] as Array<{ alan: string; deger: string; adet: number; ornek?: string }>;
    const norm = (v: unknown) => String(v ?? "").trim().toLocaleUpperCase("tr-TR");
    const sonuclar: Array<{ alan: string; deger: string; adet: number; ornek?: string }> = [];

    if (aktifGorunum === "crm") {
      const val = norm(formData.talep_no);
      if (val) {
        const eslesen = crmler.filter((r) => !(duzenlenenId !== null && Number(r.id) === Number(duzenlenenId)) && norm(r.talep_no) === val);
        if (eslesen.length > 0) {
          sonuclar.push({
            alan: "Talep No",
            deger: String(formData.talep_no).trim(),
            adet: eslesen.length,
            ornek: [eslesen[0].ilce, eslesen[0].durum].filter(Boolean).join(" • "),
          });
        }
      }
    } else if (aktifGorunum === "aydinlatma") {
      const val = norm(formData.is_emri_no);
      if (val) {
        const eslesen = aydinlatmalar.filter((r) => !(duzenlenenId !== null && Number(r.id) === Number(duzenlenenId)) && norm(r.is_emri_no) === val);
        if (eslesen.length > 0) {
          sonuclar.push({
            alan: "İş Emri No",
            deger: String(formData.is_emri_no).trim(),
            adet: eslesen.length,
            ornek: [eslesen[0].ilce, eslesen[0].durum].filter(Boolean).join(" • "),
          });
        }
      }
    } else if (aktifGorunum === "hucreler") {
      const val = norm(formData.trafo_id);
      if (val) {
        const eslesen = hucreler.filter((r) => !(duzenlenenId !== null && Number(r.id) === Number(duzenlenenId)) && norm(r.trafo_id) === val);
        if (eslesen.length > 0) {
          sonuclar.push({
            alan: "Trafo ID",
            deger: String(formData.trafo_id).trim(),
            adet: eslesen.length,
            ornek: [eslesen[0].ilce, eslesen[0].durum].filter(Boolean).join(" • "),
          });
        }
      }
    } else if (!["genel", "ilce_karnesi", "goruntulu_teyit"].includes(aktifGorunum)) {
      const alanlar = modulAlanlari(aktifGorunum);
      const idRegex = /(\bno\b|_no\b|numara|numarası|numarasi|\bid\b|_id\b|\bkod\b|kodu|kofra|direk|abone|talep|iş[\s_]*emri|is[\s_]*emri|tesisat|saya[cç]|sayac|seri|barkod|ihbar|cbs|fider|hat[\s_]*id)/i;
      const dislaRegex = /(ilce|ilçe|tarih|durum|mahalle|sokak|cadde|aciklama|açıklama|\bnot\b|sira|sıra|telefon|tel\b|iletisim|iletişim|ad[\s_]*soyad|isim|bölge|bolge|isletme|işletme|tipi|cinsi|sonuc|sonuç|nedeni|sebep)/i;
      for (const a of alanlar) {
        const birlesik = `${a.alan_adi} ${a.alan_kodu}`;
        if (!idRegex.test(birlesik) || dislaRegex.test(birlesik)) continue;
        const raw = String(ekFormData[a.alan_kodu] ?? "").trim();
        const val = norm(raw);
        if (!val) continue;
        const eslesen = dinamikKayitlar.filter(
          (r) =>
            r.modul_kodu === aktifGorunum &&
            !(duzenlenenId !== null && Number(r.id) === Number(duzenlenenId)) &&
            norm((r.veriler || {})[a.alan_kodu]) === val
        );
        if (eslesen.length > 0) {
          const ilkV = eslesen[0].veriler || {};
          const ilkIlce = alanlar.find((x) => /il[cç]e/i.test(`${x.alan_adi} ${x.alan_kodu}`));
          const ilkDurum = alanlar.find((x) => /durum/i.test(`${x.alan_adi} ${x.alan_kodu}`));
          sonuclar.push({
            alan: a.alan_adi,
            deger: raw,
            adet: eslesen.length,
            ornek: [
              ilkIlce ? String(ilkV[ilkIlce.alan_kodu] || "").trim() : "",
              ilkDurum ? String(ilkV[ilkDurum.alan_kodu] || "").trim() : "",
            ]
              .filter(Boolean)
              .join(" • "),
          });
        }
      }
    }
    return sonuclar;
  }, [modalAcik, aktifGorunum, duzenlenenId, formData, ekFormData, crmler, aydinlatmalar, hucreler, dinamikKayitlar, dinamikAlanlar, secenekler]);

  function isTarihField(a: { alan_kodu: string; alan_adi: string; alan_tipi: string }): boolean {
    if (a.alan_tipi === "date") return true;
    if (a.alan_tipi !== "text") return false;
    const t = `${a.alan_adi} ${a.alan_kodu}`.toLocaleLowerCase("tr-TR").replace(/ı/g, "i");
    return (t.includes("tarih") || t.includes("date")) && !t.includes("saat") && !t.includes("süre") && !t.includes("sure");
  }

  function tarihInputDeger(raw?: string): string {
    const s = String(raw || "").trim();
    if (!s) return "";
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const tr = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (tr) return `${tr[3]}-${tr[2].padStart(2, "0")}-${tr[1].padStart(2, "0")}`;
    return "";
  }

  function isPanoDurumuAlani(a: { alan_kodu: string; alan_adi: string }): boolean {
    const t = `${a.alan_adi} ${a.alan_kodu}`.toLocaleLowerCase("tr-TR").replace(/ı/g, "i");
    return t.includes("pano") && t.includes("durum");
  }

  function panoDurumuFormatla(raw?: string): string {
    const s = String(raw || "").trim();
    if (!s || s === "-" || s === "—") return s;
    // Match two numbers separated by -, /, →, ->, or whitespace (with optional kVA)
    const two = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:kva)?\s*(?:->|→|-|–|—|\/|\s+)\s*(\d+(?:[.,]\d+)?)\s*(?:kva)?$/i);
    if (two) return `${two[1]} → ${two[2]} kVA`;
    const one = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:kva)?$/i);
    if (one) return `${one[1]} kVA`;
    return s;
  }

  function isPanoSeriAlani(a: { alan_kodu: string; alan_adi: string }): boolean {
    const t = `${a.alan_adi} ${a.alan_kodu}`.toLocaleLowerCase("tr-TR");
    return t.includes("pano") && t.includes("seri");
  }

  function islemTuruAlaniBul(alanlar: DinamikAlan[]): DinamikAlan | undefined {
    return alanlar.find((a) =>
      /islem.?t[uü]r|i[sş]lem.?t[uü]r|de[gğ]i[sş]im.?t[uü]r/i.test(`${a.alan_adi} ${a.alan_kodu}`)
    );
  }

  function panoSeriGizliMi(alanlar: DinamikAlan[], a: DinamikAlan, values: Record<string, string>): boolean {
    if (!isPanoSeriAlani(a)) return false;
    const turAlan = islemTuruAlaniBul(alanlar);
    if (!turAlan) return false;
    const turDeger = String(values[turAlan.alan_kodu] ?? "").trim().toLocaleLowerCase("tr-TR");
    return !turDeger.includes("pano");
  }

  async function yeniKayitGonder(e: React.FormEvent) {
    e.preventDefault();
    if (aktifGorunum !== "admin" && mukerrerUyarilar.length > 0) {
      const ozet = mukerrerUyarilar.map((u) => `${u.alan}: "${u.deger}" (${u.adet} kayıt)`).join("\n");
      if (!confirm(`Bu kayıtla aynı değere sahip mevcut kayıt(lar) var:\n\n${ozet}\n\nYine de kaydetmek istiyor musunuz?`)) {
        return;
      }
    }
    setKaydediliyor(true);
    setFormHata(null);
    const isOzelModul = !["genel", "ilce_karnesi", "crm", "aydinlatma", "hucreler", "goruntulu_teyit", "admin"].includes(aktifGorunum);
    const endpoint =
      aktifGorunum === "crm"
        ? "/api/crm"
        : aktifGorunum === "aydinlatma"
        ? "/api/aydinlatma"
        : aktifGorunum === "hucreler"
        ? "/api/hucreler"
        : aktifGorunum === "admin"
        ? "/api/admin/kullanicilar"
        : "/api/dinamik/kayitlar";

    const isEdit = duzenlenenId !== null && aktifGorunum !== "admin";
    const temizEkFormData: Record<string, string> = { ...ekFormData };
    if (isOzelModul) {
      const modalAlanlar = modulAlanlari(aktifGorunum);
      for (const a of modalAlanlar) {
        if (panoSeriGizliMi(modalAlanlar, a, temizEkFormData)) {
          temizEkFormData[a.alan_kodu] = "";
        } else if (isPanoDurumuAlani(a) && temizEkFormData[a.alan_kodu]) {
          temizEkFormData[a.alan_kodu] = panoDurumuFormatla(temizEkFormData[a.alan_kodu]);
        }
      }
    }
    const bodyPayload = isOzelModul
      ? isEdit
        ? { id: duzenlenenId, veriler: temizEkFormData, ...(duzenlenenGuncellemeTarihi ? { beklenen_guncelleme: duzenlenenGuncellemeTarihi } : {}) }
        : { modul_kodu: aktifGorunum, ilce_id: null, veriler: temizEkFormData }
      : aktifGorunum === "admin"
      ? formData
      : isEdit
      ? { id: duzenlenenId, ...formData, ek_alanlar: temizEkFormData, ...(duzenlenenGuncellemeTarihi ? { beklenen_guncelleme: duzenlenenGuncellemeTarihi } : {}) }
      : { ...formData, ek_alanlar: temizEkFormData };

    try {
      const res = await fetch(endpoint, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || (isEdit ? "Kayıt güncellenemedi." : "Kayıt eklenemedi."));
      const devamEt = !isEdit && kaydetVeYeniRef.current;
      kaydetVeYeniRef.current = false;
      setDuzenlenenId(null);
      setDuzenlenenGuncellemeTarihi(null);
      setFormKirli(false);
      if (devamEt) {
        setFormData({
          ilce_id: kullanici?.sorumlu_ilce_id
            ? String(kullanici.sorumlu_ilce_id)
            : ilceler[0]?.id
            ? String(ilceler[0].id)
            : "",
          surec: crmSurecListesi[0],
          hucre_tipi: hucreTipListesi[0],
          rol: "operator",
          sorumlu_ilce_id: "",
        });
        setEkFormData({});
        setFormHata(null);
        setKopyaBildirim("Kaydedildi! Yeni kayıt ekleyebilirsiniz.");
        setTimeout(() => setKopyaBildirim(null), 2600);
      } else {
        setModalAcik(false);
        setFormData({});
        setEkFormData({});
      }
      if (kullanici) await verileriYukle(kullanici);
    } catch (err: unknown) {
      setFormHata(err instanceof Error ? err.message : "Hata oluştu.");
    } finally {
      setKaydediliyor(false);
    }
  }

  async function sifreDegistir(e: React.FormEvent) {
    e.preventDefault();
    setSifreHata(null);
    setSifreBasari(null);
    if (yeniSifre !== yeniSifreTekrar) {
      setSifreHata("Yeni şifreler birbiriyle eşleşmiyor.");
      return;
    }
    setSifreKaydediliyor(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mevcut_sifre: mevcutSifre, yeni_sifre: yeniSifre }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Şifre değiştirilemedi.");
      setSifreBasari("Şifreniz başarıyla güncellendi.");
      setMevcutSifre("");
      setYeniSifre("");
      setYeniSifreTekrar("");
      setTimeout(() => {
        setSifreModalAcik(false);
        setSifreBasari(null);
      }, 1200);
    } catch (err: unknown) {
      setSifreHata(err instanceof Error ? err.message : "Hata oluştu.");
    } finally {
      setSifreKaydediliyor(false);
    }
  }

  async function kullaniciSil(u: AdminUserRow) {
    if (!confirm(`${u.ad_soyad} (${u.eposta}) kullanıcısını silmek istediğinize emin misiniz?`)) return;
    try {
      const res = await fetch("/api/admin/kullanicilar", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kullanıcı silinemedi.");
      if (kullanici) await verileriYukle(kullanici);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Silme sırasında hata oluştu.");
    }
  }

  function modalAc(hedef: string) {
    setDuzenlenenId(null);
    setDuzenlenenGuncellemeTarihi(null);
    setAktifGorunum(hedef);
    setFormData({
      ilce_id: kullanici?.sorumlu_ilce_id
        ? String(kullanici.sorumlu_ilce_id)
        : ilceler[0]?.id
        ? String(ilceler[0].id)
        : "",
      surec: crmSurecListesi[0],
      hucre_tipi: hucreTipListesi[0],
      rol: "operator",
      sorumlu_ilce_id: "",
    });
    setEkFormData({});
    setFormHata(null);
    setModalAcik(true);
  }

  function duzenleAc(hedef: string, row: Record<string, unknown>) {
    setDuzenlenenId(Number(row.id));
    setDuzenlenenGuncellemeTarihi(row.guncelleme_tarihi ? String(row.guncelleme_tarihi) : null);
    setAktifGorunum(hedef);
    const ilceObj = ilceler.find(
      (i) => i.ad.toLocaleUpperCase("tr-TR") === String(row.ilce || "").toLocaleUpperCase("tr-TR")
    );
    if (hedef === "crm") {
      setFormData({
        ilce_id: ilceObj ? String(ilceObj.id) : "",
        talep_no: String(row.talep_no || ""),
        mahalle: String(row.mahalle || ""),
        trafo_adi: String(row.trafo_adi || ""),
        talep_tarihi: tarihInputDeger(String(row.talep_tarihi || "")),
        surec: String(row.surec || crmSurecListesi[0] || ""),
        durum: String(row.durum || crmDurumListesi[0] || ""),
      });
      setEkFormData({ ...((row.ek_alanlar as Record<string, string>) || {}) });
    } else if (hedef === "aydinlatma") {
      setFormData({
        ilce_id: ilceObj ? String(ilceObj.id) : "",
        is_emri_no: String(row.is_emri_no || ""),
        adres: String(row.adres || ""),
        bekleme_suresi_gun: String(row.bekleme_suresi_gun ?? ""),
        durum: String(row.durum || aydDurumListesi[0] || ""),
      });
      setEkFormData({ ...((row.ek_alanlar as Record<string, string>) || {}) });
    } else if (hedef === "hucreler") {
      setFormData({
        ilce_id: ilceObj ? String(ilceObj.id) : "",
        trafo_id: String(row.trafo_id || ""),
        trafo_adi: String(row.trafo_adi || ""),
        hucre_tipi: String(row.hucre_tipi || hucreTipListesi[0] || ""),
        durum: String(row.durum || hucreDurumListesi[0] || ""),
      });
      setEkFormData({ ...((row.ek_alanlar as Record<string, string>) || {}) });
    } else {
      setFormData({});
      setEkFormData({ ...((row.veriler as Record<string, string>) || {}) });
    }
    setFormHata(null);
    setModalAcik(true);
  }

  function cogaltAc(hedef: string, row: Record<string, unknown>) {
    duzenleAc(hedef, row);
    setDuzenlenenId(null);
    setDuzenlenenGuncellemeTarihi(null);
  }

  useEffect(() => {
    function tusDinle(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setKomutArama("");
        setKomutAcik((prev) => !prev);
      } else if (e.key === "Escape") {
        setKomutAcik(false);
        setDetayHedef(null);
        setAcikIslemMenu(null);
        setProfilMenuAcik(false);
      }
    }
    function disariTikla() {
      setAcikIslemMenu(null);
      setProfilMenuAcik(false);
    }
    window.addEventListener("keydown", tusDinle);
    window.addEventListener("click", disariTikla);
    window.addEventListener("scroll", disariTikla, true);
    return () => {
      window.removeEventListener("keydown", tusDinle);
      window.removeEventListener("click", disariTikla);
      window.removeEventListener("scroll", disariTikla, true);
    };
  }, []);

  useEffect(() => {
    try {
      const savedDark = localStorage.getItem("portal_koyu_mod") === "1";
      const savedDar = localStorage.getItem("portal_menu_dar") === "1";
      if (savedDark) {
        setKoyuMod(true);
        document.documentElement.classList.add("dark-portal");
      }
      if (savedDar) setMenuDar(true);
    } catch {}
  }, []);

  useEffect(() => {
    if (modalAcik) {
      formKirliRef.current = false;
      setFormKirli(false);
    }
  }, [modalAcik]);

  function modalGuvenliKapat() {
    if ((formKirliRef.current || formKirli) && !confirm("Kaydedilmemiş değişiklikler kaybolacak. Yine de kapatmak istiyor musunuz?")) {
      return;
    }
    formKirliRef.current = false;
    setFormKirli(false);
    setModalAcik(false);
  }

  async function silineniGeriAl() {
    if (!geriAlBildirim || geriAlYukleniyor) return;
    setGeriAlYukleniyor(true);
    try {
      const res = await fetch(geriAlBildirim.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(geriAlBildirim.payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kayıt geri yüklenemedi.");
      setGeriAlBildirim(null);
      if (kullanici) await verileriYukle(kullanici);
      setKopyaBildirim("Kayıt başarıyla geri yüklendi.");
      setTimeout(() => setKopyaBildirim(null), 2600);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Geri yükleme sırasında hata oluştu.");
    } finally {
      setGeriAlYukleniyor(false);
    }
  }

  function koyuModDegistir() {
    setKoyuMod((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("portal_koyu_mod", next ? "1" : "0");
      } catch {}
      document.documentElement.classList.toggle("dark-portal", next);
      return next;
    });
  }

  function menuDarDegistir() {
    setMenuDar((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("portal_menu_dar", next ? "1" : "0");
      } catch {}
      return next;
    });
  }

  function modulIkonGetir(kod: string, ad: string, cls = "w-4 h-4 shrink-0"): React.ReactNode {
    const t = `${kod} ${ad}`.toLocaleUpperCase("tr-TR");
    if (kod === "crm") return <Activity className={cls} />;
    if (kod === "aydinlatma") return <Lightbulb className={cls} />;
    if (kod === "hucreler") return <AlertTriangle className={cls} />;
    if (kod === "goruntulu_teyit") return <Video className={cls} />;
    if (t.includes("VOLTAJ") || t.includes("GERİLİM") || t.includes("ENERJİ")) return <Zap className={cls} />;
    if (t.includes("SAİDİ") || t.includes("SAİFİ") || t.includes("SAIDI") || t.includes("ODE") || t.includes("KESİNTİ")) return <BarChart3 className={cls} />;
    if (t.includes("TRAFO") || t.includes("PANO") || t.includes("DEĞİŞİM")) return <RefreshCw className={cls} />;
    if (t.includes("DİREK") || t.includes("DIREK") || t.includes("ÇÜRÜK") || t.includes("CURUK")) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M12 2v20" />
          <path d="M5 7h14" />
          <path d="M7 11h10" />
          <path d="M6 5v2" />
          <path d="M18 5v2" />
          <path d="M8 22h8" />
        </svg>
      );
    }
    if (t.includes("KESİCİ") || t.includes("KESICI") || t.includes("AYIRICI") || t.includes("ŞALT") || t.includes("SALT")) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M2 12h5" />
          <path d="M17 12h5" />
          <circle cx="8" cy="12" r="1.5" />
          <circle cx="16" cy="12" r="1.5" />
          <path d="M9.2 11L15 6.5" />
          <rect x="3" y="4" width="18" height="16" rx="2.5" strokeOpacity="0.35" />
        </svg>
      );
    }
    if (t.includes("ONARIM") || t.includes("ARIZA")) return <Wrench className={cls} />;
    if (t.includes("ORMAN") || t.includes("KORİDOR") || t.includes("AĞAÇ") || t.includes("BUDAMA")) return <Trees className={cls} />;
    if (t.includes("KUM") || t.includes("HAVUZ") || t.includes("MALZEME") || t.includes("STOK")) return <Boxes className={cls} />;
    return <Layers className={cls} />;
  }

  function modulIkonRenk(kod: string, ad: string): { icon: string; box: string; topBorder: string } {
    const t = `${kod} ${ad}`.toLocaleUpperCase("tr-TR");
    if (kod === "crm") return { icon: "text-sky-600", box: "bg-sky-50 border-sky-200 text-sky-600", topBorder: "border-t-sky-500 hover:border-sky-400" };
    if (kod === "aydinlatma") return { icon: "text-amber-600", box: "bg-amber-50 border-amber-200 text-amber-600", topBorder: "border-t-amber-500 hover:border-amber-400" };
    if (kod === "hucreler") return { icon: "text-rose-600", box: "bg-rose-50 border-rose-200 text-rose-600", topBorder: "border-t-rose-500 hover:border-rose-400" };
    if (kod === "goruntulu_teyit") return { icon: "text-violet-600", box: "bg-violet-50 border-violet-200 text-violet-600", topBorder: "border-t-violet-500 hover:border-violet-400" };
    if (t.includes("VOLTAJ") || t.includes("GERİLİM") || t.includes("ENERJİ")) return { icon: "text-cyan-600", box: "bg-cyan-50 border-cyan-200 text-cyan-600", topBorder: "border-t-cyan-500 hover:border-cyan-400" };
    if (t.includes("SAİDİ") || t.includes("SAİFİ") || t.includes("SAIDI") || t.includes("ODE") || t.includes("KESİNTİ")) return { icon: "text-indigo-600", box: "bg-indigo-50 border-indigo-200 text-indigo-600", topBorder: "border-t-indigo-500 hover:border-indigo-400" };
    if (t.includes("TRAFO") || t.includes("PANO") || t.includes("DEĞİŞİM")) return { icon: "text-teal-600", box: "bg-teal-50 border-teal-200 text-teal-600", topBorder: "border-t-teal-500 hover:border-teal-400" };
    if (t.includes("DİREK") || t.includes("ÇÜRÜK") || t.includes("ONARIM") || t.includes("ARIZA")) return { icon: "text-orange-600", box: "bg-orange-50 border-orange-200 text-orange-600", topBorder: "border-t-orange-500 hover:border-orange-400" };
    if (t.includes("ORMAN") || t.includes("KORİDOR") || t.includes("AĞAÇ") || t.includes("BUDAMA")) return { icon: "text-emerald-600", box: "bg-emerald-50 border-emerald-200 text-emerald-600", topBorder: "border-t-emerald-500 hover:border-emerald-400" };
    if (t.includes("KUM") || t.includes("HAVUZ") || t.includes("MALZEME") || t.includes("STOK")) return { icon: "text-lime-700", box: "bg-lime-50 border-lime-200 text-lime-700", topBorder: "border-t-lime-500 hover:border-lime-400" };
    return { icon: "text-slate-600", box: "bg-slate-100 border-slate-200 text-slate-600", topBorder: "border-t-slate-500 hover:border-slate-400" };
  }

  function tumFiltreleriTemizle() {
    setArama("");
    setIlceFiltre("TÜMÜ");
    setYilFiltre("TÜMÜ");
    setSadeceCiftKayit(false);
    setSurecFiltre("TÜMÜ");
    setAydDurumFiltre("TÜMÜ");
    setHucreDurumFiltre("TÜMÜ");
    setDinamikAlanFiltre({});
    setEkAlanFiltre({});
    setSutunFiltreler({});
    setSutunAralikFiltreler({});
    setAcikSutunFiltre(null);
  }

  function modulBarRenk(kod: string, ad: string): string {
    const t = `${kod} ${ad}`.toLocaleUpperCase("tr-TR");
    if (kod === "crm") return "bg-sky-500";
    if (kod === "aydinlatma") return "bg-amber-500";
    if (kod === "hucreler") return "bg-rose-500";
    if (kod === "goruntulu_teyit") return "bg-violet-500";
    if (t.includes("VOLTAJ") || t.includes("GERİLİM") || t.includes("ENERJİ")) return "bg-cyan-500";
    if (t.includes("SAİDİ") || t.includes("SAİFİ") || t.includes("SAIDI") || t.includes("ODE") || t.includes("KESİNTİ")) return "bg-indigo-500";
    if (t.includes("TRAFO") || t.includes("PANO") || t.includes("DEĞİŞİM")) return "bg-teal-500";
    if (t.includes("DİREK") || t.includes("ÇÜRÜK") || t.includes("ONARIM") || t.includes("ARIZA")) return "bg-orange-500";
    if (t.includes("ORMAN") || t.includes("KORİDOR") || t.includes("AĞAÇ") || t.includes("BUDAMA")) return "bg-emerald-500";
    if (t.includes("KUM") || t.includes("HAVUZ") || t.includes("MALZEME") || t.includes("STOK")) return "bg-lime-500";
    return "bg-slate-500";
  }

  function kullaniciSutunGorunur(modul: string, kod: string): boolean {
    const gizli = kullaniciGizliSutunlar[modul];
    return !gizli || !gizli.includes(kod);
  }

  function toggleKullaniciSutun(modul: string, kod: string) {
    setKullaniciGizliSutunlar((prev) => {
      const cur = prev[modul] || [];
      const next = cur.includes(kod) ? cur.filter((x) => x !== kod) : [...cur, kod];
      const updated = { ...prev, [modul]: next };
      try {
        localStorage.setItem("portal_kullanici_gizli_sutunlar", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }

  function sifirlaKullaniciSutun(modul: string) {
    setKullaniciGizliSutunlar((prev) => {
      const updated = { ...prev };
      delete updated[modul];
      try {
        localStorage.setItem("portal_kullanici_gizli_sutunlar", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }

  function renderSutunMenu(modul: string, sutunlar: Array<{ kod: string; ad: string }>) {
    if (sutunlar.length < 2) return null;
    const gizliSet = new Set(kullaniciGizliSutunlar[modul] || []);
    const gizliSayi = sutunlar.filter((s) => gizliSet.has(s.kod)).length;
    const acik = sutunMenuAcik === modul;
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setSutunMenuAcik(acik ? null : modul)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
            gizliSayi > 0 || acik
              ? "bg-amber-50 text-amber-800 border-amber-300"
              : "bg-white hover:bg-slate-50 text-slate-600 border-slate-300"
          }`}
          title="Bu modülde tablo sütunlarını gizle/göster (Excel ve raporları etkilemez)"
        >
          {gizliSayi > 0 ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>Sütunlar</span>
          {gizliSayi > 0 && (
            <span className="text-[10px] font-bold bg-amber-500 text-slate-950 px-1 rounded-full tabular-nums">
              -{gizliSayi}
            </span>
          )}
        </button>
        {acik && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setSutunMenuAcik(null)} />
            <div className="absolute right-0 mt-1.5 z-40 w-60 bg-white border border-slate-200 rounded-xl shadow-xl p-2 space-y-1">
              <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100">
                <span className="text-[11px] font-bold text-slate-700">Sütun Görünürlüğü</span>
                {gizliSayi > 0 && (
                  <button
                    type="button"
                    onClick={() => sifirlaKullaniciSutun(modul)}
                    className="text-[10px] font-semibold text-amber-700 hover:underline"
                  >
                    Tümünü Göster
                  </button>
                )}
              </div>
              <div className="max-h-60 overflow-y-auto space-y-0.5 py-1">
                {sutunlar.map((s) => {
                  const goster = !gizliSet.has(s.kod);
                  const sonKalan = goster && sutunlar.length - gizliSayi <= 1;
                  return (
                    <label
                      key={s.kod}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                        goster ? "text-slate-800 hover:bg-slate-50" : "text-slate-400 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={goster}
                        disabled={sonKalan}
                        onChange={() => toggleKullaniciSutun(modul, s.kod)}
                        className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                      />
                      <span className="truncate">{s.ad}</span>
                    </label>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-400 px-2 pt-1 border-t border-slate-100">
                Excel ve rapor çıktılarını etkilemez.
              </p>
            </div>
          </>
        )}
      </div>
    );
  }

  function bosTabloIcerik(kod: string, ad: string, baslik: string, altMesaj: string) {
    const isBuiltin = kod === "crm" || kod === "aydinlatma" || kod === "hucreler";
    return (
      <div className="py-12 px-4 flex flex-col items-center justify-center gap-3 text-center">
        <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center shadow-sm ${modulIkonRenk(kod, ad).box}`}>
          {modulIkonGetir(kod, ad, "w-7 h-7")}
        </div>
        <div className="max-w-sm">
          <p className="text-sm font-bold text-slate-700">{baslik}</p>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">{altMesaj}</p>
        </div>
        {aktifFiltreVar ? (
          <button
            type="button"
            onClick={tumFiltreleriTemizle}
            className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 transition"
          >
            <X className="w-3.5 h-3.5" /> Filtreleri Temizle
          </button>
        ) : (
          duzenlemeYetkili && (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => modalAc(kod)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow-sm transition"
              >
                <Plus className="w-3.5 h-3.5" /> Yeni Kayıt
              </button>
              <button
                type="button"
                onClick={() => {
                  if (kod === "aydinlatma") {
                    setExcelDosyaAdi("");
                    setExcelSatirlar([]);
                    setExcelHata(null);
                    setExcelSonuc(null);
                    setExcelModalAcik(true);
                  } else {
                    evrenselExcelAc(kod, ad, isBuiltin);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel Yükle
              </button>
            </div>
          )
        )}
      </div>
    );
  }

  function iskeletIcerik() {
    return (
      <div className="py-4 px-2 space-y-2.5 animate-pulse">
        {[72, 90, 64, 82].map((w, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-3.5 w-8 rounded bg-slate-200 shrink-0" />
            <div className="h-3.5 rounded bg-slate-200" style={{ width: `${w}%` }} />
            <div className="h-3.5 w-20 rounded bg-slate-100 shrink-0 ml-auto" />
          </div>
        ))}
      </div>
    );
  }

  function kullaniciDuzenliAd(ad: string): string {
    return String(ad || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => p.charAt(0).toLocaleUpperCase("tr-TR") + p.slice(1).toLocaleLowerCase("tr-TR"))
      .join(" ");
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem("portal_son_moduller");
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) setSonModuller(arr.filter((x) => typeof x === "string").slice(0, 4));
      }
      const siraRaw = localStorage.getItem("portal_modul_siralama");
      const gsRaw = localStorage.getItem("portal_kullanici_gizli_sutunlar");
      if (gsRaw) {
        const parsed = JSON.parse(gsRaw);
        if (parsed && typeof parsed === "object") setKullaniciGizliSutunlar(parsed);
      }
      if (siraRaw === "adet_desc" || siraRaw === "ad_asc" || siraRaw === "varsayilan") {
        setModulSiralama(siraRaw);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!detayHedef) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable)) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const mod = detayHedef.modul;
      const listeIds =
        mod === "crm"
          ? filtreliCrm.map((x) => x.id)
          : mod === "aydinlatma"
          ? filtreliAydinlatma.map((x) => x.id)
          : mod === "hucreler"
          ? filtreliHucreler.map((x) => x.id)
          : filtreliDinamik.map((x) => x.id);
      const curIdx = listeIds.indexOf(detayHedef.id);
      if (curIdx === -1) return;
      if (e.key === "ArrowLeft" && curIdx > 0) {
        e.preventDefault();
        setDetayGecmisAcik(false);
        setDetayHedef({ modul: mod, id: listeIds[curIdx - 1] });
      } else if (e.key === "ArrowRight" && curIdx < listeIds.length - 1) {
        e.preventDefault();
        setDetayGecmisAcik(false);
        setDetayHedef({ modul: mod, id: listeIds[curIdx + 1] });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detayHedef, filtreliCrm, filtreliAydinlatma, filtreliHucreler, filtreliDinamik]);

  useEffect(() => {
    setSutunMenuAcik(null);
    setHucreKopyaBtn(null);
  }, [aktifGorunum]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setCevrimici(navigator.onLine);
    const onOnline = () => {
      setCevrimici(true);
      setKopyaBildirim("İnternet bağlantısı geri geldi");
      setTimeout(() => setKopyaBildirim(null), 2600);
    };
    const onOffline = () => {
      setCevrimici(false);
      setKopyaBildirim("İnternet bağlantısı kesildi — Çevrimdışı");
      setTimeout(() => setKopyaBildirim(null), 3200);
    };
    const onScrollHide = () => setHucreKopyaBtn(null);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("scroll", onScrollHide, { passive: true, capture: true });
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("scroll", onScrollHide, true);
    };
  }, []);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName || "";
      const yaziAlani = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);

      if (e.key === "Escape") {
        if (kisayolModalAcik) setKisayolModalAcik(false);
        if (sutunMenuAcik) setSutunMenuAcik(null);
        if (topluOnay) setTopluOnay(null);
        return;
      }

      if (yaziAlani || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "?") {
        e.preventDefault();
        setKisayolModalAcik((v) => !v);
        return;
      }

      const pencereAcik =
        modalAcik || komutAcik || Boolean(detayHedef) || Boolean(topluOnay) || sifreModalAcik || excelModalAcik || dinamikExcelModalAcik || Boolean(raporOnizleme) || kisayolModalAcik;
      if (pencereAcik) return;

      if (e.key === "/") {
        const aramaEl = document.querySelector('main input[type="text"]') as HTMLInputElement | null;
        if (aramaEl) {
          e.preventDefault();
          aramaEl.focus();
          aramaEl.select();
        }
        return;
      }

      if (e.key === "r" || e.key === "R") {
        if (kullanici && !yukleniyor) {
          e.preventDefault();
          verileriYukle(kullanici);
        }
        return;
      }

      if (e.key === "n" || e.key === "N") {
        const isDinamikMod = dinamikModuller.some((m) => m.modul_kodu === aktifGorunum);
        if (kullanici && (["crm", "aydinlatma", "hucreler"].includes(aktifGorunum) || isDinamikMod)) {
          e.preventDefault();
          modalAc(aktifGorunum);
        }
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, [kisayolModalAcik, sutunMenuAcik, topluOnay, modalAcik, komutAcik, detayHedef, sifreModalAcik, excelModalAcik, dinamikExcelModalAcik, raporOnizleme, kullanici, yukleniyor, aktifGorunum, dinamikModuller]);

  useEffect(() => {
    const kontrolEt = () => {
      if (window.scrollY > 180) {
        setYukariButonGoster(true);
        return;
      }
      const tablolar = document.querySelectorAll("main .overflow-auto");
      let kaydi = false;
      tablolar.forEach((el) => {
        if ((el as HTMLElement).scrollTop > 180) kaydi = true;
      });
      setYukariButonGoster(kaydi);
    };
    window.addEventListener("scroll", kontrolEt, { passive: true });
    document.addEventListener("scroll", kontrolEt, { passive: true, capture: true });
    kontrolEt();
    return () => {
      window.removeEventListener("scroll", kontrolEt);
      document.removeEventListener("scroll", kontrolEt, true);
    };
  }, [aktifGorunum]);

  const aktifFiltreVar =
    ilceFiltre !== "TÜMÜ" ||
    yilFiltre !== "TÜMÜ" ||
    arama.trim().length > 0 ||
    sadeceCiftKayit ||
    Object.values(sutunFiltreler).some((a) => a.length > 0);

  function renderIlceCipleri(rows: Array<{ ilce?: string | null }>) {
    if (rows.length === 0) return null;
    const sayac = new Map<string, number>();
    for (const r of rows) {
      const ad = String(r.ilce || "").trim();
      if (!ad || ad === "-") continue;
      sayac.set(ad, (sayac.get(ad) || 0) + 1);
    }
    const top = Array.from(sayac.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr-TR"))
      .slice(0, 4);
    if (top.length < 2) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {top.map(([ilceAd, adet]) => {
          const aktif = ilceFiltre === ilceAd;
          return (
            <button
              key={ilceAd}
              type="button"
              onClick={() => setIlceFiltre(aktif ? "TÜMÜ" : ilceAd)}
              title={aktif ? "İlçe filtresini kaldır" : `${ilceAd} ilçesine göre filtrele`}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition ${
                aktif
                  ? "bg-amber-500 text-slate-950 border-amber-500 shadow-sm"
                  : "bg-white hover:bg-amber-50 text-slate-600 border-slate-200 hover:border-amber-300"
              }`}
            >
              <span>{ilceAd}</span>
              <span className={`tabular-nums text-[10px] ${aktif ? "text-slate-900" : "text-slate-400"}`}>{adet}</span>
            </button>
          );
        })}
      </div>
    );
  }

  function filtreliRozet() {
    if (!aktifFiltreVar) return null;
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-300 align-middle">
        <Filter className="w-2.5 h-2.5" /> Filtreli
      </span>
    );
  }

  function satirCiftTiklaDuzenle(e: React.MouseEvent<HTMLTableRowElement>, modul: string, row: Record<string, unknown>) {
    if (kullanici?.rol === "izleyici") return;
    const t = e.target as HTMLElement | null;
    if (!t || t.closest("button, input, select, textarea, a, label")) return;
    duzenleAc(modul, row);
  }

  function kullaniciBasHarf(ad: string): string {
    const parts = String(ad || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase("tr-TR");
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toLocaleUpperCase("tr-TR");
  }

  useEffect(() => {
    if (!kullanici || kullanici.rol !== "admin" || aktifGorunum !== "admin" || adminAltSekme !== "loglar") return;
    let aktif = true;
    setAdminAktiviteYukleniyor(true);
    fetch("/api/admin/loglar", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { rows: [] }))
      .then((d) => {
        if (aktif && Array.isArray(d.rows)) setAdminAktiviteLoglar(d.rows);
      })
      .catch(() => {})
      .finally(() => {
        if (aktif) setAdminAktiviteYukleniyor(false);
      });
    return () => {
      aktif = false;
    };
  }, [kullanici, aktifGorunum, adminAltSekme]);

  function islemMenuAc(
    e: React.MouseEvent<HTMLButtonElement>,
    key: string,
    modul: string,
    id: number,
    row: Record<string, unknown>,
    endpoint: string,
    etiket?: string
  ) {
    e.stopPropagation();
    if (acikIslemMenu?.key === key) {
      setAcikIslemMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 148;
    const menuHeight = duzenlemeYetkili ? 124 : 88;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow < menuHeight + 12 ? Math.max(8, rect.top - menuHeight - 6) : rect.bottom + 6;
    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
    setAcikIslemMenu({ key, top, left, modul, id, row, endpoint, etiket });
  }

  function sutunFiltreAc(
    e: React.MouseEvent,
    key: string,
    label: string,
    rawValues: unknown[],
    sortOpts?: { asc?: () => void; desc?: () => void; ascLabel?: string; descLabel?: string }
  ) {
    e.stopPropagation();
    const map = new Map<string, number>();
    rawValues.forEach((rv) => {
      const s = String(rv ?? "").trim();
      const v = s === "" ? BOS_FILTRE : s;
      map.set(v, (map.get(v) || 0) + 1);
    });
    const sayisalMod = isSayisalSutun(rawValues);
    const values = Array.from(map.entries())
      .map(([val, count]) => ({ val, count }))
      .sort((a, b) => {
        if (a.val === BOS_FILTRE) return 1;
        if (b.val === BOS_FILTRE) return -1;
        if (sayisalMod) {
          const na = parseSayiDegeri(a.val);
          const nb = parseSayiDegeri(b.val);
          if (na !== null && nb !== null) return nb - na; // Büyükten küçüğe
          if (na !== null) return -1;
          if (nb !== null) return 1;
        }
        return a.val.localeCompare(b.val, "tr-TR", { numeric: true });
      });

    const autoAscLabel = sayisalMod ? "Küçük → Büyük" : sortOpts?.ascLabel;
    const autoDescLabel = sayisalMod ? "Büyük → Küçük" : sortOpts?.descLabel;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const popoverWidth = 264;
    const top = Math.min(window.innerHeight - 360, rect.bottom + 6);
    const left = Math.max(8, Math.min(window.innerWidth - popoverWidth - 8, rect.left - 12));
    setSutunFiltreArama("");
    setAcikSutunFiltre((prev) =>
      prev?.key === key
        ? null
        : {
            key,
            label,
            top: Math.max(8, top),
            left,
            values,
            sayisalMod,
            sortAsc: sortOpts?.asc,
            sortDesc: sortOpts?.desc,
            sortAscLabel: autoAscLabel,
            sortDescLabel: autoDescLabel,
          }
    );
  }

  const renderFiltreButon = (
    key: string,
    label: string,
    rawValues: unknown[],
    sortOpts?: { asc?: () => void; desc?: () => void; ascLabel?: string; descLabel?: string }
  ) => {
    const aktifSayi = (sutunFiltreler[key] || []).length;
    const aralik = sutunAralikFiltreler[key];
    const aralikAktif = Boolean(aralik?.min || aralik?.max);
    const filtreAktif = aktifSayi > 0 || aralikAktif;
    return (
      <button
        type="button"
        onClick={(e) => sutunFiltreAc(e, key, label, rawValues, sortOpts)}
        className={`ml-1.5 inline-flex items-center justify-center p-1 rounded transition ${
          filtreAktif
            ? "bg-amber-400/25 text-amber-300 hover:bg-amber-400/35"
            : "text-slate-400 hover:text-amber-300 hover:bg-slate-700"
        }`}
        title={filtreAktif ? `${label} (filtre aktif)` : `${label} filtrele / sırala`}
      >
        <Filter className="w-3 h-3" />
      </button>
    );
  };

  function renderAktifFiltreRozetleri(labelResolver: (key: string) => string) {
    const aktif = Object.entries(sutunFiltreler).filter(([, arr]) => arr.length > 0);
    const aktifAralik = Object.entries(sutunAralikFiltreler).filter(([, r]) => r?.min || r?.max);
    if (aktif.length === 0 && aktifAralik.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {aktifAralik.map(([k, r]) => (
          <button
            key={`range-${k}`}
            type="button"
            onClick={() =>
              setSutunAralikFiltreler((p) => {
                const n = { ...p };
                delete n[k];
                return n;
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 text-sky-900 border border-sky-300 hover:bg-sky-100 transition"
            title="Bu sayı aralığı filtresini kaldır"
          >
            <span>{labelResolver(k)}:</span>
            <span className="tabular-nums">{r.min || "−∞"} – {r.max || "+∞"}</span>
            <X className="w-3 h-3" />
          </button>
        ))}
        {aktif.map(([k, arr]) => (
          <button
            key={k}
            type="button"
            onClick={() =>
              setSutunFiltreler((p) => {
                const n = { ...p };
                delete n[k];
                return n;
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 transition"
            title="Bu sütun filtresini kaldır"
          >
            <span>{labelResolver(k)}:</span>
            <span className="max-w-[140px] truncate">{arr.join(", ")}</span>
            <X className="w-3 h-3 shrink-0" />
          </button>
        ))}
        <button
          type="button"
          onClick={() => { setSutunFiltreler({}); setSutunAralikFiltreler({}); }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 transition"
        >
          Filtreleri Temizle
        </button>
      </div>
    );
  }

  async function sekmeSec(view: string) {
    const modulMi = !["genel", "ilce_karnesi", "admin"].includes(view);
    if (modulMi && (modulKaldirildiMi(view) || (kullanici?.rol !== "admin" && modulGizliMi(view)))) {
      setAktifGorunum("genel");
      return;
    }
    setAktifGorunum(view);
    if (modulMi) {
      setSonModuller((prev) => {
        const next = [view, ...prev.filter((x) => x !== view)].slice(0, 4);
        try {
          localStorage.setItem("portal_son_moduller", JSON.stringify(next));
        } catch {}
        return next;
      });
    }
    setArama("");
    setSurecFiltre("TÜMÜ");
    setAydDurumFiltre("TÜMÜ");
    setHucreDurumFiltre("TÜMÜ");
    setDinamikAlanFiltre({});
    setEkAlanFiltre({});
    setSutunFiltreler({});
    setSutunAralikFiltreler({});
    setAcikSutunFiltre(null);
    setDinamikSirala({ alan: "__id", yon: "asc" });
    setSeciliIds([]);
    setTopluDurum("");
    setTopluAlanKod("");
    setDetayHedef(null);
    setAcikIslemMenu(null);
    setMobilMenuAcik(false);
    if (!["genel", "ilce_karnesi", "crm", "aydinlatma", "hucreler", "goruntulu_teyit", "admin"].includes(view)) {
      await dinamikKayitlariYukle(view);
    }
  }

  if (oturumKontrol) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        Oturum kontrol ediliyor...
      </div>
    );
  }

  if (!kullanici) {
    return (
      <div className="min-h-screen relative flex items-center justify-center bg-slate-950 px-4 py-10 overflow-hidden">
        {/* Arka plan trafo merkezi görseli ve koyu degrade katman */}
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center scale-105"
          style={{ backgroundImage: `url(${loginBg.src})` }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/80 via-slate-900/70 to-slate-950/85 backdrop-blur-[2px]" />

        <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl border border-slate-800/80 bg-slate-900/90 backdrop-blur">
          {/* Sol Tanıtım / Marka Paneli */}
          <div className="md:col-span-5 p-8 flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white border-b md:border-b-0 md:border-r border-slate-800">
            <div className="space-y-6">
              <div className="flex items-center gap-3.5">
                <div className="p-3 bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 rounded-2xl shadow-lg shadow-amber-500/20">
                  <Zap className="w-7 h-7" />
                </div>
                <div>
                  <h1 className="text-lg font-extrabold tracking-tight leading-tight">SİSTEM İŞLETME PORTALI</h1>
                  <p className="text-xs text-amber-400 font-medium mt-0.5">Dijital Operasyon &amp; Yönetim Platformu</p>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Tüm saha operasyonlarını, süreç takiplerini ve birim verilerini tek bir merkezi platform üzerinden gerçek zamanlı olarak yönetin.
              </p>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-3 bg-slate-800/60 border border-slate-700/60 rounded-xl px-3.5 py-2.5">
                  <Activity className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="text-xs text-slate-200 font-medium">Canlı Veri &amp; Anlık Senkronizasyon</span>
                </div>
                <div className="flex items-center gap-3 bg-slate-800/60 border border-slate-700/60 rounded-xl px-3.5 py-2.5">
                  <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs text-slate-200 font-medium">Birim &amp; Rol Bazlı Yetkilendirme</span>
                </div>
                <div className="flex items-center gap-3 bg-slate-800/60 border border-slate-700/60 rounded-xl px-3.5 py-2.5">
                  <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs text-slate-200 font-medium">Esnek &amp; Genişletilebilir Modül Yapısı</span>
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                <ShieldCheck className="w-3.5 h-3.5" /> Güvenli Oturum
              </span>
              <span>Balıkesir Sistem İşletme</span>
            </div>
          </div>

          {/* Sağ Giriş Formu */}
          <div className="md:col-span-7 bg-white p-8 sm:p-10 flex flex-col justify-center">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900">Hoş Geldiniz</h2>
              <p className="text-xs text-slate-500 mt-1">Devam etmek için kurumsal hesabınızla giriş yapın.</p>
            </div>

            {loginHata && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-xl">
                {loginHata}
              </div>
            )}

            <form onSubmit={girisYap} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">E-posta Adresi</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={loginEposta}
                    onChange={(e) => setLoginEposta(e.target.value)}
                    placeholder="ad.soyad@sistemisletme.tr"
                    className="w-full border border-slate-300 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Şifre</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={sifreGoster ? "text" : "password"}
                    required
                    value={loginSifre}
                    onChange={(e) => setLoginSifre(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border border-slate-300 rounded-xl pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setSifreGoster(!sifreGoster)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                    aria-label={sifreGoster ? "Şifreyi Gizle" : "Şifreyi Göster"}
                  >
                    {sifreGoster ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={girisYapiliyor}
                className="w-full mt-2 flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-3 rounded-xl shadow-md shadow-slate-900/15 transition disabled:opacity-50"
              >
                <Lock className="w-4 h-4 text-amber-400" />
                {girisYapiliyor ? "Giriş yapılıyor..." : "Portala Giriş Yap"}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const duzenlemeYetkili = kullanici.rol === "admin" || kullanici.rol === "operator";
  const toplamAktifModul = 4 + dinamikModuller.length;
  const ozelModulObj = dinamikModuller.find((m) => m.modul_kodu === aktifGorunum);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="px-3 sm:px-5 h-14 flex items-center justify-between gap-2 sm:gap-3">
          {/* Sol: Logo + Başlık */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobilMenuAcik(!mobilMenuAcik)}
              className="lg:hidden p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition"
              aria-label="Menü"
            >
              {mobilMenuAcik ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => sekmeSec("genel")}
              title="Dashboard'a dön"
              className="flex items-center gap-2.5 min-w-0 group focus:outline-none rounded-lg"
            >
              <div className="p-1.5 sm:p-2 bg-amber-500 group-hover:bg-amber-400 text-slate-950 rounded-lg shrink-0 transition">
                <Zap className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </div>
              <h1 className="text-sm sm:text-[15px] font-bold tracking-tight whitespace-nowrap truncate group-hover:text-amber-300 transition">
                SİSTEM İŞLETME PORTALI
              </h1>
            </button>
          </div>

          {/* Orta: Tek Kapsül Filtre & Arama Barı */}
          <div className="flex items-center min-w-0">
            <div className="inline-flex items-center h-9 rounded-xl bg-slate-800/90 border border-slate-700/90 divide-x divide-slate-700/80 shadow-inner overflow-hidden">
              <div
                className={`inline-flex items-center gap-1.5 h-full px-2.5 text-xs transition ${
                  yilFiltre !== "TÜMÜ"
                    ? "bg-amber-500/20 text-amber-200"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
                title="Tüm modüller için global yıl filtresi"
              >
                <Calendar className={`w-3.5 h-3.5 shrink-0 ${yilFiltre !== "TÜMÜ" ? "text-amber-300" : "text-slate-400"}`} />
                <select
                  value={yilFiltre}
                  onChange={(e) => setYilFiltre(e.target.value)}
                  className="bg-transparent outline-none font-medium text-xs cursor-pointer pr-0.5"
                >
                  <option value="TÜMÜ" className="bg-slate-900 text-slate-100">Tüm Yıllar</option>
                  {yilSecenekleri.map((y) => (
                    <option key={y} value={y} className="bg-slate-900 text-slate-100">
                      {y}
                    </option>
                  ))}
                </select>
                {yilFiltre !== "TÜMÜ" && (
                  <button
                    type="button"
                    onClick={() => setYilFiltre("TÜMÜ")}
                    className="hover:text-white p-0.5 rounded transition"
                    title="Yıl filtresini temizle"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div
                className={`hidden sm:inline-flex items-center gap-1.5 h-full px-2.5 text-xs transition ${
                  ilceFiltre !== "TÜMÜ"
                    ? "bg-amber-500/20 text-amber-200"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
                title="Tüm modüller için global ilçe odağı"
              >
                <MapPin className={`w-3.5 h-3.5 shrink-0 ${ilceFiltre !== "TÜMÜ" ? "text-amber-300" : "text-slate-400"}`} />
                <select
                  value={ilceFiltre}
                  onChange={(e) => setIlceFiltre(e.target.value)}
                  className="bg-transparent outline-none font-medium text-xs cursor-pointer pr-0.5 max-w-[130px]"
                >
                  <option value="TÜMÜ" className="bg-slate-900 text-slate-100">Tüm İlçeler</option>
                  {ilceler.map((i) => (
                    <option key={i.id} value={i.ad} className="bg-slate-900 text-slate-100">
                      {i.ad}
                    </option>
                  ))}
                </select>
                {ilceFiltre !== "TÜMÜ" && (
                  <button
                    type="button"
                    onClick={() => setIlceFiltre("TÜMÜ")}
                    className="hover:text-white p-0.5 rounded transition"
                    title="İlçe filtresini temizle"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setKomutArama("");
                  setKomutAcik(true);
                }}
                className="inline-flex items-center gap-1.5 h-full px-3 text-xs text-slate-200 hover:bg-slate-700/80 transition whitespace-nowrap"
                title="Hızlı geçiş ve arama (Ctrl+K)"
              >
                <Search className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="hidden md:inline">Ara</span>
                <kbd className="hidden xl:inline text-[10px] px-1.5 py-0.5 rounded bg-slate-900/90 border border-slate-600 text-slate-400">
                  Ctrl+K
                </kbd>
              </button>
            </div>
          </div>

          {/* Sağ: Durum Noktası + Koyu Mod + Yenile + Yönetim Paneli + Profil Menüsü */}
          <div className="flex items-center gap-1.5 shrink-0">
            {cevrimici ? (
              <span
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-medium whitespace-nowrap"
                title={sonYenileme ? `Neon Canlı • Son yenileme: ${sonYenileme}` : "Veritabanı bağlantısı aktif"}
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
                <span className="hidden md:inline">Neon</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => kullanici && verileriYukle(kullanici)}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-500/40 text-xs font-semibold hover:bg-rose-500/30 transition whitespace-nowrap"
                title="İnternet bağlantısı yok — tekrar denemek için tıklayın"
              >
                <span className="h-2 w-2 rounded-full bg-rose-400 shrink-0" />
                <span className="hidden sm:inline">Çevrimdışı</span>
              </button>
            )}

            <button
              type="button"
              onClick={koyuModDegistir}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 transition"
              title={koyuMod ? "Açık Moda Geç" : "Koyu Moda Geç"}
              aria-label={koyuMod ? "Açık Moda Geç" : "Koyu Moda Geç"}
            >
              {koyuMod ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => verileriYukle(kullanici)}
              title={sonYenileme ? `Verileri yenile (Son güncelleme: ${sonYenileme})` : "Verileri yenile"}
              aria-label="Verileri yenile"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${yukleniyor ? "animate-spin" : ""}`} />
            </button>

            {kullanici.rol === "admin" && (
              <button
                type="button"
                onClick={() => sekmeSec("admin")}
                title="Yönetim Paneli"
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs transition whitespace-nowrap ${
                  aktifGorunum === "admin"
                    ? "bg-amber-500 text-slate-950 border-amber-400 font-semibold"
                    : "bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700"
                }`}
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">Yönetim Paneli</span>
              </button>
            )}

            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setProfilMenuAcik((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 h-8 pl-1.5 pr-2 rounded-lg border transition ${
                  profilMenuAcik
                    ? "bg-slate-700 border-amber-400/60"
                    : "bg-slate-800 hover:bg-slate-700 border-slate-700"
                }`}
                title={`${kullaniciDuzenliAd(kullanici.ad_soyad)} (${kullanici.rol})`}
                aria-expanded={profilMenuAcik}
                aria-haspopup="menu"
              >
                <span className="inline-flex items-center justify-center w-[22px] h-[22px] rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-bold shrink-0">
                  {kullaniciBasHarf(kullanici.ad_soyad)}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${profilMenuAcik ? "rotate-180" : ""}`} />
              </button>

              {profilMenuAcik && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-64 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden z-50"
                >
                  <div className="px-3.5 py-3 bg-slate-800/70 border-b border-slate-800 flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold shrink-0">
                      {kullaniciBasHarf(kullanici.ad_soyad)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {kullaniciDuzenliAd(kullanici.ad_soyad)}
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                        <span className="uppercase text-amber-300 font-semibold">{kullanici.rol}</span>
                        <span>•</span>
                        <span className="truncate">{kullanici.sorumlu_ilce_ad || "Tüm İlçeler"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="py-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfilMenuAcik(false);
                        setSifreHata(null);
                        setSifreBasari(null);
                        setMevcutSifre("");
                        setYeniSifre("");
                        setYeniSifreTekrar("");
                        setSifreModalAcik(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-200 hover:bg-slate-800 transition text-left"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Şifre Değiştir</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfilMenuAcik(false);
                        setKisayolModalAcik(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-200 hover:bg-slate-800 transition text-left"
                    >
                      <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded border border-slate-500 text-[10px] font-bold text-slate-400 shrink-0">
                        ?
                      </span>
                      <span>Yardım / Kısayollar</span>
                    </button>

                    <div className="my-1 border-t border-slate-800" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfilMenuAcik(false);
                        cikisYap();
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-300 hover:bg-rose-500/15 transition text-left"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      <span>Çıkış Yap</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        {yukleniyor && (
          <div className="h-0.5 w-full bg-slate-800 overflow-hidden relative">
            <div className="portal-loading-bar h-full w-1/3 bg-gradient-to-r from-amber-500/40 via-amber-400 to-amber-500/40" />
          </div>
        )}
      </header>

      <div className="flex-1 flex relative">
        <aside
          className={`${
            mobilMenuAcik ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          } fixed lg:static inset-y-0 left-0 z-20 ${menuDar ? "lg:w-[74px]" : "w-72"} shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between transition-all duration-200 pt-16 lg:pt-3`}
        >
          <div className="p-2.5 space-y-3 overflow-y-auto">
            <div className={`hidden lg:flex items-center ${menuDar ? "justify-center" : "justify-end"}`}>
              <button
                type="button"
                onClick={menuDarDegistir}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
                title={menuDar ? "Menüyü Genişlet" : "Menüyü Daralt (Geniş Tablo)"}
              >
                {menuDar ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>
            {/* ÖZET & ANALİZ (ÜST GRUP) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-1.5 space-y-1">
              {!menuDar && (
                <p className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                  Özet &amp; Analiz
                </p>
              )}
              {[
                { id: "genel", label: "DASHBOARD", icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
                { id: "ilce_karnesi", label: "İLÇE KARNESİ", icon: <MapPin className="w-4 h-4 shrink-0" /> },
              ].map((item) => {
                const aktif = aktifGorunum === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => sekmeSec(item.id)}
                    onMouseEnter={(e) => {
                      if (!menuDar) return;
                      const r = e.currentTarget.getBoundingClientRect();
                      setMenuTooltip({ label: item.label, top: r.top + r.height / 2, left: r.right + 10 });
                    }}
                    onMouseLeave={() => setMenuTooltip(null)}
                    aria-label={item.label}
                    className={`w-full text-left flex items-center ${menuDar ? "justify-center px-2" : "gap-2.5 px-3"} py-2.5 rounded-xl text-[13px] font-bold transition ${
                      aktif
                        ? "bg-amber-500 text-slate-950 shadow-sm"
                        : "text-slate-700 hover:bg-white hover:text-slate-950 hover:shadow-sm"
                    }`}
                  >
                    {item.icon}
                    {!menuDar && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-slate-200" />

            {/* MODÜLLER (ALT GRUP) */}
            <div className="space-y-1">
              {!menuDar && (
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Modüller
                </p>
              )}
              {(() => {
                const sirali = siralaModuller([
                  {
                    id: "crm",
                    label: "CRM SÜREÇLERİ",
                    icon: <Activity className="w-4 h-4 shrink-0" />,
                    badge: yilCrmler.filter((r) => (ilceFiltre === "TÜMÜ" || r.ilce === ilceFiltre) && !["TAMAMLANDI", "İPTAL"].includes(r.durum)).length,
                    toplam: yilCrmler.filter((r) => ilceFiltre === "TÜMÜ" || r.ilce === ilceFiltre).length,
                    renk: "bg-sky-100 text-sky-800",
                  },
                  {
                    id: "aydinlatma",
                    label: "BEKLEYEN AYDINLATMALAR",
                    icon: <Lightbulb className="w-4 h-4 shrink-0" />,
                    badge: yilAydinlatmalar.filter((r) => (ilceFiltre === "TÜMÜ" || r.ilce === ilceFiltre) && !["TAMAMLANDI", "İPTAL"].includes(r.durum)).length,
                    toplam: yilAydinlatmalar.filter((r) => ilceFiltre === "TÜMÜ" || r.ilce === ilceFiltre).length,
                    renk: "bg-amber-100 text-amber-800",
                  },
                  {
                    id: "hucreler",
                    label: "ARIZALI HÜCRELER",
                    icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
                    badge: yilHucreler.filter((r) => (ilceFiltre === "TÜMÜ" || r.ilce === ilceFiltre) && r.durum !== "GİDERİLDİ").length,
                    toplam: yilHucreler.filter((r) => ilceFiltre === "TÜMÜ" || r.ilce === ilceFiltre).length,
                    renk: "bg-rose-100 text-rose-800",
                  },
                  {
                    id: "goruntulu_teyit",
                    label: "GÖRÜNTÜLÜ TEYİT",
                    icon: <Video className="w-4 h-4 shrink-0" />,
                    badge: yilGoruntuluTeyitler.length,
                    toplam: yilGoruntuluTeyitler.length,
                    renk: "bg-violet-100 text-violet-800",
                  },
                  ...dinamikModuller.map((m) => ({
                    id: m.modul_kodu,
                    label: m.ad.toLocaleUpperCase("tr-TR"),
                    icon: modulIkonGetir(m.modul_kodu, m.ad, "w-4 h-4 shrink-0"),
                    badge: dinamikKayitSayilari[m.modul_kodu] ?? 0,
                    toplam: dinamikKayitSayilari[m.modul_kodu] ?? 0,
                    renk: `border ${modulIkonRenk(m.modul_kodu, m.ad).box}`,
                  })),
                ] as Array<{ id: string; label: string; icon: React.ReactNode; badge?: number; toplam?: number; renk?: string }>);
                return sirali
                  .filter((item) => !modulKaldirildiMi(item.id) && (kullanici.rol === "admin" || !modulGizliMi(item.id)))
                  .map((item) => {
                  const aktif = aktifGorunum === item.id;
                  const gizli = modulGizliMi(item.id);
                  return (
                    <button
                      key={item.id}
                      onClick={() => sekmeSec(item.id)}
                      onMouseEnter={(e) => {
                        if (!menuDar) return;
                        const r = e.currentTarget.getBoundingClientRect();
                        setMenuTooltip({ label: item.label, badge: item.badge, top: r.top + r.height / 2, left: r.right + 10 });
                      }}
                      onMouseLeave={() => setMenuTooltip(null)}
                      aria-label={item.label}
                      className={`w-full text-left flex items-center ${menuDar ? "justify-center px-2" : "justify-between gap-2 px-3"} py-2.5 rounded-xl text-[13px] font-medium transition ${
                        aktif ? "bg-slate-900 text-white shadow-sm shadow-[inset_4px_0_0_#f59e0b]" : gizli ? "text-slate-400 hover:bg-slate-100 hover:text-slate-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <span className={`flex items-center ${menuDar ? "justify-center" : "gap-2.5 min-w-0"}`}>
                        <span className={aktif ? "text-amber-400" : modulIkonRenk(item.id, item.label).icon}>
                          {item.icon}
                        </span>
                        {!menuDar && <span className="truncate">{item.label}</span>}
                        {!menuDar && gizli && kullanici.rol === "admin" && (
                          <span title="Standart kullanıcılara gizli" className="shrink-0">
                            <EyeOff className={`w-3.5 h-3.5 ${aktif ? "text-amber-300" : "text-amber-500"}`} />
                          </span>
                        )}
                      </span>
                    {!menuDar && item.badge !== undefined && (
                      <span
                        title={
                          item.toplam !== undefined && item.toplam !== item.badge
                            ? `${item.badge} açık / ${item.toplam} toplam kayıt`
                            : `${item.badge} kayıt`
                        }
                        className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full font-bold ${
                          aktif
                            ? "bg-amber-500 text-slate-950"
                            : item.badge > 0
                              ? item.renk || "bg-slate-100 text-slate-700"
                              : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                  );
                });
              })()}
            </div>
          </div>

          <div className={`${menuDar ? "p-2" : "p-4"} border-t border-slate-100`}>
            {menuDar ? (
              <div
                title={`Modül Kapasitesi: ${toplamAktifModul} / 20 modül aktif`}
                className="bg-slate-50 rounded-xl p-2 border border-slate-200/70 flex flex-col items-center gap-1"
              >
                <span className="text-[10px] font-bold text-slate-700 tabular-nums whitespace-nowrap">
                  {toplamAktifModul}/20
                </span>
                <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, (toplamAktifModul / 20) * 100)}%` }} />
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                <p className="text-xs font-semibold text-slate-700">Modül Kapasitesi</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{toplamAktifModul} / 20 modül aktif</p>
                <div className="w-full h-1.5 bg-slate-200 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, (toplamAktifModul / 20) * 100)}%` }} />
                </div>
              </div>
            )}
          </div>
        </aside>
        {menuDar && menuTooltip && (
          <div
            style={{ top: menuTooltip.top, left: menuTooltip.left }}
            className="hidden lg:flex fixed -translate-y-1/2 z-50 pointer-events-none items-center gap-2 bg-slate-900 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg shadow-xl border border-slate-700 whitespace-nowrap"
          >
            <span>{menuTooltip.label}</span>
            {menuTooltip.badge !== undefined && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 tabular-nums">
                {menuTooltip.badge}
              </span>
            )}
          </div>
        )}

        <main onClick={tabloHucreTikla} onMouseOver={tabloHucreHover} onMouseLeave={hucreKopyaGizleGecikmeli} className="flex-1 p-3 sm:px-5 sm:py-5 w-full overflow-x-hidden">
          <div key={aktifGorunum} className="portal-fade-in space-y-5">
          {hata && <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-sm">{hata}</div>}

          {aktifGorunum === "genel" && (() => {
            const tumGenelModuller = siralaModuller(
              [
                {
                  id: "crm",
                  ad: "CRM SÜREÇLERİ",
                  adet: yilCrmler.length,
                  ozet: `Güç Artışı: ${crmOzet.guc} • İlave Trafo: ${crmOzet.ilave}`,
                  renk: "border-t-blue-500 hover:border-blue-400",
                  ikonBg: "bg-blue-50 text-blue-600",
                  ikon: <Activity className="w-4 h-4" />,
                },
                {
                  id: "aydinlatma",
                  ad: "BEKLEYEN AYDINLATMALAR",
                  adet: yilAydinlatmalar.length,
                  ozet: `Ort: ${aydOzet.ort.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} gün • Maks: ${aydOzet.maks.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} gün`,
                  renk: "border-t-amber-500 hover:border-amber-400",
                  ikonBg: "bg-amber-50 text-amber-600",
                  ikon: <Lightbulb className="w-4 h-4" />,
                },
                {
                  id: "hucreler",
                  ad: "ARIZALI HÜCRELER",
                  adet: yilHucreler.length,
                  ozet: `Arızalı: ${hucreOzet.arizali} • Onarımda: ${hucreOzet.onarim}`,
                  renk: "border-t-rose-500 hover:border-rose-400",
                  ikonBg: "bg-rose-50 text-rose-600",
                  ikon: <AlertTriangle className="w-4 h-4" />,
                },
                {
                  id: "goruntulu_teyit",
                  ad: "GÖRÜNTÜLÜ TEYİT",
                  adet: yilGoruntuluTeyitler.length,
                  ozet: yilGoruntuluTeyitler[0]
                    ? `Son: ${yilGoruntuluTeyitler[0].etiket}`
                    : "Supabase haftalık raporları",
                  renk: "border-t-violet-500 hover:border-violet-400",
                  ikonBg: "bg-violet-50 text-violet-600",
                  ikon: <Video className="w-4 h-4" />,
                },
                ...dinamikModuller.map((m) => {
                  const r = modulIkonRenk(m.modul_kodu, m.ad);
                  return {
                    id: m.modul_kodu,
                    ad: m.ad.toLocaleUpperCase("tr-TR"),
                    adet: dinamikKayitSayilari[m.modul_kodu] ?? 0,
                    ozet: m.aciklama || `${modulAlanlari(m.modul_kodu).length} özel sütun`,
                    renk: r.topBorder,
                    ikonBg: `border ${r.box}`,
                    ikon: modulIkonGetir(m.modul_kodu, m.ad, "w-4 h-4"),
                  };
                }),
              ] as Array<{
                id: string;
                ad: string;
                adet: number;
                ozet: string;
                renk: string;
                ikonBg: string;
                ikon: React.ReactNode;
              }>
            ).filter((m) => !modulKaldirildiMi(m.id) && (kullanici.rol === "admin" || !modulGizliMi(m.id)));

            const doluModulSayisi = tumGenelModuller.filter((m) => m.adet > 0).length;
            const modYukSirali = [...tumGenelModuller].sort((a, b) => b.adet - a.adet || a.ad.localeCompare(b.ad, "tr-TR"));
            const modGrafikRows = grafikModLimit === "top10" ? modYukSirali.slice(0, 10) : modYukSirali;
            const modGrafikMax = Math.max(1, modGrafikRows[0]?.adet || 1);

            const ilceYukMap = new Map<string, number>();
            const ekleIlce = (ad?: string | null) => {
              const temiz = String(ad || "").trim().toLocaleUpperCase("tr-TR");
              if (!temiz || temiz === "-") return;
              ilceYukMap.set(temiz, (ilceYukMap.get(temiz) || 0) + 1);
            };
            if (!modulKaldirildiMi("crm") && (kullanici.rol === "admin" || !modulGizliMi("crm"))) yilCrmler.forEach((r) => ekleIlce(r.ilce));
            if (!modulKaldirildiMi("aydinlatma") && (kullanici.rol === "admin" || !modulGizliMi("aydinlatma"))) yilAydinlatmalar.forEach((r) => ekleIlce(r.ilce));
            if (!modulKaldirildiMi("hucreler") && (kullanici.rol === "admin" || !modulGizliMi("hucreler"))) yilHucreler.forEach((r) => ekleIlce(r.ilce));
            dinamikKayitlar.forEach((r) => {
              if (modulKaldirildiMi(r.modul_kodu) || (kullanici.rol !== "admin" && modulGizliMi(r.modul_kodu))) return;
              if (yilFiltre !== "TÜMÜ") {
                const vStr = JSON.stringify(r.veriler || {});
                if (!vStr.includes(yilFiltre)) return;
              }
              ekleIlce(r.ilce);
            });
            const ilceYukSirali = Array.from(ilceYukMap.entries())
              .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr-TR"))
              .slice(0, 12);
            const ilceGrafikRows = grafikIlceLimit === "top6" ? ilceYukSirali.slice(0, 6) : ilceYukSirali;
            const ilceGrafikMax = Math.max(1, ilceGrafikRows[0]?.[1] || 1);
            const bosModulSayisi = tumGenelModuller.length - doluModulSayisi;

            return (
            <div className="space-y-5">
              {/* Modül Kartları Izgarası (20+ modüle ölçeklenebilir) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                    Tüm Modüller ({tumGenelModuller.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    {bosModulSayisi > 0 && (
                      <button
                        type="button"
                        onClick={() => setSadeceKayitOlanlar((v) => !v)}
                        className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-xl border shrink-0 transition ${
                          sadeceKayitOlanlar
                            ? "bg-slate-900 text-amber-300 border-slate-900"
                            : "bg-white hover:bg-slate-50 text-slate-700 border-slate-300"
                        }`}
                        title="Kayıt sayısı 0 olan modülleri gizle/göster"
                      >
                        <span>Sadece kayıt olanlar</span>
                        {sadeceKayitOlanlar && (
                          <span className="text-[10px] font-bold bg-amber-500 text-slate-950 px-1.5 rounded-full tabular-nums">
                            -{bosModulSayisi}
                          </span>
                        )}
                      </button>
                    )}
                    <select
                      value={modulSiralama}
                      onChange={(e) => {
                        const v = e.target.value as "varsayilan" | "adet_desc" | "ad_asc";
                        setModulSiralama(v);
                        try {
                          localStorage.setItem("portal_modul_siralama", v);
                        } catch {}
                      }}
                      title="Modül kartlarını sırala"
                      className="bg-white border border-slate-300 text-slate-700 text-xs font-medium px-2.5 py-1.5 rounded-xl shrink-0 focus:outline-none focus:ring-2 focus:ring-amber-400/50 cursor-pointer"
                    >
                      <option value="varsayilan">Varsayılan Sıra</option>
                      <option value="adet_desc">En Çok Kayıt</option>
                      <option value="ad_asc">A → Z</option>
                    </select>
                    <button
                      type="button"
                      onClick={genelOzetRaporAc}
                      className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-medium px-3 py-1.5 rounded-xl shrink-0 transition"
                    >
                      <Download className="w-3.5 h-3.5" /> Rapor İndir
                    </button>
                    <div className="relative flex-1 sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={modulArama}
                        onChange={(e) => setModulArama(e.target.value)}
                        placeholder="Modül ara..."
                        className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400"
                      />
                      {modulArama && (
                        <button
                          type="button"
                          onClick={() => setModulArama("")}
                          aria-label="Aramayı temizle"
                          className="absolute right-2 top-1.5 p-0.5 text-slate-400 hover:text-slate-700 rounded transition"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5">
                  {tumGenelModuller
                    .filter((m) => (!sadeceKayitOlanlar || m.adet > 0) && (!modulArama.trim() || m.ad.toLocaleLowerCase("tr-TR").includes(modulArama.trim().toLocaleLowerCase("tr-TR"))))
                    .sort((a, b) => {
                      if (modulSiralama === "adet_desc") return b.adet - a.adet || a.ad.localeCompare(b.ad, "tr-TR");
                      if (modulSiralama === "ad_asc") return a.ad.localeCompare(b.ad, "tr-TR");
                      return 0;
                    })
                    .map((m) => {
                      const gizliKart = modulGizliMi(m.id);
                      return (
                      <div key={m.id} className="relative group">
                      <button
                        onClick={() => sekmeSec(m.id)}
                        className={`w-full h-full text-left bg-white border border-slate-200 border-t-[3px] ${m.renk} ${gizliKart ? "opacity-75" : ""} rounded-xl p-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 flex flex-col justify-between`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-col gap-1 min-w-0">
                              <span className="text-[11px] font-bold text-slate-700 leading-tight line-clamp-1" title={m.ad}>{m.ad}</span>
                              {gizliKart && kullanici.rol === "admin" && (
                                <span className="inline-flex items-center gap-1 w-fit text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                  <EyeOff className="w-2.5 h-2.5" /> Gizli
                                </span>
                              )}
                            </div>
                            <div className={`p-1.5 rounded-lg shrink-0 transition-transform duration-150 group-hover:scale-110 ${m.ikonBg}`}>{m.ikon}</div>
                          </div>
                          <p className="text-2xl font-extrabold text-slate-900 mt-1.5 tabular-nums leading-none">{m.adet}</p>
                          {(() => {
                            let pct: number | null = null;
                            let barCls = "bg-emerald-500";
                            if (m.id === "crm" && yilCrmler.length > 0) {
                              const done = yilCrmler.filter((r) => ["TAMAMLANDI", "ONAYLANDI"].includes(r.durum)).length;
                              pct = Math.round((done / yilCrmler.length) * 100);
                              barCls = "bg-sky-500";
                            } else if (m.id === "aydinlatma" && yilAydinlatmalar.length > 0) {
                              const done = yilAydinlatmalar.filter((r) => r.durum === "TAMAMLANDI").length;
                              pct = Math.round((done / yilAydinlatmalar.length) * 100);
                              barCls = "bg-amber-500";
                            } else if (m.id === "hucreler" && yilHucreler.length > 0) {
                              const done = yilHucreler.filter((r) => r.durum === "GİDERİLDİ").length;
                              pct = Math.round((done / yilHucreler.length) * 100);
                              barCls = "bg-rose-500";
                            }
                            if (pct === null) return null;
                            return (
                              <div className="mt-1.5">
                                <div className="flex items-center justify-between text-[9px] font-semibold text-slate-500 mb-0.5">
                                  <span>Tamam</span>
                                  <span className="tabular-nums">%{pct}</span>
                                </div>
                                <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                                  <div className={`h-full rounded-full ${barCls} transition-all`} style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                        <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                          <span className="text-[10px] text-slate-500 truncate">{m.ozet}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 group-hover:translate-x-0.5 transition shrink-0" />
                        </div>
                      </button>
                      {kullanici.rol !== "izleyici" && m.id !== "goruntulu_teyit" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            modalAc(m.id);
                          }}
                          title={`${m.ad} için hızlı yeni kayıt`}
                          aria-label={`${m.ad} için hızlı yeni kayıt`}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute bottom-2 right-2 w-6 h-6 rounded-full bg-slate-900 hover:bg-amber-500 text-white hover:text-slate-950 shadow-md flex items-center justify-center transition-all duration-150"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      </div>
                      );
                    })}

                </div>
              </div>

              {/* 2 Ortak Grafik (Otomatik Ölçeklenir — Tüm 20+ Modülü Kapsar) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1. Modül Bazlı İş Yükü (Sıralı Yatay Bar) */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Modül Bazlı İş Yükü</h4>
                      <p className="text-[11px] text-slate-500">Kayıt sayısına göre sıralı (tıklayıp modüle gidin)</p>
                    </div>
                    {modYukSirali.length > 10 && (
                      <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => setGrafikModLimit("top10")}
                          className={`px-2 py-0.5 rounded-md transition ${grafikModLimit === "top10" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                        >
                          İlk 10
                        </button>
                        <button
                          type="button"
                          onClick={() => setGrafikModLimit("tumu")}
                          className={`px-2 py-0.5 rounded-md transition ${grafikModLimit === "tumu" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                        >
                          Tümü ({modYukSirali.length})
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    {modGrafikRows.map((m) => {
                      const pct = Math.max(m.adet > 0 ? 3 : 0, Math.round((m.adet / modGrafikMax) * 100));
                      return (
                        <button
                          key={`chart-${m.id}`}
                          type="button"
                          onClick={() => sekmeSec(m.id)}
                          className="w-full text-left group space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-700 group-hover:text-slate-950 truncate">{m.ad}</span>
                            <span className="font-bold text-slate-900 tabular-nums shrink-0">{m.adet.toLocaleString("tr-TR")}</span>
                          </div>
                          <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${modulBarRenk(m.id, m.ad)} group-hover:opacity-85`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. İlçe Bazlı Toplam Yük (Tek Grafik) */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">İlçe Bazlı Toplam Yük</h4>
                      <p className="text-[11px] text-slate-500">Tüm aktif modüllerdeki kayıtların ilçe dağılımı</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {ilceFiltre !== "TÜMÜ" && (
                        <button
                          type="button"
                          onClick={() => setIlceFiltre("TÜMÜ")}
                          className="text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full transition"
                        >
                          {ilceFiltre} ×
                        </button>
                      )}
                      {ilceYukSirali.length > 6 && (
                        <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={() => setGrafikIlceLimit("top6")}
                            className={`px-2 py-0.5 rounded-md transition ${grafikIlceLimit === "top6" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                          >
                            İlk 6
                          </button>
                          <button
                            type="button"
                            onClick={() => setGrafikIlceLimit("tumu")}
                            className={`px-2 py-0.5 rounded-md transition ${grafikIlceLimit === "tumu" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                          >
                            Tümü ({ilceYukSirali.length})
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {ilceYukSirali.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">İlçe bazlı görüntülenecek kayıt bulunamadı.</div>
                  ) : (
                    <div className="space-y-2">
                      {ilceGrafikRows.map(([ilceAd, adet]) => {
                        const pct = Math.max(3, Math.round((adet / ilceGrafikMax) * 100));
                        const aktifIlce = ilceFiltre === ilceAd;
                        return (
                          <button
                            key={`ilce-chart-${ilceAd}`}
                            type="button"
                            onClick={() => setIlceFiltre(aktifIlce ? "TÜMÜ" : ilceAd)}
                            className="w-full text-left group space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className={`font-semibold truncate ${aktifIlce ? "text-amber-700" : "text-slate-700 group-hover:text-slate-950"}`}>
                                {ilceAd}
                              </span>
                              <span className="font-bold text-slate-900 tabular-nums shrink-0">{adet.toLocaleString("tr-TR")}</span>
                            </div>
                            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${aktifIlce ? "bg-amber-500" : "bg-sky-500 group-hover:bg-sky-600"}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
            );
          })()}

          {aktifGorunum === "ilce_karnesi" && (
            <IlceKarnesiView
              ilceler={ilceler}
              sorumluIlceAd={kullanici.sorumlu_ilce_ad}
              crmler={yilCrmler}
              aydinlatmalar={yilAydinlatmalar}
              hucreler={yilHucreler}
              dinamikModuller={dinamikModuller}
              goruntuluTeyitler={yilGoruntuluTeyitler}
              focusedIlce={ilceFiltre !== "TÜMÜ" ? ilceFiltre : undefined}
              onRaporAc={(headers, rows, ilceAd) => {
                setRaporOnizleme({
                  data: {
                    modul: "ilce_karnesi",
                    modulBaslik: `İLÇE KARNESİ — ${ilceAd}`,
                    altBaslik: "Seçili ilçenin temel göstergeleri ve modül özeti",
                    headers,
                    rows,
                    filtreOzet: [
                      ...(yilFiltre && yilFiltre !== "TÜMÜ" ? [`Yıl: ${yilFiltre}`] : []),
                      `İlçe: ${ilceAd}`,
                    ],
                    hazirlayan: kullanici?.ad_soyad || kullanici?.eposta || "Sistem Kullanıcısı",
                  },
                  mod: "pdf",
                  sadeceSecili: false,
                });
              }}
              onModuleOpen={async (view, ilceAd) => {
                setAktifGorunum(view);
                setArama("");
                setIlceFiltre(ilceAd || "TÜMÜ");
                setSurecFiltre("TÜMÜ");
                setAydDurumFiltre("TÜMÜ");
                setHucreDurumFiltre("TÜMÜ");
                setDinamikAlanFiltre({});
                setSeciliIds([]);
                setMobilMenuAcik(false);
                if (!["genel", "ilce_karnesi", "crm", "aydinlatma", "hucreler", "goruntulu_teyit", "admin"].includes(view)) {
                  await dinamikKayitlariYukle(view);
                }
              }}
            />
          )}

          {aktifGorunum === "crm" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl border shrink-0 ${modulIkonRenk("crm", "CRM").box}`}>{modulIkonGetir("crm", "CRM", "w-5 h-5")}</div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">CRM Süreçleri Dashboard {filtreliRozet()}</h2>
                      <p className="text-sm text-slate-500">İlave trafo, güç artışı, AG kol ve emniyet mesafesi takibi</p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {raporIndirDropdown("crm")}
                  {duzenlemeYetkili && (
                    <>
                      <button
                        onClick={() => evrenselExcelAc("crm", "CRM Süreçleri", true)}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-4 py-2.5 rounded-xl"
                      >
                        <FileSpreadsheet className="w-4 h-4" /> Excel Yükle (.xlsx / .csv)
                      </button>
                      <button onClick={() => modalAc("crm")} className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-4 py-2.5 rounded-xl">
                        <Plus className="w-4 h-4" /> Yeni CRM Kaydı
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className={`bg-white border rounded-xl shadow-sm overflow-hidden transition-all ${(ilceFiltre !== "TÜMÜ" || yilFiltre !== "TÜMÜ" || arama.trim().length > 0 || sadeceCiftKayit || Object.values(sutunFiltreler).some((a) => a.length > 0)) ? "border-amber-400 ring-2 ring-amber-400/20" : "border-slate-200"}`}>
                <div className="p-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input type="text" value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Talep no, mahalle veya trafo ara..." className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400" />
                    {arama && (
                      <button type="button" onClick={() => setArama("")} aria-label="Aramayı temizle" className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 transition">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {renderAktifFiltreRozetleri((k) => {
                    if (k.startsWith("ek:")) return modulAlanlari("crm").find((a) => a.alan_kodu === k.slice(3))?.alan_adi || k.slice(3);
                    return siraliSabitSutunlar("crm").find((s) => s.kod === k)?.ad || k;
                  })}
                  <div className="ml-auto flex items-center gap-2 whitespace-nowrap">
                    {(ciftKayitIds.crm.size > 0 || sadeceCiftKayit) && (
                      <button
                        type="button"
                        onClick={() => setSadeceCiftKayit((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${sadeceCiftKayit ? "bg-amber-500 text-slate-950 border-amber-500" : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"}`}
                        title="Mükerrer (çift) kayıtları filtrele"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Çift Kayıt ({ciftKayitIds.crm.size})
                      </button>
                    )}
                    {renderSutunMenu("crm", siraliSabitSutunlar("crm").filter((s) => sutunGorunurMu("crm", s.kod)).map((s) => ({ kod: s.kod, ad: s.ad })))}
                    <span className="text-xs font-medium text-slate-500">
                      {filtreliCrm.length} kayıt
                    </span>
                  </div>
                </div>
                {duzenlemeYetkili && seciliIds.length > 0 && (
                  <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-amber-900">{seciliIds.length} kayıt seçildi</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSeciliIds([]);
                          setTopluDurum("");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-medium rounded-lg transition"
                        title="Tüm seçimleri temizle"
                      >
                        <X className="w-3.5 h-3.5" /> Seçimi İptal Et
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={topluDurum}
                        onChange={(e) => setTopluDurum(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                      >
                        <option value="">Toplu Durum Seç...</option>
                        {crmDurumListesi.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                      <button
                        type="button"
                        disabled={!topluDurum || topluIslemYukleniyor}
                        onClick={() => topluGuncelle("/api/crm", { durum: topluDurum })}
                        className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded-lg disabled:opacity-50"
                      >
                        Durumu Uygula
                      </button>
                      <button
                        type="button"
                        onClick={() => raporOnizlemeAc("crm", "pdf", true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg transition"
                      >
                        <Download className="w-3.5 h-3.5" /> Seçilenleri Rapor İndir
                      </button>
                      <button
                        type="button"
                        disabled={topluIslemYukleniyor}
                        onClick={() => topluSil("/api/crm")}
                        className="px-3 py-1.5 bg-rose-600 text-white font-semibold rounded-lg disabled:opacity-50"
                      >
                        Seçilenleri Sil
                      </button>
                    </div>
                  </div>
                )}
                {(() => { const c = renderIlceCipleri(yilCrmler); const ids = filtreliCrm.map((r) => r.id); const hepsiSecili = ids.length > 0 && ids.every((id) => seciliIds.includes(id)); if (!c && !(duzenlemeYetkili && ids.length > 0)) return null; return <div className="px-3.5 py-2 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">{c || <span />}{duzenlemeYetkili && ids.length > 0 && <button type="button" onClick={() => toggleTumunuSec(ids)} className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${hepsiSecili ? "bg-slate-900 text-amber-300 border-slate-900" : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"}`}>{hepsiSecili ? "Seçimi Kaldır" : `Tümünü Seç (${ids.length})`}</button>}</div>; })()}
                <div className="overflow-auto max-h-[calc(100vh-285px)] min-h-[280px]">
                  <table className="w-full min-w-max text-sm text-left whitespace-nowrap">
                    <thead className="sticky top-0 z-20 bg-slate-800 text-slate-100 text-[11px] font-bold tracking-wider uppercase select-none border-b-2 border-sky-400 [&_tr]:divide-x [&_tr]:divide-slate-700/80">
                      <tr>
                        {duzenlemeYetkili && (
                          <th className="px-3 py-3 w-8">
                            <input
                              type="checkbox"
                              checked={filtreliCrm.length > 0 && filtreliCrm.every((r) => seciliIds.includes(r.id))}
                              onChange={() => toggleTumunuSec(filtreliCrm.map((r) => r.id))}
                              className="rounded border-slate-300"
                            />
                          </th>
                        )}
                        {birlesikSutunlar("crm")
                          .filter((item) => item.tur === "ozel" || kullaniciSutunGorunur("crm", item.sabit.kod))
                          .map((item) => {
                            if (item.tur === "ozel") {
                              const a = item.alan;
                              return (
                                <th key={item.key} className="px-3 py-2.5 whitespace-normal leading-tight max-w-[140px] align-bottom">
                                  <span className="inline-flex items-center">
                                    <span>{a.alan_adi}</span>
                                    {renderFiltreButon(`ek:${a.alan_kodu}`, a.alan_adi, crmler.map((r) => r.ek_alanlar?.[a.alan_kodu]))}
                                  </span>
                                </th>
                              );
                            }
                            const s = item.sabit;
                            const rawVals = crmler.map((r) => (r as Record<string, unknown>)[s.kod]);
                            const sortOpts =
                              s.kod === "talep_no"
                                ? { asc: () => setCrmSirala("talep_asc"), desc: () => setCrmSirala("talep_desc"), ascLabel: "Artan", descLabel: "Azalan" }
                                : s.kod === "talep_tarihi"
                                ? { asc: () => setCrmSirala("tarih_asc"), desc: () => setCrmSirala("tarih_desc"), ascLabel: "En Eski", descLabel: "En Yeni" }
                                : s.kod === "ilce"
                                ? { asc: () => setCrmSirala("ilce_asc"), ascLabel: "A → Z" }
                                : s.kod === "surec"
                                ? { asc: () => setCrmSirala("surec_asc"), ascLabel: "A → Z" }
                                : s.kod === "durum"
                                ? { asc: () => setCrmSirala("durum_asc"), ascLabel: "A → Z" }
                                : undefined;
                            const sortOk =
                              s.kod === "talep_no" ? (crmSirala === "talep_asc" ? "↑" : crmSirala === "talep_desc" ? "↓" : "")
                              : s.kod === "talep_tarihi" ? (crmSirala === "tarih_asc" ? "↑" : crmSirala === "tarih_desc" ? "↓" : "")
                              : s.kod === "ilce" ? (crmSirala === "ilce_asc" ? "↑" : "")
                              : s.kod === "surec" ? (crmSirala === "surec_asc" ? "↑" : "")
                              : s.kod === "durum" ? (crmSirala === "durum_asc" ? "↑" : "")
                              : "";
                            return (
                              <th
                                key={item.key}
                                className={`px-3 py-2.5 whitespace-normal leading-tight max-w-[140px] align-bottom transition-colors ${
                                  sortOk ? "bg-amber-500/15 text-amber-200 shadow-[inset_0_-2px_0_#f59e0b]" : ""
                                }`}
                              >
                                <span className="inline-flex items-center">
                                  <span>
                                    {s.ad}
                                    {sortOk && <span className="ml-1 text-amber-400 font-bold">{sortOk}</span>}
                                  </span>
                                  {renderFiltreButon(s.kod, s.ad, rawVals, sortOpts)}
                                </span>
                              </th>
                            );
                          })}
                        <th className="px-4 py-3 text-right sticky right-0 z-30 bg-slate-800 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.25)]">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                      {filtreliCrm.map((r, rowIdx) => {
                        const sel = seciliIds.includes(r.id);
                        const isOdd = rowIdx % 2 === 1;
                        return (
                        <tr key={r.id} onDoubleClick={(e) => satirCiftTiklaDuzenle(e, "crm", r as unknown as Record<string, unknown>)} className={`transition-colors divide-x divide-slate-200/70 ${sel ? "bg-amber-50/80 hover:bg-amber-100/70" : "odd:bg-white even:bg-slate-50/75 hover:bg-amber-50/45"}`}>
                          {duzenlemeYetkili && (
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={sel}
                                onChange={() => toggleSecili(r.id)}
                                className="rounded border-slate-300"
                              />
                            </td>
                          )}
                          {birlesikSutunlar("crm")
                            .filter((item) => item.tur === "ozel" || kullaniciSutunGorunur("crm", item.sabit.kod))
                            .map((item) => {
                              if (item.tur === "ozel") {
                                const a = item.alan;
                                return (
                                  <td key={item.key} className="px-4 py-2.5">
                                    <span className="text-slate-700"><span className="block max-w-[220px] truncate" title={r.ek_alanlar?.[a.alan_kodu] ? String(r.ek_alanlar?.[a.alan_kodu]) : undefined}>{formatSayiHucre(r.ek_alanlar?.[a.alan_kodu])}</span></span>
                                  </td>
                                );
                              }
                              const s = item.sabit;
                              if (s.kod === "talep_no") return <td key={item.key} className="px-4 py-2.5 font-semibold whitespace-nowrap bg-amber-100/70">{r.talep_no}</td>;
                              if (s.kod === "ilce") return <td key={item.key} className="px-4 py-2.5 font-medium">{r.ilce}</td>;
                              if (s.kod === "mahalle") return <td key={item.key} className="px-4 py-2.5 text-slate-700">{r.mahalle || "-"}</td>;
                              if (s.kod === "trafo_adi") return <td key={item.key} className="px-4 py-2.5 text-slate-700">{r.trafo_adi || "-"}</td>;
                              if (s.kod === "talep_tarihi") return <td key={item.key} className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{r.talep_tarihi || "-"}</td>;
                              if (s.kod === "surec")
                                return (
                                  <td key={item.key} className="px-4 py-2.5 whitespace-nowrap" onClick={(e) => duzenlemeYetkili && e.stopPropagation()}>
                                    {duzenlemeYetkili ? (
                                      <select
                                        value={r.surec}
                                        title="Süreci hızlı değiştirmek için tıklayın"
                                        onChange={(e) =>
                                          guncelle("/api/crm", {
                                            id: r.id,
                                            surec: e.target.value,
                                          })
                                        }
                                        className={`text-xs font-semibold border rounded-full px-2.5 py-0.5 cursor-pointer outline-none hover:ring-2 hover:ring-slate-300/70 transition ${surecRenkSinifi(r.surec)}`}
                                      >
                                        {Array.from(new Set([r.surec, ...crmSurecListesi].filter(Boolean))).map((opt) => (
                                          <option key={opt} value={opt} className="bg-white text-slate-800">{opt}</option>
                                        ))}
                                      </select>
                                    ) : (
                                      <span className={`inline-flex items-center text-xs font-semibold border rounded-full px-2.5 py-0.5 ${surecRenkSinifi(r.surec)}`}>
                                        {r.surec}
                                      </span>
                                    )}
                                  </td>
                                );
                              return (
                                <td key={item.key} className="px-4 py-2.5 whitespace-nowrap" onClick={(e) => duzenlemeYetkili && e.stopPropagation()}>
                                  {duzenlemeYetkili ? (
                                    <select
                                      value={r.durum}
                                      title="Durumu hızlı değiştirmek için tıklayın"
                                      onChange={(e) =>
                                        guncelle("/api/crm", {
                                          id: r.id,
                                          durum: e.target.value,
                                        })
                                      }
                                      className={`text-xs font-semibold border rounded-full px-2.5 py-0.5 cursor-pointer outline-none hover:ring-2 hover:ring-slate-300/70 transition ${durumRenkSinifi(r.durum)}`}
                                    >
                                      {Array.from(new Set([r.durum, ...crmDurumListesi].filter(Boolean))).map((opt) => (
                                        <option key={opt} value={opt} className="bg-white text-slate-800">{opt}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span className={`inline-flex items-center text-xs font-semibold border rounded-full px-2.5 py-0.5 ${durumRenkSinifi(r.durum)}`}>
                                      {r.durum}
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          <td className={`px-3 py-2.5 text-right whitespace-nowrap sticky right-0 z-10 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.08)] ${sel ? "bg-amber-50" : isOdd ? "bg-slate-50" : "bg-white"}`}>
                            <button
                              onClick={(e) =>
                                islemMenuAc(
                                  e,
                                  `crm-${r.id}`,
                                  "crm",
                                  r.id,
                                  r as unknown as Record<string, unknown>,
                                  "/api/crm", r.talep_no
                                )
                              }
                              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition ${
                                acikIslemMenu?.key === `crm-${r.id}`
                                  ? "bg-slate-900 text-white border-slate-900"
                                  : "text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-transparent hover:border-slate-200"
                              }`}
                              title="İşlemler"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                      {filtreliCrm.length === 0 && (
                        <tr>
                          <td colSpan={9 + modulAlanlari("crm").length} className="px-4 py-2">
                            {yukleniyor ? iskeletIcerik() : bosTabloIcerik("crm", "CRM SÜREÇLERİ", "Gösterilecek CRM kaydı yok", "Arama/filtreleri temizleyebilir veya yeni kayıt ekleyebilirsiniz.")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {aktifGorunum === "aydinlatma" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl border shrink-0 ${modulIkonRenk("aydinlatma", "AYDINLATMA").box}`}>{modulIkonGetir("aydinlatma", "AYDINLATMA", "w-5 h-5")}</div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">Bekleyen Aydınlatmalar Dashboard {filtreliRozet()}</h2>
                      <p className="text-sm text-slate-500">Günlük bekleyen aydınlatma iş emirleri ve ilçe bekleme metrikleri</p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {raporIndirDropdown("aydinlatma")}
                  {duzenlemeYetkili && (
                    <>
                      <button
                        onClick={() => {
                          setExcelDosyaAdi("");
                          setExcelSatirlar([]);
                          setExcelHata(null);
                          setExcelSonuc(null);
                          setExcelModalAcik(true);
                        }}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-4 py-2.5 rounded-xl"
                      >
                        <FileSpreadsheet className="w-4 h-4" /> Excel Yükle (.xlsx / .csv)
                      </button>
                      <button onClick={() => modalAc("aydinlatma")} className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-4 py-2.5 rounded-xl">
                        <Plus className="w-4 h-4" /> Yeni İş Emri Ekle
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className={`bg-white border rounded-xl shadow-sm overflow-hidden transition-all ${(ilceFiltre !== "TÜMÜ" || yilFiltre !== "TÜMÜ" || arama.trim().length > 0 || sadeceCiftKayit || Object.values(sutunFiltreler).some((a) => a.length > 0)) ? "border-amber-400 ring-2 ring-amber-400/20" : "border-slate-200"}`}>
                <div className="p-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input type="text" value={arama} onChange={(e) => setArama(e.target.value)} placeholder="İş emri no, ilçe veya mahalle ara..." className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400" />
                    {arama && (
                      <button type="button" onClick={() => setArama("")} aria-label="Aramayı temizle" className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 transition">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {renderAktifFiltreRozetleri((k) => {
                    if (k.startsWith("ek:")) return modulAlanlari("aydinlatma").find((a) => a.alan_kodu === k.slice(3))?.alan_adi || k.slice(3);
                    return siraliSabitSutunlar("aydinlatma").find((s) => s.kod === k)?.ad || k;
                  })}
                  <div className="ml-auto flex items-center gap-2 whitespace-nowrap">
                    {(ciftKayitIds.aydinlatma.size > 0 || sadeceCiftKayit) && (
                      <button
                        type="button"
                        onClick={() => setSadeceCiftKayit((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${sadeceCiftKayit ? "bg-amber-500 text-slate-950 border-amber-500" : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"}`}
                        title="Mükerrer (çift) kayıtları filtrele"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Çift Kayıt ({ciftKayitIds.aydinlatma.size})
                      </button>
                    )}
                    {renderSutunMenu("aydinlatma", siraliSabitSutunlar("aydinlatma").filter((s) => sutunGorunurMu("aydinlatma", s.kod)).map((s) => ({ kod: s.kod, ad: s.ad })))}
                    <span className="text-xs font-medium text-slate-500">
                      {filtreliAydinlatma.length} kayıt
                    </span>
                  </div>
                </div>
                {duzenlemeYetkili && seciliIds.length > 0 && (
                  <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-amber-900">{seciliIds.length} kayıt seçildi</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSeciliIds([]);
                          setTopluDurum("");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-medium rounded-lg transition"
                        title="Tüm seçimleri temizle"
                      >
                        <X className="w-3.5 h-3.5" /> Seçimi İptal Et
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={topluDurum}
                        onChange={(e) => setTopluDurum(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                      >
                        <option value="">Toplu Durum Seç...</option>
                        {aydDurumListesi.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                      <button
                        type="button"
                        disabled={!topluDurum || topluIslemYukleniyor}
                        onClick={() => topluGuncelle("/api/aydinlatma", { durum: topluDurum })}
                        className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded-lg disabled:opacity-50"
                      >
                        Durumu Uygula
                      </button>
                      <button
                        type="button"
                        onClick={() => raporOnizlemeAc("aydinlatma", "pdf", true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg transition"
                      >
                        <Download className="w-3.5 h-3.5" /> Seçilenleri Rapor İndir
                      </button>
                      <button
                        type="button"
                        disabled={topluIslemYukleniyor}
                        onClick={() => topluSil("/api/aydinlatma")}
                        className="px-3 py-1.5 bg-rose-600 text-white font-semibold rounded-lg disabled:opacity-50"
                      >
                        Seçilenleri Sil
                      </button>
                    </div>
                  </div>
                )}
                {(() => { const c = renderIlceCipleri(yilAydinlatmalar); const ids = filtreliAydinlatma.map((r) => r.id); const hepsiSecili = ids.length > 0 && ids.every((id) => seciliIds.includes(id)); if (!c && !(duzenlemeYetkili && ids.length > 0)) return null; return <div className="px-3.5 py-2 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">{c || <span />}{duzenlemeYetkili && ids.length > 0 && <button type="button" onClick={() => toggleTumunuSec(ids)} className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${hepsiSecili ? "bg-slate-900 text-amber-300 border-slate-900" : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"}`}>{hepsiSecili ? "Seçimi Kaldır" : `Tümünü Seç (${ids.length})`}</button>}</div>; })()}
                <div className="overflow-auto max-h-[calc(100vh-285px)] min-h-[280px]">
                  <table className="w-full min-w-max text-sm text-left whitespace-nowrap">
                    <thead className="sticky top-0 z-20 bg-slate-800 text-slate-100 text-[11px] font-bold tracking-wider uppercase select-none border-b-2 border-amber-400 [&_tr]:divide-x [&_tr]:divide-slate-700/80">
                      <tr>
                        {duzenlemeYetkili && (
                          <th className="px-3 py-3 w-8">
                            <input
                              type="checkbox"
                              checked={filtreliAydinlatma.length > 0 && filtreliAydinlatma.every((r) => seciliIds.includes(r.id))}
                              onChange={() => toggleTumunuSec(filtreliAydinlatma.map((r) => r.id))}
                              className="rounded border-slate-300"
                            />
                          </th>
                        )}
                        {birlesikSutunlar("aydinlatma")
                          .filter((item) => item.tur === "ozel" || kullaniciSutunGorunur("aydinlatma", item.sabit.kod))
                          .map((item) => {
                            if (item.tur === "ozel") {
                              const a = item.alan;
                              return (
                                <th key={item.key} className="px-3 py-2.5 whitespace-normal leading-tight max-w-[140px] align-bottom">
                                  <span className="inline-flex items-center">
                                    <span>{a.alan_adi}</span>
                                    {renderFiltreButon(`ek:${a.alan_kodu}`, a.alan_adi, aydinlatmalar.map((r) => r.ek_alanlar?.[a.alan_kodu]))}
                                  </span>
                                </th>
                              );
                            }
                            const s = item.sabit;
                            const rawVals = aydinlatmalar.map((r) => (r as Record<string, unknown>)[s.kod]);
                            const sortOpts =
                              s.kod === "is_emri_no"
                                ? { asc: () => setAydSirala("is_emri_asc"), desc: () => setAydSirala("is_emri_desc"), ascLabel: "Artan", descLabel: "Azalan" }
                                : s.kod === "bekleme_suresi_gun"
                                ? { asc: () => setAydSirala("bekleme_asc"), desc: () => setAydSirala("bekleme_desc"), ascLabel: "Artan", descLabel: "Azalan" }
                                : s.kod === "ilce"
                                ? { asc: () => setAydSirala("ilce_asc"), ascLabel: "A → Z" }
                                : s.kod === "durum"
                                ? { asc: () => setAydSirala("durum_asc"), ascLabel: "A → Z" }
                                : undefined;
                            const sortOk =
                              s.kod === "is_emri_no" ? (aydSirala === "is_emri_asc" ? "↑" : aydSirala === "is_emri_desc" ? "↓" : "")
                              : s.kod === "bekleme_suresi_gun" ? (aydSirala === "bekleme_asc" ? "↑" : aydSirala === "bekleme_desc" ? "↓" : "")
                              : s.kod === "ilce" ? (aydSirala === "ilce_asc" ? "↑" : "")
                              : s.kod === "durum" ? (aydSirala === "durum_asc" ? "↑" : "")
                              : "";
                            return (
                              <th
                                key={item.key}
                                className={`px-3 py-2.5 whitespace-normal leading-tight max-w-[140px] align-bottom transition-colors ${
                                  sortOk ? "bg-amber-500/15 text-amber-200 shadow-[inset_0_-2px_0_#f59e0b]" : ""
                                }`}
                              >
                                <span className="inline-flex items-center">
                                  <span>
                                    {s.ad}
                                    {sortOk && <span className="ml-1 text-amber-400 font-bold">{sortOk}</span>}
                                  </span>
                                  {renderFiltreButon(s.kod, s.ad, rawVals, sortOpts)}
                                </span>
                              </th>
                            );
                          })}
                        <th className="px-4 py-3 text-right sticky right-0 z-30 bg-slate-800 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.25)]">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                      {filtreliAydinlatma.map((r, rowIdx) => {
                        const sel = seciliIds.includes(r.id);
                        const isOdd = rowIdx % 2 === 1;
                        return (
                        <tr key={r.id} onDoubleClick={(e) => satirCiftTiklaDuzenle(e, "aydinlatma", r as unknown as Record<string, unknown>)} className={`transition-colors divide-x divide-slate-200/70 ${sel ? "bg-amber-50/80 hover:bg-amber-100/70" : "odd:bg-white even:bg-slate-50/75 hover:bg-amber-50/45"}`}>
                          {duzenlemeYetkili && (
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={sel}
                                onChange={() => toggleSecili(r.id)}
                                className="rounded border-slate-300"
                              />
                            </td>
                          )}
                          {birlesikSutunlar("aydinlatma")
                            .filter((item) => item.tur === "ozel" || kullaniciSutunGorunur("aydinlatma", item.sabit.kod))
                            .map((item) => {
                              if (item.tur === "ozel") {
                                const a = item.alan;
                                return (
                                  <td key={item.key} className="px-4 py-2.5">
                                    <span className="text-slate-700"><span className="block max-w-[220px] truncate" title={r.ek_alanlar?.[a.alan_kodu] ? String(r.ek_alanlar?.[a.alan_kodu]) : undefined}>{formatSayiHucre(r.ek_alanlar?.[a.alan_kodu])}</span></span>
                                  </td>
                                );
                              }
                              const s = item.sabit;
                              if (s.kod === "is_emri_no") return <td key={item.key} className="px-4 py-2.5 font-semibold">{r.is_emri_no}</td>;
                              if (s.kod === "ilce") return <td key={item.key} className="px-4 py-2.5 font-medium">{r.ilce}</td>;
                              if (s.kod === "adres") return <td key={item.key} className="px-4 py-2.5 text-slate-700">{r.adres || "-"}</td>;
                              if (s.kod === "bekleme_suresi_gun") return <td key={item.key} className="px-4 py-2.5 font-semibold text-amber-700">{Number(r.bekleme_suresi_gun).toLocaleString("tr-TR")}</td>;
                              return (
                                <td key={item.key} className="px-4 py-2.5 whitespace-nowrap" onClick={(e) => duzenlemeYetkili && e.stopPropagation()}>
                                  {duzenlemeYetkili ? (
                                    <select
                                      value={r.durum}
                                      title="Durumu hızlı değiştirmek için tıklayın"
                                      onChange={(e) =>
                                        guncelle("/api/aydinlatma", {
                                          id: r.id,
                                          durum: e.target.value,
                                        })
                                      }
                                      className={`text-xs font-semibold border rounded-full px-2.5 py-0.5 cursor-pointer outline-none hover:ring-2 hover:ring-slate-300/70 transition ${durumRenkSinifi(r.durum)}`}
                                    >
                                      {Array.from(new Set([r.durum, ...aydDurumListesi].filter(Boolean))).map((opt) => (
                                        <option key={opt} value={opt} className="bg-white text-slate-800">{opt}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span className={`inline-flex items-center text-xs font-semibold border rounded-full px-2.5 py-0.5 ${durumRenkSinifi(r.durum)}`}>
                                      {r.durum}
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          <td className={`px-3 py-2.5 text-right whitespace-nowrap sticky right-0 z-10 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.08)] ${sel ? "bg-amber-50" : isOdd ? "bg-slate-50" : "bg-white"}`}>
                            <button
                              onClick={(e) =>
                                islemMenuAc(
                                  e,
                                  `ayd-${r.id}`,
                                  "aydinlatma",
                                  r.id,
                                  r as unknown as Record<string, unknown>,
                                  "/api/aydinlatma", r.is_emri_no
                                )
                              }
                              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition ${
                                acikIslemMenu?.key === `ayd-${r.id}`
                                  ? "bg-slate-900 text-white border-slate-900"
                                  : "text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-transparent hover:border-slate-200"
                              }`}
                              title="İşlemler"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                      {filtreliAydinlatma.length === 0 && (
                        <tr>
                          <td colSpan={7 + modulAlanlari("aydinlatma").length} className="px-4 py-2">
                            {yukleniyor ? iskeletIcerik() : bosTabloIcerik("aydinlatma", "BEKLEYEN AYDINLATMALAR", "Bekleyen aydınlatma kaydı yok", "Arama/filtreleri temizleyebilir veya Excel yükleyebilirsiniz.")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {aktifGorunum === "hucreler" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl border shrink-0 ${modulIkonRenk("hucreler", "HÜCRE").box}`}>{modulIkonGetir("hucreler", "HÜCRE", "w-5 h-5")}</div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">Arızalı Hücreler Dashboard {filtreliRozet()}</h2>
                      <p className="text-sm text-slate-500">Trafo bazlı arızalı hücre envanteri ve onarım durumu</p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {raporIndirDropdown("hucreler")}
                  {duzenlemeYetkili && (
                    <>
                      <button
                        onClick={() => evrenselExcelAc("hucreler", "Arızalı Hücreler", true)}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-4 py-2.5 rounded-xl"
                      >
                        <FileSpreadsheet className="w-4 h-4" /> Excel Yükle (.xlsx / .csv)
                      </button>
                      <button onClick={() => modalAc("hucreler")} className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-4 py-2.5 rounded-xl">
                        <Plus className="w-4 h-4" /> Yeni Hücre Kaydı
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className={`bg-white border rounded-xl shadow-sm overflow-hidden transition-all ${(ilceFiltre !== "TÜMÜ" || yilFiltre !== "TÜMÜ" || arama.trim().length > 0 || sadeceCiftKayit || Object.values(sutunFiltreler).some((a) => a.length > 0)) ? "border-amber-400 ring-2 ring-amber-400/20" : "border-slate-200"}`}>
                <div className="p-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input type="text" value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Trafo ID, trafo adı veya hücre tipi ara..." className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400" />
                    {arama && (
                      <button type="button" onClick={() => setArama("")} aria-label="Aramayı temizle" className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 transition">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {renderAktifFiltreRozetleri((k) => {
                    if (k.startsWith("ek:")) return modulAlanlari("hucreler").find((a) => a.alan_kodu === k.slice(3))?.alan_adi || k.slice(3);
                    return siraliSabitSutunlar("hucreler").find((s) => s.kod === k)?.ad || k;
                  })}
                  <div className="ml-auto flex items-center gap-2 whitespace-nowrap">
                    {(ciftKayitIds.hucreler.size > 0 || sadeceCiftKayit) && (
                      <button
                        type="button"
                        onClick={() => setSadeceCiftKayit((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${sadeceCiftKayit ? "bg-amber-500 text-slate-950 border-amber-500" : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"}`}
                        title="Mükerrer (çift) kayıtları filtrele"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Çift Kayıt ({ciftKayitIds.hucreler.size})
                      </button>
                    )}
                    {renderSutunMenu("hucreler", siraliSabitSutunlar("hucreler").filter((s) => sutunGorunurMu("hucreler", s.kod)).map((s) => ({ kod: s.kod, ad: s.ad })))}
                    <span className="text-xs font-medium text-slate-500">
                      {filtreliHucreler.length} kayıt
                    </span>
                  </div>
                </div>
                {duzenlemeYetkili && seciliIds.length > 0 && (
                  <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-amber-900">{seciliIds.length} kayıt seçildi</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSeciliIds([]);
                          setTopluDurum("");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-medium rounded-lg transition"
                        title="Tüm seçimleri temizle"
                      >
                        <X className="w-3.5 h-3.5" /> Seçimi İptal Et
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={topluDurum}
                        onChange={(e) => setTopluDurum(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                      >
                        <option value="">Toplu Durum Seç...</option>
                        {hucreDurumListesi.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                      <button
                        type="button"
                        disabled={!topluDurum || topluIslemYukleniyor}
                        onClick={() => topluGuncelle("/api/hucreler", { durum: topluDurum })}
                        className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded-lg disabled:opacity-50"
                      >
                        Durumu Uygula
                      </button>
                      <button
                        type="button"
                        onClick={() => raporOnizlemeAc("hucreler", "pdf", true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg transition"
                      >
                        <Download className="w-3.5 h-3.5" /> Seçilenleri Rapor İndir
                      </button>
                      <button
                        type="button"
                        disabled={topluIslemYukleniyor}
                        onClick={() => topluSil("/api/hucreler")}
                        className="px-3 py-1.5 bg-rose-600 text-white font-semibold rounded-lg disabled:opacity-50"
                      >
                        Seçilenleri Sil
                      </button>
                    </div>
                  </div>
                )}
                {(() => { const c = renderIlceCipleri(yilHucreler); const ids = filtreliHucreler.map((r) => r.id); const hepsiSecili = ids.length > 0 && ids.every((id) => seciliIds.includes(id)); if (!c && !(duzenlemeYetkili && ids.length > 0)) return null; return <div className="px-3.5 py-2 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">{c || <span />}{duzenlemeYetkili && ids.length > 0 && <button type="button" onClick={() => toggleTumunuSec(ids)} className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${hepsiSecili ? "bg-slate-900 text-amber-300 border-slate-900" : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"}`}>{hepsiSecili ? "Seçimi Kaldır" : `Tümünü Seç (${ids.length})`}</button>}</div>; })()}
                <div className="overflow-auto max-h-[calc(100vh-285px)] min-h-[280px]">
                  <table className="w-full min-w-max text-sm text-left whitespace-nowrap">
                    <thead className="sticky top-0 z-20 bg-slate-800 text-slate-100 text-[11px] font-bold tracking-wider uppercase select-none border-b-2 border-rose-400 [&_tr]:divide-x [&_tr]:divide-slate-700/80">
                      <tr>
                        {duzenlemeYetkili && (
                          <th className="px-3 py-3 w-8">
                            <input
                              type="checkbox"
                              checked={filtreliHucreler.length > 0 && filtreliHucreler.every((r) => seciliIds.includes(r.id))}
                              onChange={() => toggleTumunuSec(filtreliHucreler.map((r) => r.id))}
                              className="rounded border-slate-300"
                            />
                          </th>
                        )}
                        {birlesikSutunlar("hucreler")
                          .filter((item) => item.tur === "ozel" || kullaniciSutunGorunur("hucreler", item.sabit.kod))
                          .map((item) => {
                            if (item.tur === "ozel") {
                              const a = item.alan;
                              return (
                                <th key={item.key} className="px-3 py-2.5 whitespace-normal leading-tight max-w-[140px] align-bottom">
                                  <span className="inline-flex items-center">
                                    <span>{a.alan_adi}</span>
                                    {renderFiltreButon(`ek:${a.alan_kodu}`, a.alan_adi, hucreler.map((r) => r.ek_alanlar?.[a.alan_kodu]))}
                                  </span>
                                </th>
                              );
                            }
                            const s = item.sabit;
                            if (s.kod === "sira_no") {
                              return (
                                <th
                                  key={item.key}
                                  onClick={() => setHucreSirala(hucreSirala === "id_desc" ? "id_asc" : "id_desc")}
                                  className={`px-4 py-3 cursor-pointer hover:text-amber-300 whitespace-nowrap transition-colors ${
                                    hucreSirala === "id_desc" || hucreSirala === "id_asc" ? "bg-amber-500/15 text-amber-200 shadow-[inset_0_-2px_0_#f59e0b]" : ""
                                  }`}
                                >
                                  Sıra No {hucreSirala === "id_desc" ? <span className="text-amber-400 font-bold">↓</span> : hucreSirala === "id_asc" ? <span className="text-amber-400 font-bold">↑</span> : ""}
                                </th>
                              );
                            }
                            const rawVals = hucreler.map((r) => (r as Record<string, unknown>)[s.kod]);
                            const sortOpts =
                              s.kod === "ilce"
                                ? { asc: () => setHucreSirala("ilce_asc"), ascLabel: "A → Z" }
                                : s.kod === "trafo_adi"
                                ? { asc: () => setHucreSirala("trafo_asc"), ascLabel: "A → Z" }
                                : s.kod === "hucre_tipi"
                                ? { asc: () => setHucreSirala("tip_asc"), ascLabel: "A → Z" }
                                : s.kod === "durum"
                                ? { asc: () => setHucreSirala("durum_asc"), ascLabel: "A → Z" }
                                : undefined;
                            const sortOk =
                              s.kod === "ilce" ? (hucreSirala === "ilce_asc" ? "↑" : "")
                              : s.kod === "trafo_adi" ? (hucreSirala === "trafo_asc" ? "↑" : "")
                              : s.kod === "hucre_tipi" ? (hucreSirala === "tip_asc" ? "↑" : "")
                              : s.kod === "durum" ? (hucreSirala === "durum_asc" ? "↑" : "")
                              : "";
                            return (
                              <th
                                key={item.key}
                                className={`px-3 py-2.5 whitespace-normal leading-tight max-w-[140px] align-bottom transition-colors ${
                                  sortOk ? "bg-amber-500/15 text-amber-200 shadow-[inset_0_-2px_0_#f59e0b]" : ""
                                }`}
                              >
                                <span className="inline-flex items-center">
                                  <span>
                                    {s.ad}
                                    {sortOk && <span className="ml-1 text-amber-400 font-bold">{sortOk}</span>}
                                  </span>
                                  {renderFiltreButon(s.kod, s.ad, rawVals, sortOpts)}
                                </span>
                              </th>
                            );
                          })}
                        <th className="px-4 py-3 text-right sticky right-0 z-30 bg-slate-800 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.25)]">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                      {filtreliHucreler.map((r, rowIdx) => {
                        const sel = seciliIds.includes(r.id);
                        const isOdd = rowIdx % 2 === 1;
                        return (
                        <tr key={r.id} onDoubleClick={(e) => satirCiftTiklaDuzenle(e, "hucreler", r as unknown as Record<string, unknown>)} className={`transition-colors divide-x divide-slate-200/70 ${sel ? "bg-amber-50/80 hover:bg-amber-100/70" : "odd:bg-white even:bg-slate-50/75 hover:bg-amber-50/45"}`}>
                          {duzenlemeYetkili && (
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={sel}
                                onChange={() => toggleSecili(r.id)}
                                className="rounded border-slate-300"
                              />
                            </td>
                          )}
                          {birlesikSutunlar("hucreler")
                            .filter((item) => item.tur === "ozel" || kullaniciSutunGorunur("hucreler", item.sabit.kod))
                            .map((item) => {
                              if (item.tur === "ozel") {
                                const a = item.alan;
                                return (
                                  <td key={item.key} className="px-4 py-2.5">
                                    <span className="text-slate-700"><span className="block max-w-[220px] truncate" title={r.ek_alanlar?.[a.alan_kodu] ? String(r.ek_alanlar?.[a.alan_kodu]) : undefined}>{formatSayiHucre(r.ek_alanlar?.[a.alan_kodu])}</span></span>
                                  </td>
                                );
                              }
                              const s = item.sabit;
                              if (s.kod === "sira_no") return <td key={item.key} className="px-4 py-2.5">{rowIdx + 1}</td>;
                              if (s.kod === "ilce") return <td key={item.key} className="px-4 py-2.5 font-medium">{r.ilce}</td>;
                              if (s.kod === "trafo_id") return <td key={item.key} className="px-4 py-2.5 font-semibold">{r.trafo_id}</td>;
                              if (s.kod === "trafo_adi") return <td key={item.key} className="px-4 py-2.5 text-slate-700">{r.trafo_adi}</td>;
                              if (s.kod === "hucre_tipi")
                                return (
                                  <td key={item.key} className="px-4 py-2.5 whitespace-nowrap" onClick={(e) => duzenlemeYetkili && e.stopPropagation()}>
                                    {duzenlemeYetkili ? (
                                      <select
                                        value={r.hucre_tipi}
                                        title="Hücre tipini hızlı değiştirmek için tıklayın"
                                        onChange={(e) =>
                                          guncelle("/api/hucreler", {
                                            id: r.id,
                                            hucre_tipi: e.target.value,
                                          })
                                        }
                                        className="text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-full px-2.5 py-0.5 cursor-pointer outline-none hover:ring-2 hover:ring-slate-300/70 transition"
                                      >
                                        {Array.from(new Set([r.hucre_tipi, ...hucreTipListesi].filter(Boolean))).map((opt) => (
                                          <option key={opt} value={opt} className="bg-white text-slate-800">{opt}</option>
                                        ))}
                                      </select>
                                    ) : (
                                      <span className="inline-flex items-center text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-full px-2.5 py-0.5">
                                        {r.hucre_tipi}
                                      </span>
                                    )}
                                  </td>
                                );
                              return (
                                <td key={item.key} className="px-4 py-2.5 whitespace-nowrap" onClick={(e) => duzenlemeYetkili && e.stopPropagation()}>
                                  {duzenlemeYetkili ? (
                                    <select
                                      value={r.durum}
                                      title="Durumu hızlı değiştirmek için tıklayın"
                                      onChange={(e) =>
                                        guncelle("/api/hucreler", {
                                          id: r.id,
                                          durum: e.target.value,
                                        })
                                      }
                                      className={`text-xs font-semibold border rounded-full px-2.5 py-0.5 cursor-pointer outline-none hover:ring-2 hover:ring-slate-300/70 transition ${durumRenkSinifi(r.durum)}`}
                                    >
                                      {Array.from(new Set([r.durum, ...hucreDurumListesi].filter(Boolean))).map((opt) => (
                                        <option key={opt} value={opt} className="bg-white text-slate-800">{opt}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span className={`inline-flex items-center text-xs font-semibold border rounded-full px-2.5 py-0.5 ${durumRenkSinifi(r.durum)}`}>
                                      {r.durum}
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          <td className={`px-3 py-2.5 text-right whitespace-nowrap sticky right-0 z-10 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.08)] ${sel ? "bg-amber-50" : isOdd ? "bg-slate-50" : "bg-white"}`}>
                            <button
                              onClick={(e) =>
                                islemMenuAc(
                                  e,
                                  `huc-${r.id}`,
                                  "hucreler",
                                  r.id,
                                  r as unknown as Record<string, unknown>,
                                  "/api/hucreler", r.trafo_adi
                                )
                              }
                              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition ${
                                acikIslemMenu?.key === `huc-${r.id}`
                                  ? "bg-slate-900 text-white border-slate-900"
                                  : "text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-transparent hover:border-slate-200"
                              }`}
                              title="İşlemler"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                      {filtreliHucreler.length === 0 && (
                        <tr>
                          <td colSpan={7 + modulAlanlari("hucreler").length} className="px-4 py-2">
                            {yukleniyor ? iskeletIcerik() : bosTabloIcerik("hucreler", "ARIZALI HÜCRELER", "Henüz arızalı hücre kaydı yok", "Yeni kayıt ekleyebilir veya Excel ile toplu aktarabilirsiniz.")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {aktifGorunum === "goruntulu_teyit" && (() => {
            const aktifHafta =
              yilGoruntuluTeyitler.find((h) => h.week_id === seciliGtHafta) || yilGoruntuluTeyitler[0] || null;
            const pl = aktifHafta?.payload || {};
            const totals = pl.totals || { ok: 0, nok: 0, total: 0, suitable: 0, unsuitable: 0 };
            const eslesmeOran = totals.total > 0 ? Math.round((totals.ok / totals.total) * 10000) / 100 : 0;
            const uygunlukOran = totals.total > 0 ? Math.round((totals.suitable / totals.total) * 10000) / 100 : 0;
            const hedefE = Number(aktifHafta?.hedef_eslesme ?? 90);
            const hedefU = Number(aktifHafta?.hedef_uygunluk ?? 90);

            const ilceKisiti = kullanici.sorumlu_ilce_ad
              ? kullanici.sorumlu_ilce_ad.toLocaleUpperCase("tr-TR")
              : null;

            const rawBusinesses = (pl.businesses || []).filter(
              (b) => !ilceKisiti || b.name.trim().toLocaleUpperCase("tr-TR") === ilceKisiti
            );
            const businesses = [...rawBusinesses].sort((a, b) => {
              const totA = a.ok + a.nok;
              const totB = b.ok + b.nok;
              const esA = totA > 0 ? a.ok / totA : 0;
              const esB = totB > 0 ? b.ok / totB : 0;
              const uyA = totA > 0 ? a.suitable / totA : 0;
              const uyB = totB > 0 ? b.suitable / totB : 0;
              const dir = gtIlceSirala.yon === "asc" ? 1 : -1;
              switch (gtIlceSirala.alan) {
                case "name":
                  return dir * a.name.localeCompare(b.name, "tr-TR");
                case "total":
                  return dir * (totA - totB);
                case "ok":
                  return dir * (a.ok - b.ok);
                case "nok":
                  return dir * (a.nok - b.nok);
                case "eslesme":
                  return dir * (esA - esB);
                case "suitable":
                  return dir * (a.suitable - b.suitable);
                case "unsuitable":
                  return dir * (a.unsuitable - b.unsuitable);
                case "uygunluk":
                default:
                  return dir * (uyA - uyB);
              }
            });
            const q = arama.trim().toLocaleLowerCase("tr-TR");
            const rawPeople = (pl.people || []).filter((pRow) => {
              if (ilceKisiti && pRow.business.trim().toLocaleUpperCase("tr-TR") !== ilceKisiti) return false;
              if (!q) return true;
              return (
                pRow.name.toLocaleLowerCase("tr-TR").includes(q) ||
                pRow.business.toLocaleLowerCase("tr-TR").includes(q)
              );
            });
            const people = [...rawPeople].sort((a, b) => {
              const dir = gtPersonelSirala.yon === "asc" ? 1 : -1;
              switch (gtPersonelSirala.alan) {
                case "name":
                  return dir * a.name.localeCompare(b.name, "tr-TR");
                case "business":
                  return dir * a.business.localeCompare(b.business, "tr-TR");
                case "ok":
                  return dir * (a.ok - b.ok);
                case "nok":
                  return dir * (a.nok - b.nok);
                case "suitable":
                  return dir * (a.suitable - b.suitable);
                case "unsuitable":
                  return dir * (a.unsuitable - b.unsuitable);
                default:
                  return 0;
              }
            });
            const toggleIlceSort = (alan: typeof gtIlceSirala.alan) => {
              setGtIlceSirala((prev) =>
                prev.alan === alan
                  ? { alan, yon: prev.yon === "desc" ? "asc" : "desc" }
                  : { alan, yon: alan === "name" ? "asc" : "desc" }
              );
            };
            const togglePersonelSort = (alan: typeof gtPersonelSirala.alan) => {
              setGtPersonelSirala((prev) =>
                prev.alan === alan
                  ? { alan, yon: prev.yon === "desc" ? "asc" : "desc" }
                  : { alan, yon: alan === "name" || alan === "business" ? "asc" : "desc" }
              );
            };
            const detaylar = [
              ...(pl.badDetails || []).map((d) => ({ ...d, tip: "UYGUNSUZ" })),
              ...(pl.nokDetails || []).map((d) => ({ ...d, tip: "EŞLEŞMEDİ" })),
            ].filter((d) => {
              if (ilceKisiti && d.business.trim().toLocaleUpperCase("tr-TR") !== ilceKisiti) return false;
              if (!q) return true;
              return (
                d.person.toLocaleLowerCase("tr-TR").includes(q) ||
                d.business.toLocaleLowerCase("tr-TR").includes(q) ||
                d.workOrder.toLocaleLowerCase("tr-TR").includes(q)
              );
            });

            return (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">Görüntülü Teyit Haftalık Raporları {filtreliRozet()}</h2>
                    <p className="text-sm text-slate-500">
                      Supabase Görüntülü Teyit uygulamasından senkronize edilen haftalık performans verileri
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {yilGoruntuluTeyitler.length > 0 && (
                      <select
                        value={aktifHafta?.week_id || ""}
                        onChange={(e) => setSeciliGtHafta(e.target.value)}
                        className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl"
                      >
                        {yilGoruntuluTeyitler.map((h) => (
                          <option key={h.week_id} value={h.week_id}>
                            {h.etiket}
                          </option>
                        ))}
                      </select>
                    )}
                    {aktifHafta && (
                      <button
                        type="button"
                        onClick={() => {
                          const haftaEtiket = (aktifHafta.week_id || "Rapor").replace(/\s+/g, "_");
                          if (gtAltSekme === "ilce") {
                            const headers = ["İlçe / Birim", "Toplam", "OK", "NOK", "Eşleşme %", "Uygun", "Uygunsuz", "Uygunluk %"];
                            const rows = businesses.map((b) => {
                              const tot = b.ok + b.nok;
                              const eOran = tot > 0 ? Math.round((b.ok / tot) * 10000) / 100 : 0;
                              const uOran = tot > 0 ? Math.round((b.suitable / tot) * 10000) / 100 : 0;
                              return [
                                b.name,
                                tot,
                                b.ok,
                                b.nok,
                                `%${eOran.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                                b.suitable,
                                b.unsuitable,
                                `%${uOran.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                              ];
                            });
                            const tTot = businesses.reduce((s, b) => s + b.ok + b.nok, 0);
                            const tOk = businesses.reduce((s, b) => s + b.ok, 0);
                            const tNok = businesses.reduce((s, b) => s + b.nok, 0);
                            const tS = businesses.reduce((s, b) => s + b.suitable, 0);
                            const tU = businesses.reduce((s, b) => s + b.unsuitable, 0);
                            const tE = tTot > 0 ? Math.round((tOk / tTot) * 10000) / 100 : 0;
                            const tUy = tTot > 0 ? Math.round((tS / tTot) * 10000) / 100 : 0;
                            exportRowsToXlsx(`Goruntulu_Teyit_Ilce_${haftaEtiket}.xlsx`, headers, rows, {
                              title: `GÖRÜNTÜLÜ TEYİT — İLÇE / BİRİM ÖZETİ (${aktifHafta.etiket})`,
                              subtitle: `Tarih Aralığı: ${aktifHafta.tarih_araligi || aktifHafta.week_id} • Hedef Eşleşme: %${hedefE} • Hedef Uygunluk: %${hedefU}`,
                              theme: "violet",
                              sheetName: "İlçe Özeti",
                              summaryRow: [
                                "GENEL TOPLAM",
                                tTot,
                                tOk,
                                tNok,
                                `%${tE.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                                tS,
                                tU,
                                `%${tUy.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                              ],
                            });
                          } else if (gtAltSekme === "personel") {
                            const headers = ["Personel", "İlçe / Birim", "OK", "NOK", "Uygun", "Uygunsuz"];
                            const rows = people.map((pr) => [pr.name, pr.business, pr.ok, pr.nok, pr.suitable, pr.unsuitable]);
                            const pOk = people.reduce((s, x) => s + x.ok, 0);
                            const pNok = people.reduce((s, x) => s + x.nok, 0);
                            const pS = people.reduce((s, x) => s + x.suitable, 0);
                            const pU = people.reduce((s, x) => s + x.unsuitable, 0);
                            exportRowsToXlsx(`Goruntulu_Teyit_Personel_${haftaEtiket}.xlsx`, headers, rows, {
                              title: `GÖRÜNTÜLÜ TEYİT — PERSONEL PERFORMANSI (${aktifHafta.etiket})`,
                              subtitle: `Tarih Aralığı: ${aktifHafta.tarih_araligi || aktifHafta.week_id} • Personel Sayısı: ${rows.length}`,
                              theme: "violet",
                              sheetName: "Personel",
                              summaryRow: ["GENEL TOPLAM", `${rows.length} Personel`, pOk, pNok, pS, pU],
                            });
                          } else {
                            const headers = ["Tarih", "Tür", "İlçe / Birim", "Personel", "İş Emri No", "Not"];
                            const rows = detaylar.map((d) => [d.date, d.tip, d.business, d.person, d.workOrder, d.note || ""]);
                            exportRowsToXlsx(`Goruntulu_Teyit_Detay_${haftaEtiket}.xlsx`, headers, rows, {
                              title: `GÖRÜNTÜLÜ TEYİT — UYGUNSUZ & EŞLEŞMEYEN (${aktifHafta.etiket})`,
                              subtitle: `Tarih Aralığı: ${aktifHafta.tarih_araligi || aktifHafta.week_id} • Toplam Kayıt: ${rows.length}`,
                              theme: "rose",
                              sheetName: "Uygunsuz & Eşleşmeyen",
                            });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-medium px-3.5 py-2.5 rounded-xl"
                      >
                        <Download className="w-4 h-4" /> Excel&apos;e İndir
                      </button>
                    )}
                    <button
                      onClick={gtSenkronizeEt}
                      disabled={gtSyncYukleniyor}
                      className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${gtSyncYukleniyor ? "animate-spin" : ""}`} />
                      {gtSyncYukleniyor ? "Eşitleniyor..." : "Supabase'den Güncelle"}
                    </button>
                  </div>
                </div>

                {gtSyncMesaj && (
                  <div className="bg-violet-50 border border-violet-200 text-violet-900 px-4 py-3 rounded-xl text-xs font-medium">
                    {gtSyncMesaj}
                  </div>
                )}

                {!aktifHafta ? (
                  <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700">Henüz senkronize edilmiş haftalık rapor yok.</p>
                    <p className="text-xs text-slate-500">
                      Sağ üstteki &ldquo;Supabase&apos;den Güncelle&rdquo; butonuna basarak tüm haftalık raporları çekebilirsiniz.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-500 uppercase">Toplam İş Emri</p>
                        <p className="text-3xl font-bold text-slate-900 mt-2">{totals.total}</p>
                        <p className="text-xs text-slate-400 mt-1">{aktifHafta.tarih_araligi || aktifHafta.week_id}</p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-500 uppercase">Eşleşen (OK)</p>
                        <p className="text-3xl font-bold text-slate-900 mt-2">
                          {totals.ok}{" "}
                          <span className={`text-sm font-bold ${eslesmeOran >= hedefE ? "text-emerald-600" : "text-rose-600"}`}>
                            %{eslesmeOran.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </p>
                        <p className="text-xs text-slate-400 mt-1">Hedef: %{hedefE} • NOK: {totals.nok}</p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-500 uppercase">Uygun (Suitable)</p>
                        <p className="text-3xl font-bold text-slate-900 mt-2">
                          {totals.suitable}{" "}
                          <span className={`text-sm font-bold ${uygunlukOran >= hedefU ? "text-emerald-600" : "text-amber-600"}`}>
                            %{uygunlukOran.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </p>
                        <p className="text-xs text-slate-400 mt-1">Hedef: %{hedefU}</p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-500 uppercase">Uygunsuz / Eşleşmeyen</p>
                        <p className="text-3xl font-bold text-rose-600 mt-2">{totals.unsuitable + totals.nok}</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Uygunsuz: {totals.unsuitable} • Eşleşmeyen: {totals.nok}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => setGtAltSekme("ilce")}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${gtAltSekme === "ilce" ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-700"}`}
                        >
                          İlçe / Birim Özeti ({businesses.length})
                        </button>
                        <button
                          onClick={() => setGtAltSekme("personel")}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${gtAltSekme === "personel" ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-700"}`}
                        >
                          Personel Performansı ({people.length})
                        </button>
                        <button
                          onClick={() => setGtAltSekme("detay")}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${gtAltSekme === "detay" ? "bg-rose-600 text-white" : "bg-white border border-slate-200 text-slate-700"}`}
                        >
                          Uygunsuz &amp; Eşleşmeyen ({detaylar.length})
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {gtAltSekme === "ilce" && (
                          <select
                            value={`${gtIlceSirala.alan}_${gtIlceSirala.yon}`}
                            onChange={(e) => {
                              const [alan, yon] = e.target.value.split("_") as [typeof gtIlceSirala.alan, "asc" | "desc"];
                              setGtIlceSirala({ alan, yon });
                            }}
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-xl text-slate-700"
                          >
                            <option value="uygunluk_desc">Sırala: Uygunluk % (Büyükten Küçüğe)</option>
                            <option value="eslesme_desc">Sırala: Eşleşme % (Büyükten Küçüğe)</option>
                            <option value="total_desc">Sırala: Toplam İş Emri (Büyükten Küçüğe)</option>
                            <option value="ok_desc">Sırala: OK (Büyükten Küçüğe)</option>
                            <option value="nok_desc">Sırala: NOK (Büyükten Küçüğe)</option>
                            <option value="name_asc">Sırala: İlçe / Birim (A-Z)</option>
                          </select>
                        )}
                        {gtAltSekme === "personel" && (
                          <select
                            value={`${gtPersonelSirala.alan}_${gtPersonelSirala.yon}`}
                            onChange={(e) => {
                              const [alan, yon] = e.target.value.split("_") as [typeof gtPersonelSirala.alan, "asc" | "desc"];
                              setGtPersonelSirala({ alan, yon });
                            }}
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-xl text-slate-700"
                          >
                            <option value="nok_desc">Sırala: NOK (Büyükten Küçüğe)</option>
                            <option value="ok_desc">Sırala: OK (Büyükten Küçüğe)</option>
                            <option value="suitable_desc">Sırala: Uygun (Büyükten Küçüğe)</option>
                            <option value="unsuitable_desc">Sırala: Uygunsuz (Büyükten Küçüğe)</option>
                            <option value="name_asc">Sırala: Personel (A-Z)</option>
                            <option value="business_asc">Sırala: İlçe / Birim (A-Z)</option>
                          </select>
                        )}
                        {gtAltSekme !== "ilce" && (
                          <div className="relative w-full sm:w-64">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              value={arama}
                              onChange={(e) => setArama(e.target.value)}
                              placeholder="Personel, birim veya iş emri ara..."
                              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400"
                            />
                            {arama && (
                              <button type="button" onClick={() => setArama("")} aria-label="Aramayı temizle" className="absolute right-2 top-1.5 p-0.5 text-slate-400 hover:text-slate-700 transition">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {gtAltSekme === "ilce" && (
                      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
                        <table className="w-full min-w-max text-sm text-left whitespace-nowrap">
                          <thead className="bg-slate-800 text-slate-100 text-[11px] font-bold tracking-wider uppercase select-none border-b-2 border-violet-400 [&_tr]:divide-x [&_tr]:divide-slate-700/80">
                            <tr>
                              <th onClick={() => toggleIlceSort("name")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                İlçe / Birim {gtIlceSirala.alan === "name" ? (gtIlceSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => toggleIlceSort("total")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                Toplam {gtIlceSirala.alan === "total" ? (gtIlceSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => toggleIlceSort("ok")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                OK {gtIlceSirala.alan === "ok" ? (gtIlceSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => toggleIlceSort("nok")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                NOK {gtIlceSirala.alan === "nok" ? (gtIlceSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => toggleIlceSort("eslesme")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                Eşleşme % {gtIlceSirala.alan === "eslesme" ? (gtIlceSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => toggleIlceSort("suitable")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                Uygun {gtIlceSirala.alan === "suitable" ? (gtIlceSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => toggleIlceSort("unsuitable")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                Uygunsuz {gtIlceSirala.alan === "unsuitable" ? (gtIlceSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => toggleIlceSort("uygunluk")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                Uygunluk % {gtIlceSirala.alan === "uygunluk" ? (gtIlceSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                            {businesses.map((b) => {
                              const tot = b.ok + b.nok;
                              const eOran = tot > 0 ? Math.round((b.ok / tot) * 10000) / 100 : 0;
                              const uOran = tot > 0 ? Math.round((b.suitable / tot) * 10000) / 100 : 0;
                              return (
                                <tr key={b.name} className="hover:bg-slate-50">
                                  <td className="px-4 py-2.5 font-semibold">{b.name}</td>
                                  <td className="px-4 py-2.5">{tot}</td>
                                  <td className="px-4 py-2.5 text-emerald-700 font-medium">{b.ok}</td>
                                  <td className="px-4 py-2.5 text-rose-600 font-medium">{b.nok}</td>
                                  <td className="px-4 py-2.5">
                                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${eOran >= hedefE ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
                                      %{eOran.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2.5 text-emerald-700 font-medium">{b.suitable}</td>
                                  <td className="px-4 py-2.5 text-amber-700 font-medium">{b.unsuitable}</td>
                                  <td className="px-4 py-2.5">
                                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${uOran >= hedefU ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                                      %{uOran.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {gtAltSekme === "personel" && (
                      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
                        <table className="w-full min-w-max text-sm text-left whitespace-nowrap">
                          <thead className="bg-slate-800 text-slate-100 text-[11px] font-bold tracking-wider uppercase select-none border-b-2 border-violet-400 [&_tr]:divide-x [&_tr]:divide-slate-700/80">
                            <tr>
                              <th onClick={() => togglePersonelSort("name")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                Personel {gtPersonelSirala.alan === "name" ? (gtPersonelSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => togglePersonelSort("business")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                İlçe / Birim {gtPersonelSirala.alan === "business" ? (gtPersonelSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => togglePersonelSort("ok")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                OK {gtPersonelSirala.alan === "ok" ? (gtPersonelSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => togglePersonelSort("nok")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                NOK {gtPersonelSirala.alan === "nok" ? (gtPersonelSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => togglePersonelSort("suitable")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                Uygun {gtPersonelSirala.alan === "suitable" ? (gtPersonelSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                              <th onClick={() => togglePersonelSort("unsuitable")} className="px-4 py-3 cursor-pointer hover:text-amber-300">
                                Uygunsuz {gtPersonelSirala.alan === "unsuitable" ? (gtPersonelSirala.yon === "asc" ? "↑" : "↓") : ""}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                            {people.map((pr, idx) => (
                              <tr key={`${pr.name}-${idx}`} className="hover:bg-slate-50">
                                <td className="px-4 py-2.5 font-semibold">{pr.name}</td>
                                <td className="px-4 py-2.5 font-medium text-slate-600">{pr.business}</td>
                                <td className="px-4 py-2.5 text-emerald-700 font-medium">{pr.ok}</td>
                                <td className="px-4 py-2.5 text-rose-600 font-medium">{pr.nok}</td>
                                <td className="px-4 py-2.5 text-emerald-700 font-medium">{pr.suitable}</td>
                                <td className="px-4 py-2.5 text-amber-700 font-medium">{pr.unsuitable}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {gtAltSekme === "detay" && (
                      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
                        <table className="w-full min-w-max text-sm text-left whitespace-nowrap">
                          <thead className="bg-slate-800 text-slate-100 text-[11px] font-bold tracking-wider uppercase border-b-2 border-slate-500 [&_tr]:divide-x [&_tr]:divide-slate-700/80">
                            <tr>
                              <th className="px-4 py-3">Tarih</th>
                              <th className="px-4 py-3">Tür</th>
                              <th className="px-4 py-3">İlçe / Birim</th>
                              <th className="px-4 py-3">Personel</th>
                              <th className="px-4 py-3">İş Emri No</th>
                              <th className="px-4 py-3">Not</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                            {detaylar.map((d, idx) => (
                              <tr key={`${d.workOrder}-${idx}`} className="hover:bg-slate-50">
                                <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{d.date}</td>
                                <td className="px-4 py-2.5">
                                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${d.tip === "UYGUNSUZ" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`}>
                                    {d.tip}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 font-medium">{d.business}</td>
                                <td className="px-4 py-2.5 font-semibold">{d.person}</td>
                                <td className="px-4 py-2.5 font-mono text-xs">{d.workOrder}</td>
                                <td className="px-4 py-2.5 text-xs text-slate-600">{d.note || "-"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {/* ÖZEL / DİNAMİK MODÜL DASHBOARD */}
          {ozelModulObj && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl border shrink-0 ${modulIkonRenk(ozelModulObj.modul_kodu, ozelModulObj.ad).box}`}>{modulIkonGetir(ozelModulObj.modul_kodu, ozelModulObj.ad, "w-5 h-5")}</div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">{ozelModulObj.ad} {filtreliRozet()}</h2>
                      <p className="text-sm text-slate-500">{ozelModulObj.aciklama || "Özel operasyon modülü"}</p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {modulAlanlari(ozelModulObj.modul_kodu).length > 0 &&
                    raporIndirDropdown(ozelModulObj.modul_kodu)}
                  {duzenlemeYetkili && (
                    <>
                      <button
                        onClick={() => evrenselExcelAc(ozelModulObj.modul_kodu, ozelModulObj.ad, false)}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-4 py-2.5 rounded-xl"
                      >
                        <FileSpreadsheet className="w-4 h-4" /> Excel Yükle (.xlsx / .csv)
                      </button>
                      <button onClick={() => modalAc(ozelModulObj.modul_kodu)} className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-4 py-2.5 rounded-xl">
                        <Plus className="w-4 h-4" /> Yeni Kayıt Ekle
                      </button>
                    </>
                  )}
                </div>
              </div>
              {modulAlanlari(ozelModulObj.modul_kodu).length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-sm text-slate-500">
                  Bu modülde henüz sütun tanımlanmadı.{" "}
                  {kullanici.rol === "admin"
                    ? "Yönetim Paneli → Modül & Sütun Tasarımcısı üzerinden soldan başlayarak kendi sütunlarınızı ekleyebilirsiniz."
                    : "Yönetici tarafından sütun tanımlandığında burada görüntülenecektir."}
                </div>
              ) : (
                <div className={`bg-white border rounded-xl shadow-sm overflow-hidden transition-all ${(ilceFiltre !== "TÜMÜ" || yilFiltre !== "TÜMÜ" || arama.trim().length > 0 || sadeceCiftKayit || Object.values(sutunFiltreler).some((a) => a.length > 0)) ? "border-amber-400 ring-2 ring-amber-400/20" : "border-slate-200"}`}>
                  <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap gap-3">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={arama}
                        onChange={(e) => setArama(e.target.value)}
                        placeholder={`${ozelModulObj.ad} içinde ara...`}
                        className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400"
                      />
                      {arama && (
                        <button type="button" onClick={() => setArama("")} aria-label="Aramayı temizle" className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 transition">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {renderAktifFiltreRozetleri((k) => {
                      if (k.startsWith("dyn:")) return modulAlanlari(ozelModulObj.modul_kodu).find((a) => a.alan_kodu === k.slice(4))?.alan_adi || k.slice(4);
                      return k;
                    })}
                    <div className="ml-auto flex items-center gap-2 whitespace-nowrap self-center">
                      {(ciftKayitIds.dinamik.size > 0 || sadeceCiftKayit) && (
                        <button
                          type="button"
                          onClick={() => setSadeceCiftKayit((v) => !v)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${sadeceCiftKayit ? "bg-amber-500 text-slate-950 border-amber-500" : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"}`}
                          title="Mükerrer (çift) kayıtları filtrele"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Çift Kayıt ({ciftKayitIds.dinamik.size})
                        </button>
                      )}
                      {renderSutunMenu(ozelModulObj.modul_kodu, modulAlanlari(ozelModulObj.modul_kodu).map((a) => ({ kod: a.alan_kodu, ad: a.alan_adi })))}
                      <span className="text-xs font-medium text-slate-500">
                        {filtreliDinamik.length} kayıt
                      </span>
                    </div>
                  </div>
                  {duzenlemeYetkili && seciliIds.length > 0 && (() => {
                    const tumAlanlar = modulAlanlari(ozelModulObj.modul_kodu);
                    const aktifAlan = tumAlanlar.find((a) => a.alan_kodu === topluAlanKod) || tumAlanlar[0] || null;
                    const isSelectAlan = aktifAlan
                      ? (aktifAlan.alan_tipi === "select" || isIlceAlani(aktifAlan)) &&
                        (isIlceAlani(aktifAlan) || aktifAlan.secenekler.length > 0)
                      : false;
                    const alanSecenekler = aktifAlan && isSelectAlan
                      ? isIlceAlani(aktifAlan) && aktifAlan.secenekler.length === 0
                        ? ilceler.map((i) => i.ad)
                        : aktifAlan.secenekler
                      : [];
                    return (
                      <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                      <span className="font-semibold text-amber-900">{seciliIds.length} kayıt seçildi</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSeciliIds([]);
                          setTopluDurum("");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-medium rounded-lg transition"
                        title="Tüm seçimleri temizle"
                      >
                        <X className="w-3.5 h-3.5" /> Seçimi İptal Et
                      </button>
                    </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {aktifAlan && (
                            <>
                              {tumAlanlar.length > 1 && (
                                <select
                                  value={aktifAlan.alan_kodu}
                                  onChange={(e) => {
                                    setTopluAlanKod(e.target.value);
                                    setTopluDurum("");
                                  }}
                                  title="Toplu güncellenecek sütun"
                                  className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs font-medium"
                                >
                                  {tumAlanlar.map((a) => (
                                    <option key={a.alan_kodu} value={a.alan_kodu}>{a.alan_adi}</option>
                                  ))}
                                </select>
                              )}
                              {isSelectAlan ? (
                                <select
                                  value={topluDurum}
                                  onChange={(e) => setTopluDurum(e.target.value)}
                                  className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                                >
                                  <option value="">{aktifAlan.alan_adi} Seç...</option>
                                  {alanSecenekler.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                                </select>
                              ) : (
                                <input
                                  type={aktifAlan.alan_tipi === "number" ? "number" : aktifAlan.alan_tipi === "date" ? "date" : "text"}
                                  value={topluDurum}
                                  onChange={(e) => setTopluDurum(e.target.value)}
                                  placeholder={`Yeni ${aktifAlan.alan_adi}...`}
                                  className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs min-w-[150px]"
                                />
                              )}
                              <button
                                type="button"
                                disabled={!topluDurum || topluIslemYukleniyor}
                                onClick={() => topluGuncelle("/api/dinamik/kayitlar", { veriler: { [aktifAlan.alan_kodu]: topluDurum } })}
                                className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded-lg disabled:opacity-50"
                              >
                                Toplu Uygula
                              </button>
                              <button
                                type="button"
                                disabled={topluIslemYukleniyor}
                                onClick={() => {
                                  if (window.confirm(`Seçili ${seciliIds.length} kaydın "${aktifAlan.alan_adi}" alanı temizlensin mi?`)) {
                                    topluGuncelle("/api/dinamik/kayitlar", { veriler: { [aktifAlan.alan_kodu]: "" } });
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-medium rounded-lg disabled:opacity-50"
                                title="Seçili kayıtların bu sütununu boşalt"
                              >
                                Temizle
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => raporOnizlemeAc(ozelModulObj.modul_kodu, "pdf", true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg transition"
                          >
                            <Download className="w-3.5 h-3.5" /> Seçilenleri Rapor İndir
                          </button>
                          <button
                            type="button"
                            disabled={topluIslemYukleniyor}
                            onClick={() => topluSil("/api/dinamik/kayitlar")}
                            className="px-3 py-1.5 bg-rose-600 text-white font-semibold rounded-lg disabled:opacity-50"
                          >
                            Seçilenleri Sil
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                  {(() => { const c = renderIlceCipleri(dinamikKayitlar); const ids = filtreliDinamik.map((r) => r.id); const hepsiSecili = ids.length > 0 && ids.every((id) => seciliIds.includes(id)); if (!c && !(duzenlemeYetkili && ids.length > 0)) return null; return <div className="px-3.5 py-2 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">{c || <span />}{duzenlemeYetkili && ids.length > 0 && <button type="button" onClick={() => toggleTumunuSec(ids)} className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${hepsiSecili ? "bg-slate-900 text-amber-300 border-slate-900" : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"}`}>{hepsiSecili ? "Seçimi Kaldır" : `Tümünü Seç (${ids.length})`}</button>}</div>; })()}
                <div className="overflow-auto max-h-[calc(100vh-285px)] min-h-[280px]">
                  <table className="w-full min-w-max text-sm text-left whitespace-nowrap">
                    <thead className="sticky top-0 z-20 bg-slate-800 text-slate-100 text-[11px] font-bold tracking-wider uppercase select-none border-b-2 border-emerald-400 [&_tr]:divide-x [&_tr]:divide-slate-700/80">
                      <tr>
                        {duzenlemeYetkili && (
                          <th className="px-3 py-3 w-8">
                            <input
                              type="checkbox"
                              checked={filtreliDinamik.length > 0 && filtreliDinamik.every((r) => seciliIds.includes(r.id))}
                              onChange={() => toggleTumunuSec(filtreliDinamik.map((r) => r.id))}
                              className="rounded border-slate-300"
                            />
                          </th>
                        )}
                        {modulAlanlari(ozelModulObj.modul_kodu).filter((a) => kullaniciSutunGorunur(ozelModulObj.modul_kodu, a.alan_kodu)).map((a, aIdx) => {
                          const aktifSirali = dinamikSirala.alan === a.alan_kodu;
                          return (
                          <th
                            key={a.alan_kodu}
                            className={`px-3 py-2.5 whitespace-normal leading-tight max-w-[140px] align-bottom transition-colors ${
                              aktifSirali ? "bg-amber-500/15 text-amber-200 shadow-[inset_0_-2px_0_#f59e0b]" : ""
                            }`}
                          >
                            <span className="inline-flex items-center">
                              <span>
                                {a.alan_adi}
                                {aktifSirali && (
                                  <span className="ml-1 text-amber-400 font-bold">
                                    {dinamikSirala.yon === "asc" ? "↑" : "↓"}
                                  </span>
                                )}
                              </span>
                              {renderFiltreButon(
                                `dyn:${a.alan_kodu}`,
                                a.alan_adi,
                                dinamikKayitlar.map((r) => r.veriler?.[a.alan_kodu]),
                                {
                                  asc: () => setDinamikSirala({ alan: a.alan_kodu, yon: "asc" }),
                                  desc: () => setDinamikSirala({ alan: a.alan_kodu, yon: "desc" }),
                                  ascLabel: a.alan_tipi === "date" ? "En Eski" : a.alan_tipi === "number" || isSiraAlani(a) ? "Artan" : "A → Z",
                                  descLabel: a.alan_tipi === "date" ? "En Yeni" : a.alan_tipi === "number" || isSiraAlani(a) ? "Azalan" : "Z → A",
                                }
                              )}
                            </span>
                          </th>
                          );
                        })}
                        <th className="px-4 py-3 text-right sticky right-0 z-30 bg-slate-800 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.25)]">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                      {filtreliDinamik.map((r, rowIdx) => {
                        const sel = seciliIds.includes(r.id);
                        const isOdd = rowIdx % 2 === 1;
                        return (
                        <tr key={r.id} onDoubleClick={(e) => satirCiftTiklaDuzenle(e, ozelModulObj.modul_kodu, r as unknown as Record<string, unknown>)} className={`transition-colors divide-x divide-slate-200/70 ${sel ? "bg-amber-50/80 hover:bg-amber-100/70" : "odd:bg-white even:bg-slate-50/75 hover:bg-amber-50/45"}`}>
                          {duzenlemeYetkili && (
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={sel}
                                onChange={() => toggleSecili(r.id)}
                                className="rounded border-slate-300"
                              />
                            </td>
                          )}
                          {modulAlanlari(ozelModulObj.modul_kodu).filter((a) => kullaniciSutunGorunur(ozelModulObj.modul_kodu, a.alan_kodu)).map((a) => {
                            const hucreVal = String(r.veriler?.[a.alan_kodu] || "");
                            const isSelect = a.alan_tipi === "select" && a.secenekler.length > 0;
                            const isDurumAlan =
                              a.alan_kodu.toLowerCase().includes("durum") ||
                              a.alan_adi.toLocaleLowerCase("tr-TR").includes("durum");
                            if (isSelect && duzenlemeYetkili) {
                              const secenekListesi = Array.from(new Set([hucreVal, ...a.secenekler].filter(Boolean)));
                              return (
                                <td
                                  key={a.alan_kodu}
                                  className="px-3 py-2.5 whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <select
                                    value={hucreVal}
                                    title={`${a.alan_adi} değerini hızlı değiştirmek için tıklayın`}
                                    onChange={(e) =>
                                      guncelle("/api/dinamik/kayitlar", {
                                        id: r.id,
                                        veriler: { [a.alan_kodu]: e.target.value },
                                      })
                                    }
                                    className={`text-xs font-semibold border rounded-full px-2.5 py-0.5 cursor-pointer outline-none hover:ring-2 hover:ring-slate-300/70 transition ${
                                      hucreVal && (isDurumAlan || ["VAR", "YOK", "YAPILDI", "YAPILMADI", "EVET", "HAYIR"].includes(hucreVal.trim().toLocaleUpperCase("tr-TR")))
                                        ? durumRenkSinifi(hucreVal)
                                        : "bg-slate-100 text-slate-700 border-slate-200"
                                    }`}
                                  >
                                    {!hucreVal && <option value="" className="bg-white text-slate-500">-</option>}
                                    {secenekListesi.map((opt) => (
                                      <option key={opt} value={opt} className="bg-white text-slate-800">{opt}</option>
                                    ))}
                                  </select>
                                </td>
                              );
                            }
                            return (
                              <td key={a.alan_kodu} className="px-3 py-2.5 max-w-[260px]">
                                <span
                                  className="text-xs text-slate-700 font-medium tabular-nums block truncate"
                                  title={hucreVal || undefined}
                                >
                                  {formatSayiHucre(r.veriler?.[a.alan_kodu])}
                                </span>
                              </td>
                            );
                          })}
                          <td className={`px-3 py-2.5 text-right whitespace-nowrap sticky right-0 z-10 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.08)] ${sel ? "bg-amber-50" : isOdd ? "bg-slate-50" : "bg-white"}`}>
                            <button
                              onClick={(e) =>
                                islemMenuAc(
                                  e,
                                  `dyn-${r.id}`,
                                  ozelModulObj.modul_kodu,
                                  r.id,
                                  r as unknown as Record<string, unknown>,
                                  "/api/dinamik/kayitlar"
                                )
                              }
                              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition ${
                                acikIslemMenu?.key === `dyn-${r.id}`
                                  ? "bg-slate-900 text-white border-slate-900"
                                  : "text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-transparent hover:border-slate-200"
                              }`}
                              title="İşlemler"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                      {filtreliDinamik.length === 0 && (
                        <tr>
                          <td colSpan={1 + modulAlanlari(ozelModulObj.modul_kodu).length} className="px-4 py-2">
                            {yukleniyor ? iskeletIcerik() : bosTabloIcerik(ozelModulObj.modul_kodu, ozelModulObj.ad, "Bu modülde henüz kayıt yok", "Yeni kayıt ekleyebilir veya Excel (.xlsx / .csv) yükleyebilirsiniz.")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* YÖNETİM PANELİ (SADECE ADMİN) */}
          {aktifGorunum === "admin" && kullanici.rol === "admin" && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-400 flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">Yönetim Paneli</h2>
                    <p className="text-xs text-slate-400 truncate">Açılır listeleri, modül ve sütunları, işlem geçmişini ve çöp kutusunu tek yerden yönetin</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-800/90 border border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => setAdminAltSekme("listeler")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      adminAltSekme === "listeler"
                        ? "bg-amber-500 text-slate-950 shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-700/60"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" /> Sabit Listeler
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminAltSekme("tasarimci")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      adminAltSekme === "tasarimci"
                        ? "bg-amber-500 text-slate-950 shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-700/60"
                    }`}
                  >
                    <FolderPlus className="w-3.5 h-3.5" /> Modül &amp; Sütun Tasarımcısı
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminAltSekme("loglar")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      adminAltSekme === "loglar"
                        ? "bg-amber-500 text-slate-950 shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-700/60"
                    }`}
                  >
                    <History className="w-3.5 h-3.5" /> İşlem Geçmişi
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminAltSekme("cop")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      adminAltSekme === "cop"
                        ? "bg-rose-600 text-white shadow-sm"
                        : "text-rose-300 hover:text-rose-200 hover:bg-rose-500/15"
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Çöp Kutusu
                  </button>
                </div>
              </div>

              {adminAltSekme === "loglar" && <IslemGecmisiTab />}
              {adminAltSekme === "cop" && <CopKutusuTab onRestored={() => verileriYukle(kullanici)} />}

              {adminAltSekme === "tasarimci" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Yeni Modül Oluştur */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <FolderPlus className="w-4 h-4 text-amber-600" /> Yeni Modül (Sekme) Oluştur
                    </h3>
                    <form onSubmit={modulOlustur} className="space-y-3 text-sm">
                      <input required value={yeniModulAd} onChange={(e) => setYeniModulAd(e.target.value)} placeholder="Modül Adı (örn: TRAFO BAKIMLARI)" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                      <input value={yeniModulAciklama} onChange={(e) => setYeniModulAciklama(e.target.value)} placeholder="Kısa açıklama (isteğe bağlı)" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                      <button type="submit" className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2.5 rounded-lg">
                        Modülü Oluştur
                      </button>
                    </form>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Modül Sıralaması (Sol Menü &amp; Dashboard)
                        </p>
                        <span className="text-[10px] text-slate-400 font-medium">Sürükle-bırak</span>
                      </div>
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                        {(() => {
                          const tumModuller = siralaModuller([
                            { id: "crm", ad: "CRM SÜREÇLERİ", sabit: true },
                            { id: "aydinlatma", ad: "BEKLEYEN AYDINLATMALAR", sabit: true },
                            { id: "hucreler", ad: "ARIZALI HÜCRELER", sabit: true },
                            { id: "goruntulu_teyit", ad: "GÖRÜNTÜLÜ TEYİT", sabit: true },
                            ...dinamikModuller.map((m) => ({
                              id: m.modul_kodu,
                              ad: m.ad.toLocaleUpperCase("tr-TR"),
                              sabit: false,
                            })),
                          ].filter((x) => !modulKaldirildiMi(x.id)));
                          const siraIds = tumModuller.map((x) => x.id);
                          return tumModuller.map((m, idx) => {
                            const surukleniyor = suruklenenModul === m.id;
                            const hedefMi = hedefModul === m.id && suruklenenModul !== m.id;
                            return (
                              <div
                                key={m.id}
                                draggable
                                onDragStart={(e) => {
                                  setSuruklenenModul(m.id);
                                  try {
                                    e.dataTransfer.setData("text/plain", m.id);
                                    e.dataTransfer.effectAllowed = "move";
                                  } catch {
                                    /* sessiz */
                                  }
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  try {
                                    e.dataTransfer.dropEffect = "move";
                                  } catch {
                                    /* sessiz */
                                  }
                                  if (hedefModul !== m.id) setHedefModul(m.id);
                                }}
                                onDragLeave={() => {
                                  if (hedefModul === m.id) setHedefModul(null);
                                }}
                                onDrop={async (e) => {
                                  e.preventDefault();
                                  let kaynak = suruklenenModul;
                                  try {
                                    const dt = e.dataTransfer.getData("text/plain");
                                    if (dt) kaynak = dt;
                                  } catch {
                                    /* sessiz */
                                  }
                                  setSuruklenenModul(null);
                                  setHedefModul(null);
                                  if (kaynak && kaynak !== m.id) {
                                    await modulSirasiKaydet(siraIds, kaynak, m.id);
                                  }
                                }}
                                onDragEnd={() => {
                                  setSuruklenenModul(null);
                                  setHedefModul(null);
                                }}
                                title="Sıralamayı değiştirmek için sürükle-bırak yapın"
                                className={`flex items-center justify-between gap-2 px-3 py-2.5 text-sm bg-white hover:bg-slate-50 cursor-grab active:cursor-grabbing transition select-none ${
                                  surukleniyor ? "opacity-50" : ""
                                } ${hedefMi ? "ring-2 ring-inset ring-amber-400 bg-amber-50/40" : ""}`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                                  <span className="text-[11px] font-bold text-slate-400 w-4 shrink-0">{idx + 1}.</span>
                                  <span className={`font-medium truncate ${modulGizliMi(m.id) ? "text-slate-400 line-through" : "text-slate-800"}`}>{m.ad}</span>
                                  {modulGizliMi(m.id) && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                                      Gizli
                                    </span>
                                  )}
                                </span>
                                <span className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => modulGorunurlukDegistir(m.id)}
                                    className={`w-6 h-6 inline-flex items-center justify-center rounded border transition ${
                                      modulGizliMi(m.id)
                                        ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"
                                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                                    }`}
                                    title={modulGizliMi(m.id) ? "Standart kullanıcılara göster" : "Standart kullanıcılara gizle"}
                                  >
                                    {modulGizliMi(m.id) ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => sabitModulKaldir(m.id, m.ad)}
                                    className="text-xs font-medium text-rose-600 hover:underline ml-1"
                                  >
                                    Sil
                                  </button>
                                </span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                      {(() => {
                        const kaldirilanSabit = SABIT_MODULLER.filter((m) => modulKaldirildiMi(m.id));
                        const kaldirilanDinamik = dinamikModuller.filter((m) => modulKaldirildiMi(m.modul_kodu));
                        if (kaldirilanSabit.length === 0 && kaldirilanDinamik.length === 0) return null;
                        return (
                          <div className="pt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="font-semibold">Kaldırılanlar:</span>
                            {kaldirilanSabit.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => sabitModulGeriGetir(m.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition"
                                title="Modülü geri yükle"
                              >
                                {m.label} <span className="text-emerald-700 font-bold">+</span>
                              </button>
                            ))}
                            {kaldirilanDinamik.map((m) => (
                              <span
                                key={m.modul_kodu}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium"
                              >
                                <button
                                  type="button"
                                  onClick={() => sabitModulGeriGetir(m.modul_kodu)}
                                  className="inline-flex items-center gap-1 hover:text-emerald-700 transition"
                                  title="Modülü geri yükle"
                                >
                                  {m.ad} <span className="text-emerald-700 font-bold">+</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => yapiSil("modul", m.modul_kodu)}
                                  className="text-rose-500 hover:text-rose-700 font-bold pl-1 border-l border-slate-300"
                                  title="Kalıcı olarak sil"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Modüle Yeni Sütun / Combobox Ekle */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Layers className="w-4 h-4 text-blue-600" /> Modüle Sütun / Combobox Ekle
                    </h3>
                    <form onSubmit={alanOlustur} className="space-y-3 text-sm">
                      <select value={tasarimModul} onChange={(e) => setTasarimModul(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                        {SABIT_MODULLER.filter((m) => !modulKaldirildiMi(m.id)).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                        {dinamikModuller.filter((m) => !modulKaldirildiMi(m.modul_kodu)).map((m) => <option key={m.modul_kodu} value={m.modul_kodu}>{m.ad}</option>)}
                      </select>
                      <input required value={yeniAlanAd} onChange={(e) => setYeniAlanAd(e.target.value)} placeholder="Sütun Adı (örn: ARIZA NEDENİ, SORUMLU EKİP)" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                      <select value={yeniAlanTip} onChange={(e) => setYeniAlanTip(e.target.value as "text" | "number" | "date" | "select")} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                        <option value="select">Açılır Liste (Combobox)</option>
                        <option value="text">Metin</option>
                        <option value="number">Sayı</option>
                        <option value="date">Tarih</option>
                      </select>
                      {yeniAlanTip === "select" && (
                        <input
                          required
                          value={yeniAlanSecenekler}
                          onChange={(e) => setYeniAlanSecenekler(e.target.value)}
                          placeholder="Seçenekler (virgülle ayırın: Örn: KESİCİ, AYIRICI, SİGORTA)"
                          className="w-full border border-slate-300 rounded-lg px-3 py-2"
                        />
                      )}
                      <div className="flex gap-2">
                        <button type="submit" className="flex-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2.5 rounded-lg">
                          {duzenlenenAlanId ? "Değişiklikleri Kaydet" : "Sütunu Ekle"}
                        </button>
                        {duzenlenenAlanId && (
                          <button
                            type="button"
                            onClick={() => {
                              setDuzenlenenAlanId(null);
                              setYeniAlanAd("");
                              setYeniAlanSecenekler("");
                              setYeniAlanTip("select");
                            }}
                            className="px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold py-2.5 rounded-lg"
                          >
                            İptal
                          </button>
                        )}
                      </div>
                    </form>
                    {!["crm", "aydinlatma", "hucreler", "goruntulu_teyit"].includes(tasarimModul) && modulAlanlari(tasarimModul).length > 0 && (
                      <form onSubmit={degerTopluDegistir} className="pt-3 border-t border-slate-100 space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Mevcut Kayıtlarda Toplu Değer Değiştir (Eski → Yeni)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                          <select
                            required
                            value={topluDegistirAlan}
                            onChange={(e) => setTopluDegistirAlan(e.target.value)}
                            className="border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                          >
                            <option value="">Sütun seçin...</option>
                            {modulAlanlari(tasarimModul).map((a) => (
                              <option key={a.alan_kodu} value={a.alan_kodu}>{a.alan_adi}</option>
                            ))}
                          </select>
                          <input
                            required
                            value={topluDegistirEski}
                            onChange={(e) => setTopluDegistirEski(e.target.value)}
                            placeholder="Eski değer (örn: GALVENİZ)"
                            className="border border-slate-300 rounded-lg px-2.5 py-2"
                          />
                          <input
                            value={topluDegistirYeni}
                            onChange={(e) => setTopluDegistirYeni(e.target.value)}
                            placeholder="Yeni değer (örn: GALVANİZ)"
                            className="border border-slate-300 rounded-lg px-2.5 py-2"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={topluDegistirYukleniyor}
                          className="w-full bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold py-2 rounded-lg transition disabled:opacity-50"
                        >
                          {topluDegistirYukleniyor ? "Güncelleniyor..." : "Tüm Kayıtlarda Güncelle"}
                        </button>
                      </form>
                    )}
                    {(tasarimModul === "hucreler" || (!["crm", "aydinlatma", "goruntulu_teyit"].includes(tasarimModul) && modulAlanlari(tasarimModul).some((a) => ["sira_no", "sira_numarasi", "sira"].includes(a.alan_kodu)))) && (
                      <div className="pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={siraDuzenleniyor}
                          onClick={() => siraNoDuzenle(tasarimModul)}
                          className="w-full inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold py-2 rounded-lg transition disabled:opacity-50"
                          title="Kayıtların Sıra No değerlerini 1, 2, 3... olarak yeniden numaralandır"
                        >
                          <ArrowUpDown className="w-3.5 h-3.5" /> {siraDuzenleniyor ? "Düzenleniyor..." : "Sıra No'ları 1'den Başlatarak Düzenle"}
                        </button>
                      </div>
                    )}
                    {["crm", "aydinlatma", "hucreler"].includes(tasarimModul) ? (() => {
                      const liste = birlesikSutunlar(tasarimModul);
                      if (liste.length === 0) return null;
                      return (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
                          <div className="px-3.5 py-2 border-b border-slate-200 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Tüm Sütunlar (Sabit + Özel)
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Sürükle-bırak ile istediğin sıraya taşı
                            </span>
                          </div>
                          <div className="divide-y divide-slate-200/70 max-h-[420px] overflow-y-auto">
                            {liste.map((item) => {
                              const isSabit = item.tur === "sabit";
                              const ad = isSabit ? item.sabit.ad : item.alan.alan_adi;
                              const tip = isSabit ? item.sabit.tip : item.alan.alan_tipi;
                              return (
                                <div
                                  key={item.key}
                                  draggable
                                  onDragStart={(e) => {
                                    setSuruklenenBirlesik(item.key);
                                    try {
                                      e.dataTransfer.effectAllowed = "move";
                                      e.dataTransfer.setData("text/plain", item.key);
                                    } catch {}
                                  }}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    try { e.dataTransfer.dropEffect = "move"; } catch {}
                                    if (suruklenenBirlesik !== item.key) setHedefBirlesik(item.key);
                                  }}
                                  onDragLeave={() => {
                                    if (hedefBirlesik === item.key) setHedefBirlesik(null);
                                  }}
                                  onDrop={async (e) => {
                                    e.preventDefault();
                                    let kaynak = suruklenenBirlesik;
                                    if (!kaynak) {
                                      try { kaynak = e.dataTransfer.getData("text/plain") || null; } catch {}
                                    }
                                    setSuruklenenBirlesik(null);
                                    setHedefBirlesik(null);
                                    if (kaynak && kaynak !== item.key) {
                                      await birlesikSutunBirak(tasarimModul, kaynak, item.key);
                                    }
                                  }}
                                  onDragEnd={() => {
                                    setSuruklenenBirlesik(null);
                                    setHedefBirlesik(null);
                                  }}
                                  className={`flex items-center justify-between px-3.5 py-2 text-xs gap-2 transition select-none ${
                                    suruklenenBirlesik === item.key
                                      ? "opacity-40 bg-amber-50"
                                      : hedefBirlesik === item.key
                                        ? "bg-amber-50 border-t-2 border-amber-500"
                                        : "hover:bg-white"
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <GripVertical className="w-4 h-4 text-slate-400 cursor-grab active:cursor-grabbing shrink-0" />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="font-semibold text-slate-800 truncate">{ad}</span>
                                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                          isSabit ? "bg-slate-200/80 text-slate-600" : "bg-amber-100 text-amber-700"
                                        }`}>
                                          {isSabit ? "sabit" : "özel"}
                                        </span>
                                        <span className="text-[11px] text-slate-400 shrink-0">({tip})</span>
                                      </div>
                                      {!isSabit && item.alan.secenekler?.length > 0 && (
                                        <p className="text-[10px] text-slate-500 mt-0.5 truncate">{item.alan.secenekler.join(", ")}</p>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0">
                                    {isSabit ? (
                                      <>
                                        {item.sabit.kategori && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSeciliKategori(item.sabit.kategori!);
                                              setAdminAltSekme("listeler");
                                            }}
                                            className="text-[11px] font-semibold text-amber-700 hover:text-amber-900 hover:underline"
                                          >
                                            Seçenekler →
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => sabitSutunToggle(tasarimModul, item.sabit.kod)}
                                          className="text-[11px] font-semibold text-rose-600 hover:underline"
                                        >
                                          Sil
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDuzenlenenAlanId(item.alan.id);
                                            setYeniAlanAd(item.alan.alan_adi);
                                            setYeniAlanTip((item.alan.alan_tipi as "text" | "number" | "date" | "select") || "text");
                                            setYeniAlanSecenekler((item.alan.secenekler || []).join(", "));
                                          }}
                                          className="text-[11px] text-amber-700 hover:underline font-semibold"
                                        >
                                          Düzenle
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => yapiSil("alan", item.alan.id)}
                                          className="text-[11px] text-rose-600 hover:underline"
                                        >
                                          Sil
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })() : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-1">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Modül Sütunları
                          </p>
                          <span className="text-[10px] text-slate-400">
                            Sürükle-bırak ile sırala
                          </span>
                        </div>
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
                          {modulAlanlari(tasarimModul).map((a) => (
                            <div
                              key={a.id}
                              draggable
                              onDragStart={() => setSuruklenenOzel(a.id)}
                              onDragOver={(e) => {
                                e.preventDefault();
                                if (suruklenenOzel !== null && suruklenenOzel !== a.id) setHedefOzel(a.id);
                              }}
                              onDragLeave={() => {
                                if (hedefOzel === a.id) setHedefOzel(null);
                              }}
                              onDrop={async (e) => {
                                e.preventDefault();
                                const kaynak = suruklenenOzel;
                                setSuruklenenOzel(null);
                                setHedefOzel(null);
                                if (kaynak !== null && kaynak !== a.id) {
                                  await ozelSutunBirak(tasarimModul, kaynak, a.id);
                                }
                              }}
                              onDragEnd={() => {
                                setSuruklenenOzel(null);
                                setHedefOzel(null);
                              }}
                              className={`flex items-center justify-between px-3.5 py-2.5 text-xs gap-2 transition select-none ${
                                suruklenenOzel === a.id
                                  ? "opacity-40 bg-amber-50"
                                  : hedefOzel === a.id
                                    ? "bg-amber-50 border-t-2 border-amber-500"
                                    : "hover:bg-slate-50"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <GripVertical className="w-4 h-4 text-slate-400 cursor-grab active:cursor-grabbing shrink-0" />
                                <div className="min-w-0">
                                  <span className="font-bold text-slate-800">{a.alan_adi}</span>{" "}
                                  <span className="text-slate-400">({a.alan_tipi})</span>
                                  {a.secenekler?.length > 0 && <p className="text-slate-500 mt-0.5 truncate">{a.secenekler.join(", ")}</p>}
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDuzenlenenAlanId(a.id);
                                    setYeniAlanAd(a.alan_adi);
                                    setYeniAlanTip((a.alan_tipi as "text" | "number" | "date" | "select") || "text");
                                    setYeniAlanSecenekler((a.secenekler || []).join(", "));
                                  }}
                                  className="text-amber-700 hover:underline font-semibold"
                                >
                                  Düzenle
                                </button>
                                <button type="button" onClick={() => yapiSil("alan", a.id)} className="text-rose-600 hover:underline">Sil</button>
                              </div>
                            </div>
                          ))}
                          {modulAlanlari(tasarimModul).length === 0 && <p className="p-4 text-xs text-slate-400 text-center">Bu modüle henüz özel sütun eklenmedi. Yukarıdaki formdan ekleyebilirsiniz.</p>}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {adminAltSekme === "listeler" && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {LISTE_KATEGORILERI.map((k) => (
                      <button key={k.id} onClick={() => setSeciliKategori(k.id)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${seciliKategori === k.id ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200"}`}>
                        {k.label}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={secenekEkle} className="flex flex-wrap gap-2">
                    <input type="text" required value={yeniSecenek} onChange={(e) => setYeniSecenek(e.target.value)} placeholder="Yeni seçenek adı yazın..." className="flex-1 min-w-[240px] border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    <button type="submit" className="inline-flex items-center gap-1.5 bg-slate-900 text-white text-xs font-semibold px-4 py-2 rounded-lg">
                      <Plus className="w-4 h-4" /> Listeye Ekle
                    </button>
                  </form>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                    {secenekler.filter((s) => s.kategori === seciliKategori).map((s) => (
                      <div key={s.id} className="flex items-center justify-between px-4 py-2.5 bg-white">
                        <span className="text-sm font-medium">{s.deger}</span>
                        <button onClick={() => secenekSil(s.id)} className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg">
                          <Trash2 className="w-3.5 h-3.5" /> Sil
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {adminAltSekme === "loglar" && (
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden mt-4">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        Kullanıcı Aktivite Özeti
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Son 200 işlem kaydına göre ekleme, güncelleme, silme ve son işlem tarihi
                      </p>
                    </div>
                    {adminAktiviteYukleniyor && (
                      <span className="text-[11px] text-slate-500">Yükleniyor...</span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max text-xs text-left whitespace-nowrap">
                      <thead className="bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5">Kullanıcı</th>
                          <th className="px-4 py-2.5 text-center">Toplam</th>
                          <th className="px-4 py-2.5 text-center text-emerald-700">Ekleme</th>
                          <th className="px-4 py-2.5 text-center text-sky-700">Güncelleme</th>
                          <th className="px-4 py-2.5 text-center text-rose-700">Silme</th>
                          <th className="px-4 py-2.5">Son İşlem</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(() => {
                          const ozetMap = new Map<string, { ad: string; eposta: string; toplam: number; ekleme: number; guncelleme: number; silme: number; son: string }>();
                          adminAktiviteLoglar.forEach((l) => {
                            const key = String(l.kullanici_eposta || l.kullanici_ad || l.kullanici_id || "Bilinmeyen");
                            const cur = ozetMap.get(key) || {
                              ad: String(l.kullanici_ad || key),
                              eposta: String(l.kullanici_eposta || ""),
                              toplam: 0,
                              ekleme: 0,
                              guncelleme: 0,
                              silme: 0,
                              son: "",
                            };
                            cur.toplam += 1;
                            const tur = String(l.islem_turu || "").toLocaleUpperCase("tr-TR");
                            if (tur === "EKLEME") cur.ekleme += 1;
                            else if (tur === "GÜNCELLEME" || tur === "GUNCELLEME") cur.guncelleme += 1;
                            else if (tur === "SİLME" || tur === "SILME") cur.silme += 1;
                            const rawTarih = String(l.created_at || l.tarih || "");
                            if (!cur.son && rawTarih) cur.son = rawTarih;
                            ozetMap.set(key, cur);
                          });
                          const liste = Array.from(ozetMap.values()).sort((a, b) => b.toplam - a.toplam);
                          if (liste.length === 0) {
                            return (
                              <tr>
                                <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                                  Henüz işlem kaydı bulunmuyor.
                                </td>
                              </tr>
                            );
                          }
                          return liste.map((k) => {
                            let sonFormat = "-";
                            if (k.son) {
                              const dt = new Date(k.son);
                              sonFormat = isNaN(dt.getTime())
                                ? formatSayiHucre(k.son)
                                : dt.toLocaleString("tr-TR", {
                                    day: "2-digit",
                                    month: "2-digit",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  });
                            }
                            return (
                              <tr key={k.eposta || k.ad} className="hover:bg-slate-50">
                                <td className="px-4 py-2 font-semibold text-slate-800">
                                  {k.ad}
                                  {k.eposta && k.eposta !== k.ad && (
                                    <span className="ml-1.5 text-[11px] font-normal text-slate-400">({k.eposta})</span>
                                  )}
                                </td>
                                <td className="px-4 py-2 text-center font-bold text-slate-900">{k.toplam}</td>
                                <td className="px-4 py-2 text-center font-semibold text-emerald-700">{k.ekleme}</td>
                                <td className="px-4 py-2 text-center font-semibold text-sky-700">{k.guncelleme}</td>
                                <td className="px-4 py-2 text-center font-semibold text-rose-700">{k.silme}</td>
                                <td className="px-4 py-2 text-slate-600">{sonFormat}</td>
                              </tr>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        </main>
      </div>

      {modalAcik && (() => {
        const toplamAlan =
          aktifGorunum === "admin"
            ? 5
            : modulAlanlari(aktifGorunum).length +
              (aktifGorunum === "crm" ? 6 : aktifGorunum === "aydinlatma" ? 4 : aktifGorunum === "hucreler" ? 4 : 0);
        const genislikClass =
          toplamAlan >= 9 ? "max-w-4xl" : toplamAlan >= 4 ? "max-w-2xl" : "max-w-lg";
        const gridClass =
          aktifGorunum === "admin"
            ? "grid grid-cols-1 sm:grid-cols-2 gap-3.5"
            : toplamAlan >= 9
              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
              : toplamAlan >= 2
                ? "grid grid-cols-1 sm:grid-cols-2 gap-3.5"
                : "grid grid-cols-1 gap-3.5";
        const modulAdEtiket =
          aktifGorunum === "admin"
            ? "Yönetim Paneli"
            : aktifGorunum === "crm"
              ? "CRM Süreçleri"
              : aktifGorunum === "aydinlatma"
                ? "Bekleyen Aydınlatmalar"
                : aktifGorunum === "hucreler"
                  ? "Arızalı Hücreler"
                  : dinamikModuller.find((m) => m.modul_kodu === aktifGorunum)?.ad || aktifGorunum;
        return (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => modalGuvenliKapat()}
        >
          <div
            className={`bg-white rounded-2xl shadow-2xl border border-slate-200 w-full ${genislikClass} max-h-[88vh] flex flex-col overflow-hidden`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-amber-500 text-slate-950 shrink-0">
                  {duzenlenenId !== null ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold truncate">
                    {aktifGorunum === "admin" ? "Yeni Kullanıcı Tanımla" : duzenlenenId !== null ? "Kaydı Düzenle" : "Yeni Kayıt Ekle"}
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">{modulAdEtiket}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={modalGuvenliKapat}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                title="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onChange={() => { formKirliRef.current = true; }} onInput={() => { formKirliRef.current = true; }} onSubmit={yeniKayitGonder} className="flex-1 flex flex-col min-h-0 text-sm">
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {formHata && <div className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">{formHata}</div>}
                {mukerrerUyarilar.length > 0 && (
                  <div className="text-xs text-amber-900 bg-amber-50 border border-amber-300 p-3 rounded-xl space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Çift Kayıt (Mükerrer) Uyarısı</span>
                    </div>
                    <ul className="space-y-0.5 pl-5 list-disc">
                      {mukerrerUyarilar.map((u, idx) => (
                        <li key={idx}>
                          <span className="font-semibold">{u.alan}</span> &ldquo;{u.deger}&rdquo; değeriyle zaten{" "}
                          <span className="font-semibold">{u.adet} kayıt</span> mevcut
                          {u.ornek ? <span className="text-amber-700"> ({u.ornek})</span> : null}.
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className={gridClass}>
              {aktifGorunum === "admin" ? (
                <>
                  <input required placeholder="Ad Soyad" value={formData.ad_soyad || ""} onChange={(e) => setFormData({ ...formData, ad_soyad: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                  <input required type="email" placeholder="E-posta" value={formData.eposta || ""} onChange={(e) => setFormData({ ...formData, eposta: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                  <input required type="password" minLength={6} placeholder="Geçici Şifre" value={formData.sifre || ""} onChange={(e) => setFormData({ ...formData, sifre: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                  <select value={formData.rol || "operator"} onChange={(e) => setFormData({ ...formData, rol: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    <option value="operator">Operatör</option>
                    <option value="izleyici">Standart Kullanıcı (Ekleme / Düzenleme / Silme)</option>
                    <option value="admin">Admin</option>
                  </select>
                  <select value={formData.sorumlu_ilce_id || ""} onChange={(e) => setFormData({ ...formData, sorumlu_ilce_id: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    <option value="">Tüm İlçeler</option>
                    {ilceler.map((i) => <option key={i.id} value={i.id}>{i.ad}</option>)}
                  </select>
                </>
              ) : (
                <>
                  {["crm", "aydinlatma", "hucreler"].includes(aktifGorunum) ? (
                    birlesikSutunlar(aktifGorunum).map((col) => {
                      if (col.tur === "sabit") {
                        const kod = col.sabit.kod;
                        if (kod === "ilce") {
                          if (kullanici.sorumlu_ilce_id) return null;
                          return (
                            <div key={col.key}>
                              <label className="block text-xs font-medium text-slate-600 mb-1">İlçe</label>
                              <select
                                required
                                value={formData.ilce_id || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormData({ ...formData, ilce_id: val, mahalle: "", adres: "" });
                                  setEkFormData((prev) => {
                                    const next = { ...prev };
                                    for (const f of modulAlanlari(aktifGorunum)) {
                                      if (isMahalleAlani(f) || isSokakAlani(f)) next[f.alan_kodu] = "";
                                    }
                                    return next;
                                  });
                                  setMahalleOnerileri([]);
                                  setSokakOnerileri([]);
                                }}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                              >
                                {ilceler.map((i) => <option key={i.id} value={i.id}>{i.ad}</option>)}
                              </select>
                            </div>
                          );
                        }
                        if (aktifGorunum === "crm") {
                          if (kod === "talep_no") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">Talep No</label>
                                <input required placeholder="Talep No" value={formData.talep_no || ""} onChange={(e) => setFormData({ ...formData, talep_no: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white" />
                              </div>
                            );
                          }
                          if (kod === "mahalle") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">
                                  Mahalle
                                  <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                                    {mahalleYukleniyor ? "· yükleniyor..." : mahalleOnerileri.length > 0 ? `· ${mahalleOnerileri.length} öneri` : ""}
                                  </span>
                                </label>
                                {mahalleOnerileri.length > 0 ? (
                                  <select
                                    value={formData.mahalle || ""}
                                    onChange={(e) => {
                                      setFormData({ ...formData, mahalle: e.target.value });
                                      setEkFormData((prev) => {
                                        const next = { ...prev };
                                        for (const f of modulAlanlari("crm")) {
                                          if (isSokakAlani(f)) next[f.alan_kodu] = "";
                                        }
                                        return next;
                                      });
                                      setSokakOnerileri([]);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                                  >
                                    <option value="">Seçiniz</option>
                                    {Array.from(new Set([formData.mahalle || "", ...mahalleOnerileri].filter(Boolean))).map((m) => (
                                      <option key={m} value={m}>{m}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    placeholder={mahalleYukleniyor ? "Mahalleler yükleniyor..." : "Mahalle"}
                                    value={formData.mahalle || ""}
                                    onChange={(e) => {
                                      setFormData({ ...formData, mahalle: e.target.value });
                                      setEkFormData((prev) => {
                                        const next = { ...prev };
                                        for (const f of modulAlanlari("crm")) {
                                          if (isSokakAlani(f)) next[f.alan_kodu] = "";
                                        }
                                        return next;
                                      });
                                      setSokakOnerileri([]);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                                  />
                                )}
                              </div>
                            );
                          }
                          if (kod === "trafo_adi") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">Trafo / Tesis</label>
                                <input placeholder="Trafo / Tesis" value={formData.trafo_adi || ""} onChange={(e) => setFormData({ ...formData, trafo_adi: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white" />
                              </div>
                            );
                          }
                          if (kod === "talep_tarihi") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">Tarih</label>
                                <input type="date" value={tarihInputDeger(formData.talep_tarihi)} onChange={(e) => setFormData({ ...formData, talep_tarihi: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white" />
                              </div>
                            );
                          }
                          if (kod === "surec") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">Süreç</label>
                                <select value={formData.surec || crmSurecListesi[0]} onChange={(e) => setFormData({ ...formData, surec: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white">
                                  {crmSurecListesi.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                              </div>
                            );
                          }
                          return null;
                        }
                        if (aktifGorunum === "aydinlatma") {
                          if (kod === "is_emri_no") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">İş Emri No</label>
                                <input required placeholder="İş Emri No" value={formData.is_emri_no || ""} onChange={(e) => setFormData({ ...formData, is_emri_no: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white" />
                              </div>
                            );
                          }
                          if (kod === "adres") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">
                                  Mahalle / Köy
                                  <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                                    {mahalleYukleniyor ? "· yükleniyor..." : mahalleOnerileri.length > 0 ? `· ${mahalleOnerileri.length} öneri` : ""}
                                  </span>
                                </label>
                                {mahalleOnerileri.length > 0 ? (
                                  <select
                                    value={formData.adres || ""}
                                    onChange={(e) => {
                                      setFormData({ ...formData, adres: e.target.value });
                                      setEkFormData((prev) => {
                                        const next = { ...prev };
                                        for (const f of modulAlanlari("aydinlatma")) {
                                          if (isSokakAlani(f)) next[f.alan_kodu] = "";
                                        }
                                        return next;
                                      });
                                      setSokakOnerileri([]);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                                  >
                                    <option value="">Seçiniz</option>
                                    {Array.from(new Set([formData.adres || "", ...mahalleOnerileri].filter(Boolean))).map((m) => (
                                      <option key={m} value={m}>{m}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    placeholder={mahalleYukleniyor ? "Mahalleler yükleniyor..." : "Mahalle / Köy"}
                                    value={formData.adres || ""}
                                    onChange={(e) => {
                                      setFormData({ ...formData, adres: e.target.value });
                                      setEkFormData((prev) => {
                                        const next = { ...prev };
                                        for (const f of modulAlanlari("aydinlatma")) {
                                          if (isSokakAlani(f)) next[f.alan_kodu] = "";
                                        }
                                        return next;
                                      });
                                      setSokakOnerileri([]);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                                  />
                                )}
                              </div>
                            );
                          }
                          if (kod === "bekleme_suresi_gun") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">Bekleme Süresi (Gün)</label>
                                <input type="number" step="0.01" placeholder="Bekleme Süresi (Gün)" value={formData.bekleme_suresi_gun || ""} onChange={(e) => setFormData({ ...formData, bekleme_suresi_gun: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white" />
                              </div>
                            );
                          }
                          return null;
                        }
                        if (aktifGorunum === "hucreler") {
                          if (kod === "trafo_id") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">Trafo ID</label>
                                <input placeholder="Trafo ID" value={formData.trafo_id || ""} onChange={(e) => setFormData({ ...formData, trafo_id: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white" />
                              </div>
                            );
                          }
                          if (kod === "trafo_adi") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">Trafo Adı</label>
                                <input placeholder="Trafo Adı" value={formData.trafo_adi || ""} onChange={(e) => setFormData({ ...formData, trafo_adi: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white" />
                              </div>
                            );
                          }
                          if (kod === "hucre_tipi") {
                            return (
                              <div key={col.key}>
                                <label className="block text-xs font-medium text-slate-600 mb-1">Hücre Tipi</label>
                                <select value={formData.hucre_tipi || hucreTipListesi[0]} onChange={(e) => setFormData({ ...formData, hucre_tipi: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white">
                                  {hucreTipListesi.map((t) => <option key={t} value={t}>{t}</option>)}
                                </select>
                              </div>
                            );
                          }
                          return null;
                        }
                        return null;
                      }
                      const a = col.alan;
                      const tumModalAlanlar = modulAlanlari(aktifGorunum);
                      if (panoSeriGizliMi(tumModalAlanlar, a, ekFormData)) return null;
                      const isIlce = isIlceAlani(a);
                      const isIslemTuru = /islem.?t[uü]r|i[sş]lem.?t[uü]r|de[gğ]i[sş]im.?t[uü]r/i.test(`${a.alan_adi} ${a.alan_kodu}`);
                      const isTarih = isTarihField(a);
                      const isPanoDurumu = isPanoDurumuAlani(a);
                      const isMah = a.alan_tipi === "text" && isMahalleAlani(a);
                      const isSok = a.alan_tipi === "text" && isSokakAlani(a);
                      const varsayilanIslemSecenekleri = ["Sadece Pano", "Sadece Trafo", "Trafo + Pano"];
                      const secenekListesi =
                        isIlce && a.secenekler.length === 0
                          ? ilceler.map((i) => i.ad)
                          : isIslemTuru && a.secenekler.length === 0
                          ? Array.from(new Set([ekFormData[a.alan_kodu] || "", ...varsayilanIslemSecenekleri].filter(Boolean)))
                          : a.secenekler;
                      return (
                        <div key={col.key}>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            {a.alan_adi}
                            {isMah && (
                              <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                                {mahalleYukleniyor ? "· yükleniyor..." : mahalleOnerileri.length > 0 ? `· ${mahalleOnerileri.length} öneri` : ""}
                              </span>
                            )}

                          </label>
                          {a.alan_tipi === "select" || isIlce || isIslemTuru ? (
                            <select
                              value={ekFormData[a.alan_kodu] || (isIlce && kullanici.sorumlu_ilce_ad ? kullanici.sorumlu_ilce_ad : "")}
                              onChange={(e) => {
                                const val = e.target.value;
                                formKirliRef.current = true;
                                setEkFormData((prev) => {
                                  const nextData = { ...prev, [a.alan_kodu]: val };
                                  if (isIlce) {
                                    for (const f of tumModalAlanlar) {
                                      if (isMahalleAlani(f) || isSokakAlani(f)) nextData[f.alan_kodu] = "";
                                    }
                                  }
                                  if (isIslemTuru && !val.toLocaleLowerCase("tr-TR").includes("pano")) {
                                    for (const f of tumModalAlanlar) {
                                      if (isPanoSeriAlani(f)) nextData[f.alan_kodu] = "";
                                    }
                                  }
                                  return nextData;
                                });
                                if (isIlce) {
                                  setMahalleOnerileri([]);
                                  setSokakOnerileri([]);
                                }
                              }}
                              className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                            >
                              <option value="">Seçiniz</option>
                              {Array.from(new Set(secenekListesi.map((o) => String(o).trim()).filter(Boolean))).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                          ) : isSiraAlani(a) ? (
                            <input
                              type="text"
                              disabled
                              value="Otomatik (sıradaki numara)"
                              className="w-full border border-slate-200 bg-slate-50 text-slate-500 rounded-lg px-3 py-2 text-xs"
                            />
                          ) : isMah && mahalleOnerileri.length > 0 ? (
                            <select
                              value={ekFormData[a.alan_kodu] || ""}
                              onChange={(e) => {
                                const nextData = { ...ekFormData, [a.alan_kodu]: e.target.value };
                                for (const f of tumModalAlanlar) {
                                  if (isSokakAlani(f)) nextData[f.alan_kodu] = "";
                                }
                                setEkFormData(nextData);
                                setSokakOnerileri([]);
                              }}
                              className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                            >
                              <option value="">Seçiniz</option>
                              {Array.from(new Set([ekFormData[a.alan_kodu] || "", ...mahalleOnerileri].filter(Boolean))).map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : isSok ? (
                            <input
                              type="text"
                              placeholder="Sokak yazın (örn: 8054. Sokak)"
                              value={ekFormData[a.alan_kodu] || ""}
                              onChange={(e) => setEkFormData((prev) => ({ ...prev, [a.alan_kodu]: e.target.value }))}
                              className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                            />
                          ) : (
                            <input
                              type={isTarih ? "date" : a.alan_tipi}
                              placeholder={
                                isTarih
                                  ? undefined
                                  : isMah
                                  ? mahalleYukleniyor
                                    ? "Mahalleler yükleniyor..."
                                    : modalSeciliIlce
                                      ? "Mahalle yazın"
                                      : "Önce ilçe seçin"
                                  : isSok
                                    ? sokakYukleniyor
                                      ? "Sokaklar yükleniyor..."
                                      : modalSeciliMahalle
                                        ? "Sokak bulunamadı, elle yazın"
                                        : "Önce mahalle seçin"
                                    : isPanoDurumu
                                      ? "Örn: 160-250 → 160 → 250 kVA"
                                      : undefined
                              }
                              value={isTarih ? tarihInputDeger(ekFormData[a.alan_kodu]) : (ekFormData[a.alan_kodu] || "")}
                              onChange={(e) => setEkFormData({ ...ekFormData, [a.alan_kodu]: e.target.value })}
                              onBlur={(e) => {
                                if (isPanoDurumu && e.target.value.trim()) {
                                  const f = panoDurumuFormatla(e.target.value);
                                  if (f !== e.target.value) setEkFormData((prev) => ({ ...prev, [a.alan_kodu]: f }));
                                }
                              }}
                              className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                            />
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <>
                      {modulAlanlari(aktifGorunum).length === 0 && (
                        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                          Bu modülde henüz sütun tanımlanmamış. Önce Yönetim Paneli → Modül &amp; Sütun Tasarımcısı üzerinden sütun ekleyin.
                        </p>
                      )}
                      {modulAlanlari(aktifGorunum).map((a, _idx, tumModalAlanlar) => {
                        if (panoSeriGizliMi(tumModalAlanlar, a, ekFormData)) return null;
                        const isIlce = isIlceAlani(a);
                        const isIslemTuru = /islem.?t[uü]r|i[sş]lem.?t[uü]r|de[gğ]i[sş]im.?t[uü]r/i.test(`${a.alan_adi} ${a.alan_kodu}`);
                        const isTarih = isTarihField(a);
                        const isPanoDurumu = isPanoDurumuAlani(a);
                        const isMah = a.alan_tipi === "text" && isMahalleAlani(a);
                        const isSok = a.alan_tipi === "text" && isSokakAlani(a);
                        const varsayilanIslemSecenekleri = ["Sadece Pano", "Sadece Trafo", "Trafo + Pano"];
                        const secenekListesi =
                          isIlce && a.secenekler.length === 0
                            ? ilceler.map((i) => i.ad)
                            : isIslemTuru && a.secenekler.length === 0
                            ? Array.from(new Set([ekFormData[a.alan_kodu] || "", ...varsayilanIslemSecenekleri].filter(Boolean)))
                            : a.secenekler;
                        return (
                          <div key={a.alan_kodu}>
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                              {a.alan_adi}
                              {isMah && (
                                <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                                  {mahalleYukleniyor ? "· yükleniyor..." : mahalleOnerileri.length > 0 ? `· ${mahalleOnerileri.length} öneri` : ""}
                                </span>
                              )}

                            </label>
                            {a.alan_tipi === "select" || isIlce || isIslemTuru ? (
                              <select
                                value={ekFormData[a.alan_kodu] || (isIlce && kullanici.sorumlu_ilce_ad ? kullanici.sorumlu_ilce_ad : "")}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  formKirliRef.current = true;
                                  setEkFormData((prev) => {
                                    const nextData = { ...prev, [a.alan_kodu]: val };
                                    if (isIlce) {
                                      for (const f of tumModalAlanlar) {
                                        if (isMahalleAlani(f) || isSokakAlani(f)) nextData[f.alan_kodu] = "";
                                      }
                                    }
                                    if (isIslemTuru && !val.toLocaleLowerCase("tr-TR").includes("pano")) {
                                      for (const f of tumModalAlanlar) {
                                        if (isPanoSeriAlani(f)) nextData[f.alan_kodu] = "";
                                      }
                                    }
                                    return nextData;
                                  });
                                  if (isIlce) {
                                    setMahalleOnerileri([]);
                                    setSokakOnerileri([]);
                                  }
                                }}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                              >
                                <option value="">Seçiniz</option>
                                {Array.from(new Set(secenekListesi.map((o) => String(o).trim()).filter(Boolean))).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                              </select>
                            ) : isSiraAlani(a) ? (
                              <input
                                type="text"
                                disabled
                                value="Otomatik (sıradaki numara)"
                                className="w-full border border-slate-200 bg-slate-50 text-slate-500 rounded-lg px-3 py-2 text-xs"
                              />
                            ) : isMah && mahalleOnerileri.length > 0 ? (
                              <select
                                value={ekFormData[a.alan_kodu] || ""}
                                onChange={(e) => {
                                  const nextData = { ...ekFormData, [a.alan_kodu]: e.target.value };
                                  for (const f of tumModalAlanlar) {
                                    if (isSokakAlani(f)) nextData[f.alan_kodu] = "";
                                  }
                                  setEkFormData(nextData);
                                  setSokakOnerileri([]);
                                }}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                              >
                                <option value="">Seçiniz</option>
                                {Array.from(new Set([ekFormData[a.alan_kodu] || "", ...mahalleOnerileri].filter(Boolean))).map((opt) => (
                                  <option key={opt} value={opt}>{opt}</option>
                                ))}
                              </select>
                            ) : isSok ? (
                              <input
                                type="text"
                                placeholder="Sokak yazın (örn: 8054. Sokak)"
                                value={ekFormData[a.alan_kodu] || ""}
                                onChange={(e) => setEkFormData((prev) => ({ ...prev, [a.alan_kodu]: e.target.value }))}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                              />
                            ) : (
                              <input
                                type={isTarih ? "date" : a.alan_tipi}
                                placeholder={
                                  isTarih
                                    ? undefined
                                    : isMah
                                    ? mahalleYukleniyor
                                      ? "Mahalleler yükleniyor..."
                                      : modalSeciliIlce
                                        ? "Mahalle yazın"
                                        : "Önce ilçe seçin"
                                    : isSok
                                      ? sokakYukleniyor
                                        ? "Sokaklar yükleniyor..."
                                        : modalSeciliMahalle
                                          ? "Sokak bulunamadı, elle yazın"
                                          : "Önce mahalle seçin"
                                      : isPanoDurumu
                                        ? "Örn: 160-250 → 160 → 250 kVA"
                                        : undefined
                                }
                                value={isTarih ? tarihInputDeger(ekFormData[a.alan_kodu]) : (ekFormData[a.alan_kodu] || "")}
                                onChange={(e) => setEkFormData({ ...ekFormData, [a.alan_kodu]: e.target.value })}
                                onBlur={(e) => {
                                  if (isPanoDurumu && e.target.value.trim()) {
                                    const f = panoDurumuFormatla(e.target.value);
                                    if (f !== e.target.value) setEkFormData((prev) => ({ ...prev, [a.alan_kodu]: f }));
                                  }
                                }}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                              />
                            )}
                          </div>
                        );
                      })}
                    </>
                  )}
                </>
              )}
                </div>
              </div>
              <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-3.5 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  {aktifGorunum === "admin" ? "Yeni hesap bilgileri" : `${modulAlanlari(aktifGorunum).length > 0 ? `${modulAlanlari(aktifGorunum).length} özel alan` : "Standart form"}`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={modalGuvenliKapat}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition"
                  >
                    İptal
                  </button>
                  {duzenlenenId === null && aktifGorunum !== "admin" && (
                    <button
                      type="submit"
                      disabled={kaydediliyor}
                      onClick={() => {
                        kaydetVeYeniRef.current = true;
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl transition disabled:opacity-50"
                    >
                      Kaydet ve Yeni Ekle
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={kaydediliyor}
                    onClick={() => {
                      kaydetVeYeniRef.current = false;
                    }}
                    className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition disabled:opacity-50"
                  >
                    {kaydediliyor ? "Kaydediliyor..." : duzenlenenId !== null ? "Güncelle" : "Kaydet"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {excelModalAcik && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Bekleyen Aydınlatmalar — Günlük Excel Yükle</h2>
                  <p className="text-xs text-slate-500">Excel (.xlsx) veya CSV dosyanızı seçerek günlük listeyi hızlıca güncelleyin.</p>
                </div>
              </div>
              <button onClick={() => setExcelModalAcik(false)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                1. Excel / CSV Dosyasını Seçin (Sütunlar: İŞ EMRİ NO, İLÇE, MAHALLE / KÖY, BEKLEME (GÜN), DURUM)
              </label>
              <input
                type="file"
                accept=".xlsx,.csv,.txt,.xls"
                onChange={excelDosyaSec}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800"
              />
              {excelDosyaAdi && (
                <p className="text-xs text-slate-600">Seçilen dosya: <span className="font-semibold">{excelDosyaAdi}</span></p>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">2. Güncelleme Yöntemi</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => setExcelMod("yenile")}
                  className={`text-left p-3 rounded-xl border transition ${
                    excelMod === "yenile" ? "border-emerald-600 bg-emerald-50 text-emerald-950" : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <p className="font-bold">Günlük Listeyi Yenile (Önerilen)</p>
                  <p className="text-[11px] opacity-80 mt-0.5">Mevcut Bekleyen Aydınlatmalar listesini temizler ve Excel&apos;deki güncel listeyi yükler.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setExcelMod("guncelle")}
                  className={`text-left p-3 rounded-xl border transition ${
                    excelMod === "guncelle" ? "border-emerald-600 bg-emerald-50 text-emerald-950" : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <p className="font-bold">Ekle / Güncelle</p>
                  <p className="text-[11px] opacity-80 mt-0.5">Mevcut kayıtları korur; aynı İş Emri No varsa günceller, yoksa yeni ekler.</p>
                </button>
              </div>
            </div>

            {excelHata && <div className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">{excelHata}</div>}
            {excelSonuc && <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3 rounded-xl font-medium">{excelSonuc}</div>}

            {excelSatirlar.length > 0 && (() => {
              const mevcutNoSet = new Set(
                aydinlatmalar
                  .map((r) => String(r.is_emri_no || "").trim().toLocaleUpperCase("tr-TR"))
                  .filter(Boolean)
              );
              const gorulen = new Set<string>();
              let yeniSayi = 0;
              let guncellenecekSayi = 0;
              if (excelMod === "yenile") {
                yeniSayi = excelSatirlar.length;
              } else {
                for (const r of excelSatirlar) {
                  const anahtar = String(r.is_emri_no || "").trim().toLocaleUpperCase("tr-TR");
                  if (anahtar && mevcutNoSet.has(anahtar)) {
                    if (!gorulen.has(anahtar)) {
                      guncellenecekSayi += 1;
                      gorulen.add(anahtar);
                    }
                  } else {
                    yeniSayi += 1;
                  }
                }
              }
              const silinecekSayi = excelMod === "yenile" ? aydinlatmalar.length : 0;
              return (
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                    <p className="text-[11px] font-medium text-emerald-700">Yeni eklenecek</p>
                    <p className="text-lg font-extrabold text-emerald-900">{yeniSayi}</p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                    <p className="text-[11px] font-medium text-amber-700">Güncellenecek</p>
                    <p className="text-lg font-extrabold text-amber-900">{guncellenecekSayi}</p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                    <p className="text-[11px] font-medium text-rose-700">Silinip değişecek</p>
                    <p className="text-lg font-extrabold text-rose-900">{silinecekSayi}</p>
                  </div>
                </div>
              );
            })()}

            {excelSatirlar.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Önizleme ({excelSatirlar.length} geçerli satır okundu — ilk 5 satır):
                </p>
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2">İş Emri No</th>
                        <th className="px-3 py-2">İlçe</th>
                        <th className="px-3 py-2">Mahalle / Köy</th>
                        <th className="px-3 py-2">Bekleme</th>
                        <th className="px-3 py-2">Durum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                      {excelSatirlar.slice(0, 5).map((r, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-1.5 font-semibold">{r.is_emri_no}</td>
                          <td className="px-3 py-1.5">{r.ilce}</td>
                          <td className="px-3 py-1.5">{r.adres || "-"}</td>
                          <td className="px-3 py-1.5">{r.bekleme_suresi_gun}</td>
                          <td className="px-3 py-1.5">{r.durum}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExcelModalAcik(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Kapat
              </button>
              <button
                type="button"
                disabled={excelYukleniyor || excelSatirlar.length === 0}
                onClick={excelVeritabaninaAktar}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {excelYukleniyor ? "Aktarılıyor..." : `${excelSatirlar.length} Kaydı Veritabanına Aktar`}
              </button>
            </div>
          </div>
        </div>
      )}

      {dinamikExcelModalAcik && (dinamikExcelHedef || ozelModulObj) && (() => {
        const hedefExcel = dinamikExcelHedef || (ozelModulObj ? { modul: ozelModulObj.modul_kodu, ad: ozelModulObj.ad, isBuiltin: false } : null);
        if (!hedefExcel) return null;
        return (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="bg-emerald-100 text-emerald-700 p-2 rounded-xl">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">{hedefExcel.ad} — Excel Yükle</h2>
                  <p className="text-xs text-slate-500">Excel (.xlsx) veya CSV dosyanızı seçerek modüle toplu kayıt aktarın.</p>
                </div>
              </div>
              <button onClick={() => setDinamikExcelModalAcik(false)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                1. Excel / CSV Dosyasını Seçin
              </label>
              <input
                type="file"
                accept=".xlsx,.csv"
                onChange={dinamikExcelDosyaSec}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800 cursor-pointer"
              />
              {dinamikExcelDosyaAdi && (
                <p className="text-xs text-slate-600">Seçilen dosya: <span className="font-semibold">{dinamikExcelDosyaAdi}</span></p>
              )}
              {dinamikExcelSayfalar.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="text-xs font-semibold text-slate-700">Sayfa (Sekme):</label>
                  <select
                    value={dinamikExcelAktifSayfa}
                    onChange={(e) => {
                      const secilen = dinamikExcelSayfalar.find((s) => s.name === e.target.value);
                      if (secilen) {
                        setDinamikExcelAktifSayfa(secilen.name);
                        setDinamikExcelBasliklar(secilen.headers);
                        setDinamikExcelSatirlar(secilen.rows);
                        setDinamikExcelSonuc(null);
                      }
                    }}
                    className="text-xs font-medium bg-white border border-slate-300 rounded-lg px-2.5 py-1.5"
                  >
                    {dinamikExcelSayfalar.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name} ({s.rows.length} satır)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">2. Yükleme Yöntemi</label>
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDinamikExcelMod("ekle")}
                  className={`text-left p-3 rounded-xl border text-xs transition ${
                    dinamikExcelMod === "ekle" ? "border-emerald-600 bg-emerald-50 text-emerald-950" : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <p className="font-bold">Mevcut Listeye Ekle</p>
                  <p className="text-[11px] opacity-80 mt-0.5">Mevcut kayıtlar korunur, Excel&apos;deki satırlar altına eklenir.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setDinamikExcelMod("yenile")}
                  className={`text-left p-3 rounded-xl border text-xs transition ${
                    dinamikExcelMod === "yenile" ? "border-emerald-600 bg-emerald-50 text-emerald-950" : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <p className="font-bold">Mevcut Listeyi Temizle ve Yükle</p>
                  <p className="text-[11px] opacity-80 mt-0.5">Modüldeki eski kayıtları siler ve Excel&apos;deki güncel listeyi yükler.</p>
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dinamikExcelOtomatikSutun}
                  onChange={(e) => setDinamikExcelOtomatikSutun(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Modülde henüz tanımlı olmayan Excel sütunlarını otomatik oluştur
              </label>
            </div>

            {dinamikExcelHata && <div className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">{dinamikExcelHata}</div>}
            {dinamikExcelSonuc && <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3 rounded-xl font-medium">{dinamikExcelSonuc}</div>}

            {dinamikExcelSatirlar.length > 0 && (() => {
              const mevcutSayi =
                hedefExcel.modul === "crm"
                  ? crmler.length
                  : hedefExcel.modul === "hucreler"
                  ? hucreler.length
                  : dinamikKayitlar.filter((r) => r.modul_kodu === hedefExcel.modul).length;
              const yeniSayi = dinamikExcelSatirlar.length;
              const guncellenecekSayi = 0;
              const silinecekSayi = dinamikExcelMod === "yenile" ? mevcutSayi : 0;
              return (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                      <p className="text-[11px] font-medium text-emerald-700">Yeni eklenecek</p>
                      <p className="text-lg font-extrabold text-emerald-900">{yeniSayi}</p>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                      <p className="text-[11px] font-medium text-amber-700">Güncellenecek</p>
                      <p className="text-lg font-extrabold text-amber-900">{guncellenecekSayi}</p>
                    </div>
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                      <p className="text-[11px] font-medium text-rose-700">Yedeklenip değişecek</p>
                      <p className="text-lg font-extrabold text-rose-900">{silinecekSayi}</p>
                    </div>
                  </div>
                  {silinecekSayi > 0 && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                      Mevcut {silinecekSayi} kayıt silinmeden önce Çöp Kutusu&apos;na yedeklenir (30 gün geri yüklenebilir).
                    </p>
                  )}
                </div>
              );
            })()}

            {!hedefExcel.isBuiltin && dinamikExcelBasliklar.length > 0 && (() => {
              const hedefAlanlar = modulAlanlari(hedefExcel.modul);
              return (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setDinamikExcelMapAcik((v) => !v)}
                    className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 transition"
                  >
                    <span>Sütun Eşleştirmesini Kontrol Et ({dinamikExcelBasliklar.length} Excel sütunu)</span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${dinamikExcelMapAcik ? "rotate-180" : ""}`} />
                  </button>
                  {dinamikExcelMapAcik && (
                    <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto bg-white border-t border-slate-200">
                      {dinamikExcelBasliklar.map((h) => (
                        <div key={h} className="flex items-center gap-2 text-[11px]">
                          <span className="font-semibold text-slate-700 truncate flex-1" title={h}>{h}</span>
                          <span className="text-slate-400">→</span>
                          <select
                            value={dinamikExcelColumnMap[h] || ""}
                            onChange={(e) =>
                              setDinamikExcelColumnMap((prev) => ({ ...prev, [h]: e.target.value }))
                            }
                            className="border border-slate-300 rounded-lg px-2 py-1 text-[11px] bg-white max-w-[175px]"
                          >
                            <option value="">Otomatik Eşleştir</option>
                            {hedefAlanlar.map((a) => (
                              <option key={a.alan_kodu} value={a.alan_kodu}>{a.alan_adi}</option>
                            ))}
                            <option value="__new__">Yeni Sütun Oluştur</option>
                            <option value="__skip__">Yoksay (Atla)</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {dinamikExcelSatirlar.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 border-b border-slate-200">
                  Önizleme ({dinamikExcelSatirlar.length} satır okundu — ilk 5 satır):
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        {dinamikExcelBasliklar.map((h) => (
                          <th key={h} className="px-3 py-2 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 [&_tr]:divide-x [&_tr]:divide-slate-200/60">
                      {dinamikExcelSatirlar.slice(0, 5).map((r, idx) => (
                        <tr key={idx}>
                          {dinamikExcelBasliklar.map((h) => (
                            <td key={h} className="px-3 py-1.5 whitespace-nowrap">{r[h] || "-"}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDinamikExcelModalAcik(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Kapat
              </button>
              <button
                type="button"
                disabled={dinamikExcelYukleniyor || dinamikExcelSatirlar.length === 0}
                onClick={() => dinamikExcelVeritabaninaAktar(hedefExcel.modul, hedefExcel.isBuiltin)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {dinamikExcelYukleniyor ? "Aktarılıyor..." : `${dinamikExcelSatirlar.length} Kaydı Veritabanına Aktar`}
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {sifreModalAcik && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Şifre Değiştir</h2>
            {sifreHata && <div className="text-xs text-red-700 bg-red-50 p-2.5 rounded-lg">{sifreHata}</div>}
            {sifreBasari && <div className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">{sifreBasari}</div>}
            <form onSubmit={sifreDegistir} className="space-y-3 text-sm">
              <input required type="password" placeholder="Mevcut Şifre" value={mevcutSifre} onChange={(e) => setMevcutSifre(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              <input required type="password" minLength={6} placeholder="Yeni Şifre (en az 6 karakter)" value={yeniSifre} onChange={(e) => setYeniSifre(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              <input required type="password" minLength={6} placeholder="Yeni Şifre Tekrar" value={yeniSifreTekrar} onChange={(e) => setYeniSifreTekrar(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSifreModalAcik(false)} className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">İptal</button>
                <button type="submit" disabled={sifreKaydediliyor} className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg">{sifreKaydediliyor ? "Kaydediliyor..." : "Şifreyi Güncelle"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {komutAcik && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] p-4"
          onClick={() => setKomutAcik(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-amber-500 shrink-0" />
              <input
                autoFocus
                type="text"
                value={komutArama}
                onChange={(e) => setKomutArama(e.target.value)}
                placeholder="Modül, ilçe, talep no, iş emri no veya trafo ara..."
                className="w-full text-sm text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
              />
              <button
                onClick={() => setKomutAcik(false)}
                className="text-[11px] font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-md"
              >
                ESC
              </button>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-2 text-sm">
              {(() => {
                const q = komutArama.trim().toLocaleLowerCase("tr-TR");
                const modulListesi = [
                  { id: "genel", label: "DASHBOARD", tip: "Özet" },
                  { id: "ilce_karnesi", label: "İLÇE KARNESİ", tip: "Özet" },
                  { id: "crm", label: "CRM SÜREÇLERİ", tip: "Modül" },
                  { id: "aydinlatma", label: "BEKLEYEN AYDINLATMALAR", tip: "Modül" },
                  { id: "hucreler", label: "ARIZALI HÜCRELER", tip: "Modül" },
                  { id: "goruntulu_teyit", label: "GÖRÜNTÜLÜ TEYİT", tip: "Modül" },
                  ...dinamikModuller.map((m) => ({
                    id: m.modul_kodu,
                    label: m.ad.toLocaleUpperCase("tr-TR"),
                    tip: "Dinamik Modül",
                  })),
                  ...(kullanici.rol === "admin"
                    ? [{ id: "admin", label: "YÖNETİM PANELİ", tip: "Sistem" }]
                    : []),
                ].filter((m) => !q || m.label.toLocaleLowerCase("tr-TR").includes(q));

                const eslesenCrm = q
                  ? crmler
                      .filter((r) =>
                        `${r.talep_no} ${r.ilce} ${r.mahalle || ""} ${r.trafo_adi || ""}`
                          .toLocaleLowerCase("tr-TR")
                          .includes(q)
                      )
                      .slice(0, 5)
                  : [];

                const eslesenAyd = q
                  ? aydinlatmalar
                      .filter((r) =>
                        `${r.is_emri_no} ${r.ilce} ${r.adres || ""}`
                          .toLocaleLowerCase("tr-TR")
                          .includes(q)
                      )
                      .slice(0, 5)
                  : [];

                const eslesenHucre = q
                  ? hucreler
                      .filter((r) =>
                        `${r.trafo_id} ${r.trafo_adi} ${r.ilce} ${r.hucre_tipi}`
                          .toLocaleLowerCase("tr-TR")
                          .includes(q)
                      )
                      .slice(0, 5)
                  : [];

                const eslesenDinamik = q
                  ? dinamikKayitlar
                      .filter((r) => {
                        const modObj = dinamikModuller.find((m) => m.modul_kodu === r.modul_kodu);
                        const vals = Object.values(r.veriler || {}).join(" ");
                        return `${modObj?.ad || r.modul_kodu} ${r.ilce || ""} ${vals}`
                          .toLocaleLowerCase("tr-TR")
                          .includes(q);
                      })
                      .slice(0, 6)
                  : [];

                const hicYok =
                  modulListesi.length === 0 &&
                  eslesenCrm.length === 0 &&
                  eslesenAyd.length === 0 &&
                  eslesenHucre.length === 0 &&
                  eslesenDinamik.length === 0;

                if (hicYok) {
                  return (
                    <div className="py-8 text-center text-xs text-slate-400">
                      &quot;{komutArama}&quot; için eşleşen modül veya kayıt bulunamadı.
                    </div>
                  );
                }

                const sonModObjeleri = !q
                  ? sonModuller
                      .map((id) => modulListesi.find((m) => m.id === id))
                      .filter((x): x is { id: string; label: string; tip: string } => Boolean(x))
                  : [];

                return (
                  <>
                    {sonModObjeleri.length > 0 && (
                      <div className="mb-1">
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-600">
                          Son Açılanlar
                        </p>
                        <div className="flex flex-wrap gap-1.5 px-2 pb-1.5">
                          {sonModObjeleri.map((m) => (
                            <button
                              key={`son-${m.id}`}
                              type="button"
                              onClick={() => {
                                sekmeSec(m.id);
                                setKomutAcik(false);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition"
                            >
                              {modulIkonGetir(m.id, m.label, "w-3.5 h-3.5")}
                              <span>{m.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {modulListesi.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Modüller &amp; Sayfalar
                        </p>
                        {modulListesi.map((m) => (
                          <button
                            key={m.id}
                            onClick={() => {
                              sekmeSec(m.id);
                              setKomutAcik(false);
                            }}
                            className="w-full text-left flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-800 transition"
                          >
                            <span className="font-medium text-xs">{m.label}</span>
                            <span className="text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                              {m.tip}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {eslesenCrm.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-600">
                          CRM Kayıtları
                        </p>
                        {eslesenCrm.map((r) => (
                          <button
                            key={`crm-${r.id}`}
                            onClick={async () => {
                              await sekmeSec("crm");
                              setArama(r.talep_no);
                              setDetayGecmisAcik(false);
                              setDetayHedef({ modul: "crm", id: r.id });
                              setKomutAcik(false);
                            }}
                            className="w-full text-left flex items-center justify-between px-3 py-2 rounded-xl hover:bg-sky-50 text-xs"
                          >
                            <span className="font-semibold text-slate-800">
                              {r.talep_no} • {r.ilce}
                            </span>
                            <span className="text-[11px] text-slate-500">{r.durum}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {eslesenAyd.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-600">
                          Bekleyen Aydınlatmalar
                        </p>
                        {eslesenAyd.map((r) => (
                          <button
                            key={`ayd-${r.id}`}
                            onClick={async () => {
                              await sekmeSec("aydinlatma");
                              setArama(r.is_emri_no);
                              setDetayGecmisAcik(false);
                              setDetayHedef({ modul: "aydinlatma", id: r.id });
                              setKomutAcik(false);
                            }}
                            className="w-full text-left flex items-center justify-between px-3 py-2 rounded-xl hover:bg-amber-50 text-xs"
                          >
                            <span className="font-semibold text-slate-800">
                              {r.is_emri_no} • {r.ilce}
                            </span>
                            <span className="text-[11px] text-slate-500">{r.bekleme_suresi_gun} gün</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {eslesenHucre.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-600">
                          Arızalı Hücreler
                        </p>
                        {eslesenHucre.map((r) => (
                          <button
                            key={`huc-${r.id}`}
                            onClick={async () => {
                              await sekmeSec("hucreler");
                              setArama(r.trafo_id);
                              setDetayGecmisAcik(false);
                              setDetayHedef({ modul: "hucreler", id: r.id });
                              setKomutAcik(false);
                            }}
                            className="w-full text-left flex items-center justify-between px-3 py-2 rounded-xl hover:bg-rose-50 text-xs"
                          >
                            <span className="font-semibold text-slate-800">
                              {r.trafo_id} • {r.trafo_adi}
                            </span>
                            <span className="text-[11px] text-slate-500">{r.ilce}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {eslesenDinamik.length > 0 && (
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                          Diğer Modül Kayıtları
                        </p>
                        {eslesenDinamik.map((r) => {
                          const modObj = dinamikModuller.find((m) => m.modul_kodu === r.modul_kodu);
                          const alanlar = modulAlanlari(r.modul_kodu).slice(0, 3);
                          const ozet = alanlar
                            .map((a) => formatSayiHucre(r.veriler?.[a.alan_kodu]))
                            .filter((v) => v && v !== "-")
                            .join(" • ");
                          return (
                            <button
                              key={`dyn-${r.id}`}
                              onClick={async () => {
                                await sekmeSec(r.modul_kodu);
                                setDetayGecmisAcik(false);
                                setDetayHedef({ modul: r.modul_kodu, id: r.id });
                                setKomutAcik(false);
                              }}
                              className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-emerald-50 text-xs"
                            >
                              <span className="font-semibold text-slate-800 truncate">
                                {modObj?.ad || r.modul_kodu}: {ozet || `#${r.id}`}
                              </span>
                              <span className="text-[11px] text-slate-500 shrink-0">{r.ilce || ""}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {detayHedef && (() => {
        const mod = detayHedef.modul;
        const crmRow = mod === "crm" ? crmler.find((x) => x.id === detayHedef.id) : undefined;
        const aydRow = mod === "aydinlatma" ? aydinlatmalar.find((x) => x.id === detayHedef.id) : undefined;
        const hucRow = mod === "hucreler" ? hucreler.find((x) => x.id === detayHedef.id) : undefined;
        const dynMod = !["crm", "aydinlatma", "hucreler"].includes(mod)
          ? dinamikModuller.find((m) => m.modul_kodu === mod)
          : undefined;
        const dynRow = dynMod ? dinamikKayitlar.find((x) => x.id === detayHedef.id) : undefined;

        if (!crmRow && !aydRow && !hucRow && !dynRow) return null;

        const modulBaslik = crmRow
          ? "CRM SÜREÇLERİ"
          : aydRow
            ? "BEKLEYEN AYDINLATMALAR"
            : hucRow
              ? "ARIZALI HÜCRELER"
              : (dynMod?.ad || mod).toLocaleUpperCase("tr-TR");

        const renkTema = crmRow
          ? "bg-sky-600 text-white"
          : aydRow
            ? "bg-amber-500 text-slate-950"
            : hucRow
              ? "bg-rose-600 text-white"
              : "bg-emerald-600 text-white";

        const dynSiraAlani = dynRow
          ? modulAlanlari(dynRow.modul_kodu).find((a) => isSiraAlani(a))
          : undefined;
        const dynGorunenNo = dynRow
          ? (dynSiraAlani && dynRow.veriler?.[dynSiraAlani.alan_kodu] !== undefined && String(dynRow.veriler?.[dynSiraAlani.alan_kodu]).trim() !== ""
              ? String(dynRow.veriler[dynSiraAlani.alan_kodu]).trim()
              : String(Math.max(1, filtreliDinamik.findIndex((x) => x.id === dynRow.id) + 1)))
          : "";

        const kayitBaslik = crmRow
          ? crmRow.talep_no
          : aydRow
            ? aydRow.is_emri_no
            : hucRow
              ? `${hucRow.trafo_id} — ${hucRow.trafo_adi}`
              : `Sıra No: ${dynGorunenNo}`;

        const endpoint = crmRow
          ? "/api/crm"
          : aydRow
            ? "/api/aydinlatma"
            : hucRow
              ? "/api/hucreler"
              : "/api/dinamik/kayitlar";

        const temelAlanlar: Array<{ label: string; value: string }> = crmRow
          ? [
              { label: "Talep No", value: crmRow.talep_no },
              { label: "İlçe", value: crmRow.ilce },
              { label: "Mahalle", value: crmRow.mahalle || "-" },
              { label: "Trafo / Tesis", value: crmRow.trafo_adi || "-" },
              { label: "Talep Tarihi", value: crmRow.talep_tarihi || "-" },
              { label: "Süreç", value: crmRow.surec },
              { label: "Durum", value: crmRow.durum },
              { label: "Açıklama", value: crmRow.aciklama || "-" },
            ]
          : aydRow
            ? [
                { label: "İş Emri No", value: aydRow.is_emri_no },
                { label: "İlçe", value: aydRow.ilce },
                { label: "Mahalle / Köy / Adres", value: aydRow.adres || "-" },
                { label: "Bekleme Süresi", value: `${Number(aydRow.bekleme_suresi_gun || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} gün` },
                { label: "Durum", value: aydRow.durum },
                { label: "Açıklama", value: aydRow.aciklama || "-" },
              ]
            : hucRow
              ? [
                  { label: "Sıra No", value: String(hucRow.sira_no ?? hucRow.id) },
                  { label: "İlçe", value: hucRow.ilce },
                  { label: "Trafo ID", value: hucRow.trafo_id },
                  { label: "Trafo Adı", value: hucRow.trafo_adi },
                  { label: "Hücre Tipi", value: hucRow.hucre_tipi },
                  { label: "Durum", value: hucRow.durum },
                  { label: "Açıklama", value: hucRow.aciklama || "-" },
                ]
              : modulAlanlari(mod).map((a) => ({
                  label: a.alan_adi,
                  value: dynRow?.veriler?.[a.alan_kodu] || "-",
                }));

        const ekAlanlarList =
          crmRow || aydRow || hucRow
            ? modulAlanlari(mod).map((a) => ({
                label: a.alan_adi,
                value: (crmRow || aydRow || hucRow)?.ek_alanlar?.[a.alan_kodu] || "-",
              }))
            : [];

        const ozetMetin = [
          `[${modulBaslik}] ${kayitBaslik}`,
          ...temelAlanlar.filter((f) => f.value && f.value !== "-").map((f) => `${f.label}: ${f.value}`),
          ...ekAlanlarList.filter((f) => f.value && f.value !== "-").map((f) => `${f.label}: ${f.value}`),
        ].join("\n");

        const aktifSatirObj = (crmRow || aydRow || hucRow || dynRow) as unknown as Record<string, unknown>;

        const detayIlce = crmRow?.ilce || aydRow?.ilce || hucRow?.ilce || dynRow?.ilce || "";
        const detayDurum = crmRow?.durum || aydRow?.durum || hucRow?.durum || "";
        const accentRozet = crmRow
          ? "bg-sky-500/20 text-sky-200 border-sky-400/40"
          : aydRow
            ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
            : hucRow
              ? "bg-rose-500/20 text-rose-200 border-rose-400/40"
              : "bg-emerald-500/20 text-emerald-200 border-emerald-400/40";
        const accentSerit = crmRow
          ? "border-b-sky-500"
          : aydRow
            ? "border-b-amber-500"
            : hucRow
              ? "border-b-rose-500"
              : "border-b-emerald-500";
        void renkTema;

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex justify-end"
            onClick={() => setDetayHedef(null)}
          >
            <div
              className="bg-slate-50/90 w-full max-w-md h-full shadow-2xl border-l border-slate-200/80 flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className={`px-5 py-4 bg-slate-900 text-white border-b-2 ${accentSerit} flex items-start justify-between gap-3`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${accentRozet}`}>
                      {modulBaslik}
                    </span>
                    {detayIlce && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-slate-200">
                        <MapPin className="w-2.5 h-2.5 text-amber-400" />
                        {detayIlce}
                      </span>
                    )}
                    {detayDurum && (
                      <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-white">
                        {detayDurum}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-extrabold tracking-tight truncate mt-2 text-white">{kayitBaslik}</h3>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {(() => {
                    const listeIds =
                      mod === "crm"
                        ? filtreliCrm.map((x) => x.id)
                        : mod === "aydinlatma"
                        ? filtreliAydinlatma.map((x) => x.id)
                        : mod === "hucreler"
                        ? filtreliHucreler.map((x) => x.id)
                        : filtreliDinamik.map((x) => x.id);
                    const curIdx = listeIds.indexOf(detayHedef.id);
                    if (listeIds.length < 2 || curIdx < 0) return null;
                    return (
                      <div className="inline-flex items-center gap-1 bg-white/10 rounded-lg px-1.5 py-0.5 mr-1">
                        <button
                          type="button"
                          disabled={curIdx === 0}
                          onClick={() => {
                            setDetayGecmisAcik(false);
                            setDetayHedef({ modul: mod, id: listeIds[curIdx - 1] });
                          }}
                          className="p-1 rounded hover:bg-white/15 disabled:opacity-30 text-white transition"
                          title="Önceki kayıt"
                        >
                          ←
                        </button>
                        <span className="text-[10px] font-semibold text-slate-200 px-0.5 tabular-nums">
                          {curIdx + 1}/{listeIds.length}
                        </span>
                        <button
                          type="button"
                          disabled={curIdx >= listeIds.length - 1}
                          onClick={() => {
                            setDetayGecmisAcik(false);
                            setDetayHedef({ modul: mod, id: listeIds[curIdx + 1] });
                          }}
                          className="p-1 rounded hover:bg-white/15 disabled:opacity-30 text-white transition"
                          title="Sonraki kayıt"
                        >
                          →
                        </button>
                      </div>
                    );
                  })()}
                  {(crmRow || aydRow || hucRow || dynRow) && (
                    <button
                      type="button"
                      onClick={() =>
                        satirBilgileriniKopyala(
                          detayHedef.modul,
                          (crmRow || aydRow || hucRow || dynRow) as unknown as Record<string, unknown>
                        )
                      }
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition shrink-0"
                      title="Bilgileri Kopyala"
                      aria-label="Bilgileri Kopyala"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => setDetayHedef(null)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition shrink-0"
                    title="Kapat (ESC)"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {duzenlemeYetkili && (crmRow || aydRow || hucRow) && (
                  <div className="bg-white border border-slate-200/90 shadow-sm rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Hızlı Durum Güncelle
                      </p>
                    </div>
                    {crmRow && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Süreç</label>
                          <select
                            value={crmRow.surec}
                            onChange={(e) => guncelle("/api/crm", { id: crmRow.id, surec: e.target.value })}
                            className={`w-full text-xs font-semibold border rounded-lg px-2.5 py-2 ${surecRenkSinifi(crmRow.surec)}`}
                          >
                            {crmSurecListesi.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Durum</label>
                          <select
                            value={crmRow.durum}
                            onChange={(e) => guncelle("/api/crm", { id: crmRow.id, durum: e.target.value })}
                            className={`w-full text-xs font-semibold border rounded-lg px-2.5 py-2 ${durumRenkSinifi(crmRow.durum)}`}
                          >
                            {crmDurumListesi.map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                    {aydRow && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Durum</label>
                        <select
                          value={aydRow.durum}
                          onChange={(e) => guncelle("/api/aydinlatma", { id: aydRow.id, durum: e.target.value })}
                          className={`w-full text-xs font-semibold border rounded-lg px-2.5 py-2 ${durumRenkSinifi(aydRow.durum)}`}
                        >
                          {aydDurumListesi.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    {hucRow && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Hücre Tipi</label>
                          <select
                            value={hucRow.hucre_tipi}
                            onChange={(e) => guncelle("/api/hucreler", { id: hucRow.id, hucre_tipi: e.target.value })}
                            className="w-full text-xs font-medium bg-white border border-slate-300 rounded-lg px-2.5 py-2"
                          >
                            {hucreTipListesi.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Durum</label>
                          <select
                            value={hucRow.durum}
                            onChange={(e) => guncelle("/api/hucreler", { id: hucRow.id, durum: e.target.value })}
                            className={`w-full text-xs font-semibold border rounded-lg px-2.5 py-2 ${durumRenkSinifi(hucRow.durum)}`}
                          >
                            {hucreDurumListesi.map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Kayıt Detayları
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {temelAlanlar.map((alan, idx) => (
                      <div
                        key={`${alan.label}-${idx}`}
                        className={`bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] rounded-xl px-3.5 py-2.5 ${
                          alan.label === "Açıklama" || alan.label === "Mahalle / Köy / Adres" || alan.value.length > 35
                            ? "col-span-2"
                            : ""
                        }`}
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          {alan.label}
                        </p>
                        <p className="text-[13px] font-semibold text-slate-800 mt-1 break-words whitespace-pre-wrap leading-snug">
                          {alan.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {ekAlanlarList.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Ek Sütunlar
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {ekAlanlarList.map((alan, idx) => (
                        <div key={`ek-${alan.label}-${idx}`} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            {alan.label}
                          </p>
                          <p className="text-xs font-semibold text-slate-800 mt-1 break-words">
                            {alan.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setDetayGecmisAcik((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition text-left"
                    aria-expanded={detayGecmisAcik}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Değişiklik Geçmişi
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                        {detayLogYukleniyor ? "..." : detayLoglar.length}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 transition-transform ${detayGecmisAcik ? "rotate-180" : ""}`}
                    />
                  </button>
                  {detayGecmisAcik && (
                    <div className="mt-2.5">
                  {detayLogYukleniyor ? (
                    <div className="text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded-xl p-3">
                      Geçmiş yükleniyor...
                    </div>
                  ) : detayLoglar.length === 0 ? (
                    <div className="text-xs text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3">
                      Bu kayıt için henüz işlem geçmişi yok.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                      {detayLoglar.map((log) => {
                        const tur = String(log.islem_turu || "").toLocaleUpperCase("tr-TR");
                        const badgeSinif = tur.includes("EKLE")
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                          : tur.includes("SİL")
                          ? "bg-rose-100 text-rose-800 border-rose-200"
                          : "bg-amber-100 text-amber-800 border-amber-200";
                        const tarihStr = log.tarih
                          ? new Date(log.tarih).toLocaleString("tr-TR", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "-";
                        return (
                          <div
                            key={log.id}
                            className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span
                                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeSinif}`}
                              >
                                {tur || "İŞLEM"}
                              </span>
                              <p className="text-xs font-medium text-slate-700 mt-1 truncate">
                                {log.kullanici_adi || "Sistem"}
                              </p>
                            </div>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 mt-0.5">
                              {tarihStr}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200/90 bg-white shadow-[0_-4px_12px_rgba(15,23,42,0.04)] flex items-center justify-between gap-2">
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(ozetMetin);
                      setDetayKopyalandi(true);
                      setTimeout(() => setDetayKopyalandi(false), 1800);
                    } catch {
                      /* pano izni yoksa sessiz geç */
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 px-3 py-2 rounded-lg transition"
                >
                  {detayKopyalandi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {detayKopyalandi ? "Kopyalandı" : "Özeti Kopyala"}
                </button>

                <div className="flex items-center gap-2">
                  {duzenlemeYetkili && (
                    <button
                      onClick={() => {
                        setDetayHedef(null);
                        duzenleAc(mod, aktifSatirObj);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 px-3 py-2 rounded-lg transition"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Düzenle
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      const targetId = detayHedef.id;
                      setDetayHedef(null);
                      await kayitSil(endpoint, targetId, kayitBaslik);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-2 rounded-lg transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Sil
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {uzunHucre && (
        <div
          className="fixed inset-0 z-[55] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setUzunHucre(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Hücre Detayı</p>
                <h3 className="text-sm font-bold truncate">{uzunHucre.baslik}</h3>
              </div>
              <button
                type="button"
                onClick={() => setUzunHucre(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition"
                title="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 max-h-[55vh] overflow-y-auto text-sm text-slate-800 whitespace-pre-wrap break-words leading-relaxed select-all">
                {uzunHucre.metin}
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 tabular-nums">
                  {uzunHucre.metin.length.toLocaleString("tr-TR")} karakter
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(uzunHucre.metin).then(
                          () => {
                            setKopyaBildirim("Hücre metni panoya kopyalandı.");
                            setTimeout(() => setKopyaBildirim(null), 2600);
                          },
                          () => {
                            setKopyaBildirim("Kopyalama başarısız oldu.");
                            setTimeout(() => setKopyaBildirim(null), 2600);
                          }
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
                  >
                    <Copy className="w-3.5 h-3.5" /> Metni Kopyala
                  </button>
                  <button
                    type="button"
                    onClick={() => setUzunHucre(null)}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-medium transition"
                  >
                    Kapat
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {geriAlBildirim && (
        <div className="portal-toast-center fixed bottom-5 left-1/2 -translate-x-1/2 z-[65] bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3">
          <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
          <span className="max-w-[260px] truncate">&ldquo;{geriAlBildirim.etiket}&rdquo; silindi.</span>
          <button
            type="button"
            disabled={geriAlYukleniyor}
            onClick={silineniGeriAl}
            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition disabled:opacity-50"
          >
            {geriAlYukleniyor ? "Yükleniyor..." : "Geri Al"}
          </button>
          <button
            type="button"
            onClick={() => setGeriAlBildirim(null)}
            className="text-slate-400 hover:text-white transition"
            title="Kapat"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {kopyaBildirim && (
        <div className="portal-toast-right fixed bottom-5 right-5 z-[60] bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{kopyaBildirim}</span>
        </div>
      )}

      {yukariButonGoster && (
        <button
          type="button"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            document.querySelectorAll("main .overflow-auto").forEach((el) => {
              if ((el as HTMLElement).scrollTop > 0) {
                (el as HTMLElement).scrollTo({ top: 0, behavior: "smooth" });
              }
            });
          }}
          title="Yukarı Çık"
          aria-label="Yukarı Çık"
          className={`fixed right-5 z-40 w-9 h-9 rounded-full bg-slate-900 hover:bg-slate-800 text-amber-400 border border-slate-700 shadow-lg flex items-center justify-center transition-all duration-150 hover:-translate-y-0.5 ${
            kopyaBildirim ? "bottom-16" : "bottom-5"
          }`}
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {raporOnizleme && (
        <RaporOnizlemeModal
          data={raporOnizleme.data}
          baslangicMod={raporOnizleme.mod}
          onClose={() => setRaporOnizleme(null)}
          onExcelIndir={(fHeaders, fRows, ozelDosyaAdi) => {
            const tarihDamga = new Date().toISOString().slice(0, 10);
            const temelAd = (ozelDosyaAdi || raporOnizleme.data.modulBaslik).replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ_-]+/g, "_").replace(/^_+|_+$/g, "") || "rapor";
            const dosyaAd = ozelDosyaAdi ? `${temelAd}.xlsx` : `${temelAd}_${tarihDamga}.xlsx`;
            exportRowsToXlsx(dosyaAd, fHeaders, fRows, {
              title: `SİSTEM İŞLETME PORTALI — ${raporOnizleme.data.modulBaslik}`,
              subtitle: `Tarih: ${tarihDamga} • Kayıt Sayısı: ${fRows.length}`,
              theme: "navy",
              sheetName: raporOnizleme.data.modulBaslik.slice(0, 31),
            });
          }}
        />
      )}

      {acikIslemMenu && (
        <div
          style={{ top: acikIslemMenu.top, left: acikIslemMenu.left }}
          className="fixed z-50 w-[156px] bg-white border border-slate-200 rounded-xl shadow-2xl py-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => {
              const target = acikIslemMenu;
              setAcikIslemMenu(null);
              setDetayGecmisAcik(false);
              setDetayHedef({ modul: target.modul, id: target.id });
            }}
            className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Eye className="w-3.5 h-3.5 text-sky-600" /> Detay
          </button>
          <button
            onClick={() => {
              const target = acikIslemMenu;
              setAcikIslemMenu(null);
              satirBilgileriniKopyala(target.modul, target.row as Record<string, unknown>);
            }}
            className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Copy className="w-3.5 h-3.5 text-indigo-600" /> Bilgileri Kopyala
          </button>
          {duzenlemeYetkili && (
            <>
              <button
                onClick={() => {
                  const target = acikIslemMenu;
                  setAcikIslemMenu(null);
                  duzenleAc(target.modul, target.row);
                }}
                className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                <Pencil className="w-3.5 h-3.5 text-amber-600" /> Düzenle
              </button>
              <button
                onClick={() => {
                  const target = acikIslemMenu;
                  setAcikIslemMenu(null);
                  cogaltAc(target.modul, target.row);
                }}
                className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                <Copy className="w-3.5 h-3.5 text-emerald-600" /> Çoğalt
              </button>
            </>
          )}
          <div className="my-1 border-t border-slate-100" />
          <button
            onClick={() => {
              const target = acikIslemMenu;
              setAcikIslemMenu(null);
              kayitSil(target.endpoint, target.id, target.etiket);
            }}
            className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> Sil
          </button>
        </div>
      )}
      {topluOnay && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setTopluOnay(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl ${topluOnay.tip === "sil" ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"}`}>
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {topluOnay.tip === "sil" ? "Toplu Silme Onayı" : "Toplu Güncelleme Onayı"}
                  </h3>
                  <p className="text-[11px] text-slate-500">{topluOnay.adet} kayıt etkilenecek</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTopluOnay(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-700">{topluOnay.ozet}</p>
              {topluOnay.ilceler.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Etkilenen İlçeler</p>
                  <div className="flex flex-wrap gap-1.5">
                    {topluOnay.ilceler.map(([ilceAd, adet]) => (
                      <span
                        key={ilceAd}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 tabular-nums"
                      >
                        {ilceAd} <span className="text-slate-400">({adet})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setTopluOnay(null)}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 transition"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={topluOnayYurut}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg text-white transition ${
                  topluOnay.tip === "sil" ? "bg-rose-600 hover:bg-rose-700" : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {topluOnay.tip === "sil" ? `Evet, ${topluOnay.adet} Kaydı Sil` : `Evet, ${topluOnay.adet} Kaydı Güncelle`}
              </button>
            </div>
          </div>
        </div>
      )}

      {hucreKopyaBtn && (
        <button
          type="button"
          data-hucre-kopya-btn="1"
          style={{ top: hucreKopyaBtn.top, left: hucreKopyaBtn.left }}
          onMouseEnter={hucreKopyaZamanlayiciIptal}
          onMouseLeave={hucreKopyaGizleGecikmeli}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={async (e) => {
            e.stopPropagation();
            e.preventDefault();
            const ok = await metinPanoyaKopyala(hucreKopyaBtn.text);
            if (ok) {
              setHucreKopyalandi(true);
              setKopyaBildirim("Hücre değeri kopyalandı");
              setTimeout(() => setKopyaBildirim(null), 1800);
              setTimeout(() => setHucreKopyalandi(false), 1200);
            } else {
              setKopyaBildirim("Kopyalama başarısız oldu");
              setTimeout(() => setKopyaBildirim(null), 1800);
            }
          }}
          title="Hücre değerini kopyala"
          aria-label="Hücre değerini kopyala"
          className={`fixed z-40 w-6 h-6 inline-flex items-center justify-center rounded-md border shadow-sm transition cursor-pointer ${
            hucreKopyalandi
              ? "bg-emerald-600 text-white border-emerald-600"
              : "bg-white hover:bg-slate-900 text-slate-600 hover:text-amber-300 border-slate-300 hover:border-slate-900"
          }`}
        >
          {hucreKopyalandi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      )}

      {kisayolModalAcik && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setKisayolModalAcik(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Klavye Kısayolları</h3>
              <button
                type="button"
                onClick={() => setKisayolModalAcik(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-xs">
              {[
                ["Ctrl + K", "Hızlı arama ve modül geçişi"],
                ["/", "Aktif modül aramasına odaklan"],
                ["N", "Aktif modülde yeni kayıt ekle"],
                ["R", "Verileri yenile"],
                ["← / →", "Detay penceresinde önceki / sonraki kayıt"],
                ["?", "Bu kısayol rehberini aç / kapat"],
                ["Esc", "Açık pencere veya menüyü kapat"],
              ].map(([tus, aciklama]) => (
                <div key={tus} className="flex items-center justify-between gap-3 py-1 border-b border-slate-100 last:border-0">
                  <span className="text-slate-600">{aciklama}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-[11px] shrink-0">
                    {tus}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {acikSutunFiltre && (() => {
        const secilen = sutunFiltreler[acikSutunFiltre.key] || [];
        const q = sutunFiltreArama.trim().toLocaleLowerCase("tr-TR");
        const gosterilen = acikSutunFiltre.values.filter((item) =>
          !q || item.val.toLocaleLowerCase("tr-TR").includes(q)
        );
        const toggleVal = (val: string) => {
          setSutunFiltreler((prev) => {
            const cur = prev[acikSutunFiltre.key] || [];
            const next = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
            if (next.length === 0) {
              const copy = { ...prev };
              delete copy[acikSutunFiltre.key];
              return copy;
            }
            return { ...prev, [acikSutunFiltre.key]: next };
          });
        };
        return (
          <div
            style={{ top: acikSutunFiltre.top, left: acikSutunFiltre.left }}
            className="fixed z-50 w-[264px] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2.5 bg-slate-800 text-slate-100 flex items-center justify-between gap-2">
              <span className="font-bold truncate">{acikSutunFiltre.label}</span>
              <button
                type="button"
                onClick={() => setAcikSutunFiltre(null)}
                className="p-0.5 text-slate-300 hover:text-white rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {(acikSutunFiltre.sortAsc || acikSutunFiltre.sortDesc) && (
              <div className="p-2 border-b border-slate-100 flex items-center gap-1.5 bg-slate-50/70">
                {acikSutunFiltre.sortAsc && (
                  <button
                    type="button"
                    onClick={() => {
                      acikSutunFiltre.sortAsc?.();
                      setAcikSutunFiltre(null);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg font-medium text-slate-700 transition"
                  >
                    ↑ {acikSutunFiltre.sortAscLabel || "A → Z"}
                  </button>
                )}
                {acikSutunFiltre.sortDesc && (
                  <button
                    type="button"
                    onClick={() => {
                      acikSutunFiltre.sortDesc?.();
                      setAcikSutunFiltre(null);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg font-medium text-slate-700 transition"
                  >
                    ↓ {acikSutunFiltre.sortDescLabel || "Z → A"}
                  </button>
                )}
              </div>
            )}

            {acikSutunFiltre.sayisalMod && (
              <div className="px-2.5 py-2 border-b border-slate-100 bg-sky-50/50 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-sky-900">Sayı Aralığı (Min – Max)</span>
                  {(sutunAralikFiltreler[acikSutunFiltre.key]?.min || sutunAralikFiltreler[acikSutunFiltre.key]?.max) && (
                    <button
                      type="button"
                      onClick={() =>
                        setSutunAralikFiltreler((prev) => {
                          const copy = { ...prev };
                          delete copy[acikSutunFiltre.key];
                          return copy;
                        })
                      }
                      className="text-[10px] font-medium text-sky-700 hover:underline"
                    >
                      Sıfırla
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Min"
                    value={sutunAralikFiltreler[acikSutunFiltre.key]?.min || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSutunAralikFiltreler((prev) => ({
                        ...prev,
                        [acikSutunFiltre.key]: { ...prev[acikSutunFiltre.key], min: val },
                      }));
                    }}
                    className="w-1/2 px-2 py-1 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400/50 tabular-nums"
                  />
                  <span className="text-slate-400">–</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Max"
                    value={sutunAralikFiltreler[acikSutunFiltre.key]?.max || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSutunAralikFiltreler((prev) => ({
                        ...prev,
                        [acikSutunFiltre.key]: { ...prev[acikSutunFiltre.key], max: val },
                      }));
                    }}
                    className="w-1/2 px-2 py-1 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400/50 tabular-nums"
                  />
                </div>
              </div>
            )}

            <div className="p-2 border-b border-slate-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={sutunFiltreArama}
                  onChange={(e) => setSutunFiltreArama(e.target.value)}
                  placeholder="Değerlerde ara..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                  autoFocus
                />
              </div>
              <div className="flex items-center justify-between mt-1.5 px-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setSutunFiltreler((prev) => ({
                      ...prev,
                      [acikSutunFiltre.key]: gosterilen.map((g) => g.val),
                    }))
                  }
                  className="text-[11px] font-medium text-sky-700 hover:underline"
                >
                  Tümünü seç
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSutunFiltreler((prev) => {
                      const copy = { ...prev };
                      delete copy[acikSutunFiltre.key];
                      return copy;
                    })
                  }
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline"
                >
                  Temizle
                </button>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto p-1.5 space-y-0.5">
              {gosterilen.length === 0 ? (
                <div className="text-center text-slate-400 py-4">Eşleşen değer yok</div>
              ) : (
                gosterilen.map((item) => {
                  const checked = secilen.includes(item.val);
                  return (
                    <label
                      key={item.val}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition ${
                        checked ? "bg-amber-50 text-amber-950 font-semibold" : "hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleVal(item.val)}
                        className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span className="flex-1 truncate tabular-nums" title={item.val}>{item.val === BOS_FILTRE ? item.val : formatSayiHucre(item.val)}</span>
                      <span className="text-[10px] text-slate-400 font-medium">{item.count}</span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="p-2 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                {secilen.length > 0 ? `${secilen.length} seçili` : "Tümü gösteriliyor"}
              </span>
              <button
                type="button"
                onClick={() => setAcikSutunFiltre(null)}
                className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg transition"
              >
                Tamam
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
