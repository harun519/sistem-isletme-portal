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

    const backupScheduleConfigured = Boolean(process.env.CRON_SECRET);

    return NextResponse.json(
      {
        ok: true,
        database: true,
        latencyMs,
        lastDataAt,
        lastBackupAt: null,
        lastBackupName: null,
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
