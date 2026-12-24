// legal/*.html -> public/*.html (web pages for Play Store). The app shows the same text inside Pengaturan.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), cfg = JSON.parse(readFileSync(join(root, 'app.config.json'), 'utf8'));
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const contact = cfg.contact ? `<a href="mailto:${esc(cfg.contact)}">${esc(cfg.contact)}</a>` : '<mark>[email kontak, diisi sebelum rilis]</mark>';
export const LEGAL = ['privasi', 'ketentuan'];
export const legal = name => readFileSync(join(root, 'legal', name + '.html'), 'utf8').replaceAll('{{app}}', esc(cfg.appName)).replaceAll('{{dev}}', esc(cfg.developer)).replaceAll('{{contact}}', contact);
const page = body => `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${/<h1>(.*?)<\/h1>/.exec(body)[1]} · ${esc(cfg.appName)}</title>
<style>:root{color-scheme:light dark;--bg:#F6F3E8;--t:#23281C;--s:#4E5446;--a:#55613F}@media(prefers-color-scheme:dark){:root{--bg:#1A1F17;--t:#ECE9DB;--s:#BDBCA9;--a:#D9BE8E}}body{margin:0;background:var(--bg);color:var(--t);font:17px/1.65 system-ui,sans-serif}main{max-width:640px;margin:0 auto;padding:40px 20px 72px}h1,h2{font-family:Georgia,serif;font-weight:400;line-height:1.25;text-wrap:balance}h1{font-size:32px;margin:0 0 4px}h2{font-size:21px;margin:34px 0 6px}p{margin:0 0 12px}.meta{color:var(--s);font-size:15px;margin-bottom:24px}ul{padding-left:20px;margin:0 0 12px}li{margin:6px 0}a{color:var(--a)}</style></head><body><main>
${body}</main></body></html>
`;
export function writePages() { mkdirSync(join(root, 'public'), { recursive: true }); for (const n of LEGAL) writeFileSync(join(root, 'public', n + '.html'), page(legal(n))); }
if (process.argv[1] === fileURLToPath(import.meta.url)) { writePages(); console.log('public/privasi.html dan public/ketentuan.html ditulis'); }
