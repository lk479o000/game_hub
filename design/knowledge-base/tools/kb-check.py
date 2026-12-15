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
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS = os.path.join(ROOT, "cards")
TEMPLATES = os.path.join(ROOT, "templates")
DOCS_KIT = os.path.join(ROOT, "docs-kit")

CATEGORIES = {
    "核心循环", "经济", "关卡节奏", "战斗手感", "单位与稀有度", "UI反馈", "美术动画", "商业化", "QA度量",
    "社交与PvP", "赛季与运营", "新手与留存",
}
STATUSES = {"已验证", "实验性", "已否决"}
REQUIRED_FM = ["id", "name", "category", "status", "templates", "source_games", "summary"]
REQUIRED_HEADINGS = ["解决的问题", "规则与可调参数", "表现与反馈", "代价 / 反例", "证据", "适配模板", "验证方式"]
TEMPLATE_HEADINGS = ["适用目标", "核心循环", "经济", "关卡节奏", "单位与稀有度", "UI / VFX", "数值基线", "测试门槛", "必选卡与可选卡", "明确不建议照搬的点", "生成文档清单", "扩展点（可选）"]
CORE_DOCS = ["gdd.md", "balance-sheet.md", "wave-pacing.md", "ui-flow.md", "vfx-contract.md", "acceptance.md", "milestones.md"]
OPTIONAL_DOCS = ["meta-liveops.md", "device-matrix.md", "audio-contract.md"]
ALLOWED_EXTENSIONS = {".md", ".py", ".json", ".yaml", ".yml", ".txt"}
MAX_CARDS = 103
MIN_TEMPLATES = 9
MAX_TEMPLATES = 12
CARD_ID = re.compile(r"\b((?:UI|C|E|P|F|U|A|M|Q|S|L|N)\d{2})\b")
TEMPLATE_ID = re.compile(r"^T\d")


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
        template_ids = re.findall(r"T\d", fm.get("templates", ""))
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
            for card_id in CARD_ID.findall(body):
                card = by_id.get(card_id)
                if card is None:
                    errors.append(f"{filename}: {label} references missing {card_id}")
                elif template_id not in card.get("templates", ""):
                    errors.append(f"{filename}: {label} {card_id} not mapped to {template_id}")
    return errors


def check_template_structure():
    errors = []
    files = sorted(f for f in os.listdir(TEMPLATES) if f.endswith(".md"))
    if not MIN_TEMPLATES <= len(files) <= MAX_TEMPLATES:
        errors.append(f"expected {MIN_TEMPLATES}-{MAX_TEMPLATES} templates, found {len(files)}")
    for filename in files:
        text = open(os.path.join(TEMPLATES, filename), encoding="utf-8").read()
        for index, heading in enumerate(TEMPLATE_HEADINGS, start=1):
            if index == len(TEMPLATE_HEADINGS):
                pattern = rf"^## {index}\.\s*v\d 扩展点（可选）"
            else:
                pattern = rf"^## {index}\.\s*{re.escape(heading)}"
            if not re.search(pattern, text, re.M):
                errors.append(f"{filename}: missing section {index}. {heading}")
    return errors


def check_card_template_refs(cards, template_ids):
    """Every card's templates field must point at a template that exists."""
    errors = []
    for card in cards:
        for template_id in re.findall(r"T\d", card.get("templates", "")):
            if template_id not in template_ids:
                errors.append(f"{card['file']}: unknown template {template_id}")
    return errors


def check_docs_map_templates(template_ids):
    errors = []
    path = os.path.join(ROOT, "docs-map.md")
    if not os.path.exists(path):
        return ["docs-map.md is missing"]
    text = open(path, encoding="utf-8").read()
    for template_id in sorted(template_ids):
        if not re.search(rf"^## .*{template_id}\b", text, re.M):
            errors.append(f"docs-map.md: template {template_id} has no section")
    return errors


def check_index_coverage(ids, template_ids):
    errors = []
    path = os.path.join(ROOT, "index.md")
    if not os.path.exists(path):
        return ["index.md is missing"]
    text = open(path, encoding="utf-8").read()
    for card_id in sorted(ids):
        if card_id not in text:
            errors.append(f"index.md: card {card_id} not listed")
    for template_id in sorted(template_ids):
        if template_id not in text:
            errors.append(f"index.md: template {template_id} not mentioned")
    return errors


def check_selection_scorecard(template_ids):
    path = os.path.join(ROOT, "selection-scorecard.md")
    if not os.path.exists(path):
        return ["selection-scorecard.md is missing"]
    text = open(path, encoding="utf-8").read()
    errors = []
    for token in sorted(template_ids) + ["一票否决", "权重"]:
        if token not in text:
            errors.append(f"selection-scorecard.md: missing {token}")
    return errors


def check_docs_kit():
    errors = []
    if not os.path.isdir(DOCS_KIT):
        return ["docs-kit/ is missing"]
    docs_map_path = os.path.join(ROOT, "docs-map.md")
    docs_map = open(docs_map_path, encoding="utf-8").read() if os.path.exists(docs_map_path) else ""
    for filename in CORE_DOCS + OPTIONAL_DOCS:
        if not os.path.exists(os.path.join(DOCS_KIT, filename)):
            errors.append(f"docs-kit/{filename} is missing")
        if filename not in docs_map:
            errors.append(f"docs-map.md: {filename} not linked")
    return errors


def check_purity():
    errors = []
    for dirpath, dirnames, files in os.walk(ROOT):
        dirnames[:] = [name for name in dirnames if name != "__pycache__"]
        for filename in files:
            extension = os.path.splitext(filename)[1].lower()
            if extension not in ALLOWED_EXTENSIONS:
                errors.append(f"non-knowledge file: {os.path.relpath(os.path.join(dirpath, filename), ROOT)}")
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
    template_ids = {f.split("-")[0] for f in os.listdir(TEMPLATES) if TEMPLATE_ID.match(f)}
    link_count, link_errors = check_internal_links()
    errors.extend(link_errors)
    errors.extend(check_template_refs(ids))
    errors.extend(check_template_mapping(cards))
    errors.extend(check_template_structure())
    errors.extend(check_card_template_refs(cards, template_ids))
    errors.extend(check_index_coverage(ids, template_ids))
    errors.extend(check_selection_scorecard(template_ids))
    errors.extend(check_docs_map_templates(template_ids))
    errors.extend(check_docs_kit())
    errors.extend(check_purity())
    if not 30 <= len(cards) <= MAX_CARDS:
        errors.append(f"card count {len(cards)} outside 30-{MAX_CARDS}")
    report = {
        "cards": len(cards),
        "templates": sorted(template_ids),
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
