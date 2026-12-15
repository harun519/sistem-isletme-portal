import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = getSql();
    const rows = await sql`
      SELECT c.id, c.talep_no, i.ad AS ilce, c.ilce_id, c.mahalle, c.trafo_adi,
             TO_CHAR(c.talep_tarihi, 'DD.MM.YYYY') AS talep_tarihi,
             c.surec, c.durum, c.aciklama, c.guncelleme_tarihi
      FROM crm_surecleri c
      JOIN ilceler i ON i.id = c.ilce_id
      ORDER BY c.talep_tarihi DESC NULLS LAST, c.id DESC
    `;
    const surecOzeti = await sql`
      SELECT surec, COUNT(*)::int AS adet
      FROM crm_surecleri
      GROUP BY surec
      ORDER BY adet DESC
    `;
    const ilceOzeti = await sql`
      SELECT i.ad AS ilce, COUNT(*)::int AS adet
      FROM crm_surecleri c
      JOIN ilceler i ON i.id = c.ilce_id
      GROUP BY i.ad
      ORDER BY adet DESC
    `;
    return NextResponse.json({ rows, surecOzeti, ilceOzeti });
  } catch (err) {
    console.error("crm GET error:", err);
    return NextResponse.json({ error: "CRM verileri alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { talep_no, ilce_id, mahalle, trafo_adi, talep_tarihi, surec, durum, aciklama } = body;
    if (!talep_no || !ilce_id || !surec) {
      return NextResponse.json({ error: "Talep No, İlçe ve Süreç zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    const inserted = await sql`
      INSERT INTO crm_surecleri (talep_no, ilce_id, mahalle, trafo_adi, talep_tarihi, surec, durum, aciklama)
      VALUES (
        ${String(talep_no).trim()},
        ${Number(ilce_id)},
        ${mahalle || null},
        ${trafo_adi || null},
        ${talep_tarihi || null},
        ${String(surec).trim()},
        ${durum || "AÇIK"},
        ${aciklama || null}
      )
      RETURNING id
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, islem_turu, yeni_deger)
      VALUES ('crm_surecleri', ${inserted[0].id}, 'EKLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true, id: inserted[0].id }, { status: 201 });
  } catch (err: unknown) {
    console.error("crm POST error:", err);
    const msg = err instanceof Error ? err.message : "Kayıt eklenemedi.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, surec, durum } = body;
    if (!id) {
      return NextResponse.json({ error: "Kayıt ID zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    await sql`
      UPDATE crm_surecleri
      SET surec = COALESCE(${surec ?? null}, surec),
          durum = COALESCE(${durum ?? null}, durum)
      WHERE id = ${Number(id)}
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, islem_turu, yeni_deger)
      VALUES ('crm_surecleri', ${Number(id)}, 'GÜNCELLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("crm PATCH error:", err);
    return NextResponse.json({ error: "Güncelleme başarısız." }, { status: 500 });
  }
}
