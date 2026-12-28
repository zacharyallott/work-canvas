import { Layout } from '../core/layout.js';
import { ARTBOARD } from '../core/defaults.js';
import { Spring } from '../core/spring.js';
import { placeApart } from '../core/arrange.js';

/**
 * Version G — Proximity
 *
 * An endless field of rows, packed edge to edge with an even gap and wrapped both ways. Tiles near the cursor (on
 * touch, the finger) open up and the ones further away close down, and nothing ever overlaps: the rows near the
 * cursor get taller and the rest give up the room, and inside each row the tiles near the cursor get wider while
 * the rest narrow (cropped, cover-fit). Every tile fills its row's height, so the field has no holes. Both work as
 * a fisheye whose focus trails the cursor, while the field is held at the cursor itself: the point under it stays
 * put and everything around it grows or shrinks, so a still cursor always stays on the same tile.
 *
 * Hover: the tile under the cursor opens the rest of the way, to its whole piece, and carries the title. The gaps
 * count as part of the tiles either side, so crossing the field goes straight from one tile to the next. With no
 * cursor on it (idle, touch) the largest tile on screen carries the title.
 *
 * Motion: the field pans with the cursor, still in the middle and quicker toward the edges: across with the cursor to
 * one side, diagonally with it toward a corner (never straight up or down). There's no mouse drag. Scrolling pans it
 * too (vertical scroll up and down, horizontal across), eased through springs like the other versions. With no cursor
 * over the header it drifts slowly by itself. On touch, where there's no cursor, a swipe moves it, with what was
 * touched staying under the finger, and a flick carries on.
 *
 * No piece shows twice in a view: a tile coming into view whose piece is already on screen takes the piece that's
 * been off screen longest (as the universe does). The size of the field is set from the size of the collection, so
 * the view holds fewer tiles than there are pieces. Pieces from the same project start as far apart as they can be
 * (arrange.js).
 */
export const config = {
  gap: 12, // px between tiles, across and down (as in the film strip)
  grow: 0.5, // how much taller the row at the focus gets than a resting row (× its height)
  rowSpread: 0.9, // rows either side of the focus that share the growth
  narrow: 0.62, // a tile's width far from the focus, as a share of its piece's full width at that height
  near: 0.55, // how far being near the focus opens a tile's width (0 = stays narrow, 1 = its whole piece); the tile under the cursor opens the rest
  spreadX: 1.7, // how far the widening reaches across a row (× a resting row's height)
  fill: 0.8, // tiles on screen ÷ pieces in the collection, roughly (below 1 keeps repeats off screen)
  apart: 4, // pieces from the same project keep this far apart where they can (× a resting row's height)
  maxRowShare: 0.45, // the row at the focus is never taller than this share of the view
  maxTileShare: 0.8, // nor its widest tile wider than this share of the view
  minAspect: 0.6, // taller than this gets cropped
  maxAspect: 1.9, // wider than this gets cropped

  // Both ease in as well as out (see `lead` and `kLead`), so nothing starts with a jolt.
  response: 2.8, // how quickly the focus follows the cursor (higher = less lag)
  settle: 4.6, // how quickly tile widths follow the focus, and the tile under the cursor opens
  openDelay: 0.1, // s the cursor is on a tile before it starts to open (its title shows right away)
  idle: { x: 0.3, y: 0.28, periodX: 5.2, periodY: 3.7 }, // drift with no cursor: reach (× the view) and s per swing
  idleAfter: 2.5, // s without a cursor or touch before the drift starts
  idleResponse: 0.6, // how quickly the focus joins the drift (as `response`; low, so it eases away from where the cursor left it)

  // Pan with the cursor: px/s at the edges, still within `deadZone` of the middle (fraction of the half-view), `curve`
  // above 1 = gentler near the middle, `response` = how quickly the speed follows the cursor. Up / down never goes
  // faster than across, so it runs across or diagonally. `idle`: px/s with no cursor over the header.
  mouseDrag: false, // engine.js: a mouse press doesn't drag the field
  drift: { x: 80, y: 55, deadZone: 0.15, curve: 1.6, response: 2, idle: { x: -16, y: -6 } },

  // Scroll: wheel / trackpad pans the field, eased by a spring per axis (see spring.js).
  scroll: { multiplier: 0.26, omega: 4.5, maxLead: 100 },
  // Swipe (touch) moves the field with the finger; a flick carries on, starting at this share of its speed,
  // up to `maxThrow` px/s (so a hard swipe doesn't send the field flying).
  throw: 0.42,
  maxThrow: 850,
  inertia: 0.93, // momentum kept per 1/60 s

  hover: { zoom: 0, speed: 7, expand: 0 }, // tiles already open up near the cursor
  maxVideos: 4,

  clearFirst: true, // opening a project: every other tile fades out before the one clicked moves (engine.openProject)

  easing: 'none',
  stagger: 0.6,
  enterDuration: 1.0,
  leaveDuration: 0.25,
  captionInset: [20, 12],
};

