import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, formatTick, parseDateLabel, setLang, t } from '../../src/core';
import {
  detectBindClock,
  resolveBindClockDefaults,
  type DetectedBindClock,
} from '../../src/hosts/sillytavern/bind-clock';
import { mountUi, openBindWizard } from '../../src/hosts/sillytavern/ui';
import { ROOT } from './helpers';

// ===========================================================================
// 1. Pure Unit Tests: detectBindClock
// ===========================================================================
describe('R2 Bind Clock: detectBindClock formats, validation, priority & scopes', () => {
  it('parses YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD, YYYY年M月D日, full-width, weekdays and optional HH:MM', () => {
    expect(
      detectBindClock({
        messages: [{ text: '时间：2017-04-12 18:05', role: 'gm' }],
        scope: 'latest',
      }),
    ).toEqual({
      date: { y: 2017, m: 4, d: 12 },
      hour: 18,
      minute: 5,
      hasClock: true,
      source: 'chat',
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
    });

    expect(
      detectBindClock({
        messages: [{ text: '日期：2017/4/12 (Wed) 09:30', role: 'gm' }],
        scope: 'latest',
      }),
    ).toMatchObject({
      date: { y: 2017, m: 4, d: 12 },
      hour: 9,
      minute: 30,
      hasClock: true,
      startLabel: '2017-04-12 09:30',
      originLabel: '2017-04-12',
    });

    expect(
      detectBindClock({
        messages: [{ text: '2017.04.12 Wed', role: 'gm' }],
        scope: 'latest',
      }),
    ).toMatchObject({
      date: { y: 2017, m: 4, d: 12 },
      hour: 8,
      minute: 0,
      hasClock: false,
      startLabel: '2017-04-12 08:00',
      originLabel: '2017-04-12',
    });

    expect(
      detectBindClock({
        messages: [{ text: '时间：2017年4月12日（周三）18:05', role: 'gm' }],
        scope: 'latest',
      }),
    ).toMatchObject({
      date: { y: 2017, m: 4, d: 12 },
      hour: 18,
      minute: 5,
      hasClock: true,
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
    });

    expect(
      detectBindClock({
        messages: [{ text: '２０１７年４月１２日（水）１８：０５', role: 'gm' }],
        scope: 'latest',
      }),
    ).toMatchObject({
      date: { y: 2017, m: 4, d: 12 },
      hour: 18,
      minute: 5,
      hasClock: true,
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
    });
  });

  it('takes end time on HH:MM - HH:MM ranges and advances date on midnight rollover (matching card-map.ts)', () => {
    const sameDay = detectBindClock({
      messages: [{ text: '<scene_time>2017年4月12日（周三）18:05 - 19:40</scene_time>', role: 'gm' }],
      scope: 'latest',
    });
    expect(sameDay).toMatchObject({
      date: { y: 2017, m: 4, d: 12 },
      hour: 19,
      minute: 40,
      hasClock: true,
      startLabel: '2017-04-12 19:40',
      originLabel: '2017-04-12',
    });

    const crossMidnight = detectBindClock({
      messages: [{ text: '当前时间：2017-04-30 23:30 ~ 00:45', role: 'gm' }],
      scope: 'latest',
    });
    expect(crossMidnight).toMatchObject({
      date: { y: 2017, m: 5, d: 1 },
      hour: 0,
      minute: 45,
      hasClock: true,
      startLabel: '2017-05-01 00:45',
      originLabel: '2017-05-01',
    });
  });

  it('validates calendar dates strictly via UTC round-trip and rejects invalid dates, clocks, IPs & version strings', () => {
    // Non-leap Feb 29, Apr 31, month 13, day 0, year 0, out-of-range clock
    for (const bad of [
      '2017-02-29 12:00',
      '2017-04-31 09:00',
      '2017-13-01 08:00',
      '2017-04-00 08:00',
      '0000-04-12 08:00',
      '1000000-04-12 08:00',
      '2017-04-12 24:00',
      '2017-04-12 18:60',
      '2017-04-12 18:00 - 25:10',
      'Version v1.2.3 on server 192.168.1.1 and ratio 10/12/20',
    ]) {
      expect(detectBindClock({ messages: [{ text: bad }], scope: 'latest' }), `should reject: ${bad}`).toBeNull();
    }

    // Valid leap day passes strict UTC round-trip
    expect(
      detectBindClock({ messages: [{ text: '2024-02-29 14:20' }], scope: 'latest' }),
    ).toMatchObject({
      date: { y: 2024, m: 2, d: 29 },
      hour: 14,
      minute: 20,
      hasClock: true,
      startLabel: '2024-02-29 14:20',
    });

    // Structured cardDate accepts low year >= 1 and rejects invalid dates/clocks
    expect(
      detectBindClock({ messages: [], cardDate: '800-4-12 8:05', scope: 'latest' }),
    ).toMatchObject({
      date: { y: 800, m: 4, d: 12 },
      hour: 8,
      minute: 5,
      hasClock: true,
      source: 'card',
      startLabel: '800-04-12 08:05',
      originLabel: '800-04-12',
    });
    expect(detectBindClock({ messages: [], cardDate: '2017-02-29 10:00', scope: 'latest' })).toBeNull();
    expect(detectBindClock({ messages: [], cardDate: '2017-04-12 25:00', scope: 'latest' })).toBeNull();
  });

  it('prioritizes explicit tags (<scene_time>/<locator>/<time_format>) and labelled lines over general prose, and ignores backstory markers', () => {
    // Explicit <scene_time> beats earlier general date and backstory date
    const withTag = detectBindClock({
      messages: [
        {
          text: [
            '角色档案：他出生于1965年5月20日，毕业于1987年6月30日。',
            '回忆起2016年11月02日那场大雨。',
            '<scene_time>2017年4月12日（周三）18:05</scene_time>',
          ].join('\n'),
          role: 'gm',
        },
      ],
      scope: 'latest',
    });
    expect(withTag).toMatchObject({
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
      hasClock: true,
      source: 'chat',
    });

    // Split <locator> date + <time_format> clock combine cleanly
    const splitTags = detectBindClock({
      messages: [
        {
          text: '<locator>2017/04/12 · 教学楼天台</locator><time_format>18:05</time_format>',
          role: 'gm',
        },
      ],
      scope: 'latest',
    });
    expect(splitTags).toMatchObject({
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
      hasClock: true,
    });

    // Labelled lines beat general prose and pair separate 日期/时间 lines
    const labelled = detectBindClock({
      messages: [
        {
          text: [
            '旧报纸提到 2015-03-01 发生过一次停电。',
            '出生日期：1965-05-20',
            '日期：2017年4月12日（周三）',
            '地点：港口长椅',
            '时间：18:05',
          ].join('\n'),
          role: 'gm',
        },
      ],
      scope: 'latest',
    });
    expect(labelled).toMatchObject({
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
      hasClock: true,
    });

    // Backstory-only markers (zh & en) are skipped in favor of real scene date
    const backstoryFiltered = detectBindClock({
      messages: [
        {
          text: [
            'She was born on 1965-05-20 and the academy was founded in 1920-09-01.',
            '这座礼堂建于1950年10月1日，社团成立于1972年3月8日，院长生于1948年1月15日。',
            '1965年5月20日出生的人不会忘记那段往事。',
            '傍晚时分，2017-04-12 18:05，雨水敲打着玻璃窗。',
          ].join('\n'),
          role: 'gm',
        },
      ],
      scope: 'latest',
    });
    expect(backstoryFiltered).toMatchObject({
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
      hasClock: true,
    });

    // Message containing ONLY biographical backstory dates returns null
    expect(
      detectBindClock({
        messages: [
          {
            text: '出生于1965年5月20日，毕业于1987年6月30日。Birth Date: 1965-05-20. Born on 1965/05/20.',
            role: 'gm',
          },
        ],
        scope: 'latest',
      }),
    ).toBeNull();

    // <thinking> blocks are stripped so chain-of-thought dates do not pollute story clock
    expect(
      detectBindClock({
        messages: [
          {
            text: '<thinking>Backstory check: 1965-05-20</thinking>窗外飘着细雨，钟表指针安静转动。',
            role: 'gm',
          },
        ],
        scope: 'latest',
      }),
    ).toBeNull();
  });

  it('applies scope="latest" precedence: cardDate > horaeDate+horaeTime > backwards scan (last 12 messages)', () => {
    const msgs = [
      { text: '时间：2017-04-01 09:00', role: 'gm' },
      ...Array.from({ length: 14 }, (_, i) => ({ text: `普通对话第 ${i + 1} 句`, role: i % 2 ? 'gm' : 'user' })),
    ];

    // ① cardDate wins over horaeDate and chat messages
    expect(
      detectBindClock({
        messages: [...msgs, { text: '时间：2017-04-10 10:00', role: 'gm' }],
        cardDate: '2017-4-12 18:05',
        horaeDate: '2017-04-11',
        horaeTime: '14:20',
        scope: 'latest',
      }),
    ).toMatchObject({
      source: 'card',
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
    });

    // ② horaeDate (+ optional horaeTime) wins over chat messages when cardDate absent
    expect(
      detectBindClock({
        messages: [...msgs, { text: '时间：2017-04-10 10:00', role: 'gm' }],
        horaeDate: '2017/4/11',
        horaeTime: '14:20 - 15:10',
        scope: 'latest',
      }),
    ).toMatchObject({
      source: 'horae',
      startLabel: '2017-04-11 15:10',
      originLabel: '2017-04-11',
      hasClock: true,
    });

    // horaeDate without clock defaults to 08:00 (hasClock: false)
    expect(
      detectBindClock({
        messages: [],
        horaeDate: '2017年4月11日',
        horaeTime: '上午',
        scope: 'latest',
      }),
    ).toMatchObject({
      source: 'horae',
      startLabel: '2017-04-11 08:00',
      originLabel: '2017-04-11',
      hasClock: false,
    });

    // ③ backwards scan stops after last 12 messages (floor 0 is 15 back -> not scanned in latest)
    expect(detectBindClock({ messages: msgs, scope: 'latest' })).toBeNull();

    // A dated message within the last 12 messages IS found
    const withRecentDate = [...msgs];
    withRecentDate[withRecentDate.length - 12] = { text: '时间：2017-04-12 20:15', role: 'gm' };
    expect(detectBindClock({ messages: withRecentDate, scope: 'latest' })).toMatchObject({
      source: 'chat',
      startLabel: '2017-04-12 20:15',
    });
  });

  it('applies scope="recent": scans first 8 messages of recent window, falling back to latest sources', () => {
    const messages = Array.from({ length: 30 }, (_, i) => ({
      text: `普通对话楼层 ${i}`,
      role: i % 2 === 0 ? 'gm' : 'user',
    }));
    messages[0] = { text: '时间：2017-04-01 08:30', role: 'gm' }; // opening
    messages[11] = { text: '时间：2017-04-10 13:15', role: 'gm' }; // inside recent=20 window (start=10, offset +1)
    messages[21] = { text: '时间：2017-04-15 16:40', role: 'gm' }; // inside recent=10 window (start=20, offset +1)
    messages[29] = { text: '时间：2017-04-20 22:00', role: 'gm' }; // latest

    expect(
      detectBindClock({
        messages,
        cardDate: '2017-4-20 22:00',
        scope: 'recent',
        recentCount: 20,
      }),
    ).toMatchObject({
      source: 'chat',
      startLabel: '2017-04-10 13:15',
      originLabel: '2017-04-10',
    });

    expect(
      detectBindClock({
        messages,
        cardDate: '2017-4-20 22:00',
        scope: 'recent',
        recentCount: 10,
      }),
    ).toMatchObject({
      source: 'chat',
      startLabel: '2017-04-15 16:40',
      originLabel: '2017-04-15',
    });

    // If first 8 messages in recent window have no date, falls back to latest sources (cardDate / horae / tail)
    const noWindowDate = Array.from({ length: 30 }, (_, i) => ({ text: `纯对话 ${i}`, role: 'gm' }));
    noWindowDate[29] = { text: '时间：2017-04-20 22:00', role: 'gm' };
    expect(
      detectBindClock({
        messages: noWindowDate,
        cardDate: '2017-4-21 09:05',
        scope: 'recent',
        recentCount: 20,
      }),
    ).toMatchObject({
      source: 'card',
      startLabel: '2017-04-21 09:05',
    });
  });

  it('applies scope="full": scans first 8 opening messages (skipping undated greeting/backstory), falling back to latest sources', () => {
    // Opening greeting (floor 0) has only backstory date; floor 1 is user; floor 2 has opening scene date
    const messages = [
      { text: '欢迎来到这座老城。创始人出生于1965年5月20日。', role: 'gm' },
      { text: '我推开旅馆的门。', role: 'user' },
      { text: '<scene_time>2017年4月12日（周三）09:15</scene_time>前台递给你一把铜钥匙。', role: 'gm' },
      { text: '我走向二楼。', role: 'user' },
      { text: '<scene_time>2017年4月12日（周三）18:05</scene_time>夜幕降临。', role: 'gm' },
    ];
    expect(
      detectBindClock({
        messages,
        cardDate: '2017-4-12 18:05',
        scope: 'full',
      }),
    ).toMatchObject({
      source: 'chat',
      startLabel: '2017-04-12 09:15',
      originLabel: '2017-04-12',
    });

    // If first 8 opening messages have no explicit date, falls back cleanly to cardDate / horaeDate / backwards scan
    const undatedOpening = [
      ...Array.from({ length: 10 }, (_, i) => ({ text: `无日期剧情 ${i}`, role: 'gm' })),
      { text: '时间：2017-04-18 19:00', role: 'gm' },
    ];
    expect(
      detectBindClock({
        messages: undatedOpening,
        scope: 'full',
      }),
    ).toMatchObject({
      source: 'chat',
      startLabel: '2017-04-18 19:00',
    });

    expect(
      detectBindClock({
        messages: undatedOpening,
        horaeDate: '2017-04-19',
        horaeTime: '11:30',
        scope: 'full',
      }),
    ).toMatchObject({
      source: 'horae',
      startLabel: '2017-04-19 11:30',
    });
  });
});

