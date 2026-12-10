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

/**
 * 生成判语参考段。
 * @param topic 解读主题；只有 TOPIC_PALACE 覆盖的 6 个主题会命中。
 * @returns 命中时返回可注入文本；其他主题 / 无命中时返回空串（调用方据此跳过注入）。
 */
export function buildJudgmentReference(chart: ZiweiChart, topic?: string): string {
  const palaceName = topic ? TOPIC_PALACE[topic] : undefined;
  if (!palaceName) return '';
  const t = topic as TopicKey;

  const stars = getPalaceJudgmentStars(chart, palaceName);
  if (!stars.length) return '';

  const blocks: string[] = [];
  for (const star of stars) {
    const raw = STAR_JUDGMENTS[star]?.[t];
    if (!raw) continue;
    const segs = parseSegments(raw);
    if (!segs.length) continue;
    const lines = segs.map(s => `· ${s.name}：${s.text}`).join('\n');
    blocks.push(`■ ${palaceName}主星「${star}」的既定判语\n${lines}`);
  }
  if (!blocks.length) return '';

  return [
    '【权威判语参考 — 源自本项目判语库，必须据此展开】',
    '以下判语由本项目内容库提供，素材源自《骨髓赋》《紫微斗数全集》《紫微斗数全书》真实段落，经典出处标注的段落 ID 可在古籍库溯源。',
    '解读时必须以这些判语为骨架，不得与之矛盾；可在此基础上润色、结合完整盘面补充细节，但不得凭空改判或另起炉灶。',
    '判语未覆盖之处，方可依据星性与宫位义理推演，并明确标注「据星性推演」。',
    '',
    ...blocks,
  ].join('\n');
}

/** 判语命中回执（供 API 响应头回传前端做「质量来源可见」标记） */
export interface JudgmentHit {
  palace: string;       // 命中宫位名
  stars: string[];      // 命中的主星名
  sources: string[];    // 出处段落 ID（最多 4 个，去重）
}

/**
 * 抽取判语命中回执。与 buildJudgmentReference 同一命中口径：
 * 未命中 / 未覆盖主题返回 null；命中则返回宫位、星名、可溯源段落 ID。
 */
export function extractJudgmentHit(chart: ZiweiChart, topic?: string): JudgmentHit | null {
  const palaceName = topic ? TOPIC_PALACE[topic] : undefined;
  if (!palaceName) return null;
  const t = topic as TopicKey;

  const stars = getPalaceJudgmentStars(chart, palaceName);
  if (!stars.length) return null;

  const hitStars: string[] = [];
  const sources: string[] = [];
  for (const star of stars) {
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
  return { palace: palaceName, stars: hitStars, sources: sources.slice(0, 4) };
}
