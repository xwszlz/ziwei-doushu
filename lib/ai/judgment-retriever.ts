/**
 * lib/ai/judgment-retriever —— 判语导播检索层
 *
 * 作用：把判语库 STAR_JUDGMENTS 的真实判语，按「主题对应宫的主星 × 主题」命中后，
 *       整理成可注入解读 system prompt 的【权威判语参考】段。
 *
 * 命中映射（每个主题读自己领域的宫）：
 *   overview / personality → 命宫
 *   love                   → 夫妻宫
 *   career                 → 官禄宫
 *   wealth                 → 财帛宫
 *   health                 → 疾厄宫
 *
 * 设计底线（与用户约定）：
 *  1. 只处理下列 6 个主题；其余主题、未传 topic 一律返回空串（安全降级、零污染）。
 *  2. 判语正文不改写、不摘要、不扩写——只做展示层切段；出处 ID 原样保留可溯源。
 *  3. 未命中的星（判语库无该星/该主题）不硬凑，跳过即可；空宫按借星命中。
 *  4. 不改动 STAR_JUDGMENTS、db-analysis.ts、knowledge.ts 任何既有导出契约。
 */

import type { ZiweiChart } from '@/lib/ziwei/types';
import { STAR_JUDGMENTS } from '@/lib/ziwei/star-db-content';
import type { TopicKey } from '@/lib/ziwei/db-analysis';
import { anchorBranchForView } from '@/lib/ziwei/time-dims';
import type { TimeView } from '@/lib/ziwei/time-dims';
import { BRANCHES } from '@/lib/ziwei/constants';

/**
 * 时间维度上下文（由 ChartBoard 当前状态上抛）。
 * 传入后，判语导播按「当前维度命宫落宫」的主星命中，而非固定本命宫——
 * 让解读跟随流日/流月等时间主线。不传或 view==='mingpan' 时走原口径，行为逐字不变。
 */
export interface TimeContext {
  view: TimeView;
  liunianYear: number;
  lunarMonth: number;
  lunarDay: number;
  hourBranch: number;
}

const VIEW_LABEL: Record<TimeView, string> = {
  mingpan: '本命',
  daxian: '大限',
  liunian: '流年',
  xiaoxian: '小限',
  liuyue: '流月',
  liuri: '流日',
  liushi: '流时',
};

/** 导播覆盖的主题 → 对应宫位名（iztro 命名，无「宫」字，与 TOPIC_PALACE_NAME 一致） */
const TOPIC_PALACE: Record<string, string> = {
  overview: '命宫',
  personality: '命宫',
  love: '夫妻',
  career: '官禄',
  wealth: '财帛',
  health: '疾厄',
};

interface ParsedSegment {
  name: string;
  text: string;
}

/** 复用与 knowledge.ts parseStarContent 相同的 marker 解析口径 */
function parseSegments(content: string): ParsedSegment[] {
  if (!content) return [];
  const re = /\*\*【([^】]+)】\*\*/g;
  const parts: { name: string; markerEnd: number; start: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    parts.push({ name: m[1], markerEnd: m.index + m[0].length, start: m.index });
  }
  return parts.map((p, i) => {
    const end = i + 1 < parts.length ? parts[i + 1].start : content.length;
    return { name: p.name, text: content.slice(p.markerEnd, end).trim() };
  });
}

/**
 * 取指定宫位的主星名（含空宫借星）。只返回判语库里有内容的星名。
 * 宫位按 name 精确匹配（iztro 命名）；命宫额外支持 isMingGong / 地支回退。
 */
export function getPalaceJudgmentStars(chart: ZiweiChart, palaceName: string): string[] {
  const palace =
    chart.palaces?.find(p => p.name === palaceName) ??
    (palaceName === '命宫'
      ? chart.palaces?.find(p => p.isMingGong) ?? chart.palaces?.find(p => p.branch === chart.mingGongBranch)
      : undefined);
  if (!palace) return [];

  const names = new Set<string>();
  for (const s of palace.stars ?? []) {
    if (s.type === 'major') names.add(s.name);
  }
  // 空宫借星：借对宫主星，同样纳入命中
  for (const n of palace.borrowedStars ?? []) names.add(n);

  return [...names].filter(n => !!STAR_JUDGMENTS[n]);
}

/** 兼容样板期导出的别名（命宫判语星）——保持既有调用不破坏 */
export function getMingGongJudgmentStars(chart: ZiweiChart): string[] {
  return getPalaceJudgmentStars(chart, '命宫');
}

/** 命中结果：宫位名 + 命宫落宫地支 + 主星名 */
interface ResolvedHit {
  palaceName: string;
  branch: number | null;
  stars: string[];
}

/**
 * 统一命中口径。
 * - 无 timeContext / view==='mingpan'：按 TOPIC_PALACE 固定宫位（原口径，逐字不变）。
 * - 有时间维度：算当前维度命宫落宫地支，按地支精确取该宫主星（含借星）；
 *   宫位显示名用落宫的本命宫名（如流日落夫妻宫 → 显示「夫妻」），便于用户理解。
 */