// ===========================================================================
// 2. Pure Unit Tests: resolveBindClockDefaults
// ===========================================================================
describe('R2 Bind Clock: resolveBindClockDefaults', () => {
  const sampleDetected: DetectedBindClock = {
    date: { y: 2017, m: 4, d: 12 },
    hour: 18,
    minute: 5,
    hasClock: true,
    source: 'chat',
    startLabel: '2017-04-12 18:05',
    originLabel: '2017-04-12',
  };

  it('returns original defaults untouched when detected is null', () => {
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 1965, m: 5, d: 20 },
        packEventsCount: 0,
        defaultStartLabel: '1965-05-20 08:00',
        defaultOriginLabel: '1965-05-20',
        detected: null,
      }),
    ).toEqual({
      startLabel: '1965-05-20 08:00',
      originLabel: '1965-05-20',
      autoDetected: false,
      realignedOrigin: false,
    });
  });

  it('realigns BOTH originLabel and startLabel for sandbox packs (packEventsCount === 0) away from 1965-05-20 to 2017-04-12', () => {
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 1965, m: 5, d: 20 },
        packEventsCount: 0,
        defaultStartLabel: '1965-05-20 08:00',
        defaultOriginLabel: '1965-05-20',
        detected: sampleDetected,
      }),
    ).toEqual({
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
      autoDetected: true,
      realignedOrigin: true,
    });

    // Also aligns origin + start for chat-only sandbox with packOrigin === null
    expect(
      resolveBindClockDefaults({
        packOrigin: null,
        packEventsCount: 0,
        defaultStartLabel: 'D0 08:00',
        defaultOriginLabel: '',
        detected: sampleDetected,
      }),
    ).toEqual({
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
      autoDetected: true,
      realignedOrigin: true,
    });
  });

  it('preserves packOrigin and updates only startLabel for dated canon packs (packEventsCount > 0 && packOrigin)', () => {
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 2017, m: 4, d: 1 },
        packEventsCount: 14,
        defaultStartLabel: '2017-04-01 08:00',
        defaultOriginLabel: '2017-04-01',
        detected: sampleDetected,
      }),
    ).toEqual({
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-01',
      autoDetected: true,
      realignedOrigin: false,
    });
  });

  it('anchors Day 0 and startLabel for relative-day packs (packEventsCount > 0 && packOrigin === null), including 3-digit fantasy calendar years with 0 day drift', () => {
    expect(
      resolveBindClockDefaults({
        packOrigin: null,
        packEventsCount: 8,
        defaultStartLabel: 'D0 08:00',
        defaultOriginLabel: '',
        detected: sampleDetected,
      }),
    ).toEqual({
      startLabel: '2017-04-12 18:05',
      originLabel: '2017-04-12',
      autoDetected: true,
      realignedOrigin: true,
    });

    // 3-digit fantasy calendar year (807-03-01 16:35) maps cleanly to D0 16:35 (995 ticks) with 0 day drift
    const fantasyDetected = detectBindClock({
      messages: [{ text: '当前时间：807-03-01 16:35', role: 'gm' }],
      scope: 'latest',
    });
    expect(fantasyDetected).not.toBeNull();
    const fantasyRes = resolveBindClockDefaults({
      packOrigin: null,
      packEventsCount: 12,
      defaultStartLabel: 'D0 08:00',
      defaultOriginLabel: '',
      detected: fantasyDetected,
    });
    expect(fantasyRes).toEqual({
      startLabel: '807-03-01 16:35',
      originLabel: '807-03-01',
      autoDetected: true,
      realignedOrigin: true,
    });
    const fantasyTick = parseDateLabel(fantasyRes.startLabel, fantasyDetected!.date);
    expect(fantasyTick).toBe(995);
    expect(formatTick(fantasyTick!, null)).toBe('D0 16:35');
    expect(formatTick(fantasyTick!, fantasyDetected!.date)).toBe('807-03-01 16:35 (D0)');

    // 4-digit custom calendar year (1001-11-20 15:00) also anchors to D0 15:00 (900 ticks) with 0 day drift
    const customDetected = detectBindClock({
      messages: [{ text: '时间：1001-11-20 15:00', role: 'gm' }],
      scope: 'latest',
    });
    expect(customDetected).not.toBeNull();
    const customRes = resolveBindClockDefaults({
      packOrigin: null,
      packEventsCount: 6,
      defaultStartLabel: 'D0 08:00',
      defaultOriginLabel: '',
      detected: customDetected,
    });
    expect(customRes).toEqual({
      startLabel: '1001-11-20 15:00',
      originLabel: '1001-11-20',
      autoDetected: true,
      realignedOrigin: true,
    });
    const customTick = parseDateLabel(customRes.startLabel, customDetected!.date);
    expect(customTick).toBe(900);
    expect(formatTick(customTick!, null)).toBe('D0 15:00');
  });

  it('realigns Day 0 for 0-HARD sandbox packs with events > 0 when detected date is outside packCoverage', () => {
    const outOfCovDetected = detectBindClock({
      messages: [{ text: '时间：1001-11-20 15:00', role: 'gm' }],
      scope: 'latest',
    });
    expect(outOfCovDetected).not.toBeNull();

    // Sandbox pack: events: 154, hardCount: 0, origin: 2021-09-01, coverage: D-1 23:59 (-1) – D4 23:59 (7199)
    const sandboxCov = { start: -1, end: 4 * 1440 + 23 * 60 + 59 };
    const res = resolveBindClockDefaults({
      packOrigin: { y: 2021, m: 9, d: 1 },
      packEventsCount: 154,
      packHardCount: 0,
      packCoverage: sandboxCov,
      defaultStartLabel: '2021-09-01 08:00',
      defaultOriginLabel: '2021-09-01',
      detected: outOfCovDetected,
    });
    expect(res).toEqual({
      startLabel: '1001-11-20 15:00',
      originLabel: '1001-11-20',
      autoDetected: true,
      realignedOrigin: true,
    });
    expect(parseDateLabel(res.startLabel, outOfCovDetected!.date)).toBe(900);

    // Low 2-digit year (year 50) also uses setUTCFullYear cleanly without JS 1900-offset bug
    const lowYearDetected: DetectedBindClock = {
      date: { y: 50, m: 6, d: 15 },
      hour: 10,
      minute: 30,
      hasClock: true,
      source: 'chat',
      startLabel: '50-06-15 10:30',
      originLabel: '50-06-15',
    };
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 2021, m: 9, d: 1 },
        packEventsCount: 154,
        packHardCount: 0,
        packCoverage: sandboxCov,
        defaultStartLabel: '2021-09-01 08:00',
        defaultOriginLabel: '2021-09-01',
        detected: lowYearDetected,
      }),
    ).toEqual({
      startLabel: '50-06-15 10:30',
      originLabel: '50-06-15',
      autoDetected: true,
      realignedOrigin: true,
    });

    // Even when hardCount === 0, if realignedTick (D0 HH:MM) itself falls outside coverage (e.g. D5..D10), fall back to pack default
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 2021, m: 9, d: 1 },
        packEventsCount: 154,
        packHardCount: 0,
        packCoverage: { start: 5 * 1440, end: 10 * 1440 },
        defaultStartLabel: '2021-09-06 00:00',
        defaultOriginLabel: '2021-09-01',
        detected: outOfCovDetected,
      }),
    ).toEqual({
      startLabel: '2021-09-06 00:00',
      originLabel: '2021-09-01',
      autoDetected: false,
      realignedOrigin: false,
    });
  });

  it('falls back to pack default for HARD canon packs when detected date is outside coverage, and preserves packOrigin when inside coverage', () => {
    const canonCov = { start: 0, end: 10 * 1440 + 23 * 60 + 59 }; // D0 00:00 – D10 23:59

    // Out-of-coverage chat date 1001-11-20 15:00 on HARD canon pack (hardCount: 3) -> safe fallback
    const outDetected = detectBindClock({
      messages: [{ text: '时间：1001-11-20 15:00', role: 'gm' }],
      scope: 'latest',
    });
    expect(outDetected).not.toBeNull();
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 2021, m: 9, d: 1 },
        packEventsCount: 20,
        packHardCount: 3,
        packCoverage: canonCov,
        defaultStartLabel: '2021-09-01 08:00',
        defaultOriginLabel: '2021-09-01',
        detected: outDetected,
      }),
    ).toEqual({
      startLabel: '2021-09-01 08:00',
      originLabel: '2021-09-01',
      autoDetected: false,
      realignedOrigin: false,
    });

    // Omitting packHardCount treats packEventsCount (> 0) as effectiveHard -> also safe fallback
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 2021, m: 9, d: 1 },
        packEventsCount: 20,
        packCoverage: canonCov,
        defaultStartLabel: '2021-09-01 08:00',
        defaultOriginLabel: '2021-09-01',
        detected: outDetected,
      }),
    ).toEqual({
      startLabel: '2021-09-01 08:00',
      originLabel: '2021-09-01',
      autoDetected: false,
      realignedOrigin: false,
    });

    // In-coverage chat date 2021-09-02 14:30 on HARD canon pack -> keeps packOrigin 2021-09-01
    const inDetected = detectBindClock({
      messages: [{ text: '时间：2021-09-02 14:30', role: 'gm' }],
      scope: 'latest',
    });
    expect(inDetected).not.toBeNull();
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 2021, m: 9, d: 1 },
        packEventsCount: 20,
        packHardCount: 3,
        packCoverage: canonCov,
        defaultStartLabel: '2021-09-01 08:00',
        defaultOriginLabel: '2021-09-01',
        detected: inDetected,
      }),
    ).toEqual({
      startLabel: '2021-09-02 14:30',
      originLabel: '2021-09-01',
      autoDetected: true,
      realignedOrigin: false,
    });

    // Null packCoverage preserves backwards-compatible behavior
    expect(
      resolveBindClockDefaults({
        packOrigin: { y: 2021, m: 9, d: 1 },
        packEventsCount: 20,
        packHardCount: 3,
        packCoverage: null,
        defaultStartLabel: '2021-09-01 08:00',
        defaultOriginLabel: '2021-09-01',
        detected: outDetected,
      }),
    ).toEqual({
      startLabel: '1001-11-20 15:00',
      originLabel: '2021-09-01',
      autoDetected: true,
      realignedOrigin: false,
    });
  });
});

