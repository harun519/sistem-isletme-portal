import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

function slugify(text: string): string {
  return text
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/Ğ/g, "g")
    .replace(/Ü/g, "u")
    .replace(/Ş/g, "s")
    .replace(/Ö/g, "o")
    .replace(/Ç/g, "c")
    .toLowerCase()
    .replace(/\u0307/g, "")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
}

function extractYear(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const mIso = s.match(/^(\d{4})[-/.]/);
  if (mIso) {
    const y = Number(mIso[1]);
    if (y >= 2000 && y <= 2100) return String(y);
  }
  const mTr = s.match(/\b(\d{4})\b/);
  if (mTr) {
    const y = Number(mTr[1]);
    if (y >= 2000 && y <= 2100) return String(y);
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const sql = getSql();
    const moduller = await sql`
      SELECT id, modul_kodu, ad, aciklama, sira
      FROM dinamik_moduller
      WHERE aktif = TRUE
      ORDER BY sira ASC, id ASC
    `;
    const alanlar = await sql`
      SELECT id, modul_kodu, alan_kodu, alan_adi, alan_tipi, secenekler, sira
      FROM dinamik_alanlar
      WHERE aktif = TRUE
      ORDER BY sira ASC, id ASC
    `;
    const yilParam = (req.nextUrl.searchParams.get("yil") || "").trim();
    const yilFiltreli = /^\d{4}$/.test(yilParam) ? yilParam : "";
    const kayitSayilari: Record<string, number> = {};

    if (yilFiltreli) {
      const tarihKodMap: Record<string, string[]> = {};
      alanlar.forEach((a) => {
        const mk = String(a.modul_kodu || "");
        const kod = String(a.alan_kodu || "").toLowerCase();
        const ad = String(a.alan_adi || "").toLocaleLowerCase("tr-TR");
        if (
          a.alan_tipi === "date" ||
          kod.includes("tarih") ||
          kod.includes("yil") ||
          ad.includes("tarih") ||
          ad.includes("yıl") ||
          ad.includes("yil")
        ) {
          if (!tarihKodMap[mk]) tarihKodMap[mk] = [];
          tarihKodMap[mk].push(String(a.alan_kodu));
        }
      });

      const rows = me.sorumlu_ilce_id
        ? await sql`
            SELECT modul_kodu, veriler, olusturma_tarihi, guncelleme_tarihi
            FROM dinamik_kayitlar
            WHERE ilce_id = ${me.sorumlu_ilce_id}
          `
        : await sql`
            SELECT modul_kodu, veriler, olusturma_tarihi, guncelleme_tarihi
            FROM dinamik_kayitlar
          `;

      rows.forEach((r) => {
        const mk = String(r.modul_kodu || "");
        const veriler = (r.veriler || {}) as Record<string, unknown>;
        const kodlar = tarihKodMap[mk] || [];
        const val = kodlar.map((k) => veriler[k]).find((v) => v !== null && v !== undefined && String(v).trim() !== "");
        const y = extractYear(val) || extractYear(r.olusturma_tarihi) || extractYear(r.guncelleme_tarihi);
        if (y === yilFiltreli) {
          kayitSayilari[mk] = (kayitSayilari[mk] || 0) + 1;
        }
      });
    } else {
      const sayimRows = me.sorumlu_ilce_id
        ? await sql`
            SELECT modul_kodu, COUNT(*)::int AS adet
            FROM dinamik_kayitlar
            WHERE ilce_id = ${me.sorumlu_ilce_id}
            GROUP BY modul_kodu
          `
        : await sql`
            SELECT modul_kodu, COUNT(*)::int AS adet
            FROM dinamik_kayitlar
            GROUP BY modul_kodu
          `;
      sayimRows.forEach((r) => {
        kayitSayilari[String(r.modul_kodu)] = Number(r.adet || 0);
      });
    }
    return NextResponse.json({ moduller, alanlar, kayitSayilari });
  } catch (err) {
    console.error("dinamik yapi GET error:", err);
    return NextResponse.json({ moduller: [], alanlar: [], kayitSayilari: {} });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin yapı düzenleyebilir." }, { status: 403 });

    const body = await req.json();
    const sql = getSql();

    if (body.tur === "modul") {
      const ad = String(body.ad || "").trim();
      if (!ad) return NextResponse.json({ error: "Modül adı zorunludur." }, { status: 400 });
      const kod = slugify(ad) || `modul_${Date.now()}`;
      const inserted = await sql`
        INSERT INTO dinamik_moduller (modul_kodu, ad, aciklama, aktif)
        VALUES (${kod}, ${ad.toLocaleUpperCase("tr-TR")}, ${body.aciklama || null}, TRUE)
        RETURNING id, modul_kodu, ad
      `;
      return NextResponse.json({ ok: true, modul: inserted[0] }, { status: 201 });
    }

    if (body.tur === "alan") {
      const modul_kodu = String(body.modul_kodu || "").trim();
      const alan_adi = String(body.alan_adi || "").trim();
      const alan_tipi = String(body.alan_tipi || "text");
      if (!modul_kodu || !alan_adi) {
        return NextResponse.json({ error: "Modül ve sütun adı zorunludur." }, { status: 400 });
      }
      const alan_kodu = slugify(alan_adi) || `alan_${Date.now()}`;
      const secenekler = Array.isArray(body.secenekler)
        ? body.secenekler.map((s: string) => String(s).trim()).filter(Boolean)
        : [];
      const inserted = await sql`
        INSERT INTO dinamik_alanlar (modul_kodu, alan_kodu, alan_adi, alan_tipi, secenekler, aktif)
        VALUES (${modul_kodu}, ${alan_kodu}, ${alan_adi.toLocaleUpperCase("tr-TR")}, ${alan_tipi}, ${JSON.stringify(secenekler)}::jsonb, TRUE)
        ON CONFLICT (modul_kodu, alan_kodu) DO UPDATE
        SET alan_adi = EXCLUDED.alan_adi,
            alan_tipi = EXCLUDED.alan_tipi,
            secenekler = EXCLUDED.secenekler,
            aktif = TRUE
        RETURNING id, modul_kodu, alan_kodu, alan_adi, alan_tipi, secenekler
      `;
      return NextResponse.json({ ok: true, alan: inserted[0] }, { status: 201 });
    }

    if (body.tur === "deger_degistir") {
      const modul_kodu = String(body.modul_kodu || "").trim();
      const alan_kodu = String(body.alan_kodu || "").trim();
      const eski_deger = String(body.eski_deger ?? "").trim();
      const yeni_deger = String(body.yeni_deger ?? "").trim();
      if (!modul_kodu || !alan_kodu || !eski_deger) {
        return NextResponse.json({ error: "Modül, sütun ve eski değer zorunludur." }, { status: 400 });
      }
      const updated = await sql`
        UPDATE dinamik_kayitlar
        SET veriler = jsonb_set(veriler, ARRAY[${alan_kodu}]::text[], to_jsonb(${yeni_deger}::text), true),
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE modul_kodu = ${modul_kodu}
          AND UPPER(TRIM(COALESCE(veriler->>${alan_kodu}, ''))) = UPPER(TRIM(${eski_deger}))
        RETURNING id
      `;
      return NextResponse.json({ ok: true, guncellenen: updated.length });
    }

    if (body.tur === "sirala_numara") {
      const modul_kodu = String(body.modul_kodu || "").trim();
      if (!modul_kodu) {
        return NextResponse.json({ error: "Modül kodu zorunludur." }, { status: 400 });
      }
      if (modul_kodu === "hucreler") {
        const updated = await sql`
          WITH numarali AS (
            SELECT id, ROW_NUMBER() OVER (ORDER BY id ASC)::int AS yeni_no
            FROM arizali_hucreler
          )
          UPDATE arizali_hucreler h
          SET sira_no = n.yeni_no,
              guncelleme_tarihi = NOW()
          FROM numarali n
          WHERE h.id = n.id
          RETURNING h.id
        `;
        return NextResponse.json({ ok: true, guncellenen: updated.length });
      }
      const alanRows = await sql`
        SELECT alan_kodu
        FROM dinamik_alanlar
        WHERE modul_kodu = ${modul_kodu} AND aktif = TRUE
          AND alan_kodu IN ('sira_no', 'sira_numarasi', 'sira')
        ORDER BY sira ASC, id ASC
        LIMIT 1
      `;
      if (alanRows.length === 0) {
        return NextResponse.json({ error: "Bu modülde Sıra No sütunu bulunamadı." }, { status: 400 });
      }
      const siraKod = String(alanRows[0].alan_kodu);
      const updated = await sql`
        WITH numarali AS (
          SELECT id, ROW_NUMBER() OVER (ORDER BY id ASC)::text AS yeni_no
          FROM dinamik_kayitlar
          WHERE modul_kodu = ${modul_kodu}
        )
        UPDATE dinamik_kayitlar d
        SET veriler = jsonb_set(COALESCE(d.veriler, '{}'::jsonb), ARRAY[${siraKod}]::text[], to_jsonb(n.yeni_no), true),
            guncelleme_tarihi = NOW()
        FROM numarali n
        WHERE d.id = n.id
        RETURNING d.id
      `;
      return NextResponse.json({ ok: true, guncellenen: updated.length });
    }

    return NextResponse.json({ error: "Geçersiz işlem türü." }, { status: 400 });
  } catch (err) {
    console.error("dinamik yapi POST error:", err);
    return NextResponse.json({ error: "Kayıt eklenemedi." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin düzenleyebilir." }, { status: 403 });

    const { id, secenekler, alan_adi, alan_tipi } = await req.json();
    if (!id) return NextResponse.json({ error: "Alan ID zorunludur." }, { status: 400 });

    const temizTip = alan_tipi ? String(alan_tipi).trim() : null;
    const temizSecenekler = Array.isArray(secenekler)
      ? JSON.stringify(secenekler.map((s: string) => String(s).trim()).filter(Boolean))
      : null;

    const sql = getSql();
    await sql`
      UPDATE dinamik_alanlar
      SET secenekler = COALESCE(${temizSecenekler}::jsonb, secenekler),
          alan_adi = COALESCE(${alan_adi ? String(alan_adi).trim().toLocaleUpperCase("tr-TR") : null}, alan_adi),
          alan_tipi = COALESCE(${temizTip}, alan_tipi)
      WHERE id = ${Number(id)}
    `;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("dinamik yapi PATCH error:", err);
    return NextResponse.json({ error: "Güncellenemedi." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin silebilir." }, { status: 403 });

    const { tur, id, modul_kodu } = await req.json();
    const sql = getSql();
    if (tur === "alan" && id) {
      await sql`DELETE FROM dinamik_alanlar WHERE id = ${Number(id)}`;
      return NextResponse.json({ ok: true });
    }
    if (tur === "modul" && modul_kodu) {
      const mk = String(modul_kodu);
      const snapshots = await sql`SELECT * FROM dinamik_kayitlar WHERE modul_kodu = ${mk}`;
      if (snapshots.length > 0) {
        await sql`
          INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
          VALUES (${mk}, ${Number(snapshots[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: "MODUL_SILME", adet: snapshots.length, kayitlar: snapshots })}::jsonb)
        `;
      }
      await sql`DELETE FROM dinamik_kayitlar WHERE modul_kodu = ${mk}`;
      await sql`DELETE FROM dinamik_alanlar WHERE modul_kodu = ${mk}`;
      await sql`DELETE FROM dinamik_moduller WHERE modul_kodu = ${mk}`;
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Geçersiz silme isteği." }, { status: 400 });
  } catch (err) {
    console.error("dinamik yapi DELETE error:", err);
    return NextResponse.json({ error: "Silinemedi." }, { status: 500 });
  }
}
