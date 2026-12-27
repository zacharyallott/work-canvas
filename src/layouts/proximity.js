import { Layout } from '../core/layout.js';
import { ARTBOARD } from '../core/defaults.js';
import { Spring } from '../core/spring.js';

/**
 * Version G — Proximity
 *
 * An endless field of rows, packed edge to edge with an even gap and wrapped both ways. Tiles near the cursor (on
 * touch, the finger) open up and the ones further away close down, and nothing ever overlaps: the rows near the
 * cursor get taller and the rest give up the room, and inside each row the tiles near the cursor get wider while
 * the rest narrow (cropped, cover-fit). Every tile fills its row's height, so the field has no holes; near the
 * cursor a tile shows its whole piece. Both work as a fisheye anchored at the cursor: the point under it stays put
 * while everything around it grows or shrinks.
 *
 * Motion: dragging (mouse or touch) moves the field in any direction and a flick carries on; scrolling pans it too
 * (vertical scroll up and down, horizontal across), eased through springs like the other versions. With no cursor
 * over the header the focus drifts slowly across the view.
 *
 * No piece shows twice in a view: a tile coming into view whose piece is already on screen takes the piece that's
 * been off screen longest (as the universe does). The size of the field is set from the size of the collection, so
 * the view holds fewer tiles than there are pieces. The largest tile on screen carries the title.
 */
export const config = {
  gap: 6, // px between tiles, across and down
  grow: 0.8, // how much taller the row at the focus gets than a resting row (× its height)
  rowSpread: 0.9, // rows either side of the focus that share the growth
  narrow: 0.62, // a tile's width far from the focus, as a share of its piece's full width at that height
  spreadX: 1.7, // how far the widening reaches across a row (× a resting row's height)
  fill: 0.8, // tiles on screen ÷ pieces in the collection, roughly (below 1 keeps repeats off screen)
  maxRowShare: 0.45, // the row at the focus is never taller than this share of the view
  maxTileShare: 0.8, // nor its widest tile wider than this share of the view
  minAspect: 0.6, // taller than this gets cropped
  maxAspect: 1.9, // wider than this gets cropped

  response: 3.5, // how quickly the focus follows the cursor (higher = less lag)
  settle: 6, // how quickly tile widths follow the focus
  idle: { x: 0.3, y: 0.28, periodX: 5.2, periodY: 3.7 }, // drift with no cursor: reach (× the view) and s per swing
  idleAfter: 2.5, // s without a cursor or touch before the drift starts

  // Scroll: wheel / trackpad pans the field, eased by a spring per axis (see spring.js).
  scroll: { multiplier: 0.6, omega: 6, maxLead: 220 },
  // Drag (mouse and touch) moves the field; a flick carries on.
  dragMultiplier: 1,
  throw: 0.9,
  inertia: 0.93, // momentum kept per 1/60 s

  hover: { zoom: 0, speed: 7, expand: 0 }, // tiles already open up near the cursor
  maxVideos: 4,

  easing: 'none',
  stagger: 0.6,
  enterDuration: 1.0,
  leaveDuration: 0.25,
  captionInset: [20, 12],
};

const KEY = (item) => item.slug || item.title;

export default class Proximity extends Layout {
  static defaults = config;
  static label = 'Proximity';

  constructor(engine, cfg) {
    super(engine, cfg);
    this.pan = { x: 0, y: 0 };
    this.velocity = { x: 0, y: 0 }; // px/s from throws
    const spring = () => new Spring(cfg.scroll.omega, { maxLead: cfg.scroll.maxLead });
    this.scrolled = { x: spring(), y: spring() };
    this.focus = null;
    this.target = null;
    this.clock = 0;
    this.lastInput = -Infinity;
    this.rows = [];
    this.frame = 0;
    this.seenAt = new Map();
  }

  resize(vp) {
    const c = this.config;
    const { width: W, height: H } = vp;
    this.engine.scale = Math.min(1, H / ARTBOARD.height);
    const n = this.items.length;
    // A resting row's height: about `fill` × the collection on screen, capped so the row and tile at the focus fit.
    const aspect = 1.5;
    this.rowH = Math.min(
      Math.sqrt((W * H) / (c.fill * n * c.narrow * aspect)),
      (c.maxRowShare * H) / (1 + c.grow),
      (c.maxTileShare * W) / (aspect * (1 + c.grow)),
    );
    // Enough rows, and tiles per row, to reach past the view on every side whatever the sizes.
    const rows = Math.ceil((H * 1.4) / this.rowH) + 2;
    const perRow = Math.ceil((W * 1.4) / (this.rowH * c.narrow * 1.4 + c.gap)) + 2;
    if (rows * perRow !== this.tiles.length) {
      this.tiles.forEach((t) => t.dispose());
      let stride = Math.max(1, Math.round(n * 0.38));
      while (gcd(stride, n) !== 1) stride++;
      const picks = [];
      for (let y = 0, k = 0; y < rows; y++) for (let q = 0; q < perRow; q++, k++) picks.push(this.items[(k * stride + y * 3) % n]);
      this.makeTiles(picks);
    }
    this.rows = Array.from({ length: rows }, (_, y) => this.tiles.slice(y * perRow, (y + 1) * perRow));
    this.tiles.forEach((t) => {
      t.k = c.narrow;
      t.inView = false;
    });
    if (!this.focus) this.focus = { x: W / 2, y: H / 2 };
    this.focus.x = Math.min(W, this.focus.x);
    this.focus.y = Math.min(H, this.focus.y);
    for (let i = 0; i < 4; i++) this.place(0);
  }

