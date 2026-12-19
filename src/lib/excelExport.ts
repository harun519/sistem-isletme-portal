export type ExcelTheme = "navy" | "violet" | "amber" | "rose" | "emerald" | "sky";

export type ExcelExportOptions = {
  title?: string;
  subtitle?: string;
  theme?: ExcelTheme;
  sheetName?: string;
  summaryRow?: (string | number | null | undefined)[];
};

function xmlEscape(val: unknown): string {
  return String(val ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colIndexToLetters(idx: number): string {
  let n = idx + 1;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createStoredZip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = encoder.encode(f.name);
    const crc = crc32(f.data);
    const size = f.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, f.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + eocd.length);
  let ptr = 0;
  for (const p of localParts) {
    out.set(p, ptr);
    ptr += p.length;
  }
  for (const p of centralParts) {
    out.set(p, ptr);
    ptr += p.length;
  }
  out.set(eocd, ptr);
  return out;
}

const THEME_HEX: Record<ExcelTheme, string> = {
  navy: "FF0F172A",
  violet: "FF6D28D9",
  amber: "FFD97706",
  rose: "FFBE123C",
  emerald: "FF047857",
  sky: "FF0369A1",
};

// Style indices:
// 0: normal white row (left)
// 1: title banner (navy bg, white bold 14pt)
// 2: subtitle bar (slate-100 bg, slate-600 9.5pt)
// 3: table header (theme bg, white bold 10.5pt, centered)
// 4: zebra row (slate-50 bg, left)
// 5: badge green (emerald-100 bg, emerald-800 bold, center)
// 6: badge amber (amber-100 bg, amber-800 bold, center)
// 7: badge rose (rose-100 bg, rose-800 bold, center)
// 8: summary footer row (slate-200 bg, slate-900 bold, top border)
// 9: normal white row (center, numeric)
// 10: zebra row (center, numeric)
function detectBadgeStyle(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s) return null;

  // Percentage like "%93,75" or "68.06%"
  const pctMatch = s.match(/^%?\s*(\d+(?:[.,]\d+)?)\s*%?$/);
  if (pctMatch && s.includes("%")) {
    const num = Number(pctMatch[1].replace(",", "."));
    if (Number.isFinite(num)) {
      if (num >= 90) return 5;
      if (num >= 70) return 6;
      return 7;
    }
  }

  const up = s.toLocaleUpperCase("tr-TR");
  if (["TAMAMLANDI", "ÇÖZÜLDÜ", "KAPANDI", "GİDERİLDİ", "UYGUN", "OK", "AKTİF"].includes(up)) return 5;
  if (["BEKLEMEDE", "BEKLİYOR", "DEVAM EDİYOR", "İNCELENİYOR", "UYGUNSUZ", "MALZEME BEKLİYOR"].includes(up)) return 6;
  if (["EŞLEŞMEDİ", "NOK", "ARIZALI", "İPTAL", "ACİL"].includes(up)) return 7;
  return null;
}

