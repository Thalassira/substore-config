const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadMain(filename, label) {
  let main, version, problem;
  try {
    const source = fs.readFileSync(path.join(__dirname, 'scripts', filename), 'utf8');
    version = source.match(/Clash Party (V[\d.]+)/)?.[1];
    main = vm.runInNewContext(source + '\nmain', { console: { log() {} } }, { filename });
  } catch (error) {
    const line = error.stack?.split('\n')[0].split(':')[1];
    if (error.code === 'ENOENT') problem = `缺少 scripts/${filename}`;
    else if (error.name === 'SyntaxError') problem = `${filename} ${line ? `第 ${line} 行` : ''}有语法错误`;
    else problem = `无法加载 ${filename}，请检查读取权限和 main 函数`;
  }
  test(`脚本基础检查：${label}脚本加载`, t => {
    if (problem) assert.fail(problem);
    assert.equal(typeof main, 'function', `${filename} 缺少可用的 main 函数`);
    if (version && label === '标准版') t.diagnostic(`脚本版本：${version}`);
  });
  return main;
}

const standard = loadMain('mihomo-clash-party.js', '标准版');
const preserve = loadMain('mihomo-clash-party-preserve-dns.js', 'DNS 保留版');
// 脚本加载失败时，只报告根因，不把后续每一项都报成失败。
if (typeof standard !== 'function' || typeof preserve !== 'function') return;
const proxy = (name, server) => ({ name, type: 'socks5', server, port: 1080 });
const entry = '\u{1F343}美国-01';
const home = proxy('住宅出口', '192.0.2.3');
const mixed = [
  proxy('普通节点', '192.0.2.1'), proxy('Muse', '192.0.2.2'), home,
  proxy(entry, '192.0.2.1'), proxy('Muse', '192.0.2.4'), proxy('香港→日本', '192.0.2.5')
];

for (const [label, fields] of [
  ['原配置没有 DNS', {}],
  ['原配置未给 DNS 赋值', { dns: undefined }],
  ['原配置将 DNS 留空', { dns: null }],
  ['原配置已关闭 DNS', { dns: { enable: false } }],
  ['原配置使用自定义 DNS', { dns: { enable: true, 'nameserver-policy': { '+.example.com': ['192.0.2.10'] },
    'proxy-server-nameserver': ['192.0.2.11'] } }]
]) {
  test(`DNS 配置：${label}时的处理`, () => {
    const before = JSON.stringify(fields.dns);
    const input = { ...fields, proxies: mixed, 'proxy-providers': { sample: {} } };
    const normal = standard({ ...input });
    const kept = preserve(input);
    assert.equal(normal.dns?.enable, true, '标准版没有启用 DNS');
    assert.equal(normal.dns['enhanced-mode'], 'fake-ip', '标准版未启用虚拟地址模式');
    assert.notStrictEqual(normal.dns, fields.dns, '标准版未写入独立的 DNS 配置');
    assert.equal(Object.hasOwn(kept, 'dns'), Object.hasOwn(fields, 'dns'), '保留版新增或删除了 DNS 字段');
    assert.strictEqual(kept.dns, fields.dns, '保留版替换了原有 DNS');
    assert.equal(JSON.stringify(kept.dns), before, '保留版修改了原有 DNS 内容');
    assert.equal(Object.hasOwn(kept, 'proxy-providers'), false, '保留版未移除外部节点来源');
    const { dns: normalDNS, ...a } = normal;
    const { dns: keptDNS, ...b } = kept;
    assert.ok(JSON.stringify(a) === JSON.stringify(b), '除 DNS 外输出有差异，请重新同步');
  });
}

test('DNS 配置：保留版不按机场域名添加 DNS', () => {
  for (const server of ['hk.quandao.com', 'QUANDAO.COM.', 'hk.jiandaoyun.com', 'sample.invalid']) {
    const config = preserve({ proxies: [proxy('测试', server)] });
    assert.equal(Object.hasOwn(config, 'dns'), false, `保留版为 ${server} 额外添加了 DNS`);
  }
});

test('节点功能：空订阅和缺少机场入口时阻止意外直连', () => {
  for (const run of [standard, preserve]) {
    const groups = run({})['proxy-groups'];
    assert.ok(!groups.some(g => g.name === '机场入口'), '空订阅不应出现机场入口');
    assert.deepEqual(Array.from(groups.find(g => g.name === 'Proxy')?.proxies ?? []), ['REJECT'], '空订阅的 Proxy 应拒绝连接');
    const blocked = run({ proxies: [home] })['proxy-groups'].find(g => g.name === '机场入口');
    assert.deepEqual(Array.from(blocked?.proxies ?? []), ['REJECT'], '没有合格入口时，机场入口应拒绝连接');
  }
});

