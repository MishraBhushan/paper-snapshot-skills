#!/usr/bin/env python3
import sys, os, json
from split_tree import parse, outer, shell

def build_plan(node, raw, target, budget, counter, steps):
    total = outer(node, raw)
    if len(total) <= budget:
        steps.append({"action": "insert", "target": target, "file": save(total, counter)})
        return
    placeholder = f"P{counter[0]}"
    counter[0] += 1
    steps.append({"action": "shell", "target": target, "placeholder": placeholder, "file": save(shell(node, raw), counter)})
    cur, cur_len = [], 0
    def flush():
        nonlocal cur, cur_len
        if cur:
            steps.append({"action": "insert", "target": placeholder, "file": save("".join(cur), counter)})
            cur, cur_len = [], 0
    for c in node.children:
        s = outer(c, raw)
        if len(s) > budget:
            flush()
            build_plan(c, raw, placeholder, budget, counter, steps)
        else:
            if cur and cur_len + len(s) > budget:
                flush()
            cur.append(s)
            cur_len += len(s)
    flush()

_save_dir = None
def save(html, counter):
    idx = counter[1]
    counter[1] += 1
    path = os.path.join(_save_dir, f"part-{idx:03d}.html")
    open(path, "w").write(html)
    return path

if __name__ == "__main__":
    slug = sys.argv[1]
    budget = int(sys.argv[2]) if len(sys.argv) > 2 else 8000
    base = sys.argv[3] if len(sys.argv) > 3 else "extracted"
    src = f"{base}/{slug}-0.html"
    _save_dir = f"{base}/plan-{slug}"
    os.makedirs(_save_dir, exist_ok=True)
    raw = open(src).read()
    root, raw = parse(raw)
    steps = []
    counter = [0, 0]
    build_plan(root, raw, "ROOT", budget, counter, steps)
    plan_path = f"{base}/plan-{slug}.json"
    json.dump(steps, open(plan_path, "w"), indent=2)
    sizes = [os.path.getsize(s["file"]) for s in steps]
    print(slug, "steps=", len(steps), "max_part=", max(sizes), "total=", sum(sizes))
