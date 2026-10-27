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
        className="relative isolate overflow-hidden rounded-2xl bg-[radial-gradient(at_0%_0%,#9ec5ff_0%,transparent_46%),radial-gradient(at_100%_0%,#ffe08a_0%,transparent_42%),radial-gradient(at_0%_100%,#9ee0b8_0%,transparent_42%),radial-gradient(at_100%_100%,#ffb4ac_0%,transparent_46%),#fffefa] px-7 py-12 md:px-14 md:py-16"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -bottom-24 -z-10 size-80 rounded-full border-[40px] border-brand/20 sm:size-96"
        />
        <BrandLogo />
        <h2 id="register-title" className={`${heading} mt-10 max-w-2xl`}>
          Got an idea in your head?
          <br />
          <span className="text-[#1a56d6]">Let’s build it.</span>
        </h2>
        <p className="mt-6 mb-8 max-w-lg leading-relaxed text-ink/75">
          Registration is open. Complete the Google Form to join the hackathon —
          signing in to the workspace does not register your team.
        </p>
        <Registration />
        <p className="mt-6 max-w-lg text-sm leading-relaxed text-ink/70">
          Already registered?{' '}
          <a href="/portal/" className="font-semibold text-brand underline">
            Open your team workspace
          </a>{' '}
          to create a team and submit your project.
        </p>
      </div>
    </section>
  )
}
