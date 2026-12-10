/**
 * 判语导播（命宫总览样板）回归测试。
 *
 * 断言：
 *  1. overview / personality 主题：命中命宫主星判语时注入【权威判语参考】段
 *  2. 非样板主题（love/career/wealth/health）：不注入，返回空串（零污染）
 *  3. 未传 topic：不注入，buildInterpretSystemPrompt 与旧版逐字一致
 *  4. 出处段落 ID 原样保留（可溯源），判语正文不被改写
 */
import { generateChart } from '../../lib/ziwei/algorithm';
import type { BirthInfo } from '../../lib/ziwei/types';
import { buildJudgmentReference, getMingGongJudgmentStars } from '../../lib/ai/judgment-retriever';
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

const mingStars = getMingGongJudgmentStars(chart);
console.log('命宫可命中判语的主星:', mingStars.join('、') || '(空)');

// 1. 样板主题命中注入（只要命宫有判语库覆盖的星，就应出现判语段）
const ov = buildJudgmentReference(chart, 'overview');
const pe = buildJudgmentReference(chart, 'personality');
if (mingStars.length) {
  check('overview 注入判语段', ov.includes('【权威判语参考') && ov.includes('命宫主星'));
  check('personality 注入判语段', pe.includes('【权威判语参考') && pe.includes('命宫主星'));
  check('判语段含四段 marker 正文', ov.includes('一句话定调') && ov.includes('核心论断') && ov.includes('命盘依据') && ov.includes('经典出处'));
  check('出处段落 ID 原样保留', /gsf-\d|qj-\d|qz-|据星性推演/.test(ov));
  const p1 = buildInterpretSystemPrompt(chart, 'overview');
  check('prompt 正文含判语骨架规则', p1.includes('【判语优先】') && p1.includes('【权威判语参考'));
} else {
  check('命宫主星在判语库覆盖内（前置条件）', false, '该测试盘命宫无覆盖星，需换盘');
}

// 2. 非样板主题零污染
for (const t of ['love', 'career', 'wealth', 'health', 'family', 'move']) {
  check(`${t} 不注入判语`, buildJudgmentReference(chart, t) === '');
}

// 3. 未传 topic：与不注入时一致（不含判语段）
const noTopic = buildInterpretSystemPrompt(chart);
check('未传 topic 不注入判语段', !noTopic.includes('【权威判语参考') && !noTopic.includes('【判语优先】'));

// 3b. system prompt 基础事实仍在（零回归）
check('命盘事实仍完整注入', noTopic.includes('【命盘事实') && noTopic.includes('【十二宫星曜'));

console.log(`\n通过 ${passed} / 失败 ${failed}`);
if (failed) process.exit(1);
