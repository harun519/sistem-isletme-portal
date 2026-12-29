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
          SELECT b.id, b.is_emri_no, COALESCE(i.ad, 'Tanımsız İlçe (' || b.ilce_id || ')') AS ilce, b.ilce_id, b.adres,
                 b.bekleme_suresi_gun, b.durum, b.aciklama, b.ek_alanlar, b.guncelleme_tarihi
          FROM bekleyen_aydinlatmalar b
          LEFT JOIN ilceler i ON i.id = b.ilce_id
          WHERE b.ilce_id = ${me.sorumlu_ilce_id}
          ORDER BY b.bekleme_suresi_gun DESC, b.id DESC
        `
      : await sql`
          SELECT b.id, b.is_emri_no, COALESCE(i.ad, 'Tanımsız İlçe (' || b.ilce_id || ')') AS ilce, b.ilce_id, b.adres,
                 b.bekleme_suresi_gun, b.durum, b.aciklama, b.ek_alanlar, b.guncelleme_tarihi
          FROM bekleyen_aydinlatmalar b
          LEFT JOIN ilceler i ON i.id = b.ilce_id
          ORDER BY b.bekleme_suresi_gun DESC, b.id DESC
        `;
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("aydinlatma GET error:", err);
    return NextResponse.json({ error: "Aydınlatma verileri alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    const body = await req.json();
    const { ek_alanlar: post_ek_alanlar, is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama } = body;
    const hedefIlce = me.sorumlu_ilce_id || Number(ilce_id);
    if (!is_emri_no || !hedefIlce) {
      return NextResponse.json({ error: "İş emri no ve ilçe zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    const inserted = await sql`
      INSERT INTO bekleyen_aydinlatmalar (is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
      VALUES (${String(is_emri_no).trim()}, ${hedefIlce}, ${adres || null}, ${Number(bekleme_suresi_gun || 0)}, ${durum || "BEKLEMEDE"}, ${aciklama || null}, ${JSON.stringify(post_ek_alanlar || {})}::jsonb, ${me.id}, ${me.id})
      RETURNING id
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('bekleyen_aydinlatmalar', ${inserted[0].id}, ${me.id}, 'EKLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true, id: inserted[0].id }, { status: 201 });
  } catch (err: unknown) {
    console.error("aydinlatma POST error:", err);
    const msg = err instanceof Error ? err.message : "Kayıt eklenemedi.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    const body = await req.json();
    const { id, ids, ilce_id, is_emri_no, adres, bekleme_suresi_gun, ek_alanlar, durum, aciklama, beklenen_guncelleme } = body;
    const targetIds: number[] = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : id ? [Number(id)] : [];
    if (targetIds.length === 0) return NextResponse.json({ error: "Kayıt ID zorunludur." }, { status: 400 });

    const sql = getSql();
    if (targetIds.length === 1 && beklenen_guncelleme) {
      const kontrol = await sql`SELECT guncelleme_tarihi FROM bekleyen_aydinlatmalar WHERE id = ${targetIds[0]}`;
      if (kontrol.length > 0 && kontrol[0].guncelleme_tarihi) {
        const dbMs = new Date(String(kontrol[0].guncelleme_tarihi)).getTime();
        const bekMs = new Date(String(beklenen_guncelleme)).getTime();
        if (!Number.isNaN(dbMs) && !Number.isNaN(bekMs) && Math.abs(dbMs - bekMs) > 1000) {
          return NextResponse.json({ error: "Bu kayıt siz açtıktan sonra başka bir kullanıcı tarafından güncellendi. Lütfen yenileyip tekrar deneyin." }, { status: 409 });
        }
      }
    }
    const yeniIlce = !me.sorumlu_ilce_id && ilce_id ? Number(ilce_id) : null;
    const bekleme = bekleme_suresi_gun !== undefined && bekleme_suresi_gun !== "" ? Number(bekleme_suresi_gun) : null;
    if (me.sorumlu_ilce_id) {
      await sql`
        UPDATE bekleyen_aydinlatmalar
        SET is_emri_no = COALESCE(${is_emri_no ?? null}, is_emri_no),
            adres = COALESCE(${adres ?? null}, adres),
            bekleme_suresi_gun = COALESCE(${bekleme}, bekleme_suresi_gun),
            durum = COALESCE(${durum ?? null}, durum),
            aciklama = COALESCE(${aciklama ?? null}, aciklama),
            ek_alanlar = COALESCE(bekleyen_aydinlatmalar.ek_alanlar, '{}'::jsonb) || ${JSON.stringify(ek_alanlar || {})}::jsonb,
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}
      `;
    } else {
      await sql`
        UPDATE bekleyen_aydinlatmalar
        SET ilce_id = COALESCE(${yeniIlce}, ilce_id),
            is_emri_no = COALESCE(${is_emri_no ?? null}, is_emri_no),
            adres = COALESCE(${adres ?? null}, adres),
            bekleme_suresi_gun = COALESCE(${bekleme}, bekleme_suresi_gun),
            durum = COALESCE(${durum ?? null}, durum),
            aciklama = COALESCE(${aciklama ?? null}, aciklama),
            ek_alanlar = COALESCE(bekleyen_aydinlatmalar.ek_alanlar, '{}'::jsonb) || ${JSON.stringify(ek_alanlar || {})}::jsonb,
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE id = ANY(${targetIds}::int[])
      `;
    }
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('bekleyen_aydinlatmalar', ${targetIds[0]}, ${me.id}, 'GÜNCELLEME', ${JSON.stringify(body)}::jsonb)
    `;
    const tRows = targetIds.length === 1
      ? await sql`SELECT guncelleme_tarihi FROM bekleyen_aydinlatmalar WHERE id = ${targetIds[0]}`
      : [];
    return NextResponse.json({ ok: true, guncelleme_tarihi: tRows[0]?.guncelleme_tarihi ?? null });
  } catch (err) {
    console.error("aydinlatma PATCH error:", err);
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
      ? await sql`SELECT * FROM bekleyen_aydinlatmalar WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}`
      : await sql`SELECT * FROM bekleyen_aydinlatmalar WHERE id = ANY(${targetIds}::int[])`;

    if (snapshots.length === 0) {
      return NextResponse.json({ error: "Kayıt bulunamadı veya yetkiniz yok." }, { status: 404 });
    }
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('bekleyen_aydinlatmalar', ${Number(snapshots[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: snapshots.length > 1 ? "TOPLU_SİLME" : "SİLME", adet: snapshots.length, kayitlar: snapshots })}::jsonb)
    `;
    if (me.sorumlu_ilce_id) {
      await sql`DELETE FROM bekleyen_aydinlatmalar WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}`;
    } else {
      await sql`DELETE FROM bekleyen_aydinlatmalar WHERE id = ANY(${targetIds}::int[])`;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("aydinlatma DELETE error:", err);
    return NextResponse.json({ error: err instanceof Error ? `Kayıt silinemedi: ${err.message}` : "Kayıt silinemedi." }, { status: 500 });
  }
}
