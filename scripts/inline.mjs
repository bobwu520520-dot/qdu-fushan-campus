/**
 * 把 Vite 构建产物 dist/ 内联为单个可直接双击打开的 HTML 文件（离线可用，无跨域问题）。
 * 用法：npm run build && node scripts/inline.mjs
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const assets = join(dist, 'assets');

let html = readFileSync(join(dist, 'index.html'), 'utf8');
const files = readdirSync(assets);

const cssFile = files.find((f) => f.endsWith('.css'));
const jsFile = files.find((f) => f.endsWith('.js'));

if (cssFile) {
  const css = readFileSync(join(assets, cssFile), 'utf8');
  html = html.replace(new RegExp(`<link[^>]*href="[^"]*${cssFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`), () => `<style>\n${css}\n</style>`);
}

if (jsFile) {
  let js = readFileSync(join(assets, jsFile), 'utf8');
  js = js.replace(/<\/script/gi, '<\\/script');
  html = html.replace(new RegExp(`<script[^>]*src="[^"]*${jsFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*></script>`), () => `<script type="module">\n${js}\n</script>`);
}

const outPath = join(root, 'qdu-campus.html');
writeFileSync(outPath, html, 'utf8');
console.log('单文件已生成：', outPath, `(${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(0)} KB)`);
