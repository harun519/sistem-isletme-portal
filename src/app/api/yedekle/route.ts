import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RETENTION = 6;

function yetkiliMi(req: NextRequest): boolean {
  const auth = req.headers.get("authorization") || "";
  const cronSecret = process.env.CRON_SECRET || "";
  const adminSecret = process.env.PORTAL_ADMIN_SECRET || "";
  if (!cronSecret && !adminSecret) return false;
  if (cronSecret && auth === `Bearer ${cronSecret}`) return true;
  if (adminSecret && auth === `Bearer ${adminSecret}`) return true;
  return false;
}

async function ensureBackupTable(sql: ReturnType<typeof getSql>) {
  await sql`
    CREATE TABLE IF NOT EXISTS portal_yedekleri (
      id SERIAL PRIMARY KEY,
      ad TEXT UNIQUE NOT NULL,
      veri JSONB NOT NULL,
      boyut INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

function makeBackupName(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `portal-yedek-${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}_${pad(d.getUTCHours())}-${pad(d.getUTCMinutes())}.json`;
}

async function listBackups(sql: ReturnType<typeof getSql>) {
  await ensureBackupTable(sql);
  const rows = await sql`
    SELECT ad, boyut, created_at
    FROM portal_yedekleri
    ORDER BY id DESC
    LIMIT ${RETENTION}
  `;
  const backups = rows.map((r: any) => ({
    name: String(r.ad),
    path: String(r.ad),
    size: Number(r.boyut || 0),
    created_at: r.created_at ? new Date(r.created_at).toISOString() : null,
    updated_at: r.created_at ? new Date(r.created_at).toISOString() : null,
  }));
  return NextResponse.json(
    { ok: true, backups, count: backups.length, retention: RETENTION },
    { headers: { "Cache-Control": "no-store" } }
  );
}

async function createBackup(sql: ReturnType<typeof getSql>) {
  await ensureBackupTable(sql);

  const tableRows = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      AND table_name <> 'portal_yedekleri'
    ORDER BY table_name
  `;

  const tables: Record<string, any[]> = {};
  let totalRows = 0;

  for (const row of tableRows) {
    const tName = String(row.table_name || "").trim();
    if (!/^[a-zA-Z0-9_]+$/.test(tName)) continue;
    try {
      const data = await (sql as any)(`SELECT * FROM "${tName}"`);
      tables[tName] = Array.isArray(data) ? data : [];
      totalRows += tables[tName].length;
    } catch {
      tables[tName] = [];
    }
  }

  const now = new Date();
  const backupName = makeBackupName(now);
  const payload = {
    meta: {
      app: "sistem-isletme-portal",
      createdAt: now.toISOString(),
      tableCount: Object.keys(tables).length,
      totalRows,
    },
    tables,
  };

  const jsonStr = JSON.stringify(payload);
  const boyut = Buffer.byteLength(jsonStr, "utf8");

  await sql`
    INSERT INTO portal_yedekleri (ad, veri, boyut, created_at)
    VALUES (${backupName}, ${jsonStr}::jsonb, ${boyut}, ${now.toISOString()})
    ON CONFLICT (ad) DO UPDATE
      SET veri = EXCLUDED.veri,
          boyut = EXCLUDED.boyut,
          created_at = EXCLUDED.created_at
  `;

  // En güncel RETENTION (6) yedeği sakla, eskileri temizle
  await sql`
    DELETE FROM portal_yedekleri
    WHERE id NOT IN (
      SELECT id FROM portal_yedekleri ORDER BY id DESC LIMIT ${RETENTION}
    )
  `;

  return NextResponse.json(
    {
      ok: true,
      backup: {
        name: backupName,
        size: boyut,
        tableCount: Object.keys(tables).length,
        totalRows,
        createdAt: now.toISOString(),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET(req: NextRequest) {
  if (!yetkiliMi(req)) {
    return NextResponse.json({ ok: false, error: "Yetkisiz erişim." }, { status: 401 });
  }
  try {
    const sql = getSql();
    const mode = new URL(req.url).searchParams.get("mode");
    if (mode === "list") return await listBackups(sql);
    return await createBackup(sql);
  } catch (err) {
    console.error("yedekle GET error:", err);
    return NextResponse.json({ ok: false, error: "Yedekleme işlemi başarısız." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!yetkiliMi(req)) {
    return NextResponse.json({ ok: false, error: "Yetkisiz erişim." }, { status: 401 });
  }
  try {
    const sql = getSql();
    const body = await req.json().catch(() => ({}));
    if (body?.action === "list") return await listBackups(sql);
    return await createBackup(sql);
  } catch (err) {
    console.error("yedekle POST error:", err);
    return NextResponse.json({ ok: false, error: "Yedekleme işlemi başarısız." }, { status: 500 });
  }
}
