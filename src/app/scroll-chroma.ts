import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

const sectionGlow: Record<string, string> = {
  about: '#4285F4',
  partners: '#FBBC05',
  convergence: '#34A853',
  tracks: '#4285F4',
  timeline: '#FBBC05',
  prizes: '#EA4335',
  community: '#34A853',
  faq: '#4285F4',
  register: '#EA4335',
}

/** Scroll paints the page: drifting color field, a velocity-linked ribbon, words that fill in. */
export function initScrollChroma() {
  if (document.documentElement.dataset.chroma === 'on') return
  document.documentElement.dataset.chroma = 'on'
  gsap.registerPlugin(ScrollTrigger)

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) return

  const field = document.querySelector<HTMLElement>('.chroma-field')
  if (field) {
    const orbs = field.querySelectorAll<HTMLElement>('.chroma-orb')
    gsap.to(orbs, {
      xPercent: (index) => (index % 2 === 0 ? 18 : -16),
      yPercent: (index) => (index % 2 === 0 ? -22 : 26),
      ease: 'none',
      scrollTrigger: {
        trigger: document.documentElement,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.65,
      },
    })
  }

  const ribbons = [...document.querySelectorAll<HTMLElement>('[data-kinetic]')]
  if (ribbons.length) {
    const motions = ribbons.flatMap((ribbon) => {
      const track = ribbon.querySelector<HTMLElement>('.kinetic-ribbon__track')
      const animation = track?.getAnimations()[0]
      if (!track || !animation) return []
      return [{ ribbon, animation }]
    })
    let rate = 0.7
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const motion = motions.find((item) => item.ribbon === entry.target)
        if (!motion) continue
        if (entry.isIntersecting) motion.animation.play()
        else motion.animation.pause()
      }
    })
    for (const motion of motions) observer.observe(motion.ribbon)

    ScrollTrigger.create({
      onUpdate: (self) => {
        const velocity = self.getVelocity()
        const direction = velocity < -80 ? -1 : 1
        const target =
          direction * Math.min(3.2, 0.55 + Math.abs(velocity) / 1400)
        rate += (target - rate) * 0.12
        for (const motion of motions) {
          if (motion.animation.playState === 'paused') continue
          motion.animation.playbackRate = rate
        }
      },
    })
  }

  document
    .querySelectorAll<HTMLElement>('[data-scroll-ink]')
    .forEach((line) => {
      const words = [...line.querySelectorAll<HTMLElement>('span')]
      if (!words.length) return
      ScrollTrigger.create({
        trigger: line,
        start: 'top 78%',
        end: 'top 42%',
        scrub: 0.45,
        onUpdate: (self) => {
          const cursor = self.progress * words.length
          words.forEach((word, index) => {
            const fill = Math.min(1, Math.max(0, cursor - index))
            word.style.setProperty('--fill', fill.toFixed(3))
          })
        },
      })
    })

  let active = ''
  document
    .querySelectorAll<HTMLElement>('main section[id]')
    .forEach((section) => {
      const color = sectionGlow[section.id]
      if (!color) return
      ScrollTrigger.create({
        trigger: section,
        start: 'top 55%',
        end: 'bottom 45%',
        onToggle: (self) => {
          if (!self.isActive || active === color) return
          active = color
          document.documentElement.style.setProperty('--glow', color)
        },
      })
    })
}
