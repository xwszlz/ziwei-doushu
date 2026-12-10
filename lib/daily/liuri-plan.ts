/**
 * lib/daily/liuri-plan —— 流日主线「今日方案」计算核心（纯函数）
 *
 * 设计底线：
 *  1. 主线只有紫微流日：流年/流月/流日/流时命宫与宫干四化，全部由
 *     lib/ziwei/time-dims.ts 的既有安法实算，不另起炉灶。
 *  2. 判语只取项目内 STAR_JUDGMENTS 原文，按「流日命宫落宫 → 对应宫位主题」
 *     命中，四段 marker 逐字保留，经典出处 ID 原样回传可溯源；
 *     未收录的星/宫明确标注「本库未收录」，绝不编造。
 *  3. 时辰表只展示客观落宫与主星，不排吉凶、不给宜忌。
 *  4. 养生配套取自项目内 WUXING_COLOR_TABLE，默认折叠且标明非命理主线；
 *     家庭关系不作命理断言（倪师指出斗数批六亲有局限）。
 */

import { Solar } from 'lunar-javascript';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { BRANCHES } from '@/lib/ziwei/constants';
import { TOPIC_PALACE_NAME, TOPIC_LABEL, type TopicKey } from '@/lib/ziwei/db-analysis';
import { STAR_JUDGMENTS } from '@/lib/ziwei/star-db-content';
import { computeTimeAnchors, type TimeAnchor } from '@/lib/ziwei/time-dims';
import { WUXING_COLOR_TABLE, COLOR_HEX } from '@/lib/report/generator';
import { CLASSIC_LINKS } from './classic-links.generated';

export interface LunarInfo {
  lunarYear: number;
  lunarMonth: number;
  lunarDay: number;
  isLeapMonth: boolean;
  yearGanzhi: string;
  monthGanzhi: string;
  dayGanzhi: string;
}

export interface JudgmentSegment {
  name: string;
  text: string;
}

export interface JudgmentBlock {
  star: string;
  topic: TopicKey;
  topicLabel: string;
  segments: JudgmentSegment[];
  sources: string[];
}

export interface HourEntry {
  /** 时辰地支索引 0-11 */
  hourBranch: number;
  hourName: string;
  /** 该时辰流时命宫落宫地支索引 */
  palaceBranch: number;
  palaceName: string;
  stars: string[];
}

export interface DailyPlan {
  date: string;
  lunar: LunarInfo;
  anchors: Record<'xiaoxian' | 'liuyue' | 'liuri' | 'liushi', TimeAnchor>;
  mainline: {
    palaceName: string;
    palaceBranch: number;
    stars: string[];
    borrowedStars: string[];
    siHua: { star: string; hua: string }[];
    topic: TopicKey;
    topicLabel: string;
    judgments: JudgmentBlock[];
    /** 判语库未收录时的诚实说明，非空时展示 */
    uncoveredNote: string;
  };
  hours: HourEntry[];
  support: {
    wuxing: string;
    color: string;
    colorHex: string;
    foods: string;
    reason: string;
  };
}

/** 与 knowledge.ts / judgment-retriever.ts 相同的 marker 解析口径 */
function parseSegments(content: string): JudgmentSegment[] {
  if (!content) return [];
  const re = /\*\*【([^】]+)】\*\*/g;
  const parts: { name: string; markerEnd: number; start: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    parts.push({ name: m[1], markerEnd: m.index + m[0].length, start: m.index });
  }
  return parts.map((p, i) => ({
    name: p.name,
    text: content.slice(p.markerEnd, i + 1 < parts.length ? parts[i + 1].start : content.length).trim(),
  }));
}

