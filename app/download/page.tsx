import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'v4.0 解读数据集下载 | 紫微斗数开源排盘',
  description: '67.5 万张命盘 × 13 维 = 877 万段解读，正文约 204 亿字，解压后 56.6 GB。按年份分片下载，CC BY 4.0 许可。',
  openGraph: {
    title: 'v4.0 解读数据集下载',
    description: '紫微斗数最大规模开源解读数据集，覆盖 1950–2026 年真实日期',
    type: 'website',
  },
};

const YEARS = Array.from({ length: 77 }, (_, i) => 1950 + i); // 1950-2026

const DATASET_SPECS = {
  version: 'v4.0',
  releaseDate: '2026-10-15',
  totalCharts: 674_976,
  totalInterpretations: 8_774_688,
  dimensions: 13,
  uncompressedSize: '56.6 GB',
  compressedSize: '~18 GB (zstd)',
  coverage: '1950–2026 (仅真实日期)',
  avgCharsPerChart: '~30,000',
  license: 'CC BY 4.0',
  format: 'Parquet (列式) + JSONL (逐行)',
  checksumAlgorithm: 'SHA256',
};

const YEAR_STATS: Record<number, { charts: number; sizeMB: number; sha256: string }> = {
  // 示例数据 - 实际上传 R2 后替换为真实统计
  1950: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1951: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1952: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1953: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1954: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1955: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1956: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1957: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1958: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1959: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1960: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1961: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1962: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1963: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1964: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1965: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1966: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1967: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1968: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1969: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1970: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1971: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1972: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1973: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1974: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1975: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1976: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1977: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1978: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1979: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1980: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1981: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1982: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1983: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1984: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1985: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1986: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1987: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1988: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1989: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1990: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1991: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1992: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1993: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1994: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1995: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1996: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  1997: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  1998: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  1999: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2000: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  2001: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2002: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2003: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2004: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  2005: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2006: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2007: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2008: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  2009: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2010: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2011: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2012: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  2013: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2014: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2015: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2016: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  2017: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2018: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2019: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2020: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  2021: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2022: { charts: 365, sizeMB: 42, sha256: 'pending-upload' },
  2023: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2024: { charts: 366, sizeMB: 44, sha256: 'pending-upload' },
  2025: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
  2026: { charts: 365, sizeMB: 43, sha256: 'pending-upload' },
};

