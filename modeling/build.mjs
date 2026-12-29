// Produce un singur index.html, fără dependențe externe: merge pe orice hosting sau cu dublu click.
import { readFileSync, writeFileSync } from 'fs';
import { buildSync } from 'esbuild';
process.chdir(import.meta.dirname);
const read = f => readFileSync(f, 'utf8');
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const cfg = JSON.parse(read('config.json'));
if (!/^https:\/\/(www\.)?instagram\.com\//.test(cfg.instagram)) throw new Error('config.json: "instagram" trebuie să fie un link https://www.instagram.com/...');
const font = s => readFileSync(`node_modules/@fontsource-variable/albert-sans/files/albert-sans-${s}-wght-normal.woff2`).toString('base64');
const js = buildSync({ entryPoints: ['src/app.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', legalComments: 'none' })
  .outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const css = read('src/styles.css').replace('__LATIN__', font('latin')).replace('__LATINEXT__', font('latin-ext'));
const html = read('src/index.html')
  .replaceAll('{{NUME}}', () => esc(cfg.nume)).replaceAll('{{INSTAGRAM}}', () => esc(cfg.instagram))
  .replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
writeFileSync('index.html', html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
