export type ParsedExcelRow = Record<string, string>;
export type ParsedExcelSheet = { name: string; headers: string[]; rows: ParsedExcelRow[] };
export type ParsedExcelResult = {
  headers: string[];
  rows: ParsedExcelRow[];
  sheets?: ParsedExcelSheet[];
  activeSheet?: string;
};

function normalizeHeader(h: string): string {
  return h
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

export function parseTurkishNumber(val: string | undefined): number {
  if (!val) return 0;
  const s = String(val).trim();
  if (!s) return 0;
  // Eğer hem nokta hem virgül varsa (örn 1.234,56) -> 1234.56
  if (s.includes(".") && s.includes(",")) {
    const cleaned = s.replace(/\./g, "").replace(",", ".");
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  // Sadece virgül varsa (örn 71,03) -> 71.03
  if (s.includes(",")) {
    const n = Number(s.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function parseCsvText(text: string): { headers: string[]; rows: ParsedExcelRow[] } {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const first = lines[0];
  const sep = (first.match(/;/g)?.length || 0) >= (first.match(/,/g)?.length || 0) ? ";" : ",";

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === sep && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  const rows: ParsedExcelRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = splitLine(lines[i]);
    if (vals.every((v) => !v)) continue;
    const obj: ParsedExcelRow = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = vals[idx] ?? "";
    });
    rows.push(obj);
  }
  return { headers, rows };
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  writer.write(copy);
  writer.close();
  const res = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(res);
}

async function unzipEntries(buffer: ArrayBuffer): Promise<Record<string, Uint8Array>> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const entries: Record<string, Uint8Array> = {};

  // End of Central Directory (0x06054b50) sondan ara
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Geçersiz .xlsx (ZIP) dosyası.");
  }

  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder("utf-8");

  let ptr = cdOffset;
  const cdEnd = cdOffset + cdSize;
  while (ptr < cdEnd) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const fileName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;
    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const compData = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries[fileName] = compData;
    } else if (method === 8) {
      entries[fileName] = await inflateRaw(compData);
    }
  }
  return entries;
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "").toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

