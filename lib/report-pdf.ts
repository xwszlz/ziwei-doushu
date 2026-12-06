/**
 * 报告 HTML → PDF（纯前端，无需服务端 Chromium）
 *
 * 排版策略（v2）：按内容块边界分页，不再按固定像素拦腰切。
 *  1. 把报告容器内的顶层块元素（标题/表格/段落/解读段）视为不可分割块；
 *  2. 逐个累加到"当前页"，放不下就另起一页——标题不会与正文分离、表格不被切断；
 *  3. 单个块若超过一页高度（超长表格/解读段），才在该块内部按行切片；
 *  4. 每页用 html2canvas 单独渲染，jsPDF 逐页 addImage。
 *
 * 权衡：PDF 是图片式（文字不可选中），但中文用本机字体不乱码、黑金视觉保真，
 *       且不增加服务端 Chromium 部署负担。
 */

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_MM = 8;                  // 页边距，避免满版顶到打印边界
const SCALE = 2;                      // 2 倍像素密度
const MAX_CANVAS_HEIGHT = 10000;      // 单张 html2canvas 高度上限（留余量）

export interface PdfProgress {
  (info: { stage: 'render' | 'slice' | 'done'; page: number; total: number }): void;
}

/** 不可再分的块级标签：这些元素整体搬移，不拆散 */
const ATOMIC_TAGS = new Set(['TABLE', 'H1', 'H2', 'H3', 'H4', 'HEADER', 'FOOTER', 'HR', 'BLOCKQUOTE', 'DIV', 'OL', 'UL']);

/**
 * 把容器顶层子元素按"页容量"分成若干组。
 * 返回 HTMLElement[][] —— 每组是一页要渲染的块。
 * 位于离屏克隆节点上操作，不改动原文档。
 */
function paginateBlocks(source: HTMLElement, pageHeightPx: number): HTMLElement[][] {
  // 建一个离屏、同宽、可见布局的克隆，用于精确测量高度
  const measure = document.createElement('div');
  measure.style.cssText = `position:fixed;left:-10000px;top:0;width:${source.scrollWidth || 840}px;z-index:-9999;pointer-events:none;visibility:hidden;`;
  measure.innerHTML = source.innerHTML;
  document.body.appendChild(measure);

  const pages: HTMLElement[][] = [];
  let current: HTMLElement[] = [];
  let currentH = 0;

  const children = Array.from(measure.children) as HTMLElement[];
  const flush = () => { if (current.length) { pages.push(current); current = []; currentH = 0; } };

  for (const child of children) {
    const h = child.getBoundingClientRect().height || child.scrollHeight || 0;
    if (h <= 0) continue;
    if (h > pageHeightPx) {
      // 单块超高：独立成页（渲染时再按内部切片处理）
      flush();
      pages.push([child]);
      continue;
    }
    if (currentH + h > pageHeightPx && current.length) flush();
    current.push(child);
    currentH += h;
  }
  flush();

  measure.remove();
  return pages;
}

/**
 * 把一组块渲染成一张 canvas。若整组超上限，只截取前 MAX_CANVAS_HEIGHT 像素。
 */
async function renderPageBlocks(
  html2canvas: (el: HTMLElement, opts: Record<string, unknown>) => Promise<HTMLCanvasElement>,
  blocks: HTMLElement[],
  width: number,
): Promise<HTMLCanvasElement> {
  const holder = document.createElement('div');
  holder.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;z-index:-9999;pointer-events:none;`;
  for (const b of blocks) holder.appendChild(b.cloneNode(true) as HTMLElement);
  document.body.appendChild(holder);
  try {
    return await html2canvas(holder, {
      scale: SCALE,
      useCORS: true,
      backgroundColor: '#0b0b0d',
      logging: false,
      windowWidth: width,
      height: Math.min(holder.scrollHeight, MAX_CANVAS_HEIGHT),
    });
  } finally {
    holder.remove();
  }
}

/**
 * 把报告容器的 DOM 转成 PDF Blob。
 */
export async function renderReportToPdf(
  node: HTMLElement,
  onProgress?: PdfProgress,
): Promise<Blob> {
  const html2canvas = (await import('html2canvas')).default;
  const { jsPDF } = await import('jspdf');

  const width = node.scrollWidth || 840;
  // 一页可容纳的 DOM 像素高度：mm 按 96dpi 换算 ≈ 3.78px/mm，再扣页边距
  const pageHeightPx = Math.floor((A4_HEIGHT_MM - MARGIN_MM * 2) * 3.78);

  const blockPages = paginateBlocks(node, pageHeightPx);
  const total = blockPages.length || 1;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const innerW = A4_WIDTH_MM - MARGIN_MM * 2;
  const innerH = A4_HEIGHT_MM - MARGIN_MM * 2;

  let pageCount = 0;
  for (const blocks of blockPages) {
    const canvas = await renderPageBlocks(html2canvas as never, blocks, width);
    const pxPerMm = canvas.width / innerW;
    const pageCapacityPx = Math.floor(innerH * pxPerMm);

    // 若这张 canvas 仍超过一页（超高单块），在块内部按页高切片
    for (let offsetY = 0; offsetY < canvas.height; offsetY += pageCapacityPx) {
      const take = Math.min(pageCapacityPx, canvas.height - offsetY);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = take;
      const ctx = pageCanvas.getContext('2d');
      if (!ctx) throw new Error('无法创建 canvas 上下文');
      ctx.fillStyle = '#0b0b0d';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(canvas, 0, offsetY, canvas.width, take, 0, 0, canvas.width, take);

      if (pageCount > 0) pdf.addPage();
      pdf.addImage(
        pageCanvas.toDataURL('image/jpeg', 0.92),
        'JPEG',
        MARGIN_MM, MARGIN_MM,
        innerW, take / pxPerMm,
      );
      pageCount++;
    }
    onProgress?.({ stage: 'render', page: pageCount, total });
  }

  if (pageCount === 0) {
    pdf.addImage('', 'JPEG', 0, 0, 1, 1); // 极端空报告，保证 PDF 有效
  }
  onProgress?.({ stage: 'done', page: pageCount, total: pageCount });
  return pdf.output('blob');
}

/** 触发浏览器下载 Blob */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
