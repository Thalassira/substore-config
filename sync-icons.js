// Python 不可用时的等价入口；两个入口共用 icons/mapping.json。
const fs = require('node:fs');
const path = require('node:path');

const ICONS = path.join(__dirname, 'icons');
const STANDARD = path.join(__dirname, 'scripts', 'mihomo-clash-party.js');
const PRESERVE = path.join(__dirname, 'scripts', 'mihomo-clash-party-preserve-dns.js');
const ICON_START = '  // ===== 策略组图标（Base64 离线内联）=====';
const ICON_END = '  // ===== 策略组图标生成结束 =====';
const DNS_START = '  // ===== 标准版 DNS 开始 =====';
const DNS_END = '  // ===== 标准版 DNS 结束 =====';
const HEADER = '// DNS 保留版：自动生成，请修改 mihomo-clash-party.js 后重新同步。';

function replaceBlock(source, start, end, replacement) {
  const left = source.indexOf(start);
  const right = source.indexOf(end);
  if (left < 0 || right <= left || left !== source.lastIndexOf(start) || right !== source.lastIndexOf(end)) {
    throw new Error(`区块标记缺失、重复或顺序错误：${start.trim()}`);
  }
  return source.slice(0, left) + replacement + source.slice(right + end.length);
}

function readIcons() {
  const mapping = JSON.parse(fs.readFileSync(path.join(ICONS, 'mapping.json'), 'utf8'));
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping) || !Object.keys(mapping).length) {
    throw new Error('icons/mapping.json 应为非空的分组到 PNG 文件名映射');
  }
  const icons = Object.create(null);
  for (const [name, filename] of Object.entries(mapping)) {
    if (!name || typeof filename !== 'string' || !filename.endsWith('.png') || /[\\/:]/.test(filename)) {
      throw new Error(`无效的图标映射：${name}`);
    }
    const data = fs.readFileSync(path.join(ICONS, filename));
    if (!data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
      throw new Error(`文件不是 PNG：${filename}`);
    }
    icons[name] = 'data:image/png;base64,' + data.toString('base64');
    console.log(`[OK] ${name} -> ${filename}`);
  }
  return icons;
}

function main() {
  const source = fs.readFileSync(STANDARD, 'utf8');
  const nl = source.includes('\r\n') ? '\r\n' : '\n';
  const icons = readIcons();
  const obj = JSON.stringify(icons, null, 2).replace(/\n/g, nl + '  ');
  const block = [ICON_START, '  var groupIcons = ' + obj + ';', ICON_END].join(nl);
  const standard = replaceBlock(source, ICON_START, ICON_END, block);
  const preserve = HEADER + nl + replaceBlock(standard, DNS_START, DNS_END, '  // 沿用输入的 DNS；未传入时不新增。');

  // 所有输入、两段标记及目标文件检查通过后再写入，避免覆盖同名手写脚本。
  if (fs.existsSync(PRESERVE) && !fs.readFileSync(PRESERVE, 'utf8').startsWith(HEADER)) {
    throw new Error(`${path.basename(PRESERVE)} 不是生成文件，请先备份并移开`);
  }
  if (source !== standard) fs.writeFileSync(STANDARD, standard, 'utf8');
  fs.writeFileSync(PRESERVE, preserve, 'utf8');
  console.log(`[完成] ${Object.keys(icons).length} 个图标，已同步 ${path.basename(STANDARD)} 和 ${path.basename(PRESERVE)}`);
}

try {
  main();
} catch (error) {
  console.error(`[错误] ${error.message}`);
  process.exitCode = 1;
}
