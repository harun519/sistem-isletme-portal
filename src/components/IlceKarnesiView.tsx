"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Download,
  Layers,
  Lightbulb,
  MapPin,
  Video,
} from "lucide-react";
import { exportRowsToXlsx } from "@/lib/excelExport";

type Ilce = { id: number; ad: string };
type CrmLite = {
  id: number;
  ilce: string;
  talep_no: string;
  mahalle?: string | null;
  trafo_adi?: string | null;
  talep_tarihi?: string | null;
  surec: string;
  durum: string;
};
type AydLite = {
  id: number;
  ilce: string;
  is_emri_no: string;
  adres?: string | null;
  bekleme_suresi_gun: number | string;
  durum: string;
};
type HucreLite = {
  id: number;
  sira_no?: number | null;
  ilce: string;
  trafo_id: string;
  trafo_adi: string;
  hucre_tipi: string;
  durum: string;
};
type DinamikModul = { modul_kodu: string; ad: string; aciklama?: string | null };
type GtBusiness = {
  name: string;
  ok: number;
  nok: number;
  suitable: number;
  unsuitable: number;
};
type GtHaftaLite = {
  week_id: string;
  etiket: string;
  tarih_araligi?: string | null;
  hedef_eslesme?: number;
  hedef_uygunluk?: number;
  payload?: { businesses?: GtBusiness[] };
};
type DinamikSayimRow = {
  ilce_id: number | null;
  ilce_ad: string | null;
  modul_kodu: string;
  adet: number;
};

interface Props {
  ilceler: Ilce[];
  sorumluIlceAd?: string | null;
  crmler: CrmLite[];
  aydinlatmalar: AydLite[];
  hucreler: HucreLite[];
  dinamikModuller: DinamikModul[];
  goruntuluTeyitler: GtHaftaLite[];
  focusedIlce?: string;
  onModuleOpen: (view: string, ilceAd: string) => void;
}

function norm(s: string | null | undefined): string {
  return String(s || "").trim().toLocaleUpperCase("tr-TR");
}