const KEY = (item) => item.slug || item.title;
const ROW_SHIFT = 0.37; // each row starts this share of its length further along than the one above

export default class Proximity extends Layout {
  static defaults = config;
  static label = 'Proximity';

  constructor(engine, cfg) {
    super(engine, cfg);
    this.pan = { x: 0, y: 0 };
    this.velocity = { x: 0, y: 0 }; // px/s on screen, from throws
    this.drift = { x: 0, y: 0 }; // px/s on screen, from where the cursor is (see driftFor)
    const spring = () => new Spring(cfg.scroll.omega, { maxLead: cfg.scroll.maxLead });
    this.scrolled = { x: spring(), y: spring() };
    this.focus = null;
    this.lead = null; // runs ahead of the focus, toward the target: following it eases the focus in
    this.target = null;
    this.opened = null; // the tile opening: the active one, `openDelay` later
    this.waited = 0;
    this.clock = 0;
    this.lastInput = -Infinity;
    this.rows = []; // { tiles, rest, length, mag }: resting widths (fixed per place), their sum, and the magnification at the focus
    this.magY = 1; // the same down the field
    this.grab = null; // while swiping: { tile, u, v }, the tile held and the point in it (0..1)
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
      // Every piece gets a place (then copies fill the rest), each project's pieces as far apart as they can be.
      const tw = this.rowH * c.narrow * aspect + c.gap;
      const slots = Array.from({ length: rows * perRow }, (_, i) => {
        const y = Math.floor(i / perRow);
        return { x: ((i % perRow) + y * perRow * ROW_SHIFT) * tw, y: y * this.rowH };
      });
      const pick = placeApart(slots, this.items, KEY, { x: perRow * tw, y: rows * this.rowH }, Math.hypot(W, H));
      this.makeTiles(pick.map((i) => this.items[i]));
    }
    // Resting widths belong to the places, not the pieces in them: a tile taking another piece (see update) then
    // changes size at the edge of the view without moving the rest of its row.
    this.rows = Array.from({ length: rows }, (_, y) => {
      const tiles = this.tiles.slice(y * perRow, (y + 1) * perRow);
      const rest = tiles.map((t) => this.rowH * c.narrow * this.aspect(t.item) + c.gap);
      return { tiles, rest, length: rest.reduce((a, b) => a + b, 0), mag: 1 };
    });
    this.grab = null;
    this.opened = null;
    this.tiles.forEach((t) => {
      t.k = t.kLead = c.narrow;
      t.inView = false;
    });
    if (!this.focus) this.focus = { x: W / 2, y: H / 2 };
    this.focus.x = Math.min(W, this.focus.x);
    this.focus.y = Math.min(H, this.focus.y);
    this.lead = { ...this.focus };
    this.place(1);
  }

  aspect(item) {
    const c = this.config;
    return Math.min(c.maxAspect, Math.max(c.minAspect, item.aspect || 1.5));
  }

  /**
   * Lays one axis out from the focus: `sizes` are the grown lengths, `rest` the resting ones (whose sum is the
   * wrap length), `offset` the pan. The point under the focus in the resting layout stays under the focus; each
   * entry is placed at most once, out to `lo`/`hi`. Returns each entry's start (null when it isn't placed) and
   * `mag`, how many px the field moves on screen per px of pan (the magnification of the entry at the focus).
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
    return { pos, mag: sizes[a] / rest[a] };
  }

  /** Rows down the field, then tiles across each row, both as a fisheye around the focus. `ease`: how far the tile
   *  widths move toward where they're heading (0 = as they are, 1 = there). */
  place(ease) {
    const c = this.config;
    const { width: W, height: H } = this.vp;
    const { x: ox, y: oy } = this.pan;
    const R = this.rows.length;
    const rh0 = this.rowH;
    const LH = R * rh0;
    const v = mod(this.focus.y - oy, LH);
    const restH = new Array(R).fill(rh0);
    const heights = restH.map((_, y) => {
      const d = cdist((y + 0.5) * rh0, v, LH) / rh0;
      return rh0 * (1 + c.grow * Math.exp(-(d * d) / (2 * c.rowSpread * c.rowSpread)));
    });
    const { pos: tops, mag } = this.strip(heights, restH, oy, this.focus.y, -rh0 * (1 + c.grow), H + rh0 * (1 + c.grow));
    this.magY = mag;
    const spread = rh0 * c.spreadX;

    this.rows.forEach((row, y) => {
      const top = tops[y];
      if (top == null) {
        row.tiles.forEach((t) => (t.placed = false));
        return;
      }
      const rh = heights[y] - c.gap;
      const { rest, length: L } = row;
      const offset = ox + y * L * ROW_SHIFT; // rows start at different places so the gaps don't line up
      const u = mod(this.focus.x - offset, L);
      let at = 0;
      const sizes = row.tiles.map((t, q) => {
        const centre = at + rest[q] / 2;
        at += rest[q];
        const d = cdist(centre, u, L);
        const open = t === this.opened ? 1 : c.near * Math.exp(-(d * d) / (2 * spread * spread));
        t.kLead += (c.narrow + (1 - c.narrow) * open - t.kLead) * ease;
        t.k += (t.kLead - t.k) * ease;
        return rh * t.k * this.aspect(t.item) + c.gap;
      });
      const across = this.strip(sizes, rest, offset, this.focus.x, -W * 0.2, W * 1.2);
      row.mag = across.mag;
      row.tiles.forEach((t, q) => {
        const x = across.pos[q];
        t.placed = x != null;
        if (!t.placed) return;
        t.x = x + c.gap / 2;
        t.y = top + c.gap / 2;
        t.w = sizes[q] - c.gap;
        t.h = rh;
      });
    });
  }

  /** The point of the field at (x, y): its tile and where in it (0..1). A gap belongs to the tiles either side; the
   *  tile already open keeps a little more of it, so a cursor resting right between two doesn't flicker. */
  pointAt(x, y) {
    const g = this.config.gap / 2;
    const over = (t, m) => t.placed && x >= t.x - m && x < t.x + t.w + m && y >= t.y - m && y < t.y + t.h + m;
    const tile = this.active && over(this.active, g + 1.5) ? this.active : this.tiles.find((t) => over(t, g));
    return tile ? { tile, u: (x - tile.x) / tile.w, v: (y - tile.y) / tile.h } : null;
  }

  /** Pans so a point of the field (see pointAt) sits at (x, y), wherever the fisheye has just moved it. */
  hold({ tile, u, v }, x, y) {
    const row = this.rows.find((r) => r.tiles.includes(tile));
    for (let i = 0; i < 5 && tile.placed; i++) {
      const dx = x - (tile.x + tile.w * u);
      const dy = y - (tile.y + tile.h * v);
      if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
      this.pan.x += dx / row.mag;
      this.pan.y += dy / this.magY;
      this.place(0);
    }
  }

  /** How fast the field should pan (px/s on screen) with the cursor at `p` (null = none): cursor right → it moves left. */
  driftFor(p) {
    const c = this.config.drift;
    if (!p) return this.reduced ? { x: 0, y: 0 } : c.idle;
    const pull = (at, size) => {
      const n = Math.max(-1, Math.min(1, (at / size) * 2 - 1));
      return -Math.sign(n) * Math.pow(Math.max(0, (Math.abs(n) - c.deadZone) / (1 - c.deadZone)), c.curve);
    };
    const x = pull(p.x, this.vp.width) * c.x;
    const y = pull(p.y, this.vp.height) * c.y;
    return { x, y: Math.sign(y) * Math.min(Math.abs(y), Math.abs(x)) };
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
    if (e.openTile) return; // a project is opening: the field stays as it was while it fades
    this.clock += dt;

    const p = e.input?.pointer;
    const dragging = e.input?.pressed?.dragging;
    if (!dragging) this.grab = null;
    // The tile under the cursor (the one held while swiping; with the keyboard, the focused piece's) opens fully.
    const hovered = e.hovered && this.tiles.includes(e.hovered) ? e.hovered : null;
    this.active = this.grab?.tile ?? hovered ?? (e.focusedItem ? this.tiles.find((t) => t.inView && t.item === e.focusedItem) : null) ?? null;
    this.waited = this.active === this.wasActive ? this.waited + dt : 0;
    this.wasActive = this.active;
    if (this.waited >= c.openDelay) this.opened = this.active;

    let response = c.response;
    const pointing = p?.inside && (!e.touch || dragging);
    if (pointing) {
      this.target = { x: p.x, y: p.y };
      this.lastInput = this.clock;
    } else if (this.clock - this.lastInput > c.idleAfter && !this.reduced) {
      const i = c.idle;
      response = c.idleResponse;
      this.target = { x: width / 2 + Math.sin(this.clock / i.periodX) * width * i.x, y: height / 2 + Math.sin(this.clock / i.periodY) * height * i.y };
    }
    if (this.target) {
      const r = 1 - Math.exp(-dt * response);
      for (const axis of ['x', 'y']) {
        this.lead[axis] += (this.target[axis] - this.lead[axis]) * r;
        this.focus[axis] += (this.lead[axis] - this.focus[axis]) * r;
      }
    }

    // The point of the field that stays put as the fisheye moves over it: the one grabbed, the one under the cursor,
    // or with neither the one at the focus. The pan, scrolling and flicks carry it along.
    const at = pointing || this.grab ? { x: p.x, y: p.y } : { ...this.focus };
    const point = this.grab ?? this.pointAt(at.x, at.y);
    // Still while a finger holds the field, or the keyboard is on a piece.
    const drift = dragging || (e.focusedItem && !pointing) ? { x: 0, y: 0 } : this.driftFor(pointing ? p : null);
    const follow = 1 - Math.exp(-dt * c.drift.response);
    for (const axis of ['x', 'y']) {
      this.drift[axis] = dragging ? 0 : this.drift[axis] + (drift[axis] - this.drift[axis]) * follow;
      at[axis] += this.drift[axis] * dt;
      const spring = this.scrolled[axis];
      const from = spring.x;
      at[axis] += spring.update(dt) - from;
      if (!dragging) at[axis] += this.velocity[axis] * dt;
      this.velocity[axis] *= Math.pow(c.inertia, dt * 60);
    }
    this.place(1 - Math.exp(-dt * c.settle));
    if (point) this.hold(point, at.x, at.y);

    // Which tiles are in view, and which pieces are already on screen. A tile coming into view whose piece is already
    // showing, or right by another from its project, takes one that isn't: furthest from its own project's others,
    // then off screen longest. Its size changes with it, so the field is laid out again before it's drawn.
    this.frame++;
    let shown;
    for (let pass = 0, swapped = true; swapped && pass < 3; pass++) {
      swapped = false;
      shown = new Set();
      const entering = [];
      const on = []; // the tiles in view whose pieces are settled
      for (const t of this.tiles) {
        const inView = t.placed && t.x + t.w > 0 && t.x < width && t.y + t.h > 0 && t.y < height;
        if (inView && !t.inView) entering.push(t);
        else if (inView) {
          shown.add(t.item);
          on.push(t);
        }
        t.inView = inView;
      }
      const enough = this.rowH * c.apart;
      for (const t of entering) {
        // How far `item` would be here from the nearest piece of its project on screen (up to `enough`).
        const room = (item) => on.reduce((d, o) => (KEY(o.item) === KEY(item) ? Math.min(d, Math.hypot(o.x + o.w / 2 - t.x - t.w / 2, o.y + o.h / 2 - t.y - t.h / 2)) : d), enough);
        const twice = shown.has(t.item);
        const has = room(t.item);
        if (twice || has < enough) {
          let free = null;
          let freeScore = null;
          for (const item of this.items) {
            if (shown.has(item)) continue;
            const score = [room(item), -(this.seenAt.get(item) ?? -1)];
            if (!freeScore || score[0] > freeScore[0] || (score[0] === freeScore[0] && score[1] > freeScore[1])) [free, freeScore] = [item, score];
          }
          if (free && (twice || freeScore[0] > has)) {
            this.give(t, free);
            swapped = true;
          }
        }
        shown.add(t.item);
        on.push(t);
      }
      if (swapped) this.place(0);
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

  /** The tile under the cursor carries the title (the one held, while swiping); without one, the largest on screen. */
  captionTile() {
    return this.active ?? this.featured;
  }

  /** The tile under a point, gaps included (see pointAt), so the hover never drops out between two tiles. */
  pick(x, y) {
    const tile = this.pointAt(x, y)?.tile;
    return tile?.alpha > 0.5 ? { tile } : null;
  }

  /** Scroll down = the field moves up; horizontal scroll moves it across. */
  onWheel({ dx, dy }) {
    const m = this.config.scroll.multiplier;
    this.scrolled.x.push(-dx * m);
    this.scrolled.y.push(-dy * m);
    this.lastInput = this.clock;
  }

  // Swipe (touch; see `mouseDrag`): takes hold of the field at the finger; update() keeps that point under it. The focus goes
  // along, so letting go doesn't leave it catching up.
  onDrag({ dx, dy, x, y }) {
    this.grab ??= this.pointAt(x - dx, y - dy);
    for (const o of [this.focus, this.lead]) {
      o.x += dx;
      o.y += dy;
    }
    this.velocity.x = 0;
    this.velocity.y = 0;
    this.lastInput = this.clock;
  }

  onRelease({ vx, vy }) {
    const { throw: share, maxThrow } = this.config;
    const k = Math.min(share, maxThrow / Math.max(1, Math.hypot(vx, vy)));
    this.velocity.x = vx * k;
    this.velocity.y = vy * k;
  }

  /** Keyboard focus: the focus moves onto the tile showing the item (the one nearest the middle takes it if none is). */
  focusItem(item) {
    const { width, height } = this.vp;
    let t = this.tiles.find((o) => o.inView && o.item === item);
    if (!t) {
      t = this.pointAt(width / 2, height / 2)?.tile;
      if (!t) return;
      this.give(t, item);
    }
    this.target = { x: t.x + t.w / 2, y: t.y + t.h / 2 };
    this.lastInput = this.clock;
  }
}

const mod = (a, n) => ((a % n) + n) % n;
const cdist = (a, b, L) => {
  const d = Math.abs(a - b) % L;
  return Math.min(d, L - d);
};
