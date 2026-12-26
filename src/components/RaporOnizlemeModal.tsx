"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpDown, Columns3, Download, FileSpreadsheet, FileText, Printer, SlidersHorizontal, X, Zap } from "lucide-react";

export type RaporPreviewData = {
  modul: string;
  modulBaslik: string;
  altBaslik: string;
  headers: string[];
  rows: string[][];
  filtreOzet: string[];
  hazirlayan: string;
  sadeceSecili?: boolean;
};

function escapeHtml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pillClass(val: string): string | null {
  const d = (val || "").trim().toLocaleUpperCase("tr-TR");
  if (["TAMAMLANDI", "GİDERİLDİ", "YAPILDI", "VAR", "EVET"].includes(d)) {
    return "bg-emerald-100 text-emerald-800 border-emerald-300";
  }
  if (d === "ONAYLANDI") return "bg-teal-100 text-teal-800 border-teal-300";
  if (["İNCELEMEDE", "ONARIMDA", "EKİP YÖNLENDİRİLDİ"].includes(d)) {
    return "bg-amber-100 text-amber-800 border-amber-300";
  }
  if (["BEKLEMEDE", "PARÇA BEKLİYOR"].includes(d)) {
    return "bg-orange-100 text-orange-800 border-orange-300";
  }
  if (d === "AÇIK") return "bg-sky-100 text-sky-800 border-sky-300";
  if (["İPTAL", "ARIZALI", "YAPILMADI", "YOK", "HAYIR"].includes(d)) {
    return "bg-rose-100 text-rose-800 border-rose-300";
  }
  return null;
}

function printBadgeStyle(val: string): string | null {
  const d = (val || "").trim().toLocaleUpperCase("tr-TR");
  if (["TAMAMLANDI", "GİDERİLDİ", "YAPILDI", "VAR", "EVET"].includes(d)) {
    return "background:#d1fae5;color:#065f46;border:1px solid #6ee7b7;";
  }
  if (d === "ONAYLANDI") return "background:#ccfbf1;color:#115e59;border:1px solid #5eead4;";
  if (["İNCELEMEDE", "ONARIMDA", "EKİP YÖNLENDİRİLDİ"].includes(d)) {
    return "background:#fef3c7;color:#92400e;border:1px solid #fcd34d;";
  }
  if (["BEKLEMEDE", "PARÇA BEKLİYOR"].includes(d)) {
    return "background:#ffedd5;color:#9a3412;border:1px solid #fdba74;";
  }
  if (d === "AÇIK") return "background:#e0f2fe;color:#075985;border:1px solid #7dd3fc;";
  if (["İPTAL", "ARIZALI", "YAPILMADI", "YOK", "HAYIR"].includes(d)) {
    return "background:#ffe4e6;color:#9f1239;border:1px solid #fda4af;";
  }
  return null;
}

