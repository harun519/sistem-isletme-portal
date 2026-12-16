import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin işlem geçmişini görebilir." }, { status: 403 });

    const sql = getSql();
    const rows = await sql`
      SELECT l.*, k.ad_soyad AS kullanici_ad, k.eposta AS kullanici_eposta
      FROM islem_loglari l
      LEFT JOIN kullanicilar k ON k.id = l.kullanici_id
      ORDER BY l.id DESC
      LIMIT 200
    `;
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("admin loglar GET error:", err);
    return NextResponse.json({ error: "İşlem geçmişi alınamadı." }, { status: 500 });
  }
}
