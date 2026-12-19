# Content needed from Harry

Everything on the site right now is placeholder. This is the list of real stuff to collect. On the site itself, every "Photo needed" box names the shot that belongs there.

## Business basics (`src/data/site.ts`)
- [ ] Business name confirmed (currently "Harry's Slices")
- [ ] Domain + email address (placeholder: hello@harrysslices.com). Once the domain is known, set `site` in `astro.config.mjs` so link previews (og:image) work.
- [ ] Phone number (optional)
- [ ] Service area for parties (currently "[Your City]")
- [ ] Pickup location and weekly pickup windows (currently Fri/Sat 5–8 pm)
- [ ] Instagram / other socials
- [ ] Logo, if he wants one (current mark is a placeholder SVG)

## Menu (`src/content/pizzas/*.md`)
- [ ] Final list of pizzas, names and descriptions
- [ ] Prices
- [ ] Which pies are vegan / can be made vegan
- [ ] Gluten-free option? (the site currently says "on request")
- [ ] Overhead photo of each pizza. Menu cards currently use illustrated renders from the 3D scene.

## Parties (`src/data/parties.ts`)
- [ ] Packages, guest counts, durations and prices
- [ ] Deposit amount / policy
- [ ] Travel radius and travel fee
- [ ] Rain / cancellation policy
- [ ] Answers to the FAQ

## Story (`src/content/story/harry.md`)
- [ ] His story in his own words: how he got into pizza, why vegan, the dough
- [ ] A pull quote he likes

## Photos
Raw photos go in `photos/originals/` (gitignored). Crops, face blurs and Live Photo loops are set in `photos/manifest.json`, then `npm run photos`.

- [x] Harry at the oven (homepage, IMG_8653) and in the kitchen (Story portrait loop, IMG_0057)
- [x] Party shots (Parties page: IMG_8647, 8659, 8665, 8667, plus loops from IMG_0134 and IMG_5200)
- [x] Process shots (Story page: IMG_0103, 8652, 5914, 8655)
- [ ] **Confirm which guests can be shown** (IMG_8659 party table, IMG_8665 friend at the oven); blur the rest before going live
- [ ] Guests stretching their own dough
- [ ] Dough balls proofing
- [ ] Cashew mozzarella melting on a pie (the homepage vegan section shows an illustration, `public/images/melt.jpg`, until then)
- [ ] An early-days photo (first oven / first pizza)

## Testimonials
- [ ] 2–3 real quotes from friends, family or early customers (homepage quotes are made up)

When it's all in, set `preview: false` in `src/data/site.ts` to remove the "Preview site" banner.
