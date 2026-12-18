"use client";

import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, Search, Trash2, CheckCircle2, Clock } from "lucide-react";

type CopItem = {
  log_id: number;
  modul_kodu: string;
  kayit_id: number;
  islem_turu: string;
  tarih: string | null;
  kalan_gun: number;
  kullanici_ad: string | null;
  kullanici_eposta: string | null;
  adet: number;
  kaynak: "silme" | "kayip_ekleme";
  geri_yuklenebilir: boolean;
  ozet: string;
};

const MODUL_ETIKET: Record<string, string> = {
  crm_surecleri: "CRM SÜREÇLERİ",
  bekleyen_aydinlatmalar: "BEKLEYEN AYDINLATMALAR",
  arizali_hucreler: "ARIZALI HÜCRELER",
};

function formatTarih(raw: string | null): string {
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

function kalanGunRozet(gun: number): string {
  if (gun <= 3) return "bg-rose-100 text-rose-800 border-rose-200";
  if (gun <= 7) return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export default function CopKutusuTab({ onRestored }: { onRestored?: () => void }) {
  const [items, setItems] = useState<CopItem[]>([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [islemLogId, setIslemLogId] = useState<number | null>(null);
  const [temizleniyor, setTemizleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [arama, setArama] = useState("");
  const [modulFiltre, setModulFiltre] = useState("TÜMÜ");

  async function yukle() {
    setYukleniyor(true);
    setHata(null);
    try {
      const res = await fetch("/api/cop-kutusu", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Çöp kutusu verileri alınamadı.");
      setItems(json.rows || []);
    } catch (err: unknown) {
      setHata(err instanceof Error ? err.message : "Hata oluştu.");
    } finally {
      setYukleniyor(false);
    }
  }

  useEffect(() => {
    yukle();
  }, []);

  async function geriYukle(item: CopItem) {
    setIslemLogId(item.log_id);
    setHata(null);
    setMesaj(null);
    try {
      const res = await fetch("/api/cop-kutusu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ log_id: item.log_id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Geri yükleme başarısız.");
      setMesaj(`${json.adet || 1} kayıt başarıyla geri yüklendi ve çöp kutusundan kaldırıldı.`);
      setItems((prev) => prev.filter((x) => x.log_id !== item.log_id));
      await yukle();
      if (onRestored) onRestored();
    } catch (err: unknown) {
      setHata(err instanceof Error ? err.message : "Geri yükleme hatası.");
    } finally {
      setIslemLogId(null);
    }
  }

  async function kaliciSil(item: CopItem) {
    const onay = window.confirm(
      `Bu kayıt çöp kutusundan kalıcı olarak kaldırılacak ve geri yüklenemeyecek.\n\n"${item.ozet}"\n\nDevam edilsin mi?`
    );
    if (!onay) return;

    setIslemLogId(item.log_id);
    setHata(null);
    setMesaj(null);
    try {
      const res = await fetch("/api/cop-kutusu", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ log_id: item.log_id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kalıcı silme başarısız.");
      setItems((prev) => prev.filter((x) => x.log_id !== item.log_id));
      setMesaj("Kayıt çöp kutusundan kalıcı olarak temizlendi.");
    } catch (err: unknown) {
      setHata(err instanceof Error ? err.message : "Temizleme hatası.");
    } finally {
      setIslemLogId(null);
    }
  }

  async function copKutusunuTemizle() {
    if (filtreli.length === 0) return;
    const onay = window.confirm(
      `Ekrandaki ${filtreli.length} kayıt çöp kutusundan kalıcı olarak temizlenecek ve artık geri yüklenemeyecek (İşlem Geçmişi korunur).\n\nÇöp kutusunu temizlemek istiyor musunuz?`
    );
    if (!onay) return;

    setTemizleniyor(true);
    setHata(null);
    setMesaj(null);
    try {
      const ids = filtreli.map((x) => x.log_id);
      const res = await fetch("/api/cop-kutusu", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ temizle: true, log_ids: ids }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Çöp kutusu temizlenemedi.");
      setMesaj(`${json.temizlenen || ids.length} kayıt çöp kutusundan kalıcı olarak temizlendi.`);
      await yukle();
    } catch (err: unknown) {
      setHata(err instanceof Error ? err.message : "Temizleme hatası.");
    } finally {
      setTemizleniyor(false);
    }
  }

  const moduller = useMemo(() => {
    const s = new Set<string>();
    items.forEach((i) => {
      if (i.modul_kodu) s.add(i.modul_kodu);
    });
    return Array.from(s).sort();
  }, [items]);

  const filtreli = useMemo(() => {
    const q = arama.trim().toLowerCase();
    return items.filter((i) => {
      if (modulFiltre !== "TÜMÜ" && i.modul_kodu !== modulFiltre) return false;
      if (!q) return true;
      const etiket = MODUL_ETIKET[i.modul_kodu] || i.modul_kodu;
      return (
        etiket.toLowerCase().includes(q) ||
        i.ozet.toLowerCase().includes(q) ||
        String(i.kayit_id).includes(q) ||
        (i.kullanici_ad || "").toLowerCase().includes(q)
      );
    });
  }, [items, arama, modulFiltre]);

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs px-4 py-2.5 rounded-xl flex items-center gap-2">
        <Clock className="w-4 h-4 shrink-0 text-amber-600" />
        <span>
          Silinen kayıtlar <strong>30 gün</strong> boyunca çöp kutusunda saklanır. Süresi dolan kayıtlar otomatik olarak kalıcı temizlenir; geri yüklenen kayıtlar buradan anında kalkar.
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Kayıt ID, talep no, mahalle veya kullanıcı ara..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
          <select
            value={modulFiltre}
            onChange={(e) => setModulFiltre(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white"
          >
            <option value="TÜMÜ">Tüm Modüller</option>
            {moduller.map((m) => (
              <option key={m} value={m}>
                {MODUL_ETIKET[m] || m.toUpperCase()}
              </option>
            ))}
          </select>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1.5 rounded-lg">
            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            {filtreli.length} kayıt
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={copKutusunuTemizle}
            disabled={temizleniyor || filtreli.length === 0}
            className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Çöp Kutusunu Temizle
          </button>
          <button
            onClick={yukle}
            disabled={yukleniyor}
            className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${yukleniyor ? "animate-spin" : ""}`} />
            Yenile
          </button>
        </div>
      </div>

      {hata && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-2.5 rounded-xl">
          {hata}
        </div>
      )}
      {mesaj && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {mesaj}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                <th className="py-3 px-4 font-semibold">Tarih / Saat</th>
                <th className="py-3 px-4 font-semibold">Kalan Süre</th>
                <th className="py-3 px-4 font-semibold">Modül</th>
                <th className="py-3 px-4 font-semibold">Durum</th>
                <th className="py-3 px-4 font-semibold">Kayıt ID</th>
                <th className="py-3 px-4 font-semibold">Özet</th>
                <th className="py-3 px-4 font-semibold">Adet</th>
                <th className="py-3 px-4 font-semibold">Kullanıcı</th>
                <th className="py-3 px-4 font-semibold text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtreli.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    {yukleniyor ? "Yükleniyor..." : "Çöp kutusu boş."}
                  </td>
                </tr>
              ) : (
                filtreli.map((item) => (
                  <tr key={item.log_id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">
                      {formatTarih(item.tarih)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${kalanGunRozet(item.kalan_gun)}`}
                      >
                        {item.kalan_gun} gün
                      </span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-slate-800">
                      {MODUL_ETIKET[item.modul_kodu] || item.modul_kodu.toUpperCase()}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {item.kaynak === "kayip_ekleme" ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                          Eksik Ekleme
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                          {item.islem_turu}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-mono text-slate-700">
                      {item.kayit_id || "-"}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 max-w-xs truncate" title={item.ozet}>
                      {item.ozet}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-slate-700">
                      {item.adet}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{item.kullanici_ad || "-"}</div>
                      {item.kullanici_eposta && (
                        <div className="text-[11px] text-slate-500">{item.kullanici_eposta}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {item.geri_yuklenebilir ? (
                          <button
                            onClick={() => geriYukle(item)}
                            disabled={islemLogId === item.log_id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                          >
                            <RotateCcw className={`w-3.5 h-3.5 ${islemLogId === item.log_id ? "animate-spin" : ""}`} />
                            Geri Yükle
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400 mr-1">Yedek yok</span>
                        )}
                        <button
                          onClick={() => kaliciSil(item)}
                          disabled={islemLogId === item.log_id}
                          title="Çöp kutusundan kalıcı kaldır"
                          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
