/**
 * POST /api/report
 *
 * 请求：{ chart: ZiweiChart, messages?: [{role, content, topic}], interpretation?: string }
 * 响应：黑金风 HTML 报告（Content-Disposition: attachment）
 *
 * 关键规则（v2）：
 *  1. 解读段落不再按"用户点击按钮的先后顺序"拼，而是按固定主题顺序重排：
 *     命格 → 性格 → 事业 → 财运 → 感情 → 健康 → 宫位专论 → 四化 → 追问。
 *  2. 过滤掉离线兜底文本与错误提示，不把"假解读"混进正式报告。
 *  3. 把模型返回的 markdown 渲染成真正的 HTML（章节标题/表格/引用/列表/粗体），
 *     不再是 <pre> 里原样显示 ** 和 |。
 *  4. 兼容旧调用：只传 interpretation 字符串时按单段解读处理。
 *
 * 报告内容全部来自已排定的命盘事实 + 解读层文本；本端点不排盘、不推断。
 * 浏览器打开下载的 HTML 后可用「打印 → 另存为 PDF」得到 PDF 版。
 */

import { NextRequest } from 'next/server';
import type { ZiweiChart, Palace } from '@/lib/ziwei/types';
import { STEMS, BRANCHES, SHICHEN } from '@/lib/ziwei/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ReportMessage {
  role: string;
  content: string;
  topic?: string;
}

/** 固定章节顺序：topic key → 章节标题 */
const TOPIC_ORDER: Array<[string, string]> = [
  ['overview', '命格总览'],
  ['personality', '性格解析'],
  ['career', '事业运'],
  ['wealth', '财运'],
  ['love', '感情婚姻'],
  ['health', '健康运'],
  ['palace', '宫位专论'],
  ['sihua', '四化飞星'],
  ['custom', '答疑追踪'],
];

function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c] ?? c));
}

/* ---------------- markdown → HTML（行级状态机） ---------------- */

/** 行内：先转义，再把 AI 用来换行的 <br> 还原，再处理粗体/行内代码 */
function inline(s: string): string {
  return esc(s)
    .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
}

function splitRow(line: string): string[] {
  const body = line.startsWith('|') ? line.slice(1) : line;
  const end = body.endsWith('|') ? body.slice(0, -1) : body;
  return end.split('|').map(c => c.trim());
}

function isSeparator(line: string): boolean {
  return /^\|[\s:|\-]+\|$/.test(line) && line.includes('-');
}

