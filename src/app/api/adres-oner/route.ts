import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const IZINLI_ILCELER = new Set([
  "ALTIEYLÜL",
  "KARESİ",
  "BALYA",
  "İVRİNDİ",
  "SAVAŞTEPE",
  "SINDIRGI",
  "BİGADİÇ",
  "DURSUNBEY",
  "KEPSUT",
  "SUSURLUK",
]);

const MAHALLE_CACHE = new Map<string, { ts: number; items: string[] }>();
const SOKAK_CACHE = new Map<string, { ts: number; items: string[] }>();
const DISTRICT_CACHE: { ts: number; list: Array<{ id: number; name: string }> } = {
  ts: 0,
  list: [],
};

type KaresiMaksEntry = {
  eskiNorm: string;
  eskiUpper: string;
  yeniUpper: string;
  kapandi: boolean;
};

type KaresiMaksCache = {
  ts: number;
  byMahalle: Map<string, KaresiMaksEntry[]>;
};

const KARESI_MAKS_CACHE: KaresiMaksCache = {
  ts: 0,
  byMahalle: new Map(),
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const HALF_DAY_MS = 12 * 60 * 60 * 1000;

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const KARESI_MAKS_URL = "https://www.karesi.bel.tr/degisen-sokak-isimleri";

function normalizeTr(s: string): string {
  return s.trim().toLocaleUpperCase("tr-TR");
}

function normalizeMatchKey(s: string): string {
  return normalizeTr(s)
    .replace(/\bMAHALLESİ\b|\bMAH\.?\b|\bKÖYÜ\b/g, "")
    .replace(/\bSOKAĞI\b|\bSOKAK\b|\bSOK\.?\b|\bSK\.?\b/g, "SK")
    .replace(/\bCADDESİ\b|\bCADDE\b|\bCAD\.?\b|\bCD\.?\b/g, "CD")
    .replace(/\bBULVARI\b|\bBULVAR\b|\bBLV\.?\b/g, "BLV")
    .replace(/[^A-ZÇĞİÖŞÜ0-9]+/g, "");
}

function normalizeMahalleKey(s: string): string {
  return normalizeTr(s)
    .replace(/\bMAHALLESİ\b|\bMAH\.?\b|\bKÖYÜ\b/g, "")
    .replace(/[^A-ZÇĞİÖŞÜ0-9]+/g, "");
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : "";
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function formatStreetUpper(raw: string): string {
  let clean = raw.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  clean = normalizeTr(clean)
    .replace(/\bSK\.?$/g, "SOKAK")
    .replace(/\bSOK\.?$/g, "SOKAK")
    .replace(/\bSOKAĞI$/g, "SOKAK")
    .replace(/\bCD\.?$/g, "CADDE")
    .replace(/\bCAD\.?$/g, "CADDE")
    .replace(/\bCADDESİ$/g, "CADDE")
    .replace(/\bBLV\.?$/g, "BULVAR")
    .replace(/\bBULVARI$/g, "BULVAR");
  clean = clean.replace(/\.SOKAK$/g, ". SOKAK").replace(/\.CADDE$/g, ". CADDE");
  return clean.replace(/\s+/g, " ").trim();
}

function isClosedOrInvalidMaks(val: string): boolean {
  const u = normalizeTr(val);
  if (!u || u === "-" || u === "?" || u === "??") return true;
  if (
    u.includes("KAPANDI") ||
    u.includes("KAPATILMIŞ") ||
    u.includes("KAPATILMIS") ||
    u.includes("İPTAL") ||
    u.includes("IPTAL") ||
    u.includes("ADRES SİSTEMİNDE YOK") ||
    u.includes("ADRES SISTEMINDE YOK") ||
    u.includes("BİRLEŞTİ") ||
    u.includes("BIRLESTI") ||
    u.includes("DAHİL EDİLMİŞ") ||
    u.includes("YENİ KAYIT") ||
    u.includes("SIFIRDAN AÇILAN") ||
    u.includes("DEVROLMUŞ")
  ) {
    return true;
  }
  return false;
}

function isValidStreetNameForList(val: string): boolean {
  const u = normalizeTr(val);
  if (!u || u.length < 2 || u.length > 60) return false;
  if (isClosedOrInvalidMaks(u)) return false;
  if (u.includes("OLUŞTURULAN") || u.includes("AYRILAN AKS") || u.includes("TAŞINMAZLAR")) {
    return false;
  }
  return true;
}

function uniqSortedTr(items: string[]): string[] {
  const seen = new Map<string, string>();
  for (const raw of items) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const key = normalizeTr(clean);
    if (!seen.has(key)) seen.set(key, clean.toLocaleUpperCase("tr-TR"));
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, "tr-TR", { numeric: true, sensitivity: "base" })
  );
}

