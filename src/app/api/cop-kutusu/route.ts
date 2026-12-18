import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type SnapshotRow = Record<string, unknown>;

function buildOzet(modulKodu: string, row: SnapshotRow): string {
  const parts: string[] = [];
  if (modulKodu === "crm_surecleri") {
    if (row.talep_no) parts.push(String(row.talep_no));
    if (row.mahalle) parts.push(String(row.mahalle));
    if (row.trafo_adi) parts.push(String(row.trafo_adi));
    if (row.surec) parts.push(String(row.surec));
  } else if (modulKodu === "bekleyen_aydinlatmalar") {
    if (row.is_emri_no) parts.push(String(row.is_emri_no));
    if (row.adres) parts.push(String(row.adres));
    if (row.durum) parts.push(String(row.durum));
  } else if (modulKodu === "arizali_hucreler") {
    if (row.trafo_id) parts.push(String(row.trafo_id));
    if (row.trafo_adi) parts.push(String(row.trafo_adi));
    if (row.hucre_tipi) parts.push(String(row.hucre_tipi));
  } else {
    const veri =
      row.veri && typeof row.veri === "object"
        ? (row.veri as Record<string, unknown>)
        : row;
    Object.entries(veri)
      .filter(([k, v]) => !["id", "ilce_id", "modul_kodu"].includes(k) && v !== null && v !== undefined && String(v).trim() !== "")
      .slice(0, 3)
      .forEach(([, v]) => parts.push(String(v)));
  }
  return parts.length > 0 ? parts.join(" • ") : "-";
}

