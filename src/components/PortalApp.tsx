"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Database,
  Lightbulb,
  Plus,
  RefreshCw,
  Search,
  Zap,
} from "lucide-react";

type Ilce = { id: number; ad: string };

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
  const [aktifSekme, setAktifSekme] = useState<"crm" | "aydinlatma" | "hucreler">("crm");
  const [ilceler, setIlceler] = useState<Ilce[]>([]);
  const [aydinlatmalar, setAydinlatmalar] = useState<AydinlatmaRow[]>([]);
  const [hucreler, setHucreler] = useState<HucreRow[]>([]);
  const [crmler, setCrmler] = useState<CrmRow[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState<string | null>(null);

  const [arama, setArama] = useState("");
  const [ilceFiltre, setIlceFiltre] = useState("TÜMÜ");
  const [surecFiltre, setSurecFiltre] = useState("TÜMÜ");

  const [modalAcik, setModalAcik] = useState(false);
  const [formHata, setFormHata] = useState<string | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);

  // Form states
  const [formData, setFormData] = useState<Record<string, string>>({});

  async function verileriYukle() {
    setYukleniyor(true);
    setHata(null);
    try {
      const [ilceRes, aydRes, hucRes, crmRes] = await Promise.all([
        fetch("/api/ilceler"),
        fetch("/api/aydinlatma"),
        fetch("/api/hucreler"),
        fetch("/api/crm"),
      ]);
      if (!ilceRes.ok || !aydRes.ok || !hucRes.ok || !crmRes.ok) {
        throw new Error("Veritabanı bağlantısı kurulamadı. DATABASE_URL ayarını kontrol edin.");
      }
      const [ilceJson, aydJson, hucJson, crmJson] = await Promise.all([
        ilceRes.json(),
        aydRes.json(),
        hucRes.json(),
        crmRes.json(),
      ]);
      setIlceler(ilceJson.ilceler || []);
      setAydinlatmalar(aydJson.rows || []);
      setHucreler(hucJson.rows || []);
      setCrmler(crmJson.rows || []);
    } catch (e: unknown) {
      setHata(e instanceof Error ? e.message : "Beklenmeyen bir hata oluştu.");
    } finally {
      setYukleniyor(false);
    }
  }

  useEffect(() => {
    verileriYukle();
  }, []);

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
      if (!res.ok) throw new Error("Güncelleme başarısız");
      await verileriYukle();
    } catch {
      alert("Kayıt güncellenirken hata oluştu.");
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
        : "/api/hucreler";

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
      await verileriYukle();
    } catch (err: unknown) {
      setFormHata(err instanceof Error ? err.message : "Hata oluştu.");
    } finally {
      setKaydediliyor(false);
    }
  }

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
              <p className="text-xs text-slate-400">Neon PostgreSQL • Çoklu Kullanıcı Operasyon Merkezi</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-full">
              <Database className="w-3.5 h-3.5" /> Canlı Bağlantı
            </span>
            <button
              onClick={verileriYukle}
              className="inline-flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${yukleniyor ? "animate-spin" : ""}`} /> Yenile
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {hata && (
          <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-sm">
            <strong>Bağlantı Uyarısı:</strong> {hata}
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

        {/* Modül Sekmeleri + Araç Çubuğu */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-4 pt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1">
              {[
                { id: "crm", label: `CRM Süreçleri (${crmler.length})` },
                { id: "aydinlatma", label: `Bekleyen Aydınlatmalar (${aydinlatmalar.length})` },
                { id: "hucreler", label: `Arızalı Hücreler (${hucreler.length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setAktifSekme(tab.id as "crm" | "aydinlatma" | "hucreler")}
                  className={`px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition ${
                    aktifSekme === tab.id
                      ? "border-slate-900 text-slate-900 bg-slate-50"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                setFormData({ ilce_id: ilceler[0]?.id ? String(ilceler[0].id) : "", surec: SUREC_SECENEKLERI[0] });
                setFormHata(null);
                setModalAcik(true);
              }}
              className="mb-2 inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-3.5 py-2 rounded-lg transition"
            >
              <Plus className="w-4 h-4" /> Yeni Kayıt Ekle
            </button>
          </div>

          {/* Filtreler */}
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

          {/* Tablo İçeriği */}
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
                          value={r.surec}
                          onChange={(e) => guncelle("/api/crm", { id: r.id, surec: e.target.value })}
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1"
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
                          value={r.durum}
                          onChange={(e) => guncelle("/api/crm", { id: r.id, durum: e.target.value })}
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1"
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
                  {filtreliCrm.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        Kayıt bulunamadı.
                      </td>
                    </tr>
                  )}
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
                          value={r.durum}
                          onChange={(e) => guncelle("/api/aydinlatma", { id: r.id, durum: e.target.value })}
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1"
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
                          value={r.durum}
                          onChange={(e) => guncelle("/api/hucreler", { id: r.id, durum: e.target.value })}
                          className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1"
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
                        Henüz arızalı hücre kaydı yok. "Yeni Kayıt Ekle" ile ekleyebilirsiniz.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>

      {/* Yeni Kayıt Modal */}
      {modalAcik && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              {aktifSekme === "crm"
                ? "Yeni CRM Süreci Ekle"
                : aktifSekme === "aydinlatma"
                ? "Yeni Bekleyen Aydınlatma Ekle"
                : "Yeni Arızalı Hücre Ekle"}
            </h2>
            {formHata && <div className="text-xs text-red-700 bg-red-50 p-2.5 rounded-lg">{formHata}</div>}
            <form onSubmit={yeniKayitGonder} className="space-y-3 text-sm">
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
