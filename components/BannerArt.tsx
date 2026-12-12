// Ilustrações aconchegantes do banner, uma por período do dia. SVG puro, sem imagens externas.
export type DayPeriod = "morning" | "afternoon" | "night";

export function periodOfHour(hour: number): DayPeriod {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "night";
}

const SCENES = {
  morning: {
    sky: ["#ffe3c2", "#ffc9a0"],
    far: "#e6b98f",
    mid: "#8fae6b",
    near: "#6f9157",
    wall: "#c98b5e",
    roof: "#8a4b3a",
    window: "#fff0b8",
    smoke: "#ffffff",
  },
  afternoon: {
    sky: ["#a9d6e8", "#fde9b0"],
    far: "#9cc3a0",
    mid: "#79a85e",
    near: "#5c8a47",
    wall: "#cf9363",
    roof: "#9a4f3c",
    window: "#ffe9a3",
    smoke: "#ffffff",
  },
  night: {
    sky: ["#141a3a", "#3a3566"],
    far: "#2a2f58",
    mid: "#1f2748",
    near: "#161c37",
    wall: "#5a4636",
    roof: "#3d2a2a",
    window: "#ffc861",
    smoke: "#8d90b8",
  },
} as const;

export default function BannerArt({ period }: { period: DayPeriod }) {
  const c = SCENES[period];
  const id = `banner-${period}`;
  const night = period === "night";

  return (
    <svg viewBox="0 0 400 220" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" className="h-full w-full">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.sky[0]} />
          <stop offset="1" stopColor={c.sky[1]} />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={night ? "#fff7d6" : "#fff2c4"} stopOpacity={night ? 0.55 : 0.8} />
          <stop offset="1" stopColor={night ? "#fff7d6" : "#fff2c4"} stopOpacity="0" />
        </radialGradient>
        <mask id={`${id}-moon`}>
          <rect width="400" height="220" fill="#fff" />
          <circle cx="310" cy="55" r="21" fill="#000" />
        </mask>
      </defs>

      <rect width="400" height="220" fill={`url(#${id}-sky)`} />

      {/* astro */}
      {period === "morning" && (
        <>
          <circle cx="285" cy="150" r="70" fill={`url(#${id}-glow)`} />
          <circle cx="285" cy="150" r="30" fill="#ffd27a" />
        </>
      )}
      {period === "afternoon" && (
        <>
          <circle cx="300" cy="60" r="62" fill={`url(#${id}-glow)`} />
          <circle cx="300" cy="60" r="26" fill="#ffe08a" />
        </>
      )}
      {night && (
        <>
          <circle cx="300" cy="62" r="58" fill={`url(#${id}-glow)`} />
          <circle cx="300" cy="62" r="24" fill="#fff4cf" mask={`url(#${id}-moon)`} />
          {[
            [60, 40], [110, 70], [170, 30], [220, 80], [350, 30], [380, 90], [140, 110], [250, 25], [30, 100],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.2} fill="#fff7d6" opacity={0.5 + (i % 4) * 0.12} />
          ))}
        </>
      )}

      {/* nuvens */}
      {!night && (
        <g fill="#fff" opacity={period === "morning" ? 0.55 : 0.85}>
          <ellipse cx="120" cy="60" rx="34" ry="9" />
          <ellipse cx="142" cy="53" rx="22" ry="9" />
          <ellipse cx="350" cy="110" rx="28" ry="7" />
          <ellipse cx="366" cy="104" rx="16" ry="7" />
        </g>
      )}

      {/* colinas */}
      <path d="M0 165 Q70 120 150 150 T310 140 T400 150 V220 H0Z" fill={c.far} />
      <path d="M0 185 Q90 150 190 175 T400 170 V220 H0Z" fill={c.mid} />
      <path d="M0 205 Q110 180 220 200 T400 195 V220 H0Z" fill={c.near} />

      {/* pinheiros */}
      {[
        [58, 186, 1],
        [82, 192, 0.8],
        [372, 184, 1.1],
      ].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <rect x="-2" y="-4" width="4" height="10" fill={night ? "#2b1f1f" : "#6a4a35"} />
          <path d="M0 -42 L12 -16 H-12Z M0 -28 L14 0 H-14Z" fill={night ? "#1b3a3a" : "#3f7550"} />
        </g>
      ))}

      {/* casinha */}
      <g transform="translate(205 160)">
        <rect x="0" y="0" width="64" height="40" rx="2" fill={c.wall} />
        <path d="M-8 2 L32 -28 L72 2Z" fill={c.roof} />
        <rect x="46" y="-26" width="9" height="16" fill={c.roof} />
        <rect x="26" y="14" width="12" height="26" rx="2" fill={night ? "#3a2a22" : "#7b4a33"} />
        <rect x="8" y="12" width="12" height="12" rx="1.5" fill={c.window} />
        <rect x="44" y="12" width="12" height="12" rx="1.5" fill={c.window} />
        {night && (
          <>
            <rect x="2" y="6" width="24" height="24" fill={c.window} opacity="0.12" />
            <rect x="38" y="6" width="24" height="24" fill={c.window} opacity="0.12" />
          </>
        )}
        {/* fumaça */}
        <g fill={c.smoke} opacity={night ? 0.35 : 0.7}>
          <circle cx="50" cy="-34" r="4" />
          <circle cx="55" cy="-44" r="5" />
          <circle cx="52" cy="-56" r="6" />
        </g>
      </g>

      {/* passarinhos */}
      {period !== "night" && (
        <g fill="none" stroke={period === "morning" ? "#7a4a3a" : "#4c6b5a"} strokeWidth="1.6" strokeLinecap="round">
          <path d="M150 90 q5 -6 10 0 q5 -6 10 0" />
          <path d="M185 70 q4 -5 8 0 q4 -5 8 0" />
        </g>
      )}

      {/* vaga-lumes */}
      {night &&
        [
          [180, 175], [320, 188], [30, 170], [255, 150],
        ].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="#ffe08a" opacity="0.85" />)}
    </svg>
  );
}
