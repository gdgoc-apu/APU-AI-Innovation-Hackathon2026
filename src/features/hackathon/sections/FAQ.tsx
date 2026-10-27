import { faqs, communityLinks } from '../content'
import { Section } from '../../../components/ui/Section'
export function FAQ() {
  return (
    <Section id="faq" title="Questions, answered.">
      <div className="divide-y divide-ink/15 border-y border-ink/15">
        {faqs.map((faq) => (
          <details
            data-reveal-item
            key={faq.id}
            className="faq-item group rounded-lg px-4 py-5 md:px-6 md:py-6"
          >
            <summary className="min-h-11 cursor-pointer content-center rounded-sm pr-4 text-base font-medium transition-colors marker:text-brand hover:text-brand md:text-lg">
              {faq.question}
            </summary>
            <div className="faq-answer overflow-hidden">
              <p className="max-w-3xl pt-4 pb-1 leading-relaxed text-ink/65 md:pt-5">
                {faq.answer}
              </p>
            </div>
          </details>
        ))}
      </div>
      {communityLinks
        .filter((link) => link.platform === 'discord')
        .map((link) => (
          <p
            key={link.url}
            className="mt-6 text-sm leading-relaxed text-ink/75"
          >
            Still have a question?{' '}
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center font-semibold text-brand underline"
            >
              Ask the organisers on Discord
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            .
          </p>
        ))}
    </Section>
  )
}
