# Harry's Slices

Website for Harry's wood-fired (and very vegan-friendly) pizza business: weekly pickup plus pizza-oven parties.

**Phase 1 (now):** front end with placeholder photos and copy, built to show Harry and iterate. See [CONTENT-NEEDED.md](CONTENT-NEEDED.md) for what to collect from him.

## Stack

- [Astro](https://astro.build) with React islands, TypeScript and Tailwind CSS v4
- Homepage hero: `three` + `@react-three/fiber` + `@react-three/drei`, driven by scroll through GSAP ScrollTrigger, with Lenis smooth scrolling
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
| `src/components/hero/scene/` | Procedural 3D parts: dough, sauce + ladle, cheese/toppings, oven + fire, peel, kitchen |

### The hero

The whole animation is a function of one number, scroll progress `p` from 0 to 1:

knead → toss → stretch → sauce → cheese → toppings → into the oven → bake → out on the peel

Everything is procedural geometry and canvas textures, so no 3D assets are needed. Later, Blender-made glTF models can replace individual parts without touching the timeline.

URL helpers:
- `/?pie=ricotta-hot-honey` forces a specific recipe (ids are in `src/data/recipes.ts`).
- `/?render=1` hides the captions and caption offset. It was used to render the placeholder menu photos in `public/images/pizzas/` and the reduced-motion poster `public/images/hero-poster.jpg` (scroll to the end, screenshot the canvas).

Visitors with reduced motion turned on, or without WebGL, get a static hero instead.

## Roadmap

- **Phase 2:** party booking backend. The request form saves to Supabase and emails Harry plus the customer via Resend. A private `/admin` page lets Harry review and approve requests and send a Square invoice for the deposit. A public availability calendar comes next.
- **Phase 3:** Square Online pickup ordering (set `orderUrl` in `site.ts`), real photos, domain and email go-live, hosting on Cloudflare.
