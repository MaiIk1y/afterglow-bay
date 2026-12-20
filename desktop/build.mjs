// 把网页版游戏复制进 app/，改成离线可用：three.js 放本地，字体按游戏里用到的字取子集下载到本地。
// 用法：node build.mjs（npm run start / dist:win 会自动先跑它）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, '..');
const OUT = path.join(HERE, 'app');
const THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'vendor'), { recursive: true });
fs.cpSync(path.join(SRC, 'js'), path.join(OUT, 'js'), { recursive: true });

// three.js：和网页版同一个版本（r128）
const threeDir = path.join(HERE, 'node_modules', 'three');
const threeVer = JSON.parse(fs.readFileSync(path.join(threeDir, 'package.json'), 'utf8')).version;
if (threeVer !== '0.128.0') throw new Error(`需要 three@0.128.0，现在装的是 ${threeVer}`);
fs.copyFileSync(path.join(threeDir, 'build', 'three.min.js'), path.join(OUT, 'vendor', 'three.min.js'));
fs.copyFileSync(path.join(threeDir, 'LICENSE'), path.join(OUT, 'vendor', 'three-LICENSE.txt'));

let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const swap = (a, b) => {
  if (!html.includes(a)) throw new Error('index.html 里找不到：' + a);
  html = html.replace(a, b);
};
swap(THREE_CDN, 'vendor/three.min.js');
swap('进度只保存在这个浏览器里。', '进度保存在这台电脑上。');

// 字体：取页面和脚本里出现过的所有字符，向 Google Fonts 要子集，存到 app/fonts/
const fontBlock = html.match(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\s*<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\s*<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)">/);
if (!fontBlock) throw new Error('index.html 里找不到字体链接');
let fontsLocal = false;
try {
  let text = html;
  for (const f of fs.readdirSync(path.join(SRC, 'js')).filter(f => f.endsWith('.js'))) text += fs.readFileSync(path.join(SRC, 'js', f), 'utf8');
  const chars = new Set();
  for (let i = 32; i < 127; i++) chars.add(String.fromCharCode(i));
  for (const c of text) if (c.codePointAt(0) > 127) chars.add(c);
  // 字太多时接口会退回整套字体，所以每次只要 300 个字；每段返回的字体都带 unicode-range，可以并存
  const list = [...chars], dir = path.join(OUT, 'fonts');
  fs.mkdirSync(dir, { recursive: true });
  let css = '', n = 0;
  for (let i = 0; i < list.length; i += 300) {
    const url = fontBlock[1] + '&text=' + encodeURIComponent(list.slice(i, i + 300).join(''));
    const part = execFileSync('curl', ['-sSfL', '--max-time', '60', '-A', UA, url]).toString();
    if (!part.includes('fonts.gstatic.com/l/font')) throw new Error('字体接口没有按字取子集');
    for (const face of part.match(/@font-face\s*{[^}]*}/g) || []) {
      const u = face.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/);
      if (!u) continue;
      const name = `f${n + 1}.woff2`;
      try {
        execFileSync('curl', ['-sSfL', '--max-time', '60', '-A', UA, '-o', path.join(dir, name), u[1]], { stdio: ['ignore', 'ignore', 'ignore'] });
      } catch (e) {
        continue; // 这一段字在这款字体里一个也没有（比如英文字体遇到汉字），跳过
      }
      n++;
      css += face.replace(u[0], `url(${name})`) + '\n';
    }
  }
  if (!n) throw new Error('字体样式表里没有字体文件');
  fs.writeFileSync(path.join(dir, 'fonts.css'), css);
  html = html.replace(fontBlock[0], '<link rel="stylesheet" href="fonts/fonts.css">');
  fontsLocal = true;
  console.log(`字体：${chars.size} 个字符，${n} 个字体文件`);
} catch (e) {
  console.warn('字体没能下载到本地，桌面版会在联网时从网上加载，断网时用系统字体：', e.message);
}

// 只允许加载本地文件（字体没下载成功时放行 Google Fonts）
const g = fontsLocal ? '' : ' https://fonts.googleapis.com https://fonts.gstatic.com';
const csp = `default-src 'self' app:; script-src 'self' app: 'unsafe-inline' blob:; style-src 'self' app: 'unsafe-inline'${g}; font-src 'self' app: data:${g}; img-src 'self' app: data: blob:; connect-src 'self' app:`;
swap('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);
fs.writeFileSync(path.join(OUT, 'index.html'), html);
console.log('已生成', path.relative(SRC, OUT));
