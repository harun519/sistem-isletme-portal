import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  try {
    const sql = getSql();
    await sql`SELECT 1`;
    const latencyMs = Date.now() - started;

    let lastDataAt: string | null = null;
    try {
      const logRows = await sql`
        SELECT MAX(tarih) AS last_data_at FROM islem_loglari
      `;
      const rawDate = logRows[0]?.last_data_at;
      if (rawDate) {
        const d = new Date(rawDate);
        if (!Number.isNaN(d.getTime())) lastDataAt = d.toISOString();
      }
    } catch {
      // islem_loglari sorgusu başarısız olursa sağlık yanıtını bozma
    }

    let lastBackupAt: string | null = null;
    let lastBackupName: string | null = null;
    try {
      const backupRows = await sql`
        SELECT ad, created_at
        FROM portal_yedekleri
        ORDER BY id DESC
        LIMIT 1
      `;
      if (backupRows[0]?.created_at) {
        const d = new Date(backupRows[0].created_at);
        if (!Number.isNaN(d.getTime())) {
          lastBackupAt = d.toISOString();
          lastBackupName = String(backupRows[0].ad || "");
        }
      }
    } catch {
      // Henüz ilk yedek alınmadıysa portal_yedekleri tablosu olmayabilir
    }

    const backupScheduleConfigured = Boolean(process.env.CRON_SECRET);

    return NextResponse.json(
      {
        ok: true,
        database: true,
        latencyMs,
        lastDataAt,
        lastBackupAt,
        lastBackupName,
        backupScheduleConfigured,
        checkedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("health GET error:", err);
    return NextResponse.json(
      {
        ok: false,
        database: false,
        latencyMs: Date.now() - started,
        lastDataAt: null,
        lastBackupAt: null,
        lastBackupName: null,
        backupScheduleConfigured: Boolean(process.env.CRON_SECRET),
        error: "Veritabanı bağlantısı kurulamadı.",
        checkedAt: new Date().toISOString(),
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
