/**
 * 七级时间维度 —— 小限 / 流月 / 流日 / 流时 的宫位与四化锚点计算。
 *
 * 本命 / 大限 / 流年 三级已在 TimeNav.tsx 内实现，此模块只补后四级，
 * 全部为纯函数，不引入任何 UI 依赖，便于单测与实算校验。
 *
 * 安法口径（主流紫微斗数，有古籍与多家排盘站互相印证，2026-12-09 查证）：
 *   · 小限：〈安小限诀〉「寅午戌人起辰宫，申子辰人自戌宫，巳酉丑人起未宫，
 *     亥卯未人起丑宫」，虚岁 1 岁在起点宫，男顺行、女逆行，每年移一宫。
 *     方向只看性别，不看年干阴阳（明福命理引古诀原文「不论阴阳男俱顺数，
 *     不论阴阳女俱逆数」，与星书、6da、chinazwds 三家一致）。
 *   · 流月：太岁流月固定「寅宫起正月」，顺行一宫一月（小限流月要用斗君，
 *     本站采用太岁流月这一主流口径，与倪师天纪体系常用口径一致）。
 *   · 流日：流月命宫起「初一」，顺行一宫一日。
 *   · 流时：流日命宫起「子时」，顺行一宫一时辰。
 *
 * 四化口径：每一级都用该级命宫所在宫位的宫干起四化（与现有大限一致），
 * 而非该级天干。这是倪师体系「宫位动、星曜不动，四化随宫干走」的做法。
 *
 * ⚠️ 小限只表达「主观感受/内在运势」，流年才是「外在事件」，两者主客观不同，
 *    界面上必须标注，不可混为一谈。
 */
import type { ZiweiChart } from './types';
import { STEMS, BRANCHES, SI_HUA_TABLE } from './constants';

function yearStemIndex(year: number): number {
  return ((year - 4) % 10 + 10) % 10;
}

export type TimeView = 'mingpan' | 'daxian' | 'liunian' | 'xiaoxian' | 'liuyue' | 'liuri' | 'liushi';

export interface TimeAnchor {
  /** 该级「命宫」落在哪个地支宫（0-11） */
  palaceBranch: number;
  /** 用于起四化的天干索引（0-9） */
  stemIndex: number;
  stemName: string;
  /** 该级宫干四化映射：星名 → 禄/权/科/忌 */
  siHua: Record<string, string>;
  /** 界面短标签 */
  label: string;
  /** 界面箭头/说明 */
  hint: string;
}

/** 地支索引 → 小限起点宫（三合局） */
const XIAOXIAN_START: Record<number, number> = {
  // 寅午戌 → 辰
  2: 4, 6: 4, 10: 4,
  // 申子辰 → 戌
  8: 10, 0: 10, 4: 10,
  // 巳酉丑 → 未
  5: 7, 9: 7, 1: 7,
  // 亥卯未 → 丑
  11: 1, 3: 1, 7: 1,
};

/** 由宫位地支索引取该宫天干索引（从 chart.palaces 读） */
function palaceStem(chart: ZiweiChart, branch: number): number {
  const p = chart.palaces.find(x => x.branch === branch);
  return p ? p.stem : 0;
}

/** 宫干四化表（与 buildSiHuaOverlay 同口径，独立实现避免 UI 依赖） */
function siHuaByStem(stemIndex: number): Record<string, string> {
  const stars = SI_HUA_TABLE[stemIndex];
  if (!stars) return {};
  return { [stars[0]]: '禄', [stars[1]]: '权', [stars[2]]: '科', [stars[3]]: '忌' };
}

function makeAnchor(chart: ZiweiChart, branch: number, label: string, hint: string): TimeAnchor {
  const b = ((branch % 12) + 12) % 12;
  const stem = palaceStem(chart, b);
  return {
    palaceBranch: b,
    stemIndex: stem,
    stemName: STEMS[stem],
    siHua: siHuaByStem(stem),
    label,
    hint,
  };
}

/**
 * 小限宫位。
 * @param virtualAge 虚岁（流年农历年 − 出生农历年 + 1）
 */
