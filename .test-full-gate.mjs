import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
const execFileP = promisify(execFile);
const chart = JSON.parse(fs.readFileSync('.chart-zeb.json','utf8'));
const TOPICS = [
  ['overview','命格'],['love','感情'],['career','事业'],
  ['wealth','财运'],['health','健康'],['personality','性格'],
];
const prompts = {
  overview:`请生成命格总览，按以下结构输出：\n\n**【命格定性】**\n用一句话概括这个命盘的核心格局与命主气质。\n\n**【主星解读】**\n命宫主星的核心特质，引用倪海厦原话或观点。\n\n**【三方四正】**\n财、官、迁三宫的联动分析及整体格局。\n\n**【当前大限】**\n当下大限运势方向与最值得关注的事项。\n\n**【优势与注意】**\n命盘天赋优势，以及需要注意的风险或功课。`,
  love:`请深度分析感情婚姻运，按以下结构输出：\n\n**【感情格局】**\n一句话定性感情命格。\n\n**【夫妻宫分析】**\n夫妻宫主星、四化，以及倪海厦体系的具体解读。\n\n**【三方联动】**\n相关宫位对感情的影响。\n\n**【当前大限感情运】**\n当下10年感情走向与关键节点。\n\n**【实际建议】**\n具体可行的感情建议。`,
  career:`请深度分析事业运，按以下结构输出：\n\n**【事业格局】**\n一句话定性事业命格，宜任职或宜创业。\n\n**【官禄宫分析】**\n官禄宫主星、四化，以及倪师对这种配置的判断。\n\n**【财帛宫联动】**\n财运与事业的关系，财路来源分析。\n\n**【当前大限事业运】**\n当下10年事业走向。\n\n**【实际建议】**\n适合的方向、行业与策略。`,
  wealth:`请深度分析财运，按以下结构输出：\n\n**【财运格局】**\n一句话定性财运模式，是主动财还是被动财。\n\n**【财帛宫分析】**\n财帛宫主星、四化，财富来源与流动模式。\n\n**【田宅宫（财库）】**\n积蓄能力与不动产运势分析。\n\n**【当前大限财运】**\n当下财运走向与注意事项。\n\n**【理财建议】**\n具体的财务建议。`,
  health:`请分析健康运势，按以下结构输出：\n\n**【疾厄宫主星】**\n疾厄宫星曜与健康含义。\n\n**【主要风险】**\n结合倪海厦子午流注理论，分析主要健康隐患与需关注的部位。\n\n**【大限健康走势】**\n当下健康趋势与关键时间段。\n\n**【预防建议】**\n具体注意事项与养生方向。\n\n硬性要求：以上四节必须全部写完，每节 400–600 字；禁止使用表格，禁止穷举几十种疾病，不要在一节里把篇幅用尽。`,
  personality:`请深度解析性格特质，按以下结构输出：\n\n**【命宫主星性格】**\n命宫主星的核心性格特质，引用倪师原话。\n\n**【三方性格综合】**\n财、官、迁三宫对性格的影响，全貌描绘。\n\n**【人际关系模式】**\n与他人互动方式、待人处世风格。\n\n**【优势与人生课题】**\n天赋优势，以及需要面对的人生功课。`,
};
function isGood(content, fallback){
  if(fallback) return false;
  if(content.length < 1200) return false;
  const sections=(content.match(/\*\*【[^】]{2,}】\*\*/g)||[]).length;
  if(sections<4) return false;
  if(/按以下结构输出|请生成命格总览|请深度分析|请分析健康|用一句话概括这个命盘/.test(content)) return false;
  return true;
}
// 用 curl 而不是 node fetch：undici 默认 headersTimeout=300s，Ultra 单章可达 300s+，会把客户端掐掉。
async function fetchOne(topic, conversation){
  const body=JSON.stringify({chart,topic,messages:[...conversation,{role:'user',content:prompts[topic]}]});
  const hf='.gate-headers.txt';
  // Windows 命令行有 32k 字符上限；累积上下文到第四章就会超，必须写文件让 curl 读。
  fs.writeFileSync('.gate-body.json',body,'utf8');
  const {stdout}=await execFileP('curl',[
    '-s','--max-time','900','-D',hf,
    '-X','POST','http://localhost:3000/api/interpret',
    '-H','Content-Type: application/json','--data-binary','@.gate-body.json',
  ],{maxBuffer:30*1024*1024,encoding:'utf8'});
  const hdrs=fs.readFileSync(hf,'utf8');
  const get=n=>{const m=hdrs.match(new RegExp('^'+n+':\\s*(.+)$','im'));return m?m[1].trim():'';};
  const fallback=/^yes$/i.test(get('X-AI-Fallback'));
  const provider=get('X-AI-Provider');
  let diag='';try{diag=decodeURIComponent(get('X-AI-Diag'))}catch{}
  let text='';
  for(const raw of stdout.split('\n')){const l=raw.trim();if(!l.startsWith('data: '))continue;
    const d=l.slice(6).trim();if(d==='[DONE]')continue;
    try{text+=JSON.parse(d).delta?.text??''}catch{}}
  return {content:text.trim(),fallback,provider,diag};
}

let conversation=[];const results=[];
// 断点续跑：每章成功后立刻落盘，中断后 RESUME=1 从下一章继续，不白跑
const STATE='.gate-state.json';
if(process.env.RESUME==='1'&&fs.existsSync(STATE)){
  const s=JSON.parse(fs.readFileSync(STATE,'utf8'));
  conversation=s.conversation||[];results.push(...(s.results||[]));
  console.log(`续跑：已完成 ${results.length} 章（${results.map(r=>r.topic).join(',')}）`);
}
let allGood=true;
const LIMIT=Number(process.env.TOPIC_LIMIT||0);
for(const [key,label] of (LIMIT?TOPICS.slice(0,LIMIT):TOPICS)){
  if(results.some(r=>r.topic===key))continue;
  let ok=false,best=null;
  for(let attempt=0;attempt<20 && !ok;attempt++){
    const t0=Date.now();
    const r=await fetchOne(key,conversation);
    const secs=(r.content.match(/\*\*【[^】]{2,}】\*\*/g)||[]).length;
    console.log(`${label} 第${attempt+1}次: ${((Date.now()-t0)/1000).toFixed(1)}s len=${r.content.length} 小节=${secs} fallback=${r.fallback} provider=${r.provider}${r.diag?' diag='+r.diag:''}`);
    best=r;
    if(isGood(r.content,r.fallback)){ok=true;results.push({role:'assistant',topic:key,content:r.content});}
    else await new Promise(r=>setTimeout(r,Math.min(2000*(attempt+1),15000)));
  }
  if(!ok){console.log(`❌ ${label} 6次均未达标，停止`);allGood=false;break;}
  conversation.push({role:'user',content:prompts[key]});
  conversation.push({role:'assistant',content:best.content});
  fs.writeFileSync(STATE,JSON.stringify({conversation,results},null,2));
}
console.log('\n=== 结果 ===');
console.log('全部合格:',allGood,'章节数:',results.length);
for(const r of results){const secs=(r.content.match(/\*\*【[^】]{2,}】\*\*/g)||[]).length;console.log(`  ${r.topic}: ${r.content.length}字 ${secs}小节`);}
fs.writeFileSync('.gate-result.json',JSON.stringify({allGood,results},null,2));
