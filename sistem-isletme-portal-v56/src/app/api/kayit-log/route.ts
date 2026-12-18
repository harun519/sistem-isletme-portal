import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const MODUL_KODU_MAP: Record<string, string> = {
  crm: "crm_surecleri",
  aydinlatma: "bekleyen_aydinlatmalar",
  hucreler: "arizali_hucreler",
};

export async function GET(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const rawModul = String(searchParams.get("modul") || "").trim();
    const kayitId = Number(searchParams.get("id") || 0);

    if (!rawModul || !kayitId) {
      return NextResponse.json({ rows: [] });
    }

    const modulKodu = MODUL_KODU_MAP[rawModul] || rawModul;
    const sql = getSql();

    const rows = await sql`
      SELECT
        l.id,
        l.modul_kodu,
        l.kayit_id,
        l.islem_turu,
        l.yeni_deger,
        l.tarih,
        k.ad_soyad AS kullanici_adi
      FROM islem_loglari l
      LEFT JOIN kullanicilar k ON k.id = l.kullanici_id
      WHERE l.modul_kodu = ${modulKodu}
        AND l.kayit_id = ${kayitId}
      ORDER BY l.id DESC
      LIMIT 30
    `;

    return NextResponse.json({ rows });
  } catch (err) {
    console.error("kayit-log GET error:", err);
    return NextResponse.json({ error: "Değişiklik geçmişi alınamadı." }, { status: 500 });
  }
}