export function xiaoXianBranch(chart: ZiweiChart, virtualAge: number): number {
  const start = XIAOXIAN_START[chart.lunarInfo.yearBranch];
  if (start === undefined) return chart.mingGongBranch;
  const step = ((virtualAge - 1) % 12 + 12) % 12;
  const dir = chart.birthInfo.gender === 'male' ? 1 : -1;
  return ((start + dir * step) % 12 + 12) % 12;
}

/** 流月宫位：寅宫(2)起正月，顺行。month 为农历月 1-12（闰月按本月对待） */
export function liuYueBranch(liunianBranch: number, lunarMonth: number): number {
  const m = Math.min(12, Math.max(1, lunarMonth));
  return ((2 + (m - 1)) % 12 + 12) % 12;
}

/** 流日宫位：流月宫起初一，顺行。lunarDay 为农历日 1-30 */
export function liuRiBranch(liuYuePalace: number, lunarDay: number): number {
  const d = Math.min(30, Math.max(1, lunarDay));
  return ((liuYuePalace + (d - 1)) % 12 + 12) % 12;
}

/** 流时宫位：流日宫起子时，顺行。hourBranch 为时辰支索引 0-11 */
export function liuShiBranch(liuRiPalace: number, hourBranch: number): number {
  const h = Math.min(11, Math.max(0, hourBranch));
  return ((liuRiPalace + h) % 12 + 12) % 12;
}

/**
 * 计算七级时间维度中「后四级」的锚点。
 * @param liunianYear 当前查看的流年（公历年，按农历年口径使用）
 * @param lunarMonth 该流年下的农历月 1-12
 * @param lunarDay 农历日 1-30
 * @param hourBranch 时辰支索引 0-11
 */
export function computeTimeAnchors(
  chart: ZiweiChart,
  liunianYear: number,
  lunarMonth: number,
  lunarDay: number,
  hourBranch: number,
): Record<'xiaoxian' | 'liuyue' | 'liuri' | 'liushi', TimeAnchor> {
  const liunianBranch = ((liunianYear - 4) % 12 + 12) % 12;
  const virtualAge = liunianYear - chart.lunarInfo.lunarYear + 1;

  const xb = xiaoXianBranch(chart, virtualAge);
  const yb = liuYueBranch(liunianBranch, lunarMonth);
  const rb = liuRiBranch(yb, lunarDay);
  const sb = liuShiBranch(rb, hourBranch);

  return {
    xiaoxian: makeAnchor(chart, xb, `小限 ${BRANCHES[xb]}`, '主观感受 · 男顺女逆'),
    liuyue: makeAnchor(chart, yb, `流月 ${BRANCHES[yb]}`, `农历${lunarMonth}月 · 寅起正月`),
    liuri: makeAnchor(chart, rb, `流日 ${BRANCHES[rb]}`, `农历${lunarDay}日 · 月初一起`),
    liushi: makeAnchor(chart, sb, `流时 ${BRANCHES[sb]}`, `${BRANCHES[hourBranch]}时 · 子时起`),
  };
}

/** 供 ChartBoard 取任意一级的宫位锚点（本命/大限/流年也在内） */
export function anchorBranchForView(
  chart: ZiweiChart,
  view: TimeView,
  liunianYear: number,
  lunarMonth: number,
  lunarDay: number,
  hourBranch: number,
): number {
  switch (view) {
    case 'mingpan': return chart.mingGongBranch;
    case 'daxian': {
      const dx = chart.daXians[chart.currentDaXianIndex];
      return dx ? dx.palaceBranch : chart.mingGongBranch;
    }
    case 'liunian': return ((liunianYear - 4) % 12 + 12) % 12;
    case 'xiaoxian': {
      const virtualAge = liunianYear - chart.lunarInfo.lunarYear + 1;
      return xiaoXianBranch(chart, virtualAge);
    }
    case 'liuyue': {
      const lb = ((liunianYear - 4) % 12 + 12) % 12;
      return liuYueBranch(lb, lunarMonth);
    }
    case 'liuri': {
      const lb = ((liunianYear - 4) % 12 + 12) % 12;
      return liuRiBranch(liuYueBranch(lb, lunarMonth), lunarDay);
    }
    case 'liushi': {
      const lb = ((liunianYear - 4) % 12 + 12) % 12;
      return liuShiBranch(liuRiBranch(liuYueBranch(lb, lunarMonth), lunarDay), hourBranch);
    }
  }
}

export { yearStemIndex, makeAnchor };
