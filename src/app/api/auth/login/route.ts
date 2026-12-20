import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { COOKIE_NAME, createSessionToken, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function getRateKey(req: NextRequest, eposta: string): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return `${ip}:${eposta.trim().toLowerCase()}`;
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const rec = loginAttempts.get(key);
  if (!rec || now > rec.resetAt) return true;
  return rec.count < LOGIN_MAX_ATTEMPTS;
}

function recordFailure(key: string) {
  const now = Date.now();
  const rec = loginAttempts.get(key);
  if (!rec || now > rec.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

export async function POST(req: NextRequest) {
  try {
    const { eposta, sifre } = await req.json();
    if (!eposta || !sifre) {
      return NextResponse.json({ error: "E-posta ve şifre zorunludur." }, { status: 400 });
    }
    const rateKey = getRateKey(req, String(eposta));
    if (!checkRateLimit(rateKey)) {
      return NextResponse.json(
        { error: "Çok fazla hatalı deneme yapıldı. Lütfen 10 dakika sonra tekrar deneyin." },
        { status: 429 }
      );
    }
    const sql = getSql();
    const rows = await sql`
      SELECT id, ad_soyad, eposta, rol, sifre_hash, aktif
      FROM kullanicilar
      WHERE LOWER(eposta) = LOWER(${String(eposta).trim()})
      LIMIT 1
    `;
    if (rows.length === 0) {
      recordFailure(rateKey);
      return NextResponse.json({ error: "E-posta veya şifre hatalı." }, { status: 401 });
    }
    const user = rows[0];
    if (!user.aktif) {
      return NextResponse.json({ error: "Hesabınız pasif durumda. Yöneticinizle görüşün." }, { status: 403 });
    }
    if (!user.sifre_hash || !verifyPassword(String(sifre), String(user.sifre_hash))) {
      recordFailure(rateKey);
      return NextResponse.json({ error: "E-posta veya şifre hatalı." }, { status: 401 });
    }
    loginAttempts.delete(rateKey);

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
