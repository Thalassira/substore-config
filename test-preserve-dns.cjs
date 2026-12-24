const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadMain(filename) {
  const source = fs.readFileSync(path.join(__dirname, 'scripts', filename), 'utf8');
  return vm.runInNewContext(source + '\nmain', { console: { log() {} } }, { filename });
}

const standard = loadMain('mihomo-clash-party.js');
const preserve = loadMain('mihomo-clash-party-preserve-dns.js');
const proxy = (name, server) => ({ name, type: 'socks5', server, port: 1080 });
const entry = '\u{1F343}美国-01';
const home = proxy('住宅出口', '192.0.2.3');
const mixed = [
  proxy('普通节点', '192.0.2.1'), proxy('Muse', '192.0.2.2'), home,
  proxy(entry, '192.0.2.1'), proxy('Muse', '192.0.2.4'), proxy('香港→日本', '192.0.2.5')
];

for (const [label, fields] of [
  ['缺少 dns 字段', {}],
  ['显式 undefined', { dns: undefined }],
  ['显式 null', { dns: null }],
  ['已关闭 DNS', { dns: { enable: false } }],
  ['自定义 DNS', { dns: { enable: true, 'nameserver-policy': { '+.example.com': ['192.0.2.10'] },
    'proxy-server-nameserver': ['192.0.2.11'] } }]
]) {
  test(`标准版写入 DNS，保留版不改输入：${label}`, () => {
    const before = JSON.stringify(fields.dns);
    const input = { ...fields, proxies: mixed, 'proxy-providers': { sample: {} } };
    const normal = standard({ ...input });
    const kept = preserve(input);
    assert.equal(normal.dns.enable, true);
    assert.equal(normal.dns['enhanced-mode'], 'fake-ip');
    assert.notStrictEqual(normal.dns, fields.dns);
    assert.equal(Object.hasOwn(kept, 'dns'), Object.hasOwn(fields, 'dns'));
    assert.strictEqual(kept.dns, fields.dns);
    assert.equal(JSON.stringify(kept.dns), before);
    assert.equal(Object.hasOwn(kept, 'proxy-providers'), false);
    const { dns: normalDNS, ...a } = normal;
    const { dns: keptDNS, ...b } = kept;
    assert.ok(JSON.stringify(a) === JSON.stringify(b), '除 DNS 外输出有差异，请重新同步');
  });
}

test('保留版不按节点域名补 DNS；空订阅不意外直连', () => {
  for (const server of ['hk.quandao.com', 'QUANDAO.COM.', 'hk.jiandaoyun.com', 'sample.invalid']) {
    const config = preserve({ proxies: [proxy('测试', server)] });
    assert.equal(Object.hasOwn(config, 'dns'), false);
  }
  for (const run of [standard, preserve]) {
    const groups = run({})['proxy-groups'];
    assert.ok(!groups.some(g => g.name === '机场入口'));
    assert.deepEqual([...groups.find(g => g.name === 'Proxy').proxies], ['REJECT']);
    const blocked = run({ proxies: [home] })['proxy-groups'].find(g => g.name === '机场入口');
    assert.deepEqual([...blocked.proxies], ['REJECT']);
  }
});

test('V17.1 节点顺序、去重、重名保护、地区出口和住宅链式代理', () => {
  const config = standard({ proxies: mixed });
  const names = Array.from(config.proxies, p => p.name);
  assert.deepEqual(names, [entry, 'Muse-节点', '住宅出口', 'Muse-节点-2', '香港→日本']);
  assert.equal(config.proxies[2]['dialer-proxy'], '机场入口');
  const group = name => config['proxy-groups'].find(g => g.name === name);
  assert.equal(group('机场入口').type, 'fallback');
  assert.deepEqual([...group('机场入口').proxies], [entry]);
  assert.deepEqual([...group('日本').proxies], ['香港→日本']);
  assert.deepEqual([...group('香港').proxies], ['REJECT']);
  assert.deepEqual([...group('Google Drive').proxies], ['Google']);
});

test('策略组无重复、无悬空或循环引用；内嵌图标与源文件一致', () => {
  const config = standard({ proxies: mixed });
  const mapping = require('./icons/mapping.json');
  const groups = new Map(config['proxy-groups'].map(g => [g.name, g]));
  assert.equal(groups.size, config['proxy-groups'].length);
  assert.deepEqual([...groups.keys()].sort(), Object.keys(mapping).sort());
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
  for (const [name, group] of groups) {
    visit(name);
    const png = fs.readFileSync(path.join(__dirname, 'icons', mapping[name]), 'base64');
    assert.ok(group.icon === 'data:image/png;base64,' + png, `图标未同步：${name}`);
  }
});

test('规则引用有效，专属服务先于通用 AI、Google 和国际规则', () => {
  const config = standard({ proxies: mixed });
  const targets = new Set(['DIRECT', 'REJECT', ...config['proxy-groups'].map(g => g.name)]);
  const rules = config.rules;
  for (const rule of rules) {
    const [kind, key, policy] = rule.split(',');
    if (kind === 'RULE-SET') assert.ok(Object.hasOwn(config['rule-providers'], key), `缺少规则集：${key}`);
    assert.ok(targets.has(kind === 'MATCH' ? key : policy), `未知分流目标：${rule}`);
  }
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
  assert.equal(rules.at(-1), 'MATCH,兜底策略');
});
