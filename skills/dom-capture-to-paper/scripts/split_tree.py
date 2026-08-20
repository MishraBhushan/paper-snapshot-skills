#!/usr/bin/env python3
"""Parse a single-root HTML fragment and build a node tree with exact byte spans,
so we can serialize any node's full outerHTML, or its empty shell (open+close tag only),
or split its top-level children into budget-sized groups.
"""
import sys, json
from html.parser import HTMLParser

VOID = {"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}

class Node:
    __slots__ = ("tag","attrs_text","start","content_start","content_end","end","children","parent","void")
    def __init__(self, tag, attrs_text, start, parent, void=False):
        self.tag = tag
        self.attrs_text = attrs_text
        self.start = start
        self.content_start = None
        self.content_end = None
        self.end = None
        self.children = []
        self.parent = parent
        self.void = void

class TreeParser(HTMLParser):
    def __init__(self, raw):
        super().__init__(convert_charrefs=False)
        self.raw = raw
        self.root = None
        self.stack = []

    def _offset(self):
        # HTMLParser doesn't give absolute offset directly; use CDATA-safe: track via rawdata feed position.
        return self.getpos()

    def handle_starttag(self, tag, attrs):
        start = self._abs_offset()
        starttag_text = self.get_starttag_text()
        n = Node(tag, starttag_text, start, self.stack[-1] if self.stack else None)
        if self.stack:
            self.stack[-1].children.append(n)
        else:
            self.root = n
        if tag in VOID:
            n.content_start = n.content_end = start + len(starttag_text)
            n.end = n.content_end
            n.void = True
        else:
            self.stack.append(n)
            n.content_start = start + len(starttag_text)

    def handle_startendtag(self, tag, attrs):
        start = self._abs_offset()
        starttag_text = self.get_starttag_text()
        n = Node(tag, starttag_text, start, self.stack[-1] if self.stack else None, void=True)
        if self.stack:
            self.stack[-1].children.append(n)
        else:
            self.root = n
        n.content_start = n.content_end = n.end = start + len(starttag_text)

    def handle_endtag(self, tag):
        if not self.stack:
            return
        n = self.stack.pop()
        start = self._abs_offset()
        # find the closing tag text length in raw at this position
        end_close = self.raw.index(">", start) + 1
        n.content_end = start
        n.end = end_close

    def _abs_offset(self):
        line, col = self.getpos()
        # compute absolute offset from line/col
        if not hasattr(self, "_line_starts"):
            self._line_starts = [0]
            for i, ch in enumerate(self.raw):
                if ch == "\n":
                    self._line_starts.append(i + 1)
        return self._line_starts[line - 1] + col


def parse(raw):
    p = TreeParser(raw)
    p.feed(raw)
    p.close()
    return p.root, raw


def outer(node, raw):
    return raw[node.start:node.end]


def shell(node, raw):
    if node.void:
        return raw[node.start:node.end]
    close = raw[node.content_end:node.end]
    return node.attrs_text + close


def children_groups(node, raw, budget):
    groups = []
    cur = []
    cur_len = 0
    for c in node.children:
        s = outer(c, raw)
        if cur and cur_len + len(s) > budget:
            groups.append("".join(cur))
            cur = []
            cur_len = 0
        cur.append(s)
        cur_len += len(s)
    if cur:
        groups.append("".join(cur))
    return groups


if __name__ == "__main__":
    path = sys.argv[1]
    budget = int(sys.argv[2]) if len(sys.argv) > 2 else 15000
    raw = open(path).read()
    root, raw = parse(raw)
    print(json.dumps({
        "root_tag": root.tag,
        "root_len": root.end - root.start,
        "num_children": len(root.children),
        "child_lens": [c.end - c.start for c in root.children],
    }, indent=2))
