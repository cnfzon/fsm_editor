/* 把 index.html 引用的 CSS 和 JS 全部內嵌，產生可以離線使用的單一檔案 dist/fsm_editor.html。 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const html = read('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${read(f)}</style>`)
  .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${read(f).replace(/<\/script/gi, '<\\/script')}</script>`);
if (/(?:src|href)="(?:js|css)\//.test(html)) throw new Error('還有沒內嵌的檔案');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'fsm_editor.html'), html);
console.log(`dist/fsm_editor.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
