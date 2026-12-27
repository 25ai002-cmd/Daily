import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useLenisSmoothScroll() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lenis = new Lenis({
      lerp: 0.1,
      smoothWheel: true,
      touchMultiplier: 1.4,
    });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);
}

export function useGsapScope(setup, deps = []) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return;
    const ctx = gsap.context(setup, ref);
    return () => ctx.revert();
  }, deps);
  return ref;
}

export function Magnetic({ as: Tag = 'div', strength = 0.22, className = '', children, ...props }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || window.matchMedia('(pointer: coarse)').matches) return;
    const xTo = gsap.quickTo(el, 'x', { duration: 0.4, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.4, ease: 'power3.out' });
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    };
    const onLeave = () => {
      xTo(0);
      yTo(0);
    };
    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseleave', onLeave);
    return () => {
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseleave', onLeave);
    };
  }, [strength]);

  return (
    <Tag ref={ref} className={className} {...props}>
      {children}
    </Tag>
  );
}

export function Preloader({ onDone }) {
  const rootRef = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) {
      onDone();
      return;
    }
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ onComplete: onDone });
      tl.fromTo('.pre-mark', { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: 'power3.out' })
        .fromTo('.pre-word', { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.45, ease: 'power3.out' }, '-=0.2')
        .fromTo('.pre-bar', { scaleX: 0 }, { scaleX: 1, duration: 0.55, ease: 'power2.inOut' }, '-=0.25')
        .to(rootRef.current, { yPercent: -100, duration: 0.65, ease: 'power4.inOut', delay: 0.08 });
    }, rootRef);
    return () => ctx.revert();
  }, [onDone]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080A0D] text-[#F4F4F0]"
    >
      <div className="flex items-center gap-3.5">
        <span className="pre-mark inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04]">
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 17l5-5 4 4 7-9" />
            <path d="M16 7h4v4" />
          </svg>
        </span>
        <span className="line-mask">
          <span className="pre-word font-display block text-xl font-semibold tracking-tight">LifeSync</span>
        </span>
      </div>
      <div className="mt-6 h-[1px] w-44 overflow-hidden bg-white/10">
        <div className="pre-bar h-full w-full origin-left bg-[#F4F4F0]" />
      </div>
    </div>
  );
}

export { gsap, ScrollTrigger };