const R2_BASE = process.env.R2_PUBLIC_URL || 'https://ziwei-dataset.r2.dev';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${bytes} B`;
}

export default function DownloadPage() {
  const totalCharts = Object.values(YEAR_STATS).reduce((sum, y) => sum + y.charts, 0);
  const totalSizeMB = Object.values(YEAR_STATS).reduce((sum, y) => sum + (y.sizeMB || 0), 0);

  const INTERPRETATION_COUNT = 8_774_688;

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero */}
      <section className="bg-gradient-to-b from-amber-900 via-amber-800 to-amber-900 text-white py-20 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <span className="inline-block px-3 py-1 text-xs font-medium bg-amber-600/50 border border-amber-400/30 rounded-full mb-4">
            v4.0 · 2026-10-15 发布
          </span>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
            v4.0 解读数据集 <span className="text-amber-300">下载中心</span>
          </h1>
          <p className="text-lg md:text-xl text-amber-100 max-w-2xl mx-auto mb-8 leading-relaxed">
            紫微斗数最大规模开源解读数据集 —— <strong>67.5 万张命盘 × 13 维 = 877 万段解读</strong>，
            正文约 204 亿字，解压后 <strong>56.6 GB</strong>。覆盖 1950–2026 年所有真实日期，
            基于倪海厦《天纪》教学体系构建。
          </p>
          <div className="flex flex-wrap justify-center gap-4 text-sm text-amber-200">
            <span className="flex items-center gap-1">📊 {totalCharts.toLocaleString()} 命盘</span>
            <span className="flex items-center gap-1">📝 {INTERPRETATION_COUNT.toLocaleString()} 解读段</span>
            <span className="flex items-center gap-1">💾 {formatBytes(totalSizeMB * 1024 * 1024)} 压缩包</span>
            <span className="flex items-center gap-1">⚖️ CC BY 4.0</span>
          </div>
        </div>
      </section>

      {/* Specs */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">
            数据集规格
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { label: '版本', value: DATASET_SPECS.version },
              { label: '发布日期', value: DATASET_SPECS.releaseDate },
              { label: '命盘总数', value: DATASET_SPECS.totalCharts.toLocaleString() },
              { label: '解读段数', value: DATASET_SPECS.totalInterpretations.toLocaleString() },
              { label: '解读维度', value: `${DATASET_SPECS.dimensions} 维` },
              { label: '解压体积', value: DATASET_SPECS.uncompressedSize },
              { label: '压缩体积', value: DATASET_SPECS.compressedSize },
              { label: '覆盖范围', value: DATASET_SPECS.coverage },
              { label: '单盘字数', value: DATASET_SPECS.avgCharsPerChart },
              { label: '文件格式', value: DATASET_SPECS.format },
              { label: '校验算法', value: DATASET_SPECS.checksumAlgorithm },
              { label: '开源协议', value: DATASET_SPECS.license },
            ].map((item, i) => (
              <div key={i} className="bg-white rounded-xl border border-gray-200 p-6 hover:border-amber-300 transition-colors">
                <p className="text-sm text-gray-500 font-medium mb-1">{item.label}</p>
                <p className="text-xl font-semibold text-gray-900">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 13 维说明 */}
      <section className="py-16 px-4 bg-white border-y border-gray-200">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">
            13 维解读维度
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              '命宫·本命', '兄弟·协作', '夫妻·合作', '子女·创作',
              '财帛·商务', '疾厄·健康', '迁移·跨境', '仆役·团队',
              '官禄·事业', '田宅·基建', '福德·复盘', '父母·文书', '命宫·流年',
            ].map((dim, i) => (
              <div key={i} className="flex items-center gap-3 p-4 bg-amber-50 rounded-lg border border-amber-100">
                <span className="w-8 h-8 flex items-center justify-center bg-amber-600 text-white text-sm font-bold rounded">
                  {i + 1}
                </span>
                <span className="text-gray-800 font-medium">{dim}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 年份下载表格 */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between mb-6 gap-4">
            <h2 className="text-2xl font-bold text-gray-900 border-l-4 border-amber-600 pl-4">
              按年份下载 (1950–2026)
            </h2>
            <div className="flex flex-wrap gap-2 text-sm text-gray-600">
              <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full">✅ 可下载 = 已上传 R2</span>
              <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full">⏳ 待上传 = pending-upload</span>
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
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">Parquet</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">JSONL</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {YEARS.map((year) => {
                  const stat = YEAR_STATS[year];
                  const isReady = stat.sha256 !== 'pending-upload';
                  const base = `${R2_BASE}/v4.0/${year}`;
                  return (
                    <tr key={year} className={`hover:bg-gray-50 transition-colors ${!isReady ? 'opacity-60' : ''}`}>
                      <td className="px-4 py-3 font-mono font-medium text-gray-900">{year}</td>
                      <td className="px-4 py-3 text-gray-600">{stat.charts?.toLocaleString() || '—'}</td>
                      <td className="px-4 py-3 text-gray-600">{stat.sizeMB ? `${stat.sizeMB} MB` : '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-500 max-w-xs truncate">
                        {stat.sha256}
                      </td>
                      <td className="px-4 py-3">
                        {isReady ? (
                          <a href={`${base}/ziwei-v4.0-${year}.parquet.zst`} target="_blank" rel="noopener noreferrer"
                            className="text-amber-600 hover:underline text-sm font-medium">
                            下载 .parquet.zst
                          </a>
                        ) : (
                          <span className="text-gray-400 text-sm">待上传</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isReady ? (
                          <a href={`${base}/ziwei-v4.0-${year}.jsonl.zst`} target="_blank" rel="noopener noreferrer"
                            className="text-amber-600 hover:underline text-sm font-medium">
                            下载 .jsonl.zst
                          </a>
                        ) : (
                          <span className="text-gray-400 text-sm">待上传</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isReady ? (
                          <>
                            <a href={`${base}/ziwei-v4.0-${year}.parquet.zst.sha256`} target="_blank" rel="noopener noreferrer"
                              className="text-xs text-gray-500 hover:text-amber-600 mr-3">校验文件</a>
                            <button
                              onClick={() => navigator.clipboard.writeText(`${base}/ziwei-v4.0-${year}.parquet.zst`)}
                              className="text-xs text-gray-500 hover:text-amber-600"
                              title="复制下载链接"
                            >
                              📋
                            </button>
                          </>
                        ) : (
                          <span className="text-gray-400 text-sm">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-6 text-sm text-gray-600 max-w-3xl">
            <strong>说明：</strong> 以上链接指向 Cloudflare R2 存储桶。实际上传数据后，请将 <code>R2_PUBLIC_URL</code> 环境变量设为你的 R2 公共域名（或自定义域名），并把 <code>YEAR_STATS</code> 中的 <code>sha256</code> 替换为真实校验值。
            两种格式任选一：<strong>Parquet</strong> 适合列式分析；<strong>JSONL</strong> 适合逐行流式读取。均已 <strong>zstd</strong> 压缩，解压需 <code>zstd -d</code>。
          </p>
        </div>
      </section>

      {/* 全量下载 / 校验索引 */}
      <section className="py-16 px-4 bg-white border-y border-gray-200">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">
            全量下载 & 校验索引
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">📦 全量打包 (单文件)</h3>
              <p className="text-gray-600 mb-4">适合一次性下载镜像站，约 18 GB (zstd 压缩)</p>
              <a href={`${R2_BASE}/v4.0/ziwei-v4.0-full.parquet.zst`} target="_blank" rel="noopener noreferrer"
                className="inline-block px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors">
                下载全量 Parquet.zst
              </a>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">📋 校验清单 (SHA256SUMS)</h3>
              <p className="text-gray-600 mb-4">所有分片的 SHA256 校验值，用于验证下载完整性</p>
              <a href={`${R2_BASE}/v4.0/SHA256SUMS.txt`} target="_blank" rel="noopener noreferrer"
                className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                下载 SHA256SUMS.txt
              </a>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">📄 元数据索引 (index.json)</h3>
              <p className="text-gray-600 mb-4">字段定义、年份统计、数据字典，便于程序化接入</p>
              <a href={`${R2_BASE}/v4.0/index.json`} target="_blank" rel="noopener noreferrer"
                className="inline-block px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">
                下载 index.json
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 使用指南 */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">
            快速开始
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <span className="w-6 h-6 bg-amber-600 text-white rounded flex items-center justify-center text-sm font-bold">1</span>
                Python 读取 Parquet (推荐)
              </h3>
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg text-sm overflow-x-auto"><code>{`import polars as pl

