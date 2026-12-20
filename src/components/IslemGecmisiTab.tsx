"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, Search } from "lucide-react";
import { exportRowsToXlsx } from "@/lib/excelExport";

type LogRow = {
  id: number;
  modul_kodu: string;
  kayit_id: number;
  kullanici_ad?: string | null;
  kullanici_eposta?: string | null;
  islem_turu: string;
  yeni_deger?: Record<string, unknown> | null;
  olusturma_tarihi?: string;
  created_at?: string;
  tarih?: string;
};

const MODUL_ETIKET: Record<string, string> = {
  crm_surecleri: "CRM SÜREÇLERİ",
  bekleyen_aydinlatmalar: "BEKLEYEN AYDINLATMALAR",
  arizali_hucreler: "ARIZALI HÜCRELER",
};

function getIslemEtiket(l: LogRow): string {
  const kaynak = String(l.yeni_deger?.kaynak || "").toUpperCase();
  if (kaynak === "EXCEL_YÜKLEME" || kaynak === "EXCEL_YUKLEME") return "EXCEL YÜKLEME";
  if (kaynak === "GERİ_YÜKLEME" || kaynak === "GERI_YUKLEME") return "GERİ YÜKLEME";
  if (kaynak === "EXCEL_YENILEME") return "EXCEL YENİLEME";
  if (kaynak === "MODUL_SILME") return "MODÜL SİLME";
  if (kaynak === "WEBHOOK") return "OTOMATİK AKTARIM";
  if (kaynak === "WEBHOOK_SILME") return "OTOMATİK SİLME";
  if (kaynak === "TOPLU_SİLME" || kaynak === "TOPLU_SILME") return "TOPLU SİLME";
  return l.islem_turu;
}

function islemRozetRenk(etiket: string): string {
  const t = etiket.toUpperCase();
  if (t.includes("SİLME") || t.includes("YENİLEME")) return "bg-rose-100 text-rose-800 border-rose-200";
  if (t.includes("GERİ")) return "bg-violet-100 text-violet-800 border-violet-200";
  if (t.includes("EXCEL")) return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (t.includes("OTOMATİK")) return "bg-indigo-100 text-indigo-800 border-indigo-200";
  if (t.includes("EKLEME")) return "bg-sky-100 text-sky-800 border-sky-200";
  return "bg-amber-100 text-amber-800 border-amber-200";
}

function formatTarih(r: LogRow): string {
  const raw = r.olusturma_tarihi || r.created_at || r.tarih;
  if (!raw) return "-";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDetay(val: Record<string, unknown> | null | undefined): string {
  if (!val || typeof val !== "object") return "-";
  const entries = Object.entries(val).filter(
    ([k, v]) => v !== null && v !== undefined && v !== "" && k !== "id" && k !== "ids"
  );
  if (entries.length === 0) return "-";
  return entries
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" • ");
}

