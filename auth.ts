import crypto from "crypto";
import { cookies } from "next/headers";
import { getSql } from "./db";

const COOKIE_NAME = "si_session";

function getSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const fallback = process.env.DATABASE_URL || "sistem-isletme-local-secret";
  return crypto.createHash("sha256").update(fallback).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createSessionToken(userId: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 gün
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { uid: string } | null {
  try {
    const [payload, sig] = token.split(".");
    if (!payload || !sig) return null;
    const expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
    if (!data.uid || !data.exp || Date.now() > data.exp) return null;
    return { uid: data.uid };
  } catch {
    return null;
  }
}

export type SessionUser = {
  id: string;
  ad_soyad: string;
  eposta: string;
  rol: "admin" | "operator" | "izleyici";
  sorumlu_ilce_id: number | null;
  sorumlu_ilce_ad: string | null;
  aktif: boolean;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const parsed = verifySessionToken(token);
  if (!parsed) return null;

  const sql = getSql();
  const rows = await sql`
    SELECT u.id, u.ad_soyad, u.eposta, u.rol, u.sorumlu_ilce_id, i.ad AS sorumlu_ilce_ad, u.aktif
    FROM kullanicilar u
    LEFT JOIN ilceler i ON i.id = u.sorumlu_ilce_id
    WHERE u.id = ${parsed.uid} AND u.aktif = TRUE
    LIMIT 1
  `;
  if (rows.length === 0) return null;
  return rows[0] as SessionUser;
}

export { COOKIE_NAME };