// ===========================================================================
// 3. Minimal DOM Harness for openBindWizard Integration Tests
// ===========================================================================
class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const tok of tokens) if (tok) this.set.add(tok); }
  remove(...tokens: string[]) { for (const tok of tokens) this.set.delete(tok); }
  toggle(token: string, force?: boolean): boolean {
    if (force === undefined) {
      if (this.set.has(token)) { this.set.delete(token); return false; }
      this.set.add(token); return true;
    }
    if (force) this.set.add(token);
    else this.set.delete(token);
    return force;
  }
  contains(token: string) { return this.set.has(token); }
  toString() { return [...this.set].join(' '); }
  setFromString(raw: string) {
    this.set.clear();
    for (const tok of raw.split(/\s+/).filter(Boolean)) this.set.add(tok);
  }
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'source', 'path']);

function unescHtml(s: string): string {
  return s
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function camelDataKey(raw: string): string {
  return raw.replace(/-([a-z0-9])/gi, (_, ch: string) => ch.toUpperCase());
}

class MiniEl {
  tagName: string;
  id = '';
  name = '';
  type = '';
  value = '';
  title = '';
  checked = false;
  selected = false;
  disabled = false;
  hidden = false;
  open = false;
  isConnected = true;
  scrollTop = 0;
  clientWidth = 1440;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classList = new MiniClassList();
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  listeners = new Map<string, Array<(ev: any) => void>>();
  onclick: ((ev: any) => void) | null = null;
  onchange: ((ev: any) => void) | null = null;
  oninput: ((ev: any) => void) | null = null;
  onkeydown: ((ev: any) => void) | null = null;
  oncancel: ((ev: any) => void) | null = null;
  onclose: (() => void) | null = null;
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get options(): MiniEl[] { return this.children.filter((c) => c.tagName === 'OPTION'); }
  get textContent(): string {
    if (this._parts.length > 0) return this._parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) { this.children = []; this._parts = []; this._text = String(v ?? ''); this._rawHtml = this._text; }
  get innerHTML(): string { return this._rawHtml; }
  set innerHTML(html: string) {
    this._rawHtml = String(html ?? '');
    this._text = '';
    this.children = [];
    this._parts = [];
    parseHtmlInto(this, this._rawHtml);
  }
  appendText(txt: string) {
    if (!txt) return;
    this._parts.push(txt);
    if (this.children.length === 0) this._text += txt;
  }
  setAttribute(name: string, val: string) {
    const k = name.toLowerCase();
    const s = String(val ?? '');
    this.attrs.set(k, s);
    if (k === 'id') this.id = s;
    else if (k === 'name') this.name = s;
    else if (k === 'class') this.className = s;
    else if (k === 'type') this.type = s;
    else if (k === 'value') this.value = s;
    else if (k === 'title') this.title = s;
    else if (k === 'disabled') this.disabled = true;
    else if (k === 'hidden') this.hidden = true;
    else if (k === 'open') this.open = true;
    else if (k === 'checked') this.checked = true;
    else if (k === 'selected') this.selected = true;
    else if (k.startsWith('data-')) this.dataset[camelDataKey(k.slice(5))] = s;
  }
  getAttribute(name: string): string | null {
    const k = name.toLowerCase();
    if (k === 'id') return this.id || null;
    if (k === 'name') return this.name || null;
    if (k === 'class') return this.className || null;
    if (k === 'value') return this.value;
    if (k === 'hidden') return this.hidden ? '' : null;
    if (k === 'disabled') return this.disabled ? '' : null;
    if (k.startsWith('data-')) {
      const dk = camelDataKey(k.slice(5));
      return dk in this.dataset ? this.dataset[dk] : null;
    }
    return this.attrs.has(k) ? this.attrs.get(k)! : null;
  }
  removeAttribute(name: string) {
    const k = name.toLowerCase();
    this.attrs.delete(k);
    if (k === 'disabled') this.disabled = false;
    if (k === 'hidden') this.hidden = false;
    if (k === 'open') this.open = false;
    if (k.startsWith('data-')) delete this.dataset[camelDataKey(k.slice(5))];
  }
  getBoundingClientRect() { return { top: 0, left: 0, right: 300, bottom: 200, width: 300, height: 200 }; }
  append(...nodes: MiniEl[]) { for (const n of nodes) this.appendChild(n); }
  appendChild(child: MiniEl): MiniEl {
    if (child.parentElement) {
      const idx = child.parentElement.children.indexOf(child);
      if (idx >= 0) child.parentElement.children.splice(idx, 1);
      const pidx = child.parentElement._parts.indexOf(child);
      if (pidx >= 0) child.parentElement._parts.splice(pidx, 1);
    }
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.push(child);
    this._parts.push(child);
    return child;
  }
  insertBefore(child: MiniEl, ref: MiniEl | null): MiniEl {
    if (!ref) return this.appendChild(child);
    const idx = this.children.indexOf(ref);
    if (idx < 0) return this.appendChild(child);
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.splice(idx, 0, child);
    this._parts.splice(idx, 0, child);
    return child;
  }
  contains(other: MiniEl | null): boolean {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  remove() {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      const pidx = this.parentElement._parts.indexOf(this);
      if (pidx >= 0) this.parentElement._parts.splice(pidx, 1);
      this.parentElement = null;
    }
    this.isConnected = false;
  }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); this.dispatchEvent('close', this); }
  addEventListener(ev: string, fn: (e: any) => void) {
    const arr = this.listeners.get(ev) ?? [];
    arr.push(fn);
    this.listeners.set(ev, arr);
  }
  removeEventListener(ev: string, fn: (e: any) => void) {
    const arr = this.listeners.get(ev);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  dispatchEvent(evOrName: string | { type: string; key?: string }, target: MiniEl = this) {
    const evName = typeof evOrName === 'string' ? evOrName : evOrName.type;
    let stopped = false;
    const ev: any = {
      type: evName,
      key: typeof evOrName === 'object' ? evOrName.key : undefined,
      target,
      currentTarget: target,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { stopped = true; },
    };
    let cur: MiniEl | null = target;
    while (cur && !stopped) {
      ev.currentTarget = cur;
      if (evName === 'click') cur.onclick?.(ev);
      if (evName === 'change') cur.onchange?.(ev);
      if (evName === 'input') cur.oninput?.(ev);
      if (evName === 'keydown') cur.onkeydown?.(ev);
      for (const fn of [...(cur.listeners.get(evName) ?? [])]) fn(ev);
      cur = cur.parentElement;
    }
    return true;
  }
  click() { if (!this.disabled) this.dispatchEvent('click', this); }
  matches(selector: string): boolean {
    return selector.split(',').map((s) => s.trim()).filter(Boolean).some((part) => matchDescendant(this, part, null));
  }
  closest<T = MiniEl>(selector: string): T | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur as unknown as T;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll<T = MiniEl>(selector: string): T[] {
    const out: MiniEl[] = [];
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const walk = (node: MiniEl) => {
      for (const ch of node.children) {
        if (parts.some((p) => matchDescendant(ch, p, this))) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out as unknown as T[];
  }
  querySelector<T = MiniEl>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
}

function matchSimple(el: MiniEl, token: string): boolean {
  let rest = token.trim().replace(/^:scope/, '');
  if (!rest) return true;
  const tagMatch = rest.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length > 0) {
    if (rest.startsWith('#')) {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('[')) {
      const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/);
      if (!m) return false;
      const expected = m[2] ?? m[3] ?? m[4];
      const actual = el.getAttribute(m[1]);
      if (expected === undefined) { if (actual === null) return false; }
      else if (actual !== expected) return false;
      rest = rest.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function matchDescendant(el: MiniEl, sel: string, root: MiniEl | null): boolean {
  const parts = sel.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return false;
  if (!matchSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i--) {
    let found = false;
    while (cur && cur !== root) {
      if (matchSimple(cur, parts[i])) { found = true; cur = cur.parentElement; break; }
      cur = cur.parentElement;
    }
    if (!found) return false;
  }
  return true;
}

function parseHtmlInto(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    const parent = stack[stack.length - 1];
    if (m[5] !== undefined) { parent.appendText(unescHtml(m[5])); continue; }
    if (m[1]) {
      const closing = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === closing) { stack.length = i; break; }
      }
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const el = new MiniEl(tag);
      const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(m[3] || '')) !== null) {
        el.setAttribute(am[1], unescHtml(am[2] ?? am[3] ?? am[4] ?? ''));
      }
      parent.appendChild(el);
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(el);
    }
  }
}