# 读取单年份
df = pl.read_parquet("ziwei-v4.0-2020.parquet.zst")
print(df.shape)  # (366, 13+元数据列)

# 列名示例
# chart_id, year, month, day, hour, gender, 
# 命宫, 兄弟, 夫妻, 子女, 财帛, 疾厄, 
# 迁移, 仆役, 官禄, 田宅, 福德, 父母

# 筛选：2020 年命宫在子宫的盘
filtered = df.filter(pl.col("命宫") == "子")
`}</code></pre>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <span className="w-6 h-6 bg-amber-600 text-white rounded flex items-center justify-center text-sm font-bold">2</span>
                Python 读取 JSONL (流式)
              </h3>
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg text-sm overflow-x-auto"><code>{`import json, zstd

with open("ziwei-v4.0-2020.jsonl.zst", "rb") as f:
    dctx = zstd.ZstdDecompressor()
    with dctx.stream_reader(f) as reader:
        for line in reader:
            record = json.loads(line)
            # record: {"chart_id": "...", "年份": 2020, "月份": 1, ...}
            if record["命宫"] == "子":
                print(record)
            break  # 示例只读第一行
`}</code></pre>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <span className="w-6 h-6 bg-amber-600 text-white rounded flex items-center justify-center text-sm font-bold">3</span>
                校验下载完整性
              </h3>
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg text-sm overflow-x-auto"><code>{`# 单文件校验
sha256sum -c SHA256SUMS.txt 2>&1 | grep OK

