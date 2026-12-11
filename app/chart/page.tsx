'use client';
import { useState, useCallback, useRef } from 'react';
import BirthForm from '@/components/BirthForm';
import ChartBoard from '@/components/ChartBoard';
import type { TimeContextValue } from '@/components/ChartBoard';
import InsightPanel from '@/components/InsightPanel';
import FiveDimRadar from '@/components/FiveDimRadar';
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
  // 当前时间维度（由 ChartBoard 上抛），供判语导播按流日/流月等命宫落宫主星命中
  const [timeContext, setTimeContext] = useState<TimeContextValue | null>(null);
  const handleTimeContext = useCallback((ctx: TimeContextValue) => setTimeContext(ctx), []);
  // 携带 topic 的结构化解读，交给报告接口按固定主题顺序重排
  const [reportMessages, setReportMessages] = useState<{ role: string; content: string; topic?: string }[]>([]);
  // 兼容旧逻辑保留 interpretation（不再用于拼报告，仅占位以便回滚）
  const [interpretation, setInterpretation] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [interpreting, setInterpreting] = useState(false);
  const [fullRunning, setFullRunning] = useState(false);
  const [progress, setProgress] = useState('');
  // 一键生成可能长时间重试；用户可随时点"停止生成"中断，避免死等
  const stopRef = useRef(false);
  // 侧栏 InsightPanel 挂载时会自动生成「命格总览」，Ultra 模型一度要 4 分钟以上。
  // 期间侧栏 loading=true 会把顶部所有按钮一起锁死。点一键生成时发这个信号取消侧栏请求。
  const [panelCancelSignal, setPanelCancelSignal] = useState(0);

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
   * 与「逐个点击」完全同源：conversation 是累积的全部历史消息，
   * 每次请求都带上它，上下文越滚越大 —— 这正是逐个点内容丰富、一键空洞的根因差异。
   * 通过响应头 X-AI-Fallback 判断是否走了本地兜底，供质量门禁使用。
   */
  const fetchOneTopic = async (
    ziweiChart: ZiweiChart,
    topic: TopicKey,
    conversation: { role: string; content: string }[],
  ): Promise<{ role: 'assistant'; content: string; topic: string; fallback: boolean }> => {
    const prompt = TOPIC_PROMPTS[topic];
    const apiMessages = [...conversation, { role: 'user', content: prompt }];
    const res = await fetch('/api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chart: ziweiChart,
        topic,
        messages: apiMessages,
      }),
    });
    if (!res.ok || !res.body) throw new Error(`${topic} 解读失败`);
    const fallback = res.headers.get('X-AI-Fallback') === 'yes';
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value ?? new Uint8Array(), { stream: true });
      // 半行必须留到下一个 chunk 拼接，否则 JSON 被切断整段丢失
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (data === '[DONE]') continue;
        try {
          const delta = JSON.parse(data).delta?.text ?? '';
          text += delta;
        } catch { /* 忽略非 JSON 心跳行 */ }
      }
      if (done) break;
    }
    if (buffer.trim().startsWith('data: ')) {
      const data = buffer.trim().slice(6).trim();
      if (data !== '[DONE]') {
        try { text += JSON.parse(data).delta?.text ?? ''; } catch { /* ignore */ }
      }
    }
    const content = text.trim();
    if (!content) throw new Error(`${topic} 解读为空`);
    return { role: 'assistant', content, topic, fallback };
  };

  /**
   * 质量门禁：判断一段解读是否"合格可用"。
   * 合格标准（对应逐个点时人眼判断）：
   *  1. 必须命中真 AI（非本地兜底）
   *  2. 字数达标（真 AI 单章通常 800+ 字，兜底很短）
   *  3. 至少 2 个实质小节标题 **【xxx】**
   *  4. 无提示词回显残片（"按以下结构输出""用一句话概括"等）
   * 不合格 → 重试，绝不把兜底/空壳内容塞进报告。
   */
  const isContentGood = (content: string, fallback: boolean): boolean => {
    if (fallback) return false;
    // 质量优先：正文至少 1200 字、至少 4 个实质小节（对应系统提示里"每章≥1500字"的要求）
    if (content.length < 1200) return false;
    const sections = (content.match(/\*\*【[^】]{2,}】\*\*/g) || []).length;
    if (sections < 4) return false;
    if (/按以下结构输出|请生成命格总览|请深度分析|请分析健康|用一句话概括这个命盘/.test(content)) return false;
    return true;
  };

  /**
   * 单主题「质量门禁 + 重试」：不合格就一直重试，不往下走。
   * 每次重试间隔递增，降低免费模型限流概率；最多 MAX 次后抛错（由上层决定如何提示），
   * 绝不静默塞兜底 —— 这是用户明确要求的"不符合就一直在等，不往下进行"。
   */
  const fetchOneTopicWithRetry = async (
    ziweiChart: ZiweiChart,
    topic: TopicKey,
    conversation: { role: string; content: string }[],
  ): Promise<{ role: 'assistant'; content: string; topic: string }> => {
    // 用户要求：不合格就一直等，不往下走。上限设很大（等价于无限重试），
    // 退避封顶 15s，避免免费模型限流时把请求打爆；用户可随时点"停止生成"中断。
    const MAX_RETRY = 100;
    let lastContent = '';
    for (let attempt = 0; attempt < MAX_RETRY; attempt++) {
      if (stopRef.current) throw new Error('已手动停止生成');
      try {
        const r = await fetchOneTopic(ziweiChart, topic, conversation);
        lastContent = r.content;
        if (isContentGood(r.content, r.fallback)) {
          return { role: 'assistant', content: r.content, topic: r.topic };
        }
        console.warn(`[门禁] ${topic} 第 ${attempt + 1} 次不合格（fallback=${r.fallback}, len=${r.content.length}），重试…`);
      } catch (e) {
        console.warn(`[门禁] ${topic} 第 ${attempt + 1} 次失败：`, e);
      }
      if (attempt < MAX_RETRY - 1) {
        await new Promise(res => setTimeout(res, Math.min(2000 * (attempt + 1), 15_000)));
      }
    }
    // 理论不会到达（100 次 ≈ 数小时）；真到了就明确报错，绝不塞兜底
    throw new Error(`${topic} 连续 ${MAX_RETRY} 次未生成合格内容${lastContent ? `（最后长度 ${lastContent.length}）` : ''}`);
  };

  /**
   * 一键生成：完全复刻"逐个点击"——串行 + 累积上下文 + 质量门禁 → 报告排版 → 下载。
   * 任一章不合格就原地重试，绝不带着空壳往下走、绝不静默塞兜底。
   */
  const generateFullReport = async (asPdf: boolean) => {
    // 侧栏正在自动解读不再阻塞一键生成：先取消侧栏请求，再独占解读通道。
    if (!chart || fullRunning || downloading) return;
    stopRef.current = false;
    setPanelCancelSignal(n => n + 1);
    setFullRunning(true);
    setProgress('正在生成六大主题解读（逐个进行，每章合格才继续；网络慢时会持续重试）…');
    try {
      const ziweiChart = chart;
      // 累积对话链：与 InsightPanel.sendMessage 的 [...messagesRef.current, userMsg] 同源。
      // 每章把「prompt + AI 回答」都追加，下一章带着全部历史请求 —— 上下文越滚越丰富。
      const conversation: { role: string; content: string }[] = [];
      const results: { role: 'assistant'; content: string; topic: string }[] = [];
      for (let idx = 0; idx < TOPICS.length; idx++) {
        const key = TOPICS[idx].key;
        const label = TOPICS[idx].label;
        const prompt = TOPIC_PROMPTS[key];
        setProgress(`解读进度 ${idx + 1}/${TOPICS.length}：${label}（逐章校验，合格才继续）…`);
        const r = await fetchOneTopicWithRetry(ziweiChart, key, conversation);
        results.push(r);
        // 关键：把这一问一答追加进累积链，供后续主题使用（等价于逐个点击的历史）
        conversation.push({ role: 'user', content: prompt });
        conversation.push({ role: 'assistant', content: r.content });
        if (idx < TOPICS.length - 1) await new Promise(res => setTimeout(res, 1000));
      }
      const messages = results.filter(m => m.content.trim());
      if (messages.length !== TOPICS.length) throw new Error('部分主题未生成合格内容，请重试');
      setProgress(`解读完成 ${messages.length}/${TOPICS.length} 章（全部合格），正在排版…`);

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

  // 顶部按钮只被「下载中 / 一键生成中」锁住。
  // 侧栏单个主题解读（interpreting）不再锁按钮：Ultra 一章要数分钟，
  // 否则用户一进页面就看到所有按钮灰掉、以为坏了；点一键会主动取消侧栏任务。
  const busy = downloading || fullRunning;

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
        {fullRunning && (
          <button
            type="button"
            onClick={() => { stopRef.current = true; setProgress('正在停止…当前章节结束后立即中断'); }}
            style={{
              padding: '7px 16px', cursor: 'pointer',
              border: '1px solid #c44', borderRadius: 8,
              background: 'rgba(200,60,60,0.10)', color: '#a22', fontWeight: 600,
            }}
          >
            ■ 停止生成
          </button>
        )}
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
        {progress || (interpreting
          ? '侧栏正在解读「命格总览」（Ultra 模型可能需要几分钟）；顶部按钮可随时点击，点一键生成会自动取消侧栏任务。'
          : '一键生成：无需逐个点主题，自动出齐 命格→性格→事业→财运→感情→健康 六章；PDF 直接下载。')}
      </div>

      <div
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]"
        style={{
          gap: 20, marginTop: 8, alignItems: 'start',
        }}
      >
        <ChartBoard chart={chart} onPalaceSelect={setSelectedPalace} onTimeContextChange={handleTimeContext} />
        <div className="flex flex-col gap-3">
          <FiveDimRadar chart={chart} />
          <InsightPanel chart={chart} selectedPalace={selectedPalace} timeContext={timeContext} onMessagesChange={handleMessagesChange} onBusyChange={handleBusyChange} cancelSignal={panelCancelSignal} />
        </div>
      </div>
    </main>
  );
}
