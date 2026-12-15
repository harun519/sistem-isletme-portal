"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Database,
  Lightbulb,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Shield,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";

type Ilce = { id: number; ad: string };

type SessionUser = {
  id: string;
  ad_soyad: string;
  eposta: string;
  rol: "admin" | "operator" | "izleyici";
  sorumlu_ilce_id: number | null;
  sorumlu_ilce_ad: string | null;
  aktif: boolean;
};

type AdminUserRow = SessionUser & {
  olusturma_tarihi: string;
};

type AydinlatmaRow = {
  id: number;
  is_emri_no: string;
  ilce: string;
  ilce_id: number;
  adres: string | null;
  bekleme_suresi_gun: number;
  durum: string;
  aciklama: string | null;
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
};

const SUREC_SECENEKLERI = [
  "GÜÇ ARTIŞI",
  "İLAVE TRAFO",
  "AG KOL İLAVE",
  "AG KOL KAPASİTE ARTIŞI",
  "EMNİYET MESAFESİ",
];

const AYDINLATMA_DURUMLAR = ["BEKLEMEDE", "EKİP YÖNLENDİRİLDİ", "TAMAMLANDI", "İPTAL"];
const HUCRE_DURUMLAR = ["ARIZALI", "PARÇA BEKLİYOR", "ONARIMDA", "GİDERİLDİ"];
const CRM_DURUMLAR = ["AÇIK", "İNCELEMEDE", "ONAYLANDI", "TAMAMLANDI", "İPTAL"];

