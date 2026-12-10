'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import BirthForm from '@/components/BirthForm';
import DailyPlanBoard from '@/components/DailyPlanBoard';
import { generateChart } from '@/lib/ziwei/algorithm';
import { buildDailyPlan } from '@/lib/daily/liuri-plan';
import { BRANCHES } from '@/lib/ziwei/constants';
import type { BirthInfo, ZiweiChart } from '@/lib/ziwei/types';

function localToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function DailyPage() {
  const [chart, setChart] = useState<ZiweiChart | null>(null);
  const [date, setDate] = useState('');
  const [hourBranch, setHourBranch] = useState(6);

  // 避免服务端/客户端时区不同导致 hydration 不一致
  useEffect(() => { setDate(localToday()); }, []);

  const { plan, error } = useMemo(() => {
    if (!chart || !date) return { plan: null, error: '' };
    try {
      return { plan: buildDailyPlan(chart, date, hourBranch), error: '' };
    } catch (e) {
      return { plan: null, error: e instanceof Error ? e.message : '日期无法解析' };
    }
  }, [chart, date, hourBranch]);

  return (
    <main style={{ maxWidth: 1040, margin: '0 auto', padding: '32px 20px 72px' }}>
      <div style={{ marginBottom: 24 }}>
        <Link href="/" style={{ fontSize: 12, color: 'var(--ac)', textDecoration: 'none', letterSpacing: '0.1em' }}>
          ← 首页
        </Link>
      </div>

      <header style={{ marginBottom: 28 }}>
        <div style={{ fontSize: 10, letterSpacing: '0.45em', color: 'var(--ac)', marginBottom: 10 }}>
          DAILY · LIURI · PLAN
        </div>
        <h1 style={{ fontSize: 'clamp(26px, 5vw, 40px)', color: 'var(--tx-0)', fontWeight: 700, letterSpacing: '0.08em' }}>
          流日主线 · 今日方案
        </h1>
        <p style={{ fontSize: 13, color: 'var(--tx-2)', lineHeight: 1.9, marginTop: 10, maxWidth: 720 }}>
          以紫微流日为主线：当日命宫落宫、宫干四化与判语逐字取自项目内容库，出处可点开核验。
          时辰只列客观落宫，不排吉凶；养生配套与家庭专题单独折叠，不与命理主线混杂。
        </p>
      </header>

      {!chart ? (
        <section style={{
          background: 'var(--bg-card)', border: '1px solid rgba(184,146,42,0.2)',
          borderRadius: 14, padding: '28px 26px',
        }}>
          <h2 style={{ fontSize: 18, color: 'var(--tx-0)', marginBottom: 8 }}>先起一张本命盘</h2>
          <p style={{ fontSize: 12, color: 'var(--tx-3)', lineHeight: 1.8, marginBottom: 22 }}>
            流日以你的本命盘为底；此页不保存个人信息，也不做账号与支付。
          </p>
          <BirthForm onSubmit={(info: BirthInfo) => setChart(generateChart(info))} />
        </section>
      ) : (
        <>
          <div style={{
            display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center',
            background: 'var(--bg-card)', border: '1px solid rgba(184,146,42,0.2)',
            borderRadius: 12, padding: '14px 18px', marginBottom: 20,
          }}>
            <button type="button" onClick={() => setChart(null)} style={{
              fontSize: 12, padding: '8px 14px', cursor: 'pointer',
              background: 'transparent', color: 'var(--tx-2)',
              border: '1px solid rgba(184,146,42,0.25)', borderRadius: 8,
            }}>← 重新起盘</button>

            <label style={{ fontSize: 12, color: 'var(--tx-2)', display: 'flex', alignItems: 'center', gap: 8 }}>
              查看日期
              <input
                type="date"
                value={date}
                min="1950-01-01"
                max="2026-12-31"
                onChange={e => setDate(e.target.value)}
                style={{
                  fontSize: 13, padding: '7px 10px', borderRadius: 6,
                  border: '1px solid rgba(184,146,42,0.3)',
                  background: 'var(--bg-page)', color: 'var(--tx-0)',
                }}
              />
            </label>

            <label style={{ fontSize: 12, color: 'var(--tx-2)', display: 'flex', alignItems: 'center', gap: 8 }}>
              时辰
              <select
                value={hourBranch}
                onChange={e => setHourBranch(Number(e.target.value))}
                style={{
                  fontSize: 13, padding: '7px 10px', borderRadius: 6,
                  border: '1px solid rgba(184,146,42,0.3)',
                  background: 'var(--bg-page)', color: 'var(--tx-0)',
                }}
              >
                {BRANCHES.map((b, i) => <option key={b} value={i}>{b}时</option>)}
              </select>
            </label>

            <button type="button" onClick={() => setDate(localToday())} style={{
              fontSize: 12, padding: '8px 14px', cursor: 'pointer',
              background: 'rgba(184,146,42,0.12)', color: 'var(--ac)',
              border: '1px solid rgba(184,146,42,0.35)', borderRadius: 8,
            }}>回到今天</button>
          </div>

          {error && (
            <div style={{ fontSize: 13, color: '#a4442f', padding: 16, marginBottom: 16 }}>{error}</div>
          )}
          {plan && <DailyPlanBoard plan={plan} hourBranch={hourBranch} />}
        </>
      )}
    </main>
  );
}
