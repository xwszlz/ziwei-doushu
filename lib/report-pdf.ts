/**
 * 报告 HTML → PDF（纯前端，无需服务端 Chromium）
 *
 * 原理：html2canvas 把报告 DOM 渲染成长图 → 按 A4 页高切片 →
 *       jsPDF 逐页 addImage → 输出 PDF Blob 直接下载。
 *
 * 权衡：PDF 是图片式（文字不可选中/搜索），但黑金视觉 100% 保真、
 *       中文用浏览器本机字体渲染不乱码，且不增加服务端部署负担。
 *
 * 切片的坑：html2canvas 默认最大画布约 16384px，超长报告会失败。
 *          这里按 maxCanvasHeight 分段渲染，每段单独出图再拼，绕开上限。
 */

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_MM = 0;             // 黑金报告满版设计，不留白边
const SCALE = 2;                 // 2 倍像素密度，兼顾清晰与体积
const MAX_CANVAS_HEIGHT = 11000; // 单次 html2canvas 高度上限（留余量）

export interface PdfProgress {
  (info: { stage: 'render' | 'slice' | 'done'; page: number; total: number }): void;
}

/**
 * 把报告容器的 DOM 转成 PDF Blob。
 * @param node 已挂载在文档中的报告 DOM 节点
 * @param onProgress 进度回调（可选）
 */
export async function renderReportToPdf(
  node: HTMLElement,
  onProgress?: PdfProgress,
): Promise<Blob> {
  const html2canvas = (await import('html2canvas')).default;
  const { jsPDF } = await import('jspdf');

  const totalHeight = node.scrollHeight;
  const totalWidth = node.scrollWidth || 800;
  const segmentCount = Math.max(1, Math.ceil(totalHeight / MAX_CANVAS_HEIGHT));

  // 1) 分段渲染成长图（绕开 canvas 高度上限）
  const slices: HTMLCanvasElement[] = [];
  for (let s = 0; s < segmentCount; s++) {
    const segTop = s * MAX_CANVAS_HEIGHT;
    const segHeight = Math.min(MAX_CANVAS_HEIGHT, totalHeight - segTop);
    const canvas = await html2canvas(node, {
      scale: SCALE,
      useCORS: true,
      backgroundColor: '#0b0b0d',
      logging: false,
      y: segTop,
      height: segHeight,
      windowWidth: totalWidth,
    });
    slices.push(canvas);
    onProgress?.({ stage: 'render', page: s + 1, total: segmentCount });
  }

  // 2) 每段按 A4 页高切页，逐页写入 PDF
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const innerW = A4_WIDTH_MM - MARGIN_MM * 2;
  const innerH = A4_HEIGHT_MM - MARGIN_MM * 2;

  let pageCount = 0;
  let first = true;
  for (const canvas of slices) {
    const pxPerMm = canvas.width / innerW;
    const pageHeightPx = Math.max(1, Math.floor(innerH * pxPerMm));

    for (let offsetY = 0; offsetY < canvas.height; offsetY += pageHeightPx) {
      const take = Math.min(pageHeightPx, canvas.height - offsetY);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = take;
      const ctx = pageCanvas.getContext('2d');
      if (!ctx) throw new Error('无法创建 canvas 上下文');
      ctx.fillStyle = '#0b0b0d';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(canvas, 0, offsetY, canvas.width, take, 0, 0, canvas.width, take);

      if (!first) pdf.addPage();
      pdf.addImage(
        pageCanvas.toDataURL('image/jpeg', 0.92),
        'JPEG',
        MARGIN_MM, MARGIN_MM,
        innerW, take / pxPerMm,
      );
      first = false;
      pageCount++;
      onProgress?.({ stage: 'slice', page: pageCount, total: pageCount });
    }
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
