/**
 * lib/ai/judgment-retriever —— 判语导播检索层（命宫总览样板）
 *
 * 作用：把判语库 STAR_JUDGMENTS 的真实判语，按「命宫主星 × 主题」命中后，
 *       整理成可注入解读 system prompt 的【权威判语参考】段。
 *
 * 设计底线（与用户约定）：
 *  1. 样板范围仅限 overview / personality 两个主题；其余主题一律返回空串，
 *     调用方行为完全不变（安全降级，零污染）。
 *  2. 判语正文不改写、不摘要、不扩写——只做展示层切段；出处 ID 原样保留可溯源。
 *  3. 未命中的星（判语库无该星/该主题）不硬凑，跳过即可。
 *  4. 不改动 STAR_JUDGMENTS、db-analysis.ts、knowledge.ts 任何既有导出契约。
 */

import type { ZiweiChart } from '@/lib/ziwei/types';
import { STAR_JUDGMENTS } from '@/lib/ziwei/star-db-content';
import type { TopicKey } from '@/lib/ziwei/db-analysis';

/** 样板覆盖的主题——只在这两个主题注入判语 */
const SAMPLE_TOPICS: readonly TopicKey[] = ['overview', 'personality'];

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
 * 取命宫主星名（含空宫借星）。只返回判语库里有内容的星名。
 * 命宫以 isMingGong 标记为准，回退到 mingGongBranch 匹配。
 */
export function getMingGongJudgmentStars(chart: ZiweiChart): string[] {
  const palace =
    chart.palaces?.find(p => p.isMingGong) ??
    chart.palaces?.find(p => p.branch === chart.mingGongBranch);
  if (!palace) return [];

  const names = new Set<string>();
  for (const s of palace.stars ?? []) {
    if (s.type === 'major') names.add(s.name);
  }
  // 空宫借星：借对宫主星，同样纳入命中
  for (const n of palace.borrowedStars ?? []) names.add(n);

  return [...names].filter(n => !!STAR_JUDGMENTS[n]);
}

/**
 * 生成判语参考段。
 * @returns 命中时返回可注入文本；非样板主题 / 无命中时返回空串（调用方据此跳过注入）。
 */
export function buildJudgmentReference(chart: ZiweiChart, topic?: string): string {
  if (!topic || !SAMPLE_TOPICS.includes(topic as TopicKey)) return '';
  const t = topic as TopicKey;

  const stars = getMingGongJudgmentStars(chart);
  if (!stars.length) return '';

  const blocks: string[] = [];
  for (const star of stars) {
    const raw = STAR_JUDGMENTS[star]?.[t];
    if (!raw) continue;
    const segs = parseSegments(raw);
    if (!segs.length) continue;
    const lines = segs.map(s => `· ${s.name}：${s.text}`).join('\n');
    blocks.push(`■ 命宫主星「${star}」的既定判语\n${lines}`);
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
