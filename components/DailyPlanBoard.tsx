'use client';

import Link from 'next/link';
import type { DailyPlan } from '@/lib/daily/liuri-plan';
import { CLASSIC_LINKS } from '@/lib/daily/classic-links.generated';
import { BRANCHES } from '@/lib/ziwei/constants';

const HUA_COLOR: Record<string, string> = {
  禄: '#3f7d6e', 权: '#a4442f', 科: '#5b7fa6', 忌: '#8a6424',
};

interface Props {
  plan: DailyPlan;
  hourBranch: number;
}

export default function DailyPlanBoard({ plan, hourBranch }: Props) {
  const { lunar, mainline, hours, support } = plan;
  const branchName = BRANCHES[mainline.palaceBranch];
  const isTodayTaiSui = mainline.palaceBranch === (lunar.lunarYear - 4 + 120) % 12;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

      {/* ── 主线：紫微流日 ───────────────────────────── */}
      <section style={{
        background: 'var(--bg-card)', border: '1px solid rgba(184,146,42,0.28)',
        borderRadius: 14, padding: '26px 28px', boxShadow: '0 8px 30px rgba(90,65,25,0.06)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <span style={{
            fontSize: 10, letterSpacing: '0.3em', padding: '5px 12px', borderRadius: 999,
            background: 'rgba(184,146,42,0.14)', color: 'var(--ac)',
          }}>今日主线 · 紫微流日</span>
          <span style={{ fontSize: 12, color: 'var(--tx-3)' }}>
            {plan.date} · 农历{lunar.isLeapMonth ? '闰' : ''}{lunar.lunarMonth}月{lunar.lunarDay}日
            {' · '}{lunar.yearGanzhi}年 {lunar.monthGanzhi}月 {lunar.dayGanzhi}日
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap', marginBottom: 12 }}>
          <h2 style={{ fontSize: 'clamp(24px, 4vw, 34px)', fontWeight: 700, color: 'var(--tx-0)', letterSpacing: '0.06em' }}>
            流日命宫 · {mainline.palaceName}
          </h2>
          <span style={{ fontSize: 15, color: 'var(--ac)' }}>{branchName}宫</span>
          {isTodayTaiSui && (
            <span style={{ fontSize: 11, color: 'var(--tx-3)' }}>（与流年命宫同支）</span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
          {mainline.stars.map(s => (
            <span key={s} style={{
              fontSize: 13, padding: '5px 12px', borderRadius: 6,
              background: 'rgba(184,146,42,0.10)', color: 'var(--tx-1)', border: '1px solid rgba(184,146,42,0.20)',
            }}>{s}</span>
          ))}
          {mainline.borrowedStars.length > 0 && (
            <span style={{ fontSize: 12, color: 'var(--tx-3)', alignSelf: 'center' }}>
              借星：{mainline.borrowedStars.join('、')}
            </span>
          )}
        </div>

        <div style={{
          background: 'rgba(184,146,42,0.06)', borderRadius: 10, padding: '12px 16px', marginBottom: 22,
          display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center',
        }}>
          <span style={{ fontSize: 11, color: 'var(--tx-3)', letterSpacing: '0.15em' }}>
            流日宫干四化 · {plan.anchors.liuri.stemName}
          </span>
          {mainline.siHua.map(({ star, hua }) => (
            <span key={`${star}-${hua}`} style={{ fontSize: 13, color: HUA_COLOR[hua] ?? 'var(--tx-2)' }}>
              {star}<b style={{ marginLeft: 3 }}>{hua}</b>
            </span>
          ))}
        </div>

        {/* 判语：逐字来自项目判语库 */}
        <div style={{ fontSize: 11, color: 'var(--tx-3)', letterSpacing: '0.2em', marginBottom: 12 }}>
          既定判语 · {mainline.topicLabel} · 出处可点开核验
        </div>

        {mainline.uncoveredNote ? (
          <div style={{ fontSize: 14, color: 'var(--tx-2)', lineHeight: 1.9, padding: '18px 0' }}>
            {mainline.uncoveredNote}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {mainline.judgments.map(j => (
              <article key={j.star} style={{
                borderLeft: '3px solid rgba(184,146,42,0.55)', paddingLeft: 18,
              }}>
                <h3 style={{ fontSize: 16, color: 'var(--ac)', marginBottom: 12, fontWeight: 600 }}>
                  {j.star} · {j.topicLabel}
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {j.segments.map(seg => (
                    <div key={seg.name}>
                      <div style={{
                        fontSize: 11, color: 'var(--tx-3)', letterSpacing: '0.15em', marginBottom: 4,
                      }}>【{seg.name}】</div>
                      <div style={{ fontSize: 14, color: 'var(--tx-1)', lineHeight: 1.9 }}>
                        {seg.text}
                      </div>
                      {seg.name === '经典出处' && j.sources.length > 0 && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                          {j.sources.map(id => (
                            <Link key={id} href={CLASSIC_LINKS[id]} target="_blank" rel="noopener noreferrer" style={{
                              fontSize: 11, color: 'var(--ac)', textDecoration: 'none',
                              border: '1px solid rgba(184,146,42,0.3)', borderRadius: 4, padding: '3px 8px',
                            }}>{id} ↗</Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ── 时辰参考：客观落宫，不排吉凶 ───────────────── */}
      <section style={{
        background: 'var(--bg-card)', border: '1px solid rgba(184,146,42,0.18)',
        borderRadius: 14, padding: '22px 26px',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ fontSize: 17, color: 'var(--tx-0)', fontWeight: 600 }}>十二时辰 · 流时落宫</h3>
          <span style={{ fontSize: 11, color: 'var(--tx-3)' }}>
            流日命宫起子时顺行；仅列客观落宫与主星，不排吉凶
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: 8 }}>
          {hours.map(h => (
            <div key={h.hourBranch} style={{
              padding: '12px 10px', borderRadius: 8, textAlign: 'center',
              border: `1px solid ${h.hourBranch === hourBranch ? 'rgba(184,146,42,0.65)' : 'rgba(184,146,42,0.12)'}`,
              background: h.hourBranch === hourBranch ? 'rgba(184,146,42,0.12)' : 'transparent',
            }}>
              <div style={{ fontSize: 12, color: h.hourBranch === hourBranch ? 'var(--ac)' : 'var(--tx-3)', marginBottom: 6 }}>
                {h.hourName}时{h.hourBranch === hourBranch ? ' · 当前' : ''}
              </div>
              <div style={{ fontSize: 14, color: 'var(--tx-0)', marginBottom: 4 }}>{h.palaceName}</div>
              <div style={{ fontSize: 11, color: 'var(--tx-3)', lineHeight: 1.6 }}>
                {h.stars.length ? h.stars.join('、') : '—'}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── 配套：默认折叠，明确非命理主线 ─────────────── */}
      <details style={{
        background: 'var(--bg-card)', border: '1px solid rgba(184,146,42,0.12)',
        borderRadius: 12, padding: '16px 24px',
      }}>
        <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--tx-2)', letterSpacing: '0.1em' }}>
          养生配套（非命理主线）· 点击展开
        </summary>
        <div style={{ paddingTop: 18, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--tx-3)', marginBottom: 8 }}>
              当日主色 · {support.wuxing} / {support.color}
            </div>
            <div style={{ width: 48, height: 6, borderRadius: 3, background: support.colorHex, marginBottom: 12 }} />
            <div style={{ fontSize: 13, color: 'var(--tx-1)', lineHeight: 1.9 }}>建议食材：{support.foods}</div>
            <div style={{ fontSize: 12, color: 'var(--tx-3)', lineHeight: 1.8, marginTop: 6 }}>{support.reason}</div>
            <div style={{ fontSize: 11, color: 'var(--tx-3)', lineHeight: 1.8, marginTop: 10 }}>
              配色取自项目内五行食材表，按流日地支五行查表，不作为医疗建议；具体三餐请结合体检与医嘱。
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--tx-3)', marginBottom: 8 }}>家庭生活</div>
            <div style={{ fontSize: 13, color: 'var(--tx-1)', lineHeight: 1.9 }}>
              本站不对家庭关系作命理断言。倪师指出「斗数批六亲本来就比较差一点」，
              家庭安排建议依实际沟通与彼此感受决定。
            </div>
            <Link href="/knowledge" style={{
              display: 'inline-block', marginTop: 12, fontSize: 12, color: 'var(--ac)', textDecoration: 'none',
            }}>查看相关说明 →</Link>
          </div>
        </div>
      </details>

      <p style={{ fontSize: 11, color: 'var(--tx-3)', lineHeight: 2, textAlign: 'center', paddingBottom: 12 }}>
        本页为民俗文化参考：流日/流时安法见项目 time-dims 模块，判语逐字取自项目判语库并可溯源古籍原段落。
        不提供医疗、投资、法律建议。
      </p>
    </div>
  );
}
