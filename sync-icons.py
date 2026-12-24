#!/usr/bin/env python3
"""从 PNG 更新标准版，再生成只跳过 DNS 配置的独立脚本。"""

import base64
import json
import os
import sys
import time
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
REPORT = '--report' in sys.argv[1:]
LINE = '=' * 52


def enable_color():
    if not REPORT or not sys.stdout.isatty() or os.environ.get('NO_COLOR'):
        return False
    if sys.platform != 'win32':
        return True
    # 旧控制台不支持彩色输出时，仅显示中文标签，不打印转义码。
    import ctypes
    import msvcrt
    handle = ctypes.c_void_p(msvcrt.get_osfhandle(sys.stdout.fileno()))
    mode = ctypes.c_uint()
    kernel = ctypes.windll.kernel32
    return (kernel.GetConsoleMode(handle, ctypes.byref(mode)) and
            kernel.SetConsoleMode(handle, mode.value | 4))


COLOR = enable_color()


def show(text, color=None):
    if REPORT:
        print(f'\033[{color}m{text}\033[0m' if color and COLOR else text)


def replace_block(source, start, end, replacement):
    if source.count(start) != 1 or source.count(end) != 1 or source.index(start) >= source.index(end):
        raise ValueError(f'区块标记缺失、重复或顺序错误：{start.strip()}')
    return source[:source.index(start)] + replacement + source[source.index(end) + len(end):]


def read_icons():
    mapping = json.loads((ICONS / 'mapping.json').read_text(encoding='utf-8'))
    if not isinstance(mapping, dict) or not mapping:
        raise ValueError('icons/mapping.json 应为非空的分组到 PNG 文件名映射')
    show(f'    [通过] 读取到 {len(mapping)} 个策略组', 92)
    show('\n[2/3] 读取本地图标')
    icons = {}
    for name, filename in mapping.items():
        if not name or not isinstance(filename, str) or not filename.endswith('.png') or any(c in filename for c in '/\\:'):
            raise ValueError(f'无效的图标映射：{name}')
        data = (ICONS / filename).read_bytes()
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError(f'文件不是 PNG：{filename}')
        icons[name] = 'data:image/png;base64,' + base64.b64encode(data).decode('ascii')
        if not REPORT:
            print(f'[OK] {name} -> {filename}')
    show(f'    [通过] 图标读取完成：{len(icons)}/{len(mapping)}', 92)
    return icons


def main():
    started = time.perf_counter()
    show(f'{LINE}\n    Mihomo 双版本图标同步\n{LINE}\n')
    show('[1/3] 读取标准版和图标映射')
    source = STANDARD.read_bytes().decode('utf-8')
    nl = '\r\n' if '\r\n' in source else '\n'
    icons = read_icons()
    show('\n[3/3] 同步两份脚本')
    obj = json.dumps(icons, ensure_ascii=False, indent=2).replace('\n', nl + '  ')
    block = nl.join([ICON_START, '  var groupIcons = ' + obj + ';', ICON_END])
    standard = replace_block(source, ICON_START, ICON_END, block)
    preserve = HEADER + nl + replace_block(standard, DNS_START, DNS_END, '  // 沿用输入的 DNS；未传入时不新增。')

    # 所有输入、两段标记及目标文件检查通过后再写入，避免覆盖同名手写脚本。
    if PRESERVE.exists() and not PRESERVE.read_bytes().startswith(HEADER.encode('utf-8')):
        raise ValueError(f'{PRESERVE.name} 不是生成文件，请先备份并移开')
    if source != standard:
        STANDARD.write_bytes(standard.encode('utf-8'))
    show('    [通过] 标准版图标已更新' if source != standard else '    [通过] 标准版图标已是最新', 92)
    PRESERVE.write_bytes(preserve.encode('utf-8'))
    if not REPORT:
        print(f'[完成] {len(icons)} 个图标，已同步 {STANDARD.name} 和 {PRESERVE.name}')
        return
    show('    [通过] DNS 保留版已生成', 92)
    show(f'\n{LINE}')
    show(f'  同步完成，共 {len(icons)} 个图标', 92)
    show('  [提示] 请运行“一键检查配置”后再发布。', 93)
    show(f'  同步耗时：{time.perf_counter() - started:.2f} 秒\n{LINE}\n')


if __name__ == '__main__':
    if sys.platform == 'win32' and hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    try:
        main()
    except (OSError, ValueError) as exc:
        if not REPORT:
            sys.exit(f'[错误] {exc}')
        if isinstance(exc, json.JSONDecodeError):
            reason = f'图标映射表第 {exc.lineno} 行、第 {exc.colno} 列格式错误'
        elif isinstance(exc, OSError):
            cause = '找不到文件' if isinstance(exc, FileNotFoundError) else '文件读写失败，请检查权限或文件占用'
            reason = f'{cause}：{Path(exc.filename).name if exc.filename else "请检查文件路径"}'
        elif isinstance(exc, UnicodeError):
            reason = '脚本或图标映射表的文件编码不是 UTF-8'
        else:
            reason = str(exc)
        show(f'    [失败] {reason}', 91)
        show(f'\n{LINE}')
        show('  [提示] 同步未完成，请处理上述问题后重新同步。', 93)
        show(LINE + '\n')
        sys.exit(1)
