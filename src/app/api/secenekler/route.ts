import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const sql = getSql();
    const rows = await sql`
      SELECT id, kategori, deger, sira
      FROM secenek_listeleri
      WHERE aktif = TRUE
      ORDER BY kategori ASC, sira ASC, id ASC
    `;
    return NextResponse.json({ secenekler: rows });
  } catch (err) {
    console.error("secenekler GET error:", err);
    return NextResponse.json({ secenekler: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin liste düzenleyebilir." }, { status: 403 });

    const { kategori, deger } = await req.json();
    if (!kategori || !deger || !String(deger).trim()) {
      return NextResponse.json({ error: "Kategori ve seçenek değeri zorunludur." }, { status: 400 });
    }

    const sql = getSql();
    const temizDeger = String(deger).trim().toLocaleUpperCase("tr-TR");
    const inserted = await sql`
      INSERT INTO secenek_listeleri (kategori, deger, aktif)
      VALUES (${String(kategori).trim()}, ${temizDeger}, TRUE)
      ON CONFLICT (kategori, deger) DO UPDATE SET aktif = TRUE
      RETURNING id, kategori, deger
    `;
    return NextResponse.json({ ok: true, item: inserted[0] }, { status: 201 });
  } catch (err) {
    console.error("secenekler POST error:", err);
    return NextResponse.json({ error: "Seçenek eklenemedi." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin liste düzenleyebilir." }, { status: 403 });

    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: "Seçenek ID zorunludur." }, { status: 400 });

    const sql = getSql();
    await sql`DELETE FROM secenek_listeleri WHERE id = ${Number(id)}`;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("secenekler DELETE error:", err);
    return NextResponse.json({ error: "Seçenek silinemedi." }, { status: 500 });
  }
}
