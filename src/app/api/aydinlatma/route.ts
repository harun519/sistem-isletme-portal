import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = getSql();
    const rows = await sql`
      SELECT b.id, b.is_emri_no, i.ad AS ilce, b.ilce_id, b.adres,
             b.bekleme_suresi_gun, b.durum, b.aciklama, b.guncelleme_tarihi
      FROM bekleyen_aydinlatmalar b
      JOIN ilceler i ON i.id = b.ilce_id
      ORDER BY b.bekleme_suresi_gun DESC, b.id DESC
    `;
    const ozet = await sql`SELECT * FROM v_aydinlatma_ilce_ozeti`;
    return NextResponse.json({ rows, ozet });
  } catch (err) {
    console.error("aydinlatma GET error:", err);
    return NextResponse.json({ error: "Aydınlatma verileri alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama } = body;
    if (!is_emri_no || !ilce_id) {
      return NextResponse.json({ error: "İş emri no ve ilçe zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    const inserted = await sql`
      INSERT INTO bekleyen_aydinlatmalar (is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama)
      VALUES (${String(is_emri_no).trim()}, ${Number(ilce_id)}, ${adres || null}, ${Number(bekleme_suresi_gun || 0)}, ${durum || "BEKLEMEDE"}, ${aciklama || null})
      RETURNING id
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, islem_turu, yeni_deger)
      VALUES ('bekleyen_aydinlatmalar', ${inserted[0].id}, 'EKLEME', ${JSON.stringify(body)}::jsonb)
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
    const body = await req.json();
    const { id, durum, aciklama } = body;
    if (!id) {
      return NextResponse.json({ error: "Kayıt ID zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    await sql`
      UPDATE bekleyen_aydinlatmalar
      SET durum = COALESCE(${durum ?? null}, durum),
          aciklama = COALESCE(${aciklama ?? null}, aciklama)
      WHERE id = ${Number(id)}
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, islem_turu, yeni_deger)
      VALUES ('bekleyen_aydinlatmalar', ${Number(id)}, 'GÜNCELLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("aydinlatma PATCH error:", err);
    return NextResponse.json({ error: "Güncelleme başarısız." }, { status: 500 });
  }
}
