/**
 * 构建期拉取「硒康」单页应用的干净源码并写入 www/index.html
 *
 * 为什么不在仓库里存这份 HTML：
 *   应用本体是约 530 KB 的单文件，走 API 内联推送代价过高，改为构建时从已发布的
 *   线上页面反向取回。线上页面把我们整个文档内联在同一份 HTML 里（前面是宿主运行时，
 *   从第一个 <meta charset="UTF-8"> 起是应用本体），只是被注入了 data-inspector-id 属性，
 *   剔除后与本地原文件逐字节一致（已本地校验 normalized equal: True）。
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const PRIMARY = process.env.PUBLISH_URL || 'https://4mt2ys8tsdhfd.doubao.link/app/app_17mhjs2vyss';
const FALLBACKS = ['https://4mt2ys8tsdhfd.doubao.link/app/app_17mhjs2vyss'];
const OUT_DIR = 'www';
const OUT_FILE = path.join(OUT_DIR, 'index.html');

const MUST_HAVE = [
  '硒康',
  'id="hairReport"',
  'function interpretHair',
  'webkitSpeechRecognition',
  'speechSynthesis',
  'function typeOut',
];

function rebuild(raw) {
  const start = raw.indexOf('<meta charset="UTF-8"');
  if (start < 0) throw new Error('未找到应用起点 <meta charset="UTF-8">，页面结构可能已变化');
  const endTag = '</html>';
  const end = raw.lastIndexOf(endTag);
  if (end < 0 || end < start) throw new Error('未找到收尾 </html>');
  let body = raw.slice(start, end + endTag.length);
  // 剔除宿主注入的检查器标记
  body = body.replace(/\s+data-inspector-id="[^"]*"/g, '');
  return '<!DOCTYPE html>\n<html lang="zh-CN"><head>' + body;
}

async function grab(url) {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36 SekangBuild/1.0',
      'accept-language': 'zh-CN,zh;q=0.9',
    },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  const text = await res.text();
  if (!text.includes('</html>')) throw new Error(`${url} 返回内容不完整`);
  return text;
}

const urls = [...new Set([PRIMARY, ...FALLBACKS])];
let html = null;
let used = null;
for (const url of urls) {
  try {
    const raw = await grab(url);
    const candidate = rebuild(raw);
    const missing = MUST_HAVE.filter((k) => !candidate.includes(k));
    if (missing.length) throw new Error('重建结果缺少关键标记: ' + missing.join(', '));
    if (candidate.length < 200000) throw new Error('重建结果过小，疑似截断');
    html = candidate;
    used = url;
    break;
  } catch (err) {
    console.log(`[fetch-app] ${url} 失败: ${err.message}`);
  }
}

if (!html) {
  console.error('[fetch-app] 所有来源均失败，构建终止');
  process.exit(1);
}

const stamp = `\n<!-- build: ${new Date().toISOString()} source: ${used} bytes: ${Buffer.byteLength(html, 'utf8')} -->\n`;
await fs.mkdir(OUT_DIR, { recursive: true });
await fs.writeFile(OUT_FILE, html + stamp, 'utf8');
console.log(`[fetch-app] OK ${used} -> ${OUT_FILE} (${Buffer.byteLength(html, 'utf8')} bytes)`);
