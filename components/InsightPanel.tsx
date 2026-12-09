'use client';
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { ZiweiChart, Palace } from '@/lib/ziwei/types';
import type { TimeView } from './TimeNav';
import { TOPICS, TOPIC_PROMPTS, type TopicKey } from '@/lib/ai/topics';
import { buildInterpretSystemPrompt } from '@/lib/ai/chart-facts';
import {
  loadByok, loadChat, saveChat, clearChat, chartFingerprint, type ChatTurn,
} from '@/lib/ai/byok';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  hidden?: boolean; // don't show user bubble for auto/topic messages
  /** 解读所属主题，用于报告按固定顺序重排（不影响显示） */
  topic?: string;
}

interface SelectedSiHua {
  starName: string;
  siHua: string;
  view: TimeView;
}

/** 时间维度切换上下文：由 ChartBoard 上抛，用于"解读随时序切换" */
export interface TimeContext {
  view: TimeView;
  label?: string;       // 大限 / 2026流年 / 小限 等可读标签
  anchor?: string;      // 当前落宫，如 "戌宫·丙"
  year?: number;
}

interface InsightPanelProps {
  chart: ZiweiChart;
  selectedPalace?: Palace | null;
  selectedSiHua?: SelectedSiHua | null;
  /** 可选：解读文字变化时通知父组件（用于报告下载）。不影响既有行为。 */
  onMessagesChange?: (messages: { role: 'user' | 'assistant'; content: string; topic?: string }[]) => void;
  /** 可选：正在生成解读时通知父组件，仅用于状态提示（不再锁顶部按钮）。 */
  onBusyChange?: (busy: boolean) => void;
  /** 父组件（一键生成）递增此值以取消侧栏正在进行的解读，避免并发打爆限流。 */
  cancelSignal?: number;
  /** 可选：当前时间维度，变化时注入一条时序解读（topic=timeview，不进报告）。 */
  timeContext?: TimeContext | null;
}


const PALACE_ROLES: Record<string, string> = {
  '命宫':   '自我、性格、先天格局',
  '兄弟宫': '兄弟关系、合伙人',
  '夫妻宫': '感情关系、婚姻状态',
  '子女宫': '子女缘分、下属关系',
  '财帛宫': '财运来源、收入方式',
  '疾厄宫': '身体健康、意外',
  '迁移宫': '外出机遇、人际格局',
  '交友宫': '朋友圈、贵人、小人',
  '官禄宫': '事业成就、社会地位',
  '田宅宫': '不动产、家庭环境',
  '福德宫': '精神享受、内心福分',
  '父母宫': '父母关系、文书契约',
};

/** Render AI markdown: **【Title】** → gold header, **bold** → strong */
function AiContent({ text, streaming }: { text: string; streaming?: boolean }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-0.5">
      {lines.map((line, i) => {
        const sectionMatch = line.match(/^\*\*【(.+?)】\*\*$/);
        if (sectionMatch) {
          return (
            <div key={i} className="pt-3 pb-0.5 first:pt-0">
              <span className="text-[11px] font-semibold tracking-wide" style={{ color: 'var(--t-gold)' }}>
                【{sectionMatch[1]}】
              </span>
            </div>
          );
        }
        if (line.trim() === '') return <div key={i} className="h-1" />;
        const parts = line.split(/\*\*(.+?)\*\*/);
        return (
          <div key={i} className="text-[11px] leading-relaxed" style={{ color: 'var(--t-text2)' }}>
            {parts.map((part, j) =>
              j % 2 === 0
                ? part
                : <strong key={j} className="font-medium" style={{ color: 'var(--t-text)' }}>{part}</strong>
            )}
          </div>
        );
      })}
      {streaming && (
        <span
          className="inline-block w-1.5 h-3 ml-0.5 animate-pulse rounded-sm align-middle"
          style={{ background: 'var(--t-gold)', opacity: 0.6 }}
        />
      )}
    </div>
  );
}

