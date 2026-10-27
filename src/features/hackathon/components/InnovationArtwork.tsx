import { useId } from 'react'

// Instance-scoped IDs allow this artwork to be reused on the same page.
export function InnovationArtwork() {
  const id = useId()
  return (
    <svg
      viewBox="0 0 560 560"
      fill="none"
      aria-hidden="true"
      className="h-auto w-full overflow-visible"
    >
      <defs>
        <linearGradient
          id={`${id}-ribbon`}
          x1="170"
          y1="90"
          x2="410"
          y2="440"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#00ce76" />
          <stop offset=".48" stopColor="#009dff" />
          <stop offset="1" stopColor="#3447ff" />
        </linearGradient>
        <linearGradient
          id={`${id}-disc`}
          x1="200"
          y1="100"
          x2="340"
          y2="250"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#168bff" />
          <stop offset=".5" stopColor="#8a4dff" />
          <stop offset="1" stopColor="#fc3dba" />
        </linearGradient>
        <linearGradient
          id={`${id}-gold`}
          x1="100"
          y1="250"
          x2="300"
          y2="450"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#fff000" />
          <stop offset=".5" stopColor="#ffad00" />
          <stop offset="1" stopColor="#ff633e" />
        </linearGradient>
        <pattern
          id={`${id}-mesh`}
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
        >
          <path d="M22 0H0V22" stroke="#262626" strokeWidth=".7" />
        </pattern>
      </defs>
      <ellipse
        cx="285"
        cy="282"
        rx="228"
        ry="150"
        transform="rotate(-48 285 282)"
        stroke="#333"
        strokeWidth="1"
      />
      <ellipse
        cx="285"
        cy="282"
        rx="200"
        ry="180"
        transform="rotate(20 285 282)"
        stroke="#333"
        strokeWidth=".7"
      />
      <path
        d="M116 313 285 216 450 312 282 410Z"
        fill="#fffef8"
        stroke="#222"
      />
      <path d="M116 313 282 410V472L116 375Z" fill="#fffef8" stroke="#222" />
      <path d="M282 410 450 312V374L282 472Z" fill="#fffef8" stroke="#222" />
      <path d="M116 313 282 410V472L116 375Z" fill={`url(#${id}-mesh)`} />
      <path d="M282 410 450 312V374L282 472Z" fill={`url(#${id}-mesh)`} />
      <path
        d="M167 264 219 234 273 265V356L221 387 167 355Z"
        fill={`url(#${id}-gold)`}
        stroke="#222"
      />
      <path d="M219 234V325L167 355M219 325 273 356" stroke="#222" />
      <path
        d="M253 148C318 102 367 129 367 178V233C367 282 253 305 253 258Z"
        fill="#fffef8"
        stroke="#222"
      />
      <path
        d="M253 148C318 102 367 129 367 178V233C367 282 253 305 253 258Z"
        fill={`url(#${id}-mesh)`}
      />
      <ellipse
        cx="300"
        cy="171"
        rx="68"
        ry="91"
        transform="rotate(31 300 171)"
        fill={`url(#${id}-disc)`}
        stroke="#222"
      />
      <path
        d="M166 184C259 109 459 331 408 433 392 466 354 480 322 459 387 444 379 369 322 296 263 219 212 202 191 218Z"
        fill={`url(#${id}-ribbon)`}
        stroke="#222"
        strokeWidth="1.5"
      />
      <path d="m167 184 24 34M322 459l-20-23" stroke="#222" />
      <circle data-art-pulse cx="140" cy="131" r="8" fill="#00bf75" />
      <circle data-art-pulse cx="371" cy="70" r="8" fill="#ffd52b" />
      <circle data-art-pulse cx="477" cy="249" r="8" fill="#ff3c4a" />
      <circle data-art-pulse cx="145" cy="438" r="8" fill="#ff3c4a" />
      <circle data-art-pulse cx="389" cy="478" r="8" fill="#2085ff" />
      <path
        data-art-pulse
        d="m92 247 4-12 4 12 12 4-12 4-4 12-4-12-12-4Z"
        fill="#8753ff"
      />
    </svg>
  )
}
