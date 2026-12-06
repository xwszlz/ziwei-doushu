/**
 * 离线解读模式（无需 API Key）
 *
 * 定位：当远端模型不可用时的兜底——让"一键出报告"在任何情况下都能产出
 * 六章齐全、每章有实质内容的解读，绝不留空、绝不把提示词回显成正文。
 *
 * 铁律：
 *  1. 只读取 generateChart 算好的盘面事实，按星曜关键词做结构化叙述，不重新排盘。
 *  2. question 只用于挑选叙述重点，绝不出现在输出正文里（旧版把提示词截断塞进
 *     正文，导致报告出现 "**【」残片和假标题，这是必须避免的回归）。
 *  3. 支持传入 topic（overview/personality/career/wealth/love/health），
 *     同一份盘面按主题生成不同的重点与建议。
 */

import type { ZiweiChart, Palace, Star } from '@/lib/ziwei/types';
import { STEMS, BRANCHES, SHICHEN, STAR_DESCRIPTIONS } from '@/lib/ziwei/constants';

function majorStars(p: Palace | undefined): Star[] {
  return p ? p.stars.filter(s => s.type === 'major') : [];
}

/** 主星一行：名字 + 关键词 + 亮度 + 四化 */
function starPhrase(s: Star): string {
  const d = STAR_DESCRIPTIONS[s.name];
  const kw = d ? `（${d.keywords}·${d.nature}）` : '';
  const bright = s.brightnessRaw ? `，${s.brightnessRaw}` : '';
  const hua = s.siHua ? `，化${s.siHua}` : '';
  return `${s.name}${kw}${bright}${hua}`;
}

/** 某宫的主星摘要句（正文用） */
function palaceLine(chart: ZiweiChart, name: string, lead: string): string {
  const p = chart.palaces.find(x => x.name === name);
  if (!p) return '';
  const majors = majorStars(p);
  const ganZhi = `${STEMS[p.stem]}${BRANCHES[p.branch]}`;
  if (!majors.length) {
    const borrowed = p.borrowedFromName ? `，借${p.borrowedFromName}主星` : '';
    return `- **${lead}**（${ganZhi}）：本宫无主星${borrowed}，焦点落在对宫与三方四正的星曜组合上。`;
  }
  return `- **${lead}**（${ganZhi}）：${majors.map(starPhrase).join('、')}。`;
}

/** 三方四正：本宫 + 财帛 + 官禄 + 迁移 */
function trineLines(chart: ZiweiChart, center: string): string[] {
  const map: Record<string, string[]> = {
    '命宫': ['命宫', '财帛宫', '官禄宫', '迁移宫'],
    '官禄宫': ['官禄宫', '财帛宫', '命宫', '迁移宫'],
    '财帛宫': ['财帛宫', '官禄宫', '命宫', '田宅宫'],
    '夫妻宫': ['夫妻宫', '命宫', '迁移宫', '官禄宫'],
    '疾厄宫': ['疾厄宫', '命宫', '财帛宫', '官禄宫'],
  };
  const names = map[center] ?? ['命宫', '财帛宫', '官禄宫', '迁移宫'];
  return names.map(n => palaceLine(chart, n, n)).filter(Boolean);
}

/** 当前大限一段 */
function daXianBlock(chart: ZiweiChart): string[] {
  const d = chart.daXians?.[chart.currentDaXianIndex];
  if (!d) return ['- 本盘未含大限数据。'];
  const out: string[] = [];
  out.push(`- 当前行 **${d.startAge}–${d.endAge} 岁 ${d.palaceName}大限**（${d.stemName ?? ''}）。`);
  if (d.siHua) {
    out.push(`- 本限四化：**${d.siHua.lu}化禄 / ${d.siHua.quan}化权 / ${d.siHua.ke}化科 / ${d.siHua.ji}化忌**。化禄看资源来处，化忌看需要修通的环节。`);
  }
  const dp = chart.palaces.find(p => p.name === d.palaceName);
  if (dp) {
    const majors = majorStars(dp);
    if (majors.length) out.push(`- 大限命宫主星：${majors.map(starPhrase).join('、')}。`);
  }
  return out;
}

function header(chart: ZiweiChart): string[] {
  const b = chart.birthInfo;
  const pillars = chart.lunarInfo.fourPillars?.join(' / ') ?? '—';
  return [
    `**【盘面概览】**`,
    `${b.year} 年 ${b.month} 月 ${b.day} 日 ${SHICHEN[b.hour]?.name ?? '?'}，${b.gender === 'male' ? '男' : '女'}命；节气四柱 ${pillars}。`,
    `命宫在${BRANCHES[chart.mingGongBranch]}，身宫在${BRANCHES[chart.shenGongBranch]}，${chart.wuxingJuName}，紫微在${BRANCHES[chart.ziweiPos]}；当前虚岁 ${chart.currentAge}。`,
    '',
  ];
}

