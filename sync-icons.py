#!/usr/bin/env python3
"""从 PNG 更新标准版，再生成只跳过 DNS 配置的独立脚本。"""

import base64
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ICONS = ROOT / 'icons'
STANDARD = ROOT / 'scripts' / 'mihomo-clash-party.js'
PRESERVE = ROOT / 'scripts' / 'mihomo-clash-party-preserve-dns.js'
ICON_START = '  // ===== 策略组图标（Base64 离线内联）====='
ICON_END = '  // ===== 策略组图标生成结束 ====='
DNS_START = '  // ===== 标准版 DNS 开始 ====='
DNS_END = '  // ===== 标准版 DNS 结束 ====='
HEADER = '// DNS 保留版：自动生成，请修改 mihomo-clash-party.js 后重新同步。'


def replace_block(source, start, end, replacement):
    if source.count(start) != 1 or source.count(end) != 1 or source.index(start) >= source.index(end):
        raise ValueError(f'区块标记缺失、重复或顺序错误：{start.strip()}')
    return source[:source.index(start)] + replacement + source[source.index(end) + len(end):]


def read_icons():
    mapping = json.loads((ICONS / 'mapping.json').read_text(encoding='utf-8'))
    if not isinstance(mapping, dict) or not mapping:
        raise ValueError('icons/mapping.json 应为非空的分组到 PNG 文件名映射')
    icons = {}
    for name, filename in mapping.items():
        if not name or not isinstance(filename, str) or not filename.endswith('.png') or any(c in filename for c in '/\\:'):
            raise ValueError(f'无效的图标映射：{name}')
        data = (ICONS / filename).read_bytes()
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError(f'文件不是 PNG：{filename}')
        icons[name] = 'data:image/png;base64,' + base64.b64encode(data).decode('ascii')
        print(f'[OK] {name} -> {filename}')
    return icons


def main():
    source = STANDARD.read_bytes().decode('utf-8')
    nl = '\r\n' if '\r\n' in source else '\n'
    icons = read_icons()
    obj = json.dumps(icons, ensure_ascii=False, indent=2).replace('\n', nl + '  ')
    block = nl.join([ICON_START, '  var groupIcons = ' + obj + ';', ICON_END])
    standard = replace_block(source, ICON_START, ICON_END, block)
    preserve = HEADER + nl + replace_block(standard, DNS_START, DNS_END, '  // 沿用输入的 DNS；未传入时不新增。')

    # 所有输入、两段标记及目标文件检查通过后再写入，避免覆盖同名手写脚本。
    if PRESERVE.exists() and not PRESERVE.read_bytes().startswith(HEADER.encode('utf-8')):
        raise ValueError(f'{PRESERVE.name} 不是生成文件，请先备份并移开')
    if source != standard:
        STANDARD.write_bytes(standard.encode('utf-8'))
    PRESERVE.write_bytes(preserve.encode('utf-8'))
    print(f'[完成] {len(icons)} 个图标，已同步 {STANDARD.name} 和 {PRESERVE.name}')


if __name__ == '__main__':
    if sys.platform == 'win32' and hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    try:
        main()
    except (OSError, ValueError) as exc:
        sys.exit(f'[错误] {exc}')