test('节点功能：节点顺序、去重和重名保护', () => {
  const config = standard({ proxies: mixed });
  const names = Array.from(config.proxies, p => p.name);
  assert.deepEqual(names, [entry, 'Muse-节点', '住宅出口', 'Muse-节点-2', '香港→日本'], '节点顺序或去重后的名称不符合预期');
});

test('节点功能：地区归类和住宅链式代理', () => {
  const config = standard({ proxies: mixed });
  const group = name => {
    const found = config['proxy-groups'].find(g => g.name === name);
    assert.ok(found, `缺少策略组：${name}`);
    return found;
  };
  assert.equal(config.proxies[2]?.['dialer-proxy'], '机场入口', '住宅节点没有经过机场入口');
  assert.equal(group('机场入口').type, 'fallback', '机场入口没有启用故障转移');
  assert.deepEqual([...group('机场入口').proxies], [entry], '机场入口的候选节点不正确');
  assert.deepEqual([...group('日本').proxies], ['香港→日本'], '经香港中转到日本的节点应归入日本');
  assert.deepEqual([...group('香港').proxies], ['REJECT'], '香港空组应拒绝连接');
});

test('策略组与图标：分组名称、引用和循环检查', () => {
  const config = standard({ proxies: mixed });
  const groups = new Map(config['proxy-groups'].map(g => [g.name, g]));
  assert.equal(groups.size, config['proxy-groups'].length, '存在重名的策略组');
  assert.deepEqual(Array.from(groups.get('Google Drive')?.proxies ?? []), ['Google'], 'Google Drive 应跟随 Google');
  const done = new Set(['DIRECT', 'REJECT', ...config.proxies.map(p => p.name)]);
  const visiting = new Set();
  function visit(name) {
    if (done.has(name)) return;
    assert.ok(groups.has(name), `未知策略：${name}`);
    assert.ok(!visiting.has(name), `循环引用：${name}`);
    visiting.add(name);
    const group = groups.get(name);
    assert.ok(group.proxies.length, `空策略组：${name}`);
    group.proxies.forEach(visit);
    visiting.delete(name);
    done.add(name);
  }
  for (const name of groups.keys()) visit(name);
});

test('策略组与图标：内嵌图标与本地图片一致', t => {
  const groups = standard({ proxies: mixed })['proxy-groups'];
  let mapping;
  try { mapping = require('./icons/mapping.json'); }
  catch { assert.fail('无法读取 icons/mapping.json，请检查文件和格式'); }
  for (const name of Object.keys(mapping)) {
    assert.ok(groups.some(g => g.name === name), `图标映射没有对应的策略组：${name}`);
  }
  for (const { name, icon } of groups) {
    assert.ok(Object.hasOwn(mapping, name), `缺少图标映射：${name}`);
    let png;
    try { png = fs.readFileSync(path.join(__dirname, 'icons', mapping[name]), 'base64'); }
    catch { assert.fail(`无法读取 ${name} 的图标：${mapping[name]}`); }
    assert.ok(icon === 'data:image/png;base64,' + png, `${name} 的图标未同步，请运行一键同步图标`);
  }
  t.diagnostic(`图标完整性：${groups.length}/${Object.keys(mapping).length}`);
});

test('分流规则：规则集和目标策略组引用', () => {
  const config = standard({ proxies: mixed });
  const targets = new Set(['DIRECT', 'REJECT', ...config['proxy-groups'].map(g => g.name)]);
  const rules = config.rules;
  for (const rule of rules) {
    const [kind, key, policy] = rule.split(',');
    if (kind === 'RULE-SET') assert.ok(Object.hasOwn(config['rule-providers'], key), `缺少规则集：${key}`);
    assert.ok(targets.has(kind === 'MATCH' ? key : policy), `未知分流目标：${rule}`);
  }
});

test('分流规则：专属服务优先匹配，兜底规则排在最后', () => {
  const rules = standard({ proxies: mixed }).rules;
  function before(first, second) {
    assert.ok(rules.includes(first) && rules.indexOf(first) < rules.indexOf(second), `${first} 应在 ${second} 之前`);
  }
  const ai = 'RULE-SET,ai_other_domain,AI';
  const google = 'RULE-SET,google_domain,Google';
  for (const rule of ['RULE-SET,openai_domain,OpenAI', 'RULE-SET,claude_domain,Claude',
    'RULE-SET,google_gemini_domain,Gemini', 'DOMAIN-SUFFIX,muse.ai,Muse']) before(rule, ai);
  before(ai, google);
  before('RULE-SET,youtube_domain,YouTube', google);
  before('DOMAIN,drive.google.com,Google Drive', google);
  before(google, 'RULE-SET,geolocation-!cn,国际');
  assert.equal(rules.at(-1), 'MATCH,兜底策略', '最后一条规则应为 MATCH,兜底策略');
});