export function exportRowsToXlsx(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
  options?: ExcelExportOptions
): void {
  const encoder = new TextEncoder();
  const colCount = Math.max(headers.length, 1);
  const lastCol = colIndexToLetters(colCount - 1);
  const theme = options?.theme || "navy";
  const headerColor = THEME_HEX[theme];
  const sheetName = xmlEscape((options?.sheetName || "Rapor").slice(0, 31));
  const titleText =
    options?.title ||
    filename
      .replace(/\.xlsx$/i, "")
      .replace(/_/g, " ")
      .toLocaleUpperCase("tr-TR");
  const nowStr = new Date().toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const subtitleText =
    options?.subtitle || `Oluşturulma: ${nowStr} • Toplam Kayıt: ${rows.length} • Sistem İşletme Portalı`;

  const colWidths = headers.map((h, colIdx) => {
    let maxLen = String(h || "").length + 2;
    for (const r of rows) {
      const len = String(r[colIdx] ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    if (options?.summaryRow) {
      const sLen = String(options.summaryRow[colIdx] ?? "").length;
      if (sLen > maxLen) maxLen = sLen;
    }
    return Math.min(Math.max(maxLen + 5, 13), 46);
  });

  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");

  const titleRowXml =
    `<row r="1" ht="30" customHeight="1">` +
    headers
      .map((_, i) => {
        const ref = `${colIndexToLetters(i)}1`;
        return i === 0
          ? `<c r="${ref}" t="inlineStr" s="1"><is><t>${xmlEscape(titleText)}</t></is></c>`
          : `<c r="${ref}" s="1"/>`;
      })
      .join("") +
    `</row>`;

  const subtitleRowXml =
    `<row r="2" ht="20" customHeight="1">` +
    headers
      .map((_, i) => {
        const ref = `${colIndexToLetters(i)}2`;
        return i === 0
          ? `<c r="${ref}" t="inlineStr" s="2"><is><t>${xmlEscape(subtitleText)}</t></is></c>`
          : `<c r="${ref}" s="2"/>`;
      })
      .join("") +
    `</row>`;

  const spacerRowXml = `<row r="3" ht="8" customHeight="1"/>`;

  const headerRowXml =
    `<row r="4" ht="26" customHeight="1">` +
    headers
      .map(
        (h, cIdx) =>
          `<c r="${colIndexToLetters(cIdx)}4" t="inlineStr" s="3"><is><t>${xmlEscape(h)}</t></is></c>`
      )
      .join("") +
    `</row>`;

  const bodyRowsXml = rows
    .map((r, rIdx) => {
      const rowNum = rIdx + 5;
      const isZebra = rIdx % 2 === 1;
      const cells = headers
        .map((_, cIdx) => {
          const val = r[cIdx];
          const ref = `${colIndexToLetters(cIdx)}${rowNum}`;
          const badge = detectBadgeStyle(val);
          if (typeof val === "number" && Number.isFinite(val)) {
            const abs = Math.abs(val);
            const digits = abs === 0 ? 0 : abs < 0.001 ? 6 : abs < 1 ? 4 : 2;
            const cleanNum = Number(val.toFixed(digits));
            const st = isZebra ? 10 : 9;
            return `<c r="${ref}" s="${st}"><v>${cleanNum}</v></c>`;
          }
          if (typeof val === "string") {
            const trimmed = val.trim();
            if (
              /^[+-]?\d+(?:[.,]\d+)?[eE][+-]?\d+$/.test(trimmed) ||
              /^[+-]?\d+[.,]\d{3,}$/.test(trimmed)
            ) {
              const parsed = Number(trimmed.replace(",", "."));
              if (Number.isFinite(parsed)) {
                const abs = Math.abs(parsed);
                const digits = abs === 0 ? 0 : abs < 0.001 ? 6 : abs < 1 ? 4 : 2;
                const cleanNum = Number(parsed.toFixed(digits));
                const st = isZebra ? 10 : 9;
                return `<c r="${ref}" s="${st}"><v>${cleanNum}</v></c>`;
              }
            }
          }
          const st = badge ?? (isZebra ? 4 : 0);
          return `<c r="${ref}" t="inlineStr" s="${st}"><is><t>${xmlEscape(val ?? "")}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowNum}" ht="21" customHeight="1">${cells}</row>`;
    })
    .join("");

  let summaryRowXml = "";
  const lastDataRow = rows.length + 4;
  if (options?.summaryRow && options.summaryRow.length > 0) {
    const sumNum = lastDataRow + 1;
    const cells = headers
      .map((_, cIdx) => {
        const val = options.summaryRow?.[cIdx];
        const ref = `${colIndexToLetters(cIdx)}${sumNum}`;
        if (typeof val === "number" && Number.isFinite(val)) {
          return `<c r="${ref}" s="8"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr" s="8"><is><t>${xmlEscape(val ?? "")}</t></is></c>`;
      })
      .join("");
    summaryRowXml = `<row r="${sumNum}" ht="24" customHeight="1">${cells}</row>`;
  }

  const mergeXml =
    colCount > 1
      ? `<mergeCells count="2"><mergeCell ref="A1:${lastCol}1"/><mergeCell ref="A2:${lastCol}2"/></mergeCells>`
      : "";

  const autoFilterXml = rows.length > 0 ? `<autoFilter ref="A4:${lastCol}${lastDataRow}"/>` : "";

  const sheetXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${titleRowXml}${subtitleRowXml}${spacerRowXml}${headerRowXml}${bodyRowsXml}${summaryRowXml}</sheetData>` +
    `${autoFilterXml}${mergeXml}` +
    `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>` +
    `</worksheet>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="7">` +
    `<font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>` + // 0: normal
    `<font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` + // 1: title white bold
    `<font><i/><sz val="9.5"/><color rgb="FF475569"/><name val="Calibri"/></font>` + // 2: subtitle italic
    `<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` + // 3: header white bold
    `<font><b/><sz val="10"/><color rgb="FF065F46"/><name val="Calibri"/></font>` + // 4: green text
    `<font><b/><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font>` + // 5: amber text
    `<font><b/><sz val="10"/><color rgb="FF9F1239"/><name val="Calibri"/></font>` + // 6: rose text
    `</fonts>` +
    `<fills count="10">` +
    `<fill><patternFill patternType="none"/></fill>` + // 0
    `<fill><patternFill patternType="gray125"/></fill>` + // 1
    `<fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill>` + // 2: title navy
    `<fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>` + // 3: subtitle slate-100
    `<fill><patternFill patternType="solid"><fgColor rgb="${headerColor}"/></patternFill></fill>` + // 4: header theme
    `<fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>` + // 5: zebra slate-50
    `<fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/></patternFill></fill>` + // 6: green bg
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>` + // 7: amber bg
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFFE4E6"/></patternFill></fill>` + // 8: rose bg
    `<fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill>` + // 9: summary slate-200
    `</fills>` +
    `<borders count="3">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` + // 0
    `<border>` + // 1: thin slate border
    `<left style="thin"><color rgb="FFE2E8F0"/></left>` +
    `<right style="thin"><color rgb="FFE2E8F0"/></right>` +
    `<top style="thin"><color rgb="FFE2E8F0"/></top>` +
    `<bottom style="thin"><color rgb="FFE2E8F0"/></bottom>` +
    `<diagonal/></border>` +
    `<border>` + // 2: summary top/bottom thick navy
    `<left style="thin"><color rgb="FFCBD5E1"/></left>` +
    `<right style="thin"><color rgb="FFCBD5E1"/></right>` +
    `<top style="medium"><color rgb="FF0F172A"/></top>` +
    `<bottom style="double"><color rgb="FF0F172A"/></bottom>` +
    `<diagonal/></border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="11">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="0"/></xf>` + // 0: normal
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>` + // 1: title
    `<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>` + // 2: subtitle
    `<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` + // 3: header
    `<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` + // 4: zebra
    `<xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 5: badge green
    `<xf numFmtId="0" fontId="5" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 6: badge amber
    `<xf numFmtId="0" fontId="6" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 7: badge rose
    `<xf numFmtId="0" fontId="0" fillId="9" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 8: summary
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 9: normal center
    `<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 10: zebra center
    `</cellXfs>` +
    `</styleSheet>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const zipBytes = createStoredZip([
    { name: "[Content_Types].xml", data: encoder.encode(contentTypesXml) },
    { name: "_rels/.rels", data: encoder.encode(rootRelsXml) },
    { name: "xl/workbook.xml", data: encoder.encode(workbookXml) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRelsXml) },
    { name: "xl/styles.xml", data: encoder.encode(stylesXml) },
    { name: "xl/worksheets/sheet1.xml", data: encoder.encode(sheetXml) },
  ]);

  const blob = new Blob([zipBytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
