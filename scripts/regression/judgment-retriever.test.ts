/**
 * 判语导播回归测试（全 6 主题）。
 *
 * 断言：
 *  1. 每个主题命中「对应宫」的主星判语（感情=夫妻、事业=官禄、财运=财帛、健康=疾厄），
 *     用该盘各宫真实主星名交叉验证，杜绝文不对题。
 *  2. 空宫按借星命中（疾厄宫空→借太阳/太阴）。
 *  3. 未覆盖主题 / 未传 topic：注入为空串，零污染、零回归。
 *  4. 判语正文与出处 ID 原样保留（可溯源）。
 */
import { generateChart } from '../../lib/ziwei/algorithm';
import type { BirthInfo } from '../../lib/ziwei/types';
import {
  buildJudgmentReference,
  getPalaceJudgmentStars,
  getMingGongJudgmentStars,
  extractJudgmentHit,
} from '../../lib/ai/judgment-retriever';
import { buildInterpretSystemPrompt } from '../../lib/ai/chart-facts';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) { passed++; console.log(`✓ ${name}`); }
  else { failed++; console.log(`✗ ${name}${detail ? ` — ${detail}` : ''}`); }
}

const birth: BirthInfo = {
  year: 1990, month: 6, day: 15, hour: 6, gender: 'male',
  name: '测试',
};
const chart = generateChart(birth);

const palaceStars = (n: string) => getPalaceJudgmentStars(chart, n);
console.log('命宫:', palaceStars('命宫').join('、'));
console.log('夫妻:', palaceStars('夫妻').join('、'));
console.log('官禄:', palaceStars('官禄').join('、'));
console.log('财帛:', palaceStars('财帛').join('、'));
console.log('疾厄:', palaceStars('疾厄').join('、'));

// 主题 → 宫位 → 该宫真实主星（交叉验证命中正确宫，而非只验证"有内容"）
const cases: { topic: string; palace: string; label: string }[] = [
  { topic: 'overview', palace: '命宫', label: '命格' },
  { topic: 'personality', palace: '命宫', label: '性格' },
  { topic: 'love', palace: '夫妻', label: '感情' },
  { topic: 'career', palace: '官禄', label: '事业' },
  { topic: 'wealth', palace: '财帛', label: '财运' },
  { topic: 'health', palace: '疾厄', label: '健康' },
];

for (const { topic, palace, label } of cases) {
  const ref = buildJudgmentReference(chart, topic);
  const stars = palaceStars(palace);
  if (!stars.length) {
    check(`${label}(${topic}) 前置：${palace}有可命中主星`, false, '该盘此宫无覆盖星');
    continue;
  }
  const header = `■ ${palace}主星`;
  check(`${label}(${topic}) 注入判语段且标注${palace}`, ref.includes('【权威判语参考') && ref.includes(header));
  // 命中星必须是该宫主星，且不能混入命宫主星（除非恰好同星）
  for (const s of stars) {
    check(`${label}(${topic}) 命中${palace}主星「${s}」`, ref.includes(`「${s}」`));
  }
  check(`${label}(${topic}) 含四段正文`, ['一句话定调', '核心论断', '命盘依据', '经典出处'].every(k => ref.includes(k)));
  check(`${label}(${topic}) 出处ID原样保留`, /gsf-\d|qj-\d|qz-|据星性推演/.test(ref));
}

// 交叉验证：感情读夫妻宫(破军)，不应读命宫(武曲/天府)
const loveRef = buildJudgmentReference(chart, 'love');
const mingStars = getMingGongJudgmentStars(chart);
const mingOnly = mingStars.filter(s => !palaceStars('夫妻').includes(s));
if (mingOnly.length) {
  check('感情不混入命宫专属主星', !mingOnly.some(s => loveRef.includes(`「${s}」`)), `命宫专属:${mingOnly.join('、')}`);
}

// 空宫借星：疾厄宫空，仍应命中借星
const ji = chart.palaces.find(p => p.name === '疾厄');
check('疾厄为空宫（前置）', !!ji?.isEmpty || (ji?.stars ?? []).filter(s => s.type === 'major').length === 0);
check('疾厄借星命中健康判语', buildJudgmentReference(chart, 'health').includes('【权威判语参考'));

// 未覆盖主题 / 未传 topic：零污染、零回归
for (const t of ['family', 'children', 'move', 'friends', 'home', 'spirit', 'parents', 'timeview', 'sihua']) {
  check(`未覆盖主题 ${t} 注入为空`, buildJudgmentReference(chart, t) === '');
}
const noTopic = buildInterpretSystemPrompt(chart);
check('未传 topic 不注入判语段', !noTopic.includes('【权威判语参考') && !noTopic.includes('【判语优先】'));
check('命盘事实仍完整注入', noTopic.includes('【命盘事实') && noTopic.includes('【十二宫星曜'));

// prompt 骨架规则随判语注入
check('prompt 含判语骨架规则', buildInterpretSystemPrompt(chart, 'career').includes('【判语优先】'));

// 命中回执（供前端「判语导播」标记）：命中主题返回宫位/星名/出处，未命中返回 null
const hitLove = extractJudgmentHit(chart, 'love');
check('回执 love 命中夫妻宫', !!hitLove && hitLove.palace === '夫妻');
check('回执 love 星名=破军', !!hitLove && hitLove.stars.includes('破军'));
check('回执 love 含可溯源出处ID', !!hitLove && hitLove.sources.some(s => /gsf-|qj-|qz-|qs-/.test(s)));
check('回执未覆盖主题为 null', extractJudgmentHit(chart, 'family') === null);
check('回执未传 topic 为 null', extractJudgmentHit(chart) === null);
const hitHealth = extractJudgmentHit(chart, 'health');
check('回执 health 空宫借星命中', !!hitHealth && hitHealth.stars.includes('太阳'));

console.log(`\n通过 ${passed} / 失败 ${failed}`);
if (failed) process.exit(1);
