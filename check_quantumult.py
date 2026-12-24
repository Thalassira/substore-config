"""静态检查分组引用、规则顺序及地区筛选；不替代 Quantumult X 实机加载。"""

from pathlib import Path
import re


def main():
    sections = {}
    current = None
    for line in Path(__file__).with_name("quantumult.txt").read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith(("#", ";", "//")):
            continue
        if line.startswith("["):
            current = line
            sections[current] = []
        elif current in ("[policy]", "[filter_remote]", "[filter_local]"):
            sections[current].append(line)

    groups = {}
    patterns = {}
    for line in sections["[policy]"]:
        kind, value = line.split("=", 1)
        assert kind == "static", "出现未覆盖的策略类型"
        name, *items = [item.strip() for item in value.split(",")]
        assert name not in groups, f"重复分组：{name}"
        groups[name] = [item for item in items if "=" not in item]
        for item in items:
            if item.startswith("server-tag-regex="):
                patterns[name] = re.compile(item.split("=", 1)[1])

    known = set(groups) | {"proxy", "direct", "reject"}
    for name, members in groups.items():
        assert members or name in patterns, f"空分组：{name}"
        assert set(members) <= known, f"未知分组引用：{name}"

    def visit(name, path):
        assert name not in path, f"循环分组引用：{name}"
        for member in groups[name]:
            if member in groups:
                visit(member, path | {name})

    for name in groups:
        visit(name, set())
    for name in ("OpenAI", "Claude", "Gemini", "Copilot"):
        assert groups[name][0] == "AI", f"未跟随 AI：{name}"
    assert "港台番剧" not in groups

    remote = sections["[filter_remote]"]
    for line in remote:
        match = re.search(r"force-policy=([^,]+)", line)
        assert not match or match[1].strip() in known, "远程规则引用未知策略"

    def position(source):
        return next(i for i, line in enumerate(remote) if f"/{source}/{source}.list," in line)

    for specific, general in (("YouTube", "Google"), ("Gemini", "Google"),
                              ("Copilot", "Microsoft"), ("Copilot", "GitHub"),
                              ("TestFlight", "Apple"), ("BiliBili", "ChinaMedia"),
                              ("Spotify", "ChinaMedia"), ("Netflix", "GlobalMedia"),
                              ("GlobalMedia", "Global"), ("AliPay", "Direct"),
                              ("ChinaMedia", "Direct"), ("AdvertisingLite", "AliPay")):
        assert position(specific) < position(general), f"规则顺序错误：{specific}/{general}"
    for source, policy in (("ChinaMedia", "国内视频"), ("AliPay", "AliPay"),
                           ("AdvertisingLite", "广告拦截")):
        assert f"force-policy={policy}," in remote[position(source)]
        assert "enabled=true" in remote[position(source)]

    local = [[part.strip() for part in line.split(",")] for line in sections["[filter_local]"]]
    for rule in local:
        assert rule[1 if rule[0] == "final" else 2] in known, "本地规则引用未知策略"
    assert local[-1] == ["final", "黑白名单"]
    for host, expected in (("copilot-proxy.githubusercontent.com", "Copilot"),
                           ("raw.githubusercontent.com", "GitHub"), ("linux.do", "linuxdo"),
                           ("okemby.org", "okemby"), ("grok.x.com", "AI"),
                           ("antigravity-pa.googleapis.com", "Gemini")):
        matched = next(rule[2] for rule in local if
                       (rule[0] == "host" and host == rule[1]) or
                       (rule[0] == "host-suffix" and (host == rule[1] or host.endswith("." + rule[1]))))
        assert matched == expected, f"本地域名分流错误：{host}"
    for region, sample in (("美国", "US-01"), ("香港", "Hong-Kong 01"), ("日本", "東京 01"),
                           ("新加坡", "SG-01"), ("台湾", "臺灣 01")):
        assert patterns[region].search(sample), f"地区漏匹配：{region}"
    assert not patterns["美国"].search("Australia")
    assert not patterns["台湾"].search("Thailand")
    print(f"OK: {len(groups)} groups; references, cycles, rule order and region samples checked")


if __name__ == "__main__":
    main()
