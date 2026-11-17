# Rohan's Woods

A personal website that is one continuous, scroll-driven first-person run through a stylized forest. You are a bear; scrolling is running.

Built with Vite, Three.js and GSAP ScrollTrigger. All art is generated in code.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build
npm run preview
```

Dev helpers:

- `?debug` shows the tuning panel (fog, sky, camera, scroll).
- `?debug&p=0.5` starts halfway down the trail (values past 1 are on the climb into the lookout; about 1.09 is inside the cab).
- `?quality=low|medium|high` overrides the detected quality tier.
- `?motion=reduced|full` overrides the system's reduced-motion setting.
- `npm run screenshots -- docs/screenshots/<name>` (dev server running) takes nine stills along the trail and four up the lookout in headed Chromium and reports fps and draw calls.
- `node scripts/probe.mjs <outDir> <t> [t...]` takes stills at any trail positions.

See `CLAUDE.md` for the architecture, art direction and build phases.
