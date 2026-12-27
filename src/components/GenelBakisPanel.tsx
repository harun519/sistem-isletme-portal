"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { Layers, AlertTriangle, TrendingUp, CheckCircle2 } from "lucide-react";

interface GenelBakisPanelProps {
  toplamKayit: number;
  crmToplam: number;
  crmGuc: number;
  crmIlave: number;
  aydinlatmaToplam: number;
  aydinlatmaOrt: number;
  aydinlatmaMaks: number;
  hucreArizali: number;
  hucreOnarim: number;
  goruntuluTeyitSayisi: number;
  enYogunAd: string;
  enYogunAdet: number;
  onModulSec: (id: string) => void;
}

export function GenelBakisKPI({
  toplamKayit,
  aydinlatmaToplam,
  hucreArizali,
  enYogunAd,
  enYogunAdet,
}: Pick<
  GenelBakisPanelProps,
  "toplamKayit" | "aydinlatmaToplam" | "hucreArizali" | "enYogunAd" | "enYogunAdet"
>) {
  const aksiyonBekleyen = aydinlatmaToplam + hucreArizali;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-start justify-between">
        <div>
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Toplam Aktif Kayıt
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {toplamKayit}
          </p>
          <span className="inline-block mt-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
            Tüm modüller dahil
          </span>
        </div>
        <div className="p-2 rounded-lg bg-slate-100 text-slate-600">
          <Layers className="w-4 h-4" />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-start justify-between">
        <div>
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Aksiyon Bekleyen
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {aksiyonBekleyen}
          </p>
          <span className="inline-block mt-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
            Aydınlatma &amp; Hücre
          </span>
        </div>
        <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
          <AlertTriangle className="w-4 h-4" />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            En Yoğun Modül
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {enYogunAdet}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-slate-500 truncate">
            {enYogunAd}
          </p>
        </div>
        <div className="p-2 rounded-lg bg-blue-50 text-blue-600 shrink-0">
          <TrendingUp className="w-4 h-4" />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-start justify-between">
        <div>
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Veri Durumu
          </p>
          <p className="text-xl font-extrabold text-emerald-700 mt-1.5">
            GÜNCEL
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Canlı veritabanı bağlı
          </p>
        </div>
        <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}

export function GenelBakisGrafikleri({
  crmToplam,
  crmGuc,
  crmIlave,
  aydinlatmaToplam,
  aydinlatmaOrt,
  aydinlatmaMaks,
  hucreArizali,
  hucreOnarim,
  goruntuluTeyitSayisi,
  onModulSec,
}: GenelBakisPanelProps) {
  const crmDiger = Math.max(0, crmToplam - crmGuc - crmIlave);
  const crmData = [
    { name: "Güç Artışı", adet: crmGuc, color: "#2563eb" },
    { name: "İlave Trafo", adet: crmIlave, color: "#7c3aed" },
    { name: "Diğer", adet: crmDiger, color: "#94a3b8" },
  ].filter((x) => x.adet > 0);

  const aydData = [
    { name: "Ort. Süre", gun: Number(aydinlatmaOrt.toFixed(1)), color: "#f59e0b" },
    { name: "Maks. Süre", gun: Number(aydinlatmaMaks.toFixed(1)), color: "#ef4444" },
  ];

  const teyitData = [
    { name: "Raporlanan", value: Math.max(goruntuluTeyitSayisi, 0), color: "#8b5cf6" },
    { name: "Kalan", value: goruntuluTeyitSayisi > 0 ? 0 : 1, color: "#e2e8f0" },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-5">
      {/* 1) CRM Süreçleri: Adet Bazlı Kırılım */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h4 className="text-sm font-bold text-slate-800">CRM Süreç Kırılımı</h4>
            <p className="text-[11px] text-slate-500">Başvuru türüne göre kayıt sayısı</p>
          </div>
          <button
            type="button"
            onClick={() => onModulSec("crm")}
            className="text-[11px] font-semibold text-blue-600 hover:underline"
          >
            Detay →
          </button>
        </div>
        <div className="h-44 w-full">
          {crmData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={crmData} layout="vertical" margin={{ left: 8, right: 20 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={78} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => [`${val} kayıt`, "Toplam"]} />
                <Bar dataKey="adet" radius={[0, 6, 6, 0]} barSize={22}>
                  {crmData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              Kayıt bulunmuyor
            </div>
          )}
        </div>
      </div>

      {/* 2) Bekleyen Aydınlatmalar: Süre (Gün) Kıyas */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h4 className="text-sm font-bold text-slate-800">Aydınlatma Bekleme Süresi</h4>
            <p className="text-[11px] text-slate-500">
              Toplam {aydinlatmaToplam} açık kayıt (gün bazlı)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onModulSec("aydinlatma")}
            className="text-[11px] font-semibold text-amber-600 hover:underline"
          >
            Detay →
          </button>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={aydData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val: number) => [`${val} gün`, "Süre"]} />
              <Bar dataKey="gun" radius={[6, 6, 0, 0]} barSize={42}>
                {aydData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 3) Görüntülü Teyit & Kritik Özet */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h4 className="text-sm font-bold text-slate-800">Görüntülü Teyit &amp; Kritik Durum</h4>
            <p className="text-[11px] text-slate-500">Haftalık rapor &amp; arızalı hücre özeti</p>
          </div>
          <button
            type="button"
            onClick={() => onModulSec("goruntulu_teyit")}
            className="text-[11px] font-semibold text-violet-600 hover:underline"
          >
            Detay →
          </button>
        </div>
        <div className="flex items-center gap-4">
          <div className="h-28 w-28 shrink-0 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={teyitData}
                  dataKey="value"
                  innerRadius={34}
                  outerRadius={48}
                  stroke="none"
                >
                  {teyitData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-base font-extrabold text-slate-900 tabular-nums">
                {goruntuluTeyitSayisi}
              </span>
              <span className="text-[9px] text-slate-500">Rapor</span>
            </div>
          </div>
          <div className="flex-1 space-y-2 text-xs">
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-slate-600 font-medium">Arızalı Hücre</span>
              <span className={`font-bold ${hucreArizali > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                {hucreArizali}
              </span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-slate-600 font-medium">Onarımda</span>
              <span className="font-bold text-slate-700">{hucreOnarim}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
