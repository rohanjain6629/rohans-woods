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
- `?debug&p=0.5` starts halfway down the trail.
- `?quality=low|medium|high` overrides the detected quality tier.

See `CLAUDE.md` for the architecture, art direction and build phases.