export default function InsightPanel({ chart, selectedPalace, selectedSiHua, onMessagesChange, onBusyChange, cancelSignal = 0, timeContext }: InsightPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTopic, setActiveTopic] = useState<string>('overview');
  const [byokOn, setByokOn] = useState(false);
  const messagesRef = useRef<Message[]>([]); // always-current copy for closures
  const loadingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoLoaded = useRef(false);
  const lastPalaceBranch = useRef<number | undefined>(undefined);
  const lastSiHuaKey = useRef<string | undefined>(undefined);
  const lastTimeKey = useRef<string | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fp = useMemo(() => chartFingerprint(chart), [chart]);

  // Keep refs in sync
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { loadingRef.current = loading; }, [loading]);
  useEffect(() => {
    onMessagesChange?.(messages.map(m => ({ role: m.role, content: m.content, topic: m.topic })));
    // 对话只存本机浏览器（隐私化），过滤掉流式中的空气泡
    if (messages.length) {
      const complete = messages.filter(m => m.content.trim()) as ChatTurn[];
      if (complete.length) saveChat(fp, complete);
    }
  }, [messages, onMessagesChange, fp]);

  // 生成状态变化时通知父组件（仅状态提示，不再锁顶部按钮）
  useEffect(() => {
    onBusyChange?.(loading);
  }, [loading, onBusyChange]);

  /** 取消当前解读：一键生成启动 / 用户点取消 / watchdog 超时 */
  const cancelCurrent = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (watchdogRef.current) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
    loadingRef.current = false;
    setLoading(false);
  }, []);

  // 父组件递增 cancelSignal 时中断侧栏请求（一键生成要独占 AI 通道）
  const lastCancelSignal = useRef(cancelSignal);
  useEffect(() => {
    if (cancelSignal === lastCancelSignal.current) return;
    lastCancelSignal.current = cancelSignal;
    cancelCurrent();
  }, [cancelSignal, cancelCurrent]);

  // 卸载时兜底清理，避免请求挂死
  useEffect(() => () => cancelCurrent(), [cancelCurrent]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // 读取 BYOK 状态 + 恢复本机对话；没有缓存才自动生成命格总览
  useEffect(() => {
    if (autoLoaded.current) return;
    autoLoaded.current = true;
    const cfg = loadByok();
    setByokOn(Boolean(cfg.enabled && cfg.apiKey && cfg.baseUrl && cfg.model));
    const cached = loadChat(fp);
    if (cached && cached.length) {
      setMessages(cached);
      messagesRef.current = cached;
      setActiveTopic('overview');
      return;
    }
    sendMessage(TOPIC_PROMPTS.overview, true, 'overview');
  }, [fp]); // eslint-disable-line react-hooks/exhaustive-deps

  // Inject palace analysis when palace selected
  useEffect(() => {
    if (!selectedPalace || selectedPalace.branch === lastPalaceBranch.current) return;
    lastPalaceBranch.current = selectedPalace.branch;

    const majorStars = selectedPalace.stars.filter(s => s.type === 'major');
    const starDesc = majorStars.length > 0
      ? majorStars.map(s => `${s.name}${s.siHua ? '化' + s.siHua : ''}`).join('、')
      : '空宫（借对宫）';
    const role = PALACE_ROLES[selectedPalace.name] ?? '';

    const prompt = `请重点分析【${selectedPalace.name}】（主管：${role}），该宫主星为${starDesc}，按以下结构输出：

**【宫位定性】**
${selectedPalace.name}在命盘中的意义，以及这种星曜配置的整体判断。

**【主星解读】**
主星在此宫的倪海厦体系解读，引用具体观点。

**【三方四正联动】**
三方四正宫位对此宫的影响。

**【实际建议】**
基于此宫的具体建议。`;

    sendMessage(prompt, true, `palace:${selectedPalace.name}`);
  }, [selectedPalace]); // eslint-disable-line react-hooks/exhaustive-deps

  // 注入四化飞化分析
  useEffect(() => {
    if (!selectedSiHua) return;
    const key = `${selectedSiHua.starName}-${selectedSiHua.siHua}-${selectedSiHua.view}`;
    if (key === lastSiHuaKey.current) return;
    lastSiHuaKey.current = key;

    // 找出该星所在宫位
    const palaceOfStar = chart.palaces.find(p =>
      p.stars.some(s => s.name === selectedSiHua.starName)
    );
    const palaceName = palaceOfStar?.name ?? '未知宫位';
    const viewLabel = selectedSiHua.view === 'daxian' ? '大限' : '流年';

    const prompt = `请分析【${viewLabel}${selectedSiHua.starName}化${selectedSiHua.siHua}】的飞化影响，按以下结构输出：

**【化${selectedSiHua.siHua}基本含义】**
化${selectedSiHua.siHua}在倪海厦体系中的核心含义，以及${selectedSiHua.starName}化${selectedSiHua.siHua}的特殊含义。

**【落宫影响】**
${selectedSiHua.starName}化${selectedSiHua.siHua}落在【${palaceName}】，该宫主管的领域受到何种影响，倪师如何解读。

**【三方四正飞化路径】**
化${selectedSiHua.siHua}入${palaceName}后，对其三方四正（对宫、两个三合宫）的联动影响。

**【当前运势影响】**
在${viewLabel}时间维度下，此化${selectedSiHua.siHua}对命主近期运势的具体影响。

**【实际建议】**
基于此四化的具体可操作建议。`;

    sendMessage(prompt, true, 'sihua');
  }, [selectedSiHua]); // eslint-disable-line react-hooks/exhaustive-deps

  // 时间维度切换（大限/流年/小限/流月/流日/流时）→ 注入一条时序解读
  useEffect(() => {
    if (!timeContext || timeContext.view === 'mingpan') return;
    const key = `${timeContext.view}-${timeContext.label}-${timeContext.anchor ?? ''}`;
    if (key === lastTimeKey.current) return;
    lastTimeKey.current = key;
    const labelText = timeContext.label || ({
      daxian: '大限', liunian: '流年', xiaoxian: '小限',
      liuyue: '流月', liuri: '流日', liushi: '流时', mingpan: '本命',
    } as Record<string, string>)[timeContext.view] || '当前时段';
    const prompt = `当前查看的时间维度是【${labelText}】${timeContext.anchor ? `，命宫落 ${timeContext.anchor}` : ''}。请基于这个时间维度下的宫位与四化叠加，用 4 个小节解读：

**【本时段格局】**
这个时间维度下命盘呈现的整体状态。

**【重点宫位】**
落宫与四化最值得关注的 2-3 个宫位及其含义。

**【实际影响】**
对事业、财运、感情或健康的具体影响（择相关者展开）。

**【应对建议】**
这个时段的行动建议。

注意：文字解读不逐日/逐时变化，聚焦该时段的整体趋势即可。`;
    sendMessage(prompt, true, 'timeview');
  }, [timeContext]); // eslint-disable-line react-hooks/exhaustive-deps

  /** BYOK：从浏览器直连用户自己的 OpenAI 兼容端点，密钥不出本机 */
  const streamByok = async (
    apiMessages: { role: 'user' | 'assistant'; content: string }[],
    topic: string,
    controller: AbortController,
  ) => {
    const cfg = loadByok();
    try {
      const system = buildInterpretSystemPrompt(chart);
      const res = await fetch(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          messages: [
            { role: 'system', content: system },
            ...apiMessages.slice(-20).map(m => ({ role: m.role, content: m.content.slice(0, 12000) })),
          ],
          stream: true,
          temperature: 0.7,
          max_tokens: 4096,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error(`模型服务返回 ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let assistantText = '';
      let buffer = '';
      setMessages(prev => [...prev, { role: 'assistant', content: '', topic }]);

      const applyLine = (raw: string) => {
        const line = raw.trim();
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') return;
        try {
          // 标准 OpenAI 兼容：choices[0].delta.content；兼容本站 delta.text
          const json = JSON.parse(payload);
          const delta = json.choices?.[0]?.delta?.content ?? json.delta?.text ?? '';
          if (!delta) return;
          assistantText += delta;
          setMessages(prev => {
            const updated = [...prev];
            updated[updated.length - 1] = { role: 'assistant', content: assistantText, topic };
            return updated;
          });
        } catch { /* 心跳行忽略 */ }
      };

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value ?? new Uint8Array(), { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) applyLine(line);
        if (done) break;
      }
      if (buffer.trim()) applyLine(buffer);
    } catch (e) {
      if (controller.signal.aborted) return;
      setMessages(prev => [...prev, { role: 'assistant', content: '自有模型调用失败，请检查接口地址、密钥和模型名是否正确（密钥仅存本机，不会上传）。' }]);
    } finally {
      if (watchdogRef.current) { clearTimeout(watchdogRef.current); watchdogRef.current = null; }
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
      loadingRef.current = false;
    }
  };

  const streamResponse = async (
    apiMessages: { role: 'user' | 'assistant'; content: string }[],
    topic: string,
    controller: AbortController,
  ) => {
    try {
      const res = await fetch('/api/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chart, topic, messages: apiMessages }),
        signal: controller.signal,
      });
      if (res.status === 404) throw new Error('api-missing');
      if (!res.ok) throw new Error('请求失败');
      if (!res.body) throw new Error('无响应流');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let assistantText = '';
      let buffer = '';

      setMessages(prev => [...prev, { role: 'assistant', content: '', topic }]);

      const applyLine = (raw: string) => {
        const line = raw.trim();
        if (!line.startsWith('data: ')) return;
        const data = line.slice(6).trim();
        if (data === '[DONE]') return;
        try {
          const delta = JSON.parse(data).delta?.text ?? '';
          if (!delta) return;
          assistantText += delta;
          setMessages(prev => {
            const updated = [...prev];
            updated[updated.length - 1] = { role: 'assistant', content: assistantText, topic };
            return updated;
          });
        } catch { /* skip */ }
      };

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value ?? new Uint8Array(), { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) applyLine(line);
        if (done) break;
      }
      if (buffer.trim()) applyLine(buffer);
    } catch (e) {
      // 主动取消（一键生成接管 / 用户取消 / 超时）不算失败，不追加报错气泡
      if (controller.signal.aborted) return;
      const missing = e instanceof Error && e.message === 'api-missing';
      setMessages(prev => [...prev, { role: 'assistant', content: missing ? '开源版不含 AI 解读接口（/api/interpret），需要你自己实现后才能用，详见 README「快速开始」。排盘本身不需要任何 API Key。' : '解读失败，请稍后重试。' }]);
    } finally {
      if (watchdogRef.current) {
        clearTimeout(watchdogRef.current);
        watchdogRef.current = null;
      }
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
      loadingRef.current = false;
    }
  };

  const sendMessage = (text: string, hidden = false, topic = 'custom') => {
    if (!text.trim() || loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);

    const userMsg: Message = { role: 'user', content: text, hidden, topic };
    // Capture current messages synchronously via ref (avoids stale closure)
    const apiMessages = [...messagesRef.current, userMsg].map(m => ({
      role: m.role,
      content: m.content,
    }));

    setMessages(prev => [...prev, userMsg]);
    setInput('');

    const controller = new AbortController();
    abortRef.current = controller;
    // Ultra 正常一章约 4-5 分钟；12 分钟仍无响应就自动放手，杜绝"永远转圈、按钮全灰"。
    watchdogRef.current = setTimeout(() => {
      if (!loadingRef.current) return;
      setMessages(prev => [...prev, { role: 'assistant', content: '本次解读超时已自动取消，可重试或直接使用顶部「一键生成完整报告」。' }]);
      cancelCurrent();
    }, 12 * 60 * 1000);
    if (byokOn) streamByok(apiMessages, topic, controller);
    else streamResponse(apiMessages, topic, controller);
  };

  /** 清空本机对话：仅清本命盘，不影响其他盘 */
  const handleClearChat = useCallback(() => {
    cancelCurrent();
    clearChat(fp);
    setMessages([]);
    messagesRef.current = [];
    lastPalaceBranch.current = undefined;
    lastSiHuaKey.current = undefined;
    lastTimeKey.current = undefined;
    sendMessage(TOPIC_PROMPTS.overview, true, 'overview');
  }, [fp, cancelCurrent]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTopicClick = (topicKey: TopicKey) => {
    if (loadingRef.current) return;
    setActiveTopic(topicKey);
    sendMessage(TOPIC_PROMPTS[topicKey], true, topicKey);
  };

  const handleSend = () => {
    sendMessage(input);
  };

  return (
    <div className="flex flex-col h-[min(44rem,80dvh)] min-h-0 min-w-0 rounded-xl overflow-hidden card-glass">

      {/* ── Topic buttons ── */}
      <div className="flex-shrink-0 px-2 pt-2.5 pb-2" style={{ borderBottom: '1px solid var(--t-border)' }}>
        <div className="grid grid-cols-6 gap-1">
          {TOPICS.map(t => {
            const isActive = activeTopic === t.key;
            return (
              <button
                key={t.key}
                onClick={() => handleTopicClick(t.key)}
                disabled={loading}
                className="py-1.5 text-[10px] font-medium rounded-lg transition-all duration-150 disabled:opacity-40"
                style={{
                  background: isActive ? 'rgba(212,168,67,0.12)' : 'transparent',
                  border: `1px solid ${isActive ? 'rgba(212,168,67,0.3)' : 'var(--t-border)'}`,
                  color: isActive ? 'var(--t-gold)' : 'var(--t-faint)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-[9px]" style={{ color: 'var(--t-faint)' }}>
            {byokOn ? '● 自有模型 · 密钥仅存本机' : '○ 平台模型'}
            <span className="ml-1.5">· 对话仅存本机</span>
          </span>
          <button
            type="button"
            onClick={handleClearChat}
            className="text-[9px] px-1.5 py-0.5 rounded transition-colors"
            style={{ border: '1px solid var(--t-border)', color: 'var(--t-faint)' }}
          >清空对话</button>
        </div>
        {loading && (
          <button
            type="button"
            onClick={cancelCurrent}
            className="mt-1.5 w-full py-1 text-[10px] rounded-lg transition-colors"
            style={{ border: '1px solid rgba(200,60,60,0.35)', color: '#c66', background: 'rgba(200,60,60,0.06)' }}
          >
            ■ 取消本次解读（顶部一键生成会自动取消）
          </button>
        )}
      </div>

      {/* ── Messages ── */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 min-h-0">

        {/* Loading state before first message */}
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="text-4xl mb-3" style={{ color: 'var(--t-gold)', opacity: 0.1 }}>✦</div>
            <p className="text-[10px] animate-pulse" style={{ color: 'var(--t-faint)' }}>命格解读生成中…</p>
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg, i) => {
            if (msg.role === 'user' && msg.hidden) return null;

            if (msg.role === 'user') {
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-end"
                >
                  <div
                    className="max-w-[85%] rounded-xl px-3 py-2 text-[11px]"
                    style={{
                      background: 'rgba(212,168,67,0.08)',
                      border: '1px solid rgba(212,168,67,0.18)',
                      color: 'var(--t-gold)',
                    }}
                  >
                    {msg.content}
                  </div>
                </motion.div>
              );
            }

            // Assistant message
            const isLastMsg = i === messages.length - 1;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div
                  className="text-[9px] tracking-widest mb-2 flex items-center gap-1.5"
                  style={{ color: 'var(--t-faint)' }}
                >
                  <span style={{ color: 'var(--t-gold)', opacity: 0.4 }}>✦</span>
                  命理解读
                </div>
                <AiContent text={msg.content} streaming={loading && isLastMsg} />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* ── Input ── */}
      <div className="flex-shrink-0 px-3 pb-3 pt-2" style={{ borderTop: '1px solid var(--t-border)' }}>
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSend()}
            placeholder="继续追问，如：今年适合换工作吗？"
            disabled={loading}
            className="flex-1 rounded-lg px-3 py-2 text-[11px] focus:outline-none transition-colors"
            style={{
              background: 'var(--t-card)',
              border: '1px solid var(--t-border)',
              color: 'var(--t-text)',
            }}
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="px-3 py-2 rounded-lg text-[11px] font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed"
            style={{
              background: 'rgba(212,168,67,0.15)',
              border: '1px solid rgba(212,168,67,0.25)',
              color: 'var(--t-gold)',
            }}
          >
            {loading ? '…' : '追问'}
          </button>
        </div>
      </div>

    </div>
  );
}
