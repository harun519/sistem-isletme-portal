import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser, hashPassword, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const { mevcut_sifre, yeni_sifre } = await req.json();
    if (!mevcut_sifre || !yeni_sifre) {
      return NextResponse.json({ error: "Mevcut şifre ve yeni şifre zorunludur." }, { status: 400 });
    }
    if (String(yeni_sifre).length < 6) {
      return NextResponse.json({ error: "Yeni şifre en az 6 karakter olmalıdır." }, { status: 400 });
    }

    const sql = getSql();
    const rows = await sql`SELECT sifre_hash FROM kullanicilar WHERE id = ${me.id} LIMIT 1`;
    if (rows.length === 0 || !rows[0].sifre_hash || !verifyPassword(String(mevcut_sifre), String(rows[0].sifre_hash))) {
      return NextResponse.json({ error: "Mevcut şifreniz hatalı." }, { status: 400 });
    }

    const yeniHash = hashPassword(String(yeni_sifre));
    await sql`UPDATE kullanicilar SET sifre_hash = ${yeniHash} WHERE id = ${me.id}`;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("password POST error:", err);
    return NextResponse.json({ error: "Şifre güncellenemedi." }, { status: 500 });
  }
}
