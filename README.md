# SubstoreConfig · Mihomo / Clash Party V17.1

日常用组合订阅提供节点，选**标准版**就能沿用 V17.1 的 DNS（域名解析）设置。如果已有一份自己维护的 DNS 配置，或者想让脚本完全不写 `dns` 字段，选**保留版**。每个配置文件只挂一个脚本，不要串联使用。

## 1. 选择远程脚本

以下是 GitHub `main` 分支的固定地址，发布两个文件后生效。Raw 是脚本原文，不是 GitHub 代码浏览页。脚本地址填入 Sub-Store，不直接导入 Clash Party。

**标准版** · [mihomo-clash-party.js](scripts/mihomo-clash-party.js) 会新建或替换 `config.dns`，启用 Fake-IP，分别配置节点域名、代理流量和直连流量的解析服务器。

```text
https://raw.githubusercontent.com/love-iu520/substore-config/main/scripts/mihomo-clash-party.js
```

**DNS 保留版** · [mihomo-clash-party-preserve-dns.js](scripts/mihomo-clash-party-preserve-dns.js) 原样保留输入中的 `dns`，包括 `enable: false`。输入没有这个字段时，输出也没有。它不会根据机场域名补 DNS，也不会从只有节点的订阅中还原机场 DNS。

```text
https://raw.githubusercontent.com/love-iu520/substore-config/main/scripts/mihomo-clash-party-preserve-dns.js
```

两版只在 `config.dns` 上有区别。保留版**不等于关闭 DNS**：TUN 虚拟网卡、`tun.dns-hijack`（接管 53 端口请求）、顶层 `ipv6: false` 和 `profile.store-fake-ip` 仍与标准版相同。没有传入 DNS 时，需在客户端核对最终生效的解析配置。

## 2. 在 Sub-Store 配一次

1. 在「订阅管理」添加节点来源，创建组合订阅并排好顺序，例如 `全部节点`。住宅节点可选。
2. 在「文件管理」创建 `mihomo 配置`，来源选「组合订阅」，选择 `全部节点`。如果要保留自定义 DNS，先确保它已由输入配置或前一道文件操作写入。
3. 在该文件的「文件操作」添加「脚本操作」，选「远程链接」，粘贴上方两个地址之一。这里处理的是完整配置 `main(config)`，不是组合订阅的节点操作。未发布时可选「本地内容」粘贴完整 JS 试用。
4. 保存并预览，确认 `proxies` 有实际节点，`proxy-groups` 中有 `Proxy`、`Muse` 等分组，`rules` 和 `rule-providers` 已生成，再按所选版本核对 `dns`。
5. 复制**生成的配置文件链接**，作为订阅导入 Clash Party。不要再叠加同一个脚本，也不要公开含有节点信息的链接。

想同时使用两版，可以创建两个文件，来源都选同一份组合订阅，分别挂一个脚本。只更新机场节点时，刷新订阅即可，不必重新同步图标或发布代码。

## 3. 节点与分流行为

- 两版从 `config.proxies` 读取节点，移除 `proxy-providers`，重建策略组、规则和规则集。只有 `proxy-providers` 而没有实际节点时，脚本不会自行下载节点。
- 保持输入顺序，忽略顶层名称及来源字段后精确去重。重复配置优先采用符合机场入口条件的名称；同名不同配置追加数字后缀，与策略组重名的节点追加 `-节点`。
- 按中转路径的最后一段划分香港、美国、日本、新加坡、台湾和其它地区。空组用 `REJECT` 占位，避免意外直连。
- OpenAI、Claude、Gemini、Muse 默认跟随 AI；Google Drive 跟随 Google。未单独匹配的国外域名进入「国际」，其余未匹配流量进入「兜底策略」。`GLOBAL` 是全局模式的出口选择器。

### 住宅节点为什么没有「机场入口」？

默认只有名称含「住宅」且类型为 SOCKS / SOCKS5 的节点才会触发链式代理，连接路径为「本机 → 机场入口 → 住宅节点 → 目标服务」。入口普通节点的标识 `🍃` 或 `🌏` 必须紧挨 `美国`、`美國` 或 `香港`，例如 `🍃美国-01`；`🍃 美国-01`、`US`、`HK` 不匹配。

有合格入口时按原顺序自动选第一个可用的入口；无合格入口时仅提供 `REJECT`。关闭 `enableResidentialChain` 会排除这些住宅节点，而不是让它们直接连接。

## 4. 改一次，生成两份

只编辑 [标准版](scripts/mihomo-clash-party.js)。保留版是可独立运行的生成文件，下一次同步会覆盖它。两个脚本在 Sub-Store 中都不需要本地文件、Python 或 Node.js。

- **改规则、节点或用户设置**：编辑标准版。仅标准版需要的 DNS 设置放在 `标准版 DNS 开始` 和 `标准版 DNS 结束` 标记之间。保留标记本身。
- **更换现有图标**：用同名 PNG 替换 `icons/` 内文件。图标以 Base64 文本内嵌，不依赖图床；远程规则集仍需联网。不要手改 `groupIcons`。
- **新增策略组**：按下一节补齐策略组、规则和图标。

即使没有换图标，只要改了标准版，也要重新同步。Windows 下依次双击 `一键同步图标.bat`、`一键检查配置.bat`。也可以在项目根目录运行：

```sh
# 同步：二选一，无需安装第三方包
python sync-icons.py
# 或 node sync-icons.js

# 检查：需要支持 node:test 的 Node.js
node --test test-preserve-dns.cjs
```

同步工具读取 [图标映射表](icons/mapping.json)，更新标准版内嵌图标，再跳过标准版 DNS 区块生成保留版。

双击运行时，绿色 `[通过]` 表示成功，黄色 `[提示]` 说明下一步或检查范围，红色 `[失败]` 会指出需要处理的项目。先看同步是否完成，再看配置检查是否全部通过。DNS 部分列出的是模拟输入，并非真实订阅存在这些问题。检查不读私人订阅、不联网，不能替代客户端加载验证。

需要排查细节时，用上面的命令行入口查看每个图标的 `[OK]` 记录和完整的错误信息。

### 新增分组示例

以 `Example` 为例，显示名称在下面各处必须完全一致：

1. 在 `reservedProxyNames` 的名称列表加 `"Example"`，防止节点占用组名。
2. 在构建 `proxyGroups` 的地方添加 `proxyGroups.push(createSelectGroup("Example", foreignServiceProxyList()));`。AI 子服务用 `aiServiceProxyList()`，默认直连的服务用 `domesticServiceProxyList()`。
3. 在 `config.rules` 增加 `"DOMAIN-SUFFIX,example.com,Example"`，放在会覆盖它的 AI、Google、Microsoft 或 `geolocation-!cn` 等通用规则之前。使用新的 `RULE-SET` 时，还要在 `config["rule-providers"]` 定义同名规则集。
4. 放入 `icons/Example.png`，在 `icons/mapping.json` 增加 `"Example": "Example.png"`，然后同步、检查两版。

## 5. 发布后怎么更新

1. 核对待发布的两份 JS、图标与映射、同步工具和测试。不要上传私人订阅、证书、口令或账号专用地址。`private/` 是 Git 忽略的本地目录，不是历史清理工具。
2. 将确认过的改动发布到 GitHub `main` 后，分别核对两个 Raw 地址返回的是脚本原文。保留版首行应有「DNS 保留版」标记。
3. 在 Sub-Store 刷新对应配置文件并预览，再让 Clash Party 更新订阅。仍看到旧内容时，先核对脚本地址，再检查远程脚本缓存。
