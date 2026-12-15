import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { COOKIE_NAME, createSessionToken, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { eposta, sifre } = await req.json();
    if (!eposta || !sifre) {
      return NextResponse.json({ error: "E-posta ve şifre zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    const rows = await sql`
      SELECT id, ad_soyad, eposta, rol, sifre_hash, aktif
      FROM kullanicilar
      WHERE LOWER(eposta) = LOWER(${String(eposta).trim()})
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: "E-posta veya şifre hatalı." }, { status: 401 });
    }
    const user = rows[0];
    if (!user.aktif) {
      return NextResponse.json({ error: "Hesabınız pasif durumda. Yöneticinizle görüşün." }, { status: 403 });
    }
    if (!user.sifre_hash || !verifyPassword(String(sifre), String(user.sifre_hash))) {
      return NextResponse.json({ error: "E-posta veya şifre hatalı." }, { status: 401 });
    }

    const token = createSessionToken(user.id);
    const res = NextResponse.json({
      ok: true,
      user: { id: user.id, ad_soyad: user.ad_soyad, eposta: user.eposta, rol: user.rol },
    });
    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    console.error("login error:", err);
    return NextResponse.json({ error: "Giriş yapılamadı." }, { status: 500 });
  }
}