function fmtPct(val: number): string {
  return `%${val.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function IlceKarnesiView({
  ilceler,
  sorumluIlceAd,
  crmler,
  aydinlatmalar,
  hucreler,
  dinamikModuller,
  goruntuluTeyitler,
  focusedIlce,
  onModuleOpen,
}: Props) {
  const gorunurIlceler = useMemo(() => {
    if (sorumluIlceAd) {
      const match = ilceler.filter((i) => norm(i.ad) === norm(sorumluIlceAd));
      if (match.length > 0) return match;
      return [{ id: 0, ad: sorumluIlceAd }];
    }
    return ilceler;
  }, [ilceler, sorumluIlceAd]);

  const [seciliIlceAd, setSeciliIlceAd] = useState<string>(
    sorumluIlceAd || ilceler[0]?.ad || ""
  );
  const [dinamikSayimlar, setDinamikSayimlar] = useState<DinamikSayimRow[]>([]);

  useEffect(() => {
    if (focusedIlce && focusedIlce !== "TÜMÜ") {
      const eslesen = gorunurIlceler.find((i) => norm(i.ad) === norm(focusedIlce));
      if (eslesen) {
        setSeciliIlceAd(eslesen.ad);
        return;
      }
    }
    if (!seciliIlceAd && gorunurIlceler[0]?.ad) {
      setSeciliIlceAd(gorunurIlceler[0].ad);
    }
  }, [gorunurIlceler, seciliIlceAd, focusedIlce]);

  useEffect(() => {
    let aktif = true;
    fetch("/api/ilce-karnesi")
      .then((r) => (r.ok ? r.json() : { dinamikSayimlar: [] }))
      .then((d) => {
        if (aktif && Array.isArray(d.dinamikSayimlar)) {
          setDinamikSayimlar(d.dinamikSayimlar);
        }
      })
      .catch(() => {});
    return () => {
      aktif = false;
    };
  }, []);

  const hedefNorm = norm(seciliIlceAd);

  const ilceCrm = useMemo(
    () => crmler.filter((r) => norm(r.ilce) === hedefNorm),
    [crmler, hedefNorm]
  );
  const ilceAyd = useMemo(
    () =>
      [...aydinlatmalar.filter((r) => norm(r.ilce) === hedefNorm)].sort(
        (a, b) => Number(b.bekleme_suresi_gun || 0) - Number(a.bekleme_suresi_gun || 0)
      ),
    [aydinlatmalar, hedefNorm]
  );
  const ilceHuc = useMemo(
    () => hucreler.filter((r) => norm(r.ilce) === hedefNorm),
    [hucreler, hedefNorm]
  );

  const sonGtHafta = goruntuluTeyitler[0] || null;
  const gtBirim = useMemo(() => {
    const list = sonGtHafta?.payload?.businesses || [];
    return list.find((b) => norm(b.name) === hedefNorm) || null;
  }, [sonGtHafta, hedefNorm]);

  const gtToplam = gtBirim ? gtBirim.ok + gtBirim.nok : 0;
  const gtEslesme = gtToplam > 0 && gtBirim ? Math.round((gtBirim.ok / gtToplam) * 10000) / 100 : 0;
  const gtUygunluk =
    gtToplam > 0 && gtBirim ? Math.round((gtBirim.suitable / gtToplam) * 10000) / 100 : 0;
  const hedefE = Number(sonGtHafta?.hedef_eslesme ?? 90);
  const hedefU = Number(sonGtHafta?.hedef_uygunluk ?? 90);

  const maxBekleme = useMemo(
    () =>
      ilceAyd.reduce((mx, r) => Math.max(mx, Number(r.bekleme_suresi_gun || 0)), 0),
    [ilceAyd]
  );

  const ilceDinamikKartlar = useMemo(() => {
    return dinamikModuller.map((m) => {
      const sayim = dinamikSayimlar.find(
        (s) => s.modul_kodu === m.modul_kodu && norm(s.ilce_ad) === hedefNorm
      );
      return { ...m, adet: Number(sayim?.adet || 0) };
    });
  }, [dinamikModuller, dinamikSayimlar, hedefNorm]);

  function karnesiniIndir() {
    const tarihDamga = new Date().toISOString().slice(0, 10);
    const headers = ["Modül", "Metrik", "Değer"];
    const rows: (string | number)[][] = [
      ["GENEL", "İlçe", seciliIlceAd],
      ["CRM SÜREÇLERİ", "Toplam Kayıt", ilceCrm.length],
      ["BEKLEYEN AYDINLATMALAR", "Toplam İş Emri", ilceAyd.length],
      ["BEKLEYEN AYDINLATMALAR", "En Yüksek Bekleme (Gün)", maxBekleme],
      ["ARIZALI HÜCRELER", "Toplam Kayıt", ilceHuc.length],
      ["GÖRÜNTÜLÜ TEYİT", "Son Hafta", sonGtHafta?.etiket || "-"],
      ["GÖRÜNTÜLÜ TEYİT", "Toplam", gtToplam],
      ["GÖRÜNTÜLÜ TEYİT", "OK", gtBirim?.ok ?? 0],
      ["GÖRÜNTÜLÜ TEYİT", "NOK", gtBirim?.nok ?? 0],
      ["GÖRÜNTÜLÜ TEYİT", "Eşleşme %", gtToplam > 0 ? fmtPct(gtEslesme) : "-"],
      ["GÖRÜNTÜLÜ TEYİT", "Uygun", gtBirim?.suitable ?? 0],
      ["GÖRÜNTÜLÜ TEYİT", "Uygunsuz", gtBirim?.unsuitable ?? 0],
      ["GÖRÜNTÜLÜ TEYİT", "Uygunluk %", gtToplam > 0 ? fmtPct(gtUygunluk) : "-"],
      ...ilceDinamikKartlar.map((d) => [d.ad, "Toplam Kayıt", d.adet]),
    ];
    exportRowsToXlsx(
      `Ilce_Karnesi_${seciliIlceAd.replace(/\s+/g, "_")}_${tarihDamga}.xlsx`,
      headers,
      rows,
      {
        title: `İLÇE KARNESİ — ${seciliIlceAd}`,
        subtitle: `Balıkesir Sistem İşletme Portalı • Tüm modüller tek ekranda özet rapor`,
        theme: "navy",
        sheetName: seciliIlceAd.slice(0, 31),
      }
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-500" />
            İlçe Karnesi — {seciliIlceAd}
          </h2>
          <p className="text-sm text-slate-500">
            Seçili ilçenin tüm modüllerdeki açık işleri ve performans özeti tek ekranda
          </p>
        </div>
        <button
          type="button"
          onClick={karnesiniIndir}
          className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-medium px-3.5 py-2.5 rounded-xl"
        >
          <Download className="w-4 h-4" /> Karneyi Excel&apos;e İndir
        </button>
      </div>

      {gorunurIlceler.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {gorunurIlceler.map((i) => {
            const aktif = norm(i.ad) === hedefNorm;
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => setSeciliIlceAd(i.ad)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                  aktif
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-white border border-slate-200 text-slate-700 hover:border-slate-400"
                }`}
              >
                {i.ad}
              </button>
            );
          })}
        </div>
      )}

      {/* Üst KPI Kartları */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onModuleOpen("crm", seciliIlceAd)}
          className="text-left bg-white border border-slate-200 border-t-4 border-t-sky-500 rounded-2xl p-4 shadow-sm hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase">CRM Süreçleri</span>
            <Activity className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 mt-2">{ilceCrm.length}</p>
          <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>Detaya git</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onModuleOpen("aydinlatma", seciliIlceAd)}
          className="text-left bg-white border border-slate-200 border-t-4 border-t-amber-500 rounded-2xl p-4 shadow-sm hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase">Bekleyen Aydınlatma</span>
            <Lightbulb className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 mt-2">{ilceAyd.length}</p>
          <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>En yüksek: {maxBekleme} gün</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onModuleOpen("hucreler", seciliIlceAd)}
          className="text-left bg-white border border-slate-200 border-t-4 border-t-rose-500 rounded-2xl p-4 shadow-sm hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase">Arızalı Hücreler</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 mt-2">{ilceHuc.length}</p>
          <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>Detaya git</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onModuleOpen("goruntulu_teyit", seciliIlceAd)}
          className="text-left bg-white border border-slate-200 border-t-4 border-t-violet-500 rounded-2xl p-4 shadow-sm hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase">Görüntülü Teyit</span>
            <Video className="w-4 h-4 text-violet-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 mt-2">
            {gtToplam > 0 ? fmtPct(gtUygunluk) : "-"}
          </p>
          <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>{gtToplam > 0 ? `Eşleşme: ${fmtPct(gtEslesme)}` : "Veri yok"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </p>
        </button>
      </div>

      {/* Görüntülü Teyit Detay Şeridi */}
      {gtBirim && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Görüntülü Teyit — {sonGtHafta?.etiket}
            </h3>
            <span className="text-xs text-slate-500">Hedef Eşleşme: %{hedefE} • Hedef Uygunluk: %{hedefU}</span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-center">
            <div className="bg-slate-50 rounded-xl p-2.5">
              <p className="text-[11px] font-semibold text-slate-500">TOPLAM</p>
              <p className="text-lg font-bold text-slate-900">{gtToplam}</p>
            </div>
            <div className="bg-emerald-50 rounded-xl p-2.5">
              <p className="text-[11px] font-semibold text-emerald-700">OK</p>
              <p className="text-lg font-bold text-emerald-800">{gtBirim.ok}</p>
            </div>
            <div className="bg-rose-50 rounded-xl p-2.5">
              <p className="text-[11px] font-semibold text-rose-700">NOK</p>
              <p className="text-lg font-bold text-rose-800">{gtBirim.nok}</p>
            </div>
            <div className={`${gtEslesme >= hedefE ? "bg-emerald-50" : "bg-rose-50"} rounded-xl p-2.5`}>
              <p className="text-[11px] font-semibold text-slate-600">EŞLEŞME %</p>
              <p className={`text-lg font-bold ${gtEslesme >= hedefE ? "text-emerald-800" : "text-rose-800"}`}>
                {fmtPct(gtEslesme)}
              </p>
            </div>
            <div className="bg-emerald-50 rounded-xl p-2.5">
              <p className="text-[11px] font-semibold text-emerald-700">UYGUN</p>
              <p className="text-lg font-bold text-emerald-800">{gtBirim.suitable}</p>
            </div>
            <div className={`${gtUygunluk >= hedefU ? "bg-emerald-50" : "bg-amber-50"} rounded-xl p-2.5`}>
              <p className="text-[11px] font-semibold text-slate-600">UYGUNLUK %</p>
              <p className={`text-lg font-bold ${gtUygunluk >= hedefU ? "text-emerald-800" : "text-amber-800"}`}>
                {fmtPct(gtUygunluk)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Özel / Dinamik Modüller */}
      {ilceDinamikKartlar.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">Özel Modüller ({seciliIlceAd})</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {ilceDinamikKartlar.map((m) => (
              <button
                key={m.modul_kodu}
                type="button"
                onClick={() => onModuleOpen(m.modul_kodu, seciliIlceAd)}
                className="text-left bg-white border border-slate-200 rounded-xl p-3.5 hover:border-slate-400 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 truncate">{m.ad}</span>
                  <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
                <p className="text-2xl font-extrabold text-slate-900 mt-2">{m.adet}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Son Kayıtlar Önizleme */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 uppercase">CRM Süreçleri (İlk 5)</h3>
            <button onClick={() => onModuleOpen("crm", seciliIlceAd)} className="text-xs font-semibold text-sky-700 hover:underline">
              Tümü →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {ilceCrm.slice(0, 5).map((r) => (
              <div key={r.id} className="px-4 py-2.5 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{r.talep_no} • {r.mahalle || r.trafo_adi || "-"}</p>
                  <p className="text-[11px] text-slate-500 truncate">{r.surec}</p>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                  {r.durum}
                </span>
              </div>
            ))}
            {ilceCrm.length === 0 && <p className="p-4 text-xs text-slate-400 text-center">Kayıt yok.</p>}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 uppercase">Bekleyen Aydınlatma (En Uzun 5)</h3>
            <button onClick={() => onModuleOpen("aydinlatma", seciliIlceAd)} className="text-xs font-semibold text-amber-700 hover:underline">
              Tümü →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {ilceAyd.slice(0, 5).map((r) => (
              <div key={r.id} className="px-4 py-2.5 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{r.is_emri_no}</p>
                  <p className="text-[11px] text-slate-500 truncate">{r.adres || "-"}</p>
                </div>
                <span className="text-[11px] font-bold text-amber-700 shrink-0">
                  {Number(r.bekleme_suresi_gun || 0)} gün
                </span>
              </div>
            ))}
            {ilceAyd.length === 0 && <p className="p-4 text-xs text-slate-400 text-center">Kayıt yok.</p>}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 uppercase">Arızalı Hücreler (İlk 5)</h3>
            <button onClick={() => onModuleOpen("hucreler", seciliIlceAd)} className="text-xs font-semibold text-rose-700 hover:underline">
              Tümü →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {ilceHuc.slice(0, 5).map((r) => (
              <div key={r.id} className="px-4 py-2.5 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{r.trafo_adi}</p>
                  <p className="text-[11px] text-slate-500 truncate">{r.hucre_tipi}</p>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 shrink-0">
                  {r.durum}
                </span>
              </div>
            ))}
            {ilceHuc.length === 0 && <p className="p-4 text-xs text-slate-400 text-center">Kayıt yok.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
