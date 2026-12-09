/**
 * BYOK（Bring Your Own Key）与对话本地留存
 *
 * 隐私铁律：
 *  - 用户自填的 API Key 只存在当前浏览器 localStorage，不上传、不进服务端日志、不写账号库；
 *  - AI 对话记录同样只存 localStorage，按命盘指纹隔离；
 *  - 用户可一键清空；不启用 BYOK 时完全走原有服务端链路，行为不变。
 *
 * 数据只留在用户自己的设备上，符合"AI 对话隐私化、不上云"的产品口径。
 */

export interface ByokConfig {
  enabled: boolean;
  baseUrl: string;   // OpenAI 兼容端点，如 https://openrouter.ai/api/v1
  apiKey: string;    // 只存本地
  model: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  hidden?: boolean;
  topic?: string;
}

const BYOK_KEY = 'ziwei.byok.v1';
const CHAT_PREFIX = 'ziwei.chat.v1.';

export const BYOK_PRESETS = [
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'nvidia/nemotron-3-ultra-550b-a55b:free' },
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'glm', name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4.7-flash' },
  { id: 'bailian', name: '阿里百炼', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  { id: 'custom', name: '自定义', baseUrl: '', model: '' },
] as const;

export const EMPTY_BYOK: ByokConfig = {
  enabled: false,
  baseUrl: BYOK_PRESETS[0].baseUrl,
  apiKey: '',
  model: BYOK_PRESETS[0].model,
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try { return { ...(fallback as object), ...JSON.parse(raw) } as T; }
  catch { return fallback; }
}

export function loadByok(): ByokConfig {
  if (typeof window === 'undefined') return EMPTY_BYOK;
  return safeParse<ByokConfig>(window.localStorage.getItem(BYOK_KEY), EMPTY_BYOK);
}

export function saveByok(cfg: ByokConfig): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(BYOK_KEY, JSON.stringify(cfg)); } catch { /* 隐私模式或配额满，静默 */ }
}

export function clearByok(): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.removeItem(BYOK_KEY); } catch { /* ignore */ }
}

/** 由生辰+性别+姓名生成命盘指纹，保证不同盘的对话互不串台 */
export function chartFingerprint(chart: {
  birthInfo: { year: number; month: number; day: number; hour: number; gender: string; name?: string };
}): string {
  const b = chart.birthInfo;
  return [b.year, b.month, b.day, b.hour, b.gender, (b.name ?? '').trim()].join('|');
}

export function loadChat(fp: string): ChatTurn[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CHAT_PREFIX + fp);
    if (!raw) return null;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr as ChatTurn[] : null;
  } catch { return null; }
}

export function saveChat(fp: string, turns: ChatTurn[]): void {
  if (typeof window === 'undefined') return;
  try {
    // 只留最近 60 条，避免 localStorage 撑爆
    const trimmed = turns.slice(-60);
    window.localStorage.setItem(CHAT_PREFIX + fp, JSON.stringify(trimmed));
  } catch { /* 配额满则静默失败，不影响对话 */ }
}

export function clearChat(fp: string): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.removeItem(CHAT_PREFIX + fp); } catch { /* ignore */ }
}
