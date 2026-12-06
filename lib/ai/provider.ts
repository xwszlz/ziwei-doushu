/**
 * AI Provider 抽象层（OpenAI 兼容协议）
 *
 * 默认链路由 AI_PROVIDER_CHAIN 决定，例如：
 *   AI_PROVIDER_CHAIN=openrouter,local
 * 表示先用 OpenRouter 免费模型，失败后回退到本地事实模板。
 * 密钥只从服务端环境变量读取，绝不经过前端、不写入代码或日志。
 */

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  keyVar?: string;
  headers?: Record<string, string>;
}

export interface ResolveResult {
  text: string;
  provider: ProviderConfig;
}

/** 最近一次链路失败的诊断信息（已截断，不含密钥） */
export let LAST_RESOLVE_ERROR = '';

/** 配置缺失时抛出的错误，供兼容旧调用方使用 */
export class ProviderNotConfiguredError extends Error {
  constructor(public detail: string) {
    super(detail);
    this.name = 'ProviderNotConfiguredError';
  }
}

export const LOCAL_CONFIG: ProviderConfig = {
  id: 'local-facts',
  name: '本地事实模板',
  baseUrl: '',
  apiKey: 'local',
  model: 'local-facts',
};

const PRESETS: Record<string, Omit<ProviderConfig, 'apiKey'> & { keyVar: string }> = {
  openrouter: {
    id: 'openrouter-nemotron-free',
    name: 'OpenRouter · Nemotron 3 Ultra (free)',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: process.env.OPENROUTER_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b:free',
    keyVar: 'OPENROUTER_API_KEY',
    headers: {
      'HTTP-Referer': process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
      'X-Title': 'ziwei-doushu',
    },
  },
  bailian: {
    id: 'bailian',
    name: '阿里云百炼',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: process.env.AI_MODEL || 'qwen-plus',
    keyVar: 'BAILIAN_API_KEY',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: process.env.AI_MODEL || 'deepseek-chat',
    keyVar: 'DEEPSEEK_API_KEY',
  },
  moonshot: {
    id: 'moonshot',
    name: 'Moonshot',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: process.env.AI_MODEL || 'moonshot-v1-8k',
    keyVar: 'MOONSHOT_API_KEY',
  },
  glm: {
    id: 'glm-flash',
    name: '智谱 GLM-4.7-Flash',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: process.env.AI_MODEL || 'glm-4.7-flash',
    keyVar: 'BIGMODEL_API_KEY',
  },
  qianfan: {
    id: 'qianfan-ernie-speed',
    name: '百度千帆 ERNIE-Speed',
    baseUrl: 'https://qianfan.baidubce.com/v2',
    model: process.env.AI_MODEL || 'ernie-speed-8k',
    keyVar: 'QIANFAN_API_KEY',
  },
  custom: {
    id: 'custom',
    name: '自定义兼容端点',
    baseUrl: process.env.CUSTOM_BASE_URL || '',
    model: process.env.CUSTOM_MODEL || '',
    keyVar: 'CUSTOM_API_KEY',
  },
};

function chainNames(): string[] {
  const raw = process.env.AI_PROVIDER_CHAIN;
  if (raw) {
    return raw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  }
  const single = (process.env.AI_PROVIDER || '').toLowerCase();
  return single ? [single, 'local'] : ['local'];
}

function configured(name: string): ProviderConfig | null {
  if (name === 'local') return { ...LOCAL_CONFIG };
  const preset = PRESETS[name];
  if (!preset) return null;
  const apiKey = process.env[preset.keyVar];
  if (!apiKey || apiKey.startsWith('your-')) return null;
  if (!preset.baseUrl || !preset.model) return null;
  return { ...preset, apiKey };
}

/** 返回链路中已配置好的远端模型；local 由接口层单独兜底 */
export function getRemoteChain(): ProviderConfig[] {
  const out: ProviderConfig[] = [];
  for (const name of chainNames()) {
    if (name === 'local') continue;
    const config = configured(name);
    if (config) out.push(config);
  }
  return out;
}

/** 兼容旧调用方：返回链路中第一个可用模型，没有则报错 */
export function getProviderConfig(): ProviderConfig {
  const remote = getRemoteChain();
  if (remote.length) return remote[0];
  throw new ProviderNotConfiguredError(
    'AI 解读尚未配置：请在服务端环境变量设置链路中模型的 API Key。排盘本身不需要任何 Key。'
  );
}

/** 兼容旧调用方；新链路下总会有本地兜底，因此这里保留常量但不再控制分支 */
export const LOCAL_MODE = getRemoteChain().length === 0;

async function* rawStream(
  config: ProviderConfig,
  messages: ChatMessage[],
  signal: AbortSignal | undefined,
  timeoutMs: number,
): AsyncGenerator<string, void, unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const res = await fetch(`${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
        ...(config.headers ?? {}),
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        stream: true,
        temperature: 0.7,
        max_tokens: 2048,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`模型服务返回 ${res.status}：${detail.slice(0, 200)}`);
    }
    if (!res.body) throw new Error('模型服务未返回可流式响应');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const json = JSON.parse(payload);
          const text: string = json.choices?.[0]?.delta?.content ?? '';
          if (text) yield text;
        } catch {
          // 忽略非 JSON 心跳行
        }
      }
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** 兼容旧调用方：单模型流式输出，超时 120 秒 */
export async function* streamChat(
  config: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<string, void, unknown> {
  yield* rawStream(config, messages, signal, 120_000);
}

/** 单模型完整收集，超时 20 秒；失败直接抛错，由上层切换 */
export async function collectChat(
  config: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  let text = '';
  for await (const chunk of rawStream(config, messages, signal, 90_000)) {
    text += chunk;
  }
  if (!text.trim()) throw new Error('模型返回空内容');
  return text;
}

/**
 * 按链路依次尝试远端模型；任一成功即返回完整文本与命中的模型。
 * 全部失败返回 null，由接口层用本地事实模板兜底。
 * 不在日志或返回值中暴露密钥。
 */
export async function resolveWithFallback(
  configs: ProviderConfig[],
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<ResolveResult | null> {
  for (const config of configs) {
    try {
      const text = await collectChat(config, messages, signal);
      return { text, provider: config };
    } catch (e) {
      LAST_RESOLVE_ERROR = (e instanceof Error ? e.message : 'unknown').slice(0, 200);
      continue;
    }
  }
  return null;
}
