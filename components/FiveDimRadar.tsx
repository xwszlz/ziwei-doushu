'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { computeRadar, type RadarItem, type RadarDimension } from '@/lib/ziwei/radar-score';

interface FiveDimRadarProps {
  chart: ZiweiChart;
  /** 点击维度后把对应宫位的解读文案回调出去 */
  onDimensionClick?: (item: RadarItem) => void;
}

const SIZE = 260;
const CENTER = SIZE / 2;
const RADIUS = 92;
const LABELS = ['事业', '财运', '感情', '健康', '性格'];
// 从顶点顺时针，每个维度间隔 72°
function pointAt(index: number, ratio: number): [number, number] {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / 5;
  return [CENTER + Math.cos(angle) * RADIUS * ratio, CENTER + Math.sin(angle) * RADIUS * ratio];
}
function polygonPoints(ratios: number[]): string {
  return ratios.map((r, i) => pointAt(i, r).join(',')).join(' ');
}

export default function FiveDimRadar({ chart, onDimensionClick }: FiveDimRadarProps) {
  const items = computeRadar(chart);
  const [active, setActive] = useState<RadarDimension | null>(null);
  const ratios = items.map(i => Math.max(0.08, i.score / 100));
  const gridLevels = [0.25, 0.5, 0.75, 1];

  const handleClick = (item: RadarItem) => {
    setActive(prev => prev === item.key ? null : item.key);
    onDimensionClick?.(item);
  };

  return (
    <div className="rounded-xl p-3" style={{ background: 'var(--t-surface)', border: '1px solid var(--t-border)' }}>
      <div className="flex items-baseline justify-between mb-1">
        <div className="text-[11px] tracking-[0.2em]" style={{ color: 'var(--t-gold)' }}>命格五维</div>
        <div className="text-[9px]" style={{ color: 'var(--t-faint)' }}>星曜相对强弱 · 非命运打分</div>
      </div>

      <div className="flex items-center justify-center">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width="100%" style={{ maxWidth: 300 }} role="img" aria-label="事业财运感情健康性格五维雷达图">
          {/* 网格 */}
          {gridLevels.map(level => (
            <polygon
              key={level}
              points={polygonPoints(Array(5).fill(level))}
              fill="none"
              stroke="#5a5038"
              strokeWidth="0.6"
            />
          ))}
          {/* 轴线 */}
          {LABELS.map((_, i) => {
            const [x, y] = pointAt(i, 1);
            return <line key={i} x1={CENTER} y1={CENTER} x2={x} y2={y} stroke="#5a5038" strokeWidth="0.5" />;
          })}
          {/* 数据面 */}
          <motion.polygon
            points={polygonPoints(ratios)}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            style={{ transformOrigin: `${CENTER}px ${CENTER}px` }}
            fill="rgba(212,168,67,0.32)"
            stroke="#d4a843"
            strokeWidth="1.6"
          />
          {/* 顶点 + 标签 */}
          {items.map((item, i) => {
            const [px, py] = pointAt(i, ratios[i]);
            const [lx, ly] = pointAt(i, 1.22);
            const isActive = active === item.key;
            return (
              <g key={item.key} onClick={() => handleClick(item)} style={{ cursor: 'pointer' }}>
                <circle cx={px} cy={py} r={isActive ? 4.5 : 3} fill="#d4a843" stroke="#1a1408" strokeWidth="0.5" />
                <text
                  x={lx} y={ly}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ fontSize: 12, fontWeight: 500, fill: isActive ? '#e8c46a' : '#d9cbb0' }}
                >
                  {item.label}
                </text>
                <text
                  x={lx} y={ly + 14}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ fontSize: 10, fill: '#d4a843' }}
                >
                  {item.score}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 维度明细：星曜标注 */}
      <div className="grid grid-cols-2 gap-1 mt-1">
        {items.map(item => (
          <button
            key={item.key}
            onClick={() => handleClick(item)}
            className="text-left px-2 py-1 rounded"
            style={{
              background: active === item.key ? 'rgba(212,168,67,0.10)' : 'transparent',
              border: '1px solid transparent',
            }}
          >
            <span className="text-[10px]" style={{ color: 'var(--t-gold)' }}>{item.label}</span>
            <span className="text-[9px] ml-1" style={{ color: 'var(--t-faint)' }}>{item.stars}</span>
          </button>
        ))}
      </div>

      {active && (() => {
        const item = items.find(i => i.key === active)!;
        return (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2 px-2 py-1.5 rounded text-[10px]"
            style={{ background: 'rgba(212,168,67,0.06)', color: 'var(--t-faint)' }}
          >
            {item.label}看{item.palace}宫：{item.stars} · 相对强弱 {item.score}/100。点击解读可查看该宫完整分析。
          </motion.div>
        );
      })()}
    </div>
  );
}
