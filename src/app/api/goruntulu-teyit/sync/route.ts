import https from "https";
import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

function httpsGetJson(urlStr: string, headers: Record<string, string>): Promise<{ status: number; data: unknown; raw: string }> {
  return new Promise((resolve, reject) => {
    const req = https.get(urlStr, { headers, timeout: 15000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf-8");
        let data: unknown = null;
        try {
          data = JSON.parse(raw);
        } catch {
          data = null;
        }
        resolve({ status: res.statusCode || 500, data, raw });
      });
    });
    req.on("timeout", () => {
      req.destroy(new Error("Supabase yanıt süresi zaman aşımına uğradı (15sn)."));
    });
    req.on("error", (err) => reject(err));
  });
}

export async function POST() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") {
      return NextResponse.json({ error: "Senkronizasyon işlemi sadece admin tarafından yapılabilir." }, { status: 403 });
    }

    let rawUrl = (
      process.env.GORUNTULU_TEYIT_SUPABASE_URL || "https://xyphsavbyhpwkcwmvzgw.supabase.co"
    )
      .trim()
      .replace(/\/+$/, "");
    if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
      rawUrl = `https://${rawUrl}`;
    }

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
      Accept: "application/json",
    };
    if (supabaseKey.startsWith("eyJ")) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }

    const [partsRes, targetsRes] = await Promise.all([
      httpsGetJson(
        `${rawUrl}/rest/v1/gt_week_parts?select=week_id,payload,content_hash,updated_at&order=week_id.desc`,
        headers
      ),
      httpsGetJson(`${rawUrl}/rest/v1/gt_report_targets?select=id,match,suit&limit=1`, headers),
    ]);

    if (partsRes.status < 200 || partsRes.status >= 300) {
      return NextResponse.json(
        { error: `Supabase bağlantı hatası (${partsRes.status}): ${partsRes.raw.slice(0, 220)}` },
        { status: 502 }
      );
    }

    const parts = (Array.isArray(partsRes.data) ? partsRes.data : []) as Array<{
      week_id: string;
      payload: Record<string, unknown>;
      content_hash?: string;
    }>;

    let hedefEslesme = 90;
    let hedefUygunluk = 90;
    if (targetsRes.status >= 200 && targetsRes.status < 300 && Array.isArray(targetsRes.data)) {
      const first = targetsRes.data[0] as { match?: number; suit?: number } | undefined;
      if (first) {
        hedefEslesme = Number(first.match ?? 90);
        hedefUygunluk = Number(first.suit ?? 90);
      }
    }

    const sql = getSql();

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

      const yil = Number(payload.year || new Date().getFullYear());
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
    const e = err as Error & { code?: string; cause?: { message?: string; code?: string } };
    const detail = e?.cause?.message || e?.code || e?.message || "Bilinmeyen hata";
    return NextResponse.json({ error: `Senkronizasyon hatası: ${detail}` }, { status: 500 });
  }
}
