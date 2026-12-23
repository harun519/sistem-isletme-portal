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

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const HALF_DAY_MS = 12 * 60 * 60 * 1000;

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

function normalizeTr(s: string): string {
  return s.trim().toLocaleUpperCase("tr-TR");
}

function uniqSortedTr(items: string[]): string[] {
  const seen = new Map<string, string>();
  for (const raw of items) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const key = normalizeTr(clean);
    if (!seen.has(key)) seen.set(key, clean.toLocaleUpperCase("tr-TR"));
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, "tr-TR"));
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

async function fetchSokaklar(ilceName: string, mahalleName: string): Promise<string[]> {
  const ilceUpper = normalizeTr(ilceName);
  const mahClean = escapeOverpass(
    mahalleName.replace(/\bMAH\.?\b|\bMAHALLESİ\b|\bKÖYÜ\b/gi, "").trim()
  );
  const cacheKey = `${ilceUpper}::${normalizeTr(mahClean)}`;
  const cached = SOKAK_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < HALF_DAY_MS) return cached.items;

  const ilceEsc = escapeOverpass(ilceName);

  // 1) Önce mahalle sınır (area) veya merkez nokta (node) çevresindeki 1.2 km sokakları ara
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
    const mahResult = await runOverpass(mahQuery);
    if (mahResult.length > 0) {
      SOKAK_CACHE.set(cacheKey, { ts: Date.now(), items: mahResult });
      return mahResult;
    }
  }

  // 2) Mahalle noktası bulunamazsa ilçe genelindeki cadde/sokakları getir (önbellekli)
  const ilceCacheKey = `${ilceUpper}::__ALL__`;
  const cachedIlce = SOKAK_CACHE.get(ilceCacheKey);
  if (cachedIlce && Date.now() - cachedIlce.ts < HALF_DAY_MS) {
    return cachedIlce.items;
  }

  const ilceQuery = `
[out:json][timeout:8];
area["name"="Balıkesir"]["admin_level"="4"]->.il;
area["name"~"${ilceEsc}",i]["admin_level"="6"](area.il)->.ilce;
way["highway"]["name"](area.ilce);
out tags 400;
`;
  const ilceResult = await runOverpass(ilceQuery);
  if (ilceResult.length > 0) {
    SOKAK_CACHE.set(ilceCacheKey, { ts: Date.now(), items: ilceResult });
    SOKAK_CACHE.set(cacheKey, { ts: Date.now(), items: ilceResult });
  }
  return ilceResult;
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
      const sokaklar = await fetchSokaklar(match?.name || rawIlce, rawMahalle);
      return NextResponse.json({ sokaklar });
    }

    const mahalleler = await fetchMahalleler(ilceUpper);
    return NextResponse.json({ mahalleler });
  } catch (err) {
    console.error("adres-oner GET error:", err);
    return NextResponse.json({ mahalleler: [], sokaklar: [] });
  }
}
