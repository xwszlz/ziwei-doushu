'use client';
import { useState, useCallback } from 'react';
import BirthForm from '@/components/BirthForm';
import ChartBoard from '@/components/ChartBoard';
import InsightPanel from '@/components/InsightPanel';
import { generateChart } from '@/lib/ziwei/algorithm';
import type { BirthInfo, ZiweiChart, Palace } from '@/lib/ziwei/types';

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
  // 新：携带 topic 的结构化解读，交给报告接口按固定主题顺序重排
  const [reportMessages, setReportMessages] = useState<{ role: string; content: string; topic?: string }[]>([]);
  // 兼容旧逻辑保留 interpretation（不再用于拼报告，仅占位以便回滚）
  const [interpretation, setInterpretation] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [interpreting, setInterpreting] = useState(false);

  const handleMessagesChange = useCallback((msgs: { role: string; content: string; topic?: string }[]) => {
    setReportMessages(msgs);
    setInterpretation(msgs.filter(m => m.role === 'assistant').map(m => m.content).join('\n\n---\n\n'));
  }, []);

  const handleBusyChange = useCallback((busy: boolean) => {
    setInterpreting(busy);
  }, []);

  const downloadReport = async () => {
    if (!chart || downloading || interpreting) return;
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
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, alignItems: 'center' }}>
        <button
          type="button"
          onClick={() => { setChart(null); setSelectedPalace(null); setInterpretation(''); setReportMessages([]); }}
          style={{
            padding: '6px 14px', cursor: 'pointer',
            border: '1px solid #ccc', borderRadius: 8, background: 'transparent',
          }}
        >
          ← 重新起盘
        </button>
        <button
          type="button"
          onClick={downloadReport}
          disabled={downloading || interpreting}
          title={interpreting ? '解读生成中，请稍候再下载' : '按固定章节顺序生成完整报告'}
          style={{
            padding: '6px 14px', cursor: (downloading || interpreting) ? 'not-allowed' : 'pointer',
            border: '1px solid #b48a3a', borderRadius: 8,
            background: 'rgba(180,138,58,0.08)', color: '#8a6620',
            opacity: (downloading || interpreting) ? 0.6 : 1,
          }}
        >
          {downloading ? '生成中…' : interpreting ? '解读生成中…' : '⬇ 下载命盘报告'}
        </button>
        <span style={{ fontSize: 12, color: '#999' }}>
          {interpreting
            ? '解读完成后即可下载，报告按 命格→性格→事业→财运→感情→健康 固定顺序排版'
            : '下载 HTML 后可用浏览器「打印 → 另存为 PDF」'}
        </span>
      </div>

      <div
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]"
        style={{
          gap: 20, marginTop: 16, alignItems: 'start',
        }}
      >
        <ChartBoard chart={chart} onPalaceSelect={setSelectedPalace} />
        <InsightPanel chart={chart} selectedPalace={selectedPalace} onMessagesChange={handleMessagesChange} onBusyChange={handleBusyChange} />
      </div>
    </main>
  );
}