async function parseXlsxBuffer(buffer: ArrayBuffer): Promise<ParsedExcelResult> {
  const entries = await unzipEntries(buffer);
  const decoder = new TextDecoder("utf-8");
  const parser = new DOMParser();

  // Shared strings
  const sharedStrings: string[] = [];
  if (entries["xl/sharedStrings.xml"]) {
    const ssXml = decoder.decode(entries["xl/sharedStrings.xml"]);
    const doc = parser.parseFromString(ssXml, "application/xml");
    const siNodes = Array.from(doc.getElementsByTagName("si"));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName("t"));
      sharedStrings.push(tNodes.map((t) => t.textContent || "").join(""));
    }
  }

  // xl/workbook.xml ve rels dosyasından GÖRÜNÜR sayfaları bul (gizli/hidden sayfaları atla!)
  const allSheetKeys = Object.keys(entries)
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/sheet(\d+)\.xml$/)?.[1] || "0");
      const nb = Number(b.match(/sheet(\d+)\.xml$/)?.[1] || "0");
      return na - nb;
    });

  if (allSheetKeys.length === 0) {
    throw new Error("Excel çalışma sayfası bulunamadı.");
  }

  let sheetInfos: Array<{ key: string; name: string }> = [];
  if (entries["xl/workbook.xml"] && entries["xl/_rels/workbook.xml.rels"]) {
    const relsXml = decoder.decode(entries["xl/_rels/workbook.xml.rels"]);
    const relsDoc = parser.parseFromString(relsXml, "application/xml");
    const relMap = new Map<string, string>();
    for (const rel of Array.from(relsDoc.getElementsByTagName("Relationship"))) {
      const id = rel.getAttribute("Id") || "";
      let target = (rel.getAttribute("Target") || "").replace(/^\/+/, "");
      if (target && !target.startsWith("xl/")) target = `xl/${target}`;
      if (id && target) relMap.set(id, target);
    }

    const wbXml = decoder.decode(entries["xl/workbook.xml"]);
    const wbDoc = parser.parseFromString(wbXml, "application/xml");
    const sheetNodes = Array.from(wbDoc.getElementsByTagName("sheet"));
    for (const sn of sheetNodes) {
      const state = (sn.getAttribute("state") || "visible").toLowerCase();
      if (state === "hidden" || state === "veryhidden") continue;
      const name = (sn.getAttribute("name") || "").trim();
      const rId = sn.getAttribute("r:id") || sn.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || "";
      const target = relMap.get(rId);
      if (target && entries[target]) {
        sheetInfos.push({ key: target, name: name || target.replace(/^.*\//, "").replace(/\.xml$/i, "") });
      }
    }
  }

  // Fallback: workbook.xml yoksa veya görünür sayfa çözülemediyse tüm sayfaları kullan
  if (sheetInfos.length === 0) {
    sheetInfos = allSheetKeys.map((k, idx) => ({ key: k, name: `Sayfa ${idx + 1}` }));
  }

  const parseSheetMatrix = (xmlKey: string): string[][] => {
    const sheetXml = decoder.decode(entries[xmlKey]);
    const sheetDoc = parser.parseFromString(sheetXml, "application/xml");
    const rowNodes = Array.from(sheetDoc.getElementsByTagName("row"));
    const mat: string[][] = [];
    for (const rowNode of rowNodes) {
      const rowArr: string[] = [];
      const cellNodes = Array.from(rowNode.getElementsByTagName("c"));
      for (const cell of cellNodes) {
        const ref = cell.getAttribute("r") || "";
        const colIdx = ref ? colRefToIndex(ref) : rowArr.length;
        const type = cell.getAttribute("t") || "";
        let value = "";
        if (type === "s") {
          const vNode = cell.getElementsByTagName("v")[0];
          const idx = Number(vNode?.textContent || "-1");
          value = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : "";
        } else if (type === "inlineStr") {
          const tNodes = Array.from(cell.getElementsByTagName("t"));
          value = tNodes.map((t) => t.textContent || "").join("");
        } else {
          const vNode = cell.getElementsByTagName("v")[0];
          value = vNode?.textContent || "";
        }
        rowArr[colIdx] = value.trim();
      }
      if (rowArr.some((v) => v && v.length > 0)) {
        mat.push(rowArr);
      }
    }
    return mat;
  };

  // Başlık satırını akıllı bul (üstte tek hücrelik başlık bandı varsa atla)
  const detectHeaderRowIdx = (mat: string[][]): number => {
    const scanLimit = Math.min(mat.length, 10);
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < scanLimit; i++) {
      const nonEmpty = mat[i].filter((v) => v && v.trim().length > 0).length;
      if (nonEmpty > bestScore) {
        bestScore = nonEmpty;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const parsedSheets: ParsedExcelSheet[] = [];
  let bestSheet: ParsedExcelSheet = { name: "", headers: [], rows: [] };

  for (const info of sheetInfos) {
    const mat = parseSheetMatrix(info.key);
    if (mat.length === 0) continue;
    const hIdx = detectHeaderRowIdx(mat);
    const rawHeaders = mat[hIdx].map((h) => (h || "").trim());
    const headers = rawHeaders.filter(Boolean);
    const rows: ParsedExcelRow[] = [];
    for (let i = hIdx + 1; i < mat.length; i++) {
      const r = mat[i];
      if (r.every((v) => !v)) continue;
      const obj: ParsedExcelRow = {};
      let doluHucre = 0;
      rawHeaders.forEach((h, idx) => {
        if (h) {
          const val = (r[idx] ?? "").trim();
          obj[h] = val;
          if (val) doluHucre++;
        }
      });
      if (doluHucre > 0) rows.push(obj);
    }
    const sheetObj: ParsedExcelSheet = { name: info.name, headers, rows };
    parsedSheets.push(sheetObj);
    if (
      rows.length > bestSheet.rows.length ||
      (rows.length === bestSheet.rows.length && headers.length > bestSheet.headers.length)
    ) {
      bestSheet = sheetObj;
    }
  }

  return {
    headers: bestSheet.headers,
    rows: bestSheet.rows,
    sheets: parsedSheets,
    activeSheet: bestSheet.name,
  };
}

export async function parseExcelOrCsvFile(file: File): Promise<ParsedExcelResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".xls")) {
    throw new Error("Eski .xls formatı desteklenmiyor. Lütfen Excel'de 'Farklı Kaydet -> .xlsx' veya '.csv' olarak kaydedip yükleyin.");
  }
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const text = await file.text();
    return parseCsvText(text);
  }
  const buf = await file.arrayBuffer();
  return parseXlsxBuffer(buf);
}

export type MappedAydinlatmaRow = {
  is_emri_no: string;
  ilce: string;
  adres: string;
  bekleme_suresi_gun: number;
  durum: string;
  aciklama: string;
};

export function mapAydinlatmaRows(rawRows: ParsedExcelRow[]): MappedAydinlatmaRow[] {
  return rawRows
    .map((raw) => {
      const normMap: Record<string, string> = {};
      Object.entries(raw).forEach(([k, v]) => {
        normMap[normalizeHeader(k)] = String(v ?? "").trim();
      });

      const is_emri_no =
        normMap["ISEMRINO"] ||
        normMap["ISEMRI"] ||
        normMap["EMIRNO"] ||
        normMap["TALEPNO"] ||
        "";
      const ilce = normMap["ILCE"] || normMap["ILCEADI"] || "";
      const adres =
        normMap["MAHALLEKOY"] ||
        normMap["MAHALLE"] ||
        normMap["KOY"] ||
        normMap["ADRES"] ||
        "";
      const beklemeRaw =
        normMap["BEKLEMEGUN"] ||
        normMap["BEKLEMESURESIGUN"] ||
        normMap["BEKLEMESURESI"] ||
        normMap["BEKLEME"] ||
        normMap["GUN"] ||
        "0";
      const durum = normMap["DURUM"] || "BEKLEMEDE";
      const aciklama = normMap["ACIKLAMA"] || "";

      return {
        is_emri_no: is_emri_no.trim(),
        ilce: ilce.trim(),
        adres: adres.trim(),
        bekleme_suresi_gun: parseTurkishNumber(beklemeRaw),
        durum: durum.trim() || "BEKLEMEDE",
        aciklama: aciklama.trim(),
      };
    })
    .filter((r) => r.is_emri_no.length > 0 && r.ilce.length > 0);
}