const DISCLAIMER = [
  '',
  '---',
  '> 说明：本章为离线事实梳理——基于排盘引擎已确定的星曜、四化与大限，按倪海厦《天纪》体系的星曜关键词整理，供自我认知参考，不构成宿命断言或医疗、法律、投资决策依据。配置服务端模型 Key 后可获得更深入的个性化解读。',
];

/**
 * 依据主题生成离线解读。
 * @param chart 已排定的命盘
 * @param question 仅用于挑选叙述重点；不进入正文
 * @param topic 主题 key，决定生成哪一章的结构
 */
export function generateLocalInterpretation(
  chart: ZiweiChart,
  question: string,
  topic?: string,
): string {
  const ming = chart.palaces.find(p => p.name === '命宫');
  const mingMajors = majorStars(ming);
  const mingDesc = mingMajors.length
    ? mingMajors.map(s => `${s.name}${STAR_DESCRIPTIONS[s.name] ? `（${STAR_DESCRIPTIONS[s.name].keywords}）` : ''}`).join('、')
    : '命宫无主星，借对宫星曜';

  const out: string[] = header(chart);

  switch (topic) {
    case 'personality':
      out.push(`**【命宫主星与性格底色】**`);
      out.push(`命宫坐${ming ? BRANCHES[ming.branch] : '—'}，主星 ${mingDesc}。此为本命性格的核心底色，决定待人接物的基本气质。`);
      out.push(...trineLines(chart, '命宫'));
      out.push('');
      out.push(`**【三方四正的性格叠加】**`);
      out.push('财、官、迁三宫的星曜，为性格补上"做事方式、对外形象、资源态度"三个侧面：');
      out.push(...trineLines(chart, '官禄宫').filter(l => !l.includes('命宫')));
      out.push('');
      out.push(`**【优势与人生课题】**`);
      out.push('- 优势：以命宫主星的关键词为长板，顺其特质发挥最能省力。');
      out.push('- 课题：留意命宫主星" nature"偏凶或落陷时对应的情绪与关系盲点，通过三宫的吉星补足。');
      out.push(...daXianBlock(chart));
      break;

    case 'career':
      out.push(`**【事业格局】**`);
      out.push(`以官禄宫为核心，结合命宫与主星 ${mingDesc}，判断宜任职或宜创业的整体倾向。`);
      out.push(...trineLines(chart, '官禄宫'));
      out.push('');
      out.push(`**【官禄宫与财帛宫联动】**`);
      out.push('事业看官禄，回报看财帛，两宫星曜共同决定财路与事业节奏：');
      out.push(...trineLines(chart, '财帛宫'));
      out.push('');
      out.push(`**【当前大限事业走向】**`);
      out.push(...daXianBlock(chart));
      out.push('');
      out.push(`**【可操作建议】**`);
      out.push('1. 依官禄宫主星特性选择岗位性质（管理/专业/技术/业务）。');
      out.push('2. 参考大限四化的化禄方向找资源、化忌方向做风险预案。');
      break;

    case 'wealth':
      out.push(`**【财运格局】**`);
      out.push(`以财帛宫为主、田宅宫为库，判断主动财或被动财的模式。`);
      out.push(...trineLines(chart, '财帛宫'));
      out.push('');
      out.push(`**【田宅宫（财库）】**`);
      out.push(...palaceLine(chart, '田宅宫', '田宅宫').split('\n'));
      out.push('- 田宅宫看积蓄与不动产倾向，星曜稳定者宜长期积累，变动者宜分批配置。');
      out.push('');
      out.push(`**【当前大限财运】**`);
      out.push(...daXianBlock(chart));
      out.push('');
      out.push(`**【理财建议】**`);
      out.push('1. 财帛宫主星偏保守者重在稳守，偏开创者可适度进取但需设止损。');
      out.push('2. 化忌所落之宫，是财务上最需要谨慎核验的环节。');
      break;

    case 'love':
      out.push(`**【感情格局】**`);
      out.push(`以夫妻宫为核心，参照命宫 ${mingDesc}，定性感情模式。`);
      out.push(...trineLines(chart, '夫妻宫'));
      out.push('');
      out.push(`**【夫妻宫与三方联动】**`);
      out.push('命宫（自我）与迁移宫（外在互动）共同影响亲密关系的相处方式：');
      out.push(...palaceLine(chart, '命宫', '命宫').split('\n'));
      out.push(...palaceLine(chart, '迁移宫', '迁移宫').split('\n'));
      out.push('');
      out.push(`**【当前大限感情运】**`);
      out.push(...daXianBlock(chart));
      out.push('');
      out.push(`**【实际建议】**`);
      out.push('1. 夫妻宫主星偏桃花或多变者，重在沟通与边界；稳定者重在经营深度。');
      out.push('2. 大限走夫妻宫时，是关系推进或调整的关键十年。');
      break;

    case 'health':
      out.push(`**【疾厄宫主星】**`);
      out.push('疾厄宫显示先天体质倾向与需留意的脏腑方向：');
      out.push(...palaceLine(chart, '疾厄宫', '疾厄宫').split('\n'));
      out.push('');
      out.push(`**【主要风险提示】**`);
      out.push(...trineLines(chart, '疾厄宫'));
      out.push('- 结合子午流注与五行属性：星曜五行偏火者留意心火与睡眠，偏木者留意肝胆与情绪，偏土者留意脾胃，偏金者留意呼吸与皮肤，偏水者留意肾与泌尿。');
      out.push('');
      out.push(`**【大限健康走势】**`);
      out.push(...daXianBlock(chart));
      out.push('');
      out.push(`**【预防建议】**`);
      out.push('1. 依上述脏腑方向做定期体检与作息管理。');
      out.push('2. 本章为传统文化参考，不作疾病诊断；身体不适请以正规医疗为准。');
      break;

    case 'overview':
    default:
      out.push(`**【命格定性】**`);
      out.push(`命宫主星 ${mingDesc}，构成本盘的核心气质；${ming?.stars.some(s => s.siHua) ? '命宫带四化，人生课题较为聚焦。' : '格局以主星组合为根基。'}`);
      out.push('');
      out.push(`**【主星解读】**`);
      out.push(...palaceLine(chart, '命宫', '命宫').split('\n'));
      out.push(...palaceLine(chart, '身宫', '身宫').split('\n'));
      if (chart.mingZhu) out.push(`- 命主星：**${chart.mingZhu}**；身主星：**${chart.shenZhu ?? '—'}**。`);
      out.push('');
      out.push(`**【三方四正】**`);
      out.push('财、官、迁三宫与命宫联动，构成整体格局：');
      out.push(...trineLines(chart, '命宫'));
      out.push('');
      out.push(`**【当前大限】**`);
      out.push(...daXianBlock(chart));
      out.push('');
      out.push(`**【优势与注意】**`);
      out.push('- 优势：顺命宫主星关键词所长，是本盘最省力的发展方向。');
      out.push('- 注意：化忌所落之宫与偏凶主星处，是需要长期修通的功课。');
      break;
  }

  out.push(...DISCLAIMER);
  return out.join('\n');
}

