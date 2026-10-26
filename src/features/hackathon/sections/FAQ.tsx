import { faqs } from '../content'
import { Section } from '../../../components/ui/Section'
export function FAQ() {
  return (
    <Section id="faq" title="Questions, answered.">
      <div className="divide-y divide-ink/15 border-y border-ink/15">
        {faqs.map((faq) => (
          <details data-reveal-item key={faq.id} className="group py-6">
            <summary className="min-h-11 cursor-pointer content-center rounded-sm pr-4 text-lg font-medium marker:text-brand hover:text-brand">
              {faq.question}
            </summary>
            <div className="faq-answer overflow-hidden">
              <p className="max-w-3xl pt-5 pb-1 leading-relaxed text-ink/65">
                {faq.answer}
              </p>
            </div>
          </details>
        ))}
      </div>
    </Section>
  )
}
