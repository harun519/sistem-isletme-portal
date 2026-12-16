import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const supabaseUrl = (
      process.env.GORUNTULU_TEYIT_SUPABASE_URL || "https://xyphsavbyhpwkcwmwzgw.supabase.co"
    ).replace(/\/+$/, "");
    const supabaseKey = (process.env.GORUNTULU_TEYIT_SUPABASE_KEY || "").trim();

    if (!supabaseKey) {
      return NextResponse.json(
        {
          error:
            "Vercel Environment Variables içinde GORUNTULU_TEYIT_SUPABASE_KEY tanımlı değil. Lütfen Supabase Project Settings -> API bölümündeki anahtarı Vercel'e ekleyin.",
        },
        { status: 400 }
      );
    }

    const headers: Record<string, string> = {
      apikey: supabaseKey,
      "Content-Type": "application/json",
    };
    if (supabaseKey.startsWith("eyJ")) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }

    const [partsRes, targetsRes] = await Promise.all([
      fetch(`${supabaseUrl}/rest/v1/gt_week_parts?select=week_id,payload,content_hash,updated_at&order=week_id.desc`, {
        headers,
        cache: "no-store",
      }),
      fetch(`${supabaseUrl}/rest/v1/gt_report_targets?select=id,match,suit&limit=1`, {
        headers,
        cache: "no-store",
      }),
    ]);

    if (!partsRes.ok) {
      const txt = await partsRes.text();
      return NextResponse.json(
        { error: `Supabase bağlantı hatası (${partsRes.status}): ${txt.slice(0, 200)}` },
        { status: 502 }
      );
    }

    const parts = (await partsRes.json()) as Array<{
      week_id: string;
      payload: Record<string, unknown>;
      content_hash?: string;
    }>;

    let hedefEslesme = 90;
    let hedefUygunluk = 90;
    if (targetsRes.ok) {
      const tJson = (await targetsRes.json()) as Array<{ match?: number; suit?: number }>;
      if (tJson?.[0]) {
        hedefEslesme = Number(tJson[0].match ?? 90);
        hedefUygunluk = Number(tJson[0].suit ?? 90);
      }
    }

    const sql = getSql();

    // Tablo henüz Neon'da oluşturulmadıysa otomatik oluştur
    await sql`
      CREATE TABLE IF NOT EXISTS goruntulu_teyit_haftalar (
        id SERIAL PRIMARY KEY,
        week_id TEXT UNIQUE NOT NULL,
        yil INTEGER NOT NULL,
        hafta INTEGER NOT NULL,
        etiket TEXT NOT NULL,
        tarih_araligi TEXT,
        content_hash TEXT,
        hedef_eslesme NUMERIC(5,2) NOT NULL DEFAULT 90,
        hedef_uygunluk NUMERIC(5,2) NOT NULL DEFAULT 90,
        payload JSONB NOT NULL,
        guncelleme_tarihi TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    let eklenen = 0;
    let guncellenen = 0;

    for (const part of parts) {
      const payload = part.payload || {};
      const weekId = String(part.week_id || payload.id || "").trim();
      if (!weekId) continue;

      const yil = Number(payload.year || 2026);
      const hafta = Number(payload.week || 0);
      const etiket = String(payload.label || weekId);
      const tarihAraligi = String(payload.range || "");
      const hash = String(part.content_hash || "");

      const existing = await sql`
        SELECT id, content_hash FROM goruntulu_teyit_haftalar WHERE week_id = ${weekId} LIMIT 1
      `;

      if (existing.length > 0) {
        if (existing[0].content_hash !== hash) {
          await sql`
            UPDATE goruntulu_teyit_haftalar
            SET yil = ${yil},
                hafta = ${hafta},
                etiket = ${etiket},
                tarih_araligi = ${tarihAraligi},
                content_hash = ${hash},
                hedef_eslesme = ${hedefEslesme},
                hedef_uygunluk = ${hedefUygunluk},
                payload = ${JSON.stringify(payload)}::jsonb,
                guncelleme_tarihi = NOW()
            WHERE id = ${existing[0].id}
          `;
          guncellenen++;
        }
      } else {
        await sql`
          INSERT INTO goruntulu_teyit_haftalar (
            week_id, yil, hafta, etiket, tarih_araligi, content_hash, hedef_eslesme, hedef_uygunluk, payload
          )
          VALUES (
            ${weekId}, ${yil}, ${hafta}, ${etiket}, ${tarihAraligi}, ${hash}, ${hedefEslesme}, ${hedefUygunluk}, ${JSON.stringify(payload)}::jsonb
          )
        `;
        eklenen++;
      }
    }

    return NextResponse.json({
      ok: true,
      toplamSupabase: parts.length,
      eklenen,
      guncellenen,
    });
  } catch (err: unknown) {
    console.error("goruntulu-teyit sync error:", err);
    const msg = err instanceof Error ? err.message : "Bilinmeyen hata";
    return NextResponse.json({ error: `Senkronizasyon hatası: ${msg}` }, { status: 500 });
  }
}
