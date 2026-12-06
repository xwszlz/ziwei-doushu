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
import {
  getRemoteChain,
  resolveWithFallback,
  LAST_RESOLVE_ERROR,
  type ChatMessage,
} from '@/lib/ai/provider';
import { generateLocalInterpretation } from '@/lib/ai/local-interpret';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// OpenRouter 免费模型单次解读实测 40-50 秒；Pro 版上限 800 秒，这里留 300 秒足够。
export const maxDuration = 300;

const MAX_MESSAGES = 40;
const MAX_CONTENT = 12_000;

export async function POST(req: NextRequest) {
  let body: { chart?: ZiweiChart; messages?: ChatMessage[] };
  try {
    body = await req.json();
  } catch {
    return jsonError('请求体不是合法 JSON', 400);
  }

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

  const systemPrompt = buildInterpretSystemPrompt(chart);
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
    text = generateLocalInterpretation(chart, lastQuestion);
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
      // 诊断用：只暴露「是否读到 Key / 链路名 / 失败原因」，绝不回显 Key 本身。
      'X-Diag-Key': process.env.OPENROUTER_API_KEY ? 'set' : 'missing',
      'X-Diag-Chain': process.env.AI_PROVIDER_CHAIN || 'unset',
      'X-Diag-Model': process.env.OPENROUTER_MODEL || '(default)',
      'X-Diag-Error': encodeURIComponent(LAST_RESOLVE_ERROR || 'none'),
    },
  });
}

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}
