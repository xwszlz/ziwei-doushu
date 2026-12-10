/**
 * 流日主线「今日方案」回归测试
 * 目标：安法可复现、时辰顺行、判语逐字有出处、不编造。
 */
import assert from 'node:assert/strict';
import { generateChart } from '../../lib/ziwei/algorithm';
import { getLunarInfo, buildDailyPlan } from '../../lib/daily/liuri-plan';
import { CLASSIC_LINKS } from '../../lib/daily/classic-links.generated';

function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (e) {
    console.error(`FAIL - ${name}: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  }
}

const chart = generateChart({ year: 1970, month: 3, day: 24, hour: 6, gender: 'male', name: '测试' });
const date = '2026-12-10';
const plan = buildDailyPlan(chart, date, 6);

check('农历闰月识别', () => {
  const li = getLunarInfo('2023-03-22');
  assert.equal(li.isLeapMonth, true);
  assert.equal(li.lunarMonth, 2);
  assert.equal(li.lunarDay, 1);
});

check('跨公历年仍按农历年归流年', () => {
  assert.equal(getLunarInfo('2025-12-31').lunarYear, getLunarInfo('2026-01-01').lunarYear);
});

check('十二时辰落宫按流日命宫顺行', () => {
  assert.equal(plan.hours.length, 12);
  for (let i = 0; i < 12; i++) {
    assert.equal(plan.hours[i].palaceBranch, (plan.mainline.palaceBranch + i) % 12);
  }
});

check('判语四段齐全、出处可精确跳转', () => {
  assert.ok(plan.mainline.judgments.length > 0, '应有判语命中');
  for (const j of plan.mainline.judgments) {
    assert.deepEqual(j.segments.map(s => s.name), ['一句话定调', '核心论断', '命盘依据', '经典出处']);
    assert.ok(j.sources.length > 0, `${j.star} 应有可溯源 ID`);
    for (const id of j.sources) assert.ok(CLASSIC_LINKS[id], `无法跳转的出处 ID: ${id}`);
  }
});

check('判语未命中说明与命中结果互斥', () => {
  assert.equal(plan.mainline.uncoveredNote === '', plan.mainline.judgments.length > 0);
});

check('同一输入结果可复现', () => {
  assert.deepEqual(buildDailyPlan(chart, date, 6), plan);
});

check('换日则流日落宫随之改变', () => {
  const other = buildDailyPlan(chart, '2026-12-25', 6);
  assert.notEqual(other.mainline.palaceBranch, plan.mainline.palaceBranch);
});

check('时辰只改流时不改流日', () => {
  const night = buildDailyPlan(chart, date, 0);
  assert.equal(night.mainline.palaceBranch, plan.mainline.palaceBranch);
  assert.notEqual(night.anchors.liushi.palaceBranch, plan.anchors.liushi.palaceBranch);
});

check('无效日期当场拒绝', () => {
  assert.throws(() => buildDailyPlan(chart, '2026-02-30', 6), RangeError);
});
