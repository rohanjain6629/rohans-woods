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
| Scroll | GSAP + ScrollTrigger |
| Dev tuning | lil-gui (dev only, shown with `?debug` in the URL) |
| Fonts | `@fontsource/alfa-slab-one` (signs, card titles), `@fontsource/inter` (body text) |
| Hosting | Vercel, auto-deployed from the GitHub repo |

Ask Rohan before adding any other dependency. Lenis (smooth scrolling) is a likely future candidate; don't add it without asking.

## Commands

```bash
npm install        # install dependencies
npm run dev        # local dev server (http://localhost:5173)
npm run build      # production build to dist/
npm run preview    # serve the production build locally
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
│   └── favicon.svg            # (later: resume.pdf)
├── docs/
│   └── references/            # Rohan's reference images, gitignored (copyrighted, inspiration only)
└── src/
    ├── main.js                # entry: sets up renderer, scene, loop; wires modules together
    ├── config.js              # ALL tunable numbers: palettes, fog, speeds, counts, quality tiers
    ├── content/
    │   └── stops.js           # stop data (titles, blurbs, links, trail position). The only place content lives.
    ├── scene/
    │   ├── renderer.js        # WebGLRenderer, resize handling, pixel-ratio cap
    │   ├── sky.js             # gradient sky dome + sun disc
    │   ├── terrain.js         # ground, rolling hills, trail ribbon mesh
    │   ├── palette.js         # palette definitions + lerp helpers (time-of-day wiring is a LATER task)
    │   ├── foliage.js         # grass, ferns, bushes (instanced, near the trail)
    │   ├── lightShafts.js     # god-ray planes
    │   ├── particles.js       # drifting leaves, dust motes
    │   ├── trees/
    │   │   ├── pine.js        # pine geometry builder
    │   │   ├── aspen.js       # aspen geometry builder
    │   │   └── scatter.js     # instanced placement along the trail, keeps the trail clear
    │   └── props/
    │       ├── welcomeSign.js
    │       ├── checkpoint.js  # trail-marker board used at each stop
    │       └── lookout.js     # fire lookout tower (exterior + interior)
    ├── camera/
    │   ├── trailPath.js       # the trail as a CatmullRomCurve3
    │   └── cameraRig.js       # follows the path: look-ahead, head bob, roll on curves, FOV kick, stop easing
    ├── bear/
    │   ├── paws.js            # paw meshes built from primitives, parented to the camera
    │   └── gait.js            # forward-kinematics run cycle driven by speed (see "Bear animation")
    ├── scroll/
    │   └── scrollController.js # ScrollTrigger → progress (0..1) + smoothed velocity
    ├── ui/
    │   ├── stopCard.js        # paper card shown at stops (HTML overlay)
    │   ├── trailMap.js        # paper map progress / navigation
    │   └── styles.css
    └── utils/
        ├── quality.js         # device-tier detection (high / medium / low)
        └── random.js          # seeded RNG so the forest is identical on every load
```

## Architecture

- **One render loop** in `main.js`. Each frame: read `progress` and `velocity` from `scrollController`, update `cameraRig`, `gait`, particles and UI, then render.
- **Scroll model:** a fixed full-screen `<canvas>` sits behind a tall invisible spacer div (start around `800vh`). ScrollTrigger scrubs `progress` from 0 to 1 over the spacer. Velocity comes from `self.getVelocity()`, normalized and smoothed (lerp), and drives run speed.
- **Trail:** `trailPath.js` defines a gently winding `CatmullRomCurve3`. The camera samples `getPointAt(progress)` and looks at `getPointAt(progress + lookAhead)`. Stops are defined by their `t` (0..1) on this curve.
- **Paws** are children of the camera, so they stay fixed in the view.
- **Content is data:** scene code reads `src/content/stops.js` and never hardcodes achievement text.
- **Tunables live in `config.js`.** No magic numbers scattered in scene files. Expose the important ones in lil-gui under `?debug` so Rohan can tweak the look live.

## Art direction (most important section)

**Target look:** the Firewatch game. Stylized and low-poly, with flat colors, heavy atmospheric fog and strong color grading. Simple shapes with good color and atmosphere, not detailed models. Reference images are in `docs/references/` (local only).

