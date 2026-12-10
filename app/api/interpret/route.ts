/**
 * POST /api/interpret
 *
 * 请求：{ chart: ZiweiChart, messages: [{role, content}] }
 * 响应：SSE  data: {"delta":{"text":"..."}}  ...  data: [DONE]
 *
 * 安全：命盘事实由服务端从请求中的 chart 编译（chart 本身是浏览器排盘结果）；
 *       API Key 只在服务端读取，绝不回传给前端。
 */

import { NextRequest } from 'next/server';
import type { ZiweiChart } from '@/lib/ziwei/types';
import {
  buildInterpretSystemPrompt,
} from '@/lib/ai/chart-facts';
import { extractJudgmentHit } from '@/lib/ai/judgment-retriever';
import type { TimeContext } from '@/lib/ai/judgment-retriever';
import type { TimeView } from '@/lib/ziwei/time-dims';
import {
  getRemoteChain,
  resolveWithFallback,
  LAST_RESOLVE_ERROR,
  type ChatMessage,
} from '@/lib/ai/provider';
import { generateLocalInterpretation } from '@/lib/ai/local-interpret';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// 用户要求"时间服从质量"：Ultra 550B 在累积上下文下单章可达 200–300 秒。
// Vercel Pro 单请求上限 800 秒，这里设 700 秒。
export const maxDuration = 700;

const MAX_MESSAGES = 40;
const MAX_CONTENT = 12_000;

export async function POST(req: NextRequest) {
  let body: { chart?: ZiweiChart; messages?: ChatMessage[]; topic?: string; timeContext?: TimeContext };
  try {
    body = await req.json();
  } catch {
    return jsonError('请求体不是合法 JSON', 400);
  }
  // 主题 key（overview/personality/career/wealth/love/health）——仅用于兜底分章，不进正文
  const topic = typeof body.topic === 'string' ? body.topic : undefined;

  // 时间维度上下文（可选）：来自 ChartBoard 当前七级维度状态。严格校验，非法值一律忽略（安全降级到本命口径）。
  const TIME_VIEWS: TimeView[] = ['mingpan', 'daxian', 'liunian', 'xiaoxian', 'liuyue', 'liuri', 'liushi'];
  const rawTc = body.timeContext;
  const timeContext: TimeContext | undefined = rawTc && TIME_VIEWS.includes(rawTc.view)
    ? {
        view: rawTc.view,
        liunianYear: Number.isInteger(rawTc.liunianYear) ? rawTc.liunianYear : new Date().getFullYear(),
        lunarMonth: Number.isInteger(rawTc.lunarMonth) ? Math.min(12, Math.max(1, rawTc.lunarMonth)) : 1,
        lunarDay: Number.isInteger(rawTc.lunarDay) ? Math.min(30, Math.max(1, rawTc.lunarDay)) : 1,
        hourBranch: Number.isInteger(rawTc.hourBranch) ? Math.min(11, Math.max(0, rawTc.hourBranch)) : 0,
      }
    : undefined;

  const chart = body.chart;
  if (!chart?.palaces || !chart?.birthInfo || !chart?.lunarInfo) {
    return jsonError('缺少有效命盘数据，请先在排盘页生成命盘', 400);
  }

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  if (!rawMessages.length) return jsonError('缺少对话内容', 400);

  const messages: ChatMessage[] = rawMessages
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_MESSAGES)
    .map(m => ({ role: m.role, content: m.content.slice(0, MAX_CONTENT) }));

  if (!messages.length) return jsonError('没有可用的对话内容', 400);

  const systemPrompt = buildInterpretSystemPrompt(chart, topic, timeContext);
  // 判语命中回执：让前端可见"本章解读由哪颗星、哪段古籍判语打底"（未命中则不加头）
  const judgmentHit = extractJudgmentHit(chart, topic, timeContext);
  const encoder = new TextEncoder();

  const remote = getRemoteChain();
  const resolved = remote.length
    ? await resolveWithFallback(
        remote,
        [{ role: 'system', content: systemPrompt }, ...messages],
      )
    : null;

  let text = resolved?.text ?? '';
  let providerId = resolved?.provider.id ?? 'local-facts';
  let providerName = resolved?.provider.name ?? '本地事实模板';
  if (!text) {
    const lastQuestion = [...messages].reverse().find(m => m.role === 'user')?.content ?? '';
    text = generateLocalInterpretation(chart, lastQuestion, topic);
    providerId = 'local-facts';
    providerName = '本地事实模板（兜底）';
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (let i = 0; i < text.length; i += 24) {
          controller.enqueue(encoder.encode(
            `data: ${JSON.stringify({ delta: { text: text.slice(i, i + 24) } })}\n\n`,
          ));
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-AI-Provider': providerId,
      'X-AI-Provider-Name': encodeURIComponent(providerName),
      'X-AI-Fallback': resolved ? 'no' : 'yes',
      'X-AI-Diag': encodeURIComponent(resolved ? '' : LAST_RESOLVE_ERROR).slice(0, 500),
      ...(judgmentHit ? { 'X-Judgment-Hit': encodeURIComponent(JSON.stringify(judgmentHit)) } : {}),
    },
  });
}

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}
