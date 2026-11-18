// The pixel art look: every drawing of the game is drawn again on a coarse grid, shape by shape.
// This is not a filter laid over a finished picture. Each shape of the vector drawing is put on the grid on its own:
//   - a filled shape takes the squares whose middle it covers, and a shape thinner than one square still gets its row;
//   - a thin line becomes a clean line one square wide (no doubled corners), a faint hairline is left out;
//   - soft gradients become one flat band of shade with a short chequered edge;
//   - every figure and thing gets an outline one square wide, in a darker tone of the colour next to it;
//   - a movement that the drawing does in steps (a hand going up to the mouth) is drawn again for every step.
// What comes out is plain SVG again (a few paths per colour), so the motion and the layers of the picture stay.

const NS = "http://www.w3.org/2000/svg";
const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polygon", "polyline"]);
const TIMED = new Set(["animate", "animateTransform", "animateMotion", "set"]);
const SKIP = new Set(["defs", "clipPath", "linearGradient", "radialGradient", "filter", "title", "desc", "style"]);
// Figures and things that get an outline, and small parts inside them that never do.
const OUTLINED = /\bd-(person|cat|plant|bowl|obj|ghost|bed|run)\b/;
const BARE = /\bd-(face|lid|eye|steam|talk|mouth|zz|bub|crumb|note|tv|glow|flame|say|weed|fin|swim|new|bare)\b/;
const LINE_INK = [35, 28, 46]; // the outline leans towards this dark plum, never to flat black
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export interface PixelOpts {
  defs?: string; // gradients and clip shapes the drawing points at
  box?: [number, number, number, number]; // the part of the drawing that is shown: x, y, width, height
  cell?: number; // the size of one square, in units of the drawing
  cls?: string; // the class of the picture the drawing goes into (its CSS decides how shapes turn)
}

type RGBA = [number, number, number, number];
interface Grid { w: number; h: number; r: Float32Array; g: Float32Array; b: Float32Array; a: Float32Array; x0: number; y0: number; x1: number; y1: number }
interface Frames { items: { el: Element; attr: string; type: string | null; values: string[] }[]; times: string; dur: string; begin: string; n: number }

let pen: CanvasRenderingContext2D | null = null;
const kept = new Map<string, string>();

export function pixelate(markup: string, o: PixelOpts = {}): string {
  if (typeof document === "undefined") return markup;
  const box = o.box ?? [0, 0, 360, 300];
  const cell = o.cell ?? 2;
  const key = `${box}|${cell}|${o.cls}|${markup}`;
  const had = kept.get(key);
  if (had !== undefined) return had;
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return markup;
  const host = document.createElementNS(NS, "svg");
  host.setAttribute("class", `${o.cls ?? "d-svg"} px-measure`);
  host.setAttribute("viewBox", box.join(" "));
  host.setAttribute("style", `position:fixed;left:-10000px;top:0;visibility:hidden;width:${box[2]}px !important;height:${box[3]}px !important`);
  host.innerHTML = `${o.defs ?? ""}<g>${markup}</g>`;
  document.body.appendChild(host);
  try {
    const root = host.lastElementChild!;
    const out = new Painter(host, Math.ceil((box[0] + box[2]) / cell), Math.ceil((box[1] + box[3]) / cell), cell).nodes([...root.children], root, false);
    if (kept.size > 24) kept.delete(kept.keys().next().value!);
    kept.set(key, out);
    return out;
  } catch {
    return markup; // a browser that cannot do this keeps the plain drawing
  } finally {
    host.remove();
  }
}