  aspect(item) {
    const c = this.config;
    return Math.min(c.maxAspect, Math.max(c.minAspect, item.aspect || 1.5));
  }

  /**
   * Lays one axis out from the focus: `sizes` are the grown lengths, `rest` the resting ones (whose sum is the
   * wrap length), `offset` the pan. The point under the focus in the resting layout stays under the focus; each
   * entry is placed at most once, out to `lo`/`hi`. Returns each entry's start, or null when it isn't placed.
   */
  strip(sizes, rest, offset, f, lo, hi) {
    const n = sizes.length;
    const L = rest.reduce((a, b) => a + b, 0);
    const u = mod(f - offset, L);
    let s = 0;
    let a = 0;
    while (a < n - 1 && s + rest[a] <= u) s += rest[a++];
    const pos = new Array(n).fill(null);
    const x = f - ((u - s) / rest[a]) * sizes[a];
    pos[a] = x;
    let used = 1;
    for (let q = a, r = x + sizes[a]; r < hi && used < n; used++) {
      q = (q + 1) % n;
      pos[q] = r;
      r += sizes[q];
    }
    for (let q = a, l = x; l > lo && used < n; used++) {
      q = mod(q - 1, n);
      l -= sizes[q];
      pos[q] = l;
    }
    return pos;
  }

  /** Rows down the field, then tiles across each row, both as a fisheye around the focus. */
  place(dt) {
    const c = this.config;
    const { width: W, height: H } = this.vp;
    const ease = dt > 0 ? 1 - Math.exp(-dt * c.settle) : 1;
    const ox = this.pan.x + this.scrolled.x.x;
    const oy = this.pan.y + this.scrolled.y.x;
    const R = this.rows.length;
    const rh0 = this.rowH;
    const LH = R * rh0;
    const v = mod(this.focus.y - oy, LH);
    const restH = new Array(R).fill(rh0);
    const heights = restH.map((_, y) => {
      const d = cdist((y + 0.5) * rh0, v, LH) / rh0;
      return rh0 * (1 + c.grow * Math.exp(-(d * d) / (2 * c.rowSpread * c.rowSpread)));
    });
    const tops = this.strip(heights, restH, oy, this.focus.y, -rh0 * (1 + c.grow), H + rh0 * (1 + c.grow));
    const spread = rh0 * c.spreadX;

    this.rows.forEach((row, y) => {
      const top = tops[y];
      if (top == null) {
        row.forEach((t) => (t.placed = false));
        return;
      }
      const rh = heights[y] - c.gap;
      const rest = row.map((t) => rh0 * c.narrow * this.aspect(t.item) + c.gap);
      const L = rest.reduce((a, b) => a + b, 0);
      const offset = ox + y * L * 0.37; // rows start at different places so the gaps don't line up
      const u = mod(this.focus.x - offset, L);
      let at = 0;
      const sizes = row.map((t, q) => {
        const centre = at + rest[q] / 2;
        at += rest[q];
        const d = cdist(centre, u, L);
        const want = c.narrow + (1 - c.narrow) * Math.exp(-(d * d) / (2 * spread * spread));
        t.k += (want - t.k) * ease;
        return rh * t.k * this.aspect(t.item) + c.gap;
      });
      const lefts = this.strip(sizes, rest, offset, this.focus.x, -W * 0.2, W * 1.2);
      row.forEach((t, q) => {
        const x = lefts[q];
        t.placed = x != null;
        if (!t.placed) return;
        t.x = x + c.gap / 2;
        t.y = top + c.gap / 2;
        t.w = sizes[q] - c.gap;
        t.h = rh;
      });
    });
  }

  /** Puts `item` on tile `t` (coming into view and not drawn yet). */
  give(t, item) {
    t.item = item;
    if (!item.ready) t.texReady = 0; // fade in once it loads, rather than pop
  }

