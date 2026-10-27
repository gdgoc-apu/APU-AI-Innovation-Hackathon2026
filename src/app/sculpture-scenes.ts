import { ScrollTrigger } from 'gsap/ScrollTrigger'
import type { mountScene } from '../features/hackathon/scene/render-scene'

/** Lazy enhancement; static poster artwork remains if WebGL or loading fails. */
export function initSculptureScenes() {
  document
    .querySelectorAll<HTMLElement>('[data-sculpture-scene]')
    .forEach((host) => {
      let scene: ReturnType<typeof mountScene> | undefined
      let trigger: ScrollTrigger | undefined
      let disposed = false
      let progress = 0
      const update = (event: Event) => {
        progress = (event as CustomEvent<number>).detail
        scene?.update(progress)
      }
      const section = host.closest('section')!
      section.addEventListener('sculpture-progress', update)
      const observer = new IntersectionObserver(
        async ([entry]) => {
          if (!entry?.isIntersecting) return
          observer.disconnect()
          try {
            const { mountScene } =
              await import('../features/hackathon/scene/render-scene')
            if (disposed) return
            scene = mountScene(host)
            scene.update(progress)
            if (host.dataset.sculptureScene === 'hero') {
              trigger = ScrollTrigger.create({
                trigger: section,
                start: 'top top',
                end: 'bottom top',
                onUpdate: (self) => scene?.update(self.progress),
              })
            }
          } catch {
            host.dataset.sceneReady = 'false'
          }
        },
        { rootMargin: '250px' },
      )
      observer.observe(host)
      window.addEventListener(
        'pagehide',
        (event) => {
          if (event.persisted) return
          disposed = true
          observer.disconnect()
          trigger?.kill()
          scene?.dispose()
          section.removeEventListener('sculpture-progress', update)
        },
        { once: true },
      )
    })
}
