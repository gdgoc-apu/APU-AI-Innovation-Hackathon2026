import { Section } from '../../../components/ui/Section'
export function Prizes() {
  return (
    <Section id="prizes" title="Big ideas deserve a stage.">
      <div className="flex flex-wrap items-center justify-between gap-8 rounded-2xl bg-[#f3f5ed] p-8 md:p-12">
        <p className="font-display max-w-sm text-3xl leading-tight font-semibold tracking-tight text-leaf">
          Prizes to be announced
        </p>
        <p className="mt-4 max-w-xl leading-relaxed text-ink/65">
          The confirmed prize pool and judging criteria will be shared before
          registration opens.
        </p>
      </div>
    </Section>
  )
}
