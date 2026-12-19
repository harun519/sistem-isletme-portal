"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Download,
  Gauge,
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
    fetch("/api/ilce-karnesi", { cache: "no-store" })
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

  // SAİDİ / SAİFİ modülünü bul (3 ana karttan biri)
  const saidiModul = useMemo(() => {
    return (
      dinamikModuller.find((m) => {
        const key = norm(m.ad + " " + m.modul_kodu);
        return key.includes("SAİDİ") || key.includes("SAIDI") || key.includes("SAİFİ") || key.includes("SAIFI");
      }) || null
    );
  }, [dinamikModuller]);

  const saidiBilgi = useMemo(() => {
    if (!saidiModul) return { adet: 0, genelToplam: false };
    const ilceRows = dinamikSayimlar.filter(
      (s) => s.modul_kodu === saidiModul.modul_kodu && norm(s.ilce_ad) === hedefNorm
    );
    const ilceToplam = ilceRows.reduce((acc, s) => acc + Number(s.adet || 0), 0);
    if (ilceToplam > 0) return { adet: ilceToplam, genelToplam: false };
    const tumToplam = dinamikSayimlar
      .filter((s) => s.modul_kodu === saidiModul.modul_kodu)
      .reduce((acc, s) => acc + Number(s.adet || 0), 0);
    return { adet: tumToplam, genelToplam: tumToplam > 0 };
  }, [saidiModul, dinamikSayimlar, hedefNorm]);

  // Diğer tüm modüller (CRM, Arızalı Hücreler ve kalan dinamik modüller) — sadece veri varsa (> 0) göster
  const doluDigerModuller = useMemo(() => {
    const liste: Array<{ key: string; ad: string; adet: number; tip: "crm" | "hucreler" | "dinamik" }> = [];
    if (ilceCrm.length > 0) {
      liste.push({ key: "crm", ad: "CRM SÜREÇLERİ", adet: ilceCrm.length, tip: "crm" });
    }
    if (ilceHuc.length > 0) {
      liste.push({ key: "hucreler", ad: "ARIZALI HÜCRELER", adet: ilceHuc.length, tip: "hucreler" });
    }
    dinamikModuller.forEach((m) => {
      if (saidiModul && m.modul_kodu === saidiModul.modul_kodu) return;
      const sayim = dinamikSayimlar
        .filter((s) => s.modul_kodu === m.modul_kodu && norm(s.ilce_ad) === hedefNorm)
        .reduce((acc, s) => acc + Number(s.adet || 0), 0);
      if (sayim > 0) {
        liste.push({ key: m.modul_kodu, ad: m.ad, adet: sayim, tip: "dinamik" });
      }
    });
    return liste;
  }, [ilceCrm.length, ilceHuc.length, dinamikModuller, dinamikSayimlar, hedefNorm, saidiModul]);

  function karnesiniIndir() {
    const tarihDamga = new Date().toISOString().slice(0, 10);
    const headers = ["Modül", "Metrik", "Değer"];
    const rows: (string | number)[][] = [
      ["GENEL", "İlçe", seciliIlceAd],
      ["BEKLEYEN AYDINLATMALAR", "Toplam İş Emri", ilceAyd.length],
      ["BEKLEYEN AYDINLATMALAR", "En Yüksek Bekleme (Gün)", maxBekleme],
      ["GÖRÜNTÜLÜ TEYİT", "Son Hafta", sonGtHafta?.etiket || "-"],
      ["GÖRÜNTÜLÜ TEYİT", "Toplam", gtToplam],
      ["GÖRÜNTÜLÜ TEYİT", "OK", gtBirim?.ok ?? 0],
      ["GÖRÜNTÜLÜ TEYİT", "NOK", gtBirim?.nok ?? 0],
      ["GÖRÜNTÜLÜ TEYİT", "Eşleşme %", gtToplam > 0 ? fmtPct(gtEslesme) : "-"],
      ["GÖRÜNTÜLÜ TEYİT", "Uygun", gtBirim?.suitable ?? 0],
      ["GÖRÜNTÜLÜ TEYİT", "Uygunsuz", gtBirim?.unsuitable ?? 0],
      ["GÖRÜNTÜLÜ TEYİT", "Uygunluk %", gtToplam > 0 ? fmtPct(gtUygunluk) : "-"],
      [saidiModul?.ad || "SAİDİ, SAİFİ, ODE", saidiBilgi.genelToplam ? "Genel Toplam Kayıt" : "Toplam Kayıt", saidiBilgi.adet],
      ...doluDigerModuller.map((d) => [d.ad, "Toplam Kayıt", d.adet]),
    ];
    exportRowsToXlsx(
      `Ilce_Karnesi_${seciliIlceAd.replace(/\s+/g, "_")}_${tarihDamga}.xlsx`,
      headers,
      rows,
      {
        title: `İLÇE KARNESİ — ${seciliIlceAd}`,
        subtitle: `Balıkesir Sistem İşletme Portalı • Özet rapor`,
        theme: "navy",
        sheetName: seciliIlceAd.slice(0, 31),
      }
    );
  }

  const barRenk =
    gtUygunluk >= hedefU ? "bg-emerald-500" : gtUygunluk >= hedefU - 15 ? "bg-amber-500" : "bg-rose-500";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-500" />
            İlçe Karnesi — {seciliIlceAd}
          </h2>
          <p className="text-sm text-slate-500">
            Seçili ilçenin temel göstergeleri tek bakışta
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

      {/* 3 Ana KPI Kartı: Bekleyen Aydınlatma, Görüntülü Teyit, SAİDİ / SAİFİ */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onModuleOpen("aydinlatma", seciliIlceAd)}
          className="text-left bg-white border border-slate-200 border-t-4 border-t-amber-500 rounded-2xl p-5 shadow-sm hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase">Bekleyen Aydınlatma</span>
            <Lightbulb className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-4xl font-extrabold text-slate-900 mt-3">{ilceAyd.length}</p>
          <p className="text-xs text-slate-500 mt-2 flex items-center justify-between">
            <span>En yüksek bekleme: {maxBekleme} gün</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onModuleOpen("goruntulu_teyit", seciliIlceAd)}
          className="text-left bg-white border border-slate-200 border-t-4 border-t-violet-500 rounded-2xl p-5 shadow-sm hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase">Görüntülü Teyit</span>
            <Video className="w-4 h-4 text-violet-600" />
          </div>
          <p className="text-4xl font-extrabold text-slate-900 mt-3">
            {gtToplam > 0 ? fmtPct(gtUygunluk) : "-"}
          </p>
          <p className="text-xs text-slate-500 mt-2 flex items-center justify-between">
            <span>{gtToplam > 0 ? `Eşleşme: ${fmtPct(gtEslesme)}` : "Veri yok"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            saidiModul
              ? onModuleOpen(saidiModul.modul_kodu, saidiBilgi.genelToplam ? "TÜMÜ" : seciliIlceAd)
              : undefined
          }
          className="text-left bg-white border border-slate-200 border-t-4 border-t-sky-500 rounded-2xl p-5 shadow-sm hover:shadow-md transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 uppercase truncate">
              {saidiModul?.ad || "SAİDİ, SAİFİ, ODE"}
            </span>
            <Gauge className="w-4 h-4 text-sky-600 shrink-0" />
          </div>
          <p className="text-4xl font-extrabold text-slate-900 mt-3">{saidiBilgi.adet}</p>
          <p className="text-xs text-slate-500 mt-2 flex items-center justify-between">
            <span>{saidiBilgi.genelToplam ? "Genel toplam kayıt" : "Detaya git"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </p>
        </button>
      </div>

      {/* Tek Sade Görüntülü Teyit Şeridi */}
      {gtBirim && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Görüntülü Teyit — {sonGtHafta?.etiket}
            </h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span><strong>{gtToplam}</strong> toplam</span>
              <span className="text-emerald-700"><strong>{gtBirim.ok}</strong> OK</span>
              <span className="text-rose-700"><strong>{gtBirim.nok}</strong> NOK</span>
              <span>Eşleşme <strong>{fmtPct(gtEslesme)}</strong></span>
              <span className="text-slate-400">Hedef %{hedefU}</span>
            </div>
          </div>
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barRenk}`}
              style={{ width: `${Math.min(100, Math.max(0, gtUygunluk))}%` }}
            />
          </div>
        </div>
      )}

      {/* Diğer Modüller — sadece veri (> 0) varsa görünür */}
      {doluDigerModuller.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">Modüller ({seciliIlceAd})</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {doluDigerModuller.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => onModuleOpen(m.key, seciliIlceAd)}
                className="text-left bg-white border border-slate-200 rounded-xl p-3.5 hover:border-slate-400 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 truncate">{m.ad}</span>
                  {m.tip === "crm" ? (
                    <Activity className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  ) : m.tip === "hucreler" ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  ) : (
                    <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
                <p className="text-2xl font-extrabold text-slate-900 mt-2">{m.adet}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
