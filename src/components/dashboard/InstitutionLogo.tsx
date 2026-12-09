import { Link } from "@tanstack/react-router";

export function InstitutionLogo() {
  return (
    <Link
      to="/"
      aria-label="На головну вкладку — Випадки"
      title="На головну вкладку — Випадки"
      className="isolate flex h-[66px] w-[142px] shrink-0 items-center justify-center bg-header p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="relative block h-[66px] w-[132px] shrink-0">
        <img
          src="/tockph-logo.webp"
          alt="Тернопільський обласний центр контролю та профілактики хвороб МОЗ України"
          className="h-full w-full object-contain mix-blend-screen"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 400 200"
          className="pointer-events-none absolute inset-0 h-full w-full"
          preserveAspectRatio="none"
        >
          <text
            x="178"
            y="136"
            fill="#ffffff"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="40"
            fontWeight="900"
            letterSpacing="0"
            textLength="132"
            lengthAdjust="spacingAndGlyphs"
          >
            ЦКПХ
          </text>
        </svg>
      </span>
    </Link>
  );
}
