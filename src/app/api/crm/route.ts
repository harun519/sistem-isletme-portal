import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

function normalizeDateParam(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso && iso[1] && iso[2] && iso[3]) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const tr = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (tr && tr[1] && tr[2] && tr[3]) return `${tr[3]}-${tr[2].padStart(2, "0")}-${tr[1].padStart(2, "0")}`;
  return null;
}

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const sql = getSql();
    const rows = me.sorumlu_ilce_id
      ? await sql`
          SELECT c.id, c.talep_no, COALESCE(i.ad, 'Tanımsız İlçe (' || c.ilce_id || ')') AS ilce, c.ilce_id, c.mahalle, c.trafo_adi,
                 TO_CHAR(c.talep_tarihi, 'DD.MM.YYYY') AS talep_tarihi,
                 c.surec, c.durum, c.aciklama, c.ek_alanlar, c.guncelleme_tarihi
          FROM crm_surecleri c
          LEFT JOIN ilceler i ON i.id = c.ilce_id
          WHERE c.ilce_id = ${me.sorumlu_ilce_id}
          ORDER BY c.talep_tarihi DESC NULLS LAST, c.id DESC
        `
      : await sql`
          SELECT c.id, c.talep_no, COALESCE(i.ad, 'Tanımsız İlçe (' || c.ilce_id || ')') AS ilce, c.ilce_id, c.mahalle, c.trafo_adi,
                 TO_CHAR(c.talep_tarihi, 'DD.MM.YYYY') AS talep_tarihi,
                 c.surec, c.durum, c.aciklama, c.ek_alanlar, c.guncelleme_tarihi
          FROM crm_surecleri c
          LEFT JOIN ilceler i ON i.id = c.ilce_id
          ORDER BY c.talep_tarihi DESC NULLS LAST, c.id DESC
        `;
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("crm GET error:", err);
    return NextResponse.json({ error: "CRM verileri alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    const body = await req.json();
    const { ek_alanlar: post_ek_alanlar, talep_no, ilce_id, mahalle, trafo_adi, talep_tarihi, surec, durum, aciklama } = body;
    const hedefIlce = me.sorumlu_ilce_id || Number(ilce_id);
    if (!talep_no || !hedefIlce || !surec) {
      return NextResponse.json({ error: "Talep No, İlçe ve Süreç zorunludur." }, { status: 400 });
    }
    const sql = getSql();
    const inserted = await sql`
      INSERT INTO crm_surecleri (talep_no, ilce_id, mahalle, trafo_adi, talep_tarihi, surec, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
      VALUES (
        ${String(talep_no).trim()},
        ${hedefIlce},
        ${mahalle || null},
        ${trafo_adi || null},
        ${normalizeDateParam(talep_tarihi)},
        ${String(surec).trim()},
        ${durum || "AÇIK"},
        ${aciklama || null},
        ${JSON.stringify(post_ek_alanlar || {})}::jsonb,
        ${me.id},
        ${me.id}
      )
      RETURNING id
    `;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('crm_surecleri', ${inserted[0].id}, ${me.id}, 'EKLEME', ${JSON.stringify(body)}::jsonb)
    `;
    return NextResponse.json({ ok: true, id: inserted[0].id }, { status: 201 });
  } catch (err: unknown) {
    console.error("crm POST error:", err);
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
    const { id, ids, ilce_id, talep_no, mahalle, trafo_adi, talep_tarihi, ek_alanlar, surec, durum, beklenen_guncelleme } = body;
    const temizTarih = normalizeDateParam(talep_tarihi);
    const targetIds: number[] = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : id ? [Number(id)] : [];
    if (targetIds.length === 0) return NextResponse.json({ error: "Kayıt ID zorunludur." }, { status: 400 });

    const sql = getSql();
    if (targetIds.length === 1 && beklenen_guncelleme) {
      const kontrol = await sql`SELECT guncelleme_tarihi FROM crm_surecleri WHERE id = ${targetIds[0]}`;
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
        UPDATE crm_surecleri
        SET talep_no = COALESCE(${talep_no ?? null}, talep_no),
            mahalle = COALESCE(${mahalle ?? null}, mahalle),
            trafo_adi = COALESCE(${trafo_adi ?? null}, trafo_adi),
            talep_tarihi = COALESCE(${temizTarih}, talep_tarihi),
            surec = COALESCE(${surec ?? null}, surec),
            durum = COALESCE(${durum ?? null}, durum),
            ek_alanlar = COALESCE(crm_surecleri.ek_alanlar, '{}'::jsonb) || ${JSON.stringify(ek_alanlar || {})}::jsonb,
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}
      `;
    } else {
      await sql`
        UPDATE crm_surecleri
        SET ilce_id = COALESCE(${yeniIlce}, ilce_id),
            talep_no = COALESCE(${talep_no ?? null}, talep_no),
            mahalle = COALESCE(${mahalle ?? null}, mahalle),
            trafo_adi = COALESCE(${trafo_adi ?? null}, trafo_adi),
            talep_tarihi = COALESCE(${temizTarih}, talep_tarihi),
            surec = COALESCE(${surec ?? null}, surec),
            durum = COALESCE(${durum ?? null}, durum),
            ek_alanlar = COALESCE(crm_surecleri.ek_alanlar, '{}'::jsonb) || ${JSON.stringify(ek_alanlar || {})}::jsonb,
            guncelleyen_id = ${me.id},
            guncelleme_tarihi = NOW()
        WHERE id = ANY(${targetIds}::int[])
      `;
    }
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('crm_surecleri', ${targetIds[0]}, ${me.id}, 'GÜNCELLEME', ${JSON.stringify(body)}::jsonb)
    `;
    const tRows = targetIds.length === 1
      ? await sql`SELECT guncelleme_tarihi FROM crm_surecleri WHERE id = ${targetIds[0]}`
      : [];
    return NextResponse.json({ ok: true, guncelleme_tarihi: tRows[0]?.guncelleme_tarihi ?? null });
  } catch (err) {
    console.error("crm PATCH error:", err);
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
      ? await sql`SELECT * FROM crm_surecleri WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}`
      : await sql`SELECT * FROM crm_surecleri WHERE id = ANY(${targetIds}::int[])`;

    if (snapshots.length === 0) {
      return NextResponse.json({ error: "Kayıt bulunamadı veya yetkiniz yok." }, { status: 404 });
    }
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES ('crm_surecleri', ${Number(snapshots[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: snapshots.length > 1 ? "TOPLU_SİLME" : "SİLME", adet: snapshots.length, kayitlar: snapshots })}::jsonb)
    `;
    if (me.sorumlu_ilce_id) {
      await sql`DELETE FROM crm_surecleri WHERE id = ANY(${targetIds}::int[]) AND ilce_id = ${me.sorumlu_ilce_id}`;
    } else {
      await sql`DELETE FROM crm_surecleri WHERE id = ANY(${targetIds}::int[])`;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("crm DELETE error:", err);
    return NextResponse.json({ error: err instanceof Error ? `Kayıt silinemedi: ${err.message}` : "Kayıt silinemedi." }, { status: 500 });
  }
}
