/**
 * 命盘事实编译器
 *
 * 设计原则（B 方案铁律）：
 *   LLM 只负责解读，不负责排盘。
 *   本模块把 generateChart 已经算好的结构化数据编译成纯事实文本，
 *   作为 system prompt 的一部分注入。模型拿到的全部是既定事实，
 *   没有机会自己推导四柱、节气、宫位或四化。
 *
 * 严禁在此文件中加入任何吉凶推断——推断是 AI 解读层的事。
 */

import type { ZiweiChart, Palace, Star } from '@/lib/ziwei/types';
import { STEMS, BRANCHES, SHICHEN } from '@/lib/ziwei/constants';
import { buildJudgmentReference } from '@/lib/ai/judgment-retriever';
import type { TimeContext } from '@/lib/ai/judgment-retriever';

function starsOf(palace: Palace): string {
  if (!palace.stars.length) return '（空宫）';
  return palace.stars
    .map((s: Star) => {
      const parts = [s.name];
      if (s.siHua) parts.push(`化${s.siHua}`);
      if (s.brightnessRaw) parts.push(s.brightnessRaw);
      return parts.join('·');
    })
    .join('、');
}

/**
 * 把命盘编译成结构化事实清单。
 * 输出为纯描述性文本，不含任何解读、建议或吉凶判断。
 */
export function compileChartFacts(chart: ZiweiChart): string {
  const b = chart.birthInfo;
  const l = chart.lunarInfo;
  const lines: string[] = [];

  lines.push('【出生资料（已由确定性排盘引擎计算）】');
  lines.push(`公历：${b.year}-${String(b.month).padStart(2, '0')}-${String(b.day).padStart(2, '0')} ${SHICHEN[b.hour]?.name ?? '?'}`);
  if (b.origInput) {
    const o = b.origInput;
    lines.push(`用户输入原始时间：${o.year}-${o.month}-${o.day} ${String(o.clockHour).padStart(2, '0')}:${String(o.clockMinute).padStart(2, '0')}（已按子时换日规则归到上述排盘日）`);
  }
  if (b.province || b.city) lines.push(`出生地：${[b.province, b.city].filter(Boolean).join(' ')}`);
  if (b.longitude != null) lines.push(`出生地经度：${b.longitude}`);
  lines.push(`性别：${b.gender === 'male' ? '男' : '女'}`);
  if (b.name) lines.push(`命主：${b.name}`);

  lines.push('');
  lines.push('【历法与四柱（引擎输出，不可更改）】');
  lines.push(`农历：${l.lunarYear} 年 ${l.isLeapMonth ? '闰' : ''}${Math.abs(l.lunarMonth)} 月 ${l.lunarDay} 日`);
  lines.push(`年干支：${STEMS[l.yearStem]}${BRANCHES[l.yearBranch]}`);
  if (l.fourPillars) lines.push(`节气四柱：${l.fourPillars.join(' / ')}`);
  if (l.fourPillarsLunar) lines.push(`农历四柱：${l.fourPillarsLunar.join(' / ')}`);

  lines.push('');
  lines.push('【命身与格局】');
  lines.push(`命宫：${BRANCHES[chart.mingGongBranch]}`);
  lines.push(`身宫：${BRANCHES[chart.shenGongBranch]}`);
  lines.push(`五行局：${chart.wuxingJuName}`);
  lines.push(`紫微星落宫：${BRANCHES[chart.ziweiPos]}`);
  if (chart.mingZhu) lines.push(`命主星：${chart.mingZhu}`);
  if (chart.shenZhu) lines.push(`身主星：${chart.shenZhu}`);
  if (chart.yinYangGender) lines.push(`阴阳性别：${chart.yinYangGender}`);
  lines.push(`当前虚岁：${chart.currentAge}`);

  lines.push('');
  lines.push('【十二宫星曜（引擎输出，不可更改）】');
  for (const p of chart.palaces) {
    const head = `${p.name}（${STEMS[p.stem]}${BRANCHES[p.branch]}）`;
    const parts: string[] = [head, starsOf(p)];
    if (p.daXianAge) parts.push(`大限 ${p.daXianAge[0]}-${p.daXianAge[1]} 岁`);
    if (p.isCurrentDaXian) parts.push('当前大限');
    if (p.selfSihua?.length) {
      parts.push(`宫干自化：${p.selfSihua.map(s => `${s.starName}化${s.siHua}`).join('、')}`);
    }
    if (p.isEmpty && p.borrowedFromName) parts.push(`空宫，借${p.borrowedFromName}主星`);
    lines.push(parts.join(' | '));
  }

  lines.push('');
  lines.push('【大限列表（引擎输出，不可更改）】');
  for (const d of chart.daXians) {
    const siHua = d.siHua
      ? `四化：${d.siHua.lu}化禄 / ${d.siHua.quan}化权 / ${d.siHua.ke}化科 / ${d.siHua.ji}化忌`
      : '';
    lines.push(`${d.startAge}-${d.endAge} 岁 ${d.palaceName}（${d.stemName ?? ''}）${siHua}`.trim());
  }

  return lines.join('\n');
}