**Hard rules**
- **All art is made in code.** Build geometry from primitives and merged/instanced meshes. No downloaded models or textures unless Rohan adds them. Never use actual Firewatch assets; they're inspiration only.
- **Flat shading:** `MeshLambertMaterial({ flatShading: true })` or `MeshToonMaterial`. Use vertex colors for variation, not texture maps.
- **Fog does the heavy lifting:** use `FogExp2`, with the fog color matched to the sky's horizon color, so distant trees dissolve into the sky. The depth and mood come from this.
- **No real-time shadows.** Fake grounding with dark blob-shadow decals under trees and props.
- **Sign text:** draw it onto a `CanvasTexture` (Alfa Slab One), not `TextGeometry`.

**Palette (single time of day for now, "golden morning")**
- Forest greens from deep (#17301F) to sage (#86A877)
- Aspen bark: off-white (#EDE8DA) with charcoal marks (#2B2B2A)
- Aspen leaves: yellow-green (#B8C46A)
- Wood (signs, lookout): #8A5A3B, with posts #6B4A30
- Cream paper / UI: #F5EAD0 with ink #3A2A1C
- Sky: warm cream-gold at the horizon, cooler and lighter toward the top
- Define dawn, midday and dusk palettes in `palette.js`, but **don't** wire the time-of-day shift to scroll yet (later task).

**Trees**
- **Pines:** 3–4 stacked cones per tree, slightly offset and jittered, plus a thin trunk cylinder. Randomize scale, rotation and a small color tint per instance.
- **Aspens:** tall thin off-white cylinders with dark "eye" marks (small dark quads or vertex-colored bands) and canopy clusters of low-poly icosahedrons in yellow-green. These are the white-trunk grove from the reference.
- Use **`InstancedMesh`** for every tree type. Merge each tree's parts with `BufferGeometryUtils.mergeGeometries` into one geometry per tree type.
- Keep a clear corridor around the trail (no trunks in the camera's path). Make it denser just off the trail and sparser and foggier far away.

**Forest zones along the trail** (progress ranges are tunable)
1. `0.00–0.30` **Trailhead pines:** welcome sign, warm light, light shafts through the canopy.
2. `0.30–0.70` **Aspen grove:** white trunks, bright yellow-green canopy, tall grass along the trail.
3. `0.70–1.00` **Pines toward the lookout:** the trees open into a clearing, and the lookout tower rises ahead.

**Atmosphere**
- **Light shafts:** large transparent planes or cones with additive blending and a soft vertical falloff, angled diagonally. Fade their opacity slowly so they "breathe."
- **Particles:** a few drifting leaves and dust motes caught in the light. Their speed relative to the camera increases with run speed.
- **Ground:** a plane with vertex-color noise. The trail is a lighter dirt ribbon mesh following the curve, with instanced grass and ferns along its edges.

**The lookout tower (ending):** a wooden tower on stilts in a clearing. The camera climbs or enters the cab. The interior is warm and cluttered in the way of the reference image: windows looking out over the forest, a desk, a pennant, and posters pinned to the walls. Each poster or object becomes a clickable link (résumé, email, LinkedIn, GitHub). Build the exterior first and the interior second.

## Camera feel

- Eye height about `1.2` units (a bear on all fours), FOV `70`.
- **Head bob** is synced to the gait phase. Its vertical amplitude scales with speed.
- **FOV kick:** FOV increases slightly (up to about `+8`) at high speed and eases back down. This is the "zooming in as we sprint" feeling.
- **Roll:** the camera leans slightly into curves of the trail.
- **At stops:** the camera eases to a slow pace and turns toward the checkpoint prop. After the stop it speeds back up.
- All camera motion is smoothed. Nothing should ever snap or jitter.

## Bear animation

The bear is two front paws in first person. Each paw is built from primitives: a forearm (capsule), a paw (squashed sphere), paw pads and small cone claws. Dark brown, flat-shaded.

**Starting implementation (forward kinematics, in `gait.js`)**
- Each paw has a shoulder joint and an elbow/wrist joint with set angles (no IK).
- The left and right paws are half a cycle apart (phase offset π).
- Speed (from scroll velocity) controls both the cycle **frequency** and the swing **amplitude**.
- At zero speed the paws rest just below the frame with a subtle breathing sway.
- **Stop pose:** the paws rise into view and "hold up" the stop card. This is an HTML overlay that slides up in sync with the paws.

### Rohan's bear animation notes
> _TODO: Rohan will add detailed notes here. Until then, use the starting implementation above._

## Content model (`src/content/stops.js`)

```js
export const stops = [
  { id: 'trailhead', t: 0.0,  type: 'welcome',    title: "Welcome to Rohan's Woods", blurb: 'TODO' },
  { id: 'stop-1',    t: 0.18, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-2',    t: 0.36, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-3',    t: 0.54, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'stop-4',    t: 0.72, type: 'checkpoint', title: 'TODO', blurb: 'TODO', links: [] },
  { id: 'lookout',   t: 1.0,  type: 'end',        title: 'TODO', links: [] },
];
```

**Never invent achievement content.** Use the `TODO` placeholders until Rohan supplies real text.

## Performance and accessibility

- **Targets:** a steady 60fps on a recent laptop and 30+fps on a mid-range phone.
- **Budget:** fewer than about 150 draw calls. Instance everything repeated. Cap pixel ratio by tier (high 2, medium 1.5, low 1).
- **Quality tiers** (`utils/quality.js`, detected from GPU and screen size, overridable with `?quality=low`): scale tree count, grass density, particle count and light shafts per tier.
- **`prefers-reduced-motion`:** turn off head bob, FOV kick and camera roll, and replace the run with gentle cross-fades between stops.
- Dispose of geometries and materials you replace. No memory leaks while tweaking in dev.

## Build phases

Do these in order. Each phase must end with something that runs. Commit at the end of each phase and stop for Rohan to review before starting the next.

- [ ] **Phase 0: Scaffold.** Vite project, dependencies, folder structure as above, blank Three.js canvas rendering a sky color, `.gitignore` (including `docs/references/`). Push to GitHub. Rohan connects Vercel.
- [ ] **Phase 1: Gray-box run.** Terrain, trail ribbon, trail curve, scroll controller and camera moving along the trail. Fog and sky gradient. Placeholder boxes for trees and stops.
- [ ] **Phase 2: The forest.** Pine and aspen builders, instanced scatter, the three zones, palette and lighting. This is the main art phase: iterate until it reads like the references.
- [ ] **Phase 3: Atmosphere.** Light shafts, particles, grass and ferns, final color and fog tuning.
- [ ] **Phase 4: Bear paws.** Paw meshes, forward-kinematics gait, head bob, FOV kick, roll.
- [ ] **Phase 5: Stops.** Welcome sign, checkpoint props, camera easing at stops, the paper stop card, the paws holding up the card.
- [ ] **Phase 6: Ending and navigation.** Lookout tower (exterior, then interior with links) and the paper trail map nav.
- [ ] **Phase 7: Polish and ship.** Quality tiers, mobile pass, reduced motion, loading screen, Lighthouse check, production deploy.

## Later backlog (don't start these unless Rohan asks)

- [ ] Final stop list, order and content (Rohan)
- [ ] Welcome sign wording and tagline
- [ ] Time-of-day color shift tied to progress (dawn → midday → dusk)
- [ ] Ambient forest sound with a mute toggle (off by default)
- [ ] Bear personality moments at stops (sitting, sniffing, waving)
- [ ] Scroll behavior: snap to stops vs. free scroll with slow zones
- [ ] Wire in Rohan's bear animation notes
- [ ] Extra bears in the scene (1–2 background bears running or ambling)
- [ ] Special stop: a bear chases something up a tree, and that tree is a checkpoint
- [ ] Custom domain on Vercel
- [ ] Résumé PDF + contact links for the lookout

## Working rules for Claude Code

- **Look at what you build.** After any visual change, run the dev server and check the result (take a screenshot if you have a browser tool). Rohan judges the look, so show him before moving on.
- Keep commits small and descriptive. One phase = one or more commits, then stop for review.
- Put tunables in `config.js` and expose the important ones in the `?debug` panel.
- Use the seeded RNG for anything random in the scene.
- If a request conflicts with this file, ask Rohan which wins, then update this file so it stays accurate.
