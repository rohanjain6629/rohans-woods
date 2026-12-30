# CLAUDE.md: Rohan's Woods (personal website)

This file tells Claude Code how to build and work on this repo. Read it fully before doing anything.

## What we're building

A personal website that is one continuous, scroll-driven **3D first-person run through a stylized forest**.

- The visitor *is* a bear. Two front paws are visible at the bottom of the screen, swinging as the bear runs, like the hands in Firewatch's first-person view.
- Scrolling moves the camera along a trail through the forest. Faster scrolling means a faster run (bigger paw swings, more head bob, a slight FOV kick for a sense of speed).
- The run starts at a **welcome sign** (trailhead), passes **checkpoints** where it slows and shows an achievement, and ends inside a **fire lookout tower** that holds the contact links.
- A **paper trail map** shows progress and lets visitors jump to any stop.

**Art is the top priority.** If you have to choose between a feature and making the forest look better, choose the forest.

## Stack

| Thing | Choice |
|---|---|
| Build tool | Vite, vanilla JavaScript (ES modules), no framework |
| 3D | Three.js |
| Scroll | None: the page doesn't scroll; `scroll/movement.js` reads wheel, touch and keys directly (GSAP is still installed but unused) |
| Post-processing | `EffectComposer` from `three/addons` (film grain + vignette pass, switchable in `?debug`) |
| Dev tuning | lil-gui (dev only, shown with `?debug` in the URL) |
| Screenshots | Playwright (dev only, runs hidden on the real GPU): `npm run screenshots -- docs/screenshots/<name>` with the dev server running |
| Fonts | `@fontsource/alfa-slab-one` (signs, card titles), `@fontsource/inter` (body text) |
| Hosting | Vercel, auto-deployed from the GitHub repo |

`three/addons` and Playwright (dev) are approved. Ask Rohan before adding any other dependency. Lenis (smooth scrolling) is a likely future candidate; don't add it without asking.

## Commands

```bash
npm install        # install dependencies
npm run dev        # local dev server (http://localhost:5173)
npm run build      # production build to dist/
npm run preview    # serve the production build locally
npm run screenshots -- docs/screenshots/phase3   # hidden Chromium on the real GPU: 9 stills along the trail + fps + draw calls (WOODS_HEADED=1 shows the window)
node scripts/peek.mjs out.png <u> x y z lookX lookY lookZ   # a still from a free camera (dev server running)
node scripts/gaitprobe.mjs                       # real wheel input: metres per notch, time to stop, top speed, flick, stride smoothness
node scripts/stride.mjs out.png                  # contact sheet of the paws through one stride (WOODS_BEAR='{...}' to try values)
```

## Repo structure

