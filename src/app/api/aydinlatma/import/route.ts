import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type ImportRow = {
  is_emri_no: string;
  ilce: string;
  adres?: string;
  bekleme_suresi_gun?: number;
  durum?: string;
  aciklama?: string;
};

function normTr(s: string): string {
  return s.trim().toLocaleUpperCase("tr-TR").replace(/\s+/g, " ");
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    if (me.sorumlu_ilce_id) {
      return NextResponse.json({ error: "Toplu Excel yükleme sadece tüm ilçelere yetkili kullanıcılar tarafından yapılabilir." }, { status: 403 });
    }

    const body = await req.json();
    const rows = (body?.rows || []) as ImportRow[];
    const mod: "guncelle" | "yenile" = body?.mod === "yenile" ? "yenile" : "guncelle";

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "Yüklenecek geçerli satır bulunamadı." }, { status: 400 });
    }

    const sql = getSql();
    const ilceRows = await sql`SELECT id, ad FROM ilceler`;
    const ilceMap = new Map<string, number>();
    ilceRows.forEach((i) => {
      ilceMap.set(normTr(String(i.ad)), Number(i.id));
    });

    let silinen = 0;
    if (mod === "yenile") {
      if (me.rol !== "admin") {
        return NextResponse.json({ error: "Mevcut kayıtları silip yenileme işlemini sadece yöneticiler yapabilir." }, { status: 403 });
      }
      if (me.sorumlu_ilce_id) {
        const del = await sql`
          DELETE FROM bekleyen_aydinlatmalar
          WHERE ilce_id = ${me.sorumlu_ilce_id}
          RETURNING id
        `;
        silinen = del.length;
      } else {
        const del = await sql`
          DELETE FROM bekleyen_aydinlatmalar
          RETURNING id
        `;
        silinen = del.length;
      }
    }

    const mevcutRows =
      mod === "guncelle"
        ? await sql`SELECT id, is_emri_no, ilce_id FROM bekleyen_aydinlatmalar`
        : [];
    const mevcutMap = new Map<string, { id: number; ilce_id: number }>();
    mevcutRows.forEach((m) => {
      mevcutMap.set(String(m.is_emri_no).trim(), { id: Number(m.id), ilce_id: Number(m.ilce_id) });
    });

    let eklenen = 0;
    let guncellenen = 0;
    let atlanan = 0;
    const hataliIlceSet = new Set<string>();

    for (const r of rows) {
      const isEmriNo = String(r.is_emri_no || "").trim();
      if (!isEmriNo) {
        atlanan++;
        continue;
      }

      const matchedIlceId = ilceMap.get(normTr(String(r.ilce || "")));
      const hedefIlce = me.sorumlu_ilce_id || matchedIlceId;

      if (!hedefIlce) {
        if (r.ilce) hataliIlceSet.add(String(r.ilce).trim());
        atlanan++;
        continue;
      }

      // İlçe kısıtı olan kullanıcı sadece kendi ilçesindeki satırları yüklesin
      if (me.sorumlu_ilce_id && matchedIlceId && matchedIlceId !== me.sorumlu_ilce_id) {
        atlanan++;
        continue;
      }

      const adres = r.adres ? String(r.adres).trim() : null;
      const bekleme = Number(r.bekleme_suresi_gun || 0);
      const durum = String(r.durum || "BEKLEMEDE").trim() || "BEKLEMEDE";
      const aciklama = r.aciklama ? String(r.aciklama).trim() : null;

      const existing = mevcutMap.get(isEmriNo);
      if (existing && mod === "guncelle") {
        await sql`
          UPDATE bekleyen_aydinlatmalar
          SET ilce_id = ${hedefIlce},
              adres = COALESCE(${adres}, adres),
              bekleme_suresi_gun = ${Number.isFinite(bekleme) ? bekleme : 0},
              durum = ${durum},
              aciklama = COALESCE(${aciklama}, aciklama),
              guncelleyen_id = ${me.id}
          WHERE id = ${existing.id}
        `;
        guncellenen++;
      } else {
        const ins = await sql`
          INSERT INTO bekleyen_aydinlatmalar (
            is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id
          )
          VALUES (
            ${isEmriNo}, ${hedefIlce}, ${adres}, ${Number.isFinite(bekleme) ? bekleme : 0}, ${durum}, ${aciklama}, '{}'::jsonb, ${me.id}, ${me.id}
          )
          RETURNING id
        `;
        mevcutMap.set(isEmriNo, { id: Number(ins[0].id), ilce_id: hedefIlce });
        eklenen++;
      }
    }

    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('bekleyen_aydinlatmalar', 0, ${me.id}, 'EKLEME', ${JSON.stringify({ kaynak: "EXCEL_YÜKLEME", mod, eklenen, guncellenen, silinen, atlanan })}::jsonb)
    `;

    return NextResponse.json({
      ok: true,
      eklenen,
      guncellenen,
      silinen,
      atlanan,
      hataliIlceler: Array.from(hataliIlceSet),
    });
  } catch (err) {
    console.error("aydinlatma import error:", err);
    return NextResponse.json({ error: "Excel verileri aktarılırken hata oluştu." }, { status: 500 });
  }
}
