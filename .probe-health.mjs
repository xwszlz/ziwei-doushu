import fs from 'fs';
const state = JSON.parse(fs.readFileSync('.gate-state.json', 'utf8'));
console.log('saved chapters', state.results.length, state.results.map(r => r.topic).join(','));
const src = fs.readFileSync('.test-full-gate.mjs', 'utf8');
const m = src.match(/health:`([\s\S]*?)`,\s*\n\s*personality:/);
if (!m) throw new Error('health prompt not found');
const prompt = m[1].replace(/\\n/g, '\n');
const chart = JSON.parse(fs.readFileSync('.chart-zeb.json', 'utf8'));
fs.writeFileSync('.gate-body.json', JSON.stringify({
  chart,
  topic: 'health',
  messages: [...state.conversation, { role: 'user', content: prompt }],
}));
console.log('prompt ready');
