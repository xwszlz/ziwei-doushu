/**
 * POST /api/heming
 *
 * 请求：{ chartA: ZiweiChart, chartB: ZiweiChart, question?: string }
 * 响应：SSE  data: {"delta":{"text":"..."}}  ...  data: [DONE]
 *
 * 与 /api/interpret 共用同一套 provider 与事实编译器，
 * 两份命盘都只作为既定事实注入，模型不做排盘。
 */

import { NextRequest } from 'next/server';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { buildHemingSystemPrompt } from '@/lib/ai/chart-facts';
import {
  getRemoteChain,
  resolveWithFallback,
} from '@/lib/ai/provider';
import { generateLocalHeming } from '@/lib/ai/local-interpret';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// 合盘解读同走远端模型，留足 300 秒（Pro 版上限 800 秒）。
export const maxDuration = 300;

function isValidChart(c: unknown): c is ZiweiChart {
  const chart = c as ZiweiChart | null;
  return !!chart && Array.isArray(chart.palaces) && !!chart.birthInfo && !!chart.lunarInfo;
}

export async function POST(req: NextRequest) {
  let body: { chartA?: unknown; chartB?: unknown; question?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: '请求体不是合法 JSON' }, { status: 400 });
  }

  if (!isValidChart(body.chartA) || !isValidChart(body.chartB)) {
    return Response.json({ error: '缺少有效的双方命盘，请先在排盘页生成' }, { status: 400 });
  }

  const question = typeof body.question === 'string' ? body.question.slice(0, 4000) : undefined;

  const systemPrompt = buildHemingSystemPrompt(body.chartA, body.chartB, question);
  const encoder = new TextEncoder();

  const remote = getRemoteChain();
  const userText = question || '请基于以上两份命盘，分析我们的相处格局并给出建议。';
  const resolved = remote.length
    ? await resolveWithFallback(
        remote,
        [{ role: 'system', content: systemPrompt }, { role: 'user', content: userText }],
      )
    : null;

  let text = resolved?.text ?? '';
  let providerId = resolved?.provider.id ?? 'local-facts';
  let providerName = resolved?.provider.name ?? '本地事实模板';
  if (!text) {
    text = generateLocalHeming(body.chartA, body.chartB, question);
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
    },
  });
}
