# 项目协作规则

## 1. 项目定位

- **项目名称**：`SubstoreConfig`
- **用途**：维护供 Sub-Store 组合订阅使用的 Mihomo / Clash Party 后处理脚本及其内嵌策略组图标。
- **主要技术栈**：Sub-Store JavaScript 脚本、Python 3、Node.js、Windows Batch。
- **包管理 / 构建系统**：无；项目不依赖第三方包，也没有构建产物目录。
- **主要运行环境**：主脚本由 Sub-Store 调用；图标同步脚本在本地 Python 3 或 Node.js 环境运行。

当前实现事实以代码、配置、脚本和有效运行结果为准。本文件只记录项目特有执行规则，不保存详细实现说明或任务历史。

## 2. 项目入口与目录

| 入口 | 路径 | 用途 |
|---|---|---|
| 标准版（维护源） | `scripts/mihomo-clash-party.js` | 接收 `config`、整理节点并重建 Mihomo 配置，写入 `config.dns` |
| DNS 保留版（生成文件） | `scripts/mihomo-clash-party-preserve-dns.js` | 独立运行，保留传入的 `config.dns`，未传入时不新增 |
| Quantumult X 配置 | `quantumult.txt` | 日常分组、远程规则和本地补充分流 |
| Quantumult X 静态检查 | `check_quantumult.py` | 检查分组引用、循环、关键规则顺序和地区筛选样例 |
| 图标源 | `icons/`、`icons/mapping.json` | 策略组 PNG 图标及统一的名称映射 |
| Python 同步入口 | `sync-icons.py` | 更新标准版内嵌图标，生成 DNS 保留版 |
| Node 同步入口 | `sync-icons.js` | Python 不可用时的等价同步入口 |
| Windows 同步入口 | `一键同步图标.bat` | 优先调用 Python，找不到 Python 时回退到 Node.js |
| 双版本检查 | `test-preserve-dns.cjs`、`一键检查配置.bat` | 模拟节点验证 DNS 差异、其余输出一致性、分流与图标；一键入口使用 `check-report.cjs` 输出中文报告 |

### 常见任务入口

| 任务类型 | 优先入口 |
|---|---|
| 修改节点整理、DNS、TUN 或分流 | `scripts/mihomo-clash-party.js` |
| 新增或调整策略组 | 主脚本的 `reservedProxyNames`、`proxyGroups`、`config.rules` 和必要的 `rule-providers` |
| 新增或更换图标 | `icons/`、`icons/mapping.json`，随后运行同步入口 |
| 修改使用或维护说明 | `README.md` |

## 3. 标准命令

命令均从项目根目录执行。

| 目的 | 命令 | 说明 |
|---|---|---|
| Windows 一键同步 | `一键同步图标.bat` | 同步图标及两份正式脚本 |
| Python 同步 | `py sync-icons.py` | 更新标准版图标并生成 DNS 保留版 |
| Node.js 同步 | `node sync-icons.js` | 与 Python 入口用途相同，只需选择一个执行 |
| 双版本检查 | `node --test test-preserve-dns.cjs` | Windows 也可双击 `一键检查配置.bat`，不依赖私人文件 |
| Quantumult X 静态检查 | `python check_quantumult.py` | 不联网，不输出证书或口令，不替代客户端加载验证 |

本地检查不拉取真实订阅或远程规则，不替代客户端加载验证。

## 4. 项目特有修改边界

- `scripts/mihomo-clash-party.js` 中“策略组图标”开始和结束标记之间是生成区域。不要手动修改 Base64 内容；应修改 `icons/` 和映射后重新运行同步脚本。
- 仅在标准版中维护公共逻辑；`标准版 DNS 开始` / `标准版 DNS 结束` 之间仅放写入 `config.dns` 的逻辑。保留版由同步入口生成，不直接编辑。修改标准版后即使图标未变也要重新同步。
- `sync-icons.py` 与 `sync-icons.js` 共用 `icons/mapping.json`；修改同步逻辑时保持两入口输出一致。
- 新增策略组时同步检查 `reservedProxyNames`、`proxyGroups`、引用该组的 `config.rules`、必要的 `rule-providers`、图标文件和 `icons/mapping.json`；不能只修改生成后的 `groupIcons`。
- 规则顺序属于行为的一部分。具体服务规则应位于会覆盖它的 Google、Microsoft、AI 总规则、`geolocation-!cn` 等通用规则之前。
- 主脚本依赖 Sub-Store 通过 `config.proxies` 注入组合订阅节点，并主动删除 `proxy-providers`。没有当前明确要求时保持该输入模型不变。
- 主脚本运行在 Sub-Store 脚本环境中。沿用现有 `function`/`var` 风格，不在主脚本中引入 Node.js 专有模块或文件系统 API。
- 节点原始顺序、精确去重、同名异配置重命名、空策略组使用 `REJECT`、住宅 SOCKS 链式代理均为当前稳定行为；没有当前明确要求时保持不变。

## 5. 项目验证入口

| 修改类型 | 优先验证入口 | 备注 |
|---|---|---|
| 纯文档 | 静态核对路径、命令和远程脚本地址 | 项目没有文档检查器 |
| 标准版、图标或映射 | 运行一个同步入口，再运行 `node --test test-preserve-dns.cjs` | 确认命令行逐项显示 `[OK]` 或一键入口报告全部同步完成，且双版本检查通过 |
| Quantumult X 分组或分流 | `python check_quantumult.py`，随后在 Quantumult X 中加载并检查请求记录 | 静态检查不验证实际节点、远程规则内容或客户端匹配行为 |
| 分组或分流逻辑 | 先做双版本检查，再用 Sub-Store 生成配置并在 Mihomo / Clash Party 中加载 | 检查实际节点、策略组和请求分流 |

验证范围仍按全局规则决定；本节只提供项目已有的真实入口。

## 6. 治理维护

- 项目当前采用 L1 治理，仅使用根目录 `AGENTS.md`；尚未启用 `docs/CONTEXT.md` 或 `docs/PROJECT_MEMORY.md`。
- 只有命中 `PROJECT_AGENTS_WORKFLOW V2` 的升级或写入门禁时，才创建对应治理层，不创建空文件占位。
- 本文件只在项目特有入口、标准命令、修改边界或验证方式发生稳定变化时更新。
