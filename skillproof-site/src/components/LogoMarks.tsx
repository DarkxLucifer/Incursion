// Three custom SkillProof logo mark variations (interlocking half-seals forming an abstract "S",
// with a small hand-stamp registration notch, in #ff4800 and #111111, readable at 24px).
// Awaiting user selection before applying to Header.tsx.

export function LogoVariationA({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Logo Variation A: Split Ring S"
    >
      {/* Top half-seal arc (orange) curving over into the center spine */}
      <path
        d="M35.5 14.5A13 13 0 0 0 11 19.5C11 26.2 17.5 27.8 24 27.8"
        stroke="#ff4800"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      {/* Hand-stamp notch carved cleanly on outer upper-right edge */}
      <path d="M35.5 7.5L39.5 13L33 14.5L35.5 7.5Z" fill="#fafafa" />
      {/* Bottom half-seal arc (near-black) interlocking underneath */}
      <path
        d="M12.5 33.5A13 13 0 0 0 37 28.5C37 21.8 30.5 20.2 24 20.2"
        stroke="#111111"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      {/* Small registration notch at bottom-left */}
      <rect x="8.5" y="34" width="5.5" height="3.2" rx="1" transform="rotate(-32 8.5 34)" fill="#fafafa" />
    </svg>
  )
}

export function LogoVariationB({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Logo Variation B: Interlocked Disc S"
    >
      {/* Upper half-seal (near-black) */}
      <path
        d="M36 22C36 13.7 29.8 7 21.8 7C14.7 7 9.5 12.1 9.5 18.4C9.5 23.3 13 26.2 19 26.2H31.5C33.8 26.2 35.6 24.4 36 22Z"
        fill="#111111"
      />
      {/* Crisp white hand-stamp notch on top-left */}
      <polygon points="10.5,8.5 17.5,8.5 10.5,15.5" fill="#fafafa" />
      {/* Lower half-seal (orange) */}
      <path
        d="M12 26C12 34.3 18.2 41 26.2 41C33.3 41 38.5 35.9 38.5 29.6C38.5 24.7 35 21.8 29 21.8H16.5C14.2 21.8 12.4 23.6 12 26Z"
        fill="#ff4800"
      />
      {/* Crisp white hand-stamp notch on bottom-right */}
      <polygon points="37.5,39.5 30.5,39.5 37.5,32.5" fill="#fafafa" />
      {/* Flowing negative-space S channel */}
      <path
        d="M33.5 16.5H20.5C17.5 16.5 17.5 21 20.5 21H27.5C30.5 21 30.5 27 27.5 27H14.5"
        stroke="#fafafa"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function LogoVariationC({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Logo Variation C: Notched Stamp S"
    >
      {/* Upper solid D half-seal (orange) tilted slightly like a pressed hand stamp */}
      <path
        d="M36.5 15.5C34.8 9.4 29 5.5 22.3 6.2C14.2 7 8.5 13.7 9.1 20.8C9.6 26.2 14.3 29.2 21.8 28.4L29.5 27.6C32.2 27.3 33.4 25.1 32.3 23.1C31.3 21.2 29.1 20.7 26.6 20.9L20.8 21.5C18.3 21.8 16.5 20.4 16.3 18.3C16.1 15.8 18.2 13.5 21.3 13.2L31.4 12.2L32.8 16.3L36.5 15.5Z"
        fill="#ff4800"
      />
      {/* Lower solid D half-seal (near-black) interlocking underneath */}
      <path
        d="M11.5 32.5C13.2 38.6 19 42.5 25.7 41.8C33.8 41 39.5 34.3 38.9 27.2C38.4 21.8 33.7 18.8 26.2 19.6L18.5 20.4C15.8 20.7 14.6 22.9 15.7 24.9C16.7 26.8 18.9 27.3 21.4 27.1L27.2 26.5C29.7 26.2 31.5 27.6 31.7 29.7C31.9 32.2 29.8 34.5 26.7 34.8L16.6 35.8L15.2 31.7L11.5 32.5Z"
        fill="#111111"
      />
      {/* Center crisp negative-space breathing slit */}
      <path d="M17.5 24H30.5" stroke="#fafafa" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