# 或单独校验
sha256sum ziwei-v4.0-2020.parquet.zst
# 对比 SHA256SUMS.txt 中对应行
`}</code></pre>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <span className="w-6 h-6 bg-amber-600 text-white rounded flex items-center justify-center text-sm font-bold">4</span>
                解压缩
              </h3>
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg text-sm overflow-x-auto"><code>{`# zstd 解压 (保留原文件)
zstd -d ziwei-v4.0-2020.parquet.zst
# 生成 ziwei-v4.0-2020.parquet (约 200-400 MB)

# 或解压到标准输出管道
zstd -dc ziwei-v4.0-2020.parquet.zst | your_tool
`}</code></pre>
            </div>
          </div>
        </div>
      </section>

      {/* 许可 & 引用 */}
      <section className="py-16 px-4 bg-gray-50">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 border-l-4 border-amber-600 pl-4">
            许可协议 & 引用格式
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">⚖️ CC BY 4.0</h3>
              <ul className="text-gray-600 space-y-2 list-disc list-inside">
                <li>允许商业使用、修改、分发</li>
                <li>必须保留版权声明与许可链接</li>
                <li>需注明出处：本项目 + 倪海厦《天纪》</li>
                <li>不提供任何担保</li>
              </ul>
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer"
                className="mt-4 inline-block text-sm text-amber-600 hover:underline">
                查看完整许可证 →
              </a>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">📎 建议引用</h3>
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg text-sm overflow-x-auto"><code>{`@dataset{ziwei-v4.0,
  title = {紫微斗数 v4.0 解读数据集},
  author = {Renhuai123 (紫微斗数开源项目)},
  year = {2026},
  version = {v4.0},
  note = {基于倪海厦《天纪》教学体系，67.5万命盘×13维},
  url = {https://github.com/Renhuai123/ziwei-doushu},
  license = {CC BY 4.0}
}`}</code></pre>
            </div>
          </div>
        </div>
      </section>

      {/* Footer CTA */}
      <section className="py-16 px-4 bg-amber-900 text-white">
        <div className="max-w-6xl mx-auto text-center">
          <h2 className="text-2xl font-bold mb-4">在线体验完整功能</h2>
          <p className="text-amber-200 mb-6 max-w-xl mx-auto">
            不想下载 56.6 GB？访问在线站点直接排盘、AI 解读、查看命盘历史 —— 全部开放，无需注册。
          </p>
          <a href="https://ouranic.cn/?from=gh-download" target="_blank" rel="noopener noreferrer"
            className="inline-block px-8 py-3 bg-amber-600 hover:bg-amber-500 text-white font-medium rounded-lg transition-colors">
            🔮 打开 ouranic.cn 在线排盘
          </a>
        </div>
      </section>

      <footer className="py-8 px-4 text-center text-gray-500 text-sm border-t border-gray-200">
        <p>紫微斗数开源排盘引擎 · 算法是公开的传统智慧，不应该被锁在围墙里</p>
        <p className="mt-1">
          代码 <a href="https://github.com/Renhuai123/ziwei-doushu/blob/main/LICENSE" className="text-amber-600 hover:underline">MIT</a> ·
          数据 <a href="https://creativecommons.org/licenses/by/4.0/" className="text-amber-600 hover:underline">CC BY 4.0</a> ·
          古籍公版 · 倪师原话非商用
        </p>
      </footer>
    </main>
  );
}