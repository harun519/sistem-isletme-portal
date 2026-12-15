import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = getSql();
    const rows = await sql`
      SELECT h.id, h.sira_no, i.ad AS ilce, h.ilce_id, h.trafo_id, h.trafo_adi,
             h.hucre_tipi, h.durum, h.aciklama, h.guncelleme_tarihi
      FROM arizali_hucreler h
      JOIN ilceler i ON i.id = h.ilce_id
      ORDER BY h.id DESC
    `;
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("hucreler GET error:", err);
    return NextResponse.json({ error: "Arızalı hücreler alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { sira_no, ilce_id, trafo_id, trafo_adi, hucre_tipi, durum, aciklama } = body;
    if (!ilce_id || !trafo_id || !trafo_adi || !hucre_tipi) {
      return NextResponse.json({ error: "İlçe, Trafo ID, Trafo Adı ve Hücre Tipi zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    const inserted = await sql`
      INSERT INTO arizali_hucreler (sira_no, ilce_id, trafo_id, trafo_adi, hucre_tipi, durum, aciklama)
      VALUES (${sira_no ? Number(sira_no) : null}, ${Number(ilce_id)}, ${String(trafo_id).trim()}, ${String(trafo_adi).trim()}, ${String(hucre_tipi).trim()}, ${durum || "ARIZALI"}, ${aciklama || null})
      RETURNING id
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, islem_turu, yeni_deger)
      VALUES ('arizali_hucreler', ${inserted[0].id}, 'EKLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true, id: inserted[0].id }, { status: 201 });
  } catch (err) {
    console.error("hucreler POST error:", err);
    return NextResponse.json({ error: "Kayıt eklenemedi." }, { status: 500 });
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
      UPDATE arizali_hucreler
      SET durum = COALESCE(${durum ?? null}, durum),
          aciklama = COALESCE(${aciklama ?? null}, aciklama)
      WHERE id = ${Number(id)}
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, islem_turu, yeni_deger)
      VALUES ('arizali_hucreler', ${Number(id)}, 'GÜNCELLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("hucreler PATCH error:", err);
    return NextResponse.json({ error: "Güncelleme başarısız." }, { status: 500 });
  }
}
