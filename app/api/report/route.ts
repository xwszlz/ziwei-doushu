/**
 * POST /api/report
 *
 * 请求：{ chart: ZiweiChart, interpretation?: string }
 * 响应：黑金风 HTML 报告（Content-Disposition: attachment）
 *
 * 报告内容全部来自已排定的命盘事实 + 解读层文本；本端点不排盘、不推断。
 * 浏览器打开下载的 HTML 后可用「打印 → 另存为 PDF」得到 PDF 版。
 */

import { NextRequest } from 'next/server';
import type { ZiweiChart, Palace } from '@/lib/ziwei/types';
import { STEMS, BRANCHES, SHICHEN } from '@/lib/ziwei/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c] ?? c));
}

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

function buildHtml(chart: ZiweiChart, interpretation: string): string {
  const b = chart.birthInfo;
  const l = chart.lunarInfo;
  const pillars = l.fourPillars?.join('　') ?? '—';
  const date = new Date().toISOString().slice(0, 10);
  const interpHtml = interpretation
    ? `<pre class="interpret">${esc(interpretation)}</pre>`
    : '<p class="muted">（尚未生成解读文字。请先在解读面板提问，再将内容传入本报告。）</p>';

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>紫微命盘报告 · ${esc(b.name || '命主')}</title>
<style>
  @page { size: A4; margin: 18mm; }
  * { box-sizing: border-box; }
  body { margin:0; background:#0b0b0d; color:#e8e2d4;
         font-family:"Noto Serif SC","Songti SC",serif; line-height:1.75; }
  .wrap { max-width:820px; margin:0 auto; padding:40px 32px 64px; }
  header { text-align:center; border-bottom:1px solid #b48a3a; padding-bottom:24px; margin-bottom:28px; }
  header .seal { font-size:12px; letter-spacing:.4em; color:#b48a3a; }
  h1 { font-size:30px; font-weight:500; margin:12px 0 6px; letter-spacing:.12em; color:#e8c877; }
  header .sub { font-size:12px; color:#8f8b80; }
  h2 { font-size:16px; font-weight:500; color:#e8c877; border-left:3px solid #b48a3a;
       padding-left:10px; margin:32px 0 14px; }
  .meta { display:grid; grid-template-columns:1fr 1fr; gap:8px 24px; font-size:14px; }
  .meta b { color:#b48a3a; font-weight:500; }
  table { width:100%; border-collapse:collapse; font-size:13px; }
  th,td { border-bottom:1px solid #2a2721; padding:8px 10px; text-align:left; vertical-align:top; }
  th { color:#b48a3a; font-weight:500; }
  .palace { color:#e8c877; white-space:nowrap; }
  .palace small { display:block; color:#8f8b80; font-size:11px; }
  .star { display:inline-block; margin:2px 10px 2px 0; }
  .star em { color:#d98b6a; font-style:normal; font-size:11px; margin-left:2px; }
  .muted { color:#8f8b80; }
  .interpret { white-space:pre-wrap; font-family:inherit; font-size:14px;
               background:#141318; border:1px solid #2a2721; border-radius:8px; padding:18px; }
  footer { margin-top:48px; padding-top:16px; border-top:1px solid #2a2721;
           font-size:11px; color:#8f8b80; text-align:center; line-height:1.8; }
  @media print { body { background:#fff; color:#111; }
    h1,h2,.palace { color:#8a6620; } .interpret { background:#fff; border-color:#ddd; }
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

<h2>四、命盘解读</h2>
${interpHtml}

<footer>
本报告由确定性排盘引擎生成的盘面事实整理而成，解读部分为传统文化研究与自我认知参考。<br>
不构成医疗、法律、投资、婚恋等重大决策依据，不承诺任何预测结果。
</footer>
</div></body></html>`;
}

export async function POST(req: NextRequest) {
  let body: { chart?: ZiweiChart; interpretation?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: '请求体不是合法 JSON' }, { status: 400 });
  }
  const chart = body.chart;
  if (!chart?.palaces || !chart?.birthInfo || !chart?.lunarInfo) {
    return Response.json({ error: '缺少有效命盘数据' }, { status: 400 });
  }
  const interpretation = typeof body.interpretation === 'string'
    ? body.interpretation.slice(0, 100_000) : '';
  const html = buildHtml(chart, interpretation);
  const name = (chart.birthInfo.name || '命主').replace(/[^\w\u4e00-\u9fa5-]/g, '');

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `attachment; filename="ziwei-report-${encodeURIComponent(name)}.html"`,
      'Cache-Control': 'no-store',
    },
  });
}
