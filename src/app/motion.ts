import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { initConvergenceMotion } from './convergence-motion'
import { initScrollChroma } from './scroll-chroma'
import { initSiteInteractions } from './site-interactions'
import { initSculptureScenes } from './sculpture-scenes'

const arrive = 'power3.out'
const soft = 'power2.out'

export function initMotion() {
  if (location.pathname.startsWith('/portal')) return
  gsap.registerPlugin(ScrollTrigger)
  initScrollChroma()
  initConvergenceMotion()
  initSiteInteractions()
  initSculptureScenes()
  const media = gsap.matchMedia()
  const root = document.documentElement
  const splash = document.querySelector<HTMLElement>('.splash')
  const page = document.querySelector<HTMLElement>('#top')
  const skip = document.querySelector<HTMLButtonElement>('.splash__skip')
  const header = document.querySelector<HTMLElement>('header')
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
        const yellow = wash.querySelector('.hero-wash__yellow')
        const green = wash.querySelector('.hero-wash__green')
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
          gsap.to(yellow, {
            xPercent: -28,
            yPercent: 18,
            scale: 1.1,
            duration: 6.4,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
            paused: true,
          }),
          gsap.to(green, {
            xPercent: 24,
            yPercent: -20,
            scale: 1.06,
            duration: 8,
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

        // Soft parallax on the wash as the hero scrolls past.
        gsap.to([blue, pink, yellow, green], {
          yPercent: (index) => (index % 2 === 0 ? 18 : -14),
          ease: 'none',
          scrollTrigger: {
            trigger: heroSection,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.55,
          },
        })
      }

      const hero = gsap.timeline({ paused: true, defaults: { ease: arrive } })
      if (!location.hash && window.scrollY < 100) {
        const eyebrow = document.querySelector('[data-hero-eyebrow]')
        const title = document.querySelector('[data-hero-title], main h1')
        const copy = document.querySelectorAll('[data-hero-copy]')
        const artwork = document.querySelector('[data-hero-art]')
        const metaItems = document.querySelectorAll('[data-hero-meta-item]')

        if (eyebrow)
          hero.fromTo(
            eyebrow,
            { y: 14, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.55,
              immediateRender: false,
              clearProps: 'all',
            },
            0,
          )
        if (title)
          hero.fromTo(
            title,
            { y: 36, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.95,
              immediateRender: false,
              clearProps: 'all',
            },
            0.08,
          )
        if (copy.length)
          hero.fromTo(
            copy,
            { y: 22, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              stagger: 0.09,
              duration: 0.75,
              immediateRender: false,
              clearProps: 'all',
            },
            0.22,
          )
        if (artwork)
          hero.fromTo(
            artwork,
            { scale: 0.92, y: 28, opacity: 0, rotate: -2 },
            {
              scale: 1,
              y: 0,
              opacity: 1,
              rotate: 0,
              duration: 1.15,
              ease: 'power3.out',
              immediateRender: false,
              clearProps: 'all',
            },
            0.12,
          )
        if (metaItems.length)
          hero.fromTo(
            metaItems,
            { y: 16, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              stagger: 0.08,
              duration: 0.55,
              immediateRender: false,
              clearProps: 'all',
            },
            0.55,
          )
        if (header)
          hero.fromTo(
            header,
            { y: -12, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.55,
              immediateRender: false,
              clearProps: 'all',
            },
            0.35,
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

        // Keep the page slightly scaled under the veil so the handoff feels connected.
        gsap.set(page, { scale: 0.985, transformOrigin: '50% 0%' })

        entrance = gsap
          .timeline({ defaults: { ease: arrive }, onComplete: release })
          .from(
            '.splash__neuron',
            { scale: 0.88, opacity: 0, duration: 0.55 },
            0,
          )
          .from(
            '[data-splash-wordmark], .splash__caption',
            { opacity: 0, y: 12, stagger: 0.08, duration: 0.45 },
            0.14,
          )
          .from('.splash__skip', { opacity: 0, y: 8, duration: 0.35 }, 0.28)
          .to(
            '[data-neural-orbit]',
            {
              rotation: 280,
              svgOrigin: '160 160',
              duration: 1.7,
              ease: 'power1.inOut',
            },
            0,
          )
          .from('[data-splash-mark]', { opacity: 0, duration: 0.45 }, 0)
          .to(
            '[data-splash-wordmark], .splash__caption, .splash__skip',
            { opacity: 0, y: -10, duration: 0.32, ease: soft },
            0.95,
          )
          .to(
            '.splash__neuron',
            { scale: 1.22, opacity: 0, duration: 0.7, ease: 'power2.inOut' },
            1.05,
          )
          .to(
            '.splash__veil',
            { opacity: 0, duration: 0.9, ease: 'power2.inOut' },
            1.1,
          )
          .to(
            page,
            {
              scale: 1,
              duration: 0.95,
              ease: 'power3.out',
              clearProps: 'transform',
            },
            1.12,
          )
          // Hero choreography begins as the veil clears.
          .add(hero, 1.15)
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
                duration: 0.95,
                ease: 'power3.inOut',
              },
              1.05,
            )
            .call(
              () => {
                root.dataset.splashDocked = ''
              },
              [],
              1.95,
            )
            .set(mark, { opacity: 0 }, 1.95)
        } else
          entrance.to('[data-splash-mark]', { opacity: 0, duration: 0.4 }, 1.1)
      } else {
        release()
        hero.play()
      }

      // Header gains elevation after leaving the top of the page.
      if (header) {
        ScrollTrigger.create({
          start: 24,
          onUpdate: (self) => {
            if (self.scroll() > 24) header.dataset.elevated = ''
            else delete header.dataset.elevated
          },
        })
      }

      // Soft pulse on hero artwork nodes once the entrance finishes.
      const artPulses = document.querySelectorAll('[data-art-pulse]')
      const startArtPulse = () => {
        if (!artPulses.length) return
        gsap.to(artPulses, {
          scale: 1.22,
          transformOrigin: '50% 50%',
          duration: 1.15,
          stagger: { each: 0.18, repeat: -1, yoyo: true },
          ease: 'sine.inOut',
        })
      }
      if (hero.getChildren().length)
        hero.eventCallback('onComplete', startArtPulse)
      else startArtPulse()

      // Event / community page intros.
      const pageIntro = document.querySelectorAll('[data-page-intro]')
      if (pageIntro.length)
        gsap.fromTo(
          pageIntro,
          { y: 22, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            stagger: 0.1,
            duration: 0.8,
            ease: arrive,
            clearProps: 'all',
            delay: 0.05,
          },
        )

      // Footer rises in as the user reaches the end.
      const footer = document.querySelector('footer')
      if (footer)
        gsap.fromTo(
          footer,
          { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.85,
            ease: soft,
            clearProps: 'all',
            scrollTrigger: {
              trigger: footer,
              start: 'top 96%',
              once: true,
              fastScrollEnd: true,
            },
          },
        )

      const desktop = window.matchMedia('(min-width: 768px)').matches
      for (const section of document.querySelectorAll<HTMLElement>(
        'main section:not(#about)',
      )) {
        const heading = section.querySelector('[data-reveal-heading]')
        const support = section.querySelector('[data-reveal-support]')

        if (heading)
          gsap.fromTo(
            heading,
            { y: 28, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.95,
              ease: soft,
              clearProps: 'all',
              scrollTrigger: {
                trigger: heading,
                start: 'top 88%',
                once: true,
                fastScrollEnd: true,
              },
            },
          )

        if (support)
          gsap.fromTo(
            support,
            { y: 18, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.75,
              ease: soft,
              clearProps: 'all',
              scrollTrigger: {
                trigger: support,
                start: 'top 90%',
                once: true,
                fastScrollEnd: true,
              },
            },
          )

        const items = [
          ...(section.matches('[data-reveal-item]') ? [section] : []),
          ...section.querySelectorAll<HTMLElement>('[data-reveal-item]'),
        ].filter(
          (item, index, list) =>
            list.indexOf(item) === index && item.closest('section') === section,
        )
        items.forEach((item, index) => {
          const reveal = gsap
            .timeline({
              defaults: { ease: soft },
              scrollTrigger: {
                trigger: item,
                start: 'top 90%',
                once: true,
                fastScrollEnd: true,
              },
            })
            .fromTo(
              item,
              {
                y: desktop ? 40 : 28,
                opacity: 0,
                scale: desktop ? 0.985 : 1,
              },
              {
                y: 0,
                opacity: 1,
                scale: 1,
                duration: desktop ? 1.05 : 0.85,
                delay: Math.min(index * (desktop ? 0.12 : 0.05), 0.4),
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
                duration: 0.9,
                clearProps: 'transform',
              },
              0.15,
            )

          if (section.id === 'register') {
            const ring = item.querySelector('[aria-hidden]')
            if (ring)
              reveal.fromTo(
                ring,
                { scale: 0.82, opacity: 0.35 },
                {
                  scale: 1,
                  opacity: 1,
                  duration: 1.2,
                  clearProps: 'transform,opacity',
                },
                0.05,
              )
          }

          if (section.id === 'prizes') {
            const trophy = item.querySelector('.prize-trophy')
            if (trophy)
              reveal.fromTo(
                trophy,
                { y: 18, scale: 0.92, opacity: 0 },
                {
                  y: 0,
                  scale: 1,
                  opacity: 1,
                  duration: 0.85,
                  clearProps: 'all',
                },
                0,
              )
          }

          if (section.id === 'tracks') {
            const art = item.querySelector('.challenge-card__art')
            if (art)
              reveal.fromTo(
                art,
                { rotate: -12, scale: 0.85, opacity: 0 },
                {
                  rotate: 0,
                  scale: 1,
                  opacity: 1,
                  duration: 0.9,
                  clearProps: 'all',
                },
                0.05,
              )
          }

          const finishOnFocus = () => reveal.progress(1)
          item.addEventListener('focusin', finishOnFocus)
          removeListeners.push(() =>
            item.removeEventListener('focusin', finishOnFocus),
          )
        })
      }

      // Subtle float on prize trophies after they enter view.
      document.querySelectorAll('.prize-trophy').forEach((trophy, index) => {
        ScrollTrigger.create({
          trigger: trophy,
          start: 'top 85%',
          once: true,
          onEnter: () => {
            gsap.to(trophy, {
              y: index === 0 ? -6 : -4,
              duration: 2.6 + index * 0.15,
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
              delay: 0.45,
            })
          },
        })
      })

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
                    duration: 0.34,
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
                  duration: 0.26,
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
          { opacity: 0, y: -8 },
          {
            opacity: 1,
            y: 0,
            duration: 0.32,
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
