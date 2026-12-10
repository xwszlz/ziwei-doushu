/**
 * 生成判语出处 ID → 古籍原段落链接的静态映射。
 * 运行：npx tsx scripts/gen-classic-links.ts
 * 目的：前端只加载一张小映射表即可精确跳转，无需把古籍全文打进客户端 bundle。
 */
import { writeFileSync } from 'node:fs';
import { STAR_JUDGMENTS } from '../lib/ziwei/star-db-content';
import { getParagraphById } from '../lib/classics';

const ids = new Set<string>();
for (const judgment of Object.values(STAR_JUDGMENTS)) {
  if (!judgment) continue;
  for (const raw of Object.values(judgment)) {
    for (const m of raw.matchAll(/(?:gsf|qj|qz|qs)-\d+-\d+|qz-[^，。、\s]+/g)) {
      ids.add(m[0]);
    }
  }
}

const links: Record<string, string> = {};
const unresolved: string[] = [];
for (const id of [...ids].sort()) {
  const hit = getParagraphById(id);
  if (hit) links[id] = `/library/${hit.book.slug}/${hit.chapterIdx}#${id}`;
  else unresolved.push(id);
}

const body = [
  '/** 由 scripts/gen-classic-links.ts 生成，勿手改。 */',
  'export const CLASSIC_LINKS: Record<string, string> = {',
  ...Object.entries(links).map(([id, url]) => `  '${id}': '${url}',`),
  '};',
  '',
].join('\n');

writeFileSync('lib/daily/classic-links.generated.ts', body, 'utf8');
console.log(`generated ${Object.keys(links).length} links; unresolved ${unresolved.length}: ${unresolved.join(', ')}`);
