#!/usr/bin/env python3
"""Validate the design knowledge base: card count, front matter, headings,
ID uniqueness, template refs, internal links. Optional: external link HTTP check.

Usage:
    python3 tools/kb-check.py
    python3 tools/kb-check.py --links
"""
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS = os.path.join(ROOT, "cards")
TEMPLATES = os.path.join(ROOT, "templates")

CATEGORIES = {"核心循环", "经济", "关卡节奏", "战斗手感", "单位与稀有度", "UI反馈", "美术动画", "商业化", "QA度量"}
STATUSES = {"已验证", "实验性", "已否决"}
REQUIRED_FM = ["id", "name", "category", "status", "templates", "source_games", "summary"]
REQUIRED_HEADINGS = ["解决的问题", "规则与可调参数", "表现与反馈", "代价 / 反例", "证据", "适配模板", "验证方式"]
CARD_ID = re.compile(r"\b((?:UI|C|E|P|F|U|A|M|Q)\d{2})\b")


def parse_front_matter(text):
    match = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not match:
        return None
    data = {}
    for line in match.group(1).splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            data[key.strip()] = value.strip()
    return data


def collect():
    errors, warnings, cards, ids = [], [], [], set()
    if not os.path.isdir(CARDS):
        return [], [], ["cards/ is missing"], []
    for filename in sorted(os.listdir(CARDS)):
        if not filename.endswith(".md"):
            continue
        path = os.path.join(CARDS, filename)
        text = open(path, encoding="utf-8").read()
        fm = parse_front_matter(text)
        if fm is None:
            errors.append(f"{filename}: missing YAML front matter")
            continue
        for key in REQUIRED_FM:
            if not fm.get(key):
                errors.append(f"{filename}: missing front matter field {key}")
        card_id = fm.get("id")
        if card_id in ids:
            errors.append(f"{filename}: duplicate id {card_id}")
        ids.add(card_id)
        if fm.get("category") not in CATEGORIES:
            errors.append(f"{filename}: invalid category {fm.get('category')}")
        if fm.get("status") not in STATUSES:
            errors.append(f"{filename}: invalid status {fm.get('status')}")
        template_ids = re.findall(r"T[123]", fm.get("templates", ""))
        if not template_ids:
            errors.append(f"{filename}: no template in front matter")
        for heading in REQUIRED_HEADINGS:
            if f"## {heading}" not in text:
                errors.append(f"{filename}: missing heading {heading}")
        if len(re.findall(r"^## ", text, re.M)) < 7:
            warnings.append(f"{filename}: fewer than 7 level-2 headings")
        cards.append({"file": filename, **fm})
    return cards, ids, errors, warnings


def check_internal_links():
    errors, count = [], 0
    for dirpath, _, files in os.walk(ROOT):
        for filename in files:
            if not filename.endswith(".md"):
                continue
            path = os.path.join(dirpath, filename)
            text = open(path, encoding="utf-8").read()
            for link in re.findall(r"\]\(([^)]+)\)", text):
                if link.startswith(("http://", "https://", "#", "mailto:")):
                    continue
                count += 1
                target = os.path.normpath(os.path.join(os.path.dirname(path), link.split("#")[0]))
                if not os.path.exists(target):
                    errors.append(f"broken link: {os.path.relpath(path, ROOT)} -> {link}")
    return count, errors


def check_template_refs(ids):
    errors = []
    for filename in sorted(os.listdir(TEMPLATES)):
        if not filename.endswith(".md"):
            continue
        path = os.path.join(TEMPLATES, filename)
        text = open(path, encoding="utf-8").read()
        for card_id in sorted(set(CARD_ID.findall(text))):
            if card_id not in ids:
                errors.append(f"{filename}: unknown card reference {card_id}")
    return errors


def check_template_mapping(cards):
    """Every 必选/可选 card must exist and list the template in its front matter."""
    errors = []
    by_id = {card.get("id"): card for card in cards}
    for filename in sorted(os.listdir(TEMPLATES)):
        if not filename.endswith(".md"):
            continue
        template_id = filename.split("-")[0]
        text = open(os.path.join(TEMPLATES, filename), encoding="utf-8").read()
        for line in text.splitlines():
            match = re.match(r"\*\*(必选|可选)[^*]*\*\*：(.+)", line)
            if not match:
                continue
            label, body = match.group(1), match.group(2)
            for card_id in re.findall(r"\b((?:UI|C|E|P|F|U|A|M|Q)\d{2})\b", body):
                card = by_id.get(card_id)
                if card is None:
                    errors.append(f"{filename}: {label} references missing {card_id}")
                elif template_id not in card.get("templates", ""):
                    errors.append(f"{filename}: {label} {card_id} not mapped to {template_id}")
    return errors


def collect_external_links():
    links = set()
    for dirpath, _, files in os.walk(ROOT):
        for filename in files:
            if not filename.endswith(".md"):
                continue
            text = open(os.path.join(dirpath, filename), encoding="utf-8").read()
            links.update(re.findall(r"\((https?://[^)]+)\)", text))
    return sorted(links)


def check_external(links):
    results, warnings = [], []
    for url in links:
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(request, timeout=20) as response:
                status = response.status
        except urllib.error.HTTPError as exc:
            status = exc.code
        except Exception as exc:  # network/DNS/timeout
            status = f"ERR:{type(exc).__name__}"
        results.append({"url": url, "status": status})
        if status != 200:
            warnings.append(f"external {status}: {url}")
    return results, warnings


def main():
    cards, ids, errors, warnings = collect()
    link_count, link_errors = check_internal_links()
    errors.extend(link_errors)
    errors.extend(check_template_refs(ids))
    errors.extend(check_template_mapping(cards))
    if not 30 <= len(cards) <= 40:
        errors.append(f"card count {len(cards)} outside 30-40")
    report = {
        "cards": len(cards),
        "status": {status: sum(1 for card in cards if card.get("status") == status) for status in STATUSES},
        "categories": {category: sum(1 for card in cards if card.get("category") == category) for category in CATEGORIES},
        "internal_links": link_count,
        "errors": errors,
        "warnings": warnings,
    }
    if "--links" in sys.argv:
        external = collect_external_links()
        results, external_warnings = check_external(external)
        report["external_links"] = results
        report["warnings"].extend(external_warnings)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
