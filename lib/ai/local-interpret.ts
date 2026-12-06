/**
 * 离线解读模式（无需 API Key）
 *
 * 定位：演示与验收用途——让"点击出报告"在没有配置模型 Key 时也能跑通。
 * 严格守铁律：只读取 generateChart 算好的盘面事实，按星曜关键词做结构化叙述，
 * 不重新排盘、不推算任何宫位四化。接上真实模型后此模式自动让位。
 */

import type { ZiweiChart, Palace, Star } from '@/lib/ziwei/types';
import { STEMS, BRANCHES, SHICHEN, STAR_DESCRIPTIONS } from '@/lib/ziwei/constants';

function majorStars(p: Palace): Star[] {
  return p.stars.filter(s => s.type === 'major');
}

function starLine(p: Palace | undefined, label: string): string {
  if (!p) return '';
  const majors = majorStars(p);
  if (!majors.length) return `- ${label}：空宫，借对宫星曜，重心落在对宫所主的领域。`;
  const details = majors.map(s => {
    const d = STAR_DESCRIPTIONS[s.name];
    const kw = d ? `（${d.keywords}）` : '';
    const hua = s.siHua ? `，本宫${s.name}化${s.siHua}` : '';
    return `${s.name}${kw}${hua}`;
  }).join('、');
  return `- ${label}（${STEMS[p.stem]}${BRANCHES[p.branch]}）：${details}。`;
}

function findPalace(chart: ZiweiChart, name: string): Palace | undefined {
  return chart.palaces.find(p => p.name === name);
}

/** 依据问题关键词，挑出最相关的宫位重点叙述 */
function focusPalaces(question: string): string[] {
  const q = question.toLowerCase();
  const rules: Array<[RegExp, string[]]> = [
    [/感情|婚姻|恋爱|伴侣|桃花|姻缘/, ['夫妻宫', '命宫', '迁移宫']],
    [/事业|工作|职业|创业|升职|职场/, ['官禄宫', '命宫', '财帛宫']],
    [/财|钱|收入|投资|生意/, ['财帛宫', '官禄宫', '命宫']],
    [/健康|身体|疾病|养生/, ['疾厄宫', '命宫']],
    [/学业|读书|考试|学习/, ['官禄宫', '命宫', '父母宫']],
    [/家庭|父母|子女|兄弟|人际/, ['父母宫', '子女宫', '兄弟宫', '交友宫']],
    [/大限|流年|今年|运势|这几年/, ['命宫', '官禄宫', '财帛宫']],
  ];
  for (const [re, names] of rules) if (re.test(q)) return names;
  return ['命宫', '官禄宫', '财帛宫', '夫妻宫'];
}

/**
 * 生成离线解读文本。传入的 question 只用于挑选叙述重点，
 * 绝不参与盘面计算。
 */
