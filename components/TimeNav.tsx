'use client';
import { motion } from 'framer-motion';
import { STEMS, BRANCHES, SI_HUA_TABLE } from '@/lib/ziwei/constants';
import type { ZiweiChart } from '@/lib/ziwei/types';

export type TimeView = 'mingpan' | 'daxian' | 'liunian' | 'xiaoxian' | 'liuyue' | 'liuri' | 'liushi';

interface TimeNavProps {
  chart: ZiweiChart;
  view: TimeView;
  liunianYear: number;
  /** 当前查看的农历月 1-12（流月/流日/流时共用） */
  lunarMonth?: number;
  /** 当前查看的农历日 1-30 */
  lunarDay?: number;
  /** 当前查看的时辰支索引 0-11 */
  hourBranch?: number;
  /** 后四级锚点标签，由 ChartBoard 用 computeTimeAnchors 算好后传入 */
  anchorLabels?: Partial<Record<TimeView, string>>;
  /** 后四级宫干四化叠加，由 ChartBoard 算好传入 */
  anchorOverlay?: { stemName: string; overlay: Record<string, string> } | null;
  onViewChange: (view: TimeView) => void;
  onYearChange: (year: number) => void;
  onLunarDateChange?: (month: number, day: number, hourBranch: number) => void;
}

/** 由年份计算天干索引 (0-9) */
export function getYearStemIndex(year: number): number {
  return ((year - 4) % 10 + 10) % 10;
}

/** 根据天干索引返回四化映射：starName → SiHua */
export function buildSiHuaOverlay(stemIndex: number): Record<string, string> {
  const stars = SI_HUA_TABLE[stemIndex];
  if (!stars) return {};
  return {
    [stars[0]]: '禄',
    [stars[1]]: '权',
    [stars[2]]: '科',
    [stars[3]]: '忌',
  };
}

const SIHUA_COLORS: Record<string, string> = {
  '禄': '#4ade80',
  '权': '#60a5fa',
  '科': '#facc15',
  '忌': '#f87171',
};

