/**
 * 生成启动器图标、自适应图标与启动图。
 * 只依赖 sharp（在 GitHub Actions 的 Node 上可离线安装预编译二进制）。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const RES = 'android/app/src/main/res';
const ICON = 'resources/icon.svg';
const ICON_ROUND = 'resources/icon-round.svg';
const ICON_FG = 'resources/icon-foreground.svg';
const BG = '#0b2f2a';

const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const ADAPTIVE = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_bg" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;

async function ensure(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function render(svg, size, out, flatten = false) {
  let img = sharp(Buffer.from(svg), { density: 384 }).resize(size, size, { fit: 'contain' });
  if (flatten) img = img.flatten({ background: BG });
  await img.png({ compressionLevel: 9 }).toFile(out);
  return out;
}

async function main() {
  if (!(await fs.stat(RES).catch(() => null))) {
    throw new Error(`未找到 ${RES}，请先执行 npx cap add android`);
  }
  const icon = await fs.readFile(ICON, 'utf8');
  const iconRound = await fs.readFile(ICON_ROUND, 'utf8');
  const iconFg = await fs.readFile(ICON_FG, 'utf8');

  const written = [];

  for (const [name, k] of Object.entries(DENSITY)) {
    const dir = path.join(RES, `mipmap-${name}`);
    await ensure(dir);
    const legacy = Math.round(48 * k);
    const fg = Math.round(108 * k);
    written.push(await render(icon, legacy, path.join(dir, 'ic_launcher.png')));
    written.push(await render(iconRound, legacy, path.join(dir, 'ic_launcher_round.png')));
    written.push(await render(iconFg, fg, path.join(dir, 'ic_launcher_foreground.png')));
    await sharp({ create: { width: fg, height: fg, channels: 4, background: BG } })
      .png({ compressionLevel: 9 })
      .toFile(path.join(dir, 'ic_launcher_bg.png'));
    written.push(path.join(dir, 'ic_launcher_bg.png'));
  }

  const anydpi = path.join(RES, 'mipmap-anydpi-v26');
  await ensure(anydpi);
  await fs.writeFile(path.join(anydpi, 'ic_launcher.xml'), ADAPTIVE, 'utf8');
  await fs.writeFile(path.join(anydpi, 'ic_launcher_round.xml'), ADAPTIVE, 'utf8');

  // 启动图：覆盖工程自带的 splash.png（保持原尺寸，中间贴图标）
  const splashFiles = [];
  async function walk(dir) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(p);
      else if (/^splash\.png$/i.test(entry.name)) splashFiles.push(p);
    }
  }
  await walk(RES);

  for (const file of splashFiles) {
    const meta = await sharp(file).metadata();
    const w = meta.width || 2732;
    const h = meta.height || 2732;
    const mark = Math.round(Math.min(w, h) * 0.3);
    const badge = await sharp(Buffer.from(icon), { density: 384 })
      .resize(mark, mark, { fit: 'contain' })
      .png()
      .toBuffer();
    await sharp({ create: { width: w, height: h, channels: 3, background: BG } })
      .composite([{ input: badge, gravity: 'center' }])
      .png({ compressionLevel: 9 })
      .toFile(file);
    written.push(file);
  }

  console.log(`[assets] 生成 ${written.length} 个图标/启动图，splash 覆盖 ${splashFiles.length} 个`);
}

main().catch((err) => {
  console.error('[assets] 失败:', err.message);
  process.exit(1);
});