export function generateLocalInterpretation(chart: ZiweiChart, question: string): string {
  const b = chart.birthInfo;
  const l = chart.lunarInfo;
  const pillars = l.fourPillars?.join(' / ') ?? '（本盘未含节气四柱）';

  const out: string[] = [];
  out.push('【离线演示解读 · 基于已排定的命盘事实】');
  out.push('');
  out.push(`盘面：${b.year} 年 ${b.month} 月 ${b.day} 日 ${SHICHEN[b.hour]?.name ?? '?'}，${b.gender === 'male' ? '男' : '女'}命；节气四柱 ${pillars}。`);
  out.push(`命宫在${BRANCHES[chart.mingGongBranch]}，身宫在${BRANCHES[chart.shenGongBranch]}，${chart.wuxingJuName}，紫微在${BRANCHES[chart.ziweiPos]}。`);
  out.push('');

  out.push('一、命格底色');
  const ming = findPalace(chart, '命宫');
  const shen = findPalace(chart, '身宫');
  out.push(starLine(ming, '命宫') || '- 命宫信息不足。');
  out.push(starLine(shen, '身宫'));
  if (chart.mingZhu) out.push(`- 命主星：${chart.mingZhu}；身主星：${chart.shenZhu ?? '—'}。`);
  out.push('- 说明：命宫主星描述取自倪海厦体系星曜关键词，实际强弱须结合亮度与四化综合判断。');
  out.push('');

  out.push('二、针对你的问题');
  out.push(`问题：「${question.slice(0, 120)}」`);
  const focus = focusPalaces(question);
  for (const name of focus) {
    const p = findPalace(chart, name);
    if (!p) continue;
    out.push(starLine(p, name));
    const siHuaAll = p.stars.filter(s => s.siHua).map(s => `${s.name}化${s.siHua}`);
    if (siHuaAll.length) out.push(`  - 该宫四化：${siHuaAll.join('、')}（四化是该宫事情变化的抓手）。`);
    if (p.selfSihua?.length) {
      out.push(`  - 宫干自化：${p.selfSihua.map(s => `${s.starName}化${s.siHua}`).join('、')}。`);
    }
  }
  out.push('');

  out.push('三、当前大限');
  const idx = chart.currentDaXianIndex;
  const d = chart.daXians?.[idx];
  if (d) {
    out.push(`- ${d.startAge}-${d.endAge} 岁行${d.palaceName}大限（${d.stemName ?? ''}）。`);
    if (d.siHua) {
      out.push(`- 本大限四化：${d.siHua.lu}化禄、${d.siHua.quan}化权、${d.siHua.ke}化科、${d.siHua.ji}化忌。`);
      out.push('- 解读抓手：化禄看机会与资源从哪里来，化忌看需要留意和修通的环节。');
    }
    const dp = findPalace(chart, d.palaceName);
    if (dp) out.push(starLine(dp, '大限命宫'));
  } else {
    out.push('- 本盘未含大限数据。');
  }
  out.push('');

  out.push('四、可操作建议');
  out.push('1. 先确认盘面准确：出生时间（尤其真太阳时）与出生地是排盘根基，有疑问请回排盘页核对。');
  out.push('2. 看问题落宫：上面列出的宫位就是这件事的主场，优先关注该宫的星曜与四化。');
  out.push('3. 看大限节奏：大限是十年背景，流年当年触发；先顺大限之势，再看流年应期。');
  out.push('4. 本解读为传统文化研究与自我认知参考，不构成医疗、法律、投资决策依据。');
  out.push('');
  out.push('—— 以上为离线模板解读。配置服务端 API Key（AI_PROVIDER=bailian 等）后，此处将由大模型给出更深入的个性化解读。');

  return out.join('\n');
}

/** 合盘的离线演示解读 */
export function generateLocalHeming(chartA: ZiweiChart, chartB: ZiweiChart, question?: string): string {
  const nameA = chartA.birthInfo.name || '甲方';
  const nameB = chartB.birthInfo.name || '乙方';
  const out: string[] = [];
  out.push('【离线演示合盘 · 基于双方已排定的命盘事实】');
  out.push('');
  out.push(`${nameA}：命宫在${BRANCHES[chartA.mingGongBranch]}，${chartA.wuxingJuName}，当前虚岁 ${chartA.currentAge}。`);
  out.push(`${nameB}：命宫在${BRANCHES[chartB.mingGongBranch]}，${chartB.wuxingJuName}，当前虚岁 ${chartB.currentAge}。`);
  out.push('');
  out.push('一、双方命格底色');
  out.push(starLine(findPalace(chartA, '命宫'), `${nameA}命宫`));
  out.push(starLine(findPalace(chartB, '命宫'), `${nameB}命宫`));
  out.push('');
  out.push('二、感情与相处');
  out.push(starLine(findPalace(chartA, '夫妻宫'), `${nameA}夫妻宫`));
  out.push(starLine(findPalace(chartB, '夫妻宫'), `${nameB}夫妻宫`));
  out.push('');
  out.push('三、彼此落宫互映');
  const bMingBranch = chartB.mingGongBranch;
  const aSeesB = chartA.palaces.find(p => p.branch === bMingBranch);
  const aMingBranch = chartA.mingGongBranch;
  const bSeesA = chartB.palaces.find(p => p.branch === aMingBranch);
  if (aSeesB) out.push(`- ${nameB}的命宫地支落在${nameA}盘的第${aSeesB.name}位，相处中${nameA}容易以该宫的方式看待${nameB}。`);
  if (bSeesA) out.push(`- ${nameA}的命宫地支落在${nameB}盘的第${bSeesA.name}位，相处中${nameB}容易以该宫的方式看待${nameA}。`);
  out.push('');
  if (question) out.push(`关注问题：「${question.slice(0, 200)}」`);
  out.push('四、相处建议');
  out.push('1. 命理合盘看的是相处模式与节奏，不是成败定数；重点在理解差异。');
  out.push('2. 双方夫妻宫与命宫的星曜组合，是沟通方式的抓手。');
  out.push('3. 本解读为传统文化参考，不构成情感、法律或医疗决策依据。');
  out.push('');
  out.push('—— 以上为离线模板解读。配置服务端 API Key 后，此处将由大模型给出更深入的合盘分析。');
  return out.join('\n');
}
