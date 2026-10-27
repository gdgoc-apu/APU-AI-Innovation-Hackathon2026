import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

/** Desktop-only interactive layer: magnets, tilt, glow, progress, counters. */
export function initInteraction() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

  gsap.registerPlugin(ScrollTrigger)
  const cleanups: (() => void)[] = []
  const portal = location.pathname.startsWith('/portal')
  const pointer = matchMedia('(hover: hover) and (pointer: fine)').matches

  // —— Scroll progress ——
  const progress = document.createElement('div')
  progress.className = 'scroll-progress'
  progress.setAttribute('aria-hidden', 'true')
  document.body.prepend(progress)
  gsap.to(progress, {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: document.documentElement,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.2,
    },
  })
  cleanups.push(() => progress.remove())

  if (portal || !pointer) return () => cleanups.forEach((fn) => fn())

  // —— Ambient cursor glow ——
  const glow = document.createElement('div')
  glow.className = 'cursor-glow'
  glow.setAttribute('aria-hidden', 'true')
  document.body.append(glow)
  const glowX = gsap.quickTo(glow, 'x', { duration: 0.45, ease: 'power3.out' })
  const glowY = gsap.quickTo(glow, 'y', { duration: 0.45, ease: 'power3.out' })
  const onMove = (event: PointerEvent) => {
    glowX(event.clientX)
    glowY(event.clientY)
  }
  const showGlow = () => glow.classList.add('is-on')
  const hideGlow = () => glow.classList.remove('is-on')
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('pointerenter', showGlow)
  window.addEventListener('pointerleave', hideGlow)
  cleanups.push(() => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerenter', showGlow)
    window.removeEventListener('pointerleave', hideGlow)
    glow.remove()
  })

  // —— Magnetic CTAs ——
  document
    .querySelectorAll<HTMLElement>('.action-link, .explore-link')
    .forEach((el) => {
      const strength = el.classList.contains('action-link') ? 0.28 : 0.18
      const onPointer = (event: PointerEvent) => {
        const box = el.getBoundingClientRect()
        const dx = event.clientX - (box.left + box.width / 2)
        const dy = event.clientY - (box.top + box.height / 2)
        gsap.to(el, {
          x: dx * strength,
          y: dy * strength,
          duration: 0.35,
          ease: 'power3.out',
          overwrite: 'auto',
        })
      }
      const reset = () =>
        gsap.to(el, { x: 0, y: 0, duration: 0.55, ease: 'power3.out' })
      el.addEventListener('pointermove', onPointer)
      el.addEventListener('pointerleave', reset)
      cleanups.push(() => {
        el.removeEventListener('pointermove', onPointer)
        el.removeEventListener('pointerleave', reset)
      })
    })

  // —— Challenge card tilt + spotlight ——
  document
    .querySelectorAll<HTMLElement>('.challenge-card, .chroma-card')
    .forEach((card) => {
      const onPointer = (event: PointerEvent) => {
        const box = card.getBoundingClientRect()
        const px = (event.clientX - box.left) / box.width
        const py = (event.clientY - box.top) / box.height
        const rx = (0.5 - py) * 10
        const ry = (px - 0.5) * 12
        card.style.setProperty('--spot-x', `${px * 100}%`)
        card.style.setProperty('--spot-y', `${py * 100}%`)
        gsap.to(card, {
          rotateX: rx,
          rotateY: ry,
          transformPerspective: 900,
          transformOrigin: 'center',
          duration: 0.35,
          ease: 'power3.out',
          overwrite: 'auto',
        })
      }
      const reset = () => {
        gsap.to(card, {
          rotateX: 0,
          rotateY: 0,
          duration: 0.55,
          ease: 'power3.out',
        })
      }
      card.addEventListener('pointermove', onPointer)
      card.addEventListener('pointerleave', reset)
      cleanups.push(() => {
        card.removeEventListener('pointermove', onPointer)
        card.removeEventListener('pointerleave', reset)
      })
    })

  // —— Hero artwork follows the pointer ——
  const art = document.querySelector<HTMLElement>('[data-hero-art]')
  if (art) {
    const onArtMove = (event: PointerEvent) => {
      const box = art.getBoundingClientRect()
      const dx = (event.clientX - (box.left + box.width / 2)) / box.width
      const dy = (event.clientY - (box.top + box.height / 2)) / box.height
      gsap.to(art, {
        x: dx * 18,
        y: dy * 14,
        rotate: dx * 3,
        duration: 0.6,
        ease: 'power3.out',
        overwrite: 'auto',
      })
    }
    const resetArt = () =>
      gsap.to(art, {
        x: 0,
        y: 0,
        rotate: 0,
        duration: 0.8,
        ease: 'power3.out',
      })
    const hero = document.querySelector<HTMLElement>('#about')
    hero?.addEventListener('pointermove', onArtMove)
    hero?.addEventListener('pointerleave', resetArt)
    cleanups.push(() => {
      hero?.removeEventListener('pointermove', onArtMove)
      hero?.removeEventListener('pointerleave', resetArt)
    })
  }

  // —— Prize pool count-up ——
  document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count)
    if (!Number.isFinite(target)) return
    const prefix = el.dataset.countPrefix ?? ''
    const state = { value: 0 }
    ScrollTrigger.create({
      trigger: el,
      start: 'top 85%',
      once: true,
      onEnter: () => {
        state.value = 0
        el.textContent = prefix + '0'
        gsap.to(state, {
          value: target,
          duration: 1.6,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent =
              prefix + Math.round(state.value).toLocaleString('en-MY')
          },
        })
      },
    })
  })

  // —— Final CTA ambient ring breathe ——
  document.querySelectorAll('#register [aria-hidden]').forEach((ring) => {
    gsap.to(ring, {
      scale: 1.06,
      opacity: 0.7,
      duration: 2.8,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
      transformOrigin: '70% 70%',
    })
  })

  return () => cleanups.forEach((fn) => fn())
}
