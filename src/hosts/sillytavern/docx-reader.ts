// Zero-dependency native .docx (Office Open XML) text extractor for browser and Node 24+.
// Parses ZIP Central Directory (compatible with bit-3 Data Descriptor files where Local File Header sizes are 0),
// inflates word/document.xml via native DecompressionStream('deflate-raw') with a strict 64 MB cap,
// and converts WordprocessingML paragraphs/headings into plain text with Markdown heading prefixes for splitBook().

export const MAX_DOCX_XML_BYTES = 64 * 1024 * 1024;
const MAX_DOCX_STYLES_BYTES = 4 * 1024 * 1024;

const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] as const;
const SIG_EOCD = 0x06054b50;
const SIG_CD_FILE = 0x02014b50;
const SIG_LOCAL_FILE = 0x04034b50;

const ERR_LEGACY_DOC = '检测到旧版二进制 .doc 文档（即使后缀为 .docx），请在 Word 或 WPS 中「另存为 .docx 或 .txt」后再导入。';
const ERR_INVALID_DOCX = '这不是有效的 .docx 文档（可能已损坏），请用 Word 或 WPS 重新「另存为 .docx」后再导入。';
const ERR_MISSING_DOCUMENT_XML = '该压缩包中缺少 word/document.xml，不是有效的 .docx 正文文档。';
const ERR_ZIP_BOMB = '文档解压体积超出安全上限（64 MB），请拆分后再导入。';
const ERR_EMPTY_DOCX = '未从 .docx 文档中读取到正文文字（文档可能仅包含图片或为空）。';

interface CentralDirEntry {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function isOle2LegacyDoc(bytes: Uint8Array): boolean {
  if (bytes.length < OLE2_MAGIC.length) return false;
  for (let i = 0; i < OLE2_MAGIC.length; i++) {
    if (bytes[i] !== OLE2_MAGIC[i]) return false;
  }
  return true;
}

function findEocdOffset(bytes: Uint8Array, dv: DataView): number {
  if (bytes.length < 22) return -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  let fallback = -1;
  for (let pos = bytes.length - 22; pos >= minOffset; pos--) {
    if (dv.getUint32(pos, true) !== SIG_EOCD) continue;
    const commentLen = dv.getUint16(pos + 20, true);
    if (pos + 22 + commentLen === bytes.length) {
      return pos;
    }
    if (fallback < 0) fallback = pos;
  }
  return fallback;
}

function findDocxEntries(
  bytes: Uint8Array,
  dv: DataView,
  eocdOffset: number,
): { documentEntry: CentralDirEntry | null; stylesEntry: CentralDirEntry | null } {
  const entryCount = dv.getUint16(eocdOffset + 10, true);
  const cdSize = dv.getUint32(eocdOffset + 12, true);
  const cdOffset = dv.getUint32(eocdOffset + 16, true);
  if (cdOffset > bytes.length || cdSize > bytes.length || cdOffset + cdSize > bytes.length || cdOffset > eocdOffset) {
    throw new Error(ERR_INVALID_DOCX);
  }
  const cdEnd = cdOffset + cdSize;
  const nameDecoder = new TextDecoder('utf-8');
  let pos = cdOffset;
  let parsed = 0;
  let documentEntry: CentralDirEntry | null = null;
  let stylesEntry: CentralDirEntry | null = null;
  while (pos + 46 <= cdEnd && parsed < entryCount) {
    if (dv.getUint32(pos, true) !== SIG_CD_FILE) {
      throw new Error(ERR_INVALID_DOCX);
    }
    const compressionMethod = dv.getUint16(pos + 10, true);
    const compressedSize = dv.getUint32(pos + 20, true);
    const uncompressedSize = dv.getUint32(pos + 24, true);
    const fileNameLen = dv.getUint16(pos + 28, true);
    const extraLen = dv.getUint16(pos + 30, true);
    const commentLen = dv.getUint16(pos + 32, true);
    const localHeaderOffset = dv.getUint32(pos + 42, true);
    const recordEnd = pos + 46 + fileNameLen + extraLen + commentLen;
    if (recordEnd > cdEnd) {
      throw new Error(ERR_INVALID_DOCX);
    }
    const rawName = nameDecoder.decode(bytes.subarray(pos + 46, pos + 46 + fileNameLen));
    const normalized = rawName.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
    if (normalized === 'word/document.xml' && !documentEntry) {
      documentEntry = {
        name: normalized,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      };
    } else if (normalized === 'word/styles.xml' && !stylesEntry) {
      stylesEntry = {
        name: normalized,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      };
    }
    if (documentEntry && stylesEntry) break;
    pos = recordEnd;
    parsed++;
  }
  return { documentEntry, stylesEntry };
}

function sliceCompressedPayload(bytes: Uint8Array, dv: DataView, entry: CentralDirEntry): Uint8Array {
  const lfh = entry.localHeaderOffset;
  if (lfh + 30 > bytes.length || dv.getUint32(lfh, true) !== SIG_LOCAL_FILE) {
    throw new Error(ERR_INVALID_DOCX);
  }
  const lfhNameLen = dv.getUint16(lfh + 26, true);
  const lfhExtraLen = dv.getUint16(lfh + 28, true);
  const dataStart = lfh + 30 + lfhNameLen + lfhExtraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataStart > bytes.length || dataEnd > bytes.length || dataEnd < dataStart) {
    throw new Error(ERR_INVALID_DOCX);
  }
  return bytes.subarray(dataStart, dataEnd);
}

