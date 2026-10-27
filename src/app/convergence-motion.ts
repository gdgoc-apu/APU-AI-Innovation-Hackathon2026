import { gsap } from 'gsap'

/** One scrubbed scene. Native scrolling; no wheel listeners or React updates. */
export function initConvergenceMotion() {
  const scene = document.querySelector<HTMLElement>('#convergence')
  if (!scene) return
  const stage = scene.querySelector<HTMLElement>('.convergence-stage')
  if (!stage) return
  const media = gsap.matchMedia()
  media.add(
    {
      desktop: '(min-width: 768px) and (min-height: 621px)',
      reduce: '(prefers-reduced-motion: reduce)',
    },
    (context) => {
      if (context.conditions?.reduce) return
      const cloud = scene.querySelector('[data-convergence-node="cloud"]')
      const iot = scene.querySelector('[data-convergence-node="iot"]')
      const network = scene.querySelector('[data-convergence-node="network"]')
      const desktop = !!context.conditions?.desktop
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        onUpdate() {
          scene.dispatchEvent(
            new CustomEvent('sculpture-progress', { detail: this.progress() }),
          )
        },
        scrollTrigger: {
          id: 'convergence-scene',
          trigger: scene,
          start: desktop ? 'top 88px' : 'top 80%',
          end: desktop ? '+=140%' : 'bottom 35%',
          pin: desktop ? stage : false,
          scrub: 0.7,
          invalidateOnRefresh: true,
          anticipatePin: desktop ? 1 : 0,
        },
      })
      timeline
        .fromTo(
          scene.querySelectorAll('[data-scene-orb]'),
          { xPercent: -8, yPercent: -8 },
          { xPercent: 12, yPercent: 12, duration: 1 },
          0,
        )
        .fromTo(
          cloud,
          { attr: { transform: 'translate(0 0) rotate(0)' } },
          {
            attr: {
              transform: `translate(${desktop ? 280 : 90} 0) rotate(90)`,
            },
            duration: 1,
          },
          0,
        )
        .fromTo(
          iot,
          { attr: { transform: 'translate(0 0) rotate(0)' } },
          {
            attr: {
              transform: `translate(0 ${desktop ? -50 : -20}) rotate(-60)`,
            },
            duration: 1,
          },
          0,
        )
        .fromTo(
          network,
          { attr: { transform: 'translate(0 0) rotate(0)' } },
          {
            attr: {
              transform: `translate(${desktop ? -280 : -90} 0) rotate(-90)`,
            },
            duration: 1,
          },
          0,
        )
        .to(
          scene.querySelector('[data-convergence-links]'),
          { opacity: 0, duration: 0.5 },
          0.25,
        )
        .fromTo(
          scene.querySelector('[data-convergence-core]'),
          { scale: 0.95, opacity: 0, svgOrigin: '500 220' },
          { scale: 1, opacity: 1, duration: 0.3 },
          0.7,
        )
        .to(
          scene.querySelector('[data-convergence-progress]'),
          { scaleX: 1, duration: 1 },
          0,
        )
    },
  )
}
