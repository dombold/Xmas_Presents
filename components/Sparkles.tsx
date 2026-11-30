// Decorative gold sparkles for the Birthdays banner. Positions are fixed per index (no randomness
// during render); the animation only uses transform/opacity. Hidden for reduced motion.
const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 41 + 7) % 100,
  top: (i * 29 + 11) % 90,
  size: 6 + ((i * 5) % 9), // 6–14px
  duration: 2.4 + ((i * 7) % 5) * 0.45, // 2.4–4.2s
  delay: -((i * 11) % 9) * 0.4,
}));

export default function Sparkles() {
  return (
    <div aria-hidden className="sparkles pointer-events-none absolute inset-0 overflow-hidden">
      {SPARKS.map((s, i) => (
        <svg
          key={i}
          viewBox="0 0 10 10"
          className="sparkle"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            animationDuration: `${s.duration}s`,
            animationDelay: `${s.delay}s`,
          }}
        >
          <path d="M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z" fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}
