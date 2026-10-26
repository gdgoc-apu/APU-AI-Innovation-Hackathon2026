import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

const arrive = 'power3.out'

export function initMotion() {
  if (location.pathname.startsWith('/portal')) return
  gsap.registerPlugin(ScrollTrigger)
  const media = gsap.matchMedia()
  const root = document.documentElement
  const splash = document.querySelector<HTMLElement>('.splash')
  const page = document.querySelector<HTMLElement>('#top')
  const skip = document.querySelector<HTMLButtonElement>('.splash__skip')
  const headerMark = document.querySelector<SVGElement>('header a svg')
  let introRunning = false

  const release = () => {
    introRunning = false
    delete root.dataset.splashPending
    delete root.dataset.splashDocked
    if (page) page.inert = false
    if (splash?.contains(document.activeElement)) skip?.blur()
    splash?.setAttribute('aria-hidden', 'true')
  }
  let dismiss = release
  skip?.addEventListener('click', () => dismiss())
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dismiss()
  })
  window.addEventListener('apu:intro-release', () => {
    if (introRunning) dismiss()
  })
  window.addEventListener('pagehide', () => dismiss())
  window.addEventListener('resize', () => {
    if (introRunning) dismiss()
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      release()
      ScrollTrigger.refresh()
    }
  })

  media.add('(prefers-reduced-motion: reduce)', release)
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const removeListeners: (() => void)[] = []
    const context = gsap.context(() => {
      const wash = document.querySelector('.hero-wash')
      const heroSection = document.querySelector('#about')
      if (wash && heroSection) {
        const blue = wash.querySelector('.hero-wash__blue')
        const pink = wash.querySelector('.hero-wash__pink')
        const drift = [
          gsap.to(blue, {
            xPercent: -50,
            yPercent: 30,
            scale: 1.08,
            duration: 5.5,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
            paused: true,
          }),
          gsap.to(pink, {
            xPercent: 52,
            yPercent: -36,
            scale: 1.12,
            duration: 7,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
            paused: true,
          }),
        ]
        let inView = false
        const syncDrift = () =>
          drift.forEach((tween) => tween.paused(!inView || document.hidden))
        const observer = new IntersectionObserver(([entry]) => {
          if (!entry) return
          inView = entry.isIntersecting
          syncDrift()
        })
        observer.observe(heroSection)
        document.addEventListener('visibilitychange', syncDrift)
        removeListeners.push(() => {
          observer.disconnect()
          document.removeEventListener('visibilitychange', syncDrift)
        })
      }

      const hero = gsap.timeline({ paused: true, defaults: { ease: arrive } })
      if (!location.hash && window.scrollY < 100) {
        const title = document.querySelector('main h1')
        const copy = document.querySelectorAll('[data-hero-copy]')
        const artwork = document.querySelector('[data-hero-art]')
        if (title)
          hero.fromTo(
            title,
            { y: 24, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.85,
              immediateRender: false,
              clearProps: 'all',
            },
            0,
          )
        if (copy.length)
          hero.fromTo(
            copy,
            { y: 16, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              stagger: 0.07,
              duration: 0.7,
              immediateRender: false,
              clearProps: 'all',
            },
            0.1,
          )
        if (artwork)
          hero.fromTo(
            artwork,
            { scale: 0.96, y: 14, opacity: 0 },
            {
              scale: 1,
              y: 0,
              opacity: 1,
              duration: 1.05,
              immediateRender: false,
              clearProps: 'all',
            },
            0,
          )
      }

      let entrance: gsap.core.Timeline | undefined
      dismiss = () => {
        entrance?.kill()
        hero.progress(1).pause()
        release()
      }

      if (root.hasAttribute('data-splash-pending') && splash && page) {
        introRunning = true
        page.inert = true
        splash.removeAttribute('aria-hidden')
        try {
          sessionStorage.setItem('apu-intro-seen', '1')
        } catch {
          /* Optional storage. */
        }
        const mark = document.querySelector<SVGElement>(
          '[data-splash-mark] svg',
        )
        entrance = gsap
          .timeline({ defaults: { ease: arrive }, onComplete: release })
          .from(
            '.splash__neuron',
            { scale: 0.9, opacity: 0, duration: 0.45 },
            0,
          )
          .from(
            '[data-splash-wordmark], .splash__caption',
            { opacity: 0, y: 8, stagger: 0.06, duration: 0.4 },
            0.12,
          )
          .to(
            '[data-neural-orbit]',
            {
              rotation: 240,
              svgOrigin: '160 160',
              duration: 1.55,
              ease: 'power1.inOut',
            },
            0,
          )
          .from('[data-splash-mark]', { opacity: 0, duration: 0.4 }, 0)
          .to(
            '[data-splash-wordmark], .splash__caption, .splash__skip',
            { opacity: 0, y: -6, duration: 0.25 },
            0.85,
          )
          .to(
            '.splash__neuron',
            { scale: 1.16, opacity: 0, duration: 0.6 },
            0.95,
          )
          .to(
            '.splash__veil',
            { opacity: 0, duration: 0.7, ease: 'power2.inOut' },
            1,
          )
          // The hero is already moving as the white veil recedes.
          .add(hero, 1.02)
        hero.paused(false)

        if (mark && headerMark) {
          const from = mark.getBoundingClientRect()
          const to = headerMark.getBoundingClientRect()
          entrance
            .to(
              mark,
              {
                x: to.left + to.width / 2 - from.left - from.width / 2,
                y: to.top + to.height / 2 - from.top - from.height / 2,
                scale: to.width / from.width,
                duration: 0.85,
                ease: 'power3.inOut',
              },
              0.95,
            )
            .call(
              () => {
                root.dataset.splashDocked = ''
              },
              [],
              1.8,
            )
            .set(mark, { opacity: 0 }, 1.8)
        } else
          entrance.to('[data-splash-mark]', { opacity: 0, duration: 0.35 }, 1)
      } else {
        release()
        hero.play()
      }

      // Each section enters on its own: heading first, then individual pieces.
      // The server-rendered default stays visible if JavaScript is unavailable.
      const desktop = window.matchMedia('(min-width: 768px)').matches
      for (const section of document.querySelectorAll<HTMLElement>(
        'main > section:not(#about)',
      )) {
        const heading = section.querySelector('[data-reveal-heading]')
        if (heading)
          gsap.fromTo(
            heading,
            { y: 22, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 1.15,
              ease: 'power2.out',
              clearProps: 'all',
              scrollTrigger: {
                trigger: heading,
                start: 'top 90%',
                once: true,
                fastScrollEnd: true,
              },
            },
          )

        section
          .querySelectorAll<HTMLElement>('[data-reveal-item]')
          .forEach((item, index) => {
            const reveal = gsap
              .timeline({
                defaults: { ease: 'power2.out' },
                scrollTrigger: {
                  trigger: item,
                  start: 'top 91%',
                  once: true,
                  fastScrollEnd: true,
                },
              })
              .fromTo(
                item,
                { y: 32, opacity: 0 },
                {
                  y: 0,
                  opacity: 1,
                  duration: 1.35,
                  delay: Math.min(index * (desktop ? 0.18 : 0.06), 0.45),
                  clearProps: 'all',
                },
              )
            const lines = item.querySelectorAll('[data-connection-line]')
            if (lines.length)
              reveal.fromTo(
                lines,
                { scaleX: 0 },
                {
                  scaleX: 1,
                  duration: 1.1,
                  clearProps: 'transform',
                },
                0.2,
              )
            if (section.id === 'register') {
              const ring = item.querySelector('[aria-hidden]')
              if (ring)
                reveal.fromTo(
                  ring,
                  { scale: 0.85 },
                  {
                    scale: 1,
                    duration: 1.35,
                    clearProps: 'transform',
                  },
                  0.1,
                )
            }
            // Keyboard navigation should never wait for an entrance to finish.
            const finishOnFocus = () => reveal.progress(1)
            item.addEventListener('focusin', finishOnFocus)
            removeListeners.push(() =>
              item.removeEventListener('focusin', finishOnFocus),
            )
          })
      }

      // Keep native disclosure semantics; animate the actual space in both directions.
      document
        .querySelectorAll<HTMLDetailsElement>('details')
        .forEach((details) => {
          const summary = details.querySelector('summary')
          const answer = details.querySelector<HTMLElement>('.faq-answer')
          if (!summary || !answer) return
          let expanded = details.open
          const onClick = (event: MouseEvent) => {
            event.preventDefault()
            expanded = !expanded
            context.add(() => {
              gsap.killTweensOf(answer)
              if (expanded) {
                const height = details.open
                  ? answer.getBoundingClientRect().height
                  : 0
                details.open = true
                gsap.fromTo(
                  answer,
                  { height, opacity: height ? 1 : 0 },
                  {
                    height: answer.scrollHeight,
                    opacity: 1,
                    duration: 0.32,
                    ease: arrive,
                    onComplete: () => {
                      gsap.set(answer, { clearProps: 'height,opacity' })
                      ScrollTrigger.refresh()
                    },
                  },
                )
              } else {
                gsap.to(answer, {
                  height: 0,
                  opacity: 0,
                  duration: 0.24,
                  ease: 'power2.inOut',
                  onComplete: () => {
                    details.open = false
                    gsap.set(answer, { clearProps: 'height,opacity' })
                    ScrollTrigger.refresh()
                  },
                })
              }
            })
          }
          summary.addEventListener('click', onClick)
          removeListeners.push(() => {
            summary.removeEventListener('click', onClick)
            details.open = expanded
          })
        })
    })

    const menu = document.querySelector<HTMLElement>('#primary-menu')
    const observer = new MutationObserver(() => {
      if (
        !menu ||
        getComputedStyle(menu).position !== 'absolute' ||
        getComputedStyle(menu).display === 'none'
      )
        return
      context.add(() => {
        gsap.fromTo(
          menu,
          { opacity: 0, y: -6 },
          {
            opacity: 1,
            y: 0,
            duration: 0.28,
            ease: arrive,
            overwrite: true,
            clearProps: 'all',
          },
        )
      })
    })
    if (menu)
      observer.observe(menu, { attributes: true, attributeFilter: ['class'] })
    return () => {
      observer.disconnect()
      removeListeners.forEach((remove) => remove())
      dismiss()
      context.revert()
      dismiss = release
    }
  })
}