/** 合盘的离线解读（不回显提示词） */
export function generateLocalHeming(chartA: ZiweiChart, chartB: ZiweiChart, question?: string): string {
  const nameA = chartA.birthInfo.name || '甲方';
  const nameB = chartB.birthInfo.name || '乙方';
  const out: string[] = [];
  out.push('**【双方命格底色】**');
  out.push(...palaceLine(chartA, '命宫', `${nameA}命宫`).split('\n'));
  out.push(...palaceLine(chartB, '命宫', `${nameB}命宫`).split('\n'));
  out.push('');
  out.push('**【感情与相处】**');
  out.push(...palaceLine(chartA, '夫妻宫', `${nameA}夫妻宫`).split('\n'));
  out.push(...palaceLine(chartB, '夫妻宫', `${nameB}夫妻宫`).split('\n'));
  out.push('');
  out.push('**【彼此落宫互映】**');
  const bMingBranch = chartB.mingGongBranch;
  const aSeesB = chartA.palaces.find(p => p.branch === bMingBranch);
  const aMingBranch = chartA.mingGongBranch;
  const bSeesA = chartB.palaces.find(p => p.branch === aMingBranch);
  if (aSeesB) out.push(`- ${nameB}的命宫地支落在${nameA}盘的「${aSeesB.name}」，相处中${nameA}容易以该宫的方式看待${nameB}。`);
  if (bSeesA) out.push(`- ${nameA}的命宫地支落在${nameB}盘的「${bSeesA.name}」，相处中${nameB}容易以该宫的方式看待${nameA}。`);
  out.push('');
  out.push('**【相处建议】**');
  out.push('1. 命理合盘看的是相处模式与节奏，不是成败定数；重点在理解差异。');
  out.push('2. 双方夫妻宫与命宫的星曜组合，是沟通方式的抓手。');
  out.push(...DISCLAIMER);
  return out.join('\n');
}