/** 公历 YYYY-MM-DD → 农历实算（含闰月标记与干支） */
export function getLunarInfo(date: string): LunarInfo {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new RangeError(`date must be YYYY-MM-DD; received ${date}`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const probe = new Date(y, mo - 1, d);
  if (probe.getFullYear() !== y || probe.getMonth() !== mo - 1 || probe.getDate() !== d) {
    throw new RangeError(`invalid solar date: ${date}`);
  }
  const lunar = Solar.fromYmd(y, mo, d).getLunar();
  const rawMonth = Number(lunar.getMonth());
  return {
    lunarYear: Number(lunar.getYear()),
    lunarMonth: Math.abs(rawMonth),
    lunarDay: Number(lunar.getDay()),
    isLeapMonth: rawMonth < 0,
    yearGanzhi: `${lunar.getYearGan()}${lunar.getYearZhi()}`,
    monthGanzhi: `${lunar.getMonthGan()}${lunar.getMonthZhi()}`,
    dayGanzhi: `${lunar.getDayGan()}${lunar.getDayZhi()}`,
  };
}

/** 宫位名 → 判语库主题键。命宫固定用 overview（personality 是同一宫的另一视角） */
function topicForPalace(palaceName: string): TopicKey | undefined {
  const entries = Object.entries(TOPIC_PALACE_NAME) as [TopicKey, string][];
  const hit = entries.find(([, name]) => name === palaceName);
  return hit?.[0];
}

/** 地支 → 五行（传统地支五行，用于取养生配套配色，非命理判断） */
const BRANCH_WUXING: Record<number, string> = {
  0: '水', 1: '土', 2: '木', 3: '木', 4: '土', 5: '火',
  6: '火', 7: '土', 8: '金', 9: '金', 10: '土', 11: '水',
};

function findPalace(chart: ZiweiChart, branch: number) {
  return chart.palaces?.find(p => p.branch === branch);
}

function starNames(palace: ReturnType<typeof findPalace>): string[] {
  if (!palace) return [];
  return (palace.stars ?? []).filter(s => s.type === 'major').map(s => s.name);
}

/**
 * 生成某一天的流日主线方案。
 * @param hourBranch 当前时辰地支索引 0-11；仅用于「流时」展示，默认子时。
 */
export function buildDailyPlan(
  chart: ZiweiChart,
  date: string,
  hourBranch = 0,
): DailyPlan {
  const lunar = getLunarInfo(date);
  const anchors = computeTimeAnchors(
    chart,
    lunar.lunarYear,
    lunar.lunarMonth,
    lunar.lunarDay,
    hourBranch,
  );

  const riBranch = anchors.liuri.palaceBranch;
  const palace = findPalace(chart, riBranch);
  const palaceName = palace?.name ?? BRANCHES[riBranch];
  const stars = starNames(palace);
  const borrowedStars = palace?.borrowedStars ?? [];
  const topic = topicForPalace(palaceName) ?? 'overview';

  const judgments: JudgmentBlock[] = [];
  for (const star of [...stars, ...borrowedStars]) {
    const raw = STAR_JUDGMENTS[star]?.[topic];
    if (!raw) continue;
    const segments = parseSegments(raw);
    if (!segments.length) continue;
    const sources: string[] = [];
    for (const seg of segments) {
      if (seg.name !== '经典出处') continue;
      for (const id of seg.text.matchAll(/(?:gsf|qj|qz|qs)-\d+-\d+|qz-[^，。、\s]+/g)) {
        // 只回传能在古籍库精确定位的 ID；解析不到的表述不做成假链接
        if (CLASSIC_LINKS[id[0]] && !sources.includes(id[0])) sources.push(id[0]);
      }
    }
    judgments.push({ star, topic, topicLabel: TOPIC_LABEL[topic], segments, sources });
  }

  const hours: HourEntry[] = [];
  for (let h = 0; h < 12; h++) {
    // 流时命宫：流日命宫起子时，顺行一宫一时辰（与 time-dims.ts 同口径）
    const b = ((riBranch + h) % 12 + 12) % 12;
    const hp = findPalace(chart, b);
    hours.push({
      hourBranch: h,
      hourName: BRANCHES[h],
      palaceBranch: b,
      palaceName: hp?.name ?? BRANCHES[b],
      stars: starNames(hp),
    });
  }

  const wuxing = BRANCH_WUXING[riBranch] ?? '土';
  const row = WUXING_COLOR_TABLE.find(r => r[0] === wuxing) ?? WUXING_COLOR_TABLE[2];

  return {
    date,
    lunar,
    anchors,
    mainline: {
      palaceName,
      palaceBranch: riBranch,
      stars,
      borrowedStars,
      siHua: Object.entries(anchors.liuri.siHua).map(([star, hua]) => ({ star, hua })),
      topic,
      topicLabel: TOPIC_LABEL[topic],
      judgments,
      uncoveredNote: judgments.length
        ? ''
        : `流日命宫「${palaceName}」的${stars.length ? `主星（${stars.join('、')}）` : '星曜'}在本判语库中暂无收录，本页不作推演，明日或切换日期再试。`,
    },
    hours,
    support: {
      wuxing,
      color: row[1],
      colorHex: COLOR_HEX[row[1]] ?? '#888',
      foods: row[2],
      reason: row[3],
    },
  };
}