export default function IslemGecmisiTab() {
  const [loglar, setLoglar] = useState<LogRow[]>([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [arama, setArama] = useState("");
  const [modulFiltre, setModulFiltre] = useState("TÜMÜ");
  const [islemFiltre, setIslemFiltre] = useState("TÜMÜ");

  async function yukle() {
    setYukleniyor(true);
    setHata(null);
    try {
      const res = await fetch("/api/admin/loglar", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Loglar alınamadı.");
      setLoglar(json.rows || []);
    } catch (err: unknown) {
      setHata(err instanceof Error ? err.message : "Hata oluştu.");
    } finally {
      setYukleniyor(false);
    }
  }

  useEffect(() => {
    yukle();
  }, []);

  const moduller = useMemo(
    () => Array.from(new Set(loglar.map((l) => l.modul_kodu).filter(Boolean))),
    [loglar]
  );

  const islemTurleri = useMemo(
    () => Array.from(new Set(loglar.map((l) => getIslemEtiket(l)).filter(Boolean))).sort((a, b) => a.localeCompare(b, "tr-TR")),
    [loglar]
  );

  const filtreli = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase("tr-TR");
    return loglar.filter((l) => {
      if (modulFiltre !== "TÜMÜ" && l.modul_kodu !== modulFiltre) return false;
      const etiket = getIslemEtiket(l);
      if (islemFiltre !== "TÜMÜ" && etiket !== islemFiltre) return false;
      if (!q) return true;
      return (
        (l.kullanici_ad || "").toLocaleLowerCase("tr-TR").includes(q) ||
        (l.kullanici_eposta || "").toLocaleLowerCase("tr-TR").includes(q) ||
        l.modul_kodu.toLocaleLowerCase("tr-TR").includes(q) ||
        etiket.toLocaleLowerCase("tr-TR").includes(q) ||
        l.islem_turu.toLocaleLowerCase("tr-TR").includes(q) ||
        formatDetay(l.yeni_deger).toLocaleLowerCase("tr-TR").includes(q)
      );
    });
  }, [loglar, arama, modulFiltre, islemFiltre]);

  function excelIndir() {
    if (filtreli.length === 0) return;
    const tarihDamga = new Date().toISOString().slice(0, 10);
    const headers = ["Tarih / Saat", "Kullanıcı", "E-posta", "Modül", "İşlem", "Kayıt ID", "Detay"];
    const rows = filtreli.map((l) => [
      formatTarih(l),
      l.kullanici_ad || "Sistem / Silinmiş",
      l.kullanici_eposta || "",
      MODUL_ETIKET[l.modul_kodu] || l.modul_kodu.toUpperCase(),
      getIslemEtiket(l),
      l.kayit_id || "",
      formatDetay(l.yeni_deger),
    ]);
    exportRowsToXlsx(`Islem_Gecmisi_${tarihDamga}.xlsx`, headers, rows, {
      title: "SİSTEM İŞLETME PORTALI — İŞLEM GEÇMİŞİ",
      subtitle: `Tarih: ${tarihDamga} • Kayıt Sayısı: ${rows.length} • Modül: ${modulFiltre} • İşlem: ${islemFiltre}`,
      theme: "navy",
      sheetName: "İşlem Geçmişi",
      summaryRow: ["TOPLAM", `${rows.length} İşlem`, "", "", "", "", ""],
    });
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Kullanıcı, işlem veya detay ara..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={modulFiltre}
            onChange={(e) => setModulFiltre(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="TÜMÜ">Tüm Modüller</option>
            {moduller.map((m) => (
              <option key={m} value={m}>
                {MODUL_ETIKET[m] || m.toUpperCase()}
              </option>
            ))}
          </select>
          <select
            value={islemFiltre}
            onChange={(e) => setIslemFiltre(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="TÜMÜ">Tüm İşlemler</option>
            {islemTurleri.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <span className="inline-flex items-center px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg">
            {filtreli.length} kayıt
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={excelIndir}
            disabled={filtreli.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Excel&apos;e İndir
          </button>
          <button
            type="button"
            onClick={yukle}
            disabled={yukleniyor}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${yukleniyor ? "animate-spin" : ""}`} />
            Yenile
          </button>
        </div>
      </div>

      {hata && <div className="p-3 text-xs text-rose-700 bg-rose-50">{hata}</div>}

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-100 text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Tarih / Saat</th>
              <th className="px-4 py-3">Kullanıcı</th>
              <th className="px-4 py-3">Modül</th>
              <th className="px-4 py-3">İşlem</th>
              <th className="px-4 py-3">Kayıt ID</th>
              <th className="px-4 py-3">Detay</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtreli.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{formatTarih(l)}</td>
                <td className="px-4 py-2.5">
                  <div className="font-semibold text-slate-800">{l.kullanici_ad || "Sistem / Silinmiş"}</div>
                  {l.kullanici_eposta && <div className="text-[11px] text-slate-400">{l.kullanici_eposta}</div>}
                </td>
                <td className="px-4 py-2.5 font-medium text-slate-700">
                  {MODUL_ETIKET[l.modul_kodu] || l.modul_kodu.toUpperCase()}
                </td>
                <td className="px-4 py-2.5">
                  <span className={`px-2 py-0.5 rounded-full border font-semibold text-[11px] ${islemRozetRenk(getIslemEtiket(l))}`}>
                    {getIslemEtiket(l)}
                  </span>
                </td>
                <td className="px-4 py-2.5 font-mono text-slate-500">{l.kayit_id || "-"}</td>
                <td className="px-4 py-2.5 text-slate-600 max-w-md truncate" title={formatDetay(l.yeni_deger)}>
                  {formatDetay(l.yeni_deger)}
                </td>
              </tr>
            ))}
            {filtreli.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  {yukleniyor ? "Yükleniyor..." : "Kayıtlı işlem geçmişi bulunamadı."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
