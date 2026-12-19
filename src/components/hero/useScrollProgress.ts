import { useEffect, useMemo, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { Progress } from './scene/types';

gsap.registerPlugin(ScrollTrigger);

/**
 * Smooth-scrolls the page with Lenis and maps scroll position through the
 * hero section to progress.p in [0, 1] (scrubbed, so it eases a little).
 * A `pinned` value freezes progress there instead (used to capture stills).
 */
export function useScrollProgress(section: RefObject<HTMLElement | null>, enabled: boolean, pinned?: number): Progress {
  const progress = useMemo<Progress>(() => ({ p: pinned ?? 0 }), [pinned]);

  useEffect(() => {
    if (!enabled || !section.current || pinned !== undefined) return;
    const lenis = new Lenis({ autoRaf: false, anchors: true, lerp: 0.12 });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const tween = gsap.to(progress, {
      p: 1,
      ease: 'none',
      scrollTrigger: {
        trigger: section.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.6,
      },
    });

    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [enabled, pinned, progress, section]);

  return progress;
}
