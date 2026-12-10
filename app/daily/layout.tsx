import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '流日今日方案 · 紫微斗数',
  description: '以紫微流日为主线的今日方案：流日命宫、宫干四化与可溯源判语；时辰落宫客观呈现，养生配套与命理主线分开。',
};

export default function DailyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
