# Harry's Slices

Website for Harry's wood-fired (and very vegan-friendly) pizza business: weekly pickup plus pizza-oven parties.

**Phase 1 (now):** front end with placeholder photos and copy, built to show Harry and iterate. See [CONTENT-NEEDED.md](CONTENT-NEEDED.md) for what to collect from him.

## Stack

- [Astro](https://astro.build) with React islands, TypeScript and Tailwind CSS v4
- Homepage hero: `three` + `@react-three/fiber` + `@react-three/drei` + `@react-three/postprocessing`, driven by scroll through GSAP ScrollTrigger, with Lenis smooth scrolling
- Vitest for the pure logic (timeline, recipes, random scatter), oxlint for linting

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server at http://localhost:4321 |
| `npm run dev -- --host` | Same, reachable from a phone on your Wi-Fi |
| `npm run build` | Type-check (`astro check`) and build to `dist/` |
| `npm test` | Unit tests |
| `npm run lint` | oxlint |

## Where things live

| Path | What |
| --- | --- |
| `src/data/site.ts` | Business name, email, service area, pickup windows, order link |
| `src/data/parties.ts` | Party packages, steps, FAQ |
| `src/data/recipes.ts` | Pizzas the 3D hero can build (one picked at random per visit, weighted toward vegan) |
| `src/content/pizzas/*.md` | Menu items |
| `src/content/story/harry.md` | The Our Story page |
| `src/components/hero/` | The scroll-driven 3D pizza hero |
| `src/components/hero/timeline.ts` | Pure function of scroll progress: stage ranges, dough shape, pizza/peel poses, camera keyframes |
| `src/components/hero/scene/` | Procedural 3D parts: dough, sauce + ladle, cheese/toppings + melt, oven + fire, peel, kitchen |
| `src/components/hero/scene/toon.ts` | Shared cel-shading material kit (`toonMaterial`, `useToon`) |
| `src/components/hero/scene/InkOutline.ts` | Post-processing pass that inks outlines from the depth buffer |

### The hero

The whole animation is a function of one number, scroll progress `p` from 0 to 1:

knead → toss → stretch → sauce → cheese → toppings → into the oven → bake → out on the peel

Everything is procedural geometry and canvas textures, so no 3D assets are needed. Later, Blender-made glTF models can replace individual parts without touching the timeline.

The look is an illustrated, cel-shaded style:

- **Materials:** every lit surface uses `toonMaterial()` from `scene/toon.ts`. That gives hard light bands, a painted rim light, and an optional specular "gloss" dot for wet or shiny things. New parts should use it too (`useToon({...})` in JSX), so they match.
- **Ink outlines:** `scene/InkOutline.ts` draws them in one full-screen pass. It takes the Laplacian of 1/depth, which is ~0 on flat surfaces and spikes at silhouettes and creases. Transparent things (steam, flames, flour) don't write depth, so they don't get outlined.
- **Colors render as written:** the canvas is `flat` (no tone mapping), so palette colors come out exactly as specified.
- **Melting cheese:** `scene/CheeseMelt.tsx` draws metaball pools around each piece, spreading as the pie bakes.
- **Shader gotcha:** never write `smoothstep(a, b, x)` with `a > b`. It's undefined in GLSL and returns 0 on Windows (ANGLE). Use `1.0 - smoothstep(b, a, x)`.

URL helpers:
- `/?pie=ricotta-hot-honey` forces a specific recipe (ids are in `src/data/recipes.ts`).
- `/?render=1` hides the captions and caption offset, and renders at 2x. Add `&p=0.97` to pin scroll progress at that point, so a still can be captured without scrolling. In render mode the canvas keeps its drawing buffer, so `canvas.toDataURL()` works.
  - These stills were captured this way:
    - the menu images in `public/images/pizzas/`: `?render=1&pie=<id>&p=1` at 750×562
    - the reduced-motion poster `public/images/hero-poster.jpg`: vegan-margherita, `p=1`, at 1200×675
    - the homepage stills `public/images/melt.jpg` (`p=0.86`, 750×562) and `public/images/oven.jpg` (`p=0.715`, 600×750)

Visitors with reduced motion turned on, or without WebGL, get a static hero instead.

## Roadmap

- **Phase 2:** party booking backend. The request form saves to Supabase and emails Harry plus the customer via Resend. A private `/admin` page lets Harry review and approve requests and send a Square invoice for the deposit. A public availability calendar comes next.
- **Phase 3:** Square Online pickup ordering (set `orderUrl` in `site.ts`), real photos, domain and email go-live, hosting on Cloudflare.
