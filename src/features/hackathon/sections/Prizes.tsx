import type { CSSProperties } from 'react'
import { Section } from '../../../components/ui/Section'
import { prizePool, prizes } from '../content'

const podium = [
  {
    ...prizes[0],
    rank: 1,
    position: 'first',
    fill: '#f0c14d',
    light: '#fff3c4',
    ink: '#5c4300',
  },
  {
    ...prizes[1],
    rank: 2,
    position: 'second',
    fill: '#7eb0f5',
    light: '#d6e6ff',
    ink: '#14357a',
  },
  {
    ...prizes[2],
    rank: 3,
    position: 'third',
    fill: '#ff9b92',
    light: '#ffd9d4',
    ink: '#8a241c',
  },
] as const

type PodiumAward = (typeof podium)[number]

function PrizeTrophy({ award }: { award: PodiumAward }) {
  return (
    <svg
      className="prize-trophy"
      viewBox="0 0 200 220"
      fill="none"
      color={award.ink}
      aria-hidden="true"
    >
      {award.rank === 1 && (
        <g strokeWidth="1">
          <ellipse
            cx="100"
            cy="96"
            rx="96"
            ry="48"
            transform="rotate(-29 100 96)"
            stroke="#baa1de"
          />
          <circle cx="18" cy="138" r="5" fill="#a888d3" stroke="none" />
          <circle cx="176" cy="50" r="5" fill="#d9a8cf" stroke="none" />
        </g>
      )}
      <ellipse cx="100" cy="207" rx="64" ry="9" fill={award.light} />
      <g
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M57 45H29v23c0 27 15 42 43 47m71-70h28v23c0 27-15 42-43 47"
          fill={award.light}
        />
        <path d="M92 134h16v35l19 16H73l19-16Z" fill={award.fill} />
        <path
          d="M54 29h92v47c0 37-18 61-46 61S54 113 54 76V29Z"
          fill={award.fill}
        />
        <path
          d="M65 40h70v35c0 29-13 48-35 48S65 104 65 75V40Z"
          fill={award.light}
          stroke="none"
        />
        <path d="M67 185h66l9 14H58Z" fill={award.fill} />
        <path d="M48 29h104" />
      </g>
      <text
        x="100"
        y="94"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="inherit"
        fontWeight="600"
        fontSize="43"
      >
        {award.rank}
      </text>
    </svg>
  )
}

export function Prizes() {
  return (
    <Section id="prizes" title="Prize pool.">
      <div data-reveal-item className="prize-total">
        <p
          className="prize-total__amount font-display"
          data-count={prizePool}
          data-count-prefix="RM"
        >
          RM{prizePool.toLocaleString('en-MY')}
        </p>
        <p className="mt-3 text-base text-ink/65 sm:mt-4 sm:text-xl">
          in cash prizes across five awards
        </p>
      </div>
      <ol className="prize-podium" aria-label="Top three cash prizes">
        {podium.map((award) => (
          <li
            data-reveal-item
            key={award.place}
            className={`prize-podium__entry prize-podium__entry--${award.position}`}
            style={
              {
                '--prize-fill': award.light,
                '--prize-ink': award.ink,
                '--prize-border': award.fill,
              } as CSSProperties
            }
          >
            <PrizeTrophy award={award} />
            <div className="prize-podium__step">
              <h3 className="prize-podium__place">{award.place}</h3>
              <p
                className="prize-podium__amount font-display"
                style={{ color: award.ink }}
              >
                RM{award.amount.toLocaleString('en-MY')}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <p
        data-reveal-item
        className="prize-honours__label text-sm font-medium tracking-wide text-ink/60 uppercase"
      >
        Consolation prizes
      </p>
      <ol
        start={4}
        className="prize-honours"
        aria-label="Consolation prizes: fourth and fifth place"
      >
        {prizes.slice(3).map((award, index) => (
          <li
            data-reveal-item
            key={award.place}
            className="prize-honours__entry"
          >
            <svg
              className={index === 0 ? 'text-[#14357a]' : 'text-[#0c4a28]'}
              width="40"
              height="48"
              viewBox="0 0 40 48"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="m14 22-8-17h10l4 10 4-10h10l-8 17"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
              <circle
                cx="20"
                cy="31"
                r="14"
                fill={index === 0 ? '#d6e6ff' : '#d7f5e3'}
                stroke="currentColor"
                strokeWidth="1.3"
              />
              <text
                x="20"
                y="36"
                textAnchor="middle"
                fill="currentColor"
                fontSize="14"
                fontFamily="inherit"
                fontWeight="600"
              >
                {index + 4}
              </text>
            </svg>
            <div>
              <h3 className="text-sm font-medium text-ink/70">{award.place}</h3>
              <p className="font-display mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                RM{award.amount.toLocaleString('en-MY')}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  )
}
