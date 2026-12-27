import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validatePackText } from '../../src/core';
import { MAX_DOCX_XML_BYTES, extractTextFromDocx } from '../../src/hosts/sillytavern/docx-reader';
import { getMotherPack, saveMotherPack } from '../../src/hosts/sillytavern/mother-pack-store';
import { emptyWorld, encodeWorld, splitBook } from '../../src/hosts/sillytavern/world-draft';
import { appendReply, runAutoExtraction, runSelection } from '../../src/hosts/sillytavern/world-extract';
import { readSource } from '../../src/hosts/sillytavern/world-files';
import {
  applyAndSanitizeNovelSynthesis,
  deepPackStats,
  dossierStats,
  synthesizeNovelDeepPack,
} from '../../src/hosts/sillytavern/world-novel-deep';

// ---- Minimal ZIP builder for real .docx unit tests (zero external deps) ----

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  const writeDone = (async () => {
    await writer.write(copy);
    await writer.close();
  })();
  const reader = cs.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const step = await reader.read();
    if (step.done) break;
    if (step.value?.byteLength) {
      chunks.push(step.value);
      total += step.value.byteLength;
    }
  }
  await writeDone;
  const out = new Uint8Array(total);
  let off = 0;
  for (const chunk of chunks) {
    out.set(chunk, off);
    off += chunk.byteLength;
  }
  return out;
}

interface ZipEntrySpec {
  name: string;
  data: Uint8Array;
  method?: 0 | 8;
  dataDescriptor?: boolean;
  overrideCdUncompressedSize?: number;
}

async function buildZipBuffer(entries: ZipEntrySpec[]): Promise<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const method = entry.method ?? 0;
    const raw = entry.data;
    const compressed = method === 8 ? await deflateRaw(raw) : raw;
    const crc = crc32(raw);
    const flags = entry.dataDescriptor ? 0x0008 : 0x0000;

    // Local File Header (30 bytes + name)
    const lfh = new Uint8Array(30 + nameBytes.length);
    const ldv = new DataView(lfh.buffer);
    ldv.setUint32(0, 0x04034b50, true);
    ldv.setUint16(4, 20, true);
    ldv.setUint16(6, flags, true);
    ldv.setUint16(8, method, true);
    ldv.setUint32(14, entry.dataDescriptor ? 0 : crc, true);
    ldv.setUint32(18, entry.dataDescriptor ? 0 : compressed.length, true);
    ldv.setUint32(22, entry.dataDescriptor ? 0 : raw.length, true);
    ldv.setUint16(26, nameBytes.length, true);
    ldv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);
    localParts.push(lfh, compressed);

    let ddLen = 0;
    if (entry.dataDescriptor) {
      const dd = new Uint8Array(16);
      const ddv = new DataView(dd.buffer);
      ddv.setUint32(0, 0x08074b50, true);
      ddv.setUint32(4, crc, true);
      ddv.setUint32(8, compressed.length, true);
      ddv.setUint32(12, raw.length, true);
      localParts.push(dd);
      ddLen = 16;
    }

    // Central Directory Header (46 bytes + name)
    const cd = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(cd.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(8, flags, true);
    cdv.setUint16(10, method, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, compressed.length, true);
    cdv.setUint32(24, entry.overrideCdUncompressedSize ?? raw.length, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint16(30, 0, true);
    cdv.setUint16(32, 0, true);
    cdv.setUint32(42, localOffset, true);
    cd.set(nameBytes, 46);
    cdParts.push(cd);

    localOffset += lfh.length + compressed.length + ddLen;
  }

  const cdSize = cdParts.reduce((n, b) => n + b.length, 0);
  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, cdSize, true);
  edv.setUint32(16, localOffset, true);
  edv.setUint16(20, 0, true);

  const all = [...localParts, ...cdParts, eocd];
  const total = all.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of all) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

const SAMPLE_DOCX_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>暴雨中的旧钟楼</w:t></w:r>
    </w:p>
    <w:p/>
    <w:p>
      <w:r><w:t>清晨时分，林岚推开铁门</w:t><w:tab/><w:t>递出密信</w:t><w:br/><w:t>符文刻着 &amp;&lt;&gt;&quot;&apos;&#x4E2D;&#25991; 与 &amp;lt;原样&amp;gt;。</w:t></w:r>
      <w:del w:id="1"><w:r><w:delText>这段已删修订不应出现</w:delText></w:r></w:del>
      <w:r><w:instrText>TOC \\o "1-3" \\h</w:instrText></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="标题 2"/></w:pPr>
      <w:r><w:t>星塔议会密谈</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>沈墨在石阶尽头停下脚步，确认星纹锁已经亮起。</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;

function makeNovelPassageReply(day: number, title: string, quote: string, people: string[], dossier?: Record<string, unknown>) {
  return JSON.stringify({
    events: [
      {
        title,
        day,
        time: '09:30',
        dayExact: true,
        timeExact: true,
        when: '',
        endDay: null,
        endTime: '',
        endWhen: '',
        endExact: false,
        people,
        places: ['白港钟楼'],
        trigger: '局势突变',
        course: `${people.join('与')}在现场推进调查并交换情报。`,
        result: '双方达成初步共识。',
        impact: '推动下一阶段的同盟。',
        quote,
        public: false,
        causedBy: null,
      },
    ],
    ...(dossier ? { dossier } : {}),
  });
}

// ---- Test Suite 1: Native .docx reader & legacy .doc guidance ----