async function fetchKaresiMaksMap(): Promise<Map<string, KaresiMaksEntry[]>> {
  if (KARESI_MAKS_CACHE.byMahalle.size > 0 && Date.now() - KARESI_MAKS_CACHE.ts < ONE_DAY_MS) {
    return KARESI_MAKS_CACHE.byMahalle;
  }

  try {
    const res = await fetch(KARESI_MAKS_URL, {
      headers: {
        "User-Agent": "SistemIsletmePortali/1.0",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return KARESI_MAKS_CACHE.byMahalle;

    const html = await res.text();
    const rowMatches = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
    const byMahalle = new Map<string, KaresiMaksEntry[]>();

    for (const row of rowMatches) {
      const cells = row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || [];
      if (cells.length < 3) continue;

      const mahRaw = stripTags(cells[0] ?? "");
      const eskiRaw = stripTags(cells[1] ?? "");
      const yeniRaw = stripTags(cells[2] ?? "");

      if (!mahRaw) continue;
      const mahUpper = normalizeTr(mahRaw);
      if (mahUpper === "MAHALLE" || mahUpper.includes("DEĞİŞEN SOKAK İSİMLERİ")) continue;

      const yeniUpper = formatStreetUpper(yeniRaw);
      const kapandi = isClosedOrInvalidMaks(yeniRaw);
      const eskiUpper = formatStreetUpper(eskiRaw);

      if (!kapandi && !isValidStreetNameForList(yeniUpper)) continue;

      const mahParts = mahRaw
        .split(/[\/]/)
        .map((p) => normalizeMahalleKey(p))
        .filter(Boolean);

      const entry: KaresiMaksEntry = {
        eskiNorm:
          eskiRaw && eskiRaw !== "-" && !normalizeTr(eskiRaw).includes("YENİ KAYIT")
            ? normalizeMatchKey(eskiRaw)
            : "",
        eskiUpper,
        yeniUpper,
        kapandi,
      };

      for (const mk of mahParts) {
        const list = byMahalle.get(mk) || [];
        list.push(entry);
        byMahalle.set(mk, list);
      }
    }

    if (byMahalle.size > 0) {
      KARESI_MAKS_CACHE.ts = Date.now();
      KARESI_MAKS_CACHE.byMahalle = byMahalle;
    }
  } catch (err) {
    console.warn("Karesi MAKS tablo cekilemedi:", err);
  }

  return KARESI_MAKS_CACHE.byMahalle;
}

function applyKaresiMaks(mahalleName: string, osmStreets: string[], maksMap: Map<string, KaresiMaksEntry[]>): string[] {
  const mahKey = normalizeMahalleKey(mahalleName);
  if (!mahKey || maksMap.size === 0) return osmStreets;

  const entries = maksMap.get(mahKey) || [];
  if (entries.length === 0) return osmStreets;

  const replaceByOld = new Map<string, string[]>();
  const closedOld = new Set<string>();
  const newNames: string[] = [];

  for (const e of entries) {
    if (!e.kapandi && e.yeniUpper && isValidStreetNameForList(e.yeniUpper)) {
      newNames.push(e.yeniUpper);
    }
    if (e.eskiNorm) {
      if (e.kapandi) {
        closedOld.add(e.eskiNorm);
      } else if (e.yeniUpper && isValidStreetNameForList(e.yeniUpper)) {
        const arr = replaceByOld.get(e.eskiNorm) || [];
        if (!arr.includes(e.yeniUpper)) arr.push(e.yeniUpper);
        replaceByOld.set(e.eskiNorm, arr);
      }
    }
  }

  const merged: string[] = [...newNames];
  for (const street of osmStreets) {
    const sk = normalizeMatchKey(street);
    if (closedOld.has(sk)) continue;
    const replacements = replaceByOld.get(sk);
    if (replacements && replacements.length > 0) {
      merged.push(...replacements);
    } else {
      merged.push(street);
    }
  }

  return uniqSortedTr(merged);
}

async function getBalikesirDistricts(): Promise<Array<{ id: number; name: string }>> {
  if (DISTRICT_CACHE.list.length > 0 && Date.now() - DISTRICT_CACHE.ts < ONE_DAY_MS) {
    return DISTRICT_CACHE.list;
  }
  const urls = [
    "https://api.turkiyeapi.dev/v2/provinces/10/districts?limit=50",
    "https://turkiyeapi.dev/api/v1/provinces/10",
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) continue;
      const json = await res.json();
      const rawList = Array.isArray(json?.data?.districts)
        ? json.data.districts
        : Array.isArray(json?.data)
        ? json.data
        : [];
      const parsed = rawList
        .map((d: Record<string, unknown>) => ({
          id: Number(d.id),
          name: String(d.name || "").trim(),
        }))
        .filter((d: { id: number; name: string }) => d.id > 0 && d.name);
      if (parsed.length > 0) {
        DISTRICT_CACHE.ts = Date.now();
        DISTRICT_CACHE.list = parsed;
        return parsed;
      }
    } catch {
      // Bir sonraki endpoint'i dene
    }
  }
  return DISTRICT_CACHE.list;
}

async function fetchMahalleler(ilceUpper: string): Promise<string[]> {
  const cached = MAHALLE_CACHE.get(ilceUpper);
  if (cached && Date.now() - cached.ts < ONE_DAY_MS) return cached.items;

  const districts = await getBalikesirDistricts();
  const match = districts.find((d) => normalizeTr(d.name) === ilceUpper);
  if (!match) return [];

  const collected: string[] = [];
  const endpoints = [
    `https://api.turkiyeapi.dev/v2/districts/${match.id}/neighborhoods?limit=500`,
    `https://api.turkiyeapi.dev/v2/districts/${match.id}/villages?limit=500`,
    `https://turkiyeapi.dev/api/v1/districts/${match.id}`,
  ];

  try {
    const [nRes, vRes] = await Promise.all([
      fetch(endpoints[0], { signal: AbortSignal.timeout(6000) }).catch(() => null),
      fetch(endpoints[1], { signal: AbortSignal.timeout(6000) }).catch(() => null),
    ]);
    if (nRes && nRes.ok) {
      const nJson = await nRes.json();
      const arr = Array.isArray(nJson?.data) ? nJson.data : [];
      arr.forEach((x: Record<string, unknown>) => {
        if (x?.name) collected.push(String(x.name));
      });
    }
    if (vRes && vRes.ok) {
      const vJson = await vRes.json();
      const arr = Array.isArray(vJson?.data) ? vJson.data : [];
      arr.forEach((x: Record<string, unknown>) => {
        if (x?.name) collected.push(String(x.name));
      });
    }
  } catch {
    // v1 yedek uç noktasına düş
  }

  if (collected.length === 0) {
    try {
      const res = await fetch(endpoints[2], { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const json = await res.json();
        const data = json?.data || {};
        if (Array.isArray(data.neighborhoods)) {
          data.neighborhoods.forEach((x: Record<string, unknown>) => {
            if (x?.name) collected.push(String(x.name));
          });
        }
        if (Array.isArray(data.villages)) {
          data.villages.forEach((x: Record<string, unknown>) => {
            if (x?.name) collected.push(String(x.name));
          });
        }
      }
    } catch {
      // boş dön
    }
  }

  const finalList = uniqSortedTr(collected);
  if (finalList.length > 0) {
    MAHALLE_CACHE.set(ilceUpper, { ts: Date.now(), items: finalList });
  }
  return finalList;
}

function escapeOverpass(s: string): string {
  return s.replace(/["\\]/g, "").trim();
}

async function runOverpass(query: string): Promise<string[]> {
  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "User-Agent": "SistemIsletmePortali/1.0",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const elements = Array.isArray(json?.elements) ? json.elements : [];
      const names: string[] = [];
      for (const el of elements) {
        if (el?.tags?.name) names.push(String(el.tags.name));
      }
      if (names.length > 0) return uniqSortedTr(names);
    } catch {
      // Diğer mirror'ı dene
    }
  }
  return [];
}

async function fetchSokaklar(
  ilceName: string,
  mahalleName: string
): Promise<{ sokaklar: string[]; kaynak: string }> {
  const ilceUpper = normalizeTr(ilceName);
  const mahClean = escapeOverpass(
    mahalleName.replace(/\bMAH\.?\b|\bMAHALLESİ\b|\bKÖYÜ\b/gi, "").trim()
  );
  const cacheKey = `${ilceUpper}::${normalizeTr(mahClean)}`;
  const cached = SOKAK_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < HALF_DAY_MS) {
    return {
      sokaklar: cached.items,
      kaynak: ilceUpper === "KARESİ" ? "karesi-maks+osm" : "osm",
    };
  }

  const ilceEsc = escapeOverpass(ilceName);
  const isKaresi = ilceUpper === "KARESİ";

  // Karesi resmi MAKS listesini ve OSM sokak sorgusunu paralel çalıştır
  const karesiMaksPromise = isKaresi ? fetchKaresiMaksMap() : Promise.resolve(null);

  let osmResult: string[] = [];
  if (mahClean) {
    const mahQuery = `
[out:json][timeout:8];
area["name"="Balıkesir"]["admin_level"="4"]->.il;
area["name"~"${ilceEsc}",i]["admin_level"="6"](area.il)->.ilce;
(
  node["name"~"${mahClean}",i]["place"](area.ilce);
  way["name"~"${mahClean}",i]["place"](area.ilce);
  relation["name"~"${mahClean}",i]["boundary"="administrative"](area.ilce);
)->.mah;
(
  way["highway"]["name"](area.ilce)(around.mah:1200);
);
out tags 300;
`;
    osmResult = await runOverpass(mahQuery);
  }

  if (osmResult.length === 0) {
    const ilceCacheKey = `${ilceUpper}::__ALL__`;
    const cachedIlce = SOKAK_CACHE.get(ilceCacheKey);
    if (cachedIlce && Date.now() - cachedIlce.ts < HALF_DAY_MS) {
      osmResult = cachedIlce.items;
    } else {
      const ilceQuery = `
[out:json][timeout:8];
area["name"="Balıkesir"]["admin_level"="4"]->.il;
area["name"~"${ilceEsc}",i]["admin_level"="6"](area.il)->.ilce;
way["highway"]["name"](area.ilce);
out tags 400;
`;
      osmResult = await runOverpass(ilceQuery);
      if (osmResult.length > 0) {
        SOKAK_CACHE.set(ilceCacheKey, { ts: Date.now(), items: osmResult });
      }
    }
  }

  const maksMap = await karesiMaksPromise;
  const finalList =
    isKaresi && maksMap && maksMap.size > 0
      ? applyKaresiMaks(mahalleName, osmResult, maksMap)
      : osmResult;

  if (finalList.length > 0) {
    SOKAK_CACHE.set(cacheKey, { ts: Date.now(), items: finalList });
  }

  return {
    sokaklar: finalList,
    kaynak: isKaresi && maksMap && maksMap.size > 0 ? "karesi-maks+osm" : "osm",
  };
}

export async function GET(req: NextRequest) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });

    const tur = String(req.nextUrl.searchParams.get("tur") || "mahalle").trim().toLowerCase();
    const rawIlce = String(req.nextUrl.searchParams.get("ilce") || "").trim();
    const rawMahalle = String(req.nextUrl.searchParams.get("mahalle") || "").trim();

    if (!rawIlce) {
      return NextResponse.json({ mahalleler: [], sokaklar: [] });
    }

    const ilceUpper = normalizeTr(rawIlce);
    if (!IZINLI_ILCELER.has(ilceUpper)) {
      return NextResponse.json({ mahalleler: [], sokaklar: [] });
    }

    if (tur === "sokak") {
      const districts = await getBalikesirDistricts();
      const match = districts.find((d) => normalizeTr(d.name) === ilceUpper);
      const { sokaklar, kaynak } = await fetchSokaklar(match?.name || rawIlce, rawMahalle);
      return NextResponse.json({ sokaklar, kaynak });
    }

    const mahalleler = await fetchMahalleler(ilceUpper);
    return NextResponse.json({ mahalleler });
  } catch (err) {
    console.error("adres-oner GET error:", err);
    return NextResponse.json({ mahalleler: [], sokaklar: [] });
  }
}
