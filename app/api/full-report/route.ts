/**
 * POST /api/full-report —— 一键全主题解读
 *
 * 请求：{ chart: ZiweiChart }
 * 响应：{ messages: [{role:'assistant', topic, content}], generated: n, fallback: n }
 *
 * 设计要点：
 *  1. 一次请求生成全部 6 个主题（命格/性格/事业/财运/感情/健康），
 *     用户无需逐个点按钮。
 *  2. 并发度固定为 2 —— 免费模型并发太大会 429 限流；2 路并发实测稳定。
 *  3. 任一主题失败自动走本地事实模板兜底，保证 6 章齐全（报告不会缺章节）。
 *  4. 与 /api/interpret 共用同一套 provider、事实编译器和 prompt，
 *     不重复实现解读逻辑；本端点只负责"批量调度"。
 *
 * 生成的 messages 交给 /api/report 排版成最终 HTML/PDF。
 */

import { NextRequest } from 'next/server';
import type { ZiweiChart } from '@/lib/ziwei/types';
import {
  buildInterpretSystemPrompt,
} from '@/lib/ai/chart-facts';
import {
  getRemoteChain,
  resolveWithFallback,
  type ChatMessage,
} from '@/lib/ai/provider';
import { generateLocalInterpretation } from '@/lib/ai/local-interpret';
import { TOPICS, TOPIC_PROMPTS, type TopicKey } from '@/lib/ai/topics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// 6 主题分 3 批、每批最多 ~90 秒，留足余量（Pro 版上限 800 秒）。
export const maxDuration = 600;

const CONCURRENCY = 2;

interface Generated {
  topic: TopicKey;
  content: string;
  fallback: boolean;
}

/** 单主题：远端优先，失败/空内容走本地兜底 */
async function generateOne(
  chart: ZiweiChart,
  topic: TopicKey,
): Promise<Generated> {
  // 判语导播：每章按自己的 topic 构造 prompt，命中对应宫主星判语
  const systemPrompt = buildInterpretSystemPrompt(chart, topic);
  const question = TOPIC_PROMPTS[topic];
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: question },
  ];

  const remote = getRemoteChain();
  const resolved = remote.length ? await resolveWithFallback(remote, messages) : null;
  if (resolved?.text?.trim()) {
    return { topic, content: resolved.text.trim(), fallback: false };
  }
  return { topic, content: generateLocalInterpretation(chart, question), fallback: true };
}

/** 限制并发的批次调度：任何时刻最多 limit 个任务在跑 */
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = next++;
      if (idx >= items.length) break;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

function isValidChart(c: unknown): c is ZiweiChart {
  const chart = c as ZiweiChart | null;
  return !!chart && Array.isArray(chart.palaces) && !!chart.birthInfo && !!chart.lunarInfo;
}

export async function POST(req: NextRequest) {
  let body: { chart?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: '请求体不是合法 JSON' }, { status: 400 });
  }
  if (!isValidChart(body.chart)) {
    return Response.json({ error: '缺少有效命盘数据，请先在排盘页生成命盘' }, { status: 400 });
  }

  const chart = body.chart;
  const keys = TOPICS.map(t => t.key);

  const generated = await mapWithConcurrency(keys, CONCURRENCY, key =>
    generateOne(chart, key),
  );

  // 输出顺序无关紧要：/api/report 会按 TOPIC_ORDER 重排成报告章节顺序
  const messages = generated.map(g => ({
    role: 'assistant' as const,
    topic: g.topic,
    content: g.content,
  }));

  return Response.json({
    messages,
    generated: generated.filter(g => !g.fallback).length,
    fallback: generated.filter(g => g.fallback).length,
  }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