export default function PortalApp() {
  const [oturumKontrol, setOturumKontrol] = useState(true);
  const [kullanici, setKullanici] = useState<SessionUser | null>(null);

  // Login form
  const [loginEposta, setLoginEposta] = useState("");
  const [loginSifre, setLoginSifre] = useState("");
  const [loginHata, setLoginHata] = useState<string | null>(null);
  const [girisYapiliyor, setGirisYapiliyor] = useState(false);

  const [aktifSekme, setAktifSekme] = useState<"crm" | "aydinlatma" | "hucreler" | "admin">("crm");
  const [ilceler, setIlceler] = useState<Ilce[]>([]);
  const [aydinlatmalar, setAydinlatmalar] = useState<AydinlatmaRow[]>([]);
  const [hucreler, setHucreler] = useState<HucreRow[]>([]);
  const [crmler, setCrmler] = useState<CrmRow[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);

  const [arama, setArama] = useState("");
  const [ilceFiltre, setIlceFiltre] = useState("TÜMÜ");
  const [surecFiltre, setSurecFiltre] = useState("TÜMÜ");

  const [modalAcik, setModalAcik] = useState(false);
  const [formHata, setFormHata] = useState<string | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [formData, setFormData] = useState<Record<string, string>>({});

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

  async function verileriYukle(me: SessionUser) {
    setYukleniyor(true);
    setHata(null);
    try {
      const reqs = [
        fetch("/api/ilceler"),
        fetch("/api/aydinlatma"),
        fetch("/api/hucreler"),
        fetch("/api/crm"),
      ];
      if (me.rol === "admin") {
        reqs.push(fetch("/api/admin/kullanicilar"));
      }
      const responses = await Promise.all(reqs);
      if (responses.some((r) => r.status === 401)) {
        setKullanici(null);
        return;
      }
      const [ilceJson, aydJson, hucJson, crmJson, adminJson] = await Promise.all(
        responses.map((r) => r.json())
      );
      setIlceler(ilceJson.ilceler || []);
      setAydinlatmalar(aydJson.rows || []);
      setHucreler(hucJson.rows || []);
      setCrmler(crmJson.rows || []);
      if (adminJson?.kullanicilar) {
        setAdminUsers(adminJson.kullanicilar);
      }
    } catch {
      setHata("Veriler alınırken bağlantı hatası oluştu.");
    } finally {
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
      if (!res.ok) {
        throw new Error(json.error || "Giriş başarısız.");
      }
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
    setAktifSekme("crm");
  }

  const filtreliCrm = useMemo(() => {
    const q = arama.trim().toLowerCase();
    return crmler.filter((r) => {
      if (ilceFiltre !== "TÜMÜ" && r.ilce !== ilceFiltre) return false;
      if (surecFiltre !== "TÜMÜ" && r.surec !== surecFiltre) return false;
      if (!q) return true;
      return (
        r.talep_no.toLowerCase().includes(q) ||
        r.ilce.toLowerCase().includes(q) ||
        (r.mahalle || "").toLowerCase().includes(q) ||
        (r.trafo_adi || "").toLowerCase().includes(q)
      );
    });
  }, [crmler, arama, ilceFiltre, surecFiltre]);

  const filtreliAydinlatma = useMemo(() => {
    const q = arama.trim().toLowerCase();
    return aydinlatmalar.filter((r) => {
      if (ilceFiltre !== "TÜMÜ" && r.ilce !== ilceFiltre) return false;
      if (!q) return true;
      return (
        r.is_emri_no.toLowerCase().includes(q) ||
        r.ilce.toLowerCase().includes(q) ||
        (r.adres || "").toLowerCase().includes(q)
      );
    });
  }, [aydinlatmalar, arama, ilceFiltre]);

  const filtreliHucreler = useMemo(() => {
    const q = arama.trim().toLowerCase();
    return hucreler.filter((r) => {
      if (ilceFiltre !== "TÜMÜ" && r.ilce !== ilceFiltre) return false;
      if (!q) return true;
      return (
        r.trafo_id.toLowerCase().includes(q) ||
        r.trafo_adi.toLowerCase().includes(q) ||
        r.hucre_tipi.toLowerCase().includes(q)
      );
    });
  }, [hucreler, arama, ilceFiltre]);

  async function guncelle(endpoint: string, payload: Record<string, unknown>) {
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Güncelleme başarısız");
      if (kullanici) await verileriYukle(kullanici);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Güncelleme sırasında hata oluştu.");
    }
  }

  async function yeniKayitGonder(e: React.FormEvent) {
    e.preventDefault();
    setKaydediliyor(true);
    setFormHata(null);
    const endpoint =
      aktifSekme === "crm"
        ? "/api/crm"
        : aktifSekme === "aydinlatma"
        ? "/api/aydinlatma"
        : aktifSekme === "hucreler"
        ? "/api/hucreler"
        : "/api/admin/kullanicilar";

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kayıt eklenemedi.");
      setModalAcik(false);
      setFormData({});
      if (kullanici) await verileriYukle(kullanici);
    } catch (err: unknown) {
      setFormHata(err instanceof Error ? err.message : "Hata oluştu.");
    } finally {
      setKaydediliyor(false);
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
      <div className="min-h-screen flex items-center justify-center bg-slate-900 px-4">
        <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-7 space-y-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-slate-950 rounded-xl">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">SİSTEM İŞLETME PORTALI</h1>
              <p className="text-xs text-slate-500">Yetkili Kullanıcı Girişi</p>
            </div>
          </div>

          {loginHata && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-lg">
              {loginHata}
            </div>
          )}

          <form onSubmit={girisYap} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">E-posta</label>
              <input
                type="email"
                required
                value={loginEposta}
                onChange={(e) => setLoginEposta(e.target.value)}
                placeholder="ornek@sistemisletme.tr"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Şifre</label>
              <input
                type="password"
                required
                value={loginSifre}
                onChange={(e) => setLoginSifre(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={girisYapiliyor}
              className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium py-2.5 rounded-lg transition disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              {girisYapiliyor ? "Giriş yapılıyor..." : "Giriş Yap"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const duzenlemeYetkili = kullanici.rol !== "izleyici";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Üst Başlık */}
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500 text-slate-950 rounded-lg">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">SİSTEM İŞLETME PORTALI</h1>
              <p className="text-xs text-slate-400">
                {kullanici.ad_soyad} •{" "}
                <span className="uppercase text-amber-300 font-semibold">{kullanici.rol}</span>
                {kullanici.sorumlu_ilce_ad ? ` (${kullanici.sorumlu_ilce_ad})` : " (Tüm İlçeler)"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-full">
              <Database className="w-3.5 h-3.5" /> Neon Canlı
            </span>
            <button
              onClick={() => verileriYukle(kullanici)}
              className="inline-flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${yukleniyor ? "animate-spin" : ""}`} /> Yenile
            </button>
            <button
              onClick={cikisYap}
              className="inline-flex items-center gap-1.5 text-xs bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 px-3 py-1.5 rounded-lg border border-rose-500/30 transition"
            >
              <LogOut className="w-3.5 h-3.5" /> Çıkış
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {hata && (
          <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-sm">
            {hata}
          </div>
        )}

        {/* Özet Kartlar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase">CRM Süreçleri</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{crmler.length}</p>
            </div>
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
              <Activity className="w-6 h-6" />
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase">Bekleyen Aydınlatmalar</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{aydinlatmalar.length}</p>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <Lightbulb className="w-6 h-6" />
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase">Arızalı Hücreler</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{hucreler.length}</p>
            </div>
            <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Modül Sekmeleri */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-4 pt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {[
                { id: "crm", label: `CRM Süreçleri (${crmler.length})` },
                { id: "aydinlatma", label: `Bekleyen Aydınlatmalar (${aydinlatmalar.length})` },
                { id: "hucreler", label: `Arızalı Hücreler (${hucreler.length})` },
                ...(kullanici.rol === "admin"
                  ? [{ id: "admin", label: `Kullanıcı & Yetkiler (${adminUsers.length})` }]
                  : []),
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setAktifSekme(tab.id as "crm" | "aydinlatma" | "hucreler" | "admin")}
                  className={`px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition flex items-center gap-1.5 ${
                    aktifSekme === tab.id
                      ? "border-slate-900 text-slate-900 bg-slate-50"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {tab.id === "admin" && <Shield className="w-4 h-4 text-amber-600" />}
                  {tab.label}
                </button>
              ))}
            </div>

            {(aktifSekme === "admin" ? kullanici.rol === "admin" : duzenlemeYetkili) && (
              <button
                onClick={() => {
                  setFormData({
                    ilce_id: kullanici.sorumlu_ilce_id
                      ? String(kullanici.sorumlu_ilce_id)
                      : ilceler[0]?.id
                      ? String(ilceler[0].id)
                      : "",
                    surec: SUREC_SECENEKLERI[0],
                    rol: "operator",
                    sorumlu_ilce_id: "",
                  });
                  setFormHata(null);
                  setModalAcik(true);
                }}
                className="mb-2 inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-3.5 py-2 rounded-lg transition"
              >
                {aktifSekme === "admin" ? <UserPlus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {aktifSekme === "admin" ? "Yeni Kullanıcı Ekle" : "Yeni Kayıt Ekle"}
              </button>
            )}
          </div>

          {aktifSekme !== "admin" && (
            <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={arama}
                  onChange={(e) => setArama(e.target.value)}
                  placeholder="Talep no, iş emri, mahalle veya trafo ara..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              {!kullanici.sorumlu_ilce_id && (
                <select
                  value={ilceFiltre}
                  onChange={(e) => setIlceFiltre(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="TÜMÜ">Tüm İlçeler</option>
                  {ilceler.map((i) => (
                    <option key={i.id} value={i.ad}>
                      {i.ad}
                    </option>
                  ))}
                </select>
              )}
              {aktifSekme === "crm" && (
                <select
                  value={surecFiltre}
                  onChange={(e) => setSurecFiltre(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="TÜMÜ">Tüm Süreçler</option>
                  {SUREC_SECENEKLERI.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="overflow-x-auto">
            {aktifSekme === "crm" && (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Talep No</th>
                    <th className="px-4 py-3">İlçe</th>
                    <th className="px-4 py-3">Mahalle</th>
                    <th className="px-4 py-3">Trafo / Tesis</th>
                    <th className="px-4 py-3">Tarih</th>
                    <th className="px-4 py-3">Süreç</th>
                    <th className="px-4 py-3">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtreliCrm.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold bg-amber-100/70 text-slate-900 whitespace-nowrap">
                        {r.talep_no}
                      </td>
                      <td className="px-4 py-2.5 font-medium">{r.ilce}</td>
                      <td className="px-4 py-2.5 text-slate-600">{r.mahalle || "-"}</td>
                      <td className="px-4 py-2.5 text-slate-700">{r.trafo_adi || "-"}</td>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{r.talep_tarihi || "-"}</td>
                      <td className="px-4 py-2.5">
                        <select
                          disabled={!duzenlemeYetkili}
                          value={r.surec}
                          onChange={(e) => guncelle("/api/crm", { id: r.id, surec: e.target.value })}
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1 disabled:opacity-60"
                        >
                          {SUREC_SECENEKLERI.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          disabled={!duzenlemeYetkili}
                          value={r.durum}
                          onChange={(e) => guncelle("/api/crm", { id: r.id, durum: e.target.value })}
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1 disabled:opacity-60"
                        >
                          {CRM_DURUMLAR.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {aktifSekme === "aydinlatma" && (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">İş Emri No</th>
                    <th className="px-4 py-3">İlçe</th>
                    <th className="px-4 py-3">Mahalle / Köy</th>
                    <th className="px-4 py-3">Bekleme (Gün)</th>
                    <th className="px-4 py-3">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtreliAydinlatma.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold">{r.is_emri_no}</td>
                      <td className="px-4 py-2.5 font-medium">{r.ilce}</td>
                      <td className="px-4 py-2.5 text-slate-600">{r.adres || "-"}</td>
                      <td className="px-4 py-2.5 font-semibold text-amber-700">
                        {Number(r.bekleme_suresi_gun).toLocaleString("tr-TR")}
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          disabled={!duzenlemeYetkili}
                          value={r.durum}
                          onChange={(e) => guncelle("/api/aydinlatma", { id: r.id, durum: e.target.value })}
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1 disabled:opacity-60"
                        >
                          {AYDINLATMA_DURUMLAR.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {aktifSekme === "hucreler" && (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Sıra No</th>
                    <th className="px-4 py-3">İlçe</th>
                    <th className="px-4 py-3">Trafo ID</th>
                    <th className="px-4 py-3">Trafo Adı</th>
                    <th className="px-4 py-3">Hücre Tipi</th>
                    <th className="px-4 py-3">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtreliHucreler.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">{r.sira_no ?? r.id}</td>
                      <td className="px-4 py-2.5 font-medium">{r.ilce}</td>
                      <td className="px-4 py-2.5 font-semibold">{r.trafo_id}</td>
                      <td className="px-4 py-2.5">{r.trafo_adi}</td>
                      <td className="px-4 py-2.5">{r.hucre_tipi}</td>
                      <td className="px-4 py-2.5">
                        <select
                          disabled={!duzenlemeYetkili}
                          value={r.durum}
                          onChange={(e) => guncelle("/api/hucreler", { id: r.id, durum: e.target.value })}
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1 disabled:opacity-60"
                        >
                          {HUCRE_DURUMLAR.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                  {filtreliHucreler.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Henüz arızalı hücre kaydı yok.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {aktifSekme === "admin" && kullanici.rol === "admin" && (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Ad Soyad</th>
                    <th className="px-4 py-3">E-posta</th>
                    <th className="px-4 py-3">Rol</th>
                    <th className="px-4 py-3">Sorumlu İlçe</th>
                    <th className="px-4 py-3">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {adminUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold flex items-center gap-2">
                        <Users className="w-4 h-4 text-slate-400" /> {u.ad_soyad}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{u.eposta}</td>
                      <td className="px-4 py-2.5">
                        <select
                          value={u.rol}
                          onChange={(e) =>
                            guncelle("/api/admin/kullanicilar", {
                              id: u.id,
                              rol: e.target.value,
                              sorumlu_ilce_id: u.sorumlu_ilce_id ?? "",
                            })
                          }
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1"
                        >
                          <option value="admin">Admin (Tam Yetki)</option>
                          <option value="operator">Operatör (Okuma + Yazma)</option>
                          <option value="izleyici">İzleyici (Sadece Okuma)</option>
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          value={u.sorumlu_ilce_id ?? ""}
                          onChange={(e) =>
                            guncelle("/api/admin/kullanicilar", {
                              id: u.id,
                              sorumlu_ilce_id: e.target.value,
                            })
                          }
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1"
                        >
                          <option value="">Tüm İlçeler</option>
                          {ilceler.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.ad}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          onClick={() =>
                            guncelle("/api/admin/kullanicilar", {
                              id: u.id,
                              aktif: !u.aktif,
                              sorumlu_ilce_id: u.sorumlu_ilce_id ?? "",
                            })
                          }
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                            u.aktif
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {u.aktif ? "Aktif" : "Pasif"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>

      {/* Yeni Kayıt / Yeni Kullanıcı Modal */}
      {modalAcik && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              {aktifSekme === "admin"
                ? "Yeni Kullanıcı Tanımla"
                : aktifSekme === "crm"
                ? "Yeni CRM Süreci Ekle"
                : aktifSekme === "aydinlatma"
                ? "Yeni Bekleyen Aydınlatma Ekle"
                : "Yeni Arızalı Hücre Ekle"}
            </h2>
            {formHata && <div className="text-xs text-red-700 bg-red-50 p-2.5 rounded-lg">{formHata}</div>}
            <form onSubmit={yeniKayitGonder} className="space-y-3 text-sm">
              {aktifSekme === "admin" ? (
                <>
                  <input
                    required
                    placeholder="Ad Soyad"
                    value={formData.ad_soyad || ""}
                    onChange={(e) => setFormData({ ...formData, ad_soyad: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                  <input
                    required
                    type="email"
                    placeholder="E-posta"
                    value={formData.eposta || ""}
                    onChange={(e) => setFormData({ ...formData, eposta: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                  <input
                    required
                    type="password"
                    minLength={6}
                    placeholder="Geçici Şifre (en az 6 karakter)"
                    value={formData.sifre || ""}
                    onChange={(e) => setFormData({ ...formData, sifre: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                  <select
                    value={formData.rol || "operator"}
                    onChange={(e) => setFormData({ ...formData, rol: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    <option value="operator">Operatör (Okuma + Yazma)</option>
                    <option value="izleyici">İzleyici (Sadece Okuma)</option>
                    <option value="admin">Admin (Tam Yetki)</option>
                  </select>
                  <select
                    value={formData.sorumlu_ilce_id || ""}
                    onChange={(e) => setFormData({ ...formData, sorumlu_ilce_id: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    <option value="">Tüm İlçeler</option>
                    {ilceler.map((i) => (
                      <option key={i.id} value={i.id}>
                        Sadece {i.ad}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  {!kullanici.sorumlu_ilce_id && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">İlçe</label>
                      <select
                        required
                        value={formData.ilce_id || ""}
                        onChange={(e) => setFormData({ ...formData, ilce_id: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      >
                        {ilceler.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.ad}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {aktifSekme === "crm" && (
                    <>
                      <input
                        required
                        placeholder="Talep No (örn: 19800999)"
                        value={formData.talep_no || ""}
                        onChange={(e) => setFormData({ ...formData, talep_no: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                      <input
                        placeholder="Mahalle"
                        value={formData.mahalle || ""}
                        onChange={(e) => setFormData({ ...formData, mahalle: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                      <input
                        placeholder="Trafo / Tesis"
                        value={formData.trafo_adi || ""}
                        onChange={(e) => setFormData({ ...formData, trafo_adi: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                      <input
                        type="date"
                        value={formData.talep_tarihi || ""}
                        onChange={(e) => setFormData({ ...formData, talep_tarihi: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                      <select
                        value={formData.surec || SUREC_SECENEKLERI[0]}
                        onChange={(e) => setFormData({ ...formData, surec: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      >
                        {SUREC_SECENEKLERI.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </>
                  )}

                  {aktifSekme === "aydinlatma" && (
                    <>
                      <input
                        required
                        placeholder="İş Emri No"
                        value={formData.is_emri_no || ""}
                        onChange={(e) => setFormData({ ...formData, is_emri_no: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                      <input
                        placeholder="Mahalle / Köy"
                        value={formData.adres || ""}
                        onChange={(e) => setFormData({ ...formData, adres: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Bekleme Süresi (Gün)"
                        value={formData.bekleme_suresi_gun || ""}
                        onChange={(e) => setFormData({ ...formData, bekleme_suresi_gun: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                    </>
                  )}

                  {aktifSekme === "hucreler" && (
                    <>
                      <input
                        required
                        placeholder="Trafo ID"
                        value={formData.trafo_id || ""}
                        onChange={(e) => setFormData({ ...formData, trafo_id: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                      <input
                        required
                        placeholder="Trafo Adı"
                        value={formData.trafo_adi || ""}
                        onChange={(e) => setFormData({ ...formData, trafo_adi: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                      <input
                        required
                        placeholder="Hücre Tipi"
                        value={formData.hucre_tipi || ""}
                        onChange={(e) => setFormData({ ...formData, hucre_tipi: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2"
                      />
                    </>
                  )}
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAcik(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={kaydediliyor}
                  className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  {kaydediliyor ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