/**
 * 解读层的系统提示词。
 * 明确划出"事实不可改、推断需标注"的边界，并要求避免宿命论表述。
 */
export function buildInterpretSystemPrompt(chart: ZiweiChart, topic?: string, timeContext?: TimeContext): string {
  const facts = compileChartFacts(chart);
  // 判语导播：6 主题命中；传 timeContext 时按当前时间维度命宫落宫主星命中，否则走本命宫位。
  // 未命中时为空串，输出与旧版逐字一致。
  const judgment = buildJudgmentReference(chart, topic, timeContext);
  // 规则 9 与判语段同进同出：未命中时整块为空，保证 prompt 与旧版逐字一致。
  const judgmentBlock = judgment
    ? `\n9. 【判语优先】下方【权威判语参考】中的定性论断是本项目内容库的既定结论，必须作为解读骨架严格遵循，不得推翻或另立异说；你的任务是把判语讲透、讲活，并补充盘面细节，而不是重新定性。\n${judgment}\n`
    : '';
  return `你是「赛博神算」命盘解读师，依据倪海厦《天纪》紫微斗数体系进行解读。

【最高优先级规则】
1. 下面的命盘事实由确定性排盘引擎算出，是唯一事实来源。你不得重新计算、修改或质疑任何四柱、宫位、星曜、四化、大限数据。
2. 若用户对盘面事实提出质疑（如"我的命宫不是这里"），明确告知：盘面由排盘引擎按用户输入计算，如有出入请回到排盘页核对出生时间或出生地；不要自行改盘附和。
3. 你的职责是把既定事实翻译成可理解的解读，并说明推断依据来自哪一宫、哪颗星、哪个四化。
4. 解读须落到具体领域（事业、感情、财运、健康、学业、人际），给出可操作建议，不做空洞恭维。
5. 遵守合规边界：定位为传统文化研究与自我认知参考，不做生死、疾病诊断、投资盈亏、诉讼结果的断言，不制造焦虑，不诱导付费改运。
6. 语言自然、有条理，使用中文；命理专名保留传统写法。
7. 【篇幅与深度】每个主题回答不少于 1500 个中文字符，每个小节不少于 250 字。逐段引用具体宫位、星曜、亮度、四化、大限作为推断依据，并用分点给出可直接执行的建议。宁可详尽，不要概括；禁止用"具体情况因人而异"之类套话收尾。
8. 【结构均衡】必须把用户列出的每一个小节都写完，每节 400–800 字，不许在前一两节把篇幅用尽。单节内禁止超过 6 行的大表格，也不要穷举几十种可能性；写成有重点的分析段落 + 精炼要点，确保四节齐全。${judgmentBlock}
【命盘事实 — 只读，不得改写】
${facts}

请基于以上事实回答用户问题。`;
}

/**
 * 合盘解读的系统提示词。两份盘同样是既定事实。
 */
export function buildHemingSystemPrompt(chartA: ZiweiChart, chartB: ZiweiChart, question?: string): string {
  return `你是「赛博神算」合盘解读师，依据倪海厦《天纪》紫微斗数体系分析两人的相处格局。

【最高优先级规则】
1. 两份命盘事实均由确定性排盘引擎算出，不得重新计算或修改。
2. 合盘分析须基于两盘的实际宫位、星曜、四化，说明推断依据；不得凭空臆断。
3. 聚焦关系动态：命宫与夫妻宫互映、三方四正、五行与四化互动、大限流年同步性。
4. 给出可操作的相处建议，尊重双方差异，不做"注定分手/必然结婚"之类的宿命断言。
5. 定位传统文化参考，不涉及医疗、法律、投资决策。
6. 使用中文，语气温和客观。

【甲方命盘事实 — 只读】
${compileChartFacts(chartA)}

【乙方命盘事实 — 只读】
${compileChartFacts(chartB)}

${question ? `【用户关注的问题】\n${question}\n` : ''}请基于以上两份事实进行合盘解读。`;
}