```
rohans-woods/
├── CLAUDE.md
├── README.md
├── index.html                 # canvas + scroll spacer + UI overlay containers
├── package.json
├── vite.config.js
├── public/
│   ├── favicon.svg
│   ├── rohan.jpg              # Rohan's headshot (cropped), on the trailhead board, welcome card and logbook
│   ├── resume.pdf             # Rohan's Fall 2026 résumé without his phone number, linked from the lookout's poster
│   └── robots.txt
├── docs/
│   ├── references/            # Rohan's reference images, gitignored (copyrighted, inspiration only)
│   └── screenshots/           # per-phase stills taken by scripts/screenshots.mjs (committed)
├── scripts/
│   └── screenshots.mjs        # Playwright: stills at fixed trail positions, fps and draw-call report
└── src/
    ├── main.js                # entry: sets up renderer, scene, loop; wires modules together
    ├── config.js              # ALL tunable numbers: palettes, fog, speeds, counts, quality tiers
    ├── content/
    │   └── stops.js           # stop data (titles, blurbs, links, trail position). The only place content lives.
    ├── scene/
    │   ├── renderer.js        # WebGLRenderer, resize handling, pixel-ratio cap
    │   ├── sky.js             # gradient sky dome + sun disc
    │   ├── terrain.js         # ground, rolling hills, trail ribbon mesh, distant ridgeline
    │   ├── palette.js         # palette definitions + lerp helpers
    │   ├── timeOfDay.js       # dawn → midday → dusk along the route: sky, fog, light and grass tint
    │   ├── zones.js           # forest-zone weights along the trail (pines / aspens / thinning / meadow)
    │   ├── textures.js        # procedural grain CanvasTexture + the shared flat-shaded material
    │   ├── meadow.js          # meadow clearing shape, lookout hill, swaying meadow grass + flower patches
    │   ├── undergrowth.js     # instanced rocks, boulders, fallen logs, stumps, dead snags
    │   ├── assets.js          # loads public/models/woods.glb; woodsMaterial / woodsParts for instancing it
    │   ├── chunks.js          # tiled instancing + culling past the fog's reach
    │   ├── grass.js           # the grass field: curved blades, root-to-tip ramp, patch tints, rolling gusts
    │   ├── foliage.js         # wildflowers; model ferns, bushes, saplings, grass clumps, dry branches (code ferns/shrubs on low)
    │   ├── postfx.js          # EffectComposer: film grain + vignette
    │   ├── lightShafts.js     # god-ray planes
    │   ├── particles.js       # drifting leaves, dust motes
    │   ├── mist.js            # low camera-facing mist banks between the trees, thickest at dawn and dusk
    │   ├── water.js           # the lake and river's flowing, painterly shader (flow coords, foam, stone wakes)
    │   ├── waterfall.js       # the stepped falls at the river's source: pools, sheets, churn, rocks, spray
    │   ├── salmon.js          # the salmon run: swimmers, leapers, and the bear fishing at the falls
    │   ├── trees/
    │   │   ├── pine.js        # pine geometry builder
    │   │   ├── aspen.js       # aspen geometry builder
    │   │   └── scatter.js     # instanced placement along the trail, keeps the trail clear
    │   └── props/
    │       ├── welcomeSign.js     # the trailhead board: the welcome, plus a notice with Rohan's photo and facts
    │       ├── checkpoint.js  # trail-marker board used at each stop; lays out and builds every stop's prop
    │       ├── lookout.js     # fire lookout tower (stilts, stair, cab, interior) + the climb path into it
    │       ├── poster.js      # CanvasTexture posters for the lookout's links
    │       ├── bearModel.js   # a whole low-poly bear with four jointed legs (background bears, the tree stop)
    │       ├── sasquatch.js       # our own Sasquatch, peeking from a pine; seen only through the lookout's binoculars
    │       ├── treeStop.js    # the special checkpoint: a bear has chased a squirrel up a pine
    │       └── squirrel.js    # faceted-blob helpers for small creatures
    │   ├── bears.js           # background bears walking their own loops beside the trail
    ├── camera/
    │   ├── trailPath.js       # the trail as a CatmullRomCurve3
    │   ├── route.js           # the whole journey: the trail (u 0..1) plus the climb into the lookout (u 1..max)
    │   ├── stopEasing.js      # what the nearest stop wants: which stop, how far past it, how much to look at its prop
    │   └── cameraRig.js       # follows the route: look-ahead, head bob, roll on curves, FOV kick, looking around in the cab
    ├── bear/
    │   ├── paws.js            # paw meshes built from primitives, parented to the camera
    │   └── gait.js            # forward-kinematics run cycle driven by speed (see "Bear animation")
    ├── scroll/
    │   └── movement.js        # the gas-pedal run: wheel / touch / keys push the bear, it glides to a stop, brakes into stops
    ├── audio/
    │   └── ambience.js        # synthesized forest sound: wind, birds, crickets at dusk, rustle, footfalls
    ├── ui/
    │   ├── stopCard.js        # paper card shown at stops (HTML overlay)
    │   ├── trailMap.js        # paper map: progress marker + a jump button per stop
    │   ├── logbook.js         # the ranger's logbook: the whole journey on one page, a "go there" per stop, the links
    │   ├── lookoutLinks.js    # real HTML links laid over the lookout's posters
    │   ├── stepper.js         # previous / next stop buttons (reduced motion only)
    │   ├── soundToggle.js     # the sound on / off button (off by default)
    │   └── styles.css
    └── utils/
        ├── quality.js         # device-tier detection (high / medium / low) + the reduced-motion check
        ├── geometry.js        # vertex-color painting, vertex displacement and merge helpers
        └── random.js          # seeded RNG so the forest is identical on every load
```

