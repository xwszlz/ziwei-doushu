import fs from 'fs';
import { pathToFileURL } from 'url';

const chart = JSON.parse(fs.readFileSync('.chart-zeb.json', 'utf8'));
const prompts = {
  overview: `请生成命格总览，按以下结构输出：\n\n**【命格定性】**\n用一句话概括这个命盘的核心格局与命主气质。\n\n**【主星解读】**\n命宫主星的核心特质，引用倪海厦原话或观点。\n\n**【三方四正】**\n财、官、迁三宫的联动分析及整体格局。\n\n**【当前大限】**\n当下大限运势方向与最值得关注的事项。\n\n**【优势与注意】**\n命盘天赋优势，以及需要注意的风险或功课。`,
};

const system = `你是「赛博神算」命盘解读师，依据倪海厦《天纪》紫微斗数体系进行解读。
【最高优先级规则】
1. 命盘事实由确定性排盘引擎算出，是唯一事实来源，不得重新计算或质疑。
2. 解读须落到具体领域，给出可操作建议。
3. 【篇幅与深度】每个主题回答不少于 1500 个中文字符，每个小节不少于 250 字。逐段引用具体宫位、星曜、亮度、四化、大限作为推断依据，并用分点给出可直接执行的建议。宁可详尽，不要概括。
【命盘事实 — 只读】
${JSON.stringify(chart).slice(0, 6000)}
请基于以上事实回答用户问题。`;

const t = Date.now();
try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompts.overview }],
      max_tokens: 8192,
      reasoning: { effort: 'low' },
    }),
  });
  const j = await r.json();
  const c = j.choices?.[0];
  console.log('status', r.status, 'sec', ((Date.now() - t) / 1000).toFixed(1),
    'contentLen', (c?.message?.content || '').length,
    'reasonTokens', j.usage?.completion_tokens_details?.reasoning_tokens,
    'error', j.error?.message?.slice(0, 200) || '');
} catch (e) {
  console.log('ERR after', ((Date.now() - t) / 1000).toFixed(1), 'sec:', e.name, e.message);
}
