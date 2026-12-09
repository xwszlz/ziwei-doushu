/**
 * 五维命格雷达图计分 —— 事业 / 财运 / 感情 / 健康 / 性格。
 *
 * 计分完全基于命盘真实数据，不使用任何 AI 生成或随机数，规则可解释、可复算：
 *   维度 → 对应宫位（性格=命宫，事业=官禄宫，财运=财帛宫，感情=夫妻宫，健康=疾厄宫）
 *   每宫得分 = 主星亮度分 + 四化加成 − 煞星扣分 + 三方四正会星加成，裁剪到 0-100。
 *
 * 分值只是「星曜配置强弱的相对示意」，不是命运打分，不构成任何结论。
 * 这与 ouranic 站雷达图底部免责声明「六边形是按本盘星曜、四化与辅煞的相对强弱示意，
 * 不是打分」的口径一致。
 */
import type { ZiweiChart, Palace, Star, StarBrightness } from './types';

export type RadarDimension = 'career' | 'wealth' | 'love' | 'health' | 'personality';

export interface RadarItem {
  key: RadarDimension;
  label: string;
  /** 对应宫位名 */
  palace: string;
  /** 该宫主星名（用于图上标注，如「武曲·七杀」） */
  stars: string;
  /** 0-100 分 */
  score: number;
}

/**
 * 亮度 → 主星基础分。以 50 为中位（庙旺高、陷低），
 * 让最终分布集中在 30-80，避免整张雷达图缩成一团。
 */
const BRIGHT_SCORE: Record<StarBrightness, number> = {
  '庙': 72, '旺': 66, '得': 60, '利': 55,
  '平': 50, '不': 44, '闲': 40, '陷': 34, '地': 36,
};

const DIMENSIONS: { key: RadarDimension; label: string; palace: string }[] = [
  { key: 'career', label: '事业', palace: '官禄' },
  { key: 'wealth', label: '财运', palace: '财帛' },
  { key: 'love', label: '感情', palace: '夫妻' },
  { key: 'health', label: '健康', palace: '疾厄' },
  { key: 'personality', label: '性格', palace: '命宫' },
];

/** 宫名匹配：palace.name 可能是「官禄宫」或「官禄」 */
function matchPalace(chart: ZiweiChart, name: string): Palace | undefined {
  return chart.palaces.find(p => p.name === name || p.name === `${name}宫`);
}

/** 主星名（含借星） */
function majorStarNames(palace: Palace | undefined): string[] {
  if (!palace) return [];
  const names = palace.stars.filter(s => s.type === 'major').map(s => s.name);
  if (names.length) return names;
  // 空宫借对宫主星
  return palace.borrowedStars?.length ? palace.borrowedStars : [];
}

function starScore(star: Star): number {
  let score = star.brightnessRaw ? BRIGHT_SCORE[star.brightnessRaw] ?? 50 : 50;
  // 四化：禄+8 权+6 科+4 忌−6
  if (star.siHua === '禄') score += 8;
  else if (star.siHua === '权') score += 6;
  else if (star.siHua === '科') score += 4;
  else if (star.siHua === '忌') score -= 6;
  return score;
}

/** 三方四正：本宫 + 对宫 + 三合两宫 */
function sanFang(branch: number): number[] {
  return [branch, (branch + 6) % 12, (branch + 4) % 12, (branch + 8) % 12];
}

function scoreOne(chart: ZiweiChart, palace: Palace | undefined): { score: number; stars: string } {
  if (!palace) return { score: 50, stars: '—' };

  const majors = majorStarNames(palace);
  // 本宫主星分：取均值（多星同宫不走极端）
  const ownScores = palace.stars.filter(s => s.type === 'major').map(starScore);
  let total = ownScores.length
    ? ownScores.reduce((a, b) => a + b, 0) / ownScores.length
    : 42; // 空宫基准（借星后再补）

  // 煞星扣分（擎羊/陀罗/火星/铃星/地空/地劫等）
  const shaCount = palace.stars.filter(s => s.type === 'sha').length;
  total -= shaCount * 4;

  // 吉星加成（左辅右弼天魁天钺等）
  const luckyCount = palace.stars.filter(s => s.type === 'lucky').length;
  total += luckyCount * 3;

  // 三方四正主星加成：会到的主星越多，该宫力量越强
  const sfBranches = sanFang(palace.branch).filter(b => b !== palace.branch);
  let sfMajors = 0;
  for (const b of sfBranches) {
    const p = chart.palaces.find(x => x.branch === b);
    if (p) sfMajors += p.stars.filter(s => s.type === 'major').length;
  }
  total += Math.min(sfMajors, 8) * 1.5;

  // 空宫借星时按对宫主星补一部分
  if (!ownScores.length && palace.borrowedStars?.length) total += 8;

  const score = Math.max(0, Math.min(100, Math.round(total)));
  return { score, stars: majors.length ? majors.join('·') : (palace.borrowedStars?.join('·') || '空宫') };
}

/** 计算五维雷达数据 */
export function computeRadar(chart: ZiweiChart): RadarItem[] {
  return DIMENSIONS.map(dim => {
    const palace = matchPalace(chart, dim.palace);
    const { score, stars } = scoreOne(chart, palace);
    return { key: dim.key, label: dim.label, palace: dim.palace, stars, score };
  });
}

/** 给 AI 解读用的简述（纯文本，避免提示词里塞 JSON） */
export function radarToText(items: RadarItem[]): string {
  return items.map(i => `${i.label}（${i.palace}宫，${i.stars}）相对强弱 ${i.score}/100`).join('；');
}