  update(dt) {
    const c = this.config;
    const e = this.engine;
    const { width, height } = this.vp;
    this.clock += dt;

    const p = e.input?.pointer;
    const dragging = e.input?.pressed?.dragging;
    if (p?.inside && (!e.touch || dragging)) {
      this.target = { x: p.x, y: p.y };
      this.lastInput = this.clock;
    } else if (this.clock - this.lastInput > c.idleAfter && !this.reduced) {
      const i = c.idle;
      this.target = { x: width / 2 + Math.sin(this.clock / i.periodX) * width * i.x, y: height / 2 + Math.sin(this.clock / i.periodY) * height * i.y };
    }
    if (this.target) {
      const r = 1 - Math.exp(-dt * c.response);
      this.focus.x += (this.target.x - this.focus.x) * r;
      this.focus.y += (this.target.y - this.focus.y) * r;
    }

    if (!dragging) {
      this.pan.x += this.velocity.x * dt;
      this.pan.y += this.velocity.y * dt;
      const keep = Math.pow(c.inertia, dt * 60);
      this.velocity.x *= keep;
      this.velocity.y *= keep;
    }
    this.scrolled.x.update(dt);
    this.scrolled.y.update(dt);
    this.place(dt);

    // Which tiles are in view, and which pieces are already on screen; a tile coming into view whose piece is
    // already showing takes the piece off screen longest (preferring a project that isn't on screen).
    const shown = new Set();
    const entering = [];
    for (const t of this.tiles) {
      const inView = t.placed && t.x + t.w > 0 && t.x < width && t.y + t.h > 0 && t.y < height;
      if (inView && !t.inView) entering.push(t);
      else if (inView) shown.add(t.item);
      t.inView = inView;
    }
    this.frame++;
    for (const t of entering) {
      if (shown.has(t.item)) {
        const projects = new Set([...shown].map(KEY));
        let free = null;
        let freeScore = null;
        for (const item of this.items) {
          if (shown.has(item)) continue;
          const score = [projects.has(KEY(item)) ? 0 : 1, -(this.seenAt.get(item) ?? -1)];
          if (!freeScore || score[0] > freeScore[0] || (score[0] === freeScore[0] && score[1] > freeScore[1])) [free, freeScore] = [item, score];
        }
        if (free) this.give(t, free);
      }
      shown.add(t.item);
    }
    for (const item of shown) this.seenAt.set(item, this.frame);

    let featured = null;
    let best = 0;
    const diag = Math.hypot(width, height);
    this.tiles.forEach((t, i) => {
      t.z = i;
      t.rotation = 0;
      t.reveal = 1;
      t.alpha = t.placed ? 1 : 0;
      t.interactive = t.placed;
      if (!t.placed) {
        t.x = -1e5; // parked off screen
        t.priority = 0;
        return;
      }
      t.priority = t.inView ? this.centerScore(t) : 0;
      if (t.inView && t.w * t.h > best) {
        best = t.w * t.h;
        featured = t;
      }
      this.applyTransition(t, Math.min(1, Math.hypot(t.x + t.w / 2 - this.focus.x, t.y + t.h / 2 - this.focus.y) / diag));
    });
    this.featured = featured;
    if (featured) featured.priority = 2;
    if (e.hovered && this.tiles.includes(e.hovered)) e.hovered.priority = 3;
  }

  /** The largest tile on screen carries the title. */
  captionTile() {
    return this.featured ?? super.captionTile();
  }

  /** Scroll down = the field moves up; horizontal scroll moves it across. */
  onWheel({ dx, dy }) {
    const m = this.config.scroll.multiplier;
    this.scrolled.x.push(-dx * m);
    this.scrolled.y.push(-dy * m);
    this.lastInput = this.clock;
  }

  // Drag (mouse or touch): the field follows the pointer in any direction.
  onDrag({ dx, dy }) {
    const m = this.config.dragMultiplier;
    this.pan.x += dx * m;
    this.pan.y += dy * m;
    this.velocity.x = 0;
    this.velocity.y = 0;
    this.lastInput = this.clock;
  }

  onRelease({ vx, vy }) {
    const k = this.config.dragMultiplier * this.config.throw;
    this.velocity.x = vx * k;
    this.velocity.y = vy * k;
  }

  /** Keyboard focus: move the focus onto the nearest tile showing the item. */
  focusItem(item) {
    const t = this.tileForItem(item);
    if (!t) return;
    this.target = { x: t.x + t.w / 2, y: t.y + t.h / 2 };
    this.lastInput = this.clock;
  }
}

const mod = (a, n) => ((a % n) + n) % n;
const cdist = (a, b, L) => {
  const d = Math.abs(a - b) % L;
  return Math.min(d, L - d);
};

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}
