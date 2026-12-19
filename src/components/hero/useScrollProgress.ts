import { useEffect, useMemo, type MutableRefObject, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { Progress } from './scene/types';
import { followStep } from './follow';

gsap.registerPlugin(ScrollTrigger);

/**
 * Smooth-scrolls the page with Lenis and maps scroll position through the
 * hero section to progress.p in [0, 1], eased and speed-capped (follow.ts).
 * A `pinned` value freezes progress there instead (used to capture stills).
 * `lenisRef` (optional) receives the Lenis instance so callers can scrollTo() smoothly.
 */
export function useScrollProgress(
  section: RefObject<HTMLElement | null>,
  enabled: boolean,
  pinned?: number,
  lenisRef?: MutableRefObject<Lenis | null>,
): Progress {
  const progress = useMemo<Progress>(() => ({ p: pinned ?? 0 }), [pinned]);

  useEffect(() => {
    if (!enabled || !section.current || pinned !== undefined) return;
    const lenis = new Lenis({ autoRaf: false, anchors: true, lerp: 0.12 });
    if (lenisRef) lenisRef.current = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Scroll sets a target; the animation follows it at a capped speed (see follow.ts),
    // so fast flings and scrollbar drags fast-forward smoothly instead of jumping.
    const trigger = ScrollTrigger.create({
      trigger: section.current,
      start: 'top top',
      end: 'bottom bottom',
    });
    progress.p = trigger.progress; // a reload mid-page starts where the page is, not from 0
    const follow = (_time: number, deltaMs: number) => {
      progress.p = followStep(progress.p, trigger.progress, Math.min(deltaMs / 1000, 0.1));
    };
    gsap.ticker.add(follow);

    return () => {
      gsap.ticker.remove(follow);
      trigger.kill();
      gsap.ticker.remove(tick);
      lenis.destroy();
      if (lenisRef) lenisRef.current = null;
    };
  }, [enabled, pinned, progress, section, lenisRef]);

  return progress;
}
