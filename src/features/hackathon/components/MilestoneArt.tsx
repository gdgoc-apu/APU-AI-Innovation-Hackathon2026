import type { ReactNode } from 'react'

// Small companions to the hero's InnovationArtwork: same ink outlines, mesh
// texture, gradients and confetti dots, one object per milestone. Outlines use
// currentColor and paper surfaces use --paper so they also sit on a dark card.
const paper = { fill: 'var(--paper)' }
const mesh = 'url(#tl-mesh)'
const outline = {
  stroke: 'currentColor',
  strokeWidth: 1.2,
  strokeLinejoin: 'round',
} as const

export function MilestoneArtDefs() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <defs>
        <linearGradient id="tl-ribbon" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#00ce76" />
          <stop offset=".48" stopColor="#009dff" />
          <stop offset="1" stopColor="#3447ff" />
        </linearGradient>
        <linearGradient id="tl-disc" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#168bff" />
          <stop offset=".5" stopColor="#8a4dff" />
          <stop offset="1" stopColor="#fc3dba" />
        </linearGradient>
        <linearGradient id="tl-gold" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff000" />
          <stop offset=".5" stopColor="#ffad00" />
          <stop offset="1" stopColor="#ff633e" />
        </linearGradient>
        <pattern
          id="tl-mesh"
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M9 0H0V9"
            stroke="currentColor"
            strokeWidth=".5"
            opacity=".18"
          />
        </pattern>
      </defs>
    </svg>
  )
}

const sparkle = (x: number, y: number, r: number, fill: string) => (
  <path
    d={`M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3}-${r * 0.7} ${r * 0.3}-${r * 0.3} ${r * 0.7}-${r * 0.3}-${r * 0.7}-${r * 0.7}-${r * 0.3} ${r * 0.7}-${r * 0.3}Z`}
    fill={fill}
  />
)

