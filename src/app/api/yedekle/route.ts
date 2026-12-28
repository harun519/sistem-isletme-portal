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

function makeBackupName(d: Date, prefix = "portal-yedek"): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${prefix}-${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}_${pad(d.getUTCHours())}-${pad(d.getUTCMinutes())}-${pad(d.getUTCSeconds())}.json`;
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

async function createBackupInternal(sql: ReturnType<typeof getSql>, prefix = "portal-yedek") {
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
  const backupName = makeBackupName(now, prefix);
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

  return {
    name: backupName,
    size: boyut,
    tableCount: Object.keys(tables).length,
    totalRows,
    createdAt: now.toISOString(),
  };
}

async function restoreBackup(sql: ReturnType<typeof getSql>, path: string) {
  await ensureBackupTable(sql);

  const found = await sql`
    SELECT ad, veri
    FROM portal_yedekleri
    WHERE ad = ${path}
    LIMIT 1
  `;
  if (!found.length) {
    return NextResponse.json(
      { ok: false, error: "Seçilen yedek bulunamadı." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const backupData = found[0]?.veri;
  const tablesObj = backupData?.tables;
  if (!tablesObj || typeof tablesObj !== "object") {
    return NextResponse.json(
      { ok: false, error: "Yedek dosyası geçersiz formatta." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Geri yükleme öncesi zorunlu güvenlik yedeği al
  const safety = await createBackupInternal(sql, "portal-guvenlik-yedek");

  const existingRows = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      AND table_name <> 'portal_yedekleri'
  `;
  const existingSet = new Set(existingRows.map((r: any) => String(r.table_name)));

  let restoredTables = 0;
  let restoredRows = 0;

  for (const [tName, rows] of Object.entries(tablesObj)) {
    if (!/^[a-zA-Z0-9_]+$/.test(tName)) continue;
    if (tName === "portal_yedekleri" || !existingSet.has(tName)) continue;
    if (!Array.isArray(rows)) continue;

    await (sql as any)(`DELETE FROM "${tName}"`);

    if (rows.length > 0) {
      const jsonRows = JSON.stringify(rows);
      await (sql as any)(
        `INSERT INTO "${tName}" SELECT * FROM jsonb_populate_recordset(NULL::"${tName}", $1::jsonb)`,
        [jsonRows]
      );
      restoredRows += rows.length;
    }

    // Serial/identity sequence varsa en yüksek id'ye eşitle
    try {
      await (sql as any)(
        `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM "${tName}"), 1), (SELECT COUNT(*) > 0 FROM "${tName}"))`,
        [`public."${tName}"`]
      );
    } catch {
      // id kolonu veya sequence yoksa sessizce geç
    }

    restoredTables += 1;
  }

  return NextResponse.json(
    {
      ok: true,
      restored: path,
      safetyBackup: safety.name,
      restoredAt: new Date().toISOString(),
      summary: { restoredTables, restoredRows },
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
    const backup = await createBackupInternal(sql);
    return NextResponse.json({ ok: true, backup }, { headers: { "Cache-Control": "no-store" } });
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
    if (body?.action === "restore") {
      const path = typeof body?.path === "string" ? body.path.trim() : "";
      if (!path || path.includes("..") || !path.endsWith(".json")) {
        return NextResponse.json({ ok: false, error: "Geçerli bir yedek seçilmedi." }, { status: 400 });
      }
      if (body?.confirm !== "GERI YUKLE") {
        return NextResponse.json({ ok: false, error: "Geri yükleme onayı geçersiz." }, { status: 400 });
      }
      return await restoreBackup(sql, path);
    }
    const backup = await createBackupInternal(sql);
    return NextResponse.json({ ok: true, backup }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("yedekle POST error:", err);
    return NextResponse.json({ ok: false, error: "Yedekleme/geri yükleme işlemi başarısız." }, { status: 500 });
  }
}