export default function TimeNav({
  chart,
  view,
  liunianYear,
  lunarMonth = 1,
  lunarDay = 1,
  hourBranch = 0,
  anchorLabels = {},
  anchorOverlay = null,
  onViewChange,
  onYearChange,
  onLunarDateChange,
}: TimeNavProps) {
  const currentDx = chart.daXians[chart.currentDaXianIndex];

  // 计算当前叠加四化信息
  const getOverlayInfo = (): { stemName: string; overlay: Record<string, string> } | null => {
    if (view === 'mingpan') return null;

    if (view === 'daxian' && currentDx) {
      const dxPalace = chart.palaces.find(p => p.branch === currentDx.palaceBranch);
      if (!dxPalace) return null;
      const stemIndex = dxPalace.stem;
      return {
        stemName: STEMS[stemIndex],
        overlay: buildSiHuaOverlay(stemIndex),
      };
    }

    if (view === 'liunian') {
      const stemIndex = getYearStemIndex(liunianYear);
      return {
        stemName: STEMS[stemIndex],
        overlay: buildSiHuaOverlay(stemIndex),
      };
    }

    // 后四级：小限/流月/流日/流时，宫干四化由 ChartBoard 传入
    if ((view === 'xiaoxian' || view === 'liuyue' || view === 'liuri' || view === 'liushi') && anchorOverlay) {
      return anchorOverlay;
    }

    return null;
  };

  const overlayInfo = getOverlayInfo();

  return (
    <div className="mb-3">
      {/* Tab 行 */}
      <div
        className="flex items-center rounded-xl p-1 gap-1"
        style={{ background: 'var(--t-surface)', border: '1px solid var(--t-border)' }}
      >
        {/* 本命 */}
        <TabButton
          active={view === 'mingpan'}
          onClick={() => onViewChange('mingpan')}
        >
          本命
        </TabButton>

        {/* 大限 */}
        <TabButton
          active={view === 'daxian'}
          onClick={() => onViewChange('daxian')}
        >
          {currentDx ? `大限 ${currentDx.startAge}–${currentDx.endAge}` : '大限'}
        </TabButton>

        {/* 流年 — 含年份切换 */}
        <StepperTab
          active={view === 'liunian'}
          label="流年"
          value={String(liunianYear)}
          onTab={() => onViewChange('liunian')}
          onPrev={() => { onYearChange(liunianYear - 1); if (view !== 'liunian') onViewChange('liunian'); }}
          onNext={() => { onYearChange(liunianYear + 1); if (view !== 'liunian') onViewChange('liunian'); }}
        />

        {/* 小限（男顺女逆，主观运势） */}
        <TabButton
          active={view === 'xiaoxian'}
          onClick={() => onViewChange('xiaoxian')}
          title="小限主主观感受，男顺女逆"
        >
          {anchorLabels.xiaoxian || '小限'}
        </TabButton>

        {/* 流月 — 含农历月切换 */}
        <StepperTab
          active={view === 'liuyue'}
          label="流月"
          value={`${lunarMonth}月`}
          onTab={() => onViewChange('liuyue')}
          onPrev={() => { onLunarDateChange?.(((lunarMonth - 2 + 12) % 12) + 1, lunarDay, hourBranch); if (view !== 'liuyue') onViewChange('liuyue'); }}
          onNext={() => { onLunarDateChange?.((lunarMonth % 12) + 1, lunarDay, hourBranch); if (view !== 'liuyue') onViewChange('liuyue'); }}
        />

        {/* 流日 — 含农历日切换 */}
        <StepperTab
          active={view === 'liuri'}
          label="流日"
          value={`${lunarDay}日`}
          onTab={() => onViewChange('liuri')}
          onPrev={() => { onLunarDateChange?.(lunarMonth, lunarDay === 1 ? 30 : lunarDay - 1, hourBranch); if (view !== 'liuri') onViewChange('liuri'); }}
          onNext={() => { onLunarDateChange?.(lunarMonth, lunarDay === 30 ? 1 : lunarDay + 1, hourBranch); if (view !== 'liuri') onViewChange('liuri'); }}
        />

        {/* 流时 — 含时辰切换 */}
        <StepperTab
          active={view === 'liushi'}
          label="流时"
          value={BRANCHES[hourBranch]}
          onTab={() => onViewChange('liushi')}
          onPrev={() => { onLunarDateChange?.(lunarMonth, lunarDay, (hourBranch + 11) % 12); if (view !== 'liushi') onViewChange('liushi'); }}
          onNext={() => { onLunarDateChange?.(lunarMonth, lunarDay, (hourBranch + 1) % 12); if (view !== 'liushi') onViewChange('liushi'); }}
        />
      </div>

      {/* 叠加四化说明行 */}
      {overlayInfo && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex items-center gap-2 mt-1.5 px-1 flex-wrap"
        >
          <span className="text-[9px]" style={{ color: 'var(--t-faint)' }}>
            {view === 'daxian' ? '大限' : view === 'liunian' ? `${liunianYear}年` : '本宫'}
            ·{overlayInfo.stemName}宫干四化：
          </span>
          {(['禄', '权', '科', '忌'] as const).map(sh => {
            const starName = Object.keys(overlayInfo.overlay).find(k => overlayInfo.overlay[k] === sh);
            if (!starName) return null;
            return (
              <span key={sh} className="text-[9px] font-medium" style={{ color: SIHUA_COLORS[sh] }}>
                {starName}化{sh}
              </span>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="flex-1 py-1.5 text-[10px] font-medium rounded-lg transition-all duration-200 whitespace-nowrap"
      style={{
        background: active ? 'rgba(212,168,67,0.12)' : 'transparent',
        color: active ? 'var(--t-gold)' : 'var(--t-faint)',
        border: active ? '1px solid rgba(212,168,67,0.25)' : '1px solid transparent',
      }}
    >
      {children}
    </button>
  );
}

/** 带 -/+ 步进器的 Tab（流年/流月/流日/流时共用） */
function StepperTab({
  active,
  label,
  value,
  onTab,
  onPrev,
  onNext,
}: {
  active: boolean;
  label: string;
  value: string;
  onTab: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div
      className="relative flex-1 flex items-center justify-center rounded-lg py-1.5 gap-1 transition-all duration-200"
      style={{
        background: active ? 'rgba(212,168,67,0.12)' : 'transparent',
        border: active ? '1px solid rgba(212,168,67,0.25)' : '1px solid transparent',
      }}
    >
      <button
        onClick={onTab}
        className="text-[10px] font-medium flex-1 text-center whitespace-nowrap"
        style={{ color: active ? 'var(--t-gold)' : 'var(--t-faint)' }}
      >
        {label}
      </button>
      <div className="flex items-center gap-0.5">
        <button
          onClick={e => { e.stopPropagation(); onPrev(); }}
          className="text-[9px] w-4 h-4 flex items-center justify-center rounded"
          style={{ color: 'var(--t-faint)' }}
          title={`上一个${label}`}
        >
          ‹
        </button>
        <span
          className="text-[10px] font-mono min-w-[28px] text-center cursor-pointer whitespace-nowrap"
          style={{ color: active ? 'var(--t-gold)' : 'var(--t-faint)' }}
          onClick={onTab}
        >
          {value}
        </span>
        <button
          onClick={e => { e.stopPropagation(); onNext(); }}
          className="text-[9px] w-4 h-4 flex items-center justify-center rounded"
          style={{ color: 'var(--t-faint)' }}
          title={`下一个${label}`}
        >
          ›
        </button>
      </div>
    </div>
  );
}