function installMiniDom(chat: Array<{ is_user: boolean; mes: string; is_system?: boolean }>) {
  const head = new MiniEl('head');
  const body = new MiniEl('body');
  const docEl = new MiniEl('html');
  docEl.append(head, body);
  const sendForm = new MiniEl('form');
  sendForm.id = 'send_form';
  const sendTextarea = new MiniEl('textarea');
  sendTextarea.id = 'send_textarea';
  sendForm.append(sendTextarea);
  const extSettings = new MiniEl('div');
  extSettings.id = 'extensions_settings';
  body.append(sendForm, extSettings);

  const docListeners = new Map<string, Set<(ev: any) => void>>();
  const doc: any = {
    head,
    body,
    documentElement: docEl,
    hidden: false,
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => head.querySelector('#' + id) ?? body.querySelector('#' + id),
    querySelector: (sel: string) => body.querySelector(sel) ?? head.querySelector(sel),
    querySelectorAll: (sel: string) => [...body.querySelectorAll(sel), ...head.querySelectorAll(sel)],
    addEventListener: vi.fn((ev: string, fn: (e: any) => void) => {
      const s = docListeners.get(ev) ?? new Set();
      s.add(fn);
      docListeners.set(ev, s);
    }),
    removeEventListener: vi.fn((ev: string, fn: (e: any) => void) => {
      docListeners.get(ev)?.delete(fn);
    }),
  };

  const win: any = {
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    getComputedStyle: vi.fn(() => ({
      backgroundColor: 'rgb(20, 22, 28)',
      color: 'rgb(230, 234, 242)',
      getPropertyValue: () => '',
    })),
    matchMedia: vi.fn(() => ({
      matches: false,
      media: '(prefers-color-scheme: light)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  };

  const store = new Map<string, string>();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  vi.stubGlobal('location', { hostname: 'example.test', origin: 'https://example.test' });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  });
  vi.stubGlobal('HTMLElement', MiniEl);
  vi.stubGlobal('Event', class MiniEvent {
    type: string;
    constructor(type: string) { this.type = type; }
  });
  vi.stubGlobal('SillyTavern', {
    getContext: () => ({
      chatId: 'chat-clock-test',
      chat,
      characters: [{ name: '测试角色', avatar: 'clock-test-card.png' }],
      characterId: 0,
      name2: '测试角色',
      chatMetadata: {},
      extensionSettings: {},
      saveSettingsDebounced: vi.fn(),
      ConnectionManagerRequestService: { getSupportedProfiles: () => [] },
    }),
  });

  return { doc, body };
}

function makeHarness(opts: {
  events: number;
  originLabel: string;
  hardCount?: number;
  coverage?: string;
  uiLang?: 'zh' | 'en';
  horaeScene?: { date?: string; time?: string; location?: string } | null;
}) {
  let boundCampaign: any = null;
  const bind = vi.fn(async (_text: string, bindOpts: any) => {
    boundCampaign = {
      enabled: true,
      sessionId: 'ses-clock',
      chatId: 'chat-clock-test',
      branchId: 'br-clock',
      packVersion: '1.0.0',
      packHash: 'hash-clock',
      transcriptFingerprint: 'fp-clock',
      manifest: [],
      binding: {
        startTick: bindOpts.startTick,
        startLabel: '2017-04-12 18:05',
        originDate: bindOpts.originDate ?? null,
        takeoverScope: bindOpts.takeoverScope,
      },
      recoveryState: { status: 'ok' },
      uiPreferences: { spoilers: false },
      worldSettings: { overrides: [] },
    };
    return { unresolved: [], pending: [], examined: 1 };
  });
  const reconcile = vi.fn(async () => null);
  const engine: any = {
    settings: { ...DEFAULT_SETTINGS, debug: false },
    status: { phase: 'idle', message: '', pendingCount: 0, retryIn: 0, errorKind: null },
    copilot: { phase: 'idle', message: '', proposal: null, refusals: [] },
    notices: [],
    noticeSeq: 0,
    lastTimings: null,
    lastReport: null,
    current: null,
    campaign: () => boundCampaign,
    isBusy: () => false,
    pendingLeap: () => null,
    storyNow: () => 480,
    pacing: () => 'episodic',
    setPacing: vi.fn(async () => {}),
    livingWorldMode: () => 'auto',
    livingWorldUnreadCount: () => 0,
    livingWorldRevision: () => '0',
    integrationView: () => ({ topicBlocks: [] }),
    playerIdentityView: () => ({ sourceId: null, playerId: 'p1', candidates: [] }),
    originalProgress: () => ({ at: 0, total: 0 }),
    nextDock: () => null,
    leapPlan: () => ({ chapters: [] }),
    packInfo: () => ({ packId: 'clock-pack', title: '测试包' }),
    packMissing: () => false,
    packOutdated: () => false,
    worldView: () => ({ unchecked: [], overrides: [], additions: [], manual: [] }),
    previewPack: () => ({
      ok: true,
      summary: {
        title: '测试世界包',
        version: '1.0.0',
        packId: 'clock-pack',
        hash: 'abcdef1234567890',
        coverage: opts.coverage ?? 'D0 00:00 – D3650 23:59',
        hardCount: opts.hardCount ?? (opts.events > 0 ? 1 : 0),
        events: opts.events,
        entities: 3,
        originLabel: opts.originLabel,
        hard: [],
        arcs: [],
      },
      warnings: [],
      errors: [],
    }),
    previewEvents: () => [],
    bind,
    reconcile,
    cancel: vi.fn(),
    inspector: () => ({ deviations: [] }),
    stuck: () => null,
    corrections: () => [],
    retry: vi.fn(async () => {}),
    copilotWish: vi.fn(async () => {}),
    copilotCancel: vi.fn(),
    copilotDecide: vi.fn(async () => {}),
    undoCorrection: vi.fn(async () => {}),
    graphSource: () => null,
    renderDecorations: () => [],
  };

  const host: any = {
    chatId: () => 'chat-clock-test',
    isGroup: () => false,
    getCampaign: () => boundCampaign,
    setCampaign: (c: any) => { boundCampaign = c; },
    save: vi.fn(async () => {}),
    readTranscript: () => [],
    sceneTracker: { status: () => ({ scene: opts.horaeScene ?? null }) },
  };

  const settings: any = {
    ...DEFAULT_SETTINGS,
    uiLang: opts.uiLang ?? 'zh',
    taskProfileId: '__chat__',
  };

  return { engine, host, settings, bind, reconcile };
}

const origLocalStorage = (globalThis as any).localStorage;
afterEach(() => {
  setLang('zh');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  (globalThis as any).localStorage = origLocalStorage;
});

describe('R2 Bind Clock: openBindWizard DOM integration & originMismatch guard', () => {
  it('auto-fills sandbox bind away from 1965-05-20, refreshes on scope switch, preserves user edits, and skips originMismatch when S.events === 0', async () => {
    const chat = Array.from({ length: 30 }, (_, i) => ({
      is_user: i % 2 === 1,
      mes: `普通剧情第 ${i + 1} 楼`,
    }));
    chat[0].mes = '开场故事。<scene_time>2017年4月1日（周六）08:30</scene_time>';
    chat[10].mes = '近期起点。<scene_time>2017年4月10日（周一）14:15</scene_time>';
    chat[20].mes = '十楼起点。<scene_time>2017年4月11日（周二）16:20</scene_time>';
    chat[29].mes = '当前场景。时间：2017年4月12日（周三）18:05';

    const { body } = installMiniDom(chat);
    const { engine, host, settings, bind } = makeHarness({
      events: 0,
      originLabel: 'Day 0 = 1965-05-20',
    });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    const startInput = modalEl.querySelector('.canon-start')!;
    const originInput = modalEl.querySelector('.canon-origin')!;
    const hintEl = modalEl.querySelector('.canon-bind-clock-hint')!;

    // Initial scope on 30-floor chat is 'latest' -> realigns away from 1965-05-20 to 2017-04-12 18:05
    expect(startInput.value).toBe('2017-04-12 18:05');
    expect(originInput.value).toBe('2017-04-12');
    expect(hintEl.hidden).toBe(false);
    expect(hintEl.textContent).toContain('2017-04-12 18:05');

    // Switch to 'recent' (default 20 floors -> floor index 10) -> dynamically updates to 2017-04-10 14:15
    const recentRadio = modalEl.querySelector('input[name="ce-takeover-scope"][value="recent"]')!;
    recentRadio.checked = true;
    recentRadio.dispatchEvent('change');
    expect(startInput.value).toBe('2017-04-10 14:15');
    expect(originInput.value).toBe('2017-04-10');
    expect(hintEl.textContent).toContain('2017-04-10 14:15');

    // Click 'Last 10' preset -> floor index 20 -> dynamically updates to 2017-04-11 16:20
    modalEl.querySelector('[data-takeover-preset="10"]')!.click();
    expect(startInput.value).toBe('2017-04-11 16:20');
    expect(originInput.value).toBe('2017-04-11');
    expect(hintEl.textContent).toContain('2017-04-11 16:20');

    // Switch to 'full' -> opening floor 0 -> dynamically updates to 2017-04-01 08:30
    const fullRadio = modalEl.querySelector('input[name="ce-takeover-scope"][value="full"]')!;
    fullRadio.checked = true;
    fullRadio.dispatchEvent('change');
    expect(startInput.value).toBe('2017-04-01 08:30');
    expect(originInput.value).toBe('2017-04-01');
    expect(hintEl.textContent).toContain('2017-04-01 08:30');

    // User manually edits start time -> switching scope back to 'latest' MUST NOT overwrite startInput!
    startInput.value = '2017-04-05 12:00';
    startInput.dispatchEvent('input');
    const latestRadio = modalEl.querySelector('input[name="ce-takeover-scope"][value="latest"]')!;
    latestRadio.checked = true;
    latestRadio.dispatchEvent('change');
    expect(startInput.value).toBe('2017-04-05 12:00');
    // Unedited originInput still updated to latest's realigned origin
    expect(originInput.value).toBe('2017-04-12');

    // Now user edits originInput too -> switching scope back to 'full' overwrites NEITHER
    originInput.value = '2017-04-05';
    originInput.dispatchEvent('input');
    fullRadio.checked = true;
    fullRadio.dispatchEvent('change');
    expect(startInput.value).toBe('2017-04-05 12:00');
    expect(originInput.value).toBe('2017-04-05');

    // Confirming when S.events === 0 MUST NOT open originMismatch dialog (even though 2017-04-05 !== 1965-05-20)
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(bind).toHaveBeenCalledTimes(1); });
    expect(body.querySelector('dialog.ce-confirm-dialog')).toBeNull();
    expect(bind.mock.calls[0][1].originDate).toEqual({ y: 2017, m: 4, d: 5 });
    expect(bind.mock.calls[0][1].startTick).toBe(12 * 60);
  });

  it('preserves packOrigin for dated canon packs (S.events > 0) and still shows originMismatch when user alters originDate', async () => {
    const chat = [
      { is_user: false, mes: '<scene_time>2017-04-12 18:05</scene_time>开场。' },
      { is_user: true, mes: '继续。' },
    ];
    const { body } = installMiniDom(chat);
    const { engine, host, settings, bind } = makeHarness({
      events: 5,
      originLabel: 'Day 0 = 2017-04-01',
    });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    const startInput = modalEl.querySelector('.canon-start')!;
    const originInput = modalEl.querySelector('.canon-origin')!;

    expect(startInput.value).toBe('2017-04-12 18:05');
    expect(originInput.value).toBe('2017-04-01');

    // User manually modifies originDate away from packOrigin on a pack with events > 0
    originInput.value = '2017-05-01';
    originInput.dispatchEvent('input');
    modalEl.querySelector('.canon-confirm')!.click();

    await vi.waitFor(() => {
      const dlg = body.querySelector('dialog.ce-confirm-dialog');
      expect(dlg).toBeTruthy();
      expect(dlg!.textContent).toContain(t('originMismatch'));
    });
    // Cancelling confirmation prevents E.bind from being called
    body.querySelector('dialog.ce-confirm-dialog .ce-confirm-cancel')!.click();
    await Promise.resolve();
    expect(bind).not.toHaveBeenCalled();
  });

  it('auto-fills and anchors Day 0 for relative-day packs (S.events > 0, non-calendar originLabel) on fantasy calendar chats without originMismatch', async () => {
    const chat = [
      { is_user: false, mes: '开场。时间：807-03-01 16:35' },
      { is_user: true, mes: '继续前进。' },
    ];
    const { body } = installMiniDom(chat);
    const { engine, host, settings, bind } = makeHarness({
      events: 8,
      originLabel: '故事起点',
    });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    const startInput = modalEl.querySelector('.canon-start')!;
    const originInput = modalEl.querySelector('.canon-origin')!;
    const hintEl = modalEl.querySelector('.canon-bind-clock-hint')!;

    expect(startInput.value).toBe('807-03-01 16:35');
    expect(originInput.value).toBe('807-03-01');
    expect(hintEl.hidden).toBe(false);
    expect(hintEl.textContent).toContain('807-03-01 16:35');

    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(bind).toHaveBeenCalledTimes(1); });
    expect(body.querySelector('dialog.ce-confirm-dialog')).toBeNull();
    expect(bind.mock.calls[0][1].originDate).toEqual({ y: 807, m: 3, d: 1 });
    expect(bind.mock.calls[0][1].startTick).toBe(995);
  });

  it('auto-detects via H.cardDate on floor-0 new chats (chatLen >= 1), skips empty chats (chatLen === 0), and supports English hint copy', () => {
    // 1. Floor-0 new chat (1 message) auto-detects per U-07
    const newChat = [{ is_user: false, mes: '<scene_time>2017-04-12 18:05</scene_time>开场。' }];
    const { body: body1 } = installMiniDom(newChat);
    const h1 = makeHarness({ events: 0, originLabel: 'Day 0 = 1965-05-20' });
    mountUi(h1.engine, h1.host, () => h1.settings, () => null);
    const cardDateSpy = vi.fn(() => '2017-4-12 18:05');
    h1.host.cardDate = cardDateSpy;

    openBindWizard('{}');
    const m1 = body1.querySelector('#ce-binding')!;
    expect(cardDateSpy).toHaveBeenCalledTimes(1);
    expect(m1.querySelector('.canon-start')!.value).toBe('2017-04-12 18:05');
    expect(m1.querySelector('.canon-origin')!.value).toBe('2017-04-12');
    expect(m1.querySelector('.canon-bind-clock-hint')!.hidden).toBe(false);
    expect(m1.querySelector('.canon-bind-clock-hint')!.textContent).toContain('2017-04-12 18:05');

    // 1b. Empty chat (0 messages) stays untouched and does NOT call H.cardDate
    const { body: bodyEmpty } = installMiniDom([]);
    const hEmpty = makeHarness({ events: 0, originLabel: 'Day 0 = 1965-05-20' });
    mountUi(hEmpty.engine, hEmpty.host, () => hEmpty.settings, () => null);
    const emptyCardDateSpy = vi.fn(() => '2017-4-12 18:05');
    hEmpty.host.cardDate = emptyCardDateSpy;

    openBindWizard('{}');
    const mEmpty = bodyEmpty.querySelector('#ce-binding')!;
    expect(emptyCardDateSpy).not.toHaveBeenCalled();
    expect(mEmpty.querySelector('.canon-start')!.value).toBe('1965-05-20 08:00');
    expect(mEmpty.querySelector('.canon-origin')!.value).toBe('1965-05-20');
    expect(mEmpty.querySelector('.canon-bind-clock-hint')!.hidden).toBe(true);

    // 2. Existing chat in English renders English hint
    setLang('en');
    const enChat = [
      { is_user: false, mes: 'Date: 2017-04-12 18:05' },
      { is_user: true, mes: 'Hello' },
    ];
    const { body: body2 } = installMiniDom(enChat);
    const h2 = makeHarness({ events: 0, originLabel: 'Day 0 = 1965-05-20', uiLang: 'en' });
    mountUi(h2.engine, h2.host, () => h2.settings, () => null);

    openBindWizard('{}');
    const hint2 = body2.querySelector('#ce-binding .canon-bind-clock-hint')!;
    expect(hint2.hidden).toBe(false);
    expect(hint2.textContent).toContain('Auto-detected from current chat/status bar: 2017-04-12 18:05');
  });

  it('realigns Day 0 on 0-HARD sandbox pack with out-of-coverage packOrigin and binds with startTick=900 without originMismatch', async () => {
    const chat = [
      { is_user: false, mes: '开场。时间：1001-11-20 15:00' },
      { is_user: true, mes: '继续前进。' },
    ];
    const { body } = installMiniDom(chat);
    const { engine, host, settings, bind } = makeHarness({
      events: 154,
      hardCount: 0,
      originLabel: '2021-09-01',
      coverage: 'D-1 23:59 – D4 23:59',
    });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    const startInput = modalEl.querySelector('.canon-start')!;
    const originInput = modalEl.querySelector('.canon-origin')!;
    const hintEl = modalEl.querySelector('.canon-bind-clock-hint')!;

    expect(startInput.value).toBe('1001-11-20 15:00');
    expect(originInput.value).toBe('1001-11-20');
    expect(hintEl.hidden).toBe(false);
    expect(hintEl.textContent).toContain('1001-11-20 15:00');

    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(bind).toHaveBeenCalledTimes(1); });
    expect(body.querySelector('dialog.ce-confirm-dialog')).toBeNull();
    expect(bind.mock.calls[0][1].originDate).toEqual({ y: 1001, m: 11, d: 20 });
    expect(bind.mock.calls[0][1].startTick).toBe(900);
  });

  it('falls back to pack default on HARD canon pack with out-of-coverage chat date and keeps packOrigin when in coverage', async () => {
    // 1. Out-of-coverage chat date on HARD canon pack (hardCount: 3) -> safe fallback to pack default
    const outChat = [
      { is_user: false, mes: '开场。时间：1001-11-20 15:00' },
      { is_user: true, mes: '继续。' },
    ];
    const { body: bodyOut } = installMiniDom(outChat);
    const hOut = makeHarness({
      events: 20,
      hardCount: 3,
      originLabel: '2021-09-01',
      coverage: 'D0 00:00 – D10 23:59',
    });
    mountUi(hOut.engine, hOut.host, () => hOut.settings, () => null);

    openBindWizard('{}');
    const mOut = bodyOut.querySelector('#ce-binding')!;
    expect(mOut.querySelector('.canon-start')!.value).toBe('2021-09-01 08:00');
    expect(mOut.querySelector('.canon-origin')!.value).toBe('2021-09-01');
    expect(mOut.querySelector('.canon-bind-clock-hint')!.hidden).toBe(true);

    mOut.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(hOut.bind).toHaveBeenCalledTimes(1); });
    expect(bodyOut.querySelector('dialog.ce-confirm-dialog')).toBeNull();
    expect(hOut.bind.mock.calls[0][1].originDate).toEqual({ y: 2021, m: 9, d: 1 });
    expect(hOut.bind.mock.calls[0][1].startTick).toBe(480);

    // 2. In-coverage chat date 2021-09-02 14:30 on HARD canon pack -> keeps packOrigin 2021-09-01
    const inChat = [
      { is_user: false, mes: '开场。时间：2021-09-02 14:30' },
      { is_user: true, mes: '继续。' },
    ];
    const { body: bodyIn } = installMiniDom(inChat);
    const hIn = makeHarness({
      events: 20,
      hardCount: 3,
      originLabel: '2021-09-01',
      coverage: 'D0 00:00 – D10 23:59',
    });
    mountUi(hIn.engine, hIn.host, () => hIn.settings, () => null);

    openBindWizard('{}');
    const mIn = bodyIn.querySelector('#ce-binding')!;
    expect(mIn.querySelector('.canon-start')!.value).toBe('2021-09-02 14:30');
    expect(mIn.querySelector('.canon-origin')!.value).toBe('2021-09-01');
    expect(mIn.querySelector('.canon-bind-clock-hint')!.hidden).toBe(false);

    mIn.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(hIn.bind).toHaveBeenCalledTimes(1); });
    expect(bodyIn.querySelector('dialog.ce-confirm-dialog')).toBeNull();
    expect(hIn.bind.mock.calls[0][1].originDate).toEqual({ y: 2021, m: 9, d: 1 });
    expect(hIn.bind.mock.calls[0][1].startTick).toBe(1440 + 14 * 60 + 30);
  });

  it('still triggers originMismatch when user manually edits originDate on an auto-realigned S.events > 0 sandbox pack', async () => {
    const chat = [
      { is_user: false, mes: '开场。时间：1001-11-20 15:00' },
      { is_user: true, mes: '继续。' },
    ];
    const { body } = installMiniDom(chat);
    const { engine, host, settings, bind } = makeHarness({
      events: 154,
      hardCount: 0,
      originLabel: '2021-09-01',
      coverage: 'D-1 23:59 – D4 23:59',
    });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    const originInput = modalEl.querySelector('.canon-origin')!;
    expect(originInput.value).toBe('1001-11-20');

    // User manually modifies originDate -> userEditedOrigin becomes true, so originMismatch MUST appear
    originInput.value = '1002-01-01';
    originInput.dispatchEvent('input');
    modalEl.querySelector('.canon-confirm')!.click();

    await vi.waitFor(() => {
      const dlg = body.querySelector('dialog.ce-confirm-dialog');
      expect(dlg).toBeTruthy();
      expect(dlg!.textContent).toContain(t('originMismatch'));
    });
    body.querySelector('dialog.ce-confirm-dialog .ce-confirm-cancel')!.click();
    await Promise.resolve();
    expect(bind).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 4. Static / Contract Checks on ui.ts and bind-clock.ts
// ===========================================================================
describe('R2 Bind Clock: static integration & hygiene contracts', () => {
  const uiSrc = readFileSync(join(ROOT, 'src', 'hosts', 'sillytavern', 'ui.ts'), 'utf8');
  const clockSrc = readFileSync(join(ROOT, 'src', 'hosts', 'sillytavern', 'bind-clock.ts'), 'utf8');

  it('ui.ts wires detectBindClock/resolveBindClockDefaults into openBindWizard and gates originMismatch on S.events > 0', () => {
    const startIdx = uiSrc.indexOf('export function openBindWizard(');
    const endIdx = uiSrc.indexOf('function parseCoverageStart(', startIdx);
    expect(startIdx).toBeGreaterThan(0);
    expect(endIdx).toBeGreaterThan(startIdx);
    const wizardBody = uiSrc.slice(startIdx, endIdx);

    expect(uiSrc).toContain("from './bind-clock'");
    expect(wizardBody).toContain('detectBindClock(');
    expect(wizardBody).toContain('resolveBindClockDefaults(');
    expect(wizardBody).toContain('canon-bind-clock-hint');
    expect(wizardBody).toContain('userEditedStart');
    expect(wizardBody).toContain('userEditedOrigin');
    expect(wizardBody).toMatch(/S\.events\s*>\s*0[\s\S]{0,160}originMismatch/);
  });

  it('bind-clock.ts is pure, zero-DOM, zero-eval, and free of card-specific hardcoding', () => {
    const codeOnly = clockSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    expect(codeOnly).not.toMatch(/\b(document|window|HTMLElement|eval)\b|\bnew\s+Function\b/);
    expect(clockSrc).not.toMatch(/\bry_state\b/i);
    expect(clockSrc).not.toContain('SillyTavern');
  });
});
