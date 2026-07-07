import Link from "next/link";
import { Space_Grotesk, IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";

// Display face: technical, cartographic feel — used only for the headline.
const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"] });
// Body face: same technical-document lineage as the mono, keeps the pairing cohesive.
const body = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500"] });
// Utility face: anything that reads as data — eyebrow, stats, route labels.
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"] });

export default function Home() {
  return (
    <main
      className={`${body.className} relative flex min-h-screen items-end overflow-hidden bg-[#1B1712] text-[#F4F1E8]`}
    >
      {/*
        HERO PHOTO — replace the url below with your own image.
        Path expected: public/images/hero-route.jpg
        See chat for what this image should show.
        The bg-[#1B1712] on this div is the fallback color if the file is
        missing, so nothing looks "broken" before you add it.
      */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[#1B1712] bg-cover bg-center"
        style={{ backgroundImage: "url('/images/hero-route.png')" }}
      />

      {/* scrim, for text legibility over any photo */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#100D09] via-[#100D09]/55 to-[#100D09]/10" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#100D09]/85 via-[#100D09]/25 to-transparent" />

      {/* film grain, subtle */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12] mix-blend-overlay" aria-hidden="true">
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#grain)" />
      </svg>

      {/* live route line, overlaid on the photo */}
      <div className="absolute inset-0 hidden md:block">
        <RouteOverlay />
      </div>

      {/* content */}
      <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-16 pt-24 md:px-16 md:pb-24">
        <div className="max-w-xl">
          <p
            className={`${mono.className} mb-5 text-xs font-medium uppercase tracking-[0.25em] text-[#E3A23C]`}
          >
            PathMapper
          </p>

          <h1
            className={`${display.className} text-5xl font-bold leading-[1.02] tracking-tight text-white [text-shadow:0_2px_24px_rgba(0,0,0,0.4)] md:text-7xl`}
          >
            Plan the route.
            <br />
            Know the pace.
          </h1>

          <p className="mt-6 max-w-md text-[#D8D3C4]">
            Plan walking, running, and cycling routes by distance, time, or
            destination — with pace and calorie guidance built in.
          </p>

          <Link
            href="/plan"
            className="group mt-9 inline-flex items-center gap-2 rounded-md bg-[#E3A23C] px-6 py-3 font-medium text-[#1B1712] shadow-[0_2px_0_0_#9c6a1f] transition-all hover:-translate-y-px hover:shadow-[0_3px_0_0_#9c6a1f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:translate-y-0 active:shadow-[0_1px_0_0_#9c6a1f]"
          >
            Start Planning
            <span className="transition-transform group-hover:translate-x-0.5">→</span>
          </Link>
        </div>

        <div
          className={`${mono.className} mt-14 inline-flex max-w-md gap-6 rounded-lg border border-white/10 bg-white/5 px-6 py-4 backdrop-blur-md`}
        >
          <Stat value="4.2" unit="mi" label="Distance" />
          <div className="h-8 w-px bg-white/15" />
          <Stat value="38" unit="min" label="Time" />
          <div className="h-8 w-px bg-white/15" />
          <Stat value="312" unit="kcal" label="Calories" />
        </div>
      </div>
    </main>
  );
}

function Stat({
  value,
  unit,
  label,
}: {
  value: string;
  unit: string;
  label: string;
}) {
  return (
    <div>
      <div className="text-xl font-medium text-white">
        {value}
        <span className="ml-1 text-xs text-[#D8D3C4]">{unit}</span>
      </div>
      <div className="mt-1 text-[10px] uppercase tracking-[0.15em] text-[#B8B2A0]">
        {label}
      </div>
    </div>
  );
}

function RouteOverlay() {
  return (
    <>
      <style>{`
        .route-line {
          fill: none;
          stroke-dasharray: 1400;
          stroke-dashoffset: 1400;
          animation: draw-route 2s ease-out forwards;
        }
        @keyframes draw-route {
          to { stroke-dashoffset: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .route-line {
            animation: none;
            stroke-dashoffset: 0;
          }
        }
      `}</style>
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#000" floodOpacity="0.45" />
          </filter>
        </defs>

        <g filter="url(#glow)">
          {/* the route itself, drawn on load */}
          <path
            className="route-line"
            d="M 840 95
     C 890 115, 930 150, 955 205
     C 985 270, 925 305, 835 300
     C 735 292, 735 360, 825 385
     C 925 415, 990 345, 1070 310
     C 1125 285, 1175 295, 1235 325"
            fill = "none"
            stroke="#F4F1E8"
            strokeWidth="3.5"
            strokeLinecap="round"
          />

          {/* mile ticks */}
          <line x1="900" y1="600" x2="920" y2="580" stroke="#F4F1E8" strokeOpacity="0.55" strokeWidth="2" />
          <line x1="1160" y1="345" x2="1180" y2="325" stroke="#F4F1E8" strokeOpacity="0.55" strokeWidth="2" />

          {/* waypoints */}
          <circle cx="840" cy="95" r="7" fill="#F4F1E8" />
          <circle cx="955" cy="205" r="5" fill="#F4F1E8" fillOpacity="0.9" />
          <circle cx="1070" cy="310" r="5" fill="#F4F1E8" fillOpacity="0.9" />
          <circle cx="1235" cy="325" r="8" fill="#E3A23C" stroke="#1B1712" strokeWidth="2" />

          <text x="855" y="120" fontSize="20" fill="#F4F1E8" fillOpacity="0.85">
            Start
          </text>

          <text x="1250" y="315" fontSize="20" fill="#F4F1E8" fillOpacity="0.85">
            Finish
          </text>
        </g>
      </svg>
    </>
  );
}