function resolveHit(chart: ZiweiChart, topic?: string, timeContext?: TimeContext): ResolvedHit | null {
  const palaceName = topic ? TOPIC_PALACE[topic] : undefined;
  if (!palaceName) return null;

  const useTime = timeContext && timeContext.view !== 'mingpan';
  if (!useTime) {
    return { palaceName, branch: null, stars: getPalaceJudgmentStars(chart, palaceName) };
  }

  const branch = anchorBranchForView(
    chart, timeContext!.view, timeContext!.liunianYear,
    timeContext!.lunarMonth, timeContext!.lunarDay, timeContext!.hourBranch,
  );
  const palace = chart.palaces?.find(p => p.branch === branch);
  if (!palace) return { palaceName, branch, stars: [] };

  const names = new Set<string>();
  for (const s of palace.stars ?? []) {
    if (s.type === 'major') names.add(s.name);
  }
  for (const n of palace.borrowedStars ?? []) names.add(n);
  return {
    palaceName: palace.name || palaceName,
    branch,
    stars: [...names].filter(n => !!STAR_JUDGMENTS[n]),
  };
}

/** 时间维度的可读标签，如「流日」，供回执与前端小标使用 */
export function timeViewLabel(view: TimeView): string {
  return VIEW_LABEL[view] || view;
}

/**
 * 生成判语参考段。
 * @param topic 解读主题；只有 TOPIC_PALACE 覆盖的 6 个主题会命中。
 * @returns 命中时返回可注入文本；其他主题 / 无命中时返回空串（调用方据此跳过注入）。
 */
export function buildJudgmentReference(chart: ZiweiChart, topic?: string, timeContext?: TimeContext): string {
  const t = topic as TopicKey;
  const hit = resolveHit(chart, topic, timeContext);
  if (!hit || !hit.stars.length) return '';

  const timeNote = timeContext && timeContext.view !== 'mingpan'
    ? `\n当前时间维度：${timeViewLabel(timeContext.view)}命宫落 ${BRANCHES[hit.branch ?? 0]}，以下判语按该宫主星命中。`
    : '';

  const blocks: string[] = [];
  for (const star of hit.stars) {
    const raw = STAR_JUDGMENTS[star]?.[t];
    if (!raw) continue;
    const segs = parseSegments(raw);
    if (!segs.length) continue;
    const lines = segs.map(s => `· ${s.name}：${s.text}`).join('\n');
    blocks.push(`■ ${hit.palaceName}主星「${star}」的既定判语\n${lines}`);
  }
  if (!blocks.length) return '';

  return [
    '【权威判语参考 — 源自本项目判语库，必须据此展开】',
    '以下判语由本项目内容库提供，素材源自《骨髓赋》《紫微斗数全集》《紫微斗数全书》真实段落，经典出处标注的段落 ID 可在古籍库溯源。',
    '解读时必须以这些判语为骨架，不得与之矛盾；可在此基础上润色、结合完整盘面补充细节，但不得凭空改判或另起炉灶。',
    '判语未覆盖之处，方可依据星性与宫位义理推演，并明确标注「据星性推演」。',
    ...(timeNote ? [timeNote.trim()] : []),
    '',
    ...blocks,
  ].join('\n');
}

/** 判语命中回执（供 API 响应头回传前端做「质量来源可见」标记） */
export interface JudgmentHit {
  palace: string;       // 命中宫位名
  stars: string[];      // 命中的主星名
  sources: string[];    // 出处段落 ID（最多 4 个，去重）
  timeView?: string;    // 时间维度标签（如「流日」）；仅非本命维度时出现
}

/**
 * 抽取判语命中回执。与 buildJudgmentReference 同一命中口径：
 * 未命中 / 未覆盖主题返回 null；命中则返回宫位、星名、可溯源段落 ID。
 * 传入 timeContext 时，回执附 timeView 标签，供前端小标显示「流日·破军」。
 */
export function extractJudgmentHit(chart: ZiweiChart, topic?: string, timeContext?: TimeContext): JudgmentHit | null {
  const t = topic as TopicKey;
  const hit = resolveHit(chart, topic, timeContext);
  if (!hit || !hit.stars.length) return null;

  const hitStars: string[] = [];
  const sources: string[] = [];
  for (const star of hit.stars) {
    const raw = STAR_JUDGMENTS[star]?.[t];
    if (!raw) continue;
    hitStars.push(star);
    for (const seg of parseSegments(raw)) {
      if (seg.name !== '经典出处') continue;
      for (const id of seg.text.matchAll(/(?:gsf|qj|qz|qs)-\d+-\d+|qz-[^，。、\s]+/g)) {
        if (!sources.includes(id[0])) sources.push(id[0]);
      }
    }
  }
  if (!hitStars.length) return null;
  const useTime = timeContext && timeContext.view !== 'mingpan';
  return {
    palace: hit.palaceName,
    stars: hitStars,
    sources: sources.slice(0, 4),
    ...(useTime ? { timeView: timeViewLabel(timeContext!.view) } : {}),
  };
}
