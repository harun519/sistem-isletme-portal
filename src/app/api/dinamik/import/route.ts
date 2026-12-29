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
    .replace(/İ/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 45);
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  if (me.rol === "izleyici") return NextResponse.json({ error: "Görüntüleyici rolü yalnızca okuma yapabilir." }, { status: 403 });
    if (me.sorumlu_ilce_id) {
      return NextResponse.json({ error: "Toplu Excel yükleme sadece tüm ilçelere yetkili kullanıcılar tarafından yapılabilir." }, { status: 403 });
    }

    const body = await req.json();
    const modulKodu = String(body?.modul_kodu || "").trim();
    const headers = Array.isArray(body?.headers) ? (body.headers as string[]) : [];
    const rows = Array.isArray(body?.rows) ? (body.rows as Record<string, string>[]) : [];
    const mod: "ekle" | "yenile" = body?.mod === "yenile" ? "yenile" : "ekle";
    const otomatikSutun = body?.otomatikSutun !== false;
    const columnMap = body?.columnMap && typeof body.columnMap === "object" ? (body.columnMap as Record<string, string>) : {};

    if (!modulKodu) {
      return NextResponse.json({ error: "Modül kodu zorunludur." }, { status: 400 });
    }
    if (rows.length === 0) {
      return NextResponse.json({ error: "Yüklenecek geçerli satır bulunamadı." }, { status: 400 });
    }

    const sql = getSql();

    // Mevcut alanları çek
    const mevcutAlanlar = await sql`
      SELECT id, alan_kodu, alan_adi, alan_tipi, secenekler, sira
      FROM dinamik_alanlar
      WHERE modul_kodu = ${modulKodu} AND aktif = TRUE
      ORDER BY sira ASC, id ASC
    `;

    const headerToAlanKodu = new Map<string, string>();
    const alanNormMap = new Map<string, string>();
    const alanSecenekMap = new Map<string, string[]>();
    const usedKods = new Set<string>();
    const kullanilanMevcutKodlar = new Set<string>();
    let maxSira = 0;

    const toTokens = (str: string): string[] => {
      const stopWords = new Set(["VAR", "YOK", "ADI", "MUDURLUGU", "BILGISI", "DEGERI", "MI", "MU"]);
      return str
        .trim()
        .toLocaleUpperCase("tr-TR")
        .replace(/İ/g, "I")
        .replace(/Ş/g, "S")
        .replace(/Ğ/g, "G")
        .replace(/Ü/g, "U")
        .replace(/Ö/g, "O")
        .replace(/Ç/g, "C")
        .split(/[^A-Z0-9]+/)
        .map((t) => t.replace(/^(HATT)IN$/, "$1").replace(/^(DIRE)GIN$/, "$1K").replace(/^(TRAFO)NUN$/, "$1"))
        .filter((t) => t.length >= 2 && !stopWords.has(t));
    };

    const aliasList: Array<{ keys: string[]; match: (nk: string) => boolean }> = [
      { keys: ["SNO", "SIRANO", "SIRA", "SN"], match: (nk) => ["SNO", "SIRANO", "SIRANUMARASI", "SIRA", "SN"].includes(nk) },
      { keys: ["ISLETME", "ISLETMEMUDURLUGU", "ISLETMEADI"], match: (nk) => nk.startsWith("ISLETME") },
      { keys: ["HATTERTIBI", "HATTINTERTIBI"], match: (nk) => nk.includes("TERTIB") },
      { keys: ["ULASIMDURUMU", "ULASIMDURUMUVARYOK", "ULASIM"], match: (nk) => nk.startsWith("ULASIM") },
      { keys: ["ILCE", "ILCEADI"], match: (nk) => nk === "ILCE" || nk === "ILCEADI" },
      { keys: ["MAHALLE", "MAHALLEKOY", "MAHALLEADI"], match: (nk) => nk.startsWith("MAHALLE") },
    ];

    const findBestMatch = (rawH: string): string | undefined => {
      const nk = normKey(rawH);
      const exact = alanNormMap.get(nk);
      if (exact) return exact;

      // 1. Bilinen Türkçe başlık eşanlamlıları
      for (const grp of aliasList) {
        if (grp.match(nk)) {
          for (const a of mevcutAlanlar) {
            const kod = String(a.alan_kodu);
            if (kullanilanMevcutKodlar.has(kod)) continue;
            if (grp.match(normKey(String(a.alan_adi))) || grp.match(normKey(kod))) {
              return kod;
            }
          }
        }
      }

      // 2. Kelime örtüşmesi (örn: "ULAŞIM DURUMU VAR/YOK" -> "ULAŞIM DURUMU")
      const hTokens = toTokens(rawH);
      if (hTokens.length >= 1) {
        let bestKod: string | undefined;
        let bestScore = 0;
        for (const a of mevcutAlanlar) {
          const kod = String(a.alan_kodu);
          if (kullanilanMevcutKodlar.has(kod)) continue;
          const aTokens = toTokens(String(a.alan_adi));
          if (aTokens.length === 0) continue;
          const overlap = aTokens.filter((t) => hTokens.includes(t)).length;
          if (overlap === aTokens.length && aTokens.length >= 2) {
            const score = overlap / Math.max(hTokens.length, aTokens.length);
            if (score > bestScore) {
              bestScore = score;
              bestKod = kod;
            }
          }
        }
        if (bestKod) return bestKod;
      }

      return undefined;
    };

    mevcutAlanlar.forEach((a) => {
      const kod = String(a.alan_kodu);
      const ad = String(a.alan_adi);
      usedKods.add(kod);
      alanNormMap.set(normKey(kod), kod);
      alanNormMap.set(normKey(ad), kod);
      if (String(a.alan_tipi) === "select" && Array.isArray(a.secenekler)) {
        alanSecenekMap.set(
          kod,
          (a.secenekler as unknown[]).map((x) => String(x || "").trim()).filter(Boolean)
        );
      }
      const s = Number(a.sira || 0);
      if (s > maxSira) maxSira = s;
    });

    let eklenenSutunlar = 0;
    const tumBasliklar =
      headers.length > 0 ? headers : Array.from(new Set(rows.flatMap((r) => Object.keys(r || {}))));

    const yeniAlanPayload: Array<{ alan_kodu: string; alan_adi: string; sira: number }> = [];
    for (let i = 0; i < tumBasliklar.length; i++) {
      const rawH = String(tumBasliklar[i] || "").trim();
      if (!rawH) continue;
      const nk = normKey(rawH);
      const manualTarget = String(columnMap[rawH] || "").trim();
      if (manualTarget === "__skip__") continue;
      const existingKod =
        manualTarget && manualTarget !== "__new__" && usedKods.has(manualTarget)
          ? manualTarget
          : manualTarget === "__new__"
          ? undefined
          : findBestMatch(rawH);
      if (existingKod) kullanilanMevcutKodlar.add(existingKod);
      if (existingKod) {
        headerToAlanKodu.set(rawH, existingKod);
      } else if (otomatikSutun) {
        const baseKod = slugify(rawH) || `alan_${i + 1}`;
        let yeniKod = baseKod;
        let suffix = 2;
        while (usedKods.has(yeniKod)) {
          yeniKod = `${baseKod.slice(0, 40)}_${suffix++}`;
        }
        usedKods.add(yeniKod);
        maxSira += 1;
        yeniAlanPayload.push({
          alan_kodu: yeniKod,
          alan_adi: rawH.toLocaleUpperCase("tr-TR").slice(0, 120),
          sira: maxSira,
        });
        alanNormMap.set(nk, yeniKod);
        alanNormMap.set(normKey(yeniKod), yeniKod);
        headerToAlanKodu.set(rawH, yeniKod);
        eklenenSutunlar++;
      }
    }

    // Yeni sütunları tek sorguda ekle
    if (yeniAlanPayload.length > 0) {
      await sql`
        INSERT INTO dinamik_alanlar (modul_kodu, alan_kodu, alan_adi, alan_tipi, secenekler, sira, aktif)
        SELECT
          ${modulKodu},
          elem->>'alan_kodu',
          elem->>'alan_adi',
          'text',
          '[]'::jsonb,
          COALESCE((elem->>'sira')::int, 1),
          TRUE
        FROM jsonb_array_elements(${JSON.stringify(yeniAlanPayload)}::jsonb) AS elem
        ON CONFLICT (modul_kodu, alan_kodu) DO UPDATE
        SET aktif = TRUE, alan_adi = EXCLUDED.alan_adi
      `;
    }

    // İlçeleri çek
    const ilceRows = await sql`SELECT id, ad FROM ilceler`;
    const ilceMap = new Map<string, number>();
    ilceRows.forEach((i) => {
      ilceMap.set(normTr(String(i.ad)), Number(i.id));
    });

    // Eğer mod yenile ise sadece admin izinli ve mevcut kayıtları temizle
    let silinen = 0;
    if (mod === "yenile") {
      if (me.rol !== "admin") {
        return NextResponse.json(
          { error: "Mevcut kayıtları silip yenileme işlemini sadece yöneticiler yapabilir." },
          { status: 403 }
        );
      }
      const snapshots = me.sorumlu_ilce_id
        ? await sql`SELECT * FROM dinamik_kayitlar WHERE modul_kodu = ${modulKodu} AND ilce_id = ${me.sorumlu_ilce_id}`
        : await sql`SELECT * FROM dinamik_kayitlar WHERE modul_kodu = ${modulKodu}`;
      if (snapshots.length > 0) {
        await sql`
          INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
          VALUES (${modulKodu}, ${Number(snapshots[0].id)}, ${me.id}, 'SİLME', ${JSON.stringify({ kaynak: "EXCEL_YENILEME", adet: snapshots.length, kayitlar: snapshots })}::jsonb)
        `;
        if (me.sorumlu_ilce_id) {
          await sql`DELETE FROM dinamik_kayitlar WHERE modul_kodu = ${modulKodu} AND ilce_id = ${me.sorumlu_ilce_id}`;
        } else {
          await sql`DELETE FROM dinamik_kayitlar WHERE modul_kodu = ${modulKodu}`;
        }
        silinen = snapshots.length;
      }
    }

    // Sıra no otomatik artırma için mevcut maksimumu bul
    const guncelAlanlar = await sql`
      SELECT alan_kodu
      FROM dinamik_alanlar
      WHERE modul_kodu = ${modulKodu} AND aktif = TRUE
        AND alan_kodu IN ('sira_no', 'sira_numarasi', 'sira')
    `;
    const siraAlanKodlari = guncelAlanlar.map((a) => String(a.alan_kodu));
    const siraMaxMap: Record<string, number> = {};
    for (const kod of siraAlanKodlari) {
      const mevcutlar = await sql`
        SELECT veriler->>${kod} AS val
        FROM dinamik_kayitlar
        WHERE modul_kodu = ${modulKodu}
      `;
      let maks = 0;
      for (const m of mevcutlar) {
        const n = Number(String(m.val || "").replace(/[^0-9]/g, ""));
        if (Number.isFinite(n) && n > maks) maks = n;
      }
      siraMaxMap[kod] = maks;
    }

    const insertPayload: Array<{ ilce_id: number | null; veriler: Record<string, string> }> = [];
    let atlanan = 0;

    for (const rawRow of rows) {
      const veriler: Record<string, string> = {};
      let ilceAdiDeger = "";

      for (const [hKey, val] of Object.entries(rawRow || {})) {
        const strVal = String(val ?? "").trim();
        const nk = normKey(hKey);
        if (["ILCE", "ILCEADI", "BIRIM"].includes(nk) && strVal) {
          ilceAdiDeger = strVal;
        }
        const targetKod = headerToAlanKodu.get(hKey) || alanNormMap.get(nk);
        if (targetKod && strVal !== "") {
          const opts = alanSecenekMap.get(targetKod);
          if (opts && opts.length > 0) {
            const matchedOpt = opts.find((o) => normKey(o) === normKey(strVal));
            if (matchedOpt) {
              veriler[targetKod] = matchedOpt;
            }
          } else {
            veriler[targetKod] = strVal;
          }
        }
      }

      if (Object.keys(veriler).length === 0) {
        atlanan++;
        continue;
      }

      const matchedIlceId = ilceAdiDeger ? ilceMap.get(normTr(ilceAdiDeger)) : undefined;
      if (me.sorumlu_ilce_id && matchedIlceId && matchedIlceId !== me.sorumlu_ilce_id) {
        atlanan++;
        continue;
      }
      const hedefIlce = me.sorumlu_ilce_id || matchedIlceId || null;

      for (const kod of siraAlanKodlari) {
        if (!veriler[kod] || veriler[kod].trim() === "") {
          siraMaxMap[kod] = (siraMaxMap[kod] || 0) + 1;
          veriler[kod] = String(siraMaxMap[kod]);
        }
      }

      insertPayload.push({ ilce_id: hedefIlce, veriler });
    }

    // Tüm satırları tek bir toplu INSERT sorgusunda ekle (zaman aşımını önler)
    const eklenen = insertPayload.length;
    if (eklenen > 0) {
      await sql`
        INSERT INTO dinamik_kayitlar (modul_kodu, ilce_id, veriler, olusturan_id, guncelleyen_id)
        SELECT
          ${modulKodu},
          NULLIF(elem->>'ilce_id', '')::int,
          COALESCE(elem->'veriler', '{}'::jsonb),
          ${me.id},
          ${me.id}
        FROM jsonb_array_elements(${JSON.stringify(insertPayload)}::jsonb) AS elem
      `;
    }

    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES (${modulKodu}, 0, ${me.id}, 'EKLEME', ${JSON.stringify({ kaynak: "EXCEL_YÜKLEME", mod, eklenen, silinen, atlanan, eklenenSutunlar })}::jsonb)
    `;

    return NextResponse.json({
      ok: true,
      eklenen,
      silinen,
      atlanan,
      eklenenSutunlar,
    });
  } catch (err: unknown) {
    console.error("dinamik import error:", err);
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Excel verileri aktarılırken hata oluştu: ${detail}` },
      { status: 500 }
    );
  }
}
