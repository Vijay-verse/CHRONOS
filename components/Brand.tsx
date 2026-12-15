export function Mark({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <g stroke="currentColor" strokeWidth="1.35">
        <circle cx="32" cy="32" r="20" />
        <ellipse
          cx="32"
          cy="32"
          rx="29"
          ry="10"
          transform="rotate(-39 32 32)"
        />
        <path d="M32 4v9M32 51v9M5 32h9M50 32h9" />
      </g>
      <path
        d="m32 19 2.6 10.4L45 32l-10.4 2.6L32 45l-2.6-10.4L19 32l10.4-2.6Z"
        fill="currentColor"
      />
    </svg>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <Mark />
      <span>CHRONOS</span>
    </span>
  );
}
