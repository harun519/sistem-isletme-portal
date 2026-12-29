import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const modul = req.nextUrl.searchParams.get("modul");
    if (!modul) return NextResponse.json({ rows: [] });

    const sql = getSql();
    const rows = me.sorumlu_ilce_id
      ? await sql`
          SELECT d.id, d.modul_kodu, d.ilce_id, i.ad AS ilce, d.veriler, d.guncelleme_tarihi
          FROM dinamik_kayitlar d
          LEFT JOIN ilceler i ON i.id = d.ilce_id
          WHERE d.modul_kodu = ${modul} AND d.ilce_id = ${me.sorumlu_ilce_id}
          ORDER BY d.id DESC
        `
      : await sql`
          SELECT d.id, d.modul_kodu, d.ilce_id, i.ad AS ilce, d.veriler, d.guncelleme_tarihi
          FROM dinamik_kayitlar d
          LEFT JOIN ilceler i ON i.id = d.ilce_id
          WHERE d.modul_kodu = ${modul}
          ORDER BY d.id DESC
        `;
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("dinamik kayitlar GET error:", err);
    return NextResponse.json({ rows: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    const { modul_kodu, ilce_id, veriler } = await req.json();
    if (!modul_kodu) return NextResponse.json({ error: "Modül kodu zorunludur." }, { status: 400 });

    const sql = getSql();
    const kayitVeri: Record<string, string> = { ...(veriler || {}) };

    let hedefIlce: number | null = me.sorumlu_ilce_id || (ilce_id ? Number(ilce_id) : null);
    if (!hedefIlce) {
      const ilceAlanlar = await sql`
        SELECT alan_kodu, alan_adi
        FROM dinamik_alanlar
        WHERE modul_kodu = ${String(modul_kodu)} AND aktif = TRUE
      `;
      const ilceKod = ilceAlanlar.find((a) => {
        const ad = String(a.alan_adi || "").trim().toLocaleUpperCase("tr-TR");
        const kod = String(a.alan_kodu || "");
        return ["ilce", "ilce_adi"].includes(kod) || ["İLÇE", "İLÇE ADI", "ILCE", "ILCE ADI"].includes(ad);
      })?.alan_kodu;
      const ilceDeger = ilceKod ? String(kayitVeri[String(ilceKod)] || "").trim() : "";
      if (ilceDeger) {
        const ilceRows = await sql`SELECT id, ad FROM ilceler`;
        const eslesen = ilceRows.find(
          (i) => String(i.ad).trim().toLocaleUpperCase("tr-TR") === ilceDeger.toLocaleUpperCase("tr-TR")
        );
        if (eslesen) hedefIlce = Number(eslesen.id);
      }
    }

    // Eğer modülde SIRA NO / SIRA NUMARASI alanı varsa ve boş bırakıldıysa otomatik numaralandır
    const alanRows = await sql`
      SELECT alan_kodu
      FROM dinamik_alanlar
      WHERE modul_kodu = ${String(modul_kodu)} AND aktif = TRUE
        AND alan_kodu IN ('sira_no', 'sira_numarasi', 'sira')
    `;
    for (const a of alanRows) {
      const kod = String(a.alan_kodu);
      if (!kayitVeri[kod] || String(kayitVeri[kod]).trim() === "") {
        const mevcutlar = await sql`
          SELECT veriler->>${kod} AS val
          FROM dinamik_kayitlar
          WHERE modul_kodu = ${String(modul_kodu)}
        `;
        let maks = 0;
        for (const m of mevcutlar) {
          const n = Number(String(m.val || "").replace(/[^0-9]/g, ""));
          if (Number.isFinite(n) && n > maks) maks = n;
        }
        kayitVeri[kod] = String(maks + 1);
      }
    }

    const inserted = await sql`
      INSERT INTO dinamik_kayitlar (modul_kodu, ilce_id, veriler, olusturan_id, guncelleyen_id)
      VALUES (${String(modul_kodu)}, ${hedefIlce}, ${JSON.stringify(kayitVeri)}::jsonb, ${me.id}, ${me.id})
      RETURNING id
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES (${String(modul_kodu)}, ${Number(inserted[0].id)}, ${me.id}, 'EKLEME', ${JSON.stringify(kayitVeri)}::jsonb)
    `;
    return NextResponse.json({ ok: true, id: inserted[0].id }, { status: 201 });
  } catch (err) {
    console.error("dinamik kayitlar POST error:", err);
    return NextResponse.json({ error: "Kayıt eklenemedi." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    const { id, ids, veriler, beklenen_guncelleme } = await req.json();
    const targetIds: number[] = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : id ? [Number(id)] : [];
    if (targetIds.length === 0) return NextResponse.json({ error: "Kayıt ID zorunludur." }, { status: 400 });

    const sql = getSql();
    const mevcut = await sql`SELECT modul_kodu, guncelleme_tarihi FROM dinamik_kayitlar WHERE id = ${targetIds[0]}`;
    if (targetIds.length === 1 && beklenen_guncelleme && mevcut.length > 0 && mevcut[0].guncelleme_tarihi) {
      const dbMs = new Date(String(mevcut[0].guncelleme_tarihi)).getTime();
      const bekMs = new Date(String(beklenen_guncelleme)).getTime();
      if (!Number.isNaN(dbMs) && !Number.isNaN(bekMs) && Math.abs(dbMs - bekMs) > 1000) {
        return NextResponse.json({ error: "Bu kayıt siz açtıktan sonra başka bir kullanıcı tarafından güncellendi. Lütfen yenileyip tekrar deneyin." }, { status: 409 });
      }
    }
    const mk = mevcut[0]?.modul_kodu || "dinamik";
    let yeniIlce: number | null = null;
    if (!me.sorumlu_ilce_id && veriler) {
      if (mk) {
        const ilceAlanlar = await sql`SELECT alan_kodu, alan_adi FROM dinamik_alanlar WHERE modul_kodu = ${String(mk)} AND aktif = TRUE`;
        const ilceKod = ilceAlanlar.find((a) => {
          const ad = String(a.alan_adi || "").trim().toLocaleUpperCase("tr-TR");
          const kod = String(a.alan_kodu || "");
          return ["ilce", "ilce_adi", "i_lce", "i_l_e"].includes(kod) || ["İLÇE", "İLÇE ADI", "ILCE", "ILCE ADI"].includes(ad);
        })?.alan_kodu;
        const ilceDeger = ilceKod ? String(veriler[String(ilceKod)] || "").trim() : "";
        if (ilceDeger) {
          const ilceRows = await sql`SELECT id, ad FROM ilceler`;
          const eslesen = ilceRows.find((i) => String(i.ad).trim().toLocaleUpperCase("tr-TR") === ilceDeger.toLocaleUpperCase("tr-TR"));
          if (eslesen) yeniIlce = Number(eslesen.id);
        }
      }
    }
    if (me.sorumlu_ilce_id) {
      await sql`
        UPDATE dinamik_kayitlar
        SET veriler = veriler || ${JSON.stringify(veriler || {})}::jsonb,
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}
      `;
    } else {
      await sql`
        UPDATE dinamik_kayitlar
        SET ilce_id = COALESCE(${yeniIlce}, ilce_id),
            veriler = veriler || ${JSON.stringify(veriler || {})}::jsonb,
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE id = ANY(${targetIds}::int[])
      `;
    }
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES (${String(mk)}, ${targetIds[0]}, ${me.id}, 'GÜNCELLEME', ${JSON.stringify({ adet: targetIds.length, veriler })}::jsonb)
    `;
    const tRows = targetIds.length === 1
      ? await sql`SELECT guncelleme_tarihi FROM dinamik_kayitlar WHERE id = ${targetIds[0]}`
      : [];
    return NextResponse.json({ ok: true, guncelleme_tarihi: tRows[0]?.guncelleme_tarihi ?? null });
  } catch (err) {
    console.error("dinamik kayitlar PATCH error:", err);
    return NextResponse.json({ error: "Güncellenemedi." }, { status: 500 });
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
      ? await sql`SELECT * FROM dinamik_kayitlar WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}`
      : await sql`SELECT * FROM dinamik_kayitlar WHERE id = ANY(${targetIds}::int[])`;

    if (snapshots.length === 0) {
      return NextResponse.json({ error: "Kayıt bulunamadı veya yetkiniz yok." }, { status: 404 });
    }
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES (${String(snapshots[0].modul_kodu || "dinamik")}, ${Number(snapshots[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: snapshots.length > 1 ? "TOPLU_SİLME" : "SİLME", adet: snapshots.length, kayitlar: snapshots })}::jsonb)
    `;
    if (me.sorumlu_ilce_id) {
      await sql`DELETE FROM dinamik_kayitlar WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}`;
    } else {
      await sql`DELETE FROM dinamik_kayitlar WHERE id = ANY(${targetIds}::int[])`;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("dinamik kayitlar DELETE error:", err);
    return NextResponse.json({ error: err instanceof Error ? `Kayıt silinemedi: ${err.message}` : "Kayıt silinemedi." }, { status: 500 });
  }
}
