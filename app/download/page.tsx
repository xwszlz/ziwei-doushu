import type { Metadata } from 'next';
import catalog from '@/public/data/v1.0/catalog.json';

export const metadata: Metadata = {
  title: 'v1.0 排盘数据集下载 | 紫微斗数开源排盘',
  description: '可复现、可校验的结构化命盘数据集。每条记录只含排盘事实（星曜·亮度·四化·宫位·大限），任何人都能用开源引擎 iztro 逐字段重算验证。',
  openGraph: {
    title: 'v1.0 排盘数据集下载',
    description: '不是灌水解读文本，是每一盘都能重算验证的结构化数据。',
    type: 'website',
  },
};

type YearEntry = {
  year: number;
  days: number;
  charts: number;
  generatedAt: string;
  files: {
    /** 原始 JSONL：早期年份附带，新生成年份仅发布 gzip（解压即原文），故为可选 */
    jsonl?: { name: string; bytes: number; sha256: string };
    gz: { name: string; bytes: number; sha256: string };
  };
  basePath: string;
};

const years: YearEntry[] = catalog.years;
const generatedYears = new Set(years.map((y) => y.year));
const totalCharts = catalog.totalCharts;
const totalBytes = catalog.totalBytes;
const ALL_YEARS = Array.from({ length: 77 }, (_, i) => 1950 + i);

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export default function DownloadPage() {
  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero */}
      <section className="bg-gradient-to-b from-amber-900 via-amber-800 to-amber-900 text-white py-20 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <span className="inline-block px-3 py-1 text-xs font-medium bg-amber-600/50 border border-amber-400/30 rounded-full mb-4">
            v1.0 · 真实数据 · 可复现可校验
          </span>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
            排盘数据集 <span className="text-amber-300">下载中心</span>
          </h1>
          <p className="text-lg md:text-xl text-amber-100 max-w-3xl mx-auto mb-8 leading-relaxed">
            这不是一份靠 AI 灌水的解读文本集，而是<b className="text-amber-200">每一盘都能用开源引擎重算验证的结构化数据</b>：
            星曜、亮度、四化、十二宫、大限——全部是排盘事实。你拿到的数据，别人用同样的引擎能一字不差地算出来。
          </p>
          <div className="flex flex-wrap justify-center gap-4 text-sm text-amber-200">
            <span className="flex items-center gap-1">📊 {totalCharts.toLocaleString()} 命盘（已生成）</span>
            <span className="flex items-center gap-1">📅 {years.length} 个年份（已生成）</span>
            <span className="flex items-center gap-1">💾 {formatBytes(totalBytes)} 压缩包</span>
            <span className="flex items-center gap-1">⚖️ CC BY 4.0</span>
          </div>
        </div>
      </section>

      {/* 真实性声明 */}
      <section className="py-10 px-4 bg-amber-50 border-b border-amber-200">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-lg font-semibold text-amber-900 mb-3">本数据集不含什么</h2>
          <p className="text-sm text-amber-900 leading-relaxed">
            不含任何「AI 解读正文」。市面上宣称的「数亿字解读 / 几十 GB 文本」无法用引擎复现、无法校验，
            也不该被称为数据集。本数据集只提供<b>可复现的排盘事实</b>——你可以自由地用自己的模型、自己的提示词在这份事实之上生成解读，
            而不是被别人的话术绑定。
          </p>
        </div>
      </section>

      {/* 数据集规格 */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">数据集规格</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { label: '版本', value: catalog.version },
              { label: '已生成年份', value: years.map((y) => y.year).join('、') || '暂无' },
              { label: '命盘总数', value: totalCharts.toLocaleString() },
              { label: '单年命盘', value: `365/366 天 × 12 时辰 × 2 性别` },
              { label: '解读维度', value: '13 宫（可衍生）' },
              { label: '压缩体积', value: formatBytes(totalBytes) },
              { label: '文件格式', value: 'JSONL + gzip' },
              { label: '校验算法', value: 'SHA256' },
              { label: '排盘引擎', value: catalog.engine },
              { label: '开源协议', value: catalog.license },
            ].map((item, i) => (
              <div key={i} className="bg-white rounded-xl border border-gray-200 p-6 hover:border-amber-300 transition-colors">
                <p className="text-sm text-gray-500 font-medium mb-1">{item.label}</p>
                <p className="text-base font-semibold text-gray-900 break-words">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 字段说明 */}
      <section className="py-16 px-4 bg-white border-y border-gray-200">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">字段结构</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="bg-gray-900 text-gray-100 p-6 rounded-xl overflow-x-auto">
              <p className="text-amber-300 text-sm mb-3">记录顶层字段</p>
              <pre className="text-sm leading-relaxed"><code>{catalog.schema.recordFields.map((f) => `  ${f}`).join('\n')}</code></pre>
            </div>
            <div className="bg-gray-900 text-gray-100 p-6 rounded-xl overflow-x-auto">
              <p className="text-amber-300 text-sm mb-3">palaces[12] 每宫字段</p>
              <pre className="text-sm leading-relaxed"><code>{catalog.schema.palaceFields.map((f) => `  ${f}`).join('\n')}</code></pre>
            </div>
          </div>
          <p className="mt-6 text-sm text-gray-600">
            <code>chart_id</code> 规则：{catalog.schema.id}。字段定义也随数据发布在 <code>index.json</code>，便于程序化接入。
          </p>
        </div>
      </section>

      {/* 年份下载表格 */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between mb-6 gap-4">
            <h2 className="text-2xl font-bold text-gray-900 border-l-4 border-amber-600 pl-4">按年份下载</h2>
            <div className="flex flex-wrap gap-2 text-sm text-gray-600">
              <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full">✅ 已生成 · 可下载</span>
              <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full">○ 未生成</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">年份</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">命盘数</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">压缩包</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">SHA256</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">JSONL.gz</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">校验/索引</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {ALL_YEARS.map((year) => {
                  const stat = years.find((y) => y.year === year);
                  if (!stat) {
                    return (
                      <tr key={year} className="opacity-50">
                        <td className="px-4 py-3 font-mono font-medium text-gray-900">{year}</td>
                        <td colSpan={5} className="px-4 py-3 text-gray-400 text-sm">未生成 · 仅展示已真实发布的数据</td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={year} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-mono font-medium text-gray-900">{year}</td>
                      <td className="px-4 py-3 text-gray-600">{stat.charts.toLocaleString()}</td>
                      <td className="px-4 py-3 text-gray-600">{formatBytes(stat.files.gz.bytes)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-500 max-w-xs truncate" title={stat.files.gz.sha256}>
                        {stat.files.gz.sha256.slice(0, 16)}…
                      </td>
                      <td className="px-4 py-3">
                        <a href={`${stat.basePath}/${stat.files.gz.name}`} download
                          className="text-amber-600 hover:underline text-sm font-medium">
                          下载 .jsonl.gz
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        <a href={`${stat.basePath}/SHA256SUMS.txt`} target="_blank" rel="noopener noreferrer"
                          className="text-xs text-gray-500 hover:text-amber-600 mr-3">校验</a>
                        <a href={`${stat.basePath}/sample-${year}.json`} target="_blank" rel="noopener noreferrer"
                          className="text-xs text-gray-500 hover:text-amber-600 mr-3">样本</a>
                        <a href={`${stat.basePath}/index.json`} target="_blank" rel="noopener noreferrer"
                          className="text-xs text-gray-500 hover:text-amber-600">索引</a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-6 text-sm text-gray-600 max-w-3xl leading-relaxed">
            <strong>说明：</strong>表中只列出已真实生成并通过 SHA256 校验的年份。未生成年份不做虚假承诺——
            需要其他年份可先用页面「自行生成」脚本（下文）本地产出，再比对校验值。
          </p>
        </div>
      </section>

      {/* 全量索引 + 自行生成 */}
      <section className="py-16 px-4 bg-white border-y border-gray-200">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">索引 & 自行生成</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">📋 全量目录 catalog.json</h3>
              <p className="text-gray-600 mb-4">所有已发布年份的清单、字段定义、校验值</p>
              <a href="/data/v1.0/catalog.json" target="_blank" rel="noopener noreferrer"
                className="inline-block px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors">
                查看 catalog.json
              </a>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">🔧 自行生成任意年份</h3>
              <p className="text-gray-600 mb-4">用同一引擎本地生成，结果可与本站逐字段比对</p>
              <code className="block bg-white border border-blue-200 rounded px-3 py-2 text-sm text-gray-800">
                node .gen-dataset.mjs 2027
              </code>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">✅ 校验下载完整性</h3>
              <p className="text-gray-600 mb-4">下载后比对 SHA256，确认数据未被篡改</p>
              <code className="block bg-white border border-green-200 rounded px-3 py-2 text-sm text-gray-800">
                sha256sum -c SHA256SUMS.txt
              </code>
            </div>
          </div>
        </div>
      </section>

      {/* 快速开始 */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">快速开始</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <span className="w-6 h-6 bg-amber-600 text-white rounded flex items-center justify-center text-sm font-bold">1</span>
                Python 读取 JSONL.gz
              </h3>
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg text-sm overflow-x-auto"><code>{`import gzip, json

with gzip.open("ziwei-v1.0-2026.jsonl.gz", "rt", encoding="utf-8") as f:
    for line in f:
        rec = json.loads(line)
        # 找命宫在子、贪狼坐命的盘
        ming = next(p for p in rec["palaces"] if p["name"] == "命宫")
        if ming["earthlyBranch"] == "子":
            print(rec["chart_id"], rec["chinese_date"])
            break
`}</code></pre>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <span className="w-6 h-6 bg-amber-600 text-white rounded flex items-center justify-center text-sm font-bold">2</span>
                用 iztro 重算校验
              </h3>
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg text-sm overflow-x-auto"><code>{`import { astro } from 'iztro';

// chart_id: 2026-1210-t06-M
const a = astro.bySolar('2026-12-10', 6, 'male', true, 'zh-CN');
console.log(a.chineseDate);   // 应与记录 chinese_date 完全一致
console.log(a.palaces.length); // 12
`}</code></pre>
            </div>
          </div>
        </div>
      </section>

      {/* 许可 */}
      <section className="py-16 px-4 bg-gray-50">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">许可与引用</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">⚖️ CC BY 4.0</h3>
              <ul className="text-gray-600 space-y-2 list-disc list-inside">
                <li>允许商业使用、修改、分发</li>
                <li>必须保留版权声明与许可链接</li>
                <li>需注明数据来源与排盘引擎</li>
                <li>数据为术数排盘结果，不构成任何决策建议</li>
              </ul>
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer"
                className="mt-4 inline-block text-sm text-amber-600 hover:underline">查看完整许可证 →</a>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">📎 建议引用</h3>
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg text-sm overflow-x-auto"><code>{`@dataset{ziwei-v1.0,
  title = {紫微斗数 v1.0 结构化排盘数据集},
  year = {2026},
  version = {v1.0},
  note = {可复现的排盘事实，非解读文本},
  engine = {iztro 2.5.8},
  license = {CC BY 4.0}
}`}</code></pre>
            </div>
          </div>
        </div>
      </section>

      {/* Footer CTA —— 改为本站，不再给竞品导流 */}
      <section className="py-16 px-4 bg-amber-900 text-white">
        <div className="max-w-6xl mx-auto text-center">
          <h2 className="text-2xl font-bold mb-4">在线排盘 · 即刻体验</h2>
          <p className="text-amber-200 mb-6 max-w-xl mx-auto">
            不想下载数据？直接用本站在线排盘：七级时间维度、五维命格雷达、AI 解读，全部开放，无需注册。
          </p>
          <a href="/chart" className="inline-block px-8 py-3 bg-amber-600 hover:bg-amber-500 text-white font-medium rounded-lg transition-colors">
            🔮 打开在线排盘
          </a>
        </div>
      </section>

      <footer className="py-8 px-4 text-center text-gray-500 text-sm border-t border-gray-200">
        <p>紫微斗数开源排盘引擎 · 算法是公开的传统智慧，不应该被锁在围墙里</p>
        <p className="mt-1">
          代码 <a href="https://github.com/xwszlz/ziwei-doushu" className="text-amber-600 hover:underline">MIT</a> ·
          数据 <a href="https://creativecommons.org/licenses/by/4.0/" className="text-amber-600 hover:underline">CC BY 4.0</a> ·
          排盘引擎 iztro · 数据可复现
        </p>
      </footer>
    </main>
  );
}
