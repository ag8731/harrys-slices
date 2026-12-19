import { Suspense, lazy, useEffect, useRef, useState, type RefObject } from 'react';
import type Lenis from 'lenis';
import { url } from '../../lib/url';
import { CHEESES, FINISHES, SAUCES, findRecipe, pickRecipe, toppingSentence, type Recipe } from '../../data/recipes';
import { site } from '../../data/site';
import { STAGES, stageAt, type StageId } from './timeline';
import { useScrollProgress } from './useScrollProgress';
import type { Progress } from './scene/types';

const PizzaScene = lazy(() => import('./scene/PizzaScene'));

function initialRecipe(): Recipe {
  const fromUrl = findRecipe(new URLSearchParams(window.location.search).get('pie'));
  return fromUrl ?? pickRecipe(Math.random);
}

/** `?render=1` hides the captions so the scene can be captured as a product shot. */
const renderMode = () => new URLSearchParams(window.location.search).has('render');

/** In render mode, `?p=0.97` pins scroll progress so a still can be captured without scrolling. */
function pinnedProgress(): number | undefined {
  const params = new URLSearchParams(window.location.search);
  const p = Number.parseFloat(params.get('p') ?? '');
  return params.has('render') && Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : undefined;
}

function canAnimate(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export default function PizzaHero() {
  const [recipe, setRecipe] = useState(initialRecipe);
  const [animated] = useState(canAnimate);
  const shuffle = () => setRecipe((r) => pickRecipe(Math.random, r.id));

  if (!animated) return <StaticHero recipe={recipe} onShuffle={shuffle} />;
  return <ScrollHero recipe={recipe} onShuffle={shuffle} />;
}

function ScrollHero({ recipe, onShuffle }: { recipe: Recipe; onShuffle: () => void }) {
  const section = useRef<HTMLElement>(null);
  const [pinned] = useState(pinnedProgress);
  const lenis = useRef<Lenis | null>(null);
  const progress = useScrollProgress(section, true, pinned, lenis);
  const [active, setActive] = useState(true);
  const [clean] = useState(renderMode);

  /** Fast-forward to the end of the animation (the finished pie), not past the hero. */
  const skipToEnd = () => {
    const el = section.current;
    if (!el) return;
    const end = el.getBoundingClientRect().top + window.scrollY + el.offsetHeight - window.innerHeight;
    if (lenis.current) lenis.current.scrollTo(end, { duration: 2.2 });
    else window.scrollTo({ top: end, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!section.current) return;
    const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), { rootMargin: '100px' });
    io.observe(section.current);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={section} className="relative h-[820vh] bg-char" aria-label="Watch a pizza get made as you scroll">
      <div className="sticky top-0 h-svh w-full overflow-hidden">
        <Suspense fallback={null}>
          <PizzaScene progress={progress} recipe={recipe} active={active} clean={clean} />
        </Suspense>
        {!clean && <Captions progress={progress} recipe={recipe} onShuffle={onShuffle} onSkip={skipToEnd} />}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- captions

interface Caption {
  title: string;
  body: string;
}

function captionFor(id: StageId, recipe: Recipe): Caption {
  switch (id) {
    case 'knead':
      return { title: 'Knead', body: "Flour, water, salt, a pinch of yeast and a 48-hour cold rest. That's the whole secret." };
    case 'toss':
      return { title: 'Toss', body: 'A little showmanship never hurt anybody.' };
    case 'stretch':
      return { title: 'Stretch', body: 'Stretched by hand, never rolled, so the crust stays light and airy.' };
    case 'sauce':
      return { title: SAUCES[recipe.sauce].label, body: SAUCES[recipe.sauce].caption };
    case 'cheese':
      return { title: CHEESES[recipe.cheese].label, body: CHEESES[recipe.cheese].caption };
    case 'toppings':
      return { title: 'Toppings', body: toppingSentence(recipe) };
    case 'oven':
      return { title: 'Into the fire', body: 'Onto the stone floor of a wood-fired oven running around 900°F.' };
    case 'bake':
      return { title: '90 seconds', body: 'A quarter turn, then another. Leopard-spotted crust, bubbling cheese.' };
    case 'out': {
      const finish = recipe.finish.map((f) => FINISHES[f].label.toLowerCase());
      return {
        title: 'Fresh out',
        body: finish.length ? `Finished with ${finish.join(' & ')}.` : 'Straight from the fire to you.',
      };
    }
  }
}

/** Re-renders only when the stage changes; the progress marker is moved directly. */
function useStageIndex(progress: Progress, marker: RefObject<HTMLDivElement | null>) {
  const [state, setState] = useState({ index: 0, intro: true, cta: false });
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const { index, local } = stageAt(progress.p);
      const intro = progress.p < 0.012;
      const cta = index === STAGES.length - 1 && local > 0.35;
      setState((s) => (s.index === index && s.intro === intro && s.cta === cta ? s : { index, intro, cta }));
      if (marker.current) marker.current.style.top = `${progress.p * 100}%`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [progress, marker]);
  return state;
}

interface CaptionsProps {
  progress: Progress;
  recipe: Recipe;
  onShuffle: () => void;
  onSkip: () => void;
}

function Captions({ progress, recipe, onShuffle, onSkip }: CaptionsProps) {
  const marker = useRef<HTMLDivElement>(null);
  const { index, intro, cta } = useStageIndex(progress, marker);

  return (
    <div className="pointer-events-none absolute inset-0 text-flour">
      {/* vignette so text stays readable over the scene */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(10,7,5,0.55)_100%)]" />

      {/* Intro title */}
      <div
        className={`absolute inset-x-0 top-[14svh] flex flex-col items-center px-6 text-center transition-all duration-700 ${
          intro ? 'opacity-100 translate-y-0' : 'pointer-events-none -translate-y-6 opacity-0'
        }`}
      >
        <p className="font-sans text-xs font-semibold uppercase tracking-[0.35em] text-crust">Wood-fired · Plant-forward</p>
        <h1 className="mt-3 font-display text-6xl font-semibold leading-none tracking-tight text-flour drop-shadow-lg sm:text-8xl">
          {site.name}
        </h1>
        <p className="mt-4 max-w-xl text-lg text-flour/85 sm:text-xl">{site.tagline}</p>
      </div>
      <div
        className={`absolute inset-x-0 bottom-8 flex flex-col items-center gap-3 transition-opacity duration-700 ${intro ? 'opacity-100' : 'opacity-0'}`}
      >
        <span className="text-sm tracking-wide text-flour/80">Scroll to make a pizza</span>
        <span className="block h-10 w-6 rounded-full border-2 border-flour/50 p-1">
          <span className="mx-auto block h-2 w-1 animate-bounce rounded-full bg-flour/80" />
        </span>
        <a href="#after-hero" className="pointer-events-auto text-xs text-flour/60 underline-offset-4 hover:text-flour hover:underline">
          Skip the show
        </a>
      </div>

      {/* Stage captions */}
      {STAGES.map((stage, i) => {
        const c = captionFor(stage.id, recipe);
        const shown = !intro && i === index;
        const isLast = i === STAGES.length - 1;
        return (
          <div
            key={stage.id}
            className={`absolute bottom-6 left-4 right-4 transition-all duration-500 sm:bottom-auto sm:left-10 sm:right-auto sm:top-1/2 sm:w-[22rem] sm:-translate-y-1/2 ${
              shown ? 'opacity-100' : 'pointer-events-none translate-x-[-12px] opacity-0'
            }`}
            aria-hidden={!shown}
          >
            <div className="rounded-2xl border border-flour/10 bg-char/70 p-5 shadow-2xl backdrop-blur-md sm:p-6">
              <p className="font-sans text-xs font-semibold uppercase tracking-[0.3em] text-crust">
                {String(i + 1).padStart(2, '0')} / {String(STAGES.length).padStart(2, '0')}
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-4xl">{c.title}</h2>
              <p className="mt-2 text-base leading-relaxed text-flour/80">{c.body}</p>
              {isLast && (
                <div className={`transition-all duration-500 ${cta ? 'opacity-100' : 'opacity-0'}`}>
                  <p className="mt-4 border-t border-flour/10 pt-4 text-sm text-flour/70">
                    Today&rsquo;s pie
                    <span className="mt-1 block font-display text-2xl text-flour">{recipe.name}</span>
                  </p>
                  <div className={`mt-4 flex flex-wrap gap-2 ${cta ? 'pointer-events-auto' : ''}`}>
                    <a href={url("/parties")} className="btn btn-primary">
                      Book a pizza party
                    </a>
                    <a href={url(site.orderUrl || '/menu')} className="btn btn-ghost">
                      Order for pickup
                    </a>
                    <button type="button" onClick={onShuffle} className="btn btn-link" title="Pick another pizza">
                      ↻ Shuffle toppings
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Progress arrow: rides down the right edge with the animation, pointing at the
          scrollbar. Hover (or focus) reveals a button to fast-forward to the finished pie. */}
      <div className="absolute bottom-[14%] right-1.5 top-[14%] hidden sm:block">
        <div ref={marker} className="group pointer-events-auto absolute right-0 top-0 flex -translate-y-1/2 items-center gap-2 py-3 pl-6">
          <button
            type="button"
            onClick={onSkip}
            disabled={cta}
            className="translate-x-2 whitespace-nowrap rounded-full bg-char/85 px-4 py-2 text-xs font-semibold text-flour opacity-0 shadow-xl ring-1 ring-flour/15 backdrop-blur-md transition-all duration-200 hover:bg-tomato focus-visible:translate-x-0 focus-visible:opacity-100 group-hover:translate-x-0 group-hover:opacity-100 disabled:hidden"
          >
            Skip to the finished pie ↓
          </button>
          <span className="font-sans text-[11px] font-semibold tabular-nums tracking-[0.15em] text-flour/75 drop-shadow">
            {String(index + 1).padStart(2, '0')}
          </span>
          <svg className="h-4 w-4 text-ember drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 2.5l10 5.5-10 5.5 2.5-5.5z" fill="currentColor" />
          </svg>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- fallback

/** For reduced-motion users and browsers without WebGL. */
function StaticHero({ recipe, onShuffle }: { recipe: Recipe; onShuffle: () => void }) {
  return (
    <section className="relative flex min-h-[88svh] items-center overflow-hidden bg-char text-flour">
      {/* Show the pie named in the caption, so Shuffle visibly changes it. Falls back
          to the generic poster for a recipe without a rendered menu image. */}
      <img
        key={recipe.id}
        src={url(`/images/pizzas/${recipe.id}.jpg`)}
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-60"
        onError={(e) => {
          const img = e.currentTarget;
          if (img.src.endsWith('/images/hero-poster.jpg')) img.style.display = 'none';
          else img.src = url('/images/hero-poster.jpg');
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-char via-char/80 to-transparent" />
      <div className="relative mx-auto w-full max-w-6xl px-6 py-24">
        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-crust">Wood-fired · Plant-forward</p>
        <h1 className="mt-3 font-display text-6xl font-semibold leading-none sm:text-8xl">{site.name}</h1>
        <p className="mt-4 max-w-xl text-lg text-flour/85 sm:text-xl">{site.tagline}</p>
        <p className="mt-8 text-sm text-flour/70">
          Today&rsquo;s pie: <span className="font-display text-xl text-flour">{recipe.name}</span>, {recipe.tagline}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={url("/parties")} className="btn btn-primary">
            Book a pizza party
          </a>
          <a href={url(site.orderUrl || '/menu')} className="btn btn-ghost">
            Order for pickup
          </a>
          <button type="button" onClick={onShuffle} className="btn btn-link">
            ↻ Shuffle
          </button>
        </div>
      </div>
    </section>
  );
}
