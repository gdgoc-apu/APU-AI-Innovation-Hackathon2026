import { gsap } from 'gsap'

/** Pointer-only depth on decorative artwork. The layout and links never move. */
export function initSiteInteractions() {
  const artwork = document.querySelector<HTMLElement>('[data-hero-depth]')
  if (!artwork) return
  gsap
    .matchMedia()
    .add(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
      () => {
        let bounds = artwork.getBoundingClientRect()
        gsap.set(artwork, {
          transformPerspective: 900,
          transformOrigin: '50% 50%',
        })
        const rotateX = gsap.quickTo(artwork, 'rotationX', {
          duration: 0.5,
          ease: 'power3.out',
        })
        const rotateY = gsap.quickTo(artwork, 'rotationY', {
          duration: 0.5,
          ease: 'power3.out',
        })
        const enter = () => {
          bounds = artwork.getBoundingClientRect()
        }
        const move = (event: PointerEvent) => {
          const x = (event.clientX - bounds.left) / bounds.width - 0.5
          const y = (event.clientY - bounds.top) / bounds.height - 0.5
          rotateX(Math.max(-5, Math.min(5, -y * 10)))
          rotateY(Math.max(-5, Math.min(5, x * 10)))
        }
        const reset = () => {
          rotateX(0)
          rotateY(0)
        }
        artwork.addEventListener('pointerenter', enter)
        artwork.addEventListener('pointermove', move)
        artwork.addEventListener('pointerleave', reset)
        window.addEventListener('blur', reset)
        return () => {
          artwork.removeEventListener('pointerenter', enter)
          artwork.removeEventListener('pointermove', move)
          artwork.removeEventListener('pointerleave', reset)
          window.removeEventListener('blur', reset)
        }
      },
    )
}