describe('M28.16 Part 1 — zero-dependency native .docx reader', () => {
  const xmlBytes = new TextEncoder().encode(SAMPLE_DOCX_XML);

  it.each([
    { label: 'Stored (method=0)', method: 0 as const, dataDescriptor: false },
    { label: 'Deflate (method=8)', method: 8 as const, dataDescriptor: false },
    { label: 'Deflate + Data Descriptor (bit 3, Local Header sizes=0)', method: 8 as const, dataDescriptor: true },
  ])('extracts headings, tabs, breaks, XML entities and strips deleted/field text ($label)', async ({ method, dataDescriptor }) => {
    const zip = await buildZipBuffer([
      { name: '[Content_Types].xml', data: new TextEncoder().encode('<Types/>'), method },
      { name: 'word/document.xml', data: xmlBytes, method, dataDescriptor },
    ]);

    const extracted = await extractTextFromDocx(zip);
    expect(extracted).toContain('# 暴雨中的旧钟楼');
    expect(extracted).toContain('## 星塔议会密谈');
    expect(extracted).toContain('清晨时分，林岚推开铁门\t递出密信\n符文刻着 &<>"\'中文 与 &lt;原样&gt;。');
    expect(extracted).not.toContain('这段已删修订不应出现');
    expect(extracted).not.toContain('TOC');

    // splitBook must automatically recognize the emitted Markdown heading levels as chapters
    const passages = splitBook(extracted, 'novel.docx');
    expect(passages.length).toBe(2);
    expect(passages[0].chapter).toContain('# 暴雨中的旧钟楼');
    expect(passages[1].chapter).toContain('## 星塔议会密谈');

    // End-to-end via readSource(File)
    const file = new File([zip], 'novel.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const viaReadSource = await readSource(file);
    expect(viaReadSource).toBe(extracted);
  });

  it('rejects legacy .doc files, renamed OLE2 .doc files, corrupt archives, and missing document.xml with clear Chinese hints', async () => {
    const legacyDocFile = new File([new Uint8Array([1, 2, 3, 4])], 'draft.doc');
    await expect(readSource(legacyDocFile)).rejects.toThrow('暂不支持旧版二进制 .doc 格式');

    const ole2Header = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
    await expect(extractTextFromDocx(ole2Header)).rejects.toThrow('检测到旧版二进制 .doc 文档');
    const disguisedDocx = new File([ole2Header], 'renamed.docx');
    await expect(readSource(disguisedDocx)).rejects.toThrow('检测到旧版二进制 .doc 文档');

    const notZip = new TextEncoder().encode('plain text pretending to be docx');
    await expect(extractTextFromDocx(notZip)).rejects.toThrow('这不是有效的 .docx 文档');

    const zipWithoutDocXml = await buildZipBuffer([
      { name: 'readme.txt', data: new TextEncoder().encode('hello'), method: 0 },
    ]);
    await expect(extractTextFromDocx(zipWithoutDocXml)).rejects.toThrow('缺少 word/document.xml');

    const emptyDocZip = await buildZipBuffer([
      {
        name: 'word/document.xml',
        data: new TextEncoder().encode('<w:document><w:body><w:p/></w:body></w:document>'),
        method: 0,
      },
    ]);
    await expect(extractTextFromDocx(emptyDocZip)).rejects.toThrow('未从 .docx 文档中读取到正文文字');
  });

  it('blocks zip-bombs via both Central Directory header check and streaming inflate byte cap', async () => {
    // 1. Declared Central Directory size > 64 MB
    const headerBomb = await buildZipBuffer([
      {
        name: 'word/document.xml',
        data: new TextEncoder().encode('<w:p><w:r><w:t>tiny</w:t></w:r></w:p>'),
        method: 0,
        overrideCdUncompressedSize: MAX_DOCX_XML_BYTES + 1024,
      },
    ]);
    await expect(extractTextFromDocx(headerBomb)).rejects.toThrow('64 MB');

    // 2. Real compressed deflate bomb (> 64 MB of spaces compresses to ~65 KB) with forged small CD uncompressedSize
    const hugeSpaces = new Uint8Array(MAX_DOCX_XML_BYTES + 1024 * 1024);
    hugeSpaces.fill(0x20);
    const streamBomb = await buildZipBuffer([
      {
        name: 'word/document.xml',
        data: hugeSpaces,
        method: 8,
        overrideCdUncompressedSize: 128,
      },
    ]);
    expect(streamBomb.byteLength).toBeLessThan(256 * 1024);
    await expect(extractTextFromDocx(streamBomb)).rejects.toThrow('64 MB');
  });

  it('maps Chinese Word numeric/custom styleIds via word/styles.xml (heading name & outlineLvl) for splitBook()', async () => {
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="1">
    <w:name w:val="heading 1"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="a3">
    <w:name w:val="自定义小节"/>
    <w:pPr><w:outlineLvl w:val="1"/></w:pPr>
  </w:style>
</w:styles>`;
    const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="1"/></w:pPr>
      <w:r><w:t>第一卷 霜港黎明</w:t></w:r>
    </w:p>
    <w:p><w:r><w:t>海雾散去后，钟楼敲响了七下。</w:t></w:r></w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="a3"/></w:pPr>
      <w:r><w:t>密室会谈</w:t></w:r>
    </w:p>
    <w:p><w:r><w:t>林岚摊开星图，指出潮汐异常的坐标。</w:t></w:r></w:p>
  </w:body>
</w:document>`;
    const zip = await buildZipBuffer([
      { name: 'word/styles.xml', data: new TextEncoder().encode(stylesXml), method: 8 },
      { name: 'word/document.xml', data: new TextEncoder().encode(docXml), method: 8, dataDescriptor: true },
    ]);

    const extracted = await extractTextFromDocx(zip);
    expect(extracted).toContain('# 第一卷 霜港黎明');
    expect(extracted).toContain('## 密室会谈');
    const passages = splitBook(extracted, 'cn-word.docx');
    expect(passages.length).toBe(2);
    expect(passages[0].chapter).toContain('# 第一卷 霜港黎明');
    expect(passages[1].chapter).toContain('## 密室会谈');
  });

  it('performs single-pass XML entity decoding so nested numeric entities like &#38;lt; never double-decode', async () => {
    const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>字面保留 &#38;lt;tag&#38;gt; 与 &#x26;quot; 以及正常 &lt;实义&gt;。</w:t></w:r></w:p>
  </w:body>
</w:document>`;
    const zip = await buildZipBuffer([
      { name: 'word/document.xml', data: new TextEncoder().encode(docXml), method: 0 },
    ]);

    const extracted = await extractTextFromDocx(zip);
    expect(extracted).toBe('字面保留 &lt;tag&gt; 与 &quot; 以及正常 <实义>。');
  });
});

// ---- Test Suite 2: Unlimited resumable full-novel auto-extraction ----

describe('M28.16 Part 2 — runAutoExtraction checkpointing, retry, pause/resume & runSelection regression', () => {
  function makeLongDraft(passageCount: number) {
    const d = emptyWorld();
    const lines: string[] = [];
    for (let i = 1; i <= passageCount; i++) {
      lines.push(`# 第${i}章 事件编号${i}`);
      lines.push(`第${i}天上午，林岚与沈墨在白港钟楼核对第${i}份卷宗并留下记号。`);
    }
    d.passages = splitBook(lines.join('\n'), 'long-novel.txt');
    return d;
  }

  it('processes > 64 passages (72 passages) in strict source order, checkpoints every 8 passages, and stops on unconfirmed storage until a save-only retry', async () => {
    const d = makeLongDraft(72);
    expect(d.passages.length).toBe(72);

    const checkpoints: number[] = [];
    const checkpointErrors: unknown[] = [];

    let requests = 0, offset = 0;
    const resume = () => runAutoExtraction(
      d,
      d.passages.filter(p=>p.status!=='done'),
      new AbortController().signal,
      async (messages) => {
        requests++;
        const payload = JSON.parse(messages[1].content) as { chapter: string; body: string };
        const m = /第(\d+)章/.exec(payload.chapter);
        const idx = m ? Number(m[1]) : 1;
        // Delay odd indices slightly longer so even indices resolve first, verifying source-order commit.
        await new Promise((r) => setTimeout(r, idx % 2 === 1 ? 6 : 1));
        return makeNovelPassageReply(idx, `事件#${idx}`, `核对第${idx}份卷宗`, ['林岚', '沈墨']);
      },
      () => {},
      {
        checkpointEvery: 8,
        retryDelayMs: () => 0,
        onCheckpoint: async (st) => {
          checkpoints.push(offset + st.processed);
          if (checkpoints.length === 2) {
            throw new Error('simulated transient disk hiccup');
          }
        },
        onCheckpointError: (err) => {
          checkpointErrors.push(err);
        },
      },
    );

    await expect(resume()).rejects.toThrow('simulated transient disk hiccup');
    expect(requests).toBe(16);
    expect(d.passages.filter(p=>p.status==='done')).toHaveLength(16);
    const restored=structuredClone(d);
    offset=restored.passages.filter(p=>p.status==='done').length;
    Object.assign(d,restored);
    const stats=await resume();
    expect(stats).toEqual({ total: 56, processed: 56, succeeded: 56, failed: 0 });
    expect(requests).toBe(72);
    expect(d.passages.every((p) => p.status === 'done')).toBe(true);
    expect(d.world.events.length).toBe(72);
    // Strict source order check
    expect(d.world.events.map((e) => e.title)).toEqual(
      Array.from({ length: 72 }, (_, i) => `事件#${i + 1}`),
    );
    expect(checkpoints).toEqual([8, 16, 24, 32, 40, 48, 56, 64, 72]);
    expect(checkpointErrors.length).toBe(1);
  });

  it('automatically retries transient 429 and truncated-JSON failures and recovers cleanly', async () => {
    const d = makeLongDraft(4);
    const attemptsByChapter = new Map<string, number>();

    const stats = await runAutoExtraction(
      d,
      [...d.passages],
      new AbortController().signal,
      async (messages) => {
        const payload = JSON.parse(messages[1].content) as { chapter: string };
        const count = (attemptsByChapter.get(payload.chapter) ?? 0) + 1;
        attemptsByChapter.set(payload.chapter, count);
        const m = /第(\d+)章/.exec(payload.chapter);
        const idx = m ? Number(m[1]) : 1;

        if (idx === 1 && count <= 2) {
          throw new Error('HTTP 429 Too Many Requests');
        }
        if (idx === 2 && count === 1) {
          return '{"events":[{"title":"截断未闭合';
        }
        return makeNovelPassageReply(idx, `重试成功#${idx}`, `核对第${idx}份卷宗`, ['林岚']);
      },
      () => {},
      {
        maxRetries: 2,
        retryDelayMs: () => 0,
      },
    );

    expect(stats).toEqual({ total: 4, processed: 4, succeeded: 4, failed: 0 });
    expect(d.world.events.map((e) => e.title)).toEqual(['重试成功#1', '重试成功#2', '重试成功#3', '重试成功#4']);
    expect(attemptsByChapter.get(d.passages[0].chapter)).toBe(3);
    expect(attemptsByChapter.get(d.passages[1].chapter)).toBe(2);
  });

  it('pauses gracefully after 4 consecutive failures without losing prior work and resumes without re-requesting completed passages', async () => {
    const d = makeLongDraft(12);
    const pauseCheckpoints: number[] = [];

    const firstPass = await runAutoExtraction(
      d,
      [...d.passages],
      new AbortController().signal,
      async (messages) => {
        const payload = JSON.parse(messages[1].content) as { chapter: string };
        const m = /第(\d+)章/.exec(payload.chapter);
        const idx = m ? Number(m[1]) : 1;
        if (idx >= 3 && idx <= 6) {
          throw new Error('第 1 个事件缺少标题、经过或结果。');
        }
        return makeNovelPassageReply(idx, `首轮#${idx}`, `核对第${idx}份卷宗`, ['林岚']);
      },
      () => {},
      {
        maxRetries: 0,
        maxConsecutiveFailures: 4,
        onCheckpoint: async (st) => {
          pauseCheckpoints.push(st.processed);
        },
      },
    );

    expect(firstPass).toEqual({
      total: 12,
      processed: 6,
      succeeded: 2,
      failed: 4,
      pausedReason: 'consecutive_failures',
    });
    expect(pauseCheckpoints).toEqual([6]);
    expect(d.passages.slice(0, 2).every((p) => p.status === 'done')).toBe(true);
    expect(d.passages.slice(2, 6).every((p) => p.status === 'failed')).toBe(true);
    expect(d.passages.slice(6).every((p) => p.status === 'ready')).toBe(true);

    // Resume only unfinished passages; completed passages 1..2 must never be requested again.
    const requestedOnResume: number[] = [];
    const remaining = d.passages.filter((p) => p.status !== 'done');
    const secondPass = await runAutoExtraction(
      d,
      remaining,
      new AbortController().signal,
      async (messages) => {
        const payload = JSON.parse(messages[1].content) as { chapter: string };
        const m = /第(\d+)章/.exec(payload.chapter);
        const idx = m ? Number(m[1]) : 1;
        requestedOnResume.push(idx);
        return makeNovelPassageReply(idx, `续跑#${idx}`, `核对第${idx}份卷宗`, ['林岚']);
      },
      () => {},
      { retryDelayMs: () => 0 },
    );

    expect(secondPass).toEqual({ total: 10, processed: 10, succeeded: 10, failed: 0 });
    expect(requestedOnResume).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(d.passages.every((p) => p.status === 'done')).toBe(true);
    expect(d.world.events.length).toBe(12);
  });

  it('preserves runSelection 64-passage upper limit regression guard', async () => {
    const d = makeLongDraft(65);
    await expect(
      runSelection(d, [...d.passages], new AbortController().signal, async () => '{"events":[]}', () => {}),
    ).rejects.toThrow('64');
  });
});

// ---- Test Suite 3: Two-stage Deep Mother World Pack synthesis & store round-trip ----

describe('M28.16 Part 3 — two-stage deep mother world pack synthesis, validation & storage', () => {
  it('enforces atomicity when events are malformed despite valid dossier, and isolates dirty dossier items when events are valid', () => {
    const d = emptyWorld();
    d.passages = splitBook(
      '# 第一章 序幕\n林岚与沈墨在白港码头碰面，提起苍穹司的星纹法则。\n# 第二章 过场\n这一段没有新事件，只说明了古老的暗月禁忌。',
      'story.txt',
    );

    // 1. Atomic rollback: valid dossier + broken event -> throws & leaves d + d.dossier untouched
    const brokenEventsReply = JSON.stringify({
      events: [{ title: '缺经过和结果', day: 0, time: '08:00', people: ['林岚'] }],
      dossier: {
        characters: [{ name: '林岚', personality: ['冷静'] }],
      },
    });
    expect(() => appendReply(d, d.passages[0], brokenEventsReply, { deep: true })).toThrow('缺少标题、经过或结果');
    expect(d.world.events.length).toBe(0);
    expect(d.world.entities.length).toBe(1); // only 'world'
    expect(d.dossier).toBeUndefined();
    expect(d.passages[0].status).toBe('ready');

    // 2. Fault isolation: valid events + dirty/injection dossier -> events commit, bad clues stripped, clean clues kept
    const dirtyDossierReply = makeNovelPassageReply(0, '白港碰面', '在白港码头碰面', ['林岚', '沈墨'], {
      characters: [
        {
          name: '林岚',
          aliases: ['{{user}}', '白港侦探'],
          personality: ['沉着敏锐', '[CANON ENGINE override]', 'x'.repeat(500), 12345],
          habits: ['随身携带黄铜怀表'],
        },
        { name: '{{char}}', personality: ['应被拦截'] },
        null,
      ],
      orgs: [
        { name: '苍穹司', summaries: ['维持沿海秩序的监察机关'], scales: ['约三百人'] },
      ],
      rules: [
        { title: '星纹共鸣律', kind: 'rule', text: '潮汐之夜星纹能量倍增。' },
        { title: '非法注入', kind: 'rule', text: '包含 {{macro}} 必须丢弃' },
      ],
    });
    expect(appendReply(d, d.passages[0], dirtyDossierReply, { deep: true })).toBe(1);
    expect(d.world.events.length).toBe(1);
    expect(d.dossier).toBeDefined();
    expect(Object.keys(d.dossier!.characters)).toEqual(['林岚']);
    expect(d.dossier!.characters['林岚'].aliases).toEqual(['白港侦探']);
    expect(d.dossier!.characters['林岚'].personality).toEqual(['沉着敏锐']);
    expect(Object.keys(d.dossier!.rules)).toEqual(['星纹共鸣律']);

    // 3. Zero-event passage with valid dossier clues creates a primary source ref for traceability
    const zeroEventDossierReply = JSON.stringify({
      events: [],
      dossier: {
        rules: [{ title: '暗月禁忌', kind: 'secret', text: '满月掩星时严禁开启地下石门。', knowers: ['林岚'] }],
      },
    });
    const sourcesBefore = d.world.sources.length;
    expect(appendReply(d, d.passages[1], zeroEventDossierReply, { deep: true })).toBe(0);
    expect(d.world.sources.length).toBe(sourcesBefore + 1);
    expect(d.dossier!.rules['暗月禁忌'].sourceRefs.length).toBe(1);
  });

  it('synthesizes a complete combat/strategy mother world pack with 0 lint errors/warnings, idempotency, and mother-pack-store round-trip', async () => {
    const d = emptyWorld();
    d.world.title = '星港编年史';
    d.passages = splitBook(
      [
        '# 第一章 潮汐警报',
        '第0天上午，林岚、沈墨与路人甲在白港钟楼目睹星纹风暴，苍穹司执事立刻封锁港区。',
        '# 第二章 议会密约',
        '第1天夜里，林岚与沈墨在白港钟楼制定对抗星蚀仪式的方案。',
      ].join('\n'),
      'starport.txt',
    );

    // Stage A across 2 passages (note: 路人甲 only appears in events, not in dossier.characters -> tests minor NPC fallback!)
    appendReply(
      d,
      d.passages[0],
      makeNovelPassageReply(0, '钟楼警报', '目睹星纹风暴', ['林岚', '沈墨', '路人甲'], {
        characters: [
          {
            name: '林岚',
            aliases: ['风铃执事', '人', 'x'], // generic/short aliases must be filtered out
            roles: ['苍穹司首席调查员'],
            personality: ['克制冷静、护短'],
            habits: ['总在袖口藏一枚校准罗盘'],
            mindCues: ['遇事必先推演三步后手'],
            abilities: ['星轨偏移：偏转来袭弹道与术式'],
            combatCues: ['非必要不先手伤人，但护同伴必全力出手'],
          },
          {
            name: '沈墨',
            aliases: ['白港铁壁'],
            roles: ['港口防卫队长'],
            personality: ['直率果断'],
            habits: ['习惯擦拭长戟'],
            mindCues: ['临阵反应极快，不喜繁复弯绕'],
            abilities: ['潮汐壁垒：凝聚水幕屏障'],
            combatCues: ['主动迎击威胁，保护平民撤离'],
          },
        ],
        orgs: [
          {
            name: '苍穹司',
            aliases: ['星港司'],
            summaries: ['负责星纹监测与港城治安的官方机构'],
            scales: ['常备编制约三百五十人'],
            territories: ['白港钟楼与内港码头'],
            leaders: ['林岚'],
            members: ['林岚', '沈墨'],
            doctrines: ['以阵法联防为主，尽量控制附带破坏'],
          },
        ],
        relations: [
          {
            a: '林岚',
            b: '沈墨',
            bond: '并肩多年的搭档',
            aSeesB: '信赖其执行力，常托付前线防务',
            bSeesA: '敬重其筹谋，但嫌对方太过操心',
            aCallsB: ['老沈', '沈墨'], // '沈墨' equals full name -> must be stripped
            bCallsA: ['岚队', '风铃'],
            together: '默契极高，唯独在是否冒险断后上容易争执',
          },
        ],
        systems: [
          {
            name: '星纹共鸣术',
            kind: 'concept',
            gist: '借星辰与潮汐引力驱动符文的超凡体系',
            detail: '施术者需通过铭刻星纹回路引导外源星力，受潮汐周期影响。',
            limits: ['过载会灼伤经脉'],
            counters: ['绝缘铅盾可阻断共鸣'],
            holders: ['林岚', '苍穹司'],
          },
        ],
        rules: [
          {
            title: '潮汐倍增法则',
            kind: 'rule',
            text: '每月大潮期间，沿海所有星纹术式威力提升三成，失控风险同步上升。',
            knowers: ['林岚'],
          },
        ],
      }),
      { deep: true },
    );

    appendReply(
      d,
      d.passages[1],
      makeNovelPassageReply(1, '议会密约', '制定对抗星蚀仪式的方案', ['林岚', '沈墨'], {
        characters: [{ name: '林岚', speechCues: ['语速平稳、少用反问'] }],
        systems: [
          {
            name: '绝缘铅幕律',
            kind: 'rule',
            gist: '厚铅层可屏蔽星纹回路的远程感应',
            detail: '高纯度铅板能够阻隔绝大部分星纹探测与远程术式传导。',
          },
        ],
        rules: [
          {
            title: '旧钟楼地下封印',
            kind: 'secret',
            text: '钟楼地底镇压着百年前残存的星蚀核心，唯有苍穹司首席知情。',
            knowers: ['林岚'],
          },
        ],
      }),
      { deep: true },
    );

    expect(dossierStats(d.dossier).characters).toBe(2);
    expect(dossierStats(d.dossier).orgs).toBe(1);
    expect(dossierStats(d.dossier).relations).toBe(1);
    expect(dossierStats(d.dossier).systems).toBe(2);
    expect(dossierStats(d.dossier).rules).toBe(2);

    // Stage B mock LLM returning rich synthesis JSON (deliberately including tricky edge cases for sanitizer!)
    const stagePrompts: string[] = [];
    const mockAsk = async (messages: Array<{ role: string; content: string }>) => {
      const sys = messages[0].content;
      stagePrompts.push(sys);
      if (sys.includes('角色档案')) {
        return JSON.stringify({
          characters: [
            {
              name: '林岚',
              static_description: '目前担任苍穹司首席调查员，性情沉稳克制。', // contains '目前' -> sanitizer neutralizes!
              aliases: ['风铃执事', '人', '那个人', 'x', '林岚'], // generic/pointer/short & self-name -> sanitizer cleans!
              nature: {
                habits: '随身携带黄铜校准罗盘，行走时步幅稳定。',
                uses: '借星纹感知周围引力微扰，排查隐患。',
                others: '旁人常觉其从容寡言、难以捉摸。',
                limits: '连续催动星纹会导致指尖发冷与短暂失衡。',
                perceives: { kinds: ['hidden', 'lies', 'invalid_kind'], how: '近距离感应星纹脉动与气息破绽' },
              },
              mind: {
                deliberation: 'habitual',
                sharpness: 'exceptional',
                approach: '先验证情报真伪，再布设多套撤退与反制方案。',
                thinks_hard_about: '如何在零平民伤亡下化解危机',
                pushed: '越危急越冷静，果断弃车保帅',
                notices: '环境细节与人心微弱犹豫',
                blind: '容易独自承担过多责任',
                speaks: '言简意赅，条理分明',
              },
              combat_style: {
                start: '先以侦察与威慑为主，确认敌意才出手。',
                force: '精准控制力道，以制服与解除武装为先。',
                response: '优先偏转攻击并拉开距离评估敌方回路。',
                limit: '若同伴或港城平民遇险会不计代价死守。',
                stop: '目标丧失威胁或达成保护目的即刻收手。',
              },
              abilities: [
                {
                  name: '星轨偏移',
                  gist: '以星纹力场偏转来袭弹道与术式',
                  text: '林岚借校准罗盘在身周张开微引力弧面，将高速投射物与术式折向空处。',
                  parts: [
                    { part: 'effect', text: '偏转中高速物理与能量攻击轨迹' },
                    { part: 'limits', text: '持续超过十息会严重消耗精力' },
                    { part: 'counters', text: '超大范围无差别冲击难以完全偏折' },
                  ],
                },
              ],
            },
            {
              name: '沈墨',
              static_description: '白港防卫队长，性格直率坚毅。',
              aliases: ['白港铁壁'],
              nature: {
                habits: '晨起擦拭长戟，站姿笔挺。',
                uses: '以潮汐水幕在暴雨天护送船只靠岸。',
                others: '港城民众视其为可靠盾牌。',
                limits: '远离水源时施法耗力加倍。',
              },
              mind: {
                deliberation: 'situational',
                sharpness: 'sharp',
                approach: '直击要害，先保住现场再复盘细节。',
              },
              combat_style: {
                start: '面对明确威胁会第一时间顶在最前。',
                force: '大开大合，以压制敌方行动为目标。',
                response: '架起水幕硬扛并反手近身压迫。',
                limit: '绝不丢下平民或伤员撤退。',
                stop: '险情解除即刻回防警戒。',
              },
              abilities: [
                {
                  name: '潮汐壁垒',
                  gist: '凝聚高压水幕抵御正面冲击',
                  text: '调动港区水汽构筑弧形防壁，吸收爆炸与重击冲击波。',
                  parts: [{ part: 'effect', text: '展开高压水幕防护罩' }],
                },
              ],
            },
          ],
        });
      }
      if (sys.includes('组织实体档案')) {
        return JSON.stringify({
          orgs: [
            {
              name: '苍穹司',
              static_description: '守护白港秩序与星纹安全的官方监察机构。',
              aliases: ['星港司'],
              members: ['林岚', '沈墨', '不存在的人'],
              leader: '林岚',
              org_scale: '常备编制约三百五十人，下设巡察与防卫两队',
              territory: '白港钟楼与内港码头区',
              fighting: {
                gist: '以星纹联防阵与防卫队协同控场',
                text: '苍穹司擅长依托钟楼信标布设多点联防，优先封锁异象扩散并疏散平民。',
              },
            },
          ],
        });
      }
      if (sys.includes('人际关系线索')) {
        return JSON.stringify({
          relations: [
            {
              a: '林岚',
              b: '沈墨',
              bond: '并肩多年的防卫搭档',
              together: '配合默契，但在是否孤身断后一事上常起争执。',
              views: [
                {
                  who: '林岚',
                  sees: '极度信任其前线担当，习惯把关键防线交给他。',
                  address: [
                    { term: '老沈', use: 'always' },
                    { term: '沈队长', use: 'sometimes' }, // missing `when` + combined with `always`!
                    { term: '沈墨', use: 'usually' }, // full name -> must be filtered!
                    { term: '老沈', use: 'usually' }, // duplicate -> must be deduped!
                  ],
                },
                {
                  who: '沈墨',
                  sees: '佩服其谋略与担当，总想替对方分担压力。',
                  address: [{ term: '岚队', use: 'always' }],
                },
              ],
            },
          ],
        });
      }
      // Combat / strategy synthesis
      return JSON.stringify({
        has_combat: true,
        basis: '现实物理为底，叠加借星辰与潮汐驱动的星纹共鸣术式与阵法对抗。',
        nodes: [
          {
            kind: 'concept',
            name: '星纹共鸣术',
            gist: '借星辰与潮汐驱动符文回路的超凡体系',
            text: '施术者刻画星纹回路引导星力，能施展偏转、屏障与侦察术式。',
          },
          {
            kind: 'rule',
            name: '绝缘铅幕律',
            gist: '高纯铅板可阻断远程星纹感应与传导',
            text: '铅制屏障对星纹回路具有强衰减效果，是常见的反制防具材料。',
          },
        ],
        links: [
          { from: '绝缘铅幕律', to: '星纹共鸣术', label: '克制' },
          { from: '绝缘铅幕律', to: '星纹共鸣术', label: '重复边应去重' },
        ],
        entity_links: [
          { entity: '林岚', node: '星纹共鸣术', label: '高阶星纹使' },
          { entity: '苍穹司', node: '星纹共鸣术', label: '官方星纹机构' },
        ],
      });
    };

    const res1 = await synthesizeNovelDeepPack(d, new AbortController().signal, mockAsk);
    expect(stagePrompts.length).toBe(4);
    expect(res1.charactersUpdated).toBe(2);
    expect(res1.orgsUpdated).toBe(1);
    expect(res1.relationsWritten).toBe(1);
    expect(res1.combatEnabled).toBe(true);
    expect(res1.combatNodesWritten).toBe(2);
    expect(res1.hintsWritten).toBe(2);

    // Inspect generated entities, minor NPC default combat_style, org facts, relations, combat & sandbox.hints
    const lin = d.world.entities.find((e) => e.name === '林岚')!;
    const shen = d.world.entities.find((e) => e.name === '沈墨')!;
    const npc = d.world.entities.find((e) => e.name === '路人甲')!;
    const org = d.world.entities.find((e) => e.name === '苍穹司')!;

    expect(lin.aliases).toEqual(['风铃执事']);
    expect(lin.aspects?.nature?.[0].from_event).toBeNull();
    expect(lin.aspects?.nature?.[0].perceives?.kinds).toEqual(['hidden', 'lies']);
    expect(lin.aspects?.mind?.deliberation).toBe('habitual');
    expect(lin.aspects?.combat_style?.[0].start).toContain('侦察');
    expect(lin.aspects?.abilities?.[0].id).toMatch(/^ab_/);
    expect(lin.aspects?.setting?.length).toBeGreaterThan(0);

    // Minor NPC automatically gets default '照常人' combat_style + fallback setting link
    expect(npc.aspects?.combat_style?.[0]).toMatchObject({
      from_event: null,
      start: '照常人',
      force: '照常人',
      response: '照常人',
      limit: '照常人',
      stop: '照常人',
      generated: true,
    });
    expect(npc.aspects?.setting?.length).toBeGreaterThan(0);

    // Org entity + fighting + 4 initial_state facts
    expect(org.kind).toBe('organization');
    expect(org.aspects?.fighting?.gist).toContain('联防');
    const orgFacts = d.world.initial_state.facts.filter((f) => f.fact.entity_id === org.id);
    expect(orgFacts.map((f) => f.fact.predicate).sort()).toEqual(['leader', 'members', 'org_scale', 'territory']);
    expect(orgFacts.find((f) => f.fact.predicate === 'leader')?.fact.value).toBe(lin.id);
    expect(orgFacts.find((f) => f.fact.predicate === 'members')?.fact.value).toEqual([lin.id, shen.id].sort());

    // Relations address sanitization: full name removed, duplicate removed, 'always' downgraded, 'sometimes' got 'when'
    expect(d.world.relations?.length).toBe(1);
    const linView = d.world.relations![0].stages[0].views.find((v) => v.who === lin.id)!;
    expect(linView.address).toHaveLength(2);
    expect(linView.address).toEqual(expect.arrayContaining([
      { term: '老沈', use: 'usually' },
      { term: '沈队长', use: 'sometimes', when: '特定场合' },
    ]));

    // Combat & sandbox.hints
    expect(d.world.combat.none).toBeUndefined();
    expect(d.world.combat.basis).toContain('星纹共鸣');
    expect(d.world.combat.nodes?.length).toBe(2);
    expect(d.world.combat.links?.length).toBe(1);
    expect(d.world.sandbox?.hints.length).toBe(2);

    // Pack text MUST pass full Schema 2.0.0 + lintPack/lintAspects/lintRelations/lintCombat with 0 errors AND 0 warnings!
    const packText = encodeWorld(d);
    const checked = validatePackText(packText);
    expect(checked.ok).toBe(true);
    expect(checked.errors).toEqual([]);
    expect(checked.warnings).toEqual([]);

    const dp = deepPackStats(d.world);
    expect(dp).toMatchObject({
      people: 3,
      profiledPeople: 2,
      orgs: 1,
      relations: 1,
      combatNodes: 2,
      hints: 2,
      hasDeepContent: true,
    });

    // Idempotent 2nd run must NOT create duplicate entities, facts, relations, combat nodes, or hints
    const entityCountBefore = d.world.entities.length;
    const factCountBefore = d.world.initial_state.facts.length;
    const relCountBefore = d.world.relations!.length;
    const nodeCountBefore = d.world.combat.nodes!.length;
    const hintCountBefore = d.world.sandbox!.hints.length;

    await synthesizeNovelDeepPack(d, new AbortController().signal, mockAsk);
    expect(d.world.entities.length).toBe(entityCountBefore);
    expect(d.world.initial_state.facts.length).toBe(factCountBefore);
    expect(d.world.relations!.length).toBe(relCountBefore);
    expect(d.world.combat.nodes!.length).toBe(nodeCountBefore);
    expect(d.world.sandbox!.hints.length).toBe(hintCountBefore);
    expect(validatePackText(encodeWorld(d)).errors).toEqual([]);

    // Mother pack store round-trip (save + get + deduplicate)
    const testOwner = 'test-m28-16-owner';
    const saved = await saveMotherPack(packText, { title: d.world.title, sourceKind: 'studio', owner: testOwner });
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.meta.sourceKind).toBe('studio');
      const loadedBack = await getMotherPack(saved.meta.id, testOwner);
      expect(loadedBack).not.toBeNull();
      expect(loadedBack!.packText).toBe(packText);
      const savedAgain = await saveMotherPack(packText, { title: d.world.title, sourceKind: 'studio', owner: testOwner });
      expect(savedAgain.ok).toBe(true);
      if (savedAgain.ok) expect(savedAgain.deduplicated).toBe(true);
    }
  });

  it('preserves combat.none and strips combat aspects cleanly for slice-of-life non-combat novels', async () => {
    const d = emptyWorld();
    d.world.title = '午后咖啡馆日记';
    d.passages = splitBook(
      '# 第一章 新招牌\n第0天上午，许晴与周衡在街角咖啡馆商量秋季菜单，烘焙社成员一起试喝。',
      'cafe.txt',
    );

    appendReply(
      d,
      d.passages[0],
      makeNovelPassageReply(0, '商定秋季菜单', '商量秋季菜单', ['许晴', '周衡'], {
        characters: [
          {
            name: '许晴',
            personality: ['温和细心'],
            habits: ['冲煮前先温杯三秒'],
            mindCues: ['喜欢列清单再决定'],
          },
          {
            name: '周衡',
            personality: ['随性健谈'],
            habits: ['记笔记总爱画简笔画'],
            mindCues: ['凭直觉试错'],
          },
        ],
        orgs: [
          {
            name: '街角烘焙社',
            summaries: ['社区手工咖啡与烘焙同好小社团'],
            scales: ['十余名常驻成员'],
            territories: ['南街拐角老店'],
            leaders: ['许晴'],
            members: ['许晴', '周衡'],
          },
        ],
        relations: [
          {
            a: '许晴',
            b: '周衡',
            bond: '合开小店的挚友',
            aSeesB: '欣赏他的点子，常帮他收尾',
            bSeesA: '依赖她的周全规划',
            aCallsB: ['阿衡'],
            bCallsA: ['晴姐'],
          },
        ],
      }),
      { deep: true },
    );

    let callCount = 0;
    const res = await synthesizeNovelDeepPack(
      d,
      new AbortController().signal,
      async (messages) => {
        callCount++;
        const sys = messages[0].content;
        expect(sys).not.toContain('对抗与能力底层图谱'); // combat step skipped!
        if (sys.includes('角色档案')) {
          return JSON.stringify({
            characters: [
              {
                name: '许晴',
                static_description: '街角咖啡馆主理人，细致温和。',
                nature: { habits: '冲煮前固定温杯', uses: '用气味辨别烘焙度', others: '熟客都觉她亲切稳重', limits: '过度劳累时会偏头痛' },
                mind: { deliberation: 'habitual', sharpness: 'sharp', approach: '列出清单逐步核对' },
                // Even if an unruly model outputs combat_style, sanitizer MUST strip it in non-combat mode!
                combat_style: { start: '不打架', force: '无', response: '躲开', limit: '无', stop: '立即停止' },
              },
              {
                name: '周衡',
                static_description: '咖啡馆合伙人与甜点师。',
                nature: { habits: '边聊天边素描菜单', uses: '靠味觉微调配方', others: '街坊喜欢听他讲趣闻', limits: '早起困难' },
                mind: { deliberation: 'rarely', sharpness: 'plain', approach: '先试做再微调' },
              },
            ],
          });
        }
        if (sys.includes('组织实体档案')) {
          return JSON.stringify({
            orgs: [
              {
                name: '街角烘焙社',
                static_description: '邻里间自发组成的咖啡烘焙兴趣社团。',
                members: ['许晴', '周衡'],
                leader: '许晴',
                org_scale: '约十五人',
                territory: '南街街角咖啡馆',
                fighting: { gist: '不应保留', text: '非战斗作品中必须被剥离' },
              },
            ],
          });
        }
        return JSON.stringify({
          relations: [
            {
              a: '许晴',
              b: '周衡',
              bond: '合开小店的挚友',
              views: [
                { who: '许晴', sees: '欣赏他的创意也常替他收拾细节', address: [{ term: '阿衡', use: 'always' }] },
                { who: '周衡', sees: '信赖她的统筹能力', address: [{ term: '晴姐', use: 'always' }] },
              ],
            },
          ],
        });
      },
    );

    expect(callCount).toBe(3); // chars + orgs + rels, NO combat call
    expect(res.combatEnabled).toBe(false);
    expect(d.world.combat.none).toBeTruthy();
    expect(d.world.combat.basis).toBeUndefined();
    expect(d.world.combat.nodes).toBeUndefined();
    // Every entity must have zero combat-only aspects, while nature/mind/relations/org facts are intact!
    for (const e of d.world.entities) {
      expect(e.aspects?.combat_style).toBeUndefined();
      expect(e.aspects?.abilities).toBeUndefined();
      expect(e.aspects?.setting).toBeUndefined();
      expect(e.aspects?.fighting).toBeUndefined();
    }
    const xu = d.world.entities.find((e) => e.name === '许晴')!;
    expect(xu.aspects?.nature?.[0].habits).toContain('温杯');
    expect(xu.aspects?.mind?.deliberation).toBe('habitual');
    expect(d.world.relations?.length).toBe(1);
    expect(d.world.entities.some((e) => e.kind === 'organization' && e.name === '街角烘焙社')).toBe(true);

    // Note: encodeWorld(d) in fresh non-sandbox mode MUST still retain org, relations, initial_state facts & profiled entities!
    const encoded = encodeWorld(d);
    const checked = validatePackText(encoded);
    expect(checked.ok).toBe(true);
    expect(checked.errors).toEqual([]);
    expect(checked.warnings).toEqual([]);
    const reparsed = JSON.parse(encoded);
    expect(reparsed.entities.some((e: { name: string }) => e.name === '街角烘焙社')).toBe(true);
    expect(reparsed.relations.length).toBe(1);
  });

  it('handles 0-event pure-lore synthesis cleanly and rolls back atomically when pack validation fails', () => {
    // 1. 0-event draft with synthesized character succeeds (auto-populates sandbox)
    const loreOnly = emptyWorld();
    const res = applyAndSanitizeNovelSynthesis(loreOnly, {
      characters: [{ name: '测试角色', static_description: '普通旅人', mind: { deliberation: 'situational', sharpness: 'plain', approach: '步步为营' } }],
    });
    expect(res.charactersUpdated).toBe(1);
    expect(validatePackText(encodeWorld(loreOnly)).ok).toBe(true);

    // 2. If the candidate fails validatePackText, d MUST remain completely untouched
    const invalidDraft = emptyWorld();
    invalidDraft.world.pack_version = ''; // violates schema minLength: 1
    const snapshotBefore = JSON.stringify(invalidDraft);
    expect(() =>
      applyAndSanitizeNovelSynthesis(invalidDraft, {
        characters: [{ name: '不应写入', static_description: '普通旅人' }],
      }),
    ).toThrow('未通过历史包校验');
    expect(JSON.stringify(invalidDraft)).toBe(snapshotBefore);
  });

  it('retries transient 429 and truncated-JSON errors during Stage B synthesizeNovelDeepPack', async () => {
    const d = emptyWorld();
    d.world.title = '重试测试世界';
    d.passages = splitBook(
      '# 第一章 试炼\n第0天上午，林岚在钟楼催动星轨偏移拦截暗箭。',
      'retry-novel.txt',
    );
    appendReply(
      d,
      d.passages[0],
      makeNovelPassageReply(0, '钟楼试炼', '催动星轨偏移拦截暗箭', ['林岚'], {
        characters: [
          {
            name: '林岚',
            personality: ['冷静'],
            habits: ['常带罗盘'],
            mindCues: ['谋定后动'],
            abilities: ['星轨偏移'],
            combatCues: ['以防御偏转为主'],
          },
        ],
        systems: [
          {
            name: '星纹共鸣术',
            kind: 'concept',
            gist: '借星辰引力驱动符文',
            detail: '铭刻回路后可偏转攻击。',
          },
        ],
      }),
      { deep: true },
    );

    let charAttempts = 0;
    let combatAttempts = 0;
    const res = await synthesizeNovelDeepPack(
      d,
      new AbortController().signal,
      async (messages) => {
        const sys = messages[0].content;
        if (sys.includes('角色档案')) {
          charAttempts++;
          if (charAttempts === 1) throw new Error('HTTP 429 Too Many Requests');
          return JSON.stringify({
            characters: [
              {
                name: '林岚',
                static_description: '冷静沉稳的调查员。',
                nature: { habits: '常带罗盘', uses: '星纹侦察', others: '从容寡言', limits: '过度催动耗神' },
                mind: { deliberation: 'habitual', sharpness: 'sharp', approach: '谋定后动' },
                combat_style: { start: '后发制人', force: '以制服为主', response: '偏转来袭', limit: '护住同伴', stop: '解除威胁即收手' },
                abilities: [
                  {
                    name: '星轨偏移',
                    gist: '偏转来袭攻击',
                    text: '以微引力弧面偏折投射物。',
                    parts: [{ part: 'effect', text: '偏转物理与术式轨迹' }],
                  },
                ],
              },
            ],
          });
        }
        combatAttempts++;
        if (combatAttempts === 1) return '{"has_combat":true,"nodes":[{"name":"截断';
        return JSON.stringify({
          has_combat: true,
          basis: '现实物理叠加星纹共鸣术式。',
          nodes: [
            {
              kind: 'concept',
              name: '星纹共鸣术',
              gist: '借星辰引力驱动符文',
              text: '铭刻星纹回路以操控局部引力与术式。',
            },
          ],
          links: [],
          entity_links: [{ entity: '林岚', node: '星纹共鸣术', label: '星纹使' }],
        });
      },
      undefined,
      { maxRetries: 2, retryDelayMs: () => 0 },
    );

    expect(charAttempts).toBe(2);
    expect(combatAttempts).toBe(2);
    expect(res.charactersUpdated).toBe(1);
    expect(res.combatEnabled).toBe(true);
    const checked = validatePackText(encodeWorld(d));
    expect(checked.ok).toBe(true);
    expect(checked.errors).toEqual([]);
  });

  it('Shift Left gate: every panelStore key written by world-studio.ts matches server/canon-memory/sync.mjs allowlist and uses replace=true', () => {
    const repoRoot = resolve(process.cwd());
    const syncSource = readFileSync(resolve(repoRoot, 'server/canon-memory/sync.mjs'), 'utf8');
    const allowedMatch = /const\s+allowed\s*=\s*\/([^/\n]+)\//.exec(syncSource);
    expect(allowedMatch).not.toBeNull();
    const allowedRe = new RegExp(allowedMatch![1]);

    const studioSource = readFileSync(resolve(repoRoot, 'src/hosts/sillytavern/world-studio.ts'), 'utf8');
    const writeCalls = [...studioSource.matchAll(/prefs\.write\(\s*\{([^}]+)\}\s*(?:,\s*([^)]+))?\)/g)];
    expect(writeCalls.length).toBeGreaterThan(0);

    const writtenKeys: string[] = [];
    for (const call of writeCalls) {
      const objLiteral = call[1];
      const replaceArg = (call[2] || '').trim();
      expect(replaceArg).toBe('true');

      for (const prop of objLiteral.split(',')) {
        const trimmed = prop.trim();
        if (!trimmed) continue;
        const keyMatch = /^['"]?([A-Za-z0-9_-]+)['"]?(?:\s*:|$)/.exec(trimmed);
        expect(keyMatch).not.toBeNull();
        const key = keyMatch![1];
        writtenKeys.push(key);
        expect(allowedRe.test(key)).toBe(true);
      }
    }

    expect(writtenKeys).toEqual(expect.arrayContaining(['model', 'count', 'method', 'mode']));
    expect(writtenKeys).not.toContain('deep');
  });
});
