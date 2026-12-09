/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['lunar-javascript'],
  skipTrailingSlashRedirect: true,
  // public/nishi/ 是自包含静态站点（目录结构 index.html）。
  // Next.js 按精确文件路径服务 public，目录路径 /nishi/ 不会自动命中 index.html。
  // 用 afterFiles rewrites：真实存在的静态文件（_next/css、images/svg）优先命中，
  // 只有目录形式才回退到对应的 index.html。
  async rewrites() {
    return [
      { source: '/nishi', destination: '/nishi/index.html' },
      { source: '/nishi/', destination: '/nishi/index.html' },
      { source: '/nishi/:path*/', destination: '/nishi/:path*/index.html' },
      { source: '/nishi/:path*', destination: '/nishi/:path*/index.html' },
    ];
  },
};

module.exports = nextConfig;
