# work-canvas

Immersive WebGL work header for zacharyallott.com. It's a standalone ES module (Three.js and GSAP bundled) that mounts into a `<div>` on a Webflow page and reads its content from the page's **Projects** Collection List, so the Webflow CMS stays the source of truth. The first two images of each project become tiles.

It has four interaction versions showing (proximity, film strip, cards, universe; masonry, fan and rolodex are parked — their code stays in `src/layouts/`, restore them in `src/main.js`). Every load of the page opens a random one — never the one seen last (remembered per browser) — leaving a project view comes back to the next one, and clicking the star in the top-left moves on to the next (hovering it turns it 45°):

| Key | Version | Motion | Figma frame |
| --- | --- | --- | --- |
| `g` | Proximity: an endless field of rows packed edge to edge with an even 12px gap, wrapped both ways; tiles fill their row's height, cropped narrower away from the cursor | Tiles near the cursor (or finger) open up and the rest close down, with nothing overlapping: the rows near the cursor get taller and the tiles near it wider, as a fisheye that trails the cursor while the point under it stays put. The tile under the cursor opens to its whole piece and carries the title (with no cursor, the largest on screen does). The field pans with the cursor: across with it to one side, diagonally toward a corner, still in the middle (no mouse drag). Scrolling pans it too, eased. With no cursor it drifts slowly. On touch a swipe moves it, held at the finger, and a flick carries on. No piece shows twice in a view, and a project's pieces keep apart (a tile coming into view takes one that isn't on screen). Opening a project fades every other tile out before the image moves | — |
| `a` | Filmstrip: two infinite rows meeting along an even 12px gutter — the upper row's tops form a skyline under the top bar, the lower row hangs below it | Cursor steers the drift of both rows: left of centre drifts right, right drifts left, faster toward the edges; the row the cursor is over runs a little faster (`rowBoost`). Scrolling moves both rows along (down = forward), eased; the faster a row moves, the wider its gaps | Frame 46 · `1542:5556` |
| `b` | Deck: a pile of four cards that cycles through the whole collection | Each card comes in turned to 0°, ±11.25° or ±22.5°. Pile trails the cursor with a little lag and fans out (parallax) the further the cursor gets from the centre; the further left or right the cursor, the faster new cards come in (none in the middle); new cards fade in on top only as you scroll, one per 250 px; on touch, one per 140 px of swipe, and a flick carries on dealing after the finger lifts, so a faster swipe brings in more | Frame 48 · `1542:5581` |
| `c` | Masonry: columns drifting upward, each at its own pace | Columns drift on their own and slow on hover; the grid shifts left or right with the cursor; scrolling moves the columns, eased, and the faster a column moves the wider its gaps | Frame 45 · `1542:5489` |
| `d` | Fan: tiles on lines 11.25° apart out from a point below the bottom centre, like spokes, with an open centre — tiles alternating between two circles, an inner and an outer (`rings`); the tile pointing straight up is upright. Tiles vary in size and shape (each cropped taller or wider than the piece) | The whole fan fades in together. Scrolling turns the fan slowly; the faster it turns, the further the tiles move out from the centre, drawing back in step as it slows. It loops: places passing through the hidden lower half take the next piece. Hovering a tile brings it to the front and slides it outward, with its title in the tile's top-left corner | Frame 54 · `1601:6774` |
| `e` | Universe: a field of tiles in four depth layers running past the view in every direction; no piece shows twice in a view | Nearer layers are larger and move faster (parallax). The cursor steers a sideways drift, slowing while a tile is hovered; scrolling pans the field (vertical and horizontal), eased; on touch the field follows the finger. Tiles fade in layer by layer, front to back. Hovering a tile brings it to the front | Frames `1613:69`, `1613:93` |
| `f` | Rolodex: one column of cards down the middle (only pieces that open a project), the front card largest and widest and the rest receding behind it above and below, each showing a band beyond the one in front — five cards on desktop, seven on phones; further ones slide on out of frame (no fades) | It moves card by card and locks in. A scroll or swipe (anywhere on the header) brings the next cards up to the front; how far it scrolls sets how many — one for a normal scroll, two or three for a long one, played faster the longer and quicker the scroll — in one flowing move that eases off as each card passes (friction, not a stop), settling and holding a moment on the last. Scrolling while it moves or holds does nothing (a flick's momentum doesn't carry it on); a scroll that keeps going moves on again every 800 px. The cursor sets a pace too: nothing around the middle, faster the nearer an edge (up to about 2 cards a second, each move playing quicker to keep up) — bottom or right moves on, top or left moves back; a scroll takes over from it. The cards lean slightly toward the cursor, the nearer ones more (parallax). With nothing happening it moves on a card every 3.2 s, holding while a card is hovered. Cards fade in from the front outward. Titles sit on each card's visible band | Frame `1615:231` |

Hovering a case-study tile brings in its project title and ↓ (bottom-left inside the tile; on the fan, top-left, turned with the tile; on turned cards, along the bottom edge; on rolodex cards above the front one, top-left); tiles without a project view show nothing on hover. Clicking a case-study tile opens its project view (Figma frame 50 · `1553:6590`): the tile glides to the top of the page (one partly behind other tiles waits for them to dissolve first, then comes forward and moves), the title, description and services sit bottom-left, and the project's images follow on the right. The scroll stops on the last image; scrolling on (after a short pause) pulls against resistance and fades back to the work, and letting go early settles back. The tagline opens the about section (Figma frame 49 · `1542:5601`) at its own address, `/about`; scrolling on at its bottom pulls back to the work the same way. On touch, tapping a case-study tile shows its title briefly.

## Quick start

```bash
npm install
npm run media      # process originals → public/media + media.json (first run only)
npm run dev        # http://localhost:5173  (?v=a|b|c|d picks a version)
```

`index.html` is a local mock of the Webflow page. A small Vite plugin fills it with the same `.work-item` markup the Projects Collection List renders, built from `public/media/media.json`.

## Project layout

```
src/
  main.js              auto-mount + version registry (window.WorkCanvas.mount)
  core/
    engine.js          renderer, pixel-space camera, loop, resize, visibility, picking, open transition, teardown
    media.js           texture loading/upgrades, <video> pool + concurrency cap
    tile.js            one plane on screen (rect + look → mesh/uniforms, media requests)
    layout.js          base class for versions (enter/leave, caption, focus helpers)
    shaders.js         cover-fit, rounded corners (no warp/distortion)
    input.js           cursor, touch drag, wheel, page scroll, tap
    ui.js              top bar (star = next version), hover caption, about section, fallback grid
    pull.js            scroll-past-the-end pull back to the work (project view + about section)
    about.js           about copy: headline, intro, clients (4 columns of tags), links
    about-peek.js      about: hovering a client's tag shows one of their showcase pieces as a card above the copy
    project.js         project view (DOM page) + end-of-page pull
    seo.js             crawlable project links + JSON-LD
    embed.js           YouTube/Vimeo links → embedded players
    spring.js          eased scroll (critically damped spring)
    motion.js          shared eases (every animation uses these)
    sizing.js          size scale shared by the filmstrip and deck
    data.js            reads .work-item elements (CMS list) from the DOM
    defaults.js        shared defaults (radius, colours, video cap, DPR cap…)
  layouts/
    filmstrip.js       version A   ← config object at the top of each file
    deck.js            version B
    masonry.js         version C
    proximity.js       version G
scripts/
  build-media.mjs      ffmpeg + sharp pipeline
  release.mjs          build + tag for jsDelivr
media/projects.json    filename → label / project URL / per-video trim + crop
public/media/          processed output (served by jsDelivr in production)
dist/work-canvas.js    the bundle Webflow loads (committed on release)
```

## Tuning the feel

Each version has an exported `config` at the top of its file. Shared values (corner radius, DPR cap, texture size cap, image upgrade thresholds) live in `src/core/defaults.js`. Save and the dev server hot-reloads.

The most useful settings:

- **Filmstrip:** `rowBoost` (how much faster the row under the cursor runs), `topInset` (room kept for the top bar), `rowStagger`, `maxSpeed` (px/s at the edges), `deadZone`, `curve` (how quickly speed builds toward the edges), `response` (lag), `idleSpeed` (drift with no cursor), `hoverSlowdown`.
- **Deck:** `follow` (how far the pile leans toward the cursor), `followRates` (lag per position), `depth` (parallax per position), `fan` (spread toward the edges), `scrollStep` / `scrollGap` (scroll per card, fastest pace), `swipe` (touch: `step` px per card, `gap` fastest pace, `decay` how quickly a flick's momentum dies — lower deals more, `backlog`), `interval` (seconds before a card comes in on its own; 0 = off), `moveStep` (cursor travel per extra card; 0 = off), `dealDuration`, `heights` (size scale), `slots` (pile shape), `pauseOnHover`, `hoverToFront`.
- **Fan:** `rings` (the two circles, × `hole`), `portraitRing` / `portraitHole` (phones: how low the fan sits, its circle), `tileWidth`, `sizes`, `shapes` (crop taller/wider), `step` (degrees between tiles), `hole` (open centre), `drop` (how far below the view the centre sits), `hoverOut`, `idleSpeed`, `scroll` (`multiplier`, `omega`, `maxLead`), `spread` (speed → radius), `stagger` / `enterDuration` (entrance).
- **Universe:** `places` / `field` (the sketch's layout), `spacing` / `portraitSpacing` (density, landscape / phones: lower = more tiles and overlap), `layers` (`pace` and `scale` per depth, back → front), `maxSpeed` / `deadZone` / `curve` / `response` (cursor drift), `idle`, `hoverSlowdown`, `scroll`.
- **Proximity:** `gap`, `grow` (how much taller the row at the cursor gets), `rowSpread`, `narrow` (a tile's width away from the cursor, as a share of its piece's), `near` (how far being near the cursor opens a tile; the one under it opens fully), `spreadX` (how far the widening reaches across a row), `fill` (tiles on screen ÷ pieces; below 1 keeps repeats off screen), `apart` (how far a project's pieces keep from each other), `maxRowShare` / `maxTileShare` (caps on the largest row and tile), `response` (focus lag), `settle` (how quickly tiles open), `openDelay` (s on a tile before it opens), `idle` / `idleResponse`, `drift` (panning with the cursor: `x` / `y` = px/s at the edges, `deadZone`, `curve`, `response`, `idle` = px/s with no cursor), `mouseDrag`, `scroll` (`multiplier` = how far a scroll pans), `throw` / `maxThrow` / `inertia` (flicks: share of the swipe's speed, its top speed, how it dies away), `clearFirst` (opening a project: the other tiles fade out first).
- **Rolodex:** `zoom` (landscape size), `portraitPeek` / `portraitShape` (phone spacing), `showing` (cards either side: landscape, portrait), `tempo` (long / quick scrolls play faster), `tileWidth` (front card), `maxHeight`, `frontHeight` / `peek` (how far the cards behind show), `depth` (how quickly they shrink), `centerY`, `slots`, `mode` (`lock` card by card, or `smooth`), `move` (`duration`, `hold`, `ease`; multi-card runs: `stretch` per extra card, `runEase`, `friction` at each card), `caseStudiesOnly`, `gesture` (`from` / `perCard` / `max`: px scrolled in the first `window` s → cards; `gap`, `repeat`; touch `swipe`, `swipeFrom`, `swipePerCard`, `swipeCarry`), `cursorPace` (`max` cards/s at the edges, `deadZone` vertical, `deadZoneX` sideways, `curve`, `response`, `resume` after a scroll), `parallax` (`x`, `y` px the front card leans, `response`), `depthFloor` (how small the furthest cards get), `interval` (seconds per card when idle; 0 = off); smooth mode: `scroll`, `spread`.
- **Speed → spacing** (filmstrip, masonry, fan; rolodex in smooth mode): `spread` in each config, via `src/core/spread.js` — `gain` per px/s (or °/s) above `rest`, capped at `max`, following the speed through a spring. Scroll springs take `maxLead`, which caps both a flick's top speed and how long it runs on after the scroll stops.
- **Masonry:** `autoplaySpeed`, `hoverSlowdown`, `columnSpeeds`, `shift.max` (how far the grid moves with the cursor; it holds its lean when the cursor leaves), `shift.response` (lag), `shift.mode` (`offset` leans, `drift` keeps travelling like the filmstrip).
- **Project view widths** (`src/core/project.js` CSS): the gallery repeats 73.5% / 100% / 51.8% / 73.5% of the column; a piece taller than square never takes the 100% slot (it stays at 73.5%). Phones: everything full width.
- **Project view / about section:** the pull at the end, `PULL_CONFIG` in `src/core/pull.js` (shared by both): `pullDistance` (how far you scroll past the end to go back to the work), `gatePause` (the pause that makes the next scroll a new gesture, which can pull straight away), `holdAtEnd` (how long a scroll that arrives at the end holds there before it carries on into the pull), `lift`, `fadeFrom`, `settle`.
- **All:** `maxVideos`, `captionInset`, `enterDuration` / `leaveDuration` / `stagger` (switching versions: tiles dissolve in, nothing slides). Tiles are never warped, distorted or zoomed on hover.

Motion follows one vocabulary (`src/core/motion.js`): things that travel accelerate hard and settle slowly (`wc-move`), things that answer the cursor start fast (`wc-out`), and opacity changes are short plain dissolves with no drift attached.

## Adding or updating media

1. Drop files into the showcase folder:
   `~/Library/CloudStorage/Dropbox/02 toolkit/02 Portfolio/_Portfolio/2026_SiteCompilation/01_Showcase`
   Name them `Client-Allott-NN.ext` so the label can be derived from the prefix.
2. If it's a new client, add a line to `media/projects.json` (`match` regex → `label` + `href`).
3. Run `npm run media`. It's incremental: unchanged files (same SHA-256) are skipped.
4. Check `http://localhost:5173`, then release (below) and add or update the project in the Webflow CMS: upload the `-lg.webp` (or `-poster.webp` for a video) to Image 1/2, and paste the release's MP4 URL into "Image N video".

The originals are only ever read. Output goes to `public/media/`.

**About-only pieces** (shown when a client's tag is hovered on the about section, never on the homepage): put them loose in the top level of `2026_SiteCompilation` (not in a folder), give the client a `media/projects.json` line whose label contains the client's name (e.g. `^GGR_` → Gogoro), run `npm run media:about` (→ `public/media/about/` + `media/about-work.json`, which the bundle reads) and release.

## Media pipeline

`npm run media` (`scripts/build-media.mjs`, needs `ffmpeg` on PATH):

| Input | Output |
| --- | --- |
| Stills (jpg/png/webp/tif) | `<id>-sm.webp` (480px long edge), `-md` (1280), `-lg` (2048), EXIF-rotated, never upscaled |
| Videos (mp4/mov/webm) | `<id>.mp4` H.264 High, muted, ≤1080px long edge, first 12 s, CRF 24 capped at 3 Mbps, faststart · `<id>.webm` AV1 (SVT-AV1) · `<id>-poster.webp` |

Flags: `--force` rebuilds everything, `--only BOA` rebuilds matching files, `--no-webm` skips AV1, `--src "<folder>"` uses a different source folder.

Per-video overrides live in `media/projects.json → video`: `start`, `duration`, and `crop` (`"w:h:x:y"`). To find letterboxing, run `ffmpeg -i file.mp4 -vf cropdetect -f null -`.

Byte-identical duplicates are skipped and reported. Unreadable files, such as Dropbox online-only placeholders, are reported with `✖` and the script exits non-zero. They're never skipped silently.

`public/media/media.json` records each item's `id, label, href, type, width, height, aspect, poster, sources | images, source, sourceHash`.

## Build and release

```bash
npm run release -- 0.2.0     # sets version, builds dist/, commits, tags v0.2.0 (does not push)
git push && git push origin v0.2.0
```

Tags are immutable on jsDelivr, so every change ships as a new version number.

### jsDelivr URL format

```
https://cdn.jsdelivr.net/gh/<user>/<repo>@<tag>/<path>

https://cdn.jsdelivr.net/gh/zacharyallott/work-canvas@v0.2.0/dist/work-canvas.js
https://cdn.jsdelivr.net/gh/zacharyallott/work-canvas@v0.2.0/public/media/boa-allott-11.mp4
```

`@main` or `@latest` also work but are cached for up to 7 days (purge with `https://purge.jsdelivr.net/gh/zacharyallott/work-canvas@main/dist/work-canvas.js`). Pin a tag in production.

Hosting media from the repo on jsDelivr is fine for this set (about 22 MB). jsDelivr caps individual files and total package size for GitHub repos, so if the library grows a lot, move media to the Webflow CMS or a bucket (R2/S3). Only the `data-*` URLs change. The Webflow CDN and jsDelivr both send `Access-Control-Allow-Origin: *`, which WebGL textures need.

## Webflow setup

### 1. CMS: the Projects collection

Collection **Projects** (URL slug `work`):

| Field | Type | Used by the header |
| --- | --- | --- |
| Project title | Plain text (built-in Name) | hover caption |
| Slug | built-in | – |
| Short description | Plain text | project view, meta description, JSON-LD |
| Services | Plain text | project view, JSON-LD keywords |
| Full case study | Switch | hover caption + ↓, click opens the project view, gets a project page |
| Image 1 | Image | tile 1 (poster when Image 1 video is set) |
| Image 1 video | Link | optional MP4 URL; plays in place of Image 1 |
| Image 2 | Image | tile 2 (poster when Image 2 video is set) |
| Image 2 video | Link | optional MP4 URL; plays in place of Image 2 |
| Image 3–28 (+ video) | Image / Link | the project view's gallery (usually the project's folder; 28 is Webflow's limit — 60 fields per collection) |
| Homepage tiles | Plain text | which Image slots are homepage tiles, e.g. `1, 2, 5, 14` (empty = Image 1 and 2). A gallery piece that should also be a tile is just listed; a tile that isn't in the project's folder goes in a free slot and is listed |

**Video links:** an "Image N video" field takes either an MP4 URL (a muted loop in place of the image) or a **YouTube / Vimeo link** (an embedded player with sound in the project view). For a YouTube/Vimeo link the slot's image is the thumbnail shown with a play button until pressed (optional: without one, YouTube's own thumbnail is used, and Vimeo shows its player straight away). The player only loads when someone presses play. In Image 1/2 the homepage tile shows the image; the player appears in the project view. Add `#autoplay` to the end of the link (e.g. `https://vimeo.com/123456#autoplay`) to have it play **muted and looping with no controls or title** instead, like the MP4 loops: it loads as it scrolls into view, fades in over the thumbnail once it's actually playing, and pauses when scrolled away. YouTube can't hide its title bar through settings any more, so the player is made taller than the video and the title bar and logo fall outside the slot, clipped by its edges. YouTube Shorts links (`youtube.com/shorts/…`) get a vertical 9:16 slot.

Tiles come out in a fresh random order on every load, with neighbours from different projects where possible (`data-shuffle="false"` keeps the list's sort instead). Pieces that don't belong to a project (e.g. the Foam Brewers can films) live in a "Misc" item with no case study: they show on the homepage without a caption and don't open anything. The CMS can't host MP4s, so video URLs point at a tagged release on jsDelivr (or any bucket). Run videos through `npm run media` first.

### 2. Markup (on the **Home** page, `/`)

```html
<section class="work-header">                       <!-- font: Cassette 500 -->
  <!-- Code embed: crawlable text behind the canvas (class wc-seo = visually hidden). The about section is built from it. -->
  <div class="wc-seo">
    <h1>Zachary Allott — design &amp; art direction</h1>
    <div data-work-about>
      <p data-about-headline>{headline}</p>      <!-- large line with the star -->
      <p data-about-intro>{intro}</p>            <!-- short paragraph beside the clients -->
      <ul><li>{client}</li>…</ul>               <!-- clients, in order; laid out into 4 columns under "Select clients".
                                                   Hovering one shows a project of theirs whose title contains the name
                                                   (other names: CLIENT_WORK in src/core/about.js) -->
      <nav><a href="mailto:…">email</a> …</nav>
      <p data-about-copyright>© 2026 Zachary Allott</p>
    </div>
  </div>

  <div id="work-canvas" class="work-canvas" data-layout="a"></div>

  <!-- Collection List bound to Projects. Wrapper: class work-list (display:none) + attribute data-work-list -->
  <div class="work-list w-dyn-list" data-work-list>
    <div class="w-dyn-items"><div class="w-dyn-item">
      <div class="work-item">
        <div class="work-title">{Project title}</div>
        <div class="work-description">{Short description}</div>
        <div class="work-services">{Services}</div>
        <div class="work-case-study">Full case study</div>   <!-- visibility bound to Full case study -->
        <img class="work-image-1" src="{Image 1}" srcset="…">
        <div class="work-video-1">{Image 1 video}</div>
        <img class="work-image-2" src="{Image 2}" srcset="…">
        <div class="work-video-2">{Image 2 video}</div>
        <div class="work-slug">{Slug}</div>
        <img class="work-image-3"> <div class="work-video-3"></div> … up to 13
      </div>
    </div></div>
  </div>
</section>
```

- `#work-canvas` needs a height. The class sets `100vh`. The bundle sizes itself to the element, not the window.
- Keep `.work-list` at `display: none`, which also stops the hidden `<img>`s from downloading. The bundle only reads their `src`/`srcset` and uses Webflow's responsive variants as texture levels.
- Empty bindings (Webflow adds `w-dyn-bind-empty`) are skipped. A project with only Image 1 gives one tile.
- For more than 100 projects, add more lists (each with offset/limit). The bundle collects every `.work-item` on the page in document order.
- The older data-attribute formats (`data-image-1`, … or `data-src`, …) still work if you ever need a static list.

Optional mount attributes: `data-project-base="/work/"`, `data-home-path="/"`, `data-about-path="/about"`, `data-layout="a|b|d|e"`, `data-switcher="false"` (the star only returns home instead of switching versions), `data-rotate="random|next|false"` (random version on every load — the default; the next in order; or always `data-layout`), `data-shuffle="false"` (keep the CMS order instead of a fresh random order on every load), `data-max-videos="4"`, `data-per-project="2"`, `data-items=".my-selector"`, `data-tagline="…"`, `data-tagline-href="#work"`, `data-media-base="…"` (base for relative URLs).

### 3. Project pages (the Projects template, `/work/<slug>`)

Every case study also has its own page, so each project can be found and shared on its own. The template holds the same mount plus that project's data, bound to the current item:

```html
<section class="work-header">
  <div id="work-canvas" class="work-canvas" data-project-page="true"></div>
  <div class="wc-seo">                                   <!-- visually hidden, in the HTML for search engines -->
    <div class="work-item">
      <h1 class="work-title">{Project title}</h1>
      <p class="work-description">{Short description}</p>
      <p class="work-services">{Services}</p>
      <div class="work-media">                           <!-- display:none: Slug, case-study marker, Image 1–28, videos -->
        …
      </div>
    </div>
  </div>
</section>
```

On a project page the project view opens straight away; closing it (star, Esc, the pull at the end) goes to `/`. Clicking a project on the homepage opens it in place and changes the address to `/work/<slug>` with the project's title, so Back returns to the work and the address can be shared. Pieces without a case study have template pages too; those redirect to `/`.

Set in the Designer (the API can't bind these): template **Page settings → SEO title** `{Project title} — zachary allott`, **Meta description** `{Short description}`, **Open Graph image** `{Image 1}`.

### 4. About page (`/about`)

A copy of Home (same header, same Collection List) with its own SEO title, description, `AboutPage` JSON-LD and an h1 of "About Zachary Allott" in the `wc-seo` embed. Loading `/about` opens the header straight into the about section; closing it shows the work and moves the address to `/`. On the homepage the tagline links to `/about` and opening it moves the address there, so Back closes it. Keep the about copy in the two embeds (Home and About) in sync.

### 5. SEO

- Homepage HTML: the `wc-seo` embed (h1, about headline + intro, clients, links). JSON-LD `Person` + `WebSite` in the Home page settings.
- The bundle adds a visually hidden list of links to every case-study page (tabbing to one shows its caption on the canvas; Enter opens it) and JSON-LD: an `ItemList` of the case studies on the homepage, a `CreativeWork` on each project page.
- Old `/projects/<slug>` pages are retired: add 301 redirects to `/work/<slug>` (case studies) or `/` (the rest), and `/info` → `/about`, in Site settings → Publishing.

### 6. Embed code

Page settings → Custom code → Before `</body>` tag, on Home, About and the Projects template:

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/zacharyallott/work-canvas@<cdn commit hash>/dist/work-canvas.js"></script>
```

When you release, point all three at the URLs the release script prints — the script and `data-media-base` on each `#work-canvas` both use the `cdn` branch commit's **full hash**. jsDelivr serves a GitHub repo only up to 50 MB per version and this repo is larger (files under a version get refused: "Package size exceeded"), so each release also commits just what the site loads — the bundle, the 480 / 1280 px image copies and the about-only pieces, ~12 MB — to the `cdn` branch (`scripts/publish-cdn.mjs`). Push it with the tag: `git push origin cdn`.

## Behaviour notes

- **Loading:** the header fades in once most thumbnails are on the GPU. If WebGL isn't available, a static poster grid shows instead. Aspect ratios are read from each image's header bytes, so layout doesn't wait for full downloads.
- **Image sizes:** Webflow keeps CMS images at full size only, so `media/webflow-assets.json` (built by `npm run media:map`, which the release runs) matches each one by content to the pipeline's own copies. Tiles load the 480 px copy first and the 1280 px one when shown large, never the full-size file (textures stop at 1280 px); the project view gets all three as a `srcset`, so phones load the 1280 px copy. CMS images added since the last release keep the full-size file until the next one (pass their URLs to `npm run media:map` if they aren't published yet).
- **Video:** every MP4 from this repo has an AV1 WebM beside it (about 40% smaller). It's used only where AV1 decodes in hardware (`navigator.mediaCapabilities` → `powerEfficient`); everywhere else plays the MP4.
- **Images:** the smallest variant loads first, then larger ones when a tile is drawn large or hovered. Anything bigger than `maxTextureEdge` (1280px, 1024px on mobile) is downscaled before it reaches the GPU, so large CMS uploads are safe. Big textures not used for 8 s are released.
- **Video:** a poster first. The `<video>` loads only when its tile is on screen, and only the top-N by priority play (hovered, then nearest the centre). Off-screen videos pause. On touch devices and with `prefers-reduced-motion`, only the tile nearest the centre plays.
- **Scrolling:** the wheel / trackpad over the header drives the layouts (the page is just the header, so nothing else scrolls; `data-wheel="page"` hands vertical wheel back to the page). Filmstrip and masonry follow scroll through a critically damped spring (`src/core/spring.js`, `scroll.omega` / `scroll.multiplier` in each config) so each scroll eases in and out; in masonry each column moves at its own pace (`columnSpeeds`, for the drift too) through its own spring, so the columns pull apart and settle one after another; the deck deals a card per `scrollStep` px, no faster than one per `scrollGap` s. On touch a swipe in any direction does the same (the canvas has `touch-action: none`). Pinch-zoom is left alone.
- **Responsive:** the header fills the visible screen (`100svh`, so phone browser toolbars don't cover the bottom row). Touch devices (no hover) get tap/drag instead of cursor steering; a narrow desktop window keeps the cursor. Phones: filmstrip tiles up to full width, bigger deck cards, masonry ~2 columns, the about section stacks clients two per row and scrolls if a short (landscape) screen can't fit it, the project view is one column. The project view's info column and gap shrink between phone and desktop.
- **Reduced motion:** no idle drift or stacking, no staggers, and transitions become fades. Cursor-driven motion still works.
- **Pausing:** rendering stops when the header scrolls out of view or the tab is hidden. `destroy()` releases everything (GL context, textures, videos, listeners).
- **Click:** a case-study tile opens its project view (tile glides into place); other tiles do nothing.
- **Performance:** DPR is capped at 2, textures upload at most two per frame, and one shared geometry is used. The bundle is about 186 KB gzipped (Three.js is most of it).

## Manual API

```js
const { mount } = await import('https://cdn.jsdelivr.net/gh/zacharyallott/work-canvas@v0.1.0/dist/work-canvas.js');
const wc = await mount(document.querySelector('#work-canvas'), { layout: 'b', config: { b: { autoplay: 5 } } });
wc.setLayout('c');
wc.destroy();
```
