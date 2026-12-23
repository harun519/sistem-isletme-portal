import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const SETTING_KEY = "modul_sirasi";

async function ensureTable(sql: ReturnType<typeof getSql>) {
  await sql`
    CREATE TABLE IF NOT EXISTS portal_ayarlari (
      anahtar TEXT PRIMARY KEY,
      deger JSONB NOT NULL,
      guncelleme_tarihi TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) {
      return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    }
    const sql = getSql();
    await ensureTable(sql);
    const rows = await sql`
      SELECT deger FROM portal_ayarlari WHERE anahtar = ${SETTING_KEY} LIMIT 1
    `;
    const raw = rows[0]?.deger;
    const sira = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
    return NextResponse.json({ sira });
  } catch (err) {
    console.error("Modül sırası okunamadı:", err);
    return NextResponse.json({ error: "Modül sırası okunamadı." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) {
      return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    }
    if (me.rol !== "admin") {
      return NextResponse.json(
        { error: "Modül sıralamasını sadece ADMIN değiştirebilir." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const raw = body?.sira;
    if (!Array.isArray(raw) || !raw.every((x) => typeof x === "string" && x.trim().length > 0)) {
      return NextResponse.json({ error: "Geçersiz modül sırası." }, { status: 400 });
    }

    const uniqueSira = Array.from(new Set(raw.map((x) => x.trim())));
    const sql = getSql();
    await ensureTable(sql);
    await sql`
      INSERT INTO portal_ayarlari (anahtar, deger, guncelleme_tarihi)
      VALUES (${SETTING_KEY}, ${JSON.stringify(uniqueSira)}::jsonb, NOW())
      ON CONFLICT (anahtar)
      DO UPDATE SET deger = EXCLUDED.deger, guncelleme_tarihi = NOW()
    `;

    return NextResponse.json({ ok: true, sira: uniqueSira });
  } catch (err) {
    console.error("Modül sırası kaydedilemedi:", err);
    return NextResponse.json({ error: "Modül sırası kaydedilemedi." }, { status: 500 });
  }
}
