import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const sql = getSql();
    const rows = me.sorumlu_ilce_id
      ? await sql`
          SELECT h.id, h.sira_no, COALESCE(i.ad, 'Tanımsız İlçe (' || h.ilce_id || ')') AS ilce, h.ilce_id, h.trafo_id, h.trafo_adi,
                 h.hucre_tipi, h.durum, h.aciklama, h.ek_alanlar, h.guncelleme_tarihi
          FROM arizali_hucreler h
          LEFT JOIN ilceler i ON i.id = h.ilce_id
          WHERE h.ilce_id = ${me.sorumlu_ilce_id}
          ORDER BY h.id DESC
        `
      : await sql`
          SELECT h.id, h.sira_no, COALESCE(i.ad, 'Tanımsız İlçe (' || h.ilce_id || ')') AS ilce, h.ilce_id, h.trafo_id, h.trafo_adi,
                 h.hucre_tipi, h.durum, h.aciklama, h.ek_alanlar, h.guncelleme_tarihi
          FROM arizali_hucreler h
          LEFT JOIN ilceler i ON i.id = h.ilce_id
          ORDER BY h.id DESC
        `;
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("hucreler GET error:", err);
    return NextResponse.json({ error: "Arızalı hücreler alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    const body = await req.json();
    const { ek_alanlar: post_ek_alanlar, sira_no, ilce_id, trafo_id, trafo_adi, hucre_tipi, durum, aciklama } = body;
    const sql = getSql();
    let hedefIlce = me.sorumlu_ilce_id || Number(ilce_id || 0);
    if (!hedefIlce) {
      const varsayilan = await sql`SELECT id FROM ilceler ORDER BY id ASC LIMIT 1`;
      hedefIlce = Number(varsayilan[0]?.id || 0);
    }
    if (!hedefIlce) {
      return NextResponse.json({ error: "Geçerli ilçe bulunamadı." }, { status: 400 });
    }
    const inserted = await sql`
      INSERT INTO arizali_hucreler (sira_no, ilce_id, trafo_id, trafo_adi, hucre_tipi, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
      VALUES (${sira_no ? Number(sira_no) : null}, ${hedefIlce}, ${String(trafo_id || "-").trim()}, ${String(trafo_adi || "-").trim()}, ${String(hucre_tipi || "-").trim()}, ${durum || "ARIZALI"}, ${aciklama || null}, ${JSON.stringify(post_ek_alanlar || {})}::jsonb, ${me.id}, ${me.id})
      RETURNING id
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('arizali_hucreler', ${inserted[0].id}, ${me.id}, 'EKLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true, id: inserted[0].id }, { status: 201 });
  } catch (err) {
    console.error("hucreler POST error:", err);
    return NextResponse.json({ error: "Kayıt eklenemedi." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    const body = await req.json();
    const { id, ids, ilce_id, trafo_id, trafo_adi, ek_alanlar, hucre_tipi, durum, aciklama, beklenen_guncelleme } = body;
    const targetIds: number[] = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : id ? [Number(id)] : [];
    if (targetIds.length === 0) return NextResponse.json({ error: "Kayıt ID zorunludur." }, { status: 400 });

    const sql = getSql();
    if (targetIds.length === 1 && beklenen_guncelleme) {
      const kontrol = await sql`SELECT guncelleme_tarihi FROM arizali_hucreler WHERE id = ${targetIds[0]}`;
      if (kontrol.length > 0 && kontrol[0].guncelleme_tarihi) {
        const dbMs = new Date(String(kontrol[0].guncelleme_tarihi)).getTime();
        const bekMs = new Date(String(beklenen_guncelleme)).getTime();
        if (!Number.isNaN(dbMs) && !Number.isNaN(bekMs) && Math.abs(dbMs - bekMs) > 1000) {
          return NextResponse.json({ error: "Bu kayıt siz açtıktan sonra başka bir kullanıcı tarafından güncellendi. Lütfen yenileyip tekrar deneyin." }, { status: 409 });
        }
      }
    }
    const yeniIlce = !me.sorumlu_ilce_id && ilce_id ? Number(ilce_id) : null;
    if (me.sorumlu_ilce_id) {
      await sql`
        UPDATE arizali_hucreler
        SET trafo_id = COALESCE(${trafo_id ?? null}, trafo_id),
            trafo_adi = COALESCE(${trafo_adi ?? null}, trafo_adi),
            hucre_tipi = COALESCE(${hucre_tipi ?? null}, hucre_tipi),
            durum = COALESCE(${durum ?? null}, durum),
            aciklama = COALESCE(${aciklama ?? null}, aciklama),
            ek_alanlar = COALESCE(arizali_hucreler.ek_alanlar, '{}'::jsonb) || ${JSON.stringify(ek_alanlar || {})}::jsonb,
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}
      `;
    } else {
      await sql`
        UPDATE arizali_hucreler
        SET ilce_id = COALESCE(${yeniIlce}, ilce_id),
            trafo_id = COALESCE(${trafo_id ?? null}, trafo_id),
            trafo_adi = COALESCE(${trafo_adi ?? null}, trafo_adi),
            hucre_tipi = COALESCE(${hucre_tipi ?? null}, hucre_tipi),
            durum = COALESCE(${durum ?? null}, durum),
            aciklama = COALESCE(${aciklama ?? null}, aciklama),
            ek_alanlar = COALESCE(arizali_hucreler.ek_alanlar, '{}'::jsonb) || ${JSON.stringify(ek_alanlar || {})}::jsonb,
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE id = ANY(${targetIds}::int[])
      `;
    }
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('arizali_hucreler', ${targetIds[0]}, ${me.id}, 'GÜNCELLEME', ${JSON.stringify(body)}::jsonb)
    `;
    const tRows = targetIds.length === 1
      ? await sql`SELECT guncelleme_tarihi FROM arizali_hucreler WHERE id = ${targetIds[0]}`
      : [];
    return NextResponse.json({ ok: true, guncelleme_tarihi: tRows[0]?.guncelleme_tarihi ?? null });
  } catch (err) {
    console.error("hucreler PATCH error:", err);
    return NextResponse.json({ error: "Güncelleme başarısız." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    const { id, ids } = await req.json();
    const targetIds: number[] = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : id ? [Number(id)] : [];
    if (targetIds.length === 0) return NextResponse.json({ error: "Kayıt ID zorunludur." }, { status: 400 });

    const sql = getSql();
    const snapshots = me.sorumlu_ilce_id
      ? await sql`SELECT * FROM arizali_hucreler WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}`
      : await sql`SELECT * FROM arizali_hucreler WHERE id = ANY(${targetIds}::int[])`;

    if (snapshots.length === 0) {
      return NextResponse.json({ error: "Kayıt bulunamadı veya yetkiniz yok." }, { status: 404 });
    }
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('arizali_hucreler', ${Number(snapshots[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: snapshots.length > 1 ? "TOPLU_SİLME" : "SİLME", adet: snapshots.length, kayitlar: snapshots })}::jsonb)
    `;
    if (me.sorumlu_ilce_id) {
      await sql`DELETE FROM arizali_hucreler WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}`;
    } else {
      await sql`DELETE FROM arizali_hucreler WHERE id = ANY(${targetIds}::int[])`;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("hucreler DELETE error:", err);
    return NextResponse.json({ error: err instanceof Error ? `Kayıt silinemedi: ${err.message}` : "Kayıt silinemedi." }, { status: 500 });
  }
}