const art: Record<string, ReactNode> = {
  // Registration opens: the sign-up form and a pencil.
  promotion: (
    <>
      <rect
        x="22"
        y="12"
        width="62"
        height="88"
        rx="6"
        style={paper}
        {...outline}
      />
      <path
        d="M22 18a6 6 0 0 1 6-6h50a6 6 0 0 1 6 6v10H22Z"
        fill="url(#tl-ribbon)"
        {...outline}
      />
      <path
        d="M32 42h42M32 56h42M32 70h26"
        {...outline}
        strokeWidth=".9"
        strokeLinecap="round"
      />
      <rect
        x="32"
        y="80"
        width="10"
        height="10"
        rx="2"
        fill="url(#tl-disc)"
        {...outline}
      />
      <path
        d="m34.5 85 2 2 3.5-4"
        stroke="#fff"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M74 106 70 96 100 66 110 76 80 106Z"
        fill="url(#tl-gold)"
        {...outline}
      />
      <path d="M70 96 80 106 68 109Z" style={paper} {...outline} />
      <path d="m96 70 10 10" {...outline} />
      <circle cx="104" cy="34" r="4" fill="#ff3c4a" />
      {sparkle(12, 60, 7, '#8753ff')}
    </>
  ),
  // Briefing & Gemini training: the briefing screen, Gemini spark on it.
  briefing: (
    <>
      <rect
        x="12"
        y="14"
        width="96"
        height="62"
        rx="5"
        style={paper}
        {...outline}
      />
      <rect x="12" y="14" width="96" height="62" rx="5" fill={mesh} />
      <path
        d="M60 22C61.6 37 68 43.4 83 45 68 46.6 61.6 53 60 68 58.4 53 52 46.6 37 45 52 43.4 58.4 37 60 22Z"
        fill="url(#tl-disc)"
        {...outline}
      />
      <path
        d="M60 76v14M60 90 44 108M60 90 76 108"
        {...outline}
        strokeLinecap="round"
      />
      <rect
        x="54"
        y="8"
        width="12"
        height="6"
        rx="2"
        style={paper}
        {...outline}
      />
      {sparkle(96, 32, 6, '#ffd52b')}
      <circle cx="24" cy="98" r="4" fill="#00bf75" />
      <circle cx="100" cy="98" r="3.5" fill="#ff3c4a" />
    </>
  ),
  // Registration closes: an hourglass running out.
  'registration-closes': (
    <>
      <path
        d="M38 20C38 44 58 50 58 60 58 70 38 76 38 100H82C82 76 62 70 62 60 62 50 82 44 82 20Z"
        style={paper}
        {...outline}
      />
      <path
        d="M38 20C38 44 58 50 58 60 58 70 38 76 38 100H82C82 76 62 70 62 60 62 50 82 44 82 20Z"
        fill={mesh}
      />
      <path
        d="M46 36H74C71 46 62 50 60 56 58 50 49 46 46 36Z"
        fill="url(#tl-gold)"
      />
      <path
        d="M42 100C44 86 58 82 60 72 62 82 76 86 78 100Z"
        fill="url(#tl-gold)"
        {...outline}
        strokeWidth=".9"
      />
      <path
        d="M60 58V74"
        stroke="#ffad00"
        strokeWidth="1.5"
        strokeDasharray="2 3"
      />
      <rect
        x="30"
        y="14"
        width="60"
        height="7"
        rx="3.5"
        fill="url(#tl-ribbon)"
        {...outline}
      />
      <rect
        x="30"
        y="99"
        width="60"
        height="7"
        rx="3.5"
        fill="url(#tl-ribbon)"
        {...outline}
      />
      <circle cx="104" cy="44" r="4" fill="#ff3c4a" />
      {sparkle(18, 70, 8, '#8753ff')}
    </>
  ),
  // Prototype submission: a laptop uploading the prototype.
  submission: (
    <>
      <rect
        x="22"
        y="22"
        width="76"
        height="54"
        rx="5"
        style={paper}
        {...outline}
      />
      <rect x="22" y="22" width="76" height="54" rx="5" fill={mesh} />
      <path d="M10 82h100l-6 12H16Z" style={paper} {...outline} />
      <path d="M50 82h20l-2 4H52Z" fill="currentColor" opacity=".35" />
      <circle cx="60" cy="49" r="16" fill="url(#tl-disc)" {...outline} />
      <path
        d="M60 57V41m-6 6 6-6 6 6"
        stroke="#fff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="40"
        y="100"
        width="40"
        height="6"
        rx="3"
        fill="url(#tl-gold)"
        {...outline}
      />
      <circle cx="12" cy="40" r="4" fill="#2085ff" />
      {sparkle(108, 26, 7, '#00bf75')}
    </>
  ),
  // Submission assessment: a scored entry under the magnifier.
  assessment: (
    <>
      <rect
        x="14"
        y="10"
        width="58"
        height="80"
        rx="5"
        style={paper}
        {...outline}
      />
      <rect x="14" y="10" width="58" height="80" rx="5" fill={mesh} />
      <path
        d="M24 26h30M24 38h38M24 50h22"
        {...outline}
        strokeWidth=".9"
        strokeLinecap="round"
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M${28 + i * 8} 66l1.5 3.2 3.5.4-2.6 2.4.7 3.5-3.1-1.8-3.1 1.8.7-3.5-2.6-2.4 3.5-.4Z`}
          fill={i < 4 ? 'url(#tl-gold)' : 'none'}
          {...outline}
          strokeWidth=".7"
        />
      ))}
      <circle
        cx="80"
        cy="76"
        r="20"
        style={paper}
        fillOpacity=".55"
        stroke="url(#tl-ribbon)"
        strokeWidth="6"
      />
      <circle cx="80" cy="76" r="23" {...outline} strokeWidth=".9" />
      <path
        d="m72 76 6 6 10-11"
        {...outline}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="m96 92 12 12"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
      />
      {sparkle(100, 22, 8, '#8753ff')}
    </>
  ),
  // Top 5 announcement: a trophy for the top five teams.
  announcement: (
    <>
      <path
        d="M40 30H28c0 16 6 24 16 26M80 30h12c0 16-6 24-16 26"
        {...outline}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M38 14h44v28c0 16-10 26-22 26S38 58 38 42Z"
        fill="url(#tl-gold)"
        {...outline}
      />
      <text
        x="60"
        y="48"
        textAnchor="middle"
        fontSize="26"
        fontWeight="700"
        fill="#191919"
        fontFamily="DM Sans, sans-serif"
      >
        5
      </text>
      <rect x="54" y="68" width="12" height="14" style={paper} {...outline} />
      <rect
        x="40"
        y="82"
        width="40"
        height="10"
        rx="2"
        style={paper}
        {...outline}
      />
      <rect x="40" y="82" width="40" height="10" rx="2" fill={mesh} />
      <rect
        x="32"
        y="92"
        width="56"
        height="14"
        rx="3"
        fill="url(#tl-ribbon)"
        {...outline}
      />
      {sparkle(100, 18, 9, '#8753ff')}
      {sparkle(18, 20, 6, '#ff3c4a')}
      <circle cx="104" cy="70" r="4" fill="#2085ff" />
      <circle cx="16" cy="76" r="3.5" fill="#00bf75" />
    </>
  ),
}

export function MilestoneArt({
  id,
  className,
}: {
  id: string
  className?: string
}) {
  if (!art[id]) return null
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      fill="none"
      className={className}
    >
      {art[id]}
    </svg>
  )
}
