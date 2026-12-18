import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type SnapshotRow = Record<string, unknown>;

const SAKLAMA_GUN = 30;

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
      row.veriler && typeof row.veriler === "object"
        ? (row.veriler as Record<string, unknown>)
        : row.veri && typeof row.veri === "object"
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
  const tr = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (tr) return `${tr[3]}-${tr[2].padStart(2, "0")}-${tr[1].padStart(2, "0")}`;
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function parseEkAlanlar(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function computeKalanGun(tarih: string | null): number {
  if (!tarih) return SAKLAMA_GUN;
  const d = new Date(tarih);
  if (Number.isNaN(d.getTime())) return SAKLAMA_GUN;
  const gecenGun = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, SAKLAMA_GUN - gecenGun);
}

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") {
      return NextResponse.json({ error: "Çöp kutusu sadece yöneticiler içindir." }, { status: 403 });
    }

    const sql = getSql();

    // 0. 30 günü geçen silme snapshotlarını otomatik kalıcı temizle (İşlem Geçmişi satırı korunur)
    await sql`
      UPDATE islem_loglari
      SET yeni_deger = (COALESCE(yeni_deger, '{}'::jsonb) - 'kayitlar') || '{"cop_temizlendi": true}'::jsonb
      WHERE islem_turu IN ('SİLME', 'TOPLU_SİLME', 'EXCEL_YÜKLEME', 'EKLEME')
        AND tarih < NOW() - INTERVAL '30 days'
        AND COALESCE(yeni_deger->>'cop_temizlendi', 'false') <> 'true'
    `;

    // 1. Daha önce geri yüklenmiş log ID'lerini bul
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

    // 2. Son 30 günün temizlenmemiş loglarını çek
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
        AND l.tarih >= NOW() - INTERVAL '30 days'
        AND COALESCE(l.yeni_deger->>'cop_temizlendi', 'false') <> 'true'
      ORDER BY l.id DESC
      LIMIT 300
    `;

    // 3. Mevcut kayıtları çek (geri yüklenmiş / zaten var olan kayıtları otomatik gizlemek için)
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

    const silmeKeysWithSnapshot = new Set<string>();
    const items: Array<{
      log_id: number;
      modul_kodu: string;
      kayit_id: number;
      islem_turu: string;
      tarih: string | null;
      kalan_gun: number;
      kullanici_ad: string | null;
      kullanici_eposta: string | null;
      adet: number;
      kaynak: "silme" | "kayip_ekleme";
      geri_yuklenebilir: boolean;
      ozet: string;
    }> = [];

    // Önce SİLME / TOPLU_SİLME satırlarını işle
    for (const l of logs) {
      const tur = String(l.islem_turu || "");
      if (tur !== "SİLME" && tur !== "TOPLU_SİLME" && tur !== "EXCEL_YÜKLEME") continue;

      const logId = Number(l.id);
      if (restoredSet.has(logId)) continue; // Geri yüklenen kayıt Çöp Kutusu'nda durmasın

      const modulKodu = String(l.modul_kodu || "");
      const kayitId = Number(l.kayit_id || 0);
      const yd = (l.yeni_deger && typeof l.yeni_deger === "object"
        ? l.yeni_deger
        : null) as Record<string, unknown> | null;

      const rawList = Array.isArray(yd?.kayitlar) ? (yd?.kayitlar as SnapshotRow[]) : [];
      const adet = rawList.length > 0 ? rawList.length : Number(yd?.adet || yd?.silinen || 0);
      if (tur === "EXCEL_YÜKLEME" && adet === 0) continue;

      // Eğer tekli silmede kayıt unique anahtarla ana tabloda zaten varsa (örn. geri yüklendiyse) gizle
      if (rawList.length === 1) {
        const s0 = rawList[0];
        if (modulKodu === "crm_surecleri") {
          const tn = String(s0.talep_no || "").trim();
          if (tn && existingCrmTalepNos.has(tn)) continue;
        } else if (modulKodu === "bekleyen_aydinlatmalar") {
          const ie = String(s0.is_emri_no || "").trim();
          if (ie && existingAydIsEmirNos.has(ie)) continue;
        }
      }

      if (rawList.length > 0) {
        rawList.forEach((sr) => {
          const sid = Number(sr.id || kayitId);
          if (sid > 0) silmeKeysWithSnapshot.add(`${modulKodu}:${sid}`);
        });
      }

      const tarih = l.tarih ? String(l.tarih) : null;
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
        tarih,
        kalan_gun: computeKalanGun(tarih),
        kullanici_ad: l.kullanici_ad ? String(l.kullanici_ad) : null,
        kullanici_eposta: l.kullanici_eposta ? String(l.kullanici_eposta) : null,
        adet: adet || 1,
        kaynak: "silme",
        geri_yuklenebilir: rawList.length > 0,
        ozet,
      });
    }

    // Sonra eski sürüm kayıp EKLEME satırlarını kontrol et (SİLME snapshot'ı yoksa ve ana tabloda yoksa göster)
    for (const l of logs) {
      const tur = String(l.islem_turu || "");
      if (tur !== "EKLEME") continue;

      const logId = Number(l.id);
      if (restoredSet.has(logId)) continue;

      const modulKodu = String(l.modul_kodu || "");
      const kayitId = Number(l.kayit_id || 0);
      if (kayitId <= 0) continue;

      const yd = (l.yeni_deger && typeof l.yeni_deger === "object"
        ? l.yeni_deger
        : null) as Record<string, unknown> | null;
      if (!yd || String(yd.kaynak || "") === "GERİ_YÜKLEME") continue;

      if (silmeKeysWithSnapshot.has(`${modulKodu}:${kayitId}`)) continue;

      const existsSet = existingByModul[modulKodu] || existingDinIds;
      const crmTalepNo = modulKodu === "crm_surecleri" ? String(yd.talep_no || "").trim() : "";
      const aydIsEmriNo = modulKodu === "bekleyen_aydinlatmalar" ? String(yd.is_emri_no || "").trim() : "";
      const existsByUnique =
        (crmTalepNo !== "" && existingCrmTalepNos.has(crmTalepNo)) ||
        (aydIsEmriNo !== "" && existingAydIsEmirNos.has(aydIsEmriNo));

      if (existsSet.has(kayitId) || existsByUnique) continue;

      const tarih = l.tarih ? String(l.tarih) : null;
      items.push({
        log_id: logId,
        modul_kodu: modulKodu,
        kayit_id: kayitId,
        islem_turu: tur,
        tarih,
        kalan_gun: computeKalanGun(tarih),
        kullanici_ad: l.kullanici_ad ? String(l.kullanici_ad) : null,
        kullanici_eposta: l.kullanici_eposta ? String(l.kullanici_eposta) : null,
        adet: 1,
        kaynak: "kayip_ekleme",
        geri_yuklenebilir: true,
        ozet: buildOzet(modulKodu, yd),
      });
    }

    // Tarihe göre yeniden eskiye sırala
    items.sort((a, b) => b.log_id - a.log_id);

    return NextResponse.json({ rows: items, saklama_gun: SAKLAMA_GUN });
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
      const ekObj = parseEkAlanlar(s.ek_alanlar);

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
          s.veriler && typeof s.veriler === "object"
            ? s.veriler
            : s.veri && typeof s.veri === "object"
              ? s.veri
              : s;
        const inserted = await sql`
          INSERT INTO dinamik_kayitlar (modul_kodu, ilce_id, veriler, olusturan_id, guncelleyen_id)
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

    // İşlem türü check constraint ile uyumlu ('EKLEME')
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

    // Orijinal çöp kutusu satırını temizlenmiş olarak işaretle ki anında kaybolsun
    await sql`
      UPDATE islem_loglari
      SET yeni_deger = COALESCE(yeni_deger, '{}'::jsonb) || '{"cop_temizlendi": true}'::jsonb
      WHERE id = ${logId}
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

export async function DELETE(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    if (me.rol !== "admin") {
      return NextResponse.json({ error: "Çöp kutusunu temizleme yetkisi sadece yöneticilerdedir." }, { status: 403 });
    }

    const body = await req.json();
    const sql = getSql();

    if (body?.temizle === true && Array.isArray(body?.log_ids) && body.log_ids.length > 0) {
      const ids = body.log_ids.map(Number).filter(Boolean);
      if (ids.length === 0) {
        return NextResponse.json({ error: "Temizlenecek kayıt yok." }, { status: 400 });
      }
      await sql`
        UPDATE islem_loglari
        SET yeni_deger = (COALESCE(yeni_deger, '{}'::jsonb) - 'kayitlar') || '{"cop_temizlendi": true}'::jsonb
        WHERE id = ANY(${ids}::int[])
      `;
      return NextResponse.json({ ok: true, temizlenen: ids.length });
    }

    const logId = Number(body?.log_id || 0);
    if (!logId) {
      return NextResponse.json({ error: "Geçersiz log ID." }, { status: 400 });
    }
    await sql`
      UPDATE islem_loglari
      SET yeni_deger = (COALESCE(yeni_deger, '{}'::jsonb) - 'kayitlar') || '{"cop_temizlendi": true}'::jsonb
      WHERE id = ${logId}
    `;
    return NextResponse.json({ ok: true, temizlenen: 1 });
  } catch (err: unknown) {
    console.error("cop-kutusu DELETE error:", err);
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Temizleme başarısız: ${detail}` }, { status: 500 });
  }
}
