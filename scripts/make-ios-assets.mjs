/**
 * 生成 iOS 的 AppIcon 与启动图（从同一套 SVG 出发，保证与安卓图标一致）。
 * 仅依赖 sharp，在 macOS runner 上可直接运行。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ASSETS = 'ios/App/App/Assets.xcassets';
const ICON = 'resources/icon.svg';
const BG = '#0b2f2a';

// [size, scale, idiom]
const ICONS = [
  [20, 1, 'iphone'], [20, 2, 'iphone'], [20, 3, 'iphone'],
  [29, 1, 'iphone'], [29, 2, 'iphone'], [29, 3, 'iphone'],
  [40, 1, 'iphone'], [40, 2, 'iphone'], [40, 3, 'iphone'],
  [60, 2, 'iphone'], [60, 3, 'iphone'],
  [20, 1, 'ipad'], [20, 2, 'ipad'],
  [29, 1, 'ipad'], [29, 2, 'ipad'],
  [40, 1, 'ipad'], [40, 2, 'ipad'],
  [76, 1, 'ipad'], [76, 2, 'ipad'],
  [83.5, 2, 'ipad'],
  [1024, 1, 'ios-marketing'],
];

async function ensure(d) {
  await fs.mkdir(d, { recursive: true });
}

async function render(svg, size, out) {
  await sharp(Buffer.from(svg), { density: 384 })
    .resize(size, size, { fit: 'contain' })
    .flatten({ background: BG })
    .png({ compressionLevel: 9 })
    .toFile(out);
}

async function prune(dir, keep) {
  for (const name of await fs.readdir(dir)) {
    if (name === 'Contents.json' || keep.has(name)) continue;
    await fs.rm(path.join(dir, name), { force: true, recursive: true });
  }
}

async function main() {
  if (!(await fs.stat(ASSETS).catch(() => null))) {
    throw new Error(`未找到 ${ASSETS}，请先执行 npx cap add ios`);
  }
  const icon = await fs.readFile(ICON, 'utf8');

  const iconDir = path.join(ASSETS, 'AppIcon.appiconset');
  await ensure(iconDir);
  const images = [];
  const seen = new Set();
  for (const [size, scale, idiom] of ICONS) {
    const px = Math.round(size * scale);
    const file = `icon-${size}x${size}@${scale}x.png`;
    if (!seen.has(file)) {
      seen.add(file);
      await render(icon, px, path.join(iconDir, file));
    }
    images.push({ size: `${size}x${size}`, idiom, filename: file, scale: `${scale}x` });
  }
  await fs.writeFile(
    path.join(iconDir, 'Contents.json'),
    JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) + '\n',
    'utf8'
  );
  await prune(iconDir, seen);

  // 启动图：深色底 + 居中图标（去掉图标自带的圆角卡片底，避免与背景出现色块差）
  const splashSvg = icon.replace(/<rect width="1024" height="1024" rx="228"[^>]*\/>/, '');
  const splashDir = path.join(ASSETS, 'Splash.imageset');
  await ensure(splashDir);
  const splashScales = [[512, '1x'], [1024, '2x'], [1536, '3x']];
  const splashImages = [];
  for (const [px, scale] of splashScales) {
    const mark = Math.round(px * 0.42);
    const badge = await sharp(Buffer.from(splashSvg), { density: 384 })
      .resize(mark, mark, { fit: 'contain' })
      .png()
      .toBuffer();
    const file = `splash-${scale}.png`;
    await sharp({ create: { width: px, height: px, channels: 3, background: BG } })
      .composite([{ input: badge, gravity: 'center' }])
      .png({ compressionLevel: 9 })
      .toFile(path.join(splashDir, file));
    splashImages.push({ idiom: 'universal', filename: file, scale });
  }
  await fs.writeFile(
    path.join(splashDir, 'Contents.json'),
    JSON.stringify({ images: splashImages, info: { author: 'xcode', version: 1 } }, null, 2) + '\n',
    'utf8'
  );
  await prune(splashDir, new Set(splashImages.map((i) => i.filename)));

  console.log(`[ios-assets] AppIcon ${seen.size} 张，Splash ${splashImages.length} 张`);
}

main().catch((e) => {
  console.error('[ios-assets] 失败:', e.message);
  process.exit(1);
});
