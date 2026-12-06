'use client';
import { useState, useCallback } from 'react';
import BirthForm from '@/components/BirthForm';
import ChartBoard from '@/components/ChartBoard';
import InsightPanel from '@/components/InsightPanel';
import { generateChart } from '@/lib/ziwei/algorithm';
import type { BirthInfo, ZiweiChart, Palace } from '@/lib/ziwei/types';
import { renderReportToPdf, downloadBlob } from '@/lib/report-pdf';
import { TOPICS, TOPIC_PROMPTS, type TopicKey } from '@/lib/ai/topics';

/**
 * 命盘页 —— 开源版「排盘引擎 Demo」
 *
 * 这是一个最小可运行示例：用本仓库的排盘引擎 generateChart() 配合基础 UI
 * 组件，渲染一张完整紫微命盘 + 基础解读，并支持本命 / 大限 / 流年切换。
 *
 * 说明：线上商业版的完整交互界面（重设计的新 UI、AI 流式解读、合盘、分享
 * 卡片等）不在开源范围内；但排盘内核——安星算法、四化、格局识别、古籍库——
 * 完全开放（见 lib/ziwei/*），可自由二次开发出你自己的界面。
 */
export default function ChartPage() {
  const [chart, setChart] = useState<ZiweiChart | null>(null);
  const [selectedPalace, setSelectedPalace] = useState<Palace | null>(null);
  // 携带 topic 的结构化解读，交给报告接口按固定主题顺序重排
  const [reportMessages, setReportMessages] = useState<{ role: string; content: string; topic?: string }[]>([]);
  // 兼容旧逻辑保留 interpretation（不再用于拼报告，仅占位以便回滚）
  const [interpretation, setInterpretation] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [interpreting, setInterpreting] = useState(false);
  const [fullRunning, setFullRunning] = useState(false);
  const [progress, setProgress] = useState('');

  const handleMessagesChange = useCallback((msgs: { role: string; content: string; topic?: string }[]) => {
    setReportMessages(msgs);
    setInterpretation(msgs.filter(m => m.role === 'assistant').map(m => m.content).join('\n\n---\n\n'));
  }, []);

  const handleBusyChange = useCallback((busy: boolean) => {
    setInterpreting(busy);
  }, []);

  /** 下载 HTML（基于已逐个点过的解读；不点主题也能生成，只是解读为空） */
  const downloadReport = async () => {
    if (!chart || downloading || fullRunning) return;
    setDownloading(true);
    try {
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chart, messages: reportMessages, interpretation }),
      });
      if (!res.ok) throw new Error('报告生成失败');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^";]+)"?/);
      a.download = match ? decodeURIComponent(match[1]) : '紫微命盘报告.html';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('报告生成失败，请稍后重试');
    } finally {
      setDownloading(false);
    }
  };

  /**
   * 单主题解读：调 /api/interpret，解析 SSE 拿完整文本。
   * 每个主题是独立请求，避免"一个请求里跑 6 个主题"触发 Vercel 300 秒网关超时。
   * 通过响应头 X-AI-Fallback 判断是否走了本地兜底，供上层重试。
   */
  const fetchOneTopic = async (
    ziweiChart: ZiweiChart,
    topic: TopicKey,
  ): Promise<{ role: 'assistant'; content: string; topic: string; fallback: boolean }> => {
    const res = await fetch('/api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chart: ziweiChart,
        topic,
        messages: [{ role: 'user', content: TOPIC_PROMPTS[topic] }],
      }),
    });
    if (!res.ok || !res.body) throw new Error(`${topic} 解读失败`);
    const fallback = res.headers.get('X-AI-Fallback') === 'yes';
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      for (const line of chunk.split('\n')) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (data === '[DONE]') continue;
        try {
          const delta = JSON.parse(data).delta?.text ?? '';
          text += delta;
        } catch { /* 忽略非 JSON 心跳行 */ }
      }
    }
    const content = text.trim();
    if (!content) throw new Error(`${topic} 解读为空`);
    return { role: 'assistant', content, topic, fallback };
  };

  /** 单主题「串行 + 重试」包装：走兜底或失败时最多再试 2 次，尽量让每章都命中真 AI */
  const fetchOneTopicWithRetry = async (
    ziweiChart: ZiweiChart,
    topic: TopicKey,
  ): Promise<{ role: 'assistant'; content: string; topic: string }> => {
    let last: { role: 'assistant'; content: string; topic: string } | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetchOneTopic(ziweiChart, topic);
        last = { role: 'assistant', content: r.content, topic: r.topic };
        // 真 AI 命中即采用；兜底内容留作最后一次失败时的保底
        if (!r.fallback) return last;
      } catch { /* 失败进入下一次重试 */ }
      if (attempt < 2) await new Promise(res => setTimeout(res, 1500 * (attempt + 1)));
    }
    // 三次都走兜底/失败：用最后一次的兜底内容（保证章节不缺），由报告端渲染
    return last ?? { role: 'assistant', content: '', topic };
  };

  /**
   * 一键生成：前端逐个跑 6 主题（串行 + 重试，杜绝免费模型限流）→ 报告接口排版 → PDF 直接下载。
   * 不依赖用户逐个点主题，也不走"打印→另存为"。
   */
  const generateFullReport = async (asPdf: boolean) => {
    if (!chart || fullRunning || downloading || interpreting) return;
    setFullRunning(true);
    setProgress('正在生成六大主题解读（逐个进行，约 2–4 分钟）…');
    try {
      // 1) 串行逐个生成：每主题独立请求 + 失败重试，避开并发限流
      const ziweiChart = chart;
      const results: { role: 'assistant'; content: string; topic: string }[] = [];
      for (let idx = 0; idx < TOPICS.length; idx++) {
        const key = TOPICS[idx].key;
        setProgress(`解读进度 ${idx + 1}/${TOPICS.length}：${TOPICS[idx].label}…`);
        const r = await fetchOneTopicWithRetry(ziweiChart, key);
        results.push(r);
        // 主题之间留间隔，进一步降低触发限流的概率
        if (idx < TOPICS.length - 1) await new Promise(res => setTimeout(res, 800));
      }
      const messages = results.filter(m => m.content.trim());
      if (!messages.length) throw new Error('六大主题解读全部失败，请稍后重试');
      setProgress(`解读完成 ${messages.length}/${TOPICS.length} 章，正在排版…`);

      // 2) 报告接口排版成 HTML 字符串
      const reportRes = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chart, messages }),
      });
      if (!reportRes.ok) throw new Error('报告排版失败');
      const html = await reportRes.text();
      const name = (chart.birthInfo.name || '命主').replace(/[^\w一-龥-]/g, '');

      if (!asPdf) {
        // 直接下载 HTML
        const blob = new Blob([html], { type: 'text/html; charset=utf-8' });
        downloadBlob(blob, `ziwei-report-${name}.html`);
        setProgress('HTML 报告已下载');
        return;
      }

      // 3) PDF：把报告 HTML 挂到隐藏容器，交给 html2canvas + jsPDF
      setProgress('正在渲染 PDF…');
      const holder = document.createElement('div');
      holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:840px;z-index:-9999;pointer-events:none;';
      holder.innerHTML = html;
      document.body.appendChild(holder);
      try {
        const target = holder.querySelector('.wrap') as HTMLElement | null;
        if (!target) throw new Error('报告结构异常');
        const blob = await renderReportToPdf(target, info => {
          if (info.stage === 'render') setProgress(`正在渲染第 ${info.page}/${info.total} 段…`);
          else if (info.stage === 'done') setProgress(`PDF 已生成，共 ${info.page} 页`);
        });
        downloadBlob(blob, `ziwei-report-${name}.pdf`);
      } finally {
        holder.remove();
      }
    } catch (e) {
      console.error(e);
      alert('生成失败：' + (e instanceof Error ? e.message : '未知错误'));
      setProgress('');
    } finally {
      setFullRunning(false);
    }
  };

  const busy = downloading || interpreting || fullRunning;

  // ── 未起盘：展示出生信息表单 ──
  if (!chart) {
    return (
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '48px 20px' }}>
        <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>紫微斗数排盘</h1>
        <p style={{ color: '#888', marginBottom: 32, fontSize: 14, lineHeight: 1.7 }}>
          输入出生年月日时，开源排盘引擎即时生成命盘。
          <br />
          （本页为引擎 Demo，完整商业版界面不在开源范围；排盘内核完全开放。）
        </p>
        <BirthForm onSubmit={(info: BirthInfo) => setChart(generateChart(info))} />
      </main>
    );
  }

  // ── 已起盘：命盘 + 解读 ──
  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 10, alignItems: 'center' }}>
        <button
          type="button"
          onClick={() => { setChart(null); setSelectedPalace(null); setInterpretation(''); setReportMessages([]); }}
          disabled={busy}
          style={{
            padding: '6px 14px', cursor: busy ? 'not-allowed' : 'pointer',
            border: '1px solid #ccc', borderRadius: 8, background: 'transparent',
            opacity: busy ? 0.5 : 1,
          }}
        >
          ← 重新起盘
        </button>
        <button
          type="button"
          onClick={() => generateFullReport(true)}
          disabled={busy}
          title="一次生成全部六大主题，直接下载 PDF（约 2-4 分钟）"
          style={{
            padding: '7px 16px', cursor: busy ? 'not-allowed' : 'pointer',
            border: '1px solid #b48a3a', borderRadius: 8,
            background: 'rgba(180,138,58,0.16)', color: '#7a5c14', fontWeight: 600,
            opacity: busy ? 0.6 : 1,
          }}
        >
          {fullRunning ? '⏳ 生成中…' : '📄 一键生成完整报告（PDF）'}
        </button>
        <button
          type="button"
          onClick={() => generateFullReport(false)}
          disabled={busy}
          title="一次生成全部六大主题，下载 HTML 报告"
          style={{
            padding: '7px 16px', cursor: busy ? 'not-allowed' : 'pointer',
            border: '1px solid #b48a3a', borderRadius: 8,
            background: 'rgba(180,138,58,0.08)', color: '#8a6620',
            opacity: busy ? 0.6 : 1,
          }}
        >
          ⬇ 一键生成完整报告（HTML）
        </button>
        <button
          type="button"
          onClick={downloadReport}
          disabled={busy}
          title="用右侧已生成的解读生成报告（不重新解读）"
          style={{
            padding: '6px 14px', cursor: busy ? 'not-allowed' : 'pointer',
            border: '1px solid #ccc', borderRadius: 8,
            background: 'transparent', color: '#666',
            opacity: busy ? 0.5 : 1,
          }}
        >
          {downloading ? '生成中…' : '下载当前解读（HTML）'}
        </button>
      </div>
      <div style={{ fontSize: 12, color: '#999', marginBottom: 12, minHeight: 16 }}>
        {progress || '一键生成：无需逐个点主题，自动出齐 命格→性格→事业→财运→感情→健康 六章；PDF 直接下载。'}
      </div>

      <div
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]"
        style={{
          gap: 20, marginTop: 8, alignItems: 'start',
        }}
      >
        <ChartBoard chart={chart} onPalaceSelect={setSelectedPalace} />
        <InsightPanel chart={chart} selectedPalace={selectedPalace} onMessagesChange={handleMessagesChange} onBusyChange={handleBusyChange} />
      </div>
    </main>
  );
}
