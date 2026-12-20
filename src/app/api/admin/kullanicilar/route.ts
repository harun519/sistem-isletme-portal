import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser, hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 403 });

    const sql = getSql();
    const rows = await sql`
      SELECT u.id, u.ad_soyad, u.eposta, u.rol, u.sorumlu_ilce_id,
             i.ad AS sorumlu_ilce_ad, u.aktif, u.olusturma_tarihi
      FROM kullanicilar u
      LEFT JOIN ilceler i ON i.id = u.sorumlu_ilce_id
      ORDER BY u.rol ASC, u.ad_soyad ASC
    `;
    return NextResponse.json({ kullanicilar: rows });
  } catch (err) {
    console.error("admin kullanicilar GET error:", err);
    return NextResponse.json({ error: "Kullanıcılar alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin kullanıcı ekleyebilir." }, { status: 403 });

    const { ad_soyad, eposta, sifre, rol, sorumlu_ilce_id } = await req.json();
    if (!ad_soyad || !eposta || !sifre) {
      return NextResponse.json({ error: "Ad soyad, e-posta ve şifre zorunludur." }, { status: 400 });
    }
    if (String(sifre).length < 6) {
      return NextResponse.json({ error: "Şifre en az 6 karakter olmalıdır." }, { status: 400 });
    }
    const sifre_hash = hashPassword(String(sifre));
    const sql = getSql();
    const inserted = await sql`
      INSERT INTO kullanicilar (ad_soyad, eposta, rol, sorumlu_ilce_id, sifre_hash, aktif)
      VALUES (
        ${String(ad_soyad).trim()},
        ${String(eposta).trim().toLowerCase()},
        ${rol || "operator"},
        ${sorumlu_ilce_id ? Number(sorumlu_ilce_id) : null},
        ${sifre_hash},
        TRUE
      )
      RETURNING id
    `;
    return NextResponse.json({ ok: true, id: inserted[0].id }, { status: 201 });
  } catch (err: unknown) {
    console.error("admin kullanicilar POST error:", err);
    const msg = err instanceof Error ? err.message : "Kullanıcı eklenemedi.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin güncelleme yapabilir." }, { status: 403 });

    const { id, rol, aktif, sorumlu_ilce_id, yeni_sifre } = await req.json();
    if (!id) return NextResponse.json({ error: "Kullanıcı ID zorunludur." }, { status: 400 });

    const sql = getSql();
    if (yeni_sifre !== undefined && yeni_sifre !== null && String(yeni_sifre).trim() !== "") {
      if (String(yeni_sifre).length < 6) {
        return NextResponse.json({ error: "Yeni şifre en az 6 karakter olmalıdır." }, { status: 400 });
      }
      const sifre_hash = hashPassword(String(yeni_sifre));
      await sql`
        UPDATE kullanicilar
        SET sifre_hash = ${sifre_hash}
        WHERE id = ${id}
      `;
    }

    // Son aktif admin hesabının pasife alınmasını veya rolünün düşürülmesini engelle
    if ((rol !== undefined && rol !== "admin") || aktif === false) {
      const hedef = await sql`SELECT rol, aktif FROM kullanicilar WHERE id = ${id} LIMIT 1`;
      if (hedef.length > 0 && hedef[0].rol === "admin" && hedef[0].aktif) {
        const sayim = await sql`SELECT COUNT(*)::int AS adet FROM kullanicilar WHERE rol = 'admin' AND aktif = TRUE`;
        if (Number(sayim[0]?.adet || 0) <= 1) {
          return NextResponse.json({ error: "Sistemde en az bir aktif admin hesabı kalmalıdır." }, { status: 400 });
        }
      }
    }

    await sql`
      UPDATE kullanicilar
      SET rol = COALESCE(${rol ?? null}, rol),
          aktif = COALESCE(${aktif !== undefined ? Boolean(aktif) : null}, aktif),
          sorumlu_ilce_id = ${sorumlu_ilce_id === "" ? null : sorumlu_ilce_id !== undefined ? Number(sorumlu_ilce_id) : null}
      WHERE id = ${id}
    `;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("admin kullanicilar PATCH error:", err);
    return NextResponse.json({ error: "Kullanıcı güncellenemedi." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") return NextResponse.json({ error: "Sadece admin kullanıcı silebilir." }, { status: 403 });

    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: "Kullanıcı ID zorunludur." }, { status: 400 });
    if (id === me.id) {
      return NextResponse.json({ error: "Kendi aktif admin hesabınızı silemezsiniz." }, { status: 400 });
    }

    const sql = getSql();
    const hedef = await sql`SELECT rol, aktif FROM kullanicilar WHERE id = ${id} LIMIT 1`;
    if (hedef.length > 0 && hedef[0].rol === "admin" && hedef[0].aktif) {
      const sayim = await sql`SELECT COUNT(*)::int AS adet FROM kullanicilar WHERE rol = 'admin' AND aktif = TRUE`;
      if (Number(sayim[0]?.adet || 0) <= 1) {
        return NextResponse.json({ error: "Sistemdeki son aktif admin hesabı silinemez." }, { status: 400 });
      }
    }

    // Kullanıcının eklediği/güncellediği hiçbir kayıt silinmez; yalnızca kullanıcı bağı NULL yapılır
    await sql`UPDATE bekleyen_aydinlatmalar SET olusturan_id = NULL WHERE olusturan_id = ${id}`;
    await sql`UPDATE bekleyen_aydinlatmalar SET guncelleyen_id = NULL WHERE guncelleyen_id = ${id}`;
    await sql`UPDATE arizali_hucreler SET olusturan_id = NULL WHERE olusturan_id = ${id}`;
    await sql`UPDATE arizali_hucreler SET guncelleyen_id = NULL WHERE guncelleyen_id = ${id}`;
    await sql`UPDATE crm_surecleri SET olusturan_id = NULL WHERE olusturan_id = ${id}`;
    await sql`UPDATE crm_surecleri SET guncelleyen_id = NULL WHERE guncelleyen_id = ${id}`;
    await sql`UPDATE dinamik_kayitlar SET olusturan_id = NULL WHERE olusturan_id = ${id}`;
    await sql`UPDATE dinamik_kayitlar SET guncelleyen_id = NULL WHERE guncelleyen_id = ${id}`;
    await sql`UPDATE islem_loglari SET kullanici_id = NULL WHERE kullanici_id = ${id}`;
    await sql`DELETE FROM kullanicilar WHERE id = ${id}`;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("admin kullanicilar DELETE error:", err);
    return NextResponse.json({ error: "Kullanıcı silinemedi." }, { status: 500 });
  }
}