export default function RaporOnizlemeModal({
  data,
  baslangicMod,
  onClose,
  onExcelIndir,
}: {
  data: RaporPreviewData;
  baslangicMod: "pdf" | "excel";
  onClose: () => void;
  onExcelIndir: (headers: string[], rows: string[][], ozelDosyaAdi?: string) => void;
}) {
  const [gorunum, setGorunum] = useState<"pdf" | "excel">(baslangicMod);
  const [sayfaYonu, setSayfaYonu] = useState<"landscape" | "portrait">(
    data.headers.length > 6 ? "landscape" : "portrait"
  );
  const [sutunMenuAcik, setSutunMenuAcik] = useState(false);
  const [ozelPanelAcik, setOzelPanelAcik] = useState(false);
  const [ozelBaslik, setOzelBaslik] = useState(data.modulBaslik);
  const [ozelDosyaAdi, setOzelDosyaAdi] = useState("");
  const [ozelNot, setOzelNot] = useState("");
  const [ozelOnaylayan, setOzelOnaylayan] = useState("");
  const [seciliSutunIdx, setSeciliSutunIdx] = useState<number[]>(() =>
    data.headers.map((_, i) => i)
  );

  const [siralaIdx, setSiralaIdx] = useState<number | null>(null);
  const [siralaYon, setSiralaYon] = useState<"asc" | "desc">("asc");
  const [toplamGoster, setToplamGoster] = useState(false);

  const parseSayi = (raw: string): number | null => {
    const t = String(raw ?? "").trim();
    if (!t || t === "-") return null;
    const cleaned = t.replace(/\s+/g, "").replace(/\./g, "").replace(",", ".");
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  };

  const aktifHeaders = useMemo(
    () => seciliSutunIdx.map((i) => data.headers[i]).filter((h) => h !== undefined),
    [data.headers, seciliSutunIdx]
  );
  const aktifRows = useMemo(() => {
    const base = data.rows.map((r) => seciliSutunIdx.map((i) => r[i] ?? ""));
    if (siralaIdx === null || siralaIdx >= aktifHeaders.length) return base;
    const dir = siralaYon === "asc" ? 1 : -1;
    return [...base].sort((a, b) => {
      const av = String(a[siralaIdx] ?? "").trim();
      const bv = String(b[siralaIdx] ?? "").trim();
      const an = parseSayi(av);
      const bn = parseSayi(bv);
      if (an !== null && bn !== null) return (an - bn) * dir;
      return av.localeCompare(bv, "tr", { numeric: true, sensitivity: "base" }) * dir;
    });
  }, [data.rows, seciliSutunIdx, siralaIdx, siralaYon, aktifHeaders.length]);

  const ozetSatir = useMemo(() => {
    if (!toplamGoster || aktifRows.length === 0) return null;
    return aktifHeaders.map((_, ci) => {
      let sayiAdet = 0;
      let toplam = 0;
      for (const r of aktifRows) {
        const n = parseSayi(String(r[ci] ?? ""));
        if (n !== null) {
          sayiAdet += 1;
          toplam += n;
        }
      }
      if (ci === 0 && sayiAdet === 0) return `TOPLAM (${aktifRows.length})`;
      const hUpper = aktifHeaders[ci].toLocaleUpperCase("tr-TR");
      const idLike = /(\bNO\b|\bID\b|SIRA|KOD|TELEFON|YIL)/i.test(hUpper);
      if (sayiAdet > 0 && !idLike) {
        const ort = toplam / sayiAdet;
        return `Σ ${toplam.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} (Ort: ${ort.toLocaleString("tr-TR", { maximumFractionDigits: 1 })})`;
      }
      return ci === 0 ? `TOPLAM (${aktifRows.length})` : "";
    });
  }, [toplamGoster, aktifRows, aktifHeaders]);

  function sutunSiralaTikla(ci: number) {
    if (siralaIdx === ci) {
      setSiralaYon((y) => (y === "asc" ? "desc" : "asc"));
    } else {
      setSiralaIdx(ci);
      setSiralaYon("asc");
    }
  }

  function sutunToggle(idx: number) {
    setSeciliSutunIdx((prev) => {
      if (prev.includes(idx)) {
        if (prev.length <= 1) return prev;
        return prev.filter((x) => x !== idx);
      }
      return [...prev, idx].sort((a, b) => a - b);
    });
  }

  const tarihSaat = useMemo(() => {
    const now = new Date();
    return now.toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, []);

  // Otomatik KPI dağılım kutuları (VAR/YOK, YAPILDI/YAPILMADI, Durum değerleri)
  const kpiKartlar = useMemo(() => {
    const sayac: Record<string, number> = {};
    const oncelikliIdx = aktifHeaders
      .map((h, i) => ({ h: h.toLocaleUpperCase("tr-TR"), i }))
      .filter(({ h }) => h.includes("DURUM") || h.includes("ULAŞIM") || h.includes("ULASIM"));

    const taranacakIdx = oncelikliIdx.length > 0 ? oncelikliIdx.map((x) => x.i) : aktifHeaders.map((_, i) => i);
    const kpiDegerleri = new Set([
      "TAMAMLANDI",
      "GİDERİLDİ",
      "YAPILDI",
      "VAR",
      "YAPILMADI",
      "YOK",
      "BEKLEMEDE",
      "İNCELEMEDE",
      "ONARIMDA",
      "ARIZALI",
      "İPTAL",
      "AÇIK",
    ]);

    for (const row of aktifRows) {
      for (const idx of taranacakIdx) {
        const val = String(row[idx] ?? "").trim().toLocaleUpperCase("tr-TR");
        if (kpiDegerleri.has(val)) {
          sayac[val] = (sayac[val] || 0) + 1;
        }
      }
    }

    return Object.entries(sayac)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  }, [aktifHeaders, aktifRows]);

  function kurumsalPdfYazdir() {
    const w = window.open("", "_blank", "width=1200,height=800");
    if (!w) {
      alert("Lütfen tarayıcıda açılır pencere (pop-up) izni verin.");
      return;
    }

    const kpiHtml = [
      `<div class="kpi kpi-total"><div class="kpi-label">TOPLAM KAYIT</div><div class="kpi-val">${data.rows.length}</div></div>`,
      ...kpiKartlar.map(
        ([label, adet]) =>
          `<div class="kpi"><div class="kpi-label">${escapeHtml(label)}</div><div class="kpi-val">${adet}</div></div>`
      ),
    ].join("");

    const filtreHtml =
      data.filtreOzet.length > 0
        ? data.filtreOzet.map((f) => `<span class="chip">${escapeHtml(f)}</span>`).join("")
        : `<span class="chip">Tüm Kayıtlar</span>`;

    const thHtml = aktifHeaders.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
    const bodyHtml = aktifRows
      .map((row) => {
        const tds = row
          .map((cell) => {
            const val = String(cell ?? "").trim() || "-";
            const bs = printBadgeStyle(val);
            if (bs) {
              return `<td><span class="badge" style="${bs}">${escapeHtml(val)}</span></td>`;
            }
            return `<td>${escapeHtml(val)}</td>`;
          })
          .join("");
        return `<tr>${tds}</tr>`;
      })
      .join("");

    const fontScale = aktifHeaders.length > 10 ? "7.5px" : aktifHeaders.length > 7 ? "8.5px" : "9.5px";

    const docHtml = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(ozelDosyaAdi.trim() || ozelBaslik || data.modulBaslik)} - PDF Rapor</title>
  <style>
    @page { size: A4 ${sayfaYonu}; margin: 10mm 9mm 12mm 9mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      background: #0f172a;
      color: #fff;
      border-bottom: 4px solid #f59e0b;
      padding: 14px 18px;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }
    .brand { display: flex; align-items: center; gap: 10px; }
    .logo {
      width: 34px; height: 34px; border-radius: 8px; background: #f59e0b;
      color: #0f172a; display: flex; align-items: center; justify-content: center;
      font-weight: 900; font-size: 18px;
    }
    .portal-name { font-size: 10px; letter-spacing: 1.4px; text-transform: uppercase; color: #cbd5e1; font-weight: 700; }
    .title { font-size: 18px; font-weight: 800; margin-top: 2px; letter-spacing: -0.2px; }
    .sub { font-size: 10px; color: #94a3b8; margin-top: 2px; }
    .meta { text-align: right; font-size: 10px; color: #e2e8f0; line-height: 1.5; }
    .meta strong { color: #fff; }
    .bar {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
      margin-bottom: 10px; padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
    }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .chip {
      font-size: 9px; font-weight: 600; color: #334155; background: #fff;
      border: 1px solid #cbd5e1; border-radius: 999px; padding: 2px 8px;
    }
    .kpis { display: flex; flex-wrap: wrap; gap: 6px; }
    .kpi {
      background: #fff; border: 1px solid #cbd5e1; border-radius: 6px;
      padding: 4px 10px; min-width: 78px; text-align: center;
    }
    .kpi-total { background: #0f172a; border-color: #0f172a; color: #fff; }
    .kpi-total .kpi-label { color: #cbd5e1; }
    .kpi-label { font-size: 7.5px; font-weight: 700; letter-spacing: 0.5px; color: #64748b; }
    .kpi-val { font-size: 14px; font-weight: 800; margin-top: 1px; }
    table { width: 100%; border-collapse: collapse; font-size: ${fontScale}; table-layout: auto; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th {
      background: #1e293b; color: #fff; font-weight: 700; text-align: left;
      padding: 6px 6px; border: 1px solid #334155; white-space: nowrap;
      text-transform: uppercase; letter-spacing: 0.3px;
    }
    td {
      padding: 5px 6px; border: 1px solid #e2e8f0; vertical-align: middle; color: #1e293b;
      word-break: break-word;
    }
    tbody tr:nth-child(even) td { background: #f8fafc; }
    .badge {
      display: inline-block; padding: 1.5px 6px; border-radius: 999px;
      font-weight: 700; font-size: ${fontScale}; white-space: nowrap;
    }
    .footer {
      margin-top: 14px; padding-top: 8px; border-top: 1px solid #cbd5e1;
      display: flex; justify-content: space-between; align-items: flex-end; font-size: 9px; color: #475569;
    }
    .signs { display: flex; gap: 36px; }
    .sign-box { text-align: center; min-width: 120px; }
    .sign-line { border-top: 1px solid #64748b; margin-top: 22px; padding-top: 3px; font-weight: 600; color: #0f172a; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <div class="logo">⚡</div>
      <div>
        <div class="portal-name">SİSTEM İŞLETME PORTALI</div>
        <div class="title">${escapeHtml(ozelBaslik || data.modulBaslik)}</div>
        <div class="sub">${escapeHtml(data.altBaslik)}</div>
      </div>
    </div>
    <div class="meta">
      <div><strong>Rapor Tarihi:</strong> ${escapeHtml(tarihSaat)}</div>
      <div><strong>Hazırlayan:</strong> ${escapeHtml(data.hazirlayan)}</div>
      <div><strong>Kayıt Sayısı:</strong> ${data.rows.length}</div>
    </div>
  </div>
  <div class="bar">
    <div class="chips">${filtreHtml}</div>
    <div class="kpis">${kpiHtml}</div>
  </div>
  ${ozelNot.trim() ? `<div style="margin-bottom:10px;padding:7px 12px;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;font-size:9.5px;color:#78350f;"><strong>Not:</strong> ${escapeHtml(ozelNot.trim())}</div>` : ""}
  <table>
    <thead><tr>${thHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
    ${ozetSatir ? `<tfoot><tr>${ozetSatir.map((c) => `<td style="background:#f1f5f9;font-weight:800;border-top:2px solid #334155;">${escapeHtml(c)}</td>`).join("")}</tr></tfoot>` : ""}
  </table>
  <div class="footer">
    <div>Bu rapor <strong>Sistem İşletme Portalı</strong> üzerinden ${escapeHtml(tarihSaat)} tarihinde otomatik oluşturulmuştur.</div>
    <div class="signs">
      <div class="sign-box"><div class="sign-line">Hazırlayan</div><div>${escapeHtml(data.hazirlayan)}</div></div>
      <div class="sign-box"><div class="sign-line">Kontrol / Onay</div><div>${ozelOnaylayan.trim() ? escapeHtml(ozelOnaylayan.trim()) : "&nbsp;"}</div></div>
    </div>
  </div>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.focus(); window.print(); }, 250);
    });
  </script>
</body>
</html>`;

    w.document.open();
    w.document.write(docHtml);
    w.document.close();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-100 rounded-2xl shadow-2xl border border-slate-300 w-full max-w-[1280px] h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Üst Araç Çubuğu */}
        <div className="bg-slate-900 text-white px-4 sm:px-5 py-3 flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-amber-500 text-slate-950 shrink-0">
                {gorunum === "pdf" ? <FileText className="w-4 h-4" /> : <FileSpreadsheet className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold truncate">
                  {data.modulBaslik} — Rapor Önizleme
                </h2>
                <p className="text-[11px] text-slate-300 truncate">
                  {aktifRows.length} kayıt • {aktifHeaders.length}/{data.headers.length} sütun
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition shrink-0"
              title="Kapat (ESC)"
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Görünüm Geçişi */}
            <div className="inline-flex bg-slate-800 p-0.5 rounded-lg border border-slate-700">
              <button
                type="button"
                onClick={() => setGorunum("pdf")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                  gorunum === "pdf" ? "bg-white text-slate-900 shadow-sm" : "text-slate-300 hover:text-white"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
              <button
                type="button"
                onClick={() => setGorunum("excel")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                  gorunum === "excel" ? "bg-white text-slate-900 shadow-sm" : "text-slate-300 hover:text-white"
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel Tablosu
              </button>
            </div>

            {/* Sayfa Yönü */}
            <div className="inline-flex bg-slate-800 p-0.5 rounded-lg border border-slate-700">
              <button
                type="button"
                onClick={() => setSayfaYonu("landscape")}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition ${
                  sayfaYonu === "landscape" ? "bg-amber-500 text-slate-950" : "text-slate-300 hover:text-white"
                }`}
                title="A4 Yatay"
              >
                Yatay
              </button>
              <button
                type="button"
                onClick={() => setSayfaYonu("portrait")}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition ${
                  sayfaYonu === "portrait" ? "bg-amber-500 text-slate-950" : "text-slate-300 hover:text-white"
                }`}
                title="A4 Dikey"
              >
                Dikey
              </button>
            </div>

            {/* Toplam / Ortalama Satırı */}
            <button
              type="button"
              onClick={() => setToplamGoster((v) => !v)}
              className={`inline-flex items-center gap-1.5 border text-xs font-semibold px-2.5 py-2 rounded-lg transition ${
                toplamGoster
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700"
              }`}
              title="Sayısal sütunlar için Toplam / Ortalama alt satırını aç/kapat"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              Toplam Satırı
            </button>

            {/* Başlık / Not / Onaylayan */}
            <button
              type="button"
              onClick={() => setOzelPanelAcik((v) => !v)}
              className={`inline-flex items-center gap-1.5 border text-xs font-semibold px-2.5 py-2 rounded-lg transition ${
                ozelPanelAcik
                  ? "bg-amber-500 text-slate-950 border-amber-400"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700"
              }`}
              title="Rapor başlığı, not ve onaylayan bilgisi düzenle"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Başlık / Not
            </button>

            {/* Sütun Seçimi */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSutunMenuAcik((v) => !v)}
                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-semibold px-2.5 py-2 rounded-lg transition"
              >
                <Columns3 className="w-3.5 h-3.5" />
                Sütunlar ({aktifHeaders.length})
              </button>
              {sutunMenuAcik && (
                <div className="absolute right-0 mt-1.5 w-60 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-2xl p-2.5 z-50">
                  <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-slate-100">
                    <span className="text-[11px] font-bold text-slate-700">Raporda Gösterilecek Sütunlar</span>
                    <button
                      type="button"
                      onClick={() => setSeciliSutunIdx(data.headers.map((_, i) => i))}
                      className="text-[10px] font-semibold text-sky-600 hover:underline"
                    >
                      Tümü
                    </button>
                  </div>
                  <div className="max-h-60 overflow-auto space-y-1">
                    {data.headers.map((h, i) => {
                      const secili = seciliSutunIdx.includes(i);
                      return (
                        <label
                          key={i}
                          className="flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-slate-50 cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={secili}
                            onChange={() => sutunToggle(i)}
                            className="rounded border-slate-300 text-slate-900"
                          />
                          <span className="truncate">{h}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={kurumsalPdfYazdir}
              className="inline-flex items-center gap-1.5 bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold px-3 py-2 rounded-lg transition"
              title="Yazdır veya PDF olarak kaydet"
            >
              <Printer className="w-3.5 h-3.5" /> Yazdır / PDF
            </button>

            <button
              type="button"
              onClick={() => onExcelIndir(aktifHeaders, ozetSatir ? [...aktifRows, ozetSatir] : aktifRows, ozelDosyaAdi.trim() || undefined)}
              className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition"
            >
              <Download className="w-3.5 h-3.5" /> Excel İndir
            </button>

          </div>
        </div>

        {ozelPanelAcik && (
          <div className="bg-white border-b border-slate-200 px-4 sm:px-5 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Rapor Başlığı</label>
              <input
                type="text"
                value={ozelBaslik}
                onChange={(e) => setOzelBaslik(e.target.value)}
                placeholder={data.modulBaslik}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Rapor Notu / Açıklama</label>
              <input
                type="text"
                value={ozelNot}
                onChange={(e) => setOzelNot(e.target.value)}
                placeholder="İsteğe bağlı not (PDF'te görünür)..."
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Kontrol / Onaylayan</label>
              <input
                type="text"
                value={ozelOnaylayan}
                onChange={(e) => setOzelOnaylayan(e.target.value)}
                placeholder="Ad Soyad (imza altında görünür)..."
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Dosya Adı (.xlsx)</label>
              <input
                type="text"
                value={ozelDosyaAdi}
                onChange={(e) => setOzelDosyaAdi(e.target.value)}
                placeholder={data.modulBaslik.replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ]+/g, "_")}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>
        )}

        {/* Önizleme Kağıdı */}
        <div className="flex-1 overflow-auto p-4 sm:p-8 bg-slate-200/80" onClick={() => sutunMenuAcik && setSutunMenuAcik(false)}>
          <div className={`bg-white rounded-lg shadow-[0_14px_40px_-12px_rgba(15,23,42,0.28)] border border-slate-300/80 ring-1 ring-slate-900/5 mx-auto overflow-hidden transition-all ${sayfaYonu === "portrait" ? "max-w-[794px]" : "max-w-[1180px]"}`}>
            {gorunum === "pdf" ? (
              <div className="p-5 sm:p-7 space-y-5">
                {/* Kurumsal Antet */}
                <div className="bg-slate-900 text-white rounded-xl p-5 border-b-4 border-amber-500 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                      <Zap className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-300">
                        Sistem İşletme Portalı
                      </p>
                      <h3 className="text-lg sm:text-xl font-extrabold leading-tight truncate">
                        {ozelBaslik || data.modulBaslik}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{data.altBaslik}</p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-xs text-slate-200 space-y-0.5">
                    <p>
                      <span className="text-slate-400">Rapor Tarihi:</span>{" "}
                      <span className="font-semibold text-white">{tarihSaat}</span>
                    </p>
                    <p>
                      <span className="text-slate-400">Hazırlayan:</span>{" "}
                      <span className="font-semibold text-white">{data.hazirlayan}</span>
                    </p>
                    <p>
                      <span className="text-slate-400">Sayfa Düzeni:</span>{" "}
                      <span className="font-semibold text-white">A4 Yatay</span>
                    </p>
                  </div>
                </div>

                {/* Filtre & KPI Şeridi */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(data.filtreOzet.length > 0 ? data.filtreOzet : ["Tüm Kayıtlar"]).map((f, i) => (
                      <span
                        key={i}
                        className="text-[11px] font-semibold bg-white text-slate-700 border border-slate-300 rounded-full px-2.5 py-0.5"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="bg-slate-900 text-white rounded-lg px-3 py-1.5 text-center min-w-[82px]">
                      <p className="text-[9px] font-bold tracking-wider text-slate-300">TOPLAM</p>
                      <p className="text-base font-extrabold leading-tight">{data.rows.length}</p>
                    </div>
                    {kpiKartlar.map(([label, adet]) => (
                      <div
                        key={label}
                        className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-center min-w-[82px]"
                      >
                        <p className="text-[9px] font-bold tracking-wider text-slate-500">{label}</p>
                        <p className="text-base font-extrabold text-slate-900 leading-tight">{adet}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {ozelNot.trim() && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                    <span className="font-bold">Not:</span> {ozelNot.trim()}
                  </div>
                )}

                {/* Kurumsal Tablo */}
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-800 text-white">
                        {aktifHeaders.map((h, i) => (
                          <th
                            key={i}
                            onClick={() => sutunSiralaTikla(i)}
                            title="Sıralamak için tıklayın"
                            className="px-2.5 py-2 text-left font-bold uppercase tracking-wide whitespace-nowrap border-r border-slate-700 last:border-r-0 cursor-pointer hover:bg-slate-700 select-none transition"
                          >
                            <span className="inline-flex items-center gap-1">
                              {h}
                              {siralaIdx === i && (
                                <span className="text-amber-400">{siralaYon === "asc" ? "↑" : "↓"}</span>
                              )}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {aktifRows.length === 0 ? (
                        <tr>
                          <td colSpan={aktifHeaders.length} className="px-4 py-8 text-center text-slate-400">
                            Gösterilecek kayıt bulunamadı.
                          </td>
                        </tr>
                      ) : (
                        aktifRows.map((row, ri) => (
                          <tr key={ri} className={ri % 2 === 1 ? "bg-slate-50/80" : "bg-white"}>
                            {row.map((cell, ci) => {
                              const val = String(cell ?? "").trim() || "-";
                              const pCls = pillClass(val);
                              return (
                                <td
                                  key={ci}
                                  className="px-2.5 py-1.5 border-r border-slate-100 last:border-r-0 text-slate-800"
                                >
                                  {pCls ? (
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${pCls}`}
                                    >
                                      {val}
                                    </span>
                                  ) : (
                                    val
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                    {ozetSatir && (
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-400 font-bold text-slate-900">
                          {ozetSatir.map((c, ci) => (
                            <td key={ci} className="px-2.5 py-2 border-r border-slate-200 last:border-r-0 whitespace-nowrap">
                              {c}
                            </td>
                          ))}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* Alt Bilgi ve İmza Alanı */}
                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-end justify-between gap-4 text-[11px] text-slate-500">
                  <p>
                    Bu rapor <span className="font-semibold text-slate-700">Sistem İşletme Portalı</span> üzerinden{" "}
                    {tarihSaat} tarihinde oluşturulmuştur.
                  </p>
                  <div className="flex items-end gap-8">
                    <div className="text-center min-w-[120px]">
                      <div className="border-t border-slate-400 pt-1 font-semibold text-slate-800">Hazırlayan</div>
                      <div className="text-[10px] text-slate-500">{data.hazirlayan}</div>
                    </div>
                    <div className="text-center min-w-[120px]">
                      <div className="border-t border-slate-400 pt-1 font-semibold text-slate-800">Kontrol / Onay</div>
                      <div className="text-[10px] text-slate-500">{ozelOnaylayan.trim() || "\u00A0"}</div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Excel Tablosu Önizleme */
              <div className="overflow-x-auto">
                <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
                  <span className="font-semibold inline-flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                    Excel (.xlsx) Önizleme — {aktifRows.length} satır, {aktifHeaders.length} sütun
                  </span>
                  <span className="text-[11px] text-emerald-700">Sağ üstten &ldquo;Excel İndir&rdquo; ile dosyayı kaydedebilirsiniz.</span>
                </div>
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-300">
                      <th className="px-2 py-1.5 text-center font-bold border-r border-slate-200 w-10">#</th>
                      {aktifHeaders.map((h, i) => (
                        <th
                          key={i}
                          onClick={() => sutunSiralaTikla(i)}
                          title="Sıralamak için tıklayın"
                          className="px-2.5 py-1.5 text-left font-bold whitespace-nowrap border-r border-slate-200 last:border-r-0 cursor-pointer hover:bg-slate-200 select-none transition"
                        >
                          <span className="inline-flex items-center gap-1">
                            {h}
                            {siralaIdx === i && (
                              <span className="text-emerald-700">{siralaYon === "asc" ? "↑" : "↓"}</span>
                            )}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {aktifRows.map((row, ri) => (
                      <tr key={ri} className="hover:bg-emerald-50/40">
                        <td className="px-2 py-1 text-center text-slate-400 font-mono border-r border-slate-200 bg-slate-50">
                          {ri + 1}
                        </td>
                        {row.map((cell, ci) => (
                          <td
                            key={ci}
                            className="px-2.5 py-1 border-r border-slate-100 last:border-r-0 text-slate-800 whitespace-nowrap"
                          >
                            {String(cell ?? "").trim() || ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
