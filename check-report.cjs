// 一键入口使用此报告；命令行 node --test 仍可查看完整的断言和调用栈。
const color = (code, text) => process.stdout.isTTY && !process.env.NO_COLOR
  ? `\x1b[${code}m${text}\x1b[0m` : text;
const line = '='.repeat(52);

module.exports = async function* report(events) {
  const started = Date.now();
  const groups = new Map();
  let passed = 0, failed = 0, skipped = 0;
  let elapsed, icons, version;
  let incomplete = false;

  for await (const { type, data } of events) {
    if (type === 'test:diagnostic') {
      if (data.message.startsWith('图标完整性：')) icons = data.message;
      if (data.message.startsWith('脚本版本：')) version = data.message.slice(5);
    }
    if (type === 'test:summary' && !data.file) {
      elapsed = data.duration_ms;
      incomplete = data.success === false;
    }
    if (type !== 'test:pass' && type !== 'test:fail') continue;

    // 分组来自检查项名称，不解析英文输出，也不依赖检查项的数量或顺序。
    const split = data.name.indexOf('：');
    const group = split < 0 ? '检查程序' : data.name.slice(0, split);
    const name = split < 0 ? data.name : data.name.slice(split + 1);
    if (!groups.has(group)) groups.set(group, []);
    const rows = groups.get(group);
    if (data.skip || data.todo) {
      skipped++;
      rows.push(color(93, `[未检查] ${name}`));
    } else if (type === 'test:fail') {
      failed++;
      const error = data.details?.error;
      const message = (error?.cause?.message || error?.message || '').split('\n')[0];
      const reason = /[\u4e00-\u9fff]/.test(message) ? message : '无法完成检查，请查看命令行详细报告。';
      rows.push(color(91, `[失败] ${name}\n           ${reason}`));
    } else {
      passed++;
      rows.push(color(92, `[通过] ${name}`));
    }
  }

  yield `${line}\n    Mihomo 双版本配置检查${version ? '  ' + version : ''}\n${line}\n`;
  let step = 0;
  for (const [group, rows] of groups) {
    yield `\n[${++step}/${groups.size}] ${group}\n`;
    if (group === 'DNS 配置') yield '    模拟不同输入：标准版自动配置 DNS，保留版沿用原设置，其余配置应一致。\n';
    for (const row of rows) yield `    ${row}\n`;
  }
  const seconds = ((elapsed ?? (Date.now() - started)) / 1000).toFixed(2);
  yield `\n${line}\n`;
  if (!passed || failed || skipped || incomplete) {
    process.exitCode = 1;
    yield color(91, failed ? '  检查未通过' : '  检查未完成') + '\n';
    yield `  通过 ${passed} 项，失败 ${failed} 项，未检查 ${skipped} 项\n`;
    yield color(93, '  [提示] 请先处理上面的问题，暂不要发布。') + '\n';
  } else {
    yield color(92, `  全部通过，共 ${passed} 项`) + '\n';
    if (icons) yield `  ${icons}\n`;
    yield color(93, '  [提示] 仅检查本地配置，未验证真实节点和网络连接。') + '\n';
  }
  yield `  检查耗时：${seconds} 秒\n${line}\n\n`;
};