async function inflateRawBounded(payload: Uint8Array, maxBytes: number): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('当前运行环境缺少原生 DecompressionStream，无法解压 .docx，请在 Word 或 WPS 中另存为 .txt 后导入。');
  }
  let ds: DecompressionStream;
  try {
    ds = new DecompressionStream('deflate-raw');
  } catch {
    throw new Error('当前运行环境不支持 deflate-raw 解压，无法读取 .docx，请在 Word 或 WPS 中另存为 .txt 后导入。');
  }
  const writer = ds.writable.getWriter();
  const inputCopy = new Uint8Array(payload.byteLength);
  inputCopy.set(payload);

  const writePromise: Promise<unknown> = (async () => {
    await writer.write(inputCopy);
    await writer.close();
    return null;
  })().catch((err) => err);

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let oversized = false;
  try {
    while (true) {
      const step = await reader.read();
      if (step.done) break;
      const chunk = step.value;
      if (!chunk || !chunk.byteLength) continue;
      total += chunk.byteLength;
      if (total > maxBytes) {
        oversized = true;
        await reader.cancel().catch(() => {});
        await writer.abort().catch(() => {});
        throw new Error(ERR_ZIP_BOMB);
      }
      chunks.push(chunk);
    }
  } catch (err) {
    if (oversized) throw err;
    await reader.cancel().catch(() => {});
    await writer.abort().catch(() => {});
    throw new Error(ERR_INVALID_DOCX);
  } finally {
    reader.releaseLock();
    await writePromise;
  }

  const writeErr = await writePromise;
  if (writeErr) {
    throw new Error(ERR_INVALID_DOCX);
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

const NAMED_XML_ENTITIES: Record<string, string> = {
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  amp: '&',
};

function decodeXmlEntities(raw: string): string {
  return raw.replace(
    /&(?:#x([0-9a-fA-F]+)|#(\d+)|(lt|gt|quot|apos|amp));/g,
    (match, hex?: string, dec?: string, named?: string) => {
      if (named) return NAMED_XML_ENTITIES[named] ?? match;
      const cp = hex ? Number.parseInt(hex, 16) : Number.parseInt(dec!, 10);
      if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '';
      return String.fromCodePoint(cp);
    },
  );
}

function matchHeadingName(rawName: string): number {
  const val = rawName.trim();
  if (!val) return 0;
  if (/^title$/i.test(val) || val === '标题') return 1;
  const enHeading = /^heading\s*([1-6])$/i.exec(val);
  if (enHeading) return Math.min(5, Math.max(1, Number(enHeading[1])));
  const zhHeading = /^标题\s*([1-6])$/.exec(val);
  if (zhHeading) return Math.min(5, Math.max(1, Number(zhHeading[1])));
  return 0;
}

function parseStyleHeadingMap(stylesXml: string): Map<string, number> {
  const map = new Map<string, number>();
  const styleRe = /<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/gi;
  let match: RegExpExecArray | null;
  while ((match = styleRe.exec(stylesXml)) !== null) {
    const attrs = match[1] || '';
    const body = match[2] || '';
    const idMatch = /\bw:styleId\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (!idMatch) continue;
    const styleId = decodeXmlEntities(idMatch[1]).trim();
    if (!styleId) continue;
    let level = 0;
    const nameMatch = /<w:name\b[^>]*\bw:val\s*=\s*["']([^"']+)["']/i.exec(body);
    if (nameMatch) {
      level = matchHeadingName(decodeXmlEntities(nameMatch[1]));
    }
    if (!level) {
      const outlineMatch = /<w:outlineLvl\b[^>]*\bw:val\s*=\s*["'](\d+)["']/i.exec(body);
      if (outlineMatch) {
        const lvl = Number(outlineMatch[1]);
        if (Number.isInteger(lvl) && lvl >= 0 && lvl <= 4) {
          level = Math.min(5, lvl + 1);
        }
      }
    }
    if (level > 0) {
      map.set(styleId, level);
    }
  }
  return map;
}

function detectHeadingLevel(paragraphXml: string, styleHeadingMap?: ReadonlyMap<string, number>): number {
  const pPrMatch = /<w:pPr(?:\s[^>]*)?>([\s\S]*?)<\/w:pPr>/i.exec(paragraphXml);
  const scope = pPrMatch ? pPrMatch[1] : paragraphXml;
  const styleMatch = /<w:pStyle\b[^>]*\bw:val\s*=\s*["']([^"']+)["']/i.exec(scope);
  if (styleMatch) {
    const val = decodeXmlEntities(styleMatch[1]).trim();
    const mapped = styleHeadingMap?.get(val);
    if (mapped && mapped > 0) return mapped;
    const direct = matchHeadingName(val);
    if (direct > 0) return direct;
  }
  const outlineMatch = /<w:outlineLvl\b[^>]*\bw:val\s*=\s*["'](\d+)["']/i.exec(scope);
  if (outlineMatch) {
    const lvl = Number(outlineMatch[1]);
    if (Number.isInteger(lvl) && lvl >= 0 && lvl <= 4) {
      return Math.min(5, lvl + 1);
    }
  }
  return 0;
}

function extractWordprocessingMlText(xml: string, styleHeadingMap?: ReadonlyMap<string, number>): string {
  const cleaned = xml
    .replace(/<w:del\b[^>]*>[\s\S]*?<\/w:del>/gi, '')
    .replace(/<w:delText\b[^>]*>[\s\S]*?<\/w:delText>/gi, '')
    .replace(/<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/gi, '');

  const lines: string[] = [];
  const paraRe = /<w:p(?:\s[^>]*)?\/>|<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/gi;
  const inlineRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab(?:\s[^>]*)?\/>|<w:(?:br|cr)(?:\s[^>]*)?\/>/gi;

  let paraMatch: RegExpExecArray | null;
  while ((paraMatch = paraRe.exec(cleaned)) !== null) {
    const inner = paraMatch[1];
    if (inner === undefined) continue; // self-closing <w:p/>
    let buf = '';
    inlineRe.lastIndex = 0;
    let tok: RegExpExecArray | null;
    while ((tok = inlineRe.exec(inner)) !== null) {
      if (tok[1] !== undefined) {
        buf += decodeXmlEntities(tok[1]);
      } else if (/^<w:tab/i.test(tok[0])) {
        buf += '\t';
      } else {
        buf += '\n';
      }
    }
    const normalized = buf.replace(/\r\n?/g, '\n');
    if (!normalized.trim()) continue;
    const headingLevel = detectHeadingLevel(inner, styleHeadingMap);
    if (headingLevel > 0 && !/^\s*#/.test(normalized)) {
      lines.push(`${'#'.repeat(headingLevel)} ${normalized.trim()}`);
    } else {
      lines.push(normalized);
    }
  }
  return lines.join('\n');
}

async function readZipEntryBytes(
  bytes: Uint8Array,
  dv: DataView,
  entry: CentralDirEntry,
  maxBytes: number,
): Promise<Uint8Array> {
  if (entry.uncompressedSize > maxBytes) {
    throw new Error(ERR_ZIP_BOMB);
  }
  const compressed = sliceCompressedPayload(bytes, dv, entry);
  if (entry.compressionMethod === 0) {
    if (compressed.byteLength > maxBytes) {
      throw new Error(ERR_ZIP_BOMB);
    }
    return compressed;
  }
  if (entry.compressionMethod === 8) {
    return inflateRawBounded(compressed, maxBytes);
  }
  throw new Error(`暂不支持此 .docx 压缩方式（method=${entry.compressionMethod}），请在 Word 或 WPS 中重新「另存为 .docx」后再导入。`);
}

export async function extractTextFromDocx(input: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = input instanceof Uint8Array
    ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    : new Uint8Array(input);

  if (isOle2LegacyDoc(bytes)) {
    throw new Error(ERR_LEGACY_DOC);
  }
  if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error(ERR_INVALID_DOCX);
  }

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = findEocdOffset(bytes, dv);
  if (eocdOffset < 0) {
    throw new Error(ERR_INVALID_DOCX);
  }

  const { documentEntry, stylesEntry } = findDocxEntries(bytes, dv, eocdOffset);
  if (!documentEntry) {
    throw new Error(ERR_MISSING_DOCUMENT_XML);
  }

  const xmlBytes = await readZipEntryBytes(bytes, dv, documentEntry, MAX_DOCX_XML_BYTES);

  let styleHeadingMap: Map<string, number> | undefined;
  if (stylesEntry && stylesEntry.uncompressedSize <= MAX_DOCX_STYLES_BYTES) {
    try {
      const stylesBytes = await readZipEntryBytes(bytes, dv, stylesEntry, MAX_DOCX_STYLES_BYTES);
      const stylesXml = new TextDecoder('utf-8').decode(stylesBytes);
      const parsedMap = parseStyleHeadingMap(stylesXml);
      if (parsedMap.size > 0) styleHeadingMap = parsedMap;
    } catch {
      // Optional styles.xml parsing must never fail main document extraction.
    }
  }

  const xml = new TextDecoder('utf-8').decode(xmlBytes);
  const text = extractWordprocessingMlText(xml, styleHeadingMap);
  if (!text.trim()) {
    throw new Error(ERR_EMPTY_DOCX);
  }
  return text;
}
