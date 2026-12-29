import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

function normTr(s: string): string {
  return s.trim().toLocaleUpperCase("tr-TR").replace(/\s+/g, " ");
}

function normKey(s: string): string {
  return s
    .trim()
    .toLocaleUpperCase("tr-TR")
    .replace(/İ/g, "I")
    .replace(/Ş/g, "S")
    .replace(/Ğ/g, "G")
    .replace(/Ü/g, "U")
    .replace(/Ö/g, "O")
    .replace(/Ç/g, "C")
    .replace(/[^A-Z0-9]/g, "");
}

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

function parseDateValue(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // DD.MM.YYYY or DD/MM/YYYY
  const m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (m) {
    const dd = m[1].padStart(2, "0");
    const mm = m[2].padStart(2, "0");
    return `${m[3]}-${mm}-${dd}`;
  }
  return null;
}

const BUILTIN_FIELD_ALIASES: Record<string, Record<string, string[]>> = {
  crm: {
    talep_no: ["TALEPNO", "TALEPNUMARASI", "BASVURUNO", "NO", "ID"],
    ilce: ["ILCE", "ILCEADI", "BIRIM"],
    mahalle: ["MAHALLE", "MAHALLEADI", "KOY"],
    trafo_adi: ["TRAFOADI", "TRAFO", "TRAFOISMI", "TM"],
    talep_tarihi: ["TALEPTARIHI", "TARIH", "BASVURUTARIHI"],
    surec: ["SUREC", "ISLEM", "KONU", "TALEPKONUSU"],
    durum: ["DURUM", "STATU"],
    aciklama: ["ACIKLAMA", "NOT", "NOTLAR", "DETAY"],
  },
  aydinlatma: {
    is_emri_no: ["ISEMRINO", "ISEMRI", "BILDIRIMNO", "ISNO", "NO"],
    ilce: ["ILCE", "ILCEADI", "BIRIM"],
    adres: ["ADRES", "KONUM", "MAHALLE", "YER"],
    bekleme_suresi_gun: ["BEKLEMESURESI", "BEKLEMESURESIGUN", "BEKLEME", "GUN", "BEKLEMEGUN"],
    durum: ["DURUM", "STATU"],
    aciklama: ["ACIKLAMA", "NOT", "NOTLAR", "DETAY"],
  },
  hucreler: {
    sira_no: ["SIRANO", "SIRA"],
    ilce: ["ILCE", "ILCEADI", "BIRIM"],
    trafo_id: ["TRAFOID", "TRAFOKODU", "TRID"],
    trafo_adi: ["TRAFOADI", "TRAFO", "TRAFOISMI", "TRADI"],
    hucre_tipi: ["HUCRETIPI", "TIP", "HUCRE"],
    durum: ["DURUM", "STATU"],
    aciklama: ["ACIKLAMA", "NOT", "NOTLAR", "DETAY"],
  },
};

