import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const sql = getSql();
    const dinamikRows = me.sorumlu_ilce_id
      ? await sql`
          SELECT d.ilce_id, i.ad AS ilce_ad, d.modul_kodu, COUNT(*)::int AS adet
          FROM dinamik_kayitlar d
          LEFT JOIN ilceler i ON i.id = d.ilce_id
          WHERE d.ilce_id = ${me.sorumlu_ilce_id}
          GROUP BY d.ilce_id, i.ad, d.modul_kodu
        `
      : await sql`
          SELECT d.ilce_id, i.ad AS ilce_ad, d.modul_kodu, COUNT(*)::int AS adet
          FROM dinamik_kayitlar d
          LEFT JOIN ilceler i ON i.id = d.ilce_id
          GROUP BY d.ilce_id, i.ad, d.modul_kodu
        `;

    return NextResponse.json({ dinamikSayimlar: dinamikRows });
  } catch (err) {
    console.error("ilce-karnesi GET error:", err);
    return NextResponse.json({ dinamikSayimlar: [] });
  }
}
