import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

type LauncherRole = "admin" | "editor" | "viewer";
type PortalRole = "admin" | "operator" | "izleyici";

function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function yetkiliMi(req: NextRequest): boolean {
  const auth = (req.headers.get("authorization") || "").trim();
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  const adminSecret = (process.env.PORTAL_ADMIN_SECRET || "").trim();
  if (!cronSecret && !adminSecret) return false;
  if (cronSecret && safeEquals(auth, `Bearer ${cronSecret}`)) return true;
  if (adminSecret && safeEquals(auth, `Bearer ${adminSecret}`)) return true;
  return false;
}

function toLauncherRole(rol: string, aktif: boolean): LauncherRole | null {
  if (!aktif) return null;
  if (rol === "admin") return "admin";
  if (rol === "operator") return "editor";
  if (rol === "izleyici") return "viewer";
  return "viewer";
}

function toPortalRole(role: unknown): PortalRole | null {
  if (role === null || role === undefined || role === "" || role === "none") return null;
  if (role === "admin") return "admin";
  if (role === "editor" || role === "operator") return "operator";
  if (role === "viewer" || role === "izleyici") return "izleyici";
  return null;
}

function deriveName(email: string, provided?: unknown): string {
  if (typeof provided === "string" && provided.trim().length > 0) {
    return provided.trim();
  }
  const local = email.split("@")[0] ?? email;
  const cleaned = local.replace(/[._-]+/g, " ").trim();
  if (!cleaned) return email;
  return cleaned
    .split(/\s+/)
    .map((part) => {
      const first = part.charAt(0).toLocaleUpperCase("tr-TR");
      const rest = part.slice(1).toLocaleLowerCase("tr-TR");
      return first + rest;
    })
    .join(" ");
}

async function listUsers(sql: ReturnType<typeof getSql>) {
  const rows = await sql`
    SELECT u.id, u.ad_soyad, u.eposta, u.rol, u.sorumlu_ilce_id,
           i.ad AS sorumlu_ilce_ad, u.aktif
    FROM kullanicilar u
    LEFT JOIN ilceler i ON i.id = u.sorumlu_ilce_id
    ORDER BY u.eposta ASC
  `;
  return rows.map((r) => {
    const aktif = Boolean(r.aktif);
    const rol = String(r.rol ?? "izleyici");
    return {
      id: String(r.id ?? ""),
      email: String(r.eposta ?? "").trim().toLowerCase(),
      role: toLauncherRole(rol, aktif),
      active: aktif,
      ad_soyad: String(r.ad_soyad ?? ""),
      sorumlu_ilce_id: r.sorumlu_ilce_id === null || r.sorumlu_ilce_id === undefined ? null : Number(r.sorumlu_ilce_id),
      sorumlu_ilce_ad: r.sorumlu_ilce_ad ? String(r.sorumlu_ilce_ad) : null,
    };
  });
}

async function hasAnotherActiveAdmin(sql: ReturnType<typeof getSql>, targetId: string): Promise<boolean> {
  const rows = await sql`
    SELECT COUNT(*)::int AS adet
    FROM kullanicilar
    WHERE rol = 'admin' AND aktif = TRUE AND id::text <> ${targetId}
  `;
  const first = rows[0];
  return Number(first?.adet ?? 0) > 0;
}

