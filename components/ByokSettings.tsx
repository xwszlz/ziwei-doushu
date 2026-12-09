'use client';
import { useState, useEffect } from 'react';
import {
  BYOK_PRESETS, EMPTY_BYOK, loadByok, saveByok, clearByok,
  type ByokConfig,
} from '@/lib/ai/byok';

interface ByokSettingsProps {
  onBusyChange?: (busy: boolean) => void;
}

export default function ByokSettings({ onBusyChange }: ByokSettingsProps) {
  const [open, setOpen] = useState(false);
  const [cfg, setCfg] = useState<ByokConfig>(EMPTY_BYOK);
  const [saved, setSaved] = useState(false);

  useEffect(() => { setCfg(loadByok()); }, []);

  const applyPreset = (id: string) => {
    const p = BYOK_PRESETS.find(x => x.id === id);
    if (!p) return;
    setCfg(prev => ({ ...prev, baseUrl: p.baseUrl, model: p.model }));
    setSaved(false);
  };

  const doSave = () => {
    saveByok(cfg);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const doClear = () => {
    clearByok();
    setCfg(EMPTY_BYOK);
    setSaved(false);
  };

  return (
    <div className="rounded-xl overflow-hidden card-glass" style={{ border: '1px solid var(--t-border)' }}>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-[10px] transition-colors"
        style={{ color: 'var(--t-faint)' }}
      >
        <span className="flex items-center gap-1.5">
          <span style={{ color: cfg.enabled ? 'var(--t-gold)' : 'var(--t-faint)' }}>⚙</span>
          自有 AI 模型{BYOK_PRESETS.length ? '' : ''}
          {cfg.enabled && cfg.apiKey && (
            <span className="px-1.5 py-0.5 rounded-full" style={{ background: 'rgba(212,168,67,0.12)', color: 'var(--t-gold)' }}>已启用</span>
          )}
        </span>
        <span>{open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div className="px-3 pb-3 pt-1 space-y-2.5" style={{ borderTop: '1px solid var(--t-border)' }}>
          <p className="text-[9px] leading-relaxed" style={{ color: 'var(--t-faint)' }}>
            填入你自己的 OpenAI 兼容模型密钥，对话将<b style={{ color: 'var(--t-text2)' }}>从你的浏览器直连模型</b>，不限次数。密钥与对话<strong style={{ color: 'var(--t-gold)' }}>只存在本机浏览器，不上传服务器、不进账号库</strong>。
          </p>

          <label className="flex items-center gap-2 text-[10px] cursor-pointer" style={{ color: 'var(--t-text2)' }}>
            <input
              type="checkbox"
              checked={cfg.enabled}
              onChange={e => { setCfg(c => ({ ...c, enabled: e.target.checked })); setSaved(false); }}
            />
            启用自有模型（关闭则走平台默认）
          </label>

          <div>
            <div className="text-[9px] mb-1" style={{ color: 'var(--t-faint)' }}>预设服务商</div>
            <div className="grid grid-cols-5 gap-1">
              {BYOK_PRESETS.map(p => (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p.id)}
                  className="py-1 text-[9px] rounded"
                  style={{ border: '1px solid var(--t-border)', color: 'var(--t-text2)' }}
                >{p.name}</button>
              ))}
            </div>
          </div>

          <input
            type="text" value={cfg.baseUrl}
            onChange={e => { setCfg(c => ({ ...c, baseUrl: e.target.value })); setSaved(false); }}
            placeholder="接口地址 如 https://openrouter.ai/api/v1"
            className="w-full rounded-lg px-2.5 py-1.5 text-[10px] focus:outline-none"
            style={{ background: 'var(--t-card)', border: '1px solid var(--t-border)', color: 'var(--t-text)' }}
          />
          <input
            type="password" value={cfg.apiKey}
            onChange={e => { setCfg(c => ({ ...c, apiKey: e.target.value })); setSaved(false); }}
            placeholder="你的 API Key（仅存本机）"
            className="w-full rounded-lg px-2.5 py-1.5 text-[10px] focus:outline-none"
            style={{ background: 'var(--t-card)', border: '1px solid var(--t-border)', color: 'var(--t-text)' }}
          />
          <input
            type="text" value={cfg.model}
            onChange={e => { setCfg(c => ({ ...c, model: e.target.value })); setSaved(false); }}
            placeholder="模型名"
            className="w-full rounded-lg px-2.5 py-1.5 text-[10px] focus:outline-none"
            style={{ background: 'var(--t-card)', border: '1px solid var(--t-border)', color: 'var(--t-text)' }}
          />

          <div className="flex gap-2">
            <button
              onClick={doSave}
              className="flex-1 py-1.5 rounded-lg text-[10px] font-medium transition-colors"
              style={{ background: 'rgba(212,168,67,0.15)', border: '1px solid rgba(212,168,67,0.25)', color: 'var(--t-gold)' }}
            >{saved ? '✓ 已存本机' : '保存到本机'}</button>
            <button
              onClick={doClear}
              className="px-3 py-1.5 rounded-lg text-[10px]"
              style={{ border: '1px solid var(--t-border)', color: 'var(--t-faint)' }}
            >清除</button>
          </div>
        </div>
      )}
    </div>
  );
}