const num = (el: Element, name: string) => parseFloat(el.getAttribute(name) ?? "0") || 0;
function colour(s: string): RGBA | null {
  let m = /^rgba?\(([^)]+)\)/.exec(s);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  m = /^color\(srgb ([^)]+)\)/.exec(s);
  if (m) {
    const p = m[1].split(/[\s/]+/).filter(Boolean).map(parseFloat);
    return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1];
  }
  return null;
}
const refId = (s: string | null) => /url\(["']?#([^"')]+)/.exec(s ?? "")?.[1] ?? null;

// The outline of a shape, in its own units.
function outlineOf(el: Element): Path2D {
  const p = new Path2D();
  switch (el.tagName) {
    case "path":
      return new Path2D(el.getAttribute("d") ?? "");
    case "rect": {
      const x = num(el, "x"), y = num(el, "y"), w = num(el, "width"), h = num(el, "height");
      let rx = el.hasAttribute("rx") ? num(el, "rx") : num(el, "ry");
      let ry = el.hasAttribute("ry") ? num(el, "ry") : rx;
      rx = Math.min(rx, w / 2);
      ry = Math.min(ry, h / 2);
      if (rx <= 0 || ry <= 0) p.rect(x, y, w, h);
      else {
        p.moveTo(x + rx, y);
        p.lineTo(x + w - rx, y);
        p.ellipse(x + w - rx, y + ry, rx, ry, 0, -Math.PI / 2, 0);
        p.lineTo(x + w, y + h - ry);
        p.ellipse(x + w - rx, y + h - ry, rx, ry, 0, 0, Math.PI / 2);
        p.lineTo(x + rx, y + h);
        p.ellipse(x + rx, y + h - ry, rx, ry, 0, Math.PI / 2, Math.PI);
        p.lineTo(x, y + ry);
        p.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, Math.PI * 1.5);
        p.closePath();
      }
      return p;
    }
    case "circle":
      p.ellipse(num(el, "cx"), num(el, "cy"), num(el, "r"), num(el, "r"), 0, 0, Math.PI * 2);
      return p;
    case "ellipse":
      p.ellipse(num(el, "cx"), num(el, "cy"), num(el, "rx"), num(el, "ry"), 0, 0, Math.PI * 2);
      return p;
    case "line":
      p.moveTo(num(el, "x1"), num(el, "y1"));
      p.lineTo(num(el, "x2"), num(el, "y2"));
      return p;
    default: {
      const pts = (el.getAttribute("points") ?? "").split(/[\s,]+/).filter(Boolean).map(parseFloat);
      for (let i = 0; i + 1 < pts.length; i += 2) (i ? p.lineTo(pts[i], pts[i + 1]) : p.moveTo(pts[i], pts[i + 1]));
      if (el.tagName === "polygon") p.closePath();
      return p;
    }
  }
}

class Painter {
  private frames = new Map<Element, Frames>();
  private fade = new WeakMap<Element, number>();
  constructor(private host: SVGSVGElement, private w: number, private h: number, private cell: number) {
    this.findFrames();
  }

  // Movement written into the drawing itself (a value that jumps between a few states in time). Everything that
  // moves on the same clock is one figure: it is drawn once for every state, and the states take turns.
  private findFrames() {
    const groups = new Map<string, Frames>();
    for (const a of [...this.host.querySelectorAll("animate,animateTransform")]) {
      if (a.closest(".d-face")) continue; // a head drawn square by square keeps its own frames
      const el = a.parentElement;
      const values = (a.getAttribute("values") ?? "").split(";").map((v) => v.trim());
      const attr = a.getAttribute("attributeName");
      a.remove();
      if (!el || !attr || values.length < 2) continue;
      const times = a.getAttribute("keyTimes") ?? values.map((_, i) => i / (values.length - 1)).join(";");
      const dur = a.getAttribute("dur") ?? "1s";
      const begin = a.getAttribute("begin") ?? "0s";
      const key = `${dur}|${begin}|${times}`;
      let f = groups.get(key);
      if (!f) groups.set(key, (f = { items: [], times, dur, begin, n: values.length }));
      f.items.push({ el, attr, type: a.tagName === "animateTransform" ? a.getAttribute("type") : null, values });
    }
    for (const f of groups.values()) {
      let scope: Element | null = f.items[0].el;
      while (scope && !f.items.every((it) => scope!.contains(it.el))) scope = scope.parentElement;
      if (scope) this.frames.set(scope, f);
    }
  }
  private pose(f: Frames, i: number) {
    for (const it of f.items) it.el.setAttribute(it.attr, it.type ? `${it.type}(${it.values[i]})` : it.values[i]);
  }

  // A row of things that lie next to each other in the drawing. `parent` is what they hang in.
  nodes(list: Element[], parent: Element, lined: boolean): string {
    let out = "";
    let run: Element[] = [];
    const flush = () => {
      if (run.length) out += this.paint(run, parent, lined);
      run = [];
    };
    const gather = (g: Element) => {
      for (const c of [...g.children]) {
        if (SHAPES.has(c.tagName)) run.push(c);
        else if (c.tagName === "g") gather(c);
      }
    };
    for (const el of list) {
      const tag = el.tagName;
      if (SKIP.has(tag) || TIMED.has(tag)) continue;
      const f = this.frames.get(el);
      if (f) {
        this.frames.delete(el);
        const sig = Array.from({ length: f.n }, (_, i) => f.items.map((it) => it.values[i]).join("|"));
        const states = [...new Set(sig)];
        if (states.length > 1) {
          flush();
          const self = f.items.some((it) => it.el === el);
          const inside = lined ? !BARE.test(el.getAttribute("class") ?? "") : OUTLINED.test(el.getAttribute("class") ?? "");
          const shots = states.map((s) => {
            this.pose(f, sig.indexOf(s));
            const turn = `<animate attributeName="visibility" values="${sig.map((v) => (v === s ? "visible" : "hidden")).join(";")}" keyTimes="${f.times}" calcMode="discrete" dur="${f.dur}" begin="${f.begin}" repeatCount="indefinite"/>`;
            return `<g>${turn}${self ? this.nodes([el], parent, lined) : this.nodes([...el.children], el, inside)}</g>`;
          });
          this.pose(f, 0);
          out += self ? shots.join("") : this.open(el) + shots.join("") + "</g>";
          continue;
        }
      }
      const cls = el.getAttribute("class");
      if (SHAPES.has(tag)) {
        if (cls === null) run.push(el);
        else {
          // A shape with a name moves on its own: it is its own small picture.
          flush();
          const fade = el.getAttribute("opacity");
          const style = el.getAttribute("style");
          out += `<g class="${cls}"${style ? ` style="${style}"` : ""}${fade ? ` opacity="${fade}"` : ""}>${this.paint([el], parent, lined && !BARE.test(cls), true)}</g>`;
        }
      } else if (tag === "g" && cls !== null && /\bd-fine\b/.test(cls)) {
        // A painting on the wall, already drawn on a finer grid of its own: it stays as it is.
        flush();
        out += el.outerHTML;
      } else if (tag === "g" && cls !== null && /\bd-face\b/.test(cls) && el.querySelector(":scope > rect:not([class])")) {
        // A head already drawn square by square: it stays as it is, and only gets its outline.
        flush();
        const base = [...el.children].filter((c) => c.tagName === "rect" && !c.hasAttribute("class"));
        const rest = [...el.children].filter((c) => !base.includes(c));
        out += this.open(el) + this.paint(base, el, lined, false, true) + rest.map((c) => c.outerHTML).join("") + "</g>";
      } else if (tag === "g") {
        if (cls === null && !el.querySelector("[class]") && ![...this.frames.keys()].some((k) => el.contains(k))) gather(el);
        else {
          flush();
          const inside = cls !== null && BARE.test(cls) ? false : lined || (cls !== null && OUTLINED.test(cls));
          out += this.open(el) + this.nodes([...el.children], el, inside) + "</g>";
        }
      } else {
        flush();
        out += el.outerHTML; // words stay words
      }
    }
    flush();
    return out;
  }
  private open(el: Element) {
    const attrs = [...el.attributes].filter((a) => a.name !== "filter" && a.name !== "clip-path").map((a) => ` ${a.name}="${a.value.replace(/"/g, "&quot;")}"`);
    return `<g${attrs.join("")}>`;
  }

  // How see-through a shape is: its own value and that of the plain groups round it (a named group keeps its own).
  private faded(el: Element, own: boolean, stop: Element): number {
    let k = 1;
    for (let n: Element | null = own ? el : el.parentElement; n && n !== stop; n = n.parentElement) {
      let v = this.fade.get(n);
      if (v === undefined) this.fade.set(n, (v = parseFloat(getComputedStyle(n).opacity)));
      k *= Number.isFinite(v) ? v : 1;
    }
    return k;
  }

  // Paints a row of shapes on one grid and writes the grid out.
  private paint(shapes: Element[], parent: Element, lined: boolean, named = false, chin = false): string {
    const size = this.w * this.h;
    const grid: Grid = { w: this.w, h: this.h, r: new Float32Array(size), g: new Float32Array(size), b: new Float32Array(size), a: new Float32Array(size), x0: this.w, y0: this.h, x1: -1, y1: -1 };
    for (const el of shapes) this.shape(el, grid, parent, named);
    if (grid.x1 < 0) return "";
    if (lined) this.line(grid, chin);
    const body = this.write(grid);
    const m = (parent as SVGGraphicsElement).getCTM?.();
    if (!m || (m.a === 1 && m.b === 0 && m.c === 0 && m.d === 1 && m.e === 0 && m.f === 0)) return body;
    const i = m.inverse();
    return `<g style="transform-box:view-box;transform-origin:0 0" transform="matrix(${[i.a, i.b, i.c, i.d, i.e, i.f].map((v) => +v.toFixed(5)).join(" ")})">${body}</g>`;
  }

  private dot(grid: Grid, i: number, j: number, c: RGBA, alpha: number) {
    if (i < 0 || j < 0 || i >= grid.w || j >= grid.h || alpha <= 0) return;
    const k = j * grid.w + i;
    const da = grid.a[k];
    const a = alpha + da * (1 - alpha);
    grid.r[k] = (c[0] * alpha + grid.r[k] * da * (1 - alpha)) / a;
    grid.g[k] = (c[1] * alpha + grid.g[k] * da * (1 - alpha)) / a;
    grid.b[k] = (c[2] * alpha + grid.b[k] * da * (1 - alpha)) / a;
    grid.a[k] = a;
    if (i < grid.x0) grid.x0 = i;
    if (i > grid.x1) grid.x1 = i;
    if (j < grid.y0) grid.y0 = j;
    if (j > grid.y1) grid.y1 = j;
  }

  private shape(el: Element, grid: Grid, stop: Element, named: boolean) {
    const g = el as SVGGeometryElement;
    const m = g.getCTM();
    if (!m) return;
    const style = getComputedStyle(el);
    if (style.display === "none") return;
    const cell = this.cell;
    const k = { a: m.a / cell, b: m.b / cell, c: m.c / cell, d: m.d / cell, e: m.e / cell, f: m.f / cell };
    const at = (x: number, y: number): [number, number] => [k.a * x + k.c * y + k.e, k.b * x + k.d * y + k.f];
    const path = new Path2D();
    path.addPath(outlineOf(el), k);
    let bb: DOMRect;
    try {
      bb = g.getBBox();
    } catch {
      return;
    }
    const corners = [at(bb.x, bb.y), at(bb.x + bb.width, bb.y), at(bb.x, bb.y + bb.height), at(bb.x + bb.width, bb.y + bb.height)];
    const bx0 = Math.min(...corners.map((c) => c[0])), bx1 = Math.max(...corners.map((c) => c[0]));
    const by0 = Math.min(...corners.map((c) => c[1])), by1 = Math.max(...corners.map((c) => c[1]));
    const fade = this.faded(el, !named, stop);
    // What cuts the shape: its own clip and those of everything round it.
    const clips: Path2D[] = [];
    for (let n: Element | null = el; n && n !== this.host; n = n.parentElement) {
      const id = refId(n.getAttribute("clip-path"));
      const clip = id ? this.host.querySelector(`#${CSS.escape(id)}`) : null;
      const cm = clip ? (n as SVGGraphicsElement).getCTM() : null;
      if (!clip || !cm) continue;
      const c = new Path2D();
      for (const part of [...clip.children]) if (SHAPES.has(part.tagName)) c.addPath(outlineOf(part), { a: cm.a / cell, b: cm.b / cell, c: cm.c / cell, d: cm.d / cell, e: cm.e / cell, f: cm.f / cell });
      clips.push(c);
    }
    const open = (x: number, y: number) => clips.every((c) => pen!.isPointInPath(c, x, y));

    // The inside.
    const fill = style.fill;
    const shadeId = refId(fill);
    const flat = shadeId ? null : colour(fill);
    const fillFade = fade * (parseFloat(style.fillOpacity) || (style.fillOpacity === "0" ? 0 : 1));
    if ((flat || shadeId) && fillFade > 0) {
      const shadeAt = shadeId ? this.shade(shadeId, bx0, by0, bx1 - bx0, by1 - by0) : null;
      const rule = style.fillRule === "evenodd" ? "evenodd" : "nonzero";
      const bw = bx1 - bx0, bh = by1 - by0;
      const thinX = bw < 1, thinY = bh < 1;
      // Something thinner than one square still gets its row (or its one square), a little paler.
      const weight = thinX && thinY ? Math.min(1, Math.max(0.35, (bw * bh) / 0.4)) : thinY ? Math.min(1, Math.max(0.45, bh / 0.6)) : thinX ? Math.min(1, Math.max(0.45, bw / 0.6)) : 1;
      if (!(thinX && thinY && bw * bh < 0.06) && !(thinY && bh < 0.16) && !(thinX && bw < 0.16)) {
        const i0 = thinX ? Math.floor((bx0 + bx1) / 2) : Math.floor(bx0), i1 = thinX ? i0 : Math.ceil(bx1);
        const j0 = thinY ? Math.floor((by0 + by1) / 2) : Math.floor(by0), j1 = thinY ? j0 : Math.ceil(by1);
        let hits = 0;
        for (let j = j0; j <= j1; j++) {
          const y = thinY ? (by0 + by1) / 2 : j + 0.5;
          for (let i = i0; i <= i1; i++) {
            const x = thinX ? (bx0 + bx1) / 2 : i + 0.5;
            if (!pen!.isPointInPath(path, x, y, rule) || !open(i + 0.5, j + 0.5)) continue;
            hits++;
            if (flat) this.dot(grid, i, j, flat, flat[3] * fillFade * weight);
            else {
              const s = shadeAt!(i, j);
              if (s) this.dot(grid, i, j, s, s[3] * fillFade);
            }
          }
        }
        // A small round thing that fell between the middles of the squares: one square where it is.
        if (!hits && flat && bw * bh >= 0.15) {
          const i = Math.floor((bx0 + bx1) / 2), j = Math.floor((by0 + by1) / 2);
          if (open(i + 0.5, j + 0.5)) this.dot(grid, i, j, flat, flat[3] * fillFade * Math.min(1, Math.max(0.4, bw * bh)));
        }
      }
    }

    // The line round it.
    const ink = colour(style.stroke);
    const width = (parseFloat(style.strokeWidth) || 0) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) / cell;
    const inkFade = fade * (parseFloat(style.strokeOpacity) || (style.strokeOpacity === "0" ? 0 : 1));
    if (!ink || width <= 0 || inkFade <= 0) return;
    const dash = style.strokeDasharray && style.strokeDasharray !== "none" ? style.strokeDasharray.split(/[\s,]+/).map(parseFloat).filter((v) => v >= 0) : [];
    const unit = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) / cell; // squares in one unit of the shape
    if (width >= 1.5) {
      pen!.lineWidth = Math.max(2, Math.round(width));
      pen!.lineCap = style.strokeLinecap as CanvasLineCap;
      pen!.lineJoin = style.strokeLinejoin as CanvasLineJoin;
      pen!.setLineDash(dash.map((v) => v * unit));
      const pad = pen!.lineWidth / 2 + 1;
      for (let j = Math.floor(by0 - pad); j <= Math.ceil(by1 + pad); j++)
        for (let i = Math.floor(bx0 - pad); i <= Math.ceil(bx1 + pad); i++)
          if (pen!.isPointInStroke(path, i + 0.5, j + 0.5) && open(i + 0.5, j + 0.5)) this.dot(grid, i, j, ink, ink[3] * inkFade);
      return;
    }
    if (width < 0.28) return; // a hairline: an artist would leave it out at this size
    const weight = Math.min(1, Math.max(0.4, width / 0.7));
    let total = 0;
    try {
      total = g.getTotalLength();
    } catch {
      return;
    }
    if (!(total > 0)) return;
    const n = Math.min(6000, Math.max(2, Math.ceil((total * unit) / 0.2)));
    const period = dash.reduce((s, v) => s + v, 0) * (dash.length % 2 ? 2 : 1);
    const on = (len: number) => {
      if (!period) return true;
      let t = len % period;
      for (let i = 0; ; i++) {
        const d = dash[i % dash.length];
        if (t < d) return i % 2 === 0;
        t -= d;
      }
    };
    let cells: [number, number][] = [];
    let last: [number, number] | null = null;
    const end = () => {
      // A clean line: where it turns a corner over three squares, the corner square goes.
      for (let i = 1; i < cells.length - 1; i++) {
        const [a, b, c] = [cells[i - 1], cells[i], cells[i + 1]];
        if (Math.abs(a[0] - c[0]) === 1 && Math.abs(a[1] - c[1]) === 1 && (b[0] === a[0] || b[1] === a[1]) && (b[0] === c[0] || b[1] === c[1])) cells.splice(i, 1);
      }
      for (const [i, j] of cells) if (open(i + 0.5, j + 0.5)) this.dot(grid, i, j, ink, ink[3] * inkFade * weight);
      cells = [];
    };
    for (let s = 0; s <= n; s++) {
      const len = (total * s) / n;
      const p = g.getPointAtLength(len);
      const q = at(p.x, p.y);
      const jump = last && Math.hypot(q[0] - last[0], q[1] - last[1]) > 1.2; // the pen was lifted
      last = q;
      if (jump || !on(len)) {
        end();
        if (!on(len)) continue;
      }
      const c: [number, number] = [Math.floor(q[0]), Math.floor(q[1])];
      const prev = cells[cells.length - 1];
      if (!prev || prev[0] !== c[0] || prev[1] !== c[1]) cells.push(c);
    }
    end();
  }

  // A soft gradient becomes a flat band of its strongest tone, with a short chequered edge on big shapes.
  private shade(id: string, x: number, y: number, w: number, h: number): (i: number, j: number) => RGBA | null {
    const el = this.host.querySelector(`#${CSS.escape(id)}`);
    if (!el || el.tagName !== "linearGradient") return () => null;
    const v = (name: string, d: number) => (el.hasAttribute(name) ? parseFloat(el.getAttribute(name)!) : d);
    const x1 = v("x1", 0), x2 = v("x2", 1), y1 = v("y1", 0), y2 = v("y2", 0);
    const dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy || 1;
    const stops = [...el.children].map((s) => {
      const cs = getComputedStyle(s);
      const c = colour(cs.stopColor) ?? [0, 0, 0, 1];
      return { at: parseFloat(s.getAttribute("offset") ?? "0"), c, a: c[3] * (parseFloat(cs.stopOpacity) || 0) };
    });
    const top = Math.max(...stops.map((s) => s.a));
    if (!stops.length || top <= 0) return () => null;
    const big = (Math.abs(dx) > Math.abs(dy) ? w : h) >= 26;
    return (i, j) => {
      const t = (((i + 0.5 - x) / (w || 1) - x1) * dx + ((j + 0.5 - y) / (h || 1) - y1) * dy) / len;
      let a = stops[stops.length - 1].a, c = stops[stops.length - 1].c;
      if (t <= stops[0].at) (a = stops[0].a), (c = stops[0].c);
      else
        for (let s = 1; s < stops.length; s++)
          if (t <= stops[s].at) {
            const f = (t - stops[s - 1].at) / (stops[s].at - stops[s - 1].at || 1);
            a = stops[s - 1].a + (stops[s].a - stops[s - 1].a) * f;
            c = stops[s].a >= stops[s - 1].a ? stops[s].c : stops[s - 1].c;
            break;
          }
      const part = a / top;
      const dark = big ? part > 0.34 + (BAYER[(j & 3) * 4 + (i & 3)] / 16) * 0.3 : part > 0.5;
      return dark ? [c[0], c[1], c[2], top] : null;
    };
  }

  // The outline: one square wide, outside the figure, in a darker tone of the colour it touches.
  // A narrow gap inside the figure (beside the neck, under an arm) stays open, so it does not fill up with ink.
  // chin = a head: no line under it, where it sits on the neck.
  private line(grid: Grid, chin = false) {
    const { w, h, a } = grid;
    const solid = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && a[j * w + i] >= 0.5;
    const near = (i: number, j: number, di: number, dj: number) => solid(i + di, j + dj) || solid(i + 2 * di, j + 2 * dj);
    const todo: [number, number, number][] = [];
    for (let j = Math.max(0, grid.y0 - 1); j <= Math.min(h - 1, grid.y1 + 1); j++)
      for (let i = Math.max(0, grid.x0 - 1); i <= Math.min(w - 1, grid.x1 + 1); i++) {
        if (solid(i, j)) continue;
        if ((near(i, j, 0, -1) && near(i, j, 0, 1)) || (near(i, j, -1, 0) && near(i, j, 1, 0))) continue;
        if (chin && solid(i, j - 1) && !solid(i - 1, j) && !solid(i + 1, j)) continue;
        const from = solid(i, j - 1) ? (j - 1) * w + i : solid(i - 1, j) ? j * w + i - 1 : solid(i + 1, j) ? j * w + i + 1 : solid(i, j + 1) ? (j + 1) * w + i : -1;
        if (from >= 0) todo.push([i, j, from]);
      }
    for (const [i, j, from] of todo) {
      const mix = (v: number, to: number) => v + (to - v) * 0.66;
      const k = j * w + i;
      grid.r[k] = mix(grid.r[from], LINE_INK[0]);
      grid.g[k] = mix(grid.g[from], LINE_INK[1]);
      grid.b[k] = mix(grid.b[from], LINE_INK[2]);
      grid.a[k] = 1;
      if (i < grid.x0) grid.x0 = i;
      if (i > grid.x1) grid.x1 = i;
      if (j < grid.y0) grid.y0 = j;
      if (j > grid.y1) grid.y1 = j;
    }
  }

  // The grid as a few paths: one per colour, each made of whole rectangles.
  private write(grid: Grid): string {
    const { w, cell } = grid.w ? { w: grid.w, cell: this.cell } : { w: 0, cell: 1 };
    const paths = new Map<string, string[]>();
    let open = new Map<string, { x: number; y: number; n: number; h: number; key: string }>();
    const close = (r: { x: number; y: number; n: number; h: number; key: string }) => {
      let d = paths.get(r.key);
      if (!d) paths.set(r.key, (d = []));
      d.push(`M${r.x * cell} ${r.y * cell}h${r.n * cell}v${r.h * cell}h${-r.n * cell}z`);
    };
    const keyAt = (k: number) => {
      const al = grid.a[k];
      if (al < 0.04) return "";
      // Colours a hair apart become one colour, as on a small palette.
      const q = (v: number) => Math.max(0, Math.min(255, Math.round(v / 4) * 4));
      return `${q(grid.r[k])},${q(grid.g[k])},${q(grid.b[k])},${al >= 0.96 ? 1 : Math.round(al * 10) / 10}`;
    };
    for (let j = grid.y0; j <= grid.y1 + 1; j++) {
      const next = new Map<string, { x: number; y: number; n: number; h: number; key: string }>();
      if (j <= grid.y1)
        for (let i = grid.x0; i <= grid.x1; ) {
          const key = keyAt(j * w + i);
          let n = 1;
          while (i + n <= grid.x1 && keyAt(j * w + i + n) === key) n++;
          if (key) {
            const id = `${key}:${i}:${n}`;
            const up = open.get(id);
            if (up) {
              up.h++;
              open.delete(id);
              next.set(id, up);
            } else next.set(id, { x: i, y: j, n, h: 1, key });
          }
          i += n;
        }
      for (const r of open.values()) close(r);
      open = next;
    }
    let out = "";
    for (const [key, d] of paths) {
      const [r, g, b, al] = key.split(",").map(Number);
      out += `<path fill="rgb(${r},${g},${b})"${al < 1 ? ` fill-opacity="${al}"` : ""} d="${d.join("")}"/>`;
    }
    return out;
  }
}