export async function GET(req: NextRequest) {
  if (!yetkiliMi(req)) {
    return NextResponse.json(
      { ok: false, error: "Yetkisiz erişim." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  try {
    const sql = getSql();
    const users = await listUsers(sql);
    return NextResponse.json(
      { ok: true, users },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("portal-kullanicilar GET error:", err);
    return NextResponse.json(
      { ok: false, error: "Portal kullanıcıları alınamadı." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!yetkiliMi(req)) {
    return NextResponse.json(
      { ok: false, error: "Yetkisiz erişim." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";
    const sql = getSql();

    if (action === "change-password") {
      const password = typeof body.password === "string" ? body.password : "";
      if (password.length < 6) {
        return NextResponse.json(
          { ok: false, error: "Yeni şifre en az 6 karakter olmalıdır." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      const id = typeof body.id === "string" ? body.id.trim() : "";
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!id && !email) {
        return NextResponse.json(
          { ok: false, error: "Kullanıcı ID veya e-posta gerekli." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const found = id
        ? await sql`SELECT id FROM kullanicilar WHERE id::text = ${id} LIMIT 1`
        : await sql`SELECT id FROM kullanicilar WHERE LOWER(eposta) = ${email} LIMIT 1`;

      const hedef = found[0];
      if (!hedef) {
        return NextResponse.json(
          { ok: false, error: "Portalda bu kullanıcı hesabı bulunamadı." },
          { status: 404, headers: { "Cache-Control": "no-store" } }
        );
      }

      const sifre_hash = hashPassword(password);
      await sql`
        UPDATE kullanicilar
        SET sifre_hash = ${sifre_hash}
        WHERE id = ${hedef.id}
      `;

      const users = await listUsers(sql);
      return NextResponse.json(
        { ok: true, users },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (action === "save") {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!email || !email.includes("@")) {
        return NextResponse.json(
          { ok: false, error: "Geçerli bir e-posta adresi gerekli." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const password = typeof body.password === "string" ? body.password : "";
      const portalRole = toPortalRole(body.role);

      const found = await sql`
        SELECT id, rol, aktif
        FROM kullanicilar
        WHERE LOWER(eposta) = ${email}
        LIMIT 1
      `;
      const existing = found[0];

      if (portalRole === null) {
        if (!existing) {
          const users = await listUsers(sql);
          return NextResponse.json(
            { ok: true, users },
            { headers: { "Cache-Control": "no-store" } }
          );
        }
        if (String(existing.rol ?? "") === "admin" && Boolean(existing.aktif)) {
          const okAdmin = await hasAnotherActiveAdmin(sql, String(existing.id ?? ""));
          if (!okAdmin) {
            return NextResponse.json(
              { ok: false, error: "Portalda en az bir aktif admin hesabı kalmalıdır." },
              { status: 400, headers: { "Cache-Control": "no-store" } }
            );
          }
        }
        await sql`
          UPDATE kullanicilar
          SET aktif = FALSE
          WHERE id = ${existing.id}
        `;
      } else if (existing) {
        if (
          String(existing.rol ?? "") === "admin" &&
          Boolean(existing.aktif) &&
          portalRole !== "admin"
        ) {
          const okAdmin = await hasAnotherActiveAdmin(sql, String(existing.id ?? ""));
          if (!okAdmin) {
            return NextResponse.json(
              { ok: false, error: "Portalda en az bir aktif admin hesabı kalmalıdır." },
              { status: 400, headers: { "Cache-Control": "no-store" } }
            );
          }
        }
        if (password.trim().length > 0) {
          if (password.length < 6) {
            return NextResponse.json(
              { ok: false, error: "Şifre en az 6 karakter olmalıdır." },
              { status: 400, headers: { "Cache-Control": "no-store" } }
            );
          }
          const sifre_hash = hashPassword(password);
          await sql`
            UPDATE kullanicilar
            SET rol = ${portalRole}, aktif = TRUE, sifre_hash = ${sifre_hash}
            WHERE id = ${existing.id}
          `;
        } else {
          await sql`
            UPDATE kullanicilar
            SET rol = ${portalRole}, aktif = TRUE
            WHERE id = ${existing.id}
          `;
        }
      } else {
        if (password.length < 6) {
          return NextResponse.json(
            { ok: false, error: "Yeni Portal kullanıcısı için en az 6 karakterlik şifre gerekli." },
            { status: 400, headers: { "Cache-Control": "no-store" } }
          );
        }
        const sifre_hash = hashPassword(password);
        const adSoyad = deriveName(email, body.ad_soyad);
        await sql`
          INSERT INTO kullanicilar (ad_soyad, eposta, rol, sorumlu_ilce_id, sifre_hash, aktif)
          VALUES (${adSoyad}, ${email}, ${portalRole}, NULL, ${sifre_hash}, TRUE)
        `;
      }

      const users = await listUsers(sql);
      return NextResponse.json(
        { ok: true, users },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { ok: false, error: "Geçersiz işlem." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("portal-kullanicilar POST error:", err);
    return NextResponse.json(
      { ok: false, error: "Portal kullanıcı işlemi başarısız oldu." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
