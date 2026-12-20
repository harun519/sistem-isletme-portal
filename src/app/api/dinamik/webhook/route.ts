import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

function slugifyKod(str: string): string {
  return str
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

function timingSafeMatch(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function extractApiKey(req: NextRequest): string {
  const headerKey = req.headers.get("x-api-key") || "";
  if (headerKey.trim()) return headerKey.trim();
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return "";
}

function normalizeTr(s: string): string {
  return s.trim().toLocaleUpperCase("tr-TR");
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-api-key, Authorization",
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(req: NextRequest) {
  const headers = corsHeaders();
  try {
    const secret = process.env.WEBHOOK_SECRET;
    if (!secret || secret.trim().length < 12) {
      return NextResponse.json(
        { error: "WEBHOOK_SECRET ortam değişkeni henüz tanımlı değil (en az 12 karakter)." },
        { status: 503, headers }
      );
    }

    const gelenAnahtar = extractApiKey(req);
    if (!gelenAnahtar || !timingSafeMatch(gelenAnahtar, secret.trim())) {
      return NextResponse.json({ error: "Geçersiz API anahtarı." }, { status: 401, headers });
    }

    const body = await req.json();
    const rawModul = String(body?.modul_kodu || body?.modul || "").trim();
    if (!rawModul) {
      return NextResponse.json({ error: "modul_kodu (veya modul) zorunludur." }, { status: 400, headers });
    }

    const sql = getSql();
    const moduller = await sql`SELECT modul_kodu, ad FROM dinamik_moduller WHERE aktif = TRUE`;
    const eslesenModul = moduller.find(
      (m) =>
        String(m.modul_kodu) === rawModul ||
        normalizeTr(String(m.ad || "")) === normalizeTr(rawModul)
    );
    if (!eslesenModul) {
      return NextResponse.json(
        { error: `Aktif modül bulunamadı: ${rawModul}` },
        { status: 404, headers }
      );
    }
    const modulKodu = String(eslesenModul.modul_kodu);
    const islemTipi = String(body?.islem || body?.action || body?.type || "").trim().toLowerCase();
    if (["sil", "delete"].includes(islemTipi)) {
      const silKaynakId = body?.kaynak_id ? String(body.kaynak_id).trim() : "";
      if (!silKaynakId) {
        return NextResponse.json({ error: "Silme işlemi için kaynak_id zorunludur." }, { status: 400, headers });
      }
      return await kayitSilWebhook(sql, modulKodu, silKaynakId, headers);
    }

    const gelenVeri = (body?.veriler && typeof body.veriler === "object" ? body.veriler : {}) as Record<string, unknown>;
    const kayitVeri: Record<string, string> = {};
    for (const [k, v] of Object.entries(gelenVeri)) {
      if (v === undefined || v === null) continue;
      kayitVeri[k] = typeof v === "object" ? JSON.stringify(v) : String(v).trim();
    }

    // İşlem Türü kısayolu (Sadece Trafo / Sadece Pano / Trafo + Pano)
    if (body?.islem_turu && !kayitVeri.islem_turu) {
      kayitVeri.islem_turu = String(body.islem_turu).trim();
    }

    // Opsiyonel: eksik sütunları otomatik ekle (otomatik_sutun: true gönderildiğinde)
    if (body?.otomatik_sutun === true) {
      const mevcutAlanlar = await sql`
        SELECT alan_kodu, alan_adi, sira FROM dinamik_alanlar
        WHERE modul_kodu = ${modulKodu} AND aktif = TRUE
      `;
      const mevcutKodlar = new Set(mevcutAlanlar.map((a) => String(a.alan_kodu)));
      let maksSira = mevcutAlanlar.reduce((m, a) => Math.max(m, Number(a.sira || 0)), 0);

      for (const key of Object.keys(kayitVeri)) {
        if (key.startsWith("__")) continue;
        const kod = slugifyKod(key);
        if (!kod || mevcutKodlar.has(kod)) continue;
        maksSira += 1;
        await sql`
          INSERT INTO dinamik_alanlar (modul_kodu, alan_kodu, alan_adi, alan_tipi, sira, aktif)
          VALUES (${modulKodu}, ${kod}, ${key.replace(/_/g, " ").toLocaleUpperCase("tr-TR")}, 'text', ${maksSira}, TRUE)
        `;
        mevcutKodlar.add(kod);
        if (kod !== key) {
          kayitVeri[kod] = kayitVeri[key];
          delete kayitVeri[key];
        }
      }
    }

    // İlçe eşleştirme
    let hedefIlce: number | null = null;
    const ilceMetin = String(body?.ilce || kayitVeri.ilce || kayitVeri.ilce_adi || "").trim();
    if (ilceMetin) {
      const ilceRows = await sql`SELECT id, ad FROM ilceler`;
      const eslesenIlce = ilceRows.find(
        (i) => normalizeTr(String(i.ad)) === normalizeTr(ilceMetin)
      );
      if (eslesenIlce) hedefIlce = Number(eslesenIlce.id);
    }

    // Idempotent kayıt (aynı kaynak_id tekrar gelirse güncelle, çift kayıt oluşturma)
    const kaynakId = body?.kaynak_id ? String(body.kaynak_id).trim() : "";
    if (kaynakId) {
      kayitVeri.__kaynak_id = kaynakId;
      const mevcut = await sql`
        SELECT id, veriler FROM dinamik_kayitlar
        WHERE modul_kodu = ${modulKodu}
          AND veriler->>'__kaynak_id' = ${kaynakId}
        LIMIT 1
      `;
      if (mevcut.length > 0) {
        const birlesik = { ...(mevcut[0].veriler || {}), ...kayitVeri };
        await sql`
          UPDATE dinamik_kayitlar
          SET veriler = ${JSON.stringify(birlesik)}::jsonb,
              ilce_id = COALESCE(${hedefIlce}, ilce_id),
              guncelleme_tarihi = NOW()
          WHERE id = ${Number(mevcut[0].id)}
        `;
        await sql`
          INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
          VALUES (${modulKodu}, ${Number(mevcut[0].id)}, NULL, 'GÜNCELLEME', ${JSON.stringify({ kaynak: "WEBHOOK", kaynak_id: kaynakId, islem_turu: kayitVeri.islem_turu || null })}::jsonb)
        `;
        return NextResponse.json(
          { ok: true, mode: "updated", id: Number(mevcut[0].id), modul_kodu: modulKodu },
          { status: 200, headers }
        );
      }
    }

    const inserted = await sql`
      INSERT INTO dinamik_kayitlar (modul_kodu, ilce_id, veriler, olusturan_id, guncelleyen_id)
      VALUES (${modulKodu}, ${hedefIlce}, ${JSON.stringify(kayitVeri)}::jsonb, NULL, NULL)
      RETURNING id
    `;
    const newId = Number(inserted[0].id);

    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES (${modulKodu}, ${newId}, NULL, 'EKLEME', ${JSON.stringify({ kaynak: "WEBHOOK", kaynak_id: kaynakId || null, islem_turu: kayitVeri.islem_turu || null })}::jsonb)
    `;

    return NextResponse.json(
      { ok: true, mode: "created", id: newId, modul_kodu: modulKodu },
      { status: 201, headers }
    );
  } catch (err) {
    console.error("dinamik webhook POST error:", err);
    return NextResponse.json(
      { error: "Kayıt işlenirken sunucu hatası oluştu." },
      { status: 500, headers }
    );
  }
}

async function kayitSilWebhook(
  sql: ReturnType<typeof getSql>,
  modulKodu: string,
  kaynakId: string,
  headers: Record<string, string>
) {
  const mevcut = await sql`
    SELECT * FROM dinamik_kayitlar
    WHERE modul_kodu = ${modulKodu}
      AND veriler->>'__kaynak_id' = ${kaynakId}
  `;
  if (mevcut.length === 0) {
    return NextResponse.json(
      { ok: true, mode: "not_found", modul_kodu: modulKodu, kaynak_id: kaynakId },
      { status: 200, headers }
    );
  }
  await sql`
    INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
    VALUES (
      ${modulKodu},
      ${Number(mevcut[0].id)},
      NULL,
      'SİLME',
      ${JSON.stringify({ kaynak: "WEBHOOK_SILME", kaynak_id: kaynakId, adet: mevcut.length, kayitlar: mevcut })}::jsonb
    )
  `;
  const silinecekIds = mevcut.map((r) => Number(r.id));
  await sql`
    DELETE FROM dinamik_kayitlar
    WHERE id = ANY(${silinecekIds}::int[])
  `;
  return NextResponse.json(
    { ok: true, mode: "deleted", silinen: mevcut.length, ids: silinecekIds, modul_kodu: modulKodu, kaynak_id: kaynakId },
    { status: 200, headers }
  );
}

export async function DELETE(req: NextRequest) {
  const headers = corsHeaders();
  try {
    const secret = process.env.WEBHOOK_SECRET;
    if (!secret || secret.trim().length < 12) {
      return NextResponse.json(
        { error: "WEBHOOK_SECRET ortam değişkeni henüz tanımlı değil (en az 12 karakter)." },
        { status: 503, headers }
      );
    }

    const gelenAnahtar = extractApiKey(req);
    if (!gelenAnahtar || !timingSafeMatch(gelenAnahtar, secret.trim())) {
      return NextResponse.json({ error: "Geçersiz API anahtarı." }, { status: 401, headers });
    }

    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const rawModul = String(
      body?.modul_kodu ||
      body?.modul ||
      req.nextUrl.searchParams.get("modul_kodu") ||
      req.nextUrl.searchParams.get("modul") ||
      ""
    ).trim();
    const kaynakId = String(
      body?.kaynak_id ||
      req.nextUrl.searchParams.get("kaynak_id") ||
      ""
    ).trim();

    if (!rawModul) {
      return NextResponse.json({ error: "modul_kodu (veya modul) zorunludur." }, { status: 400, headers });
    }
    if (!kaynakId) {
      return NextResponse.json({ error: "Silme işlemi için kaynak_id zorunludur." }, { status: 400, headers });
    }

    const sql = getSql();
    const moduller = await sql`SELECT modul_kodu, ad FROM dinamik_moduller WHERE aktif = TRUE`;
    const eslesenModul = moduller.find(
      (m) =>
        String(m.modul_kodu) === rawModul ||
        normalizeTr(String(m.ad || "")) === normalizeTr(rawModul)
    );
    if (!eslesenModul) {
      return NextResponse.json(
        { error: `Aktif modül bulunamadı: ${rawModul}` },
        { status: 404, headers }
      );
    }

    return await kayitSilWebhook(sql, String(eslesenModul.modul_kodu), kaynakId, headers);
  } catch (err) {
    console.error("dinamik webhook DELETE error:", err);
    return NextResponse.json(
      { error: "Kayıt silinirken sunucu hatası oluştu." },
      { status: 500, headers }
    );
  }
}
