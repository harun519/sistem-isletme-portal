import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const sql = getSql();
    const rows = await sql`
      SELECT id, week_id, yil, hafta, etiket, tarih_araligi,
             hedef_eslesme, hedef_uygunluk, payload, guncelleme_tarihi
      FROM goruntulu_teyit_haftalar
      ORDER BY yil DESC, hafta DESC
    `;
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("goruntulu-teyit GET error:", err);
    return NextResponse.json({ rows: [] });
  }
}
