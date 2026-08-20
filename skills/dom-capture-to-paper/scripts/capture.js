// Runs in the page. Builds Paper-compatible HTML: nested absolute-positioned divs
// with computed styles, real text runs, <img> with absolute URLs, inline SVG.
// Result stored in window.__paperCap = { w, h, chunks: [html...] }
(() => {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const px = (n) => Math.round(n * 100) / 100 + "px";
  const TRANSPARENT = /^rgba\(0, 0, 0, 0\)|^transparent/;

  function textStyle(cs) {
    return (
      `font-family:${cs.fontFamily.replace(/"/g, "'")};font-size:${cs.fontSize};font-weight:${cs.fontWeight};` +
      `line-height:${cs.lineHeight};letter-spacing:${cs.letterSpacing === "normal" ? "0em" : cs.letterSpacing};` +
      `color:${cs.color};text-align:${cs.textAlign};white-space:pre-wrap;` +
      (cs.textTransform !== "none" ? `text-transform:${cs.textTransform};` : "") +
      (cs.textDecorationLine !== "none" ? `text-decoration:${cs.textDecorationLine};` : "")
    );
  }

  function boxStyle(cs, r, pr) {
    let s = `position:absolute;left:${px(r.left - pr.left)};top:${px(r.top - pr.top)};width:${px(r.width)};height:${px(r.height)};`;
    if (!TRANSPARENT.test(cs.backgroundColor)) s += `background-color:${cs.backgroundColor};`;
    if (cs.backgroundImage !== "none") s += `background-image:${cs.backgroundImage.replace(/"/g, "'")};background-size:${cs.backgroundSize};background-position:${cs.backgroundPosition};background-repeat:${cs.backgroundRepeat};`;
    if (cs.borderRadius !== "0px") s += `border-radius:${cs.borderRadius};`;
    for (const side of ["Top", "Right", "Bottom", "Left"]) {
      const w = cs[`border${side}Width`];
      if (w !== "0px" && cs[`border${side}Style`] !== "none") s += `border-${side.toLowerCase()}:${w} ${cs[`border${side}Style`]} ${cs[`border${side}Color`]};`;
    }
    if (cs.boxShadow !== "none") s += `box-shadow:${cs.boxShadow};`;
    if (parseFloat(cs.opacity) < 1) s += `opacity:${cs.opacity};`;
    if (cs.overflow !== "visible") s += `overflow:hidden;`;
    if (cs.transform !== "none") s += `transform:${cs.transform};transform-origin:${cs.transformOrigin};`;
    return s;
  }

  // Gradient text (background-clip:text + transparent fill) paints the whole box
  // and hides the words once the clip is lost. Flatten to the gradient's first
  // colour so the headline stays legible.
  function gradientTextColor(cs) {
    const clip = cs.backgroundClip || cs.webkitBackgroundClip;
    if (clip !== "text") return null;
    const m = cs.backgroundImage.match(/(rgba?\([^)]*\)|oklch\([^)]*\)|#[0-9a-f]{3,8})/i);
    return m ? m[1] : "#171717";
  }

  function walk(el, pr, depth) {
    if (depth > 40) return "";
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return "";
    const r = el.getBoundingClientRect();
    if (r.width < 0.5 || r.height < 0.5) return "";
    const tag = el.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "LINK" || tag === "IFRAME") return "";

    if (tag === "svg") {
      const clone = el.cloneNode(true);
      // SVG paint often comes from CSS classes, and the stylesheet does not travel
      // with the markup. Without this, Paper applies SVG defaults (black fill, no
      // stroke) and every stroked ring/arc renders as a solid blob.
      const PAINT = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset",
        "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "fill-opacity",
        "stroke-opacity", "opacity", "fill-rule", "clip-rule", "vector-effect"];
      const srcAll = [el, ...el.querySelectorAll("*")];
      const dstAll = [clone, ...clone.querySelectorAll("*")];
      for (let i = 0; i < srcAll.length; i++) {
        const scs = getComputedStyle(srcAll[i]);
        const d = dstAll[i];
        if (!d || !d.setAttribute) continue;
        for (const p of PAINT) {
          const v = scs.getPropertyValue(p);
          if (v && v !== "" && v !== "normal") d.setAttribute(p, v.trim());
        }
        d.removeAttribute("class");
      }
      clone.setAttribute("style", `position:absolute;left:${px(r.left - pr.left)};top:${px(r.top - pr.top)};width:${px(r.width)};height:${px(r.height)};color:${cs.color};`);
      return clone.outerHTML;
    }
    if (tag === "IMG") {
      const src = el.currentSrc || el.src;
      if (!src) return "";
      return `<img src="${esc(src)}" style="${boxStyle(cs, r, pr)}object-fit:${cs.objectFit};" layer-name="img"/>`;
    }
    if (tag === "VIDEO" || tag === "CANVAS") {
      let s = boxStyle(cs, r, pr);
      let src = "";
      try { if (tag === "CANVAS") src = el.toDataURL("image/png"); } catch (e) {}
      if (tag === "VIDEO" && el.poster) src = el.poster;
      if (src) return `<img src="${esc(src)}" style="${s}object-fit:cover;"/>`;
      return `<div style="${s}background-color:#ddd;"></div>`;
    }
    if (tag === "INPUT" || tag === "TEXTAREA") {
      const val = el.value || el.placeholder || "";
      return `<div style="${boxStyle(cs, r, pr)}display:flex;align-items:center;padding-left:${cs.paddingLeft};"><div style="${textStyle(cs)}${el.value ? "" : "opacity:0.5;"}">${esc(val)}</div></div>`;
    }

    const gradText = gradientTextColor(cs);
    let box = boxStyle(cs, r, pr);
    if (gradText) box = box.replace(/background-image:[^;]+;/, "").replace(/background-size:[^;]+;|background-position:[^;]+;|background-repeat:[^;]+;/g, "");
    let out = `<div layer-name="${esc((el.getAttribute("data-testid") || el.getAttribute("aria-label") || tag.toLowerCase()).slice(0, 40))}" style="${box}">`;
    for (const child of el.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const txt = child.textContent;
        if (!txt || !txt.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(child);
        const tr = range.getBoundingClientRect();
        if (tr.width < 0.5 || tr.height < 0.5) continue;
        const ts = gradText ? textStyle(cs).replace(/color:[^;]+;/, `color:${gradText};`) : textStyle(cs);
        out += `<div style="position:absolute;left:${px(tr.left - r.left)};top:${px(tr.top - r.top)};width:${px(Math.ceil(tr.width) + 1)};height:${px(tr.height)};${ts}">${esc(txt.trim().replace(/\s+/g, " "))}</div>`;
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        // pseudo/positioned children all handled the same: rects are absolute truth
        out += walk(child, r, depth + 1);
      }
    }
    out += `</div>`;
    return out;
  }

  const body = document.body;
  const doc = document.documentElement;
  const W = Math.max(doc.clientWidth, 0);
  const H = Math.max(doc.scrollHeight, body.scrollHeight, doc.clientHeight);
  const rootRect = { left: 0, top: 0 };
  const bodyCs = getComputedStyle(body);
  const bg = !TRANSPARENT.test(bodyCs.backgroundColor) ? bodyCs.backgroundColor : getComputedStyle(doc).backgroundColor;
  const chunks = [];
  // top-level: body's element children each become a chunk (adjusted for scroll)
  window.scrollTo(0, 0);
  for (const child of body.children) {
    const h = walk(child, rootRect, 0);
    if (h) chunks.push(h);
  }
  window.__paperCap = { w: W, h: H, bg: bg, chunks: chunks, total: chunks.reduce((a, c) => a + c.length, 0) };
  return { w: W, h: H, bg: bg, nChunks: chunks.length, total: window.__paperCap.total };
})()