function renderMarkdown(md: string): string {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) { i++; continue; }

    // 章节标题：**【xxx】** / **【xxx】（yyy）**
    const sec = line.match(/^\*\*(【.+?】.*?)\*\*$/);
    if (sec) {
      out.push(`<h3 class="sec">${inline(sec[1])}</h3>`);
      i++; continue;
    }

    // markdown 标题 #### / ### / ##
    const h = line.match(/^(#{2,4})\s+(.+)$/);
    if (h) {
      const lv = Math.min(h[1].length, 4);
      out.push(`<h${lv}>${inline(h[2])}</h${lv}>`);
      i++; continue;
    }

    // 分隔线
    if (/^---+$/.test(line)) { out.push('<hr>'); i++; continue; }

    // 表格
    if (line.startsWith('|') && i + 1 < lines.length && isSeparator(lines[i + 1].trim())) {
      const head = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitRow(lines[i].trim()));
        i++;
      }
      out.push(
        '<div class="table-wrap"><table><thead><tr>' +
        head.map(c => `<th>${inline(c)}</th>`).join('') +
        '</tr></thead><tbody>' +
        rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('') +
        '</tbody></table></div>'
      );
      continue;
    }

    // 引用块
    if (line.startsWith('>')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        q.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote>${q.map(inline).join('<br>')}</blockquote>`);
      continue;
    }

    // 有序 / 无序列表
    const ordered = /^\d+\.\s/.test(line);
    const unordered = /^[-*]\s/.test(line);
    if (ordered || unordered) {
      const tag = ordered ? 'ol' : 'ul';
      const re = ordered ? /^\d+\.\s+(.+)$/ : /^[-*]\s+(.+)$/;
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(re);
        if (!m) break;
        items.push(`<li>${inline(m[1])}</li>`);
        i++;
      }
      out.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }

    // 普通段落：连续行合并，遇空行或特殊结构停止。
    // 防御：若当前行是畸形结构（如未闭合的 **【），上面的结构化分支都没接住，
    // 段落循环会立刻 break 且 i 不前进 → 外层死循环。这里强制消费一行。
    const para: string[] = [];
    while (i < lines.length) {
      const p = lines[i].trim();
      if (!p) break;
      if (para.length > 0 && (
          /^\*\*【/.test(p) || /^#{2,4}\s/.test(p) || /^---+$/.test(p) ||
          p.startsWith('|') || p.startsWith('>') || /^\d+\.\s/.test(p) || /^[-*]\s/.test(p)
      )) break;
      para.push(inline(p));
      i++;
    }
    if (para.length) out.push(`<p>${para.join('<br>')}</p>`);
  }

  return out.join('\n');
}

/* ---------------- 解读分组：固定顺序 + 过滤兜底 ---------------- */

function isDiscardable(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (t.startsWith('解读失败，请稍后重试')) return true;
  if (t.startsWith('开源版不含 AI 解读接口')) return true;
  return false;
}

/**
 * 剔除解读文本里混入的提示词残片（旧版兜底把 TOPIC_PROMPTS 截断塞进正文导致）。
 * 典型形态：「问题：「请生成命格总览，按以下结构输出：」「**【」」「**【当」」「当下」」
 * 以及紧跟其后的模板说明行（"用一句话概括…""命宫主星的核心特质…"）。
 * 这些都是噪音，不进正式报告。
 */
function stripPromptLeakage(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let inLeakBlock = false;
  for (const raw of lines) {
    const line = raw.trim();
    // 命中"问题：「请…按以下结构输出"→ 开启泄漏块，跳过本行
    if (/^问题：「请.{0,40}(按以下结构输出|请深度分析|请生成)/.test(line)) {
      inLeakBlock = true;
      continue;
    }
    if (inLeakBlock) {
      // 泄漏块内：跳过模板说明行、畸形 **【 残片、空行
      if (!line) continue;
      if (/^\*\*【.+?】.*?\*\*$/.test(line)) {
        inLeakBlock = false; // 遇到合法小节标题：结束泄漏块，并保留该行往下走
      } else if (/^\*\*【/.test(line)) {
        inLeakBlock = false; continue; // 畸形残片标题：丢弃
      } else if (/^(用一句话|一句话定性|命宫主星|官禄宫主星|夫妻宫主星|疾厄宫星曜|相关宫位|当下10年|当下健康|具体|适合的方向|结合倪海厦|财、官、迁|积蓄能力|财富来源|当下财运|当下10年感情)/.test(line)) {
        continue; // 模板说明行：丢弃
      } else if (/^当下」$/.test(line) || /^」$/.test(line)) {
        inLeakBlock = false; continue;
      } else {
        inLeakBlock = false; // 其它行正常保留
      }
    }
    // 合法小节标题 **【xxx】** 必须保留；只有未闭合的畸形残片才丢弃。
    // 合法：以 **【 开头、含 】、以 ** 结尾。畸形：如 **【」 / **【当」（截断提示词）
    const isSectionTitle = /^\*\*【.+?】.*?\*\*$/.test(line);
    const isMalformed = /^\*\*【/.test(line) && !isSectionTitle && !line.includes('】');
    if (isMalformed || /^问题：「请/.test(line) || /^当下」$/.test(line)) continue;
    out.push(raw);
  }
  return out.join('\n');
}

interface Section { title: string; texts: string[] }

function groupSections(messages: ReportMessage[], legacy?: string): Section[] {
  const buckets = new Map<string, string[]>();
  const push = (topic: string, text: string) => {
    const cleaned = stripPromptLeakage(text).trim();
    if (isDiscardable(cleaned)) return;
    const arr = buckets.get(topic) ?? [];
    arr.push(cleaned);
    buckets.set(topic, arr);
  };

  for (const m of messages) {
    if (m.role !== 'assistant') continue;
    const rawTopic = (m.topic ?? 'custom').toLowerCase();
    // palace:财帛宫 → 归到 palace 组，标题另取宫位名
    const base = rawTopic.split(':')[0];
    push(base, m.content);
  }
  if (legacy && buckets.size === 0) push('custom', legacy);

  const sections: Section[] = [];
  for (const [key, title] of TOPIC_ORDER) {
    const texts = buckets.get(key);
    if (!texts?.length) continue;
    if (key === 'palace') {
      // 宫位专论按原 topic 顺序逐条列出小标题
      sections.push({ title, texts: texts.map(t => t) });
    } else {
      sections.push({ title, texts });
    }
  }
  return sections;
}

/* ---------------- 页面结构 ---------------- */

function palacesHtml(chart: ZiweiChart): string {
  return chart.palaces.map((p: Palace) => {
    const stars = p.stars.length
      ? p.stars.map(s => `<span class="star">${esc(s.name)}${s.siHua ? `<em>化${esc(s.siHua)}</em>` : ''}</span>`).join('')
      : '<span class="muted">空宫</span>';
    return `<tr>
      <td class="palace">${esc(p.name)}<small>${esc(STEMS[p.stem])}${esc(BRANCHES[p.branch])}</small></td>
      <td>${stars}</td>
    </tr>`;
  }).join('');
}

function daXianHtml(chart: ZiweiChart): string {
  return (chart.daXians ?? []).map(d => `<tr>
    <td>${d.startAge}–${d.endAge} 岁</td>
    <td>${esc(d.palaceName)}</td>
    <td>${d.siHua ? esc(`${d.siHua.lu}禄 / ${d.siHua.quan}权 / ${d.siHua.ke}科 / ${d.siHua.ji}忌`) : '—'}</td>
  </tr>`).join('');
}

function buildHtml(chart: ZiweiChart, sections: Section[]): string {
  const b = chart.birthInfo;
  const l = chart.lunarInfo;
  const pillars = l.fourPillars?.join('　') ?? '—';
  const date = new Date().toISOString().slice(0, 10);

  let sectionNo = 4;
  const cnNum = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
  const sectionHtml = sections.length
    ? sections.map(s => {
        const n = cnNum[sectionNo++] ?? String(sectionNo - 1);
        const body = s.texts.map((t, idx) =>
          `<div class="segment">${renderMarkdown(t)}</div>` +
          (idx < s.texts.length - 1 ? '<div class="segment-gap">◆ ◆ ◆</div>' : '')
        ).join('');
        return `<h2>${n}、${esc(s.title)}</h2>${body}`;
      }).join('\n')
    : '<h2>四、命盘解读</h2><p class="muted">（尚未生成解读文字。请先在解读面板提问，再将内容传入本报告。）</p>';

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>紫微命盘报告 · ${esc(b.name || '命主')}</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { margin:0; background:#0b0b0d; color:#e8e2d4;
         font-family:"Noto Serif SC","Songti SC",serif; line-height:1.8; }
  .wrap { max-width:840px; margin:0 auto; padding:40px 32px 64px; }
  header { text-align:center; border-bottom:1px solid #b48a3a; padding-bottom:24px; margin-bottom:28px; }
  header .seal { font-size:12px; letter-spacing:.4em; color:#b48a3a; }
  h1 { font-size:30px; font-weight:500; margin:12px 0 6px; letter-spacing:.12em; color:#e8c877; }
  header .sub { font-size:12px; color:#8f8b80; }
  h2 { font-size:17px; font-weight:500; color:#e8c877; border-left:3px solid #b48a3a;
       padding-left:10px; margin:36px 0 16px; page-break-after:avoid; }
  h3.sec { font-size:15px; font-weight:600; color:#e8c877; margin:22px 0 10px;
           padding-bottom:6px; border-bottom:1px dashed #4a3c22; page-break-after:avoid; }
  h4 { font-size:14px; font-weight:600; color:#d9b565; margin:18px 0 8px; page-break-after:avoid; }
  p { margin:8px 0; }
  .meta { display:grid; grid-template-columns:1fr 1fr; gap:8px 24px; font-size:14px; }
  .meta b { color:#b48a3a; font-weight:500; }
  table { width:100%; border-collapse:collapse; font-size:13px; margin:12px 0 18px; }
  th,td { border:1px solid #3a352b; padding:8px 10px; text-align:left; vertical-align:top; }
  th { color:#e8c877; background:#1b1812; font-weight:600; }
  tr:nth-child(even) td { background:#121116; }
  .table-wrap { overflow-x:auto; margin:12px 0 18px; }
  .table-wrap table { margin:0; }
  .palace { color:#e8c877; white-space:nowrap; }
  .palace small { display:block; color:#8f8b80; font-size:11px; }
  .star { display:inline-block; margin:2px 10px 2px 0; }
  .star em { color:#d98b6a; font-style:normal; font-size:11px; margin-left:2px; }
  .muted { color:#8f8b80; }
  strong { color:#f0d99a; font-weight:600; }
  code { background:#1b1812; color:#d9b565; padding:1px 4px; border-radius:3px; font-size:12px; }
  blockquote { margin:12px 0; padding:10px 14px; background:#141318;
               border-left:3px solid #b48a3a; border-radius:0 6px 6px 0; color:#cfc7b2; font-size:13px; }
  ol,ul { margin:8px 0 14px; padding-left:24px; }
  li { margin:5px 0; }
  li::marker { color:#b48a3a; }
  hr { border:0; border-top:1px solid #3a352b; margin:20px 0; }
  .segment-gap { text-align:center; color:#5a4a2a; font-size:10px; letter-spacing:.6em; margin:26px 0; }
  .interpret { white-space:pre-wrap; font-family:inherit; font-size:14px;
               background:#141318; border:1px solid #2a2721; border-radius:8px; padding:18px; }
  footer { margin-top:48px; padding-top:16px; border-top:1px solid #2a2721;
           font-size:11px; color:#8f8b80; text-align:center; line-height:1.8; }
  @media print { body { background:#fff; color:#111; }
    h1,h2,h3.sec,h4,.palace,strong,code { color:#8a6620; }
    th { background:#f3efe4; color:#8a6620; }
    blockquote { background:#faf8f2; color:#333; }
    tr:nth-child(even) td { background:#faf8f2; }
    .wrap { padding:0; } }
</style></head><body><div class="wrap">
<header>
  <div class="seal">赛博神算 · 传统文化研究</div>
  <h1>紫微命盘报告</h1>
  <div class="sub">倪海厦《天纪》体系 · 生成于 ${date}</div>
</header>

<h2>一、基本盘面</h2>
<div class="meta">
  <div><b>命主：</b>${esc(b.name || '—')}</div>
  <div><b>性别：</b>${b.gender === 'male' ? '男' : '女'}</div>
  <div><b>公历：</b>${b.year}-${String(b.month).padStart(2, '0')}-${String(b.day).padStart(2, '0')} ${esc(SHICHEN[b.hour]?.name ?? '?')}</div>
  <div><b>农历：</b>${l.lunarYear} 年 ${l.isLeapMonth ? '闰' : ''}${Math.abs(l.lunarMonth)} 月 ${l.lunarDay} 日</div>
  <div><b>节气四柱：</b>${esc(pillars)}</div>
  <div><b>命宫 / 身宫：</b>${esc(BRANCHES[chart.mingGongBranch])} / ${esc(BRANCHES[chart.shenGongBranch])}</div>
  <div><b>五行局：</b>${esc(chart.wuxingJuName)}</div>
  <div><b>紫微落宫：</b>${esc(BRANCHES[chart.ziweiPos])}</div>
  <div><b>当前虚岁：</b>${chart.currentAge}</div>
  <div><b>出生地：</b>${esc([b.province, b.city].filter(Boolean).join(' ') || (b.longitude != null ? `经度 ${b.longitude}` : '—'))}</div>
</div>

<h2>二、十二宫星曜</h2>
<table><thead><tr><th>宫位</th><th>星曜与四化</th></tr></thead><tbody>${palacesHtml(chart)}</tbody></table>

<h2>三、大限</h2>
<table><thead><tr><th>年龄段</th><th>宫位</th><th>四化</th></tr></thead><tbody>${daXianHtml(chart)}</tbody></table>

${sectionHtml}

<footer>
本报告由确定性排盘引擎生成的盘面事实整理而成，解读部分为传统文化研究与自我认知参考。<br>
不构成医疗、法律、投资、婚恋等重大决策依据，不承诺任何预测结果。
</footer>
</div></body></html>`;
}

export async function POST(req: NextRequest) {
  let body: {
    chart?: ZiweiChart;
    messages?: ReportMessage[];
    interpretation?: string;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: '请求体不是合法 JSON' }, { status: 400 });
  }

  const chart = body.chart;
  if (!chart?.palaces || !chart?.birthInfo || !chart?.lunarInfo) {
    return Response.json({ error: '缺少有效命盘数据' }, { status: 400 });
  }

  const messages: ReportMessage[] = Array.isArray(body.messages)
    ? body.messages
        .filter(m => m && typeof m.content === 'string')
        .slice(0, 80)
        .map(m => ({
          role: String(m.role ?? ''),
          content: m.content.slice(0, 30_000),
          topic: typeof m.topic === 'string' ? m.topic : undefined,
        }))
    : [];
  const legacy = typeof body.interpretation === 'string'
    ? body.interpretation.slice(0, 100_000) : '';

  const sections = groupSections(messages, legacy);
  const html = buildHtml(chart, sections);
  const name = (chart.birthInfo.name || '命主').replace(/[^\w一-龥-]/g, '');

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `attachment; filename="ziwei-report-${encodeURIComponent(name)}.html"`,
      'Cache-Control': 'no-store',
    },
  });
}
