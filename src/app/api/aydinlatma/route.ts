import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const sql = getSql();
    const rows = me.sorumlu_ilce_id
      ? await sql`
          SELECT b.id, b.is_emri_no, i.ad AS ilce, b.ilce_id, b.adres,
                 b.bekleme_suresi_gun, b.durum, b.aciklama, b.ek_alanlar, b.guncelleme_tarihi
          FROM bekleyen_aydinlatmalar b
          JOIN ilceler i ON i.id = b.ilce_id
          WHERE b.ilce_id = ${me.sorumlu_ilce_id}
          ORDER BY b.bekleme_suresi_gun DESC, b.id DESC
        `
      : await sql`
          SELECT b.id, b.is_emri_no, i.ad AS ilce, b.ilce_id, b.adres,
                 b.bekleme_suresi_gun, b.durum, b.aciklama, b.ek_alanlar, b.guncelleme_tarihi
          FROM bekleyen_aydinlatmalar b
          JOIN ilceler i ON i.id = b.ilce_id
          ORDER BY b.bekleme_suresi_gun DESC, b.id DESC
        `;
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("aydinlatma GET error:", err);
    return NextResponse.json({ error: "Aydınlatma verileri alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol === "izleyici") return NextResponse.json({ error: "İzleyici rolü kayıt ekleyemez." }, { status: 403 });

    const body = await req.json();
    const { ek_alanlar: post_ek_alanlar, is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama } = body;
    const hedefIlce = me.sorumlu_ilce_id || Number(ilce_id);
    if (!is_emri_no || !hedefIlce) {
      return NextResponse.json({ error: "İş emri no ve ilçe zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    const inserted = await sql`
      INSERT INTO bekleyen_aydinlatmalar (is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
      VALUES (${String(is_emri_no).trim()}, ${hedefIlce}, ${adres || null}, ${Number(bekleme_suresi_gun || 0)}, ${durum || "BEKLEMEDE"}, ${aciklama || null}, ${JSON.stringify(post_ek_alanlar || {})}::jsonb, ${me.id}, ${me.id})
      RETURNING id
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('bekleyen_aydinlatmalar', ${inserted[0].id}, ${me.id}, 'EKLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true, id: inserted[0].id }, { status: 201 });
  } catch (err: unknown) {
    console.error("aydinlatma POST error:", err);
    const msg = err instanceof Error ? err.message : "Kayıt eklenemedi.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol === "izleyici") return NextResponse.json({ error: "İzleyici rolü güncelleme yapamaz." }, { status: 403 });

    const body = await req.json();
    const { id, ek_alanlar, durum, aciklama } = body;
    if (!id) return NextResponse.json({ error: "Kayıt ID zorunludur." }, { status: 400 });

    const sql = getSql();
    await sql`
      UPDATE bekleyen_aydinlatmalar
      SET durum = COALESCE(${durum ?? null}, durum),
          aciklama = COALESCE(${aciklama ?? null}, aciklama),
          ek_alanlar = COALESCE(bekleyen_aydinlatmalar.ek_alanlar, '{}'::jsonb) || ${JSON.stringify(ek_alanlar || {})}::jsonb,
          guncelleyen_id = ${me.id}
      WHERE id = ${Number(id)}
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('bekleyen_aydinlatmalar', ${Number(id)}, ${me.id}, 'GÜNCELLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("aydinlatma PATCH error:", err);
    return NextResponse.json({ error: "Güncelleme başarısız." }, { status: 500 });
  }
}