## Architecture

- **One render loop** in `main.js`. Each frame: read `progress` from `movement`, update `cameraRig`, `gait`, particles and UI, then render.
- **Scroll model (a gas pedal):** the page itself never scrolls (`overflow: hidden`). `scroll/movement.js` turns each wheel notch, touch drag or arrow / Space / Page key into a push; the bear winds up to `config.move.topSpeed` no faster than `accel`, then coasts to a stop (`glide` plus a little `friction`), so one notch is about 2.5 m and it stops about a second after the last scroll. A flick can only push toward top speed, never jump. Approaching a stop that will open its card, it brakes (`brake`, `creep`) so it comes to rest on the stop's `t`; the open card (or the logbook) holds it there and input is ignored. The stair is slower (`route.speedAt`). Run speed, and so the paws' stride, comes from how fast the camera is actually moving (`config.bear.sprintSpeed`, kept equal to the top speed). Measure the feel with `node scripts/gaitprobe.mjs`.
- **Trail:** `trailPath.js` builds a winding `CatmullRomCurve3` from hand-placed control points in `config.js` (`[distance, lateral offset, height]`). It has **at least 6 bends alternating left and right, including 2 tight S-curves**, plus gentle rises and dips (max about 3 units). It never doubles back in z. `trail.nearest(x, z)` gives the true distance to the trail, which terrain flattening and every scatter use to keep the corridor clear on bends. The camera samples `getPointAt(progress)` and looks at `getPointAt(progress + lookAhead)`. Stops are defined by their `t` (0..1) on this curve.
- **Route:** `route.js` joins the trail to the climb up the lookout. One number `u` runs along it: `0..1` is trail progress (what stops' `t` means) and `1..route.max` is the climb, measured in trail lengths. The camera rig, stop easing and the map all work in `u`. The lookout stop (`type: 'end'`) sits at `route.max`, inside the cab, whatever its `t` says.
- **Paws** are children of the camera, so they stay fixed in the view.
- **Content is data:** scene code reads `src/content/stops.js` and never hardcodes achievement text.
- **Tunables live in `config.js`.** No magic numbers scattered in scene files. Expose the important ones in lil-gui under `?debug` so Rohan can tweak the look live.

## Art direction (most important section)

**Target look:** the Firewatch game, pushed richer (Rohan's December 2026 call): real branchy pines and birches, a dense windswept grass field like Zelda's, photo-textured ground, real sun shadows and a full middle layer of ferns, bushes and branches, all under heavy atmospheric fog and strong color grading. Reference images are in `docs/references/` (local only).

**Hard rules**
- **Downloaded art is CC0 only, and credited.** Rohan approved free CC0 models and textures (December 2026). Everything downloaded is packed into `public/models/woods.glb` (Quaternius trees, bushes, grass, rocks, a log; Poly Haven's fern and dry branches) and `public/textures/` (Poly Haven ground photos), each listed with its source in `public/models/CREDITS.md`. Pack new models with glTF-Transform through `npx` (merge, dedup, 512 px WebP textures, meshopt) and add them to the credits. Candidates and the contact sheet (`scripts/contact-sheet.html`, `node scripts/sheet.mjs <group>`) live in the gitignored `docs/references/candidates/`. Everything else is still made in code. Never use actual Firewatch assets; they're inspiration only.
- **Models near, code far:** within `config.trees.models.reach` of the trail the trees are the models; further out the cheap code-built pines and aspens remain, softened by fog. The low tier uses only the code-built forest and cover. Model materials are remade as the woods' Lambert (`woodsMaterial` in `scene/assets.js`), with cut-out leaves.
- **Tiles:** grass, model trees and cover are instanced in tiles (`scene/chunks.js`); tiles behind the camera are frustum-culled and tiles past the fog's reach aren't drawn.
- **Low-poly shapes, soft shading:** silhouettes stay low-poly, but big masses shade softly so the scene reads painterly rather than faceted (Rohan found the all-faceted look too geometric). Rocks, logs, props and the lookout stay `MeshLambertMaterial({ flatShading: true })` (`getFlatMaterial`). Tree canopies and trunks use `getSoftMaterial` with soft normals set in their builders (`softNormals` in `utils/geometry.js`: canopies shade as one rounded mass, trunks as round). The paws are welded and smooth-shaded with a warm rim light. Sunlight wraps round the dark side of every Lambert surface (`config.light.wrap`). Use vertex colors for variation, in big soft shapes: keep per-face color jitter to a few percent. The only texture maps allowed are procedural `CanvasTexture`s made in code (no image files).
- **Texture everywhere. The forest must never look clean or empty.** Still flat-shaded and code-generated:
  - per-vertex / per-face color noise on ground, trunks, rocks and canopies;
  - a subtle procedural grain `CanvasTexture` on ground and bark;
  - bark streaks on pines and dark eye marks on aspens;
  - instanced undergrowth off the trail: rocks, fallen logs, stumps, dead snags, ferns, shrubs, grass clumps, small wildflowers;
  - a subtle film-grain + vignette post pass with a split-tone color grade (`EffectComposer`; shadows cool, highlights warm, `config.post`), which `?debug` can switch off.
- **Fog does the heavy lifting:** use `FogExp2`, with the fog color matched to the sky's horizon color, so distant trees dissolve into the sky. The depth and mood come from this.
- **Real sun shadows on the high tier** (`config.shadows`): one shadow map in a box that follows the view, moved in whole texels so it doesn't shimmer. The model trees, bushes, rocks, props and bears cast; the ground, trail and grass receive. The medium and low tiers (and the far code trees) keep the dark blob-shadow decals.
- **Sign text:** draw it onto a `CanvasTexture` (Alfa Slab One), not `TextGeometry`.

**Palette ("golden morning" is the base; the day shifts around it, see below)**
- Forest greens from deep (#17301F) to sage (#86A877)
- Aspen bark: off-white (#EDE8DA) with charcoal marks (#2B2B2A)
- Aspen leaves: yellow-green (#B8C46A)
- Wood (signs, lookout): #8A5A3B, with posts #6B4A30
- Cream paper / UI: #F5EAD0 with ink #3A2A1C
- Sky: warm cream-gold at the horizon, cooler and lighter toward the top
- **Time of day follows the route** (`timeOfDay.js`, keys in `config.timeOfDay`): dawn at the trailhead, golden morning, a high midday sun in the aspens, golden again, then dusk over the meadow and the lookout. Only the sky, fog, ridgeline, light colors and strengths, sun height, shafts, dust and a tint on the unlit grass change; the forest's vertex colors are painted once. `?debug` can switch the shift off, which gives the fixed golden-morning look.

**Trees**
- **Pines:** 3–4 stacked cones per tree, slightly offset and jittered, plus a thin trunk cylinder. Randomize scale, rotation and a small color tint per instance.
- **Aspens:** tall thin off-white cylinders with dark "eye" marks (small dark quads or vertex-colored bands) and canopy clusters of low-poly icosahedrons in yellow-green. These are the white-trunk grove from the reference.
- Use **`InstancedMesh`** for every tree type. Merge each tree's parts with `BufferGeometryUtils.mergeGeometries` into one geometry per tree type.
- Keep a clear corridor around the trail (no trunks in the camera's path). Make it denser just off the trail and sparser and foggier far away.

**Forest zones along the trail** (progress ranges are tunable)
1. `0.00–0.30` **Trailhead pines:** welcome sign, warm light, light shafts through the canopy.
2. `0.30–0.65` **Aspen grove:** white trunks, bright yellow-green canopy, tall grass along the trail.
3. `0.65–0.82` **Pines thinning:** the pines return, then thin out toward the meadow.
4. `0.82–1.00` **Meadow:** the trail crests a small rise and the view opens into a large clearing (at least about 150 units across) ringed by treeline: waist-high swaying instanced grass, wildflower patches, scattered boulders, 1–2 lone trees, a distant ridgeline beyond the far treeline, and open sky. The fog thins here so the far treeline reads. The lookout tower stands on a low hill in the meadow at the trail's end, on a point with a lake wrapped round it (`config.lake`): water shows beside the last stretch of trail and lies on three sides of the tower, so the lookout overlooks everything. The water is the one Phong material (flat facets that ripple and glint), tinted by the sky's colors so it follows the time of day; reeds line the shore and the meadow grass is kept low there so the water reads. **The river** (`config.river`) runs out of the lake's first pool, right to left across the trail under the stepping stones, then bends back toward the trailhead about 12 m left of the trail and on into the meadow. The lake is a grid; the river is its own fine ribbon mesh (`lake.js` `addRiverRibbon`), one stretch per waterfall step, sharing the `water.js` shader and the same `aFlow` data (where they overlap both must compute flow and shore distance the same way, or it stripes). The terrain is only ever lowered along the river, never within 3 m of the trail except where it cuts across at the crossing. **The waterfall** (`createFalls` in `meadow.js`, `waterfall.js`, `config.waterfall`): three 0.7 m steps with 5 m pools, facing a visitor coming down to the crossing: see-through sheets with pouring streaks, rock step faces (the 2 m ground grid can't make one), mossy framing boulders, white water and mist at each foot. `falls.sightline` keeps grass and plants low between the trail and the falls. The camera looks at them on the approach and faces ahead for the stones (`glanceFrom` / `glanceTo`). **The water** has two scrolling noise layers, brush strokes of reflected sky and dark dabs, teal drifts, glints, bank foam, stone wakes and boiling white below each lip; blend patterns, never coordinates, between lake and river. Live in `?debug` → Water. Water lilies, shallow rocks and mist dress the lake. **The salmon run** (`salmon.js`, `config.salmon`): each sockeye swims up the lower river, leaps a step (or falls back and tries again), swims that pool, leaps the next, and so on over the top. One bear fishes the foot of the falls; two more wander nearby (`config.bears.roam`: one on the far bank below, one above by the **berry bushes**, `props/berryBush.js`, `config.berries`, just past the crossing on the left).

**Atmosphere**
- **Light shafts:** large transparent planes or cones with additive blending and a soft vertical falloff, angled diagonally. Fade their opacity slowly so they "breathe."
- **Particles:** a few drifting leaves and dust motes caught in the light. Their speed relative to the camera increases with run speed.
- **Ground:** a mesh with per-face color noise that changes by zone (needle litter under pines, bright grass under aspens, golden grass in the meadow) plus the grain texture. The trail is a lighter dirt ribbon mesh following the curve, with instanced grass and ferns along its edges.
- **Distant ridgeline:** two layered low-poly silhouettes that follow the camera like the sky, unfogged, fading to the horizon color at their base.
- **Post pass:** subtle film grain and vignette. Keep it subtle; it should add tooth, not noise.

**The lookout tower (ending):** a wooden tower on stilts, on a low hill in the meadow at the trail's end. A stair wraps once around the stilts; the trail's run-out leads straight to its foot. The camera climbs it at a walk, crosses the catwalk and goes in through the door, where the bear stands up (`config.lookout.eyeHeight`) facing the poster wall. The interior is warm and cluttered in the way of the reference image: windows looking out over the forest, a desk, a pennant, a cot, a stove, a lantern (the scene's one point light) and posters pinned to the walls. There is one poster per entry in the lookout stop's `links` (résumé, email, LinkedIn, GitHub); `lookoutLinks.js` lays a real `<a>` over each, so they click, tab and open like normal links. A link whose `href` is still `'TODO'` gets no poster until it has one. Inside the cab the mouse nudges the view and dragging (mouse or finger) turns it all the way round. The whole tower is one merged mesh plus glass and posters.

**The trail map:** a paper map pinned top-left (folded away by default on small screens). It draws the real trail top-down with its bends exaggerated, a bear marker that follows progress, and a button at every stop that jumps there behind a quick paper fade. An open stop card sits over it.

## Camera feel

- Eye height about `1.2` units (a bear on all fours), FOV `70`.
- **Head bob** is synced to the gait phase. Its vertical amplitude scales with speed.
- **FOV kick:** FOV increases slightly (up to about `+8`) at high speed and eases back down. This is the "zooming in as we sprint" feeling.
- **Roll:** the camera leans slightly into curves of the trail, capped at about 4 degrees. The look direction is smoothed so the S-curves never whip the view.
- **At stops:** the bear brakes to rest on the stop (`scroll/movement.js`) while the camera turns toward the checkpoint prop (`stopEasing.js`). After the card closes, the next push runs on.
- All camera motion is smoothed. Nothing should ever snap or jitter.

## Bear animation

The bear is two front paws in first person. Each paw is built from primitives: a forearm (capsule), a paw (squashed sphere), paw pads and small cone claws. Dark brown, flat-shaded.

**Implementation (forward kinematics, in `gait.js`)**
- Each paw has a shoulder joint and an elbow/wrist joint with set angles (no IK).
- A **gallop**, not a trot: the front paws land close together (`gallopOffset`, 0.6 rad), and the head heaves once per stride.
- Each stride is mostly stance: the paw plants far out ahead, presses into the ground and **drags back** at a steady speed, pulling the bear forward (`stance` 60%, `press`, `grip`). Then a short, low swing whips it forward to plant again (`lift`). The motion runs fore and aft along the ground (`reach`, `dragBack`), not up and down; the forearm only tips a few degrees (`swing`). The wrist trails the arm (`wristLag`) and the paw paddles in at the top of its reach.
- The paws stay in the lower part of the frame, like Firewatch's hands: in view as they plant and drag, slipping out of view only as the drag ends and they swing forward.
- They lag behind turns on a spring (`lagStiffness`, `lagDamping`), so they feel heavy.
- Run speed drives the pace through a critically damped spring (`paceSpring`), which sets both the stride **frequency** and the swing **amplitude**.
- At zero speed the paws rest just below the frame with a subtle breathing sway.
- **Stop pose:** the paws rise into view and "hold up" the stop card. The card is a large paper dialog that opens when the bear arrives at a stop and **locks scrolling until the visitor closes it** (the X, the card's button, or Esc), so a stop can't be scrolled past unread; a stop re-arms once the bear has run well clear of it. It slides up in sync with the paws; each frame the paws are placed on the card's on-screen edges, so they follow it at any window size. Trees and other tall scatter are kept off the stop props and out of the sightline from each stop to its prop.

**Goodbye wave:** when the visitor closes a stop card themselves, the right paw comes up beside the view and waves (`config.bear.waveTime`). Not on jumps or under reduced motion.

### Rohan's bear animation notes
> _TODO: Rohan will add detailed notes here. Until then, use the starting implementation above._

## Content model (`src/content/stops.js`)

```js
export const stops = [
  { id: 'trailhead', t: 0.0,  type: 'welcome',    title: "Welcome to Rohan's Woods", blurb: 'TODO' },
  { id: 'stop-1',    t: 0.11, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-2',    t: 0.36, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-3',    t: 0.54, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-4',    t: 0.72, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'lookout',   t: 1.0,  type: 'end',        title: 'TODO', links: [{ label: 'Résumé', href: 'TODO' }, /* Email, LinkedIn, GitHub */] },
];
```

A checkpoint can carry `prop: 'tree'` to use the special tree stop (a bear has chased a squirrel up a pine, and the numbered board is nailed to the trunk) instead of the usual post and cairn. `stop-4` uses it for now.

Extra fields: the welcome stop carries `name`, `photo`, `facts` (shown on the trailhead board, the welcome card and the logbook), `hint` and `logbook` (the welcome card's link to the logbook), plus `logFacts` (extra lines only the logbook lists). Checkpoints carry `picture` and `text` (a short first-person paragraph in Rohan's words; `bullets` also works), shown side by side on the card. Every other stop carries `log`, its one line in the ranger's logbook.

**Never invent achievement content.** The checkpoints are drafted from Rohan's Fall 2026 résumé and Distill's own site, at his request; every fact comes from those. Anything still unknown stays `TODO`.

**The ranger's logbook** (`ui/logbook.js`, the button top right) is the quick read: Rohan's photo and facts, one line per stop with a "go there" button, and the lookout's links. It holds the scroll while open. The welcome card links to it, and the trailhead board stands close to the trail so its notice can be read.

## Visitor touches and life (added after the December 2026 review)

- **Always on screen:** résumé and LinkedIn (`ui/quickLinks.js`; hidden while the welcome card, which has both, is open); progress stamps on the map and checkpoint cards; a scroll cue in the logbook; the welcome card is a bottom sheet on phones; phones are capped at `config.phoneFps`.
- **Wayfinding:** cream sign faces with a cleared view from `config.stops.seenFrom`, a stone stack before each checkpoint, leaves drifting up the trail.
- **Wildlife:** bears turn their heads and watch a visitor, else graze / sniff / look about; salmon school and splash; flocks burst from the grass (`scene/birds.js`); paw tracks and dropped berries by the bushes.
- **Forest:** near-trail logs, stumps and leaf litter; feathered worn trail edges; camp scenes (`scene/props/camps.js`).
- **Sound** (off by default): gusting wind, river and falls that grow and pan as you near them, paw splashes, an arrival chime.
- **Lookout:** the radio, binoculars and map on the desk are clickable (`ui/lookoutThings.js`).
- **Looking around:** on the trail the cursor's side of the window turns the view (`config.look`), a finger drag on touch; the cab keeps mouse + drag.
- **Tree stop** characters are smooth, purpose-built (`props/treeBear.js`). The desk map opens the big trail map (`map.expand()`).
- **Desk objects** are built in `props/deskThings.js` (radio, binoculars, map and compass, mug, books).
- **Sound:** no river or falls until past the fourth checkpoint; wind is a low soft whoosh, water a bright babble with bubbles, so they never sound alike. Rohan is sensitive to the wind being loud.
- **Tree stop:** Rohan preferred the original faceted bear and squirrel over a smooth remake: paws on the trunk, squirrel on a branch, board low.
- No flat additive light sheets over the ground: Rohan found the lamplight pool odd and had it removed.

## Performance and accessibility

- **Targets:** a steady 60fps on a recent laptop and 30+fps on a mid-range phone.
- **Budget:** about 900 draw calls on high (shadow pass included) and 400 on medium, at 60 fps on Rohan's laptop (M5 Pro). Instance everything repeated, in tiles. Cap pixel ratio by tier (high 2, medium 1.5, low 1).
- **Quality tiers** (`utils/quality.js`, detected from GPU and screen size, overridable with `?quality=low`): scale tree count, grass density, particle count and light shafts per tier. The post pass is antialiased less on medium and skipped on low. A governor in `renderer.js` steps the pixel ratio down (never back up) if most frames over a few seconds run under about 33 fps.
- **`prefers-reduced-motion`** (or `?motion=reduced` / `?motion=full` to override): head bob, FOV kick and camera roll are off, the page doesn't scroll, and the run is replaced by a paper cross-fade from stop to stop. The stop card's button becomes "Next stop", `stepper.js` adds previous / next buttons, and the trail map still jumps anywhere. Cards fade in instead of sliding.
- **Fast paths:** the welcome card says how to get around (`hint`), links straight to the résumé and LinkedIn (its `links`), and opens the ranger's logbook (`logbook`). Checkpoint 1 sits early (`t` 0.11) so the first achievement comes within a few seconds of scrolling. Links whose `href` is still `'TODO'` are left out everywhere until they have one.
- **Small and tall screens:** the vertical FOV widens to keep `config.camera.minHorizontalFov` across, the resting paws sink to stay below the frame, the bear stands further back in the cab so the poster wall fits, and the trail map starts folded.
- **Loading cover:** `#loading` in `index.html` (styled inline so it paints before any script) lifts after the second rendered frame.
- Dispose of geometries and materials you replace. No memory leaks while tweaking in dev.

## Build phases

Do these in order. Each phase must end with something that runs. Commit at the end of each phase and stop for Rohan to review before starting the next.

- [x] **Phase 0: Scaffold.** Vite project, dependencies, folder structure as above, blank Three.js canvas rendering a sky color, `.gitignore` (including `docs/references/`). Push to GitHub. Rohan connects Vercel.
- [x] **Phase 1: Gray-box run.** Terrain, trail ribbon, trail curve, scroll controller and camera moving along the trail. Fog and sky gradient. Placeholder boxes for trees and stops.
- [x] **Phase 2: The forest.** Windier trail (6+ bends, 2 tight S-curves, rises and dips) with smoothed look-ahead and capped roll. Pine and aspen builders with bark streaks and eye marks, instanced scatter with blob shadows, the four zones including the meadow clearing, lookout hill and distant ridgeline, zone-colored ground, grain texture, rocks / boulders / logs / stumps / snags, palette and lighting. This is the main art phase: iterate until it reads like the references.
- [x] **Phase 3: Atmosphere.** Light shafts, drifting leaves and dust, grass clumps / ferns / shrubs / wildflowers, swaying meadow grass and flower patches, film-grain + vignette pass, final color and fog tuning.
- [x] **Phase 4: Bear paws.** Paw meshes, forward-kinematics gait, head bob, FOV kick (roll already landed in Phase 2).
- [x] **Phase 5: Stops.** Welcome sign, checkpoint props, camera easing at stops, the paper stop card, the paws holding up the card.
- [x] **Phase 6: Ending and navigation.** Lookout tower on the meadow hill (exterior, then interior with links) and the paper trail map nav.
- [ ] **Phase 7: Polish and ship.** Quality tiers, mobile pass, reduced motion, loading screen, Lighthouse check, production deploy. _(All built except the production deploy. Lighthouse on the production build, desktop preset, headless: accessibility 100, best practices 100, SEO 91 before `robots.txt` was added, performance 77 with software rendering.)_
- [x] **Phase 8: Time of day.** The day passes along the route, dawn to dusk (the first backlog item, promoted when Rohan asked for the next phase).
- [x] **Redesign (December 2026, `~/.claude/plans/concurrent-tumbling-rainbow-of-777ba89f-c372-4608-a823-51e5f958965d.md`):** gas-pedal movement; CC0 model pack; grass field and photo ground; model forest with high-tier shadows; saplings and mist; the river crossing and a shorter run up to the lookout. Then: flowing water, the waterfall and the salmon run with a fishing bear.
- [x] **Phase 9: Life in the woods.** Background bears, the tree checkpoint, the goodbye wave and ambient sound (backlog items, done when Rohan asked to finish the project).

## Later backlog (don't start these unless Rohan asks)

- [ ] Final stop list, order and content (Rohan)
- [ ] Welcome sign wording and tagline
- [x] Time-of-day color shift tied to progress (dawn → midday → dusk)
- [x] Ambient forest sound with a mute toggle (off by default). Synthesized in the browser, no audio files; it muffles inside the cab
- [ ] Bear personality moments at stops (sitting, sniffing, waving). _Waving is done (the goodbye wave); sitting and sniffing are not._
- [ ] Scroll behavior: snap to stops vs. free scroll with slow zones
- [ ] Wire in Rohan's bear animation notes
- [x] Extra bears in the scene (1–2 background bears running or ambling). One in the aspen grove, one in the meadow (`config.bears.roam`)
- [x] Special stop: a bear chases something up a tree, and that tree is a checkpoint (`prop: 'tree'`, a squirrel)
- [x] Custom domain on Vercel (rohanjain.work, registered at Porkbun)
- [ ] Résumé PDF + contact links for the lookout. _Résumé, email (berkeley.edu) and LinkedIn are in; GitHub is still TODO._

## Working rules for Claude Code

- **Look at what you build.** After any visual change, run the dev server and check the result with `npm run screenshots` (hidden Chromium on the real GPU via Metal, `scripts/browser.mjs`, so no window pops up in front of Rohan), and view the stills. Rohan judges the look, so show him before moving on.
- Keep commits small and descriptive. One phase = one or more commits, then stop for review.
- Put tunables in `config.js` and expose the important ones in the `?debug` panel.
- Use the seeded RNG for anything random in the scene.
- If a request conflicts with this file, ask Rohan which wins, then update this file so it stays accurate.
