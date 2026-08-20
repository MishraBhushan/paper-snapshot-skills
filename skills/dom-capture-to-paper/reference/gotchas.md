# Gotchas — dom-capture-to-paper

Found across an import of roughly twenty routes. Listed in the order they bite.

## A worker that says "match" is not evidence

This is the single most important entry. Given a captured payload and an artboard, workers compared
them by eye and reported a match while entire sections were missing — inventory cards, a row of
profile cards, a whole below-fold catalogue. Every one was caught by mechanically diffing text runs,
and none by looking.

The gate *is* the product. Regex every `>text<` run out of the capture, unescape entities, pull every
Text node from the artboard, and require zero missing. Do not accept a verdict without it.

## `find_nodes` truncates, so one query never proves completion

Results are capped. A worker that queries once, updates everything returned, and reports "0
remaining" is reporting on a truncated page — artboards with hundreds of remaining literals were
signed off this way.

Drive every migration as a loop: query, update all hits, re-query, repeat until the count is zero.
Colour queries never reach zero, because a literal colour query also matches usages already bound to
a token that resolves to the same value. For those, judge by whether any returned value is still a
raw literal rather than a variable reference.

## `fit-content` collapses an imported artboard to zero height

Absolutely-positioned children contribute nothing to intrinsic height, so an artboard set to
`fit-content` becomes 0px and looks empty. It produced two silently blank artboards before anyone
noticed. Always set an explicit pixel height from the capture.

## `oklch` with a `none` hue does not parse

Paper rejects it, and it appears in two different shapes. Replace both: `" none)"` → `" 0)"` and
`"none /"` → `"0 /"`. Missing the second form fails on a subset of routes only, which makes it look
like a route-specific problem rather than a sanitizer gap.

## lxml lowercases `viewBox`

If you split large payloads with an XML parser, `viewBox` comes back as `viewbox` and every SVG
renders wrong. Restore the casing after splitting.

## SVG paint lives in the stylesheet, not the markup

Cloning SVG markup leaves its CSS behind, so anything painted by a class falls back to SVG defaults
— black fill, no stroke. A stroked progress ring becomes a solid blob. The bundled capture inlines
computed paint (`fill`, `stroke`, `stroke-width`, `stroke-dasharray`, and friends) onto every SVG
descendant. Icon sets that paint via attributes were never affected, which is why the bug looked
random: only charts and dials broke.

Screenshot every imported chart against the live page.

## Gradient text disappears

`background-clip: text` with a transparent fill does not survive the round trip. The gradient paints
the entire box and the words vanish into it. The capture detects this and flattens to the gradient's
first colour — an approximation you should state, not hide. Find any survivors by searching for text
whose colour is fully transparent; every hit is an invisible text node.

## Cloning structure is right; cloning content is not

Repeated rows are cheap to duplicate and expensive to get wrong. One pass left 44 duplicated rows
carrying the source row's placeholder text. Duplicate the structure, then set each field to that
row's real captured value.

## An unpinned viewport forces a full recapture

One run drifted to a wider viewport than requested and every artboard in it had to be redone. Pin
first, read the width back from the page, and assert it in the capture output before writing
anything.

## iframes are always empty

Their content is not in the parent document and never will be. Capture the frame's own URL as a
separate route rather than reporting an empty region as a rendering bug.