const MODUL_LOG_KODU: Record<string, string> = {
  crm: "crm_surecleri",
  aydinlatma: "bekleyen_aydinlatmalar",
  hucreler: "arizali_hucreler",
};

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    if (me.sorumlu_ilce_id) {
      return NextResponse.json({ error: "Toplu Excel yükleme sadece tüm ilçelere yetkili kullanıcılar tarafından yapılabilir." }, { status: 403 });
    }

    const body = await req.json();
    const modul = String(body?.modul || "").trim();
    const headers = Array.isArray(body?.headers) ? (body.headers as string[]) : [];
    const rows = Array.isArray(body?.rows) ? (body.rows as Record<string, string>[]) : [];
    const mod: "ekle" | "yenile" = body?.mod === "yenile" ? "yenile" : "ekle";
    const otomatikSutun = body?.otomatikSutun !== false;

    if (!["crm", "aydinlatma", "hucreler"].includes(modul)) {
      return NextResponse.json({ error: "Geçersiz modül." }, { status: 400 });
    }
    if (rows.length === 0) {
      return NextResponse.json({ error: "Yüklenecek geçerli satır bulunamadı." }, { status: 400 });
    }

    const sql = getSql();

    // Mevcut özel alanları (dinamik_alanlar) çek
    const mevcutAlanlar = await sql`
      SELECT id, alan_kodu, alan_adi, sira
      FROM dinamik_alanlar
      WHERE modul_kodu = ${modul} AND aktif = TRUE
      ORDER BY sira ASC, id ASC
    `;

    const builtinAliasToField = new Map<string, string>();
    const aliases = BUILTIN_FIELD_ALIASES[modul] || {};
    Object.entries(aliases).forEach(([field, list]) => {
      list.forEach((a) => builtinAliasToField.set(a, field));
    });

    const headerToBuiltin = new Map<string, string>();
    const headerToEkKod = new Map<string, string>();
    const ekNormMap = new Map<string, string>();
    let maxSira = 0;

    mevcutAlanlar.forEach((a) => {
      const kod = String(a.alan_kodu);
      const ad = String(a.alan_adi);
      ekNormMap.set(normKey(kod), kod);
      ekNormMap.set(normKey(ad), kod);
      const s = Number(a.sira || 0);
      if (s > maxSira) maxSira = s;
    });

    const tumBasliklar =
      headers.length > 0 ? headers : Array.from(new Set(rows.flatMap((r) => Object.keys(r || {}))));

    let eklenenSutunlar = 0;
    for (let i = 0; i < tumBasliklar.length; i++) {
      const rawH = String(tumBasliklar[i] || "").trim();
      if (!rawH) continue;
      const nk = normKey(rawH);

      // Önce özel alan eşleşmesine bak (ör. kullanıcı ILCE / ISLETME / TRAFO İSMİ gibi özel sütun eklemiş olabilir)
      const existingEkKod = ekNormMap.get(nk);
      if (existingEkKod) {
        headerToEkKod.set(rawH, existingEkKod);
      }

      // Yerleşik sütun eşleşmesine bak
      const builtinField = builtinAliasToField.get(nk);
      if (builtinField) {
        headerToBuiltin.set(rawH, builtinField);
        continue;
      }

      if (existingEkKod) {
        continue;
      }

      if (otomatikSutun) {
        const yeniKod = slugify(rawH) || `alan_${Date.now()}_${i}`;
        maxSira += 1;
        await sql`
          INSERT INTO dinamik_alanlar (modul_kodu, alan_kodu, alan_adi, alan_tipi, secenekler, sira, aktif)
          VALUES (${modul}, ${yeniKod}, ${rawH.toLocaleUpperCase("tr-TR")}, 'text', '[]'::jsonb, ${maxSira}, TRUE)
          ON CONFLICT (modul_kodu, alan_kodu) DO UPDATE
          SET aktif = TRUE
        `;
        ekNormMap.set(nk, yeniKod);
        ekNormMap.set(normKey(yeniKod), yeniKod);
        headerToEkKod.set(rawH, yeniKod);
        eklenenSutunlar++;
      }
    }

    // İlçeleri çek
    const ilceRows = await sql`SELECT id, ad FROM ilceler ORDER BY id ASC`;
    const ilceMap = new Map<string, number>();
    ilceRows.forEach((i) => {
      ilceMap.set(normTr(String(i.ad)), Number(i.id));
    });
    const varsayilanIlceId = Number(ilceRows[0]?.id || 0);

    // Eğer mod yenile ise sadece admin izinli ve mevcut kayıtları temizle
    let silinen = 0;
    if (mod === "yenile") {
      if (me.rol !== "admin") {
        return NextResponse.json({ error: "Mevcut kayıtları silip yenileme işlemini sadece yöneticiler yapabilir." }, { status: 403 });
      }
      const logTbl = MODUL_LOG_KODU[modul] || modul;
      if (modul === "crm") {
        const snaps = me.sorumlu_ilce_id
          ? await sql`SELECT * FROM crm_surecleri WHERE ilce_id = ${me.sorumlu_ilce_id}`
          : await sql`SELECT * FROM crm_surecleri`;
        if (snaps.length > 0) {
          await sql`
            INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
            VALUES (${logTbl}, ${Number(snaps[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: "EXCEL_YENILEME", adet: snaps.length, kayitlar: snaps })}::jsonb)
          `;
          if (me.sorumlu_ilce_id) await sql`DELETE FROM crm_surecleri WHERE ilce_id = ${me.sorumlu_ilce_id}`;
          else await sql`DELETE FROM crm_surecleri`;
          silinen = snaps.length;
        }
      } else if (modul === "aydinlatma") {
        const snaps = me.sorumlu_ilce_id
          ? await sql`SELECT * FROM bekleyen_aydinlatmalar WHERE ilce_id = ${me.sorumlu_ilce_id}`
          : await sql`SELECT * FROM bekleyen_aydinlatmalar`;
        if (snaps.length > 0) {
          await sql`
            INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
            VALUES (${logTbl}, ${Number(snaps[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: "EXCEL_YENILEME", adet: snaps.length, kayitlar: snaps })}::jsonb)
          `;
          if (me.sorumlu_ilce_id) await sql`DELETE FROM bekleyen_aydinlatmalar WHERE ilce_id = ${me.sorumlu_ilce_id}`;
          else await sql`DELETE FROM bekleyen_aydinlatmalar`;
          silinen = snaps.length;
        }
      } else if (modul === "hucreler") {
        const snaps = me.sorumlu_ilce_id
          ? await sql`SELECT * FROM arizali_hucreler WHERE ilce_id = ${me.sorumlu_ilce_id}`
          : await sql`SELECT * FROM arizali_hucreler`;
        if (snaps.length > 0) {
          await sql`
            INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
            VALUES (${logTbl}, ${Number(snaps[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: "EXCEL_YENILEME", adet: snaps.length, kayitlar: snaps })}::jsonb)
          `;
          if (me.sorumlu_ilce_id) await sql`DELETE FROM arizali_hucreler WHERE ilce_id = ${me.sorumlu_ilce_id}`;
          else await sql`DELETE FROM arizali_hucreler`;
          silinen = snaps.length;
        }
      }
    }

    const batchPayload: Record<string, unknown>[] = [];
    let atlanan = 0;

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const rawRow = rows[rIdx] || {};
      const builtinVals: Record<string, string> = {};
      const ekAlanlar: Record<string, string> = {};
      let ilceAdiDeger = "";

      for (const [hKey, val] of Object.entries(rawRow)) {
        const strVal = String(val ?? "").trim();
        if (strVal === "") continue;

        const nk = normKey(hKey);
        if (["ILCE", "ILCEADI", "BIRIM"].includes(nk)) {
          ilceAdiDeger = strVal;
        }

        const bf = headerToBuiltin.get(hKey) || builtinAliasToField.get(nk);
        if (bf) {
          builtinVals[bf] = strVal;
        }

        const ek = headerToEkKod.get(hKey) || ekNormMap.get(nk);
        if (ek) {
          ekAlanlar[ek] = strVal;
        }
      }

      if (Object.keys(builtinVals).length === 0 && Object.keys(ekAlanlar).length === 0) {
        atlanan++;
        continue;
      }

      const matchedIlceId = ilceAdiDeger ? ilceMap.get(normTr(ilceAdiDeger)) : undefined;
      if (me.sorumlu_ilce_id && matchedIlceId && matchedIlceId !== me.sorumlu_ilce_id) {
        atlanan++;
        continue;
      }
      const hedefIlce = me.sorumlu_ilce_id || matchedIlceId || varsayilanIlceId;
      if (!hedefIlce) {
        atlanan++;
        continue;
      }

      if (modul === "crm") {
        batchPayload.push({
          talep_no: builtinVals.talep_no || `IMP-${Date.now()}-${rIdx + 1}`,
          ilce_id: hedefIlce,
          mahalle: builtinVals.mahalle || null,
          trafo_adi: builtinVals.trafo_adi || null,
          talep_tarihi: builtinVals.talep_tarihi ? parseDateValue(builtinVals.talep_tarihi) : null,
          surec: builtinVals.surec || "-",
          durum: builtinVals.durum || "AÇIK",
          aciklama: builtinVals.aciklama || null,
          ek_alanlar: ekAlanlar,
        });
      } else if (modul === "aydinlatma") {
        batchPayload.push({
          is_emri_no: builtinVals.is_emri_no || `IMP-${Date.now()}-${rIdx + 1}`,
          ilce_id: hedefIlce,
          adres: builtinVals.adres || null,
          bekleme_suresi_gun: Number(String(builtinVals.bekleme_suresi_gun || "0").replace(/[^0-9]/g, "")) || 0,
          durum: builtinVals.durum || "BEKLEMEDE",
          aciklama: builtinVals.aciklama || null,
          ek_alanlar: ekAlanlar,
        });
      } else if (modul === "hucreler") {
        batchPayload.push({
          sira_no: builtinVals.sira_no ? Number(builtinVals.sira_no.replace(/[^0-9]/g, "")) || null : null,
          ilce_id: hedefIlce,
          trafo_id: builtinVals.trafo_id || "-",
          trafo_adi: builtinVals.trafo_adi || "-",
          hucre_tipi: builtinVals.hucre_tipi || "-",
          durum: builtinVals.durum || "ARIZALI",
          aciklama: builtinVals.aciklama || null,
          ek_alanlar: ekAlanlar,
        });
      }
    }

    const eklenen = batchPayload.length;
    if (eklenen > 0) {
      if (modul === "crm") {
        await sql`
          INSERT INTO crm_surecleri (talep_no, ilce_id, mahalle, trafo_adi, talep_tarihi, surec, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
          SELECT
            elem->>'talep_no',
            (elem->>'ilce_id')::int,
            NULLIF(elem->>'mahalle', ''),
            NULLIF(elem->>'trafo_adi', ''),
            NULLIF(elem->>'talep_tarihi', '')::date,
            COALESCE(NULLIF(elem->>'surec', ''), '-'),
            COALESCE(NULLIF(elem->>'durum', ''), 'AÇIK'),
            NULLIF(elem->>'aciklama', ''),
            COALESCE(elem->'ek_alanlar', '{}'::jsonb),
            ${me.id},
            ${me.id}
          FROM jsonb_array_elements(${JSON.stringify(batchPayload)}::jsonb) AS elem
          ON CONFLICT (talep_no) DO UPDATE SET
            ilce_id = EXCLUDED.ilce_id,
            mahalle = COALESCE(EXCLUDED.mahalle, crm_surecleri.mahalle),
            trafo_adi = COALESCE(EXCLUDED.trafo_adi, crm_surecleri.trafo_adi),
            talep_tarihi = COALESCE(EXCLUDED.talep_tarihi, crm_surecleri.talep_tarihi),
            surec = EXCLUDED.surec,
            durum = EXCLUDED.durum,
            aciklama = COALESCE(EXCLUDED.aciklama, crm_surecleri.aciklama),
            ek_alanlar = COALESCE(crm_surecleri.ek_alanlar, '{}'::jsonb) || EXCLUDED.ek_alanlar,
            guncelleyen_id = EXCLUDED.guncelleyen_id
        `;
      } else if (modul === "aydinlatma") {
        await sql`
          INSERT INTO bekleyen_aydinlatmalar (is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
          SELECT
            elem->>'is_emri_no',
            (elem->>'ilce_id')::int,
            NULLIF(elem->>'adres', ''),
            COALESCE((elem->>'bekleme_suresi_gun')::int, 0),
            COALESCE(NULLIF(elem->>'durum', ''), 'BEKLEMEDE'),
            NULLIF(elem->>'aciklama', ''),
            COALESCE(elem->'ek_alanlar', '{}'::jsonb),
            ${me.id},
            ${me.id}
          FROM jsonb_array_elements(${JSON.stringify(batchPayload)}::jsonb) AS elem
        `;
      } else if (modul === "hucreler") {
        await sql`
          INSERT INTO arizali_hucreler (sira_no, ilce_id, trafo_id, trafo_adi, hucre_tipi, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
          SELECT
            NULLIF(elem->>'sira_no', '')::int,
            (elem->>'ilce_id')::int,
            COALESCE(NULLIF(elem->>'trafo_id', ''), '-'),
            COALESCE(NULLIF(elem->>'trafo_adi', ''), '-'),
            COALESCE(NULLIF(elem->>'hucre_tipi', ''), '-'),
            COALESCE(NULLIF(elem->>'durum', ''), 'ARIZALI'),
            NULLIF(elem->>'aciklama', ''),
            COALESCE(elem->'ek_alanlar', '{}'::jsonb),
            ${me.id},
            ${me.id}
          FROM jsonb_array_elements(${JSON.stringify(batchPayload)}::jsonb) AS elem
        `;
      }
    }

    const logModul = MODUL_LOG_KODU[modul] || modul;
    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES (${logModul}, 0, ${me.id}, 'EKLEME', ${JSON.stringify({ kaynak: "EXCEL_YÜKLEME", mod, eklenen, silinen, atlanan, eklenenSutunlar })}::jsonb)
    `;

    return NextResponse.json({
      ok: true,
      eklenen,
      silinen,
      atlanan,
      eklenenSutunlar,
    });
  } catch (err) {
    console.error("modul import error:", err);
    return NextResponse.json({ error: "Excel verileri aktarılırken hata oluştu." }, { status: 500 });
  }
}
