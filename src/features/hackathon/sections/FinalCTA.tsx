import { container, heading } from '../../../components/ui/styles'
import { Registration } from '../components/Registration'
import { BrandLogo } from '../../../components/brand/BrandLogo'
export function FinalCTA() {
  return (
    <section
      id="register"
      aria-labelledby="register-title"
      className={`${container} scroll-mt-28 pb-20 pt-8 md:pb-28`}
    >
      <div
        data-reveal-item
        className="relative isolate overflow-hidden rounded-2xl bg-[#edf2ff] px-7 py-12 md:px-14 md:py-16"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -bottom-24 -z-10 size-80 rounded-full border-[40px] border-[#d7ddff] sm:size-96"
        />
        <BrandLogo />
        <h2 id="register-title" className={`${heading} mt-10 max-w-2xl`}>
          Got an idea in your head?
          <br />
          <span className="text-brand">Let’s build it.</span>
        </h2>
        <p className="mt-6 mb-8 max-w-lg leading-relaxed text-ink/75">
          Registration is open. Register through our Google Form to take part in
          the hackathon.
        </p>
        <Registration />
        <p className="mt-5 text-sm leading-relaxed text-ink/75">
          Already registered?{' '}
          <a href="/portal/" className="font-medium text-brand underline">
            Open your team workspace
          </a>{' '}
          to manage your team and project submission.
        </p>
      </div>
    </section>
  )
}
