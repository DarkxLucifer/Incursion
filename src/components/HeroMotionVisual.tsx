export function HeroMotionVisual() {
  return (
    <div
      className="relative w-full overflow-hidden rounded-[30px] border border-black/10 bg-[#f0f0f0] aspect-[16/9]"
      aria-label="Animated minimal editorial visual representing session verification"
    >
      {/* Editorial AI-generated base visual */}
      <img
        src="/assets/hero-visual.jpg"
        alt="Minimal architectural brushed aluminum and frosted glass forms representing verified work records"
        className="h-full w-full object-cover"
      />

      {/* Subtle pure-code ambient loop overlay (CSS only, respects prefers-reduced-motion) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* Quiet grid lines */}
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(0,0,0,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.08) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />

        {/* Slow vertical verification scanline */}
        <div
          className="motion-ambient absolute left-0 right-0 h-[1.5px] bg-[#60a8c0]/60"
          style={{
            animation: 'scan-line 8s ease-in-out infinite',
          }}
        />

        {/* Subtle geometric seal pulse on the right side */}
        <div
          className="motion-ambient absolute right-[10%] top-[18%] h-36 w-36 rounded-full border border-black/15"
          style={{
            animation: 'pulse-ring 7s ease-in-out infinite',
          }}
        />
        <div
          className="motion-ambient absolute right-[14%] top-[24%] h-24 w-24 rounded-full border border-[#60a8c0]/45"
          style={{
            animation: 'pulse-ring 7s ease-in-out 1.4s infinite',
          }}
        />
        <span
          className="motion-ambient absolute right-[19%] top-[34%] h-2.5 w-2.5 rounded-full bg-[#ff4800]"
          style={{
            animation: 'drift-bar 6s ease-in-out infinite',
          }}
        />
      </div>
    </div>
  )
}