function normalizeDateForPg(raw: unknown): string | null {
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (!s) return null;
  // DD.MM.YYYY -> YYYY-MM-DD
  const tr = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (tr) return `${tr[3]}-${tr[2].padStart(2, "0")}-${tr[1].padStart(2, "0")}`;
  // YYYY-MM-DD or ISO timestamp
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") {
      return NextResponse.json({ error: "Çöp kutusu sadece yöneticiler içindir." }, { status: 403 });
    }

    const sql = getSql();

    // 1. Daha önce geri yüklenmiş log ID'lerini bul (check constraint ile uyumlu: islem_turu='EKLEME', yeni_deger->>'kaynak'='GERİ_YÜKLEME')
    const restoredLogs = await sql`
      SELECT yeni_deger
      FROM islem_loglari
      WHERE yeni_deger->>'kaynak' = 'GERİ_YÜKLEME'
      ORDER BY id DESC
      LIMIT 500
    `;
    const restoredSet = new Set<number>();
    for (const r of restoredLogs) {
      const yd = r.yeni_deger as Record<string, unknown> | null;
      const kid = Number(yd?.kaynak_log_id || 0);
      if (kid > 0) restoredSet.add(kid);
    }

    // 2. Silme ve potansiyel kayıp ekleme loglarını çek
    const logs = await sql`
      SELECT
        l.id,
        l.modul_kodu,
        l.kayit_id,
        l.islem_turu,
        l.yeni_deger,
        l.tarih,
        k.ad_soyad AS kullanici_ad,
        k.eposta AS kullanici_eposta
      FROM islem_loglari l
      LEFT JOIN kullanicilar k ON k.id = l.kullanici_id
      WHERE l.islem_turu IN ('SİLME', 'TOPLU_SİLME', 'EXCEL_YÜKLEME', 'EKLEME')
      ORDER BY l.id DESC
      LIMIT 300
    `;

    // 3. Mevcut kayıt ID'lerini kontrol et (kayıp EKLEME kayıtlarını yakalamak için)
    const [crmIds, aydIds, hucIds, dinIds] = await Promise.all([
      sql`SELECT id, talep_no FROM crm_surecleri`,
      sql`SELECT id, is_emri_no FROM bekleyen_aydinlatmalar`,
      sql`SELECT id FROM arizali_hucreler`,
      sql`SELECT id FROM dinamik_kayitlar`,
    ]);
    const existingByModul: Record<string, Set<number>> = {
      crm_surecleri: new Set(crmIds.map((r) => Number(r.id))),
      bekleyen_aydinlatmalar: new Set(aydIds.map((r) => Number(r.id))),
      arizali_hucreler: new Set(hucIds.map((r) => Number(r.id))),
    };
    const existingCrmTalepNos = new Set(
      crmIds.map((r) => String(r.talep_no || "").trim()).filter(Boolean)
    );
    const existingAydIsEmirNos = new Set(
      aydIds.map((r) => String(r.is_emri_no || "").trim()).filter(Boolean)
    );
    const existingDinIds = new Set(dinIds.map((r) => Number(r.id)));

    const items: Array<{
      log_id: number;
      modul_kodu: string;
      kayit_id: number;
      islem_turu: string;
      tarih: string | null;
      kullanici_ad: string | null;
      kullanici_eposta: string | null;
      adet: number;
      kaynak: "silme" | "kayip_ekleme";
      geri_yuklenebilir: boolean;
      geri_yuklendi: boolean;
      ozet: string;
    }> = [];

    for (const l of logs) {
      const logId = Number(l.id);
      const modulKodu = String(l.modul_kodu || "");
      const kayitId = Number(l.kayit_id || 0);
      const tur = String(l.islem_turu || "");
      const yd = (l.yeni_deger && typeof l.yeni_deger === "object"
        ? l.yeni_deger
        : null) as Record<string, unknown> | null;
      const geriYuklendi = restoredSet.has(logId);

      if (tur === "SİLME" || tur === "TOPLU_SİLME" || tur === "EXCEL_YÜKLEME") {
        const rawList = Array.isArray(yd?.kayitlar) ? (yd?.kayitlar as SnapshotRow[]) : [];
        const adet = rawList.length > 0 ? rawList.length : Number(yd?.adet || yd?.silinen || 0);
        if (tur === "EXCEL_YÜKLEME" && adet === 0) continue;
        const ozet =
          rawList.length > 0
            ? rawList.length === 1
              ? buildOzet(modulKodu, rawList[0])
              : `${buildOzet(modulKodu, rawList[0])} (+${rawList.length - 1} kayıt)`
            : "Yedek snapshot yok (eski sürüm kaydı)";
        items.push({
          log_id: logId,
          modul_kodu: modulKodu,
          kayit_id: kayitId,
          islem_turu: tur,
          tarih: l.tarih ? String(l.tarih) : null,
          kullanici_ad: l.kullanici_ad ? String(l.kullanici_ad) : null,
          kullanici_eposta: l.kullanici_eposta ? String(l.kullanici_eposta) : null,
          adet: adet || 1,
          kaynak: "silme",
          geri_yuklenebilir: rawList.length > 0 && !geriYuklendi,
          geri_yuklendi: geriYuklendi,
          ozet,
        });
      } else if (tur === "EKLEME" && kayitId > 0 && yd) {
        if (String(yd.kaynak || "") === "GERİ_YÜKLEME") continue;
        const existsSet = existingByModul[modulKodu] || existingDinIds;
        const crmTalepNo = modulKodu === "crm_surecleri" ? String(yd.talep_no || "").trim() : "";
        const aydIsEmriNo = modulKodu === "bekleyen_aydinlatmalar" ? String(yd.is_emri_no || "").trim() : "";
        const existsByUnique =
          (crmTalepNo !== "" && existingCrmTalepNos.has(crmTalepNo)) ||
          (aydIsEmriNo !== "" && existingAydIsEmirNos.has(aydIsEmriNo));
        if (!existsSet.has(kayitId) && !existsByUnique) {
          items.push({
            log_id: logId,
            modul_kodu: modulKodu,
            kayit_id: kayitId,
            islem_turu: tur,
            tarih: l.tarih ? String(l.tarih) : null,
            kullanici_ad: l.kullanici_ad ? String(l.kullanici_ad) : null,
            kullanici_eposta: l.kullanici_eposta ? String(l.kullanici_eposta) : null,
            adet: 1,
            kaynak: "kayip_ekleme",
            geri_yuklenebilir: !geriYuklendi,
            geri_yuklendi: geriYuklendi,
            ozet: buildOzet(modulKodu, yd),
          });
        }
      }
    }

    return NextResponse.json({ rows: items });
  } catch (err) {
    console.error("cop-kutusu GET error:", err);
    return NextResponse.json({ error: "Çöp kutusu verileri alınamadı." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") {
      return NextResponse.json({ error: "Geri yükleme yetkisi sadece yöneticilerdedir." }, { status: 403 });
    }

    const body = await req.json();
    const logId = Number(body?.log_id || 0);
    if (!logId) {
      return NextResponse.json({ error: "Geçersiz log ID." }, { status: 400 });
    }

    const sql = getSql();
    const already = await sql`
      SELECT id FROM islem_loglari
      WHERE yeni_deger->>'kaynak' = 'GERİ_YÜKLEME'
        AND yeni_deger->>'kaynak_log_id' = ${String(logId)}
      LIMIT 1
    `;
    if (already.length > 0) {
      return NextResponse.json({ error: "Bu kayıt zaten geri yüklenmiş." }, { status: 409 });
    }

    const found = await sql`
      SELECT id, modul_kodu, kayit_id, islem_turu, yeni_deger
      FROM islem_loglari
      WHERE id = ${logId}
      LIMIT 1
    `;
    if (found.length === 0) {
      return NextResponse.json({ error: "Log kaydı bulunamadı." }, { status: 404 });
    }

    const logRow = found[0];
    const modulKodu = String(logRow.modul_kodu || "");
    const tur = String(logRow.islem_turu || "");
    const yd = (logRow.yeni_deger && typeof logRow.yeni_deger === "object"
      ? logRow.yeni_deger
      : null) as Record<string, unknown> | null;

    const snapshots: SnapshotRow[] =
      tur === "EKLEME" && yd
        ? [yd]
        : Array.isArray(yd?.kayitlar)
          ? (yd?.kayitlar as SnapshotRow[])
          : [];

    if (snapshots.length === 0) {
      return NextResponse.json({ error: "Bu log kaydında geri yüklenecek veri snapshot'ı yok." }, { status: 400 });
    }

    const ilceRows = await sql`SELECT id FROM ilceler ORDER BY id ASC LIMIT 1`;
    const fallbackIlceId = Number(ilceRows[0]?.id || 1);

    let restoredCount = 0;
    let firstNewId = 0;

    for (const s of snapshots) {
      const ilceId = Number(s.ilce_id || 0) || fallbackIlceId;
      let ekObj: Record<string, unknown> = {};
      if (s.ek_alanlar && typeof s.ek_alanlar === "object" && !Array.isArray(s.ek_alanlar)) {
        ekObj = s.ek_alanlar as Record<string, unknown>;
      } else if (typeof s.ek_alanlar === "string" && s.ek_alanlar.trim()) {
        try {
          const parsed = JSON.parse(s.ek_alanlar);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            ekObj = parsed as Record<string, unknown>;
          }
        } catch {
          ekObj = {};
        }
      }

      if (modulKodu === "crm_surecleri") {
        const inserted = await sql`
          INSERT INTO crm_surecleri (talep_no, ilce_id, mahalle, trafo_adi, talep_tarihi, surec, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
          VALUES (
            ${String(s.talep_no || `GERI-${Date.now()}`).trim()},
            ${ilceId},
            ${s.mahalle ? String(s.mahalle) : null},
            ${s.trafo_adi ? String(s.trafo_adi) : null},
            ${normalizeDateForPg(s.talep_tarihi)},
            ${String(s.surec || "-").trim()},
            ${String(s.durum || "AÇIK").trim()},
            ${s.aciklama ? String(s.aciklama) : null},
            ${JSON.stringify(ekObj)}::jsonb,
            ${me.id},
            ${me.id}
          )
          RETURNING id
        `;
        if (!firstNewId) firstNewId = Number(inserted[0].id);
        restoredCount++;
      } else if (modulKodu === "bekleyen_aydinlatmalar") {
        const inserted = await sql`
          INSERT INTO bekleyen_aydinlatmalar (is_emri_no, ilce_id, adres, bekleme_suresi_gun, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
          VALUES (
            ${String(s.is_emri_no || `GERI-${Date.now()}`).trim()},
            ${ilceId},
            ${s.adres ? String(s.adres) : null},
            ${Number(s.bekleme_suresi_gun || 0)},
            ${String(s.durum || "BEKLEMEDE").trim()},
            ${s.aciklama ? String(s.aciklama) : null},
            ${JSON.stringify(ekObj)}::jsonb,
            ${me.id},
            ${me.id}
          )
          RETURNING id
        `;
        if (!firstNewId) firstNewId = Number(inserted[0].id);
        restoredCount++;
      } else if (modulKodu === "arizali_hucreler") {
        const inserted = await sql`
          INSERT INTO arizali_hucreler (sira_no, ilce_id, trafo_id, trafo_adi, hucre_tipi, durum, aciklama, ek_alanlar, olusturan_id, guncelleyen_id)
          VALUES (
            ${s.sira_no ? Number(s.sira_no) : null},
            ${ilceId},
            ${String(s.trafo_id || "-").trim()},
            ${String(s.trafo_adi || "-").trim()},
            ${String(s.hucre_tipi || "-").trim()},
            ${String(s.durum || "ARIZALI").trim()},
            ${s.aciklama ? String(s.aciklama) : null},
            ${JSON.stringify(ekObj)}::jsonb,
            ${me.id},
            ${me.id}
          )
          RETURNING id
        `;
        if (!firstNewId) firstNewId = Number(inserted[0].id);
        restoredCount++;
      } else {
        const veriObj =
          s.veri && typeof s.veri === "object"
            ? s.veri
            : s;
        const inserted = await sql`
          INSERT INTO dinamik_kayitlar (modul_kodu, ilce_id, veri, olusturan_id, guncelleyen_id)
          VALUES (
            ${String(s.modul_kodu || modulKodu)},
            ${ilceId},
            ${JSON.stringify(veriObj)}::jsonb,
            ${me.id},
            ${me.id}
          )
          RETURNING id
        `;
        if (!firstNewId) firstNewId = Number(inserted[0].id);
        restoredCount++;
      }
    }

    await sql`
      INSERT INTO islem_loglari (modul_kodu, kayit_id, kullanici_id, islem_turu, yeni_deger)
      VALUES (
        ${modulKodu},
        ${firstNewId || Number(logRow.kayit_id || 0)},
        ${me.id},
        'EKLEME',
        ${JSON.stringify({ kaynak: "GERİ_YÜKLEME", kaynak_log_id: logId, adet: restoredCount })}::jsonb
      )
    `;

    return NextResponse.json({ ok: true, adet: restoredCount });
  } catch (err: unknown) {
    console.error("cop-kutusu POST error:", err);
    const detail = err instanceof Error ? err.message : String(err);
    if (detail.includes("crm_surecleri_talep_no_key")) {
      return NextResponse.json(
        { error: "Bu Talep No zaten CRM listesinde mevcut olduğu için tekrar eklenmedi." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: `Kayıt geri yüklenemedi: ${detail}` },
      { status: 500 }
    );
  }
}
