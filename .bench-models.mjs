const models = [
  'nvidia/nemotron-3.5-lightning:free',
  'baidu/ernie-5.5-flash-preview:free',
  'google/gemma-4-26b-a4b-it:free',
];
const prompt = '请用中文写一段紫微斗数武曲星坐命的性格解读，500字以上，分4个小节，每节标题用 **【标题】** 格式。';

for (const model of models) {
  const t = Date.now();
  try {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 4096,
        reasoning: { effort: 'low' },
      }),
    });
    const j = await r.json();
    const c = j.choices?.[0];
    console.log(model, 'status', r.status, 'sec', ((Date.now() - t) / 1000).toFixed(1),
      'len', (c?.message?.content || '').length, 'err', j.error?.message?.slice(0, 120) || '');
  } catch (e) {
    console.log(model, 'ERR', e.message);
  }
}
