# Rohan's Woods

**[rohanjain.work](https://rohanjain.work)**

My personal website is a first-person run through a forest. You are a bear: scroll to run, stop at checkpoints to see what I've built, and climb the fire lookout at the end.

![The trailhead board](docs/screenshots/readme/trailhead.jpg)

| Aspen grove | Toward the lookout |
|---|---|
| ![The aspen grove](docs/screenshots/readme/aspens.jpg) | ![The river crossing and fire lookout](docs/screenshots/readme/lookout.jpg) |

![Inside the lookout](docs/screenshots/readme/cab.jpg)

## The trail

| Stop | What's there |
|---|---|
| Trailhead | Welcome board, resume and LinkedIn |
| 1 | Distill |
| 2 | Milaana Gluten-Free Bakery |
| 3 | iHerb |
| 4 | Competitive Economics & Finance Club (look up the tree) |
| Lookout | Resume, email and LinkedIn posters, and a desk you can poke at |

In a hurry? Open the **ranger's logbook** (top right) for everything on one page.

## Features

**Moving around**
- The scroll wheel, trackpad, touch, arrow keys, Space and Page keys all work like a gas pedal, with momentum
- The bear's paws gallop at the speed you're moving, with head bob and a slight zoom at full speed
- A paper trail map shows your progress and jumps to any stop
- Move the mouse (or drag on a phone) to look around

**The forest**
- Pines, an aspen grove and an open meadow with a lake
- The day passes as you go: dawn at the trailhead, dusk at the lookout
- A river with stepping stones, a stepped waterfall and a salmon run
- Bears that fish, graze and watch you go by, plus birds, falling leaves, mist and light shafts
- Something to spot through the binoculars

**Sound** (off by default): wind, birds, crickets, water and footsteps, all synthesized in the browser with no audio files

**For every visitor**
- Three quality levels, chosen automatically for the device
- A reduced-motion mode that swaps the run for calm fades between stops
- A phone layout

## How it's built

| Part | Choice |
|---|---|
| 3D | [Three.js](https://threejs.org) |
| Language | Plain JavaScript (ES modules), no framework |
| Build | [Vite](https://vite.dev) |
| Cards, map and logbook | HTML and CSS over the 3D canvas |
| Sound | Web Audio API |
| Testing | [Playwright](https://playwright.dev) screenshots and frame-rate checks |
| Hosting | [Vercel](https://vercel.com), deployed on every push to `main` |
| Domain | Porkbun |

I built it with [Claude Code](https://claude.com/claude-code).

**How the forest works**
- The trail is a single 3D curve. The camera follows it, and everything else is placed around it.
- The terrain, trail, water, lookout, signs, bears and paws are built in code.
- Trees, bushes, rocks and ground textures near the trail are free CC0 assets from Quaternius and Poly Haven ([full credits](public/models/CREDITS.md)). Farther trees are simpler code-built shapes hidden in fog.
- Repeated things are instanced and split into tiles, so only what you can see gets drawn.
- A seeded random generator makes the forest identical on every visit.
- A final pass adds film grain, a vignette and color grading.

**Where things live**

```
src/content/stops.js   all the text and links
src/config.js          every tunable number
src/scene/             forest, water, sky, wildlife, props
src/camera/  bear/     the run and the paws
src/scroll/            the gas-pedal movement
src/ui/  audio/        cards, map, logbook, sound
```

The art direction was inspired by the game *Firewatch*; none of its assets are used.

## Run it yourself

```bash
npm install
npm run dev        # http://localhost:5173
npm run build
npm run preview
```

Add these to the address while developing:

- `?debug` opens the tuning panel
- `?debug&p=0.5` starts halfway down the trail
- `?quality=low|medium|high` picks a quality level
- `?motion=reduced|full` overrides the reduced-motion setting

With the dev server running, `npm run screenshots -- docs/screenshots/<name>` takes stills along the trail and reports frame rate and draw calls.

[`CLAUDE.md`](CLAUDE.md) has the full architecture and art direction.
