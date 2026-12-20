import Link from "next/link";
const display = { className: "display" },
  body = { className: "body" },
  mono = { className: "mono" };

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
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12] mix-blend-overlay"
        aria-hidden="true"
      >
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.85"
            numOctaves="2"
            stitchTiles="stitch"
          />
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
            <span className="transition-transform group-hover:translate-x-0.5">
              →
            </span>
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

/*
  The SVG's viewBox matches the hero photo's pixel size (1376x768) and uses
  "xMidYMid slice", which scales/crops identically to the CSS background's
  `bg-cover bg-center`. So the coordinates below are photo pixels and the line
  stays on the trail at every viewport size. If you swap the photo, re-trace
  the path and update HERO_W / HERO_H.
*/
const HERO_W = 1376;
const HERO_H = 768;

function RouteOverlay() {
  return (
    <>
      <style>{`
        .route-line {
          fill: none;
          stroke-dasharray: 1;
          stroke-dashoffset: 1;
          animation: draw-route 2.4s ease-out forwards;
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
        viewBox={`0 0 ${HERO_W} ${HERO_H}`}
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow
              dx="0"
              dy="0"
              stdDeviation="4"
              floodColor="#000"
              floodOpacity="0.45"
            />
          </filter>
        </defs>

        <g filter="url(#glow)">
          {/* the route itself, traced along the trail in the photo, drawn on load */}
          <path
            className="route-line"
            pathLength={1}
            d="M 762 120
               C 767 124, 781 139, 792 146
               C 802 154, 814 162, 827 168
               C 839 174, 854 179, 867 184
               C 880 190, 892 196, 904 202
               C 916 207, 930 211, 938 220
               C 945 229, 952 244, 952 253
               C 951 263, 944 271, 935 275
               C 926 280, 909 280, 895 280
               C 882 281, 868 280, 855 278
               C 843 276, 831 273, 819 270
               C 806 268, 794 263, 780 261
               C 767 259, 753 260, 740 261
               C 726 261, 711 262, 699 265
               C 686 269, 672 273, 665 281
               C 658 288, 654 301, 657 310
               C 660 320, 671 330, 680 337
               C 690 345, 703 349, 715 354
               C 727 360, 739 364, 752 369
               C 765 374, 778 379, 791 384
               C 804 389, 816 393, 828 399
               C 839 405, 851 411, 860 420
               C 869 429, 881 443, 883 454
               C 886 465, 881 478, 875 486
               C 870 495, 859 498, 849 505
               C 840 511, 830 518, 819 523
               C 808 529, 796 535, 784 540
               C 771 545, 758 550, 746 554
               C 734 559, 721 563, 710 567
               C 698 571, 686 574, 674 579
               C 663 583, 647 589, 628 599"
            stroke="#F4F1E8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* mile ticks, perpendicular to the trail at 1/3 and 2/3 */}
          <line
            x1="817"
            y1="281"
            x2="821"
            y2="261"
            stroke="#F4F1E8"
            strokeOpacity="0.55"
            strokeWidth="1.5"
          />
          <line
            x1="832"
            y1="390"
            x2="823"
            y2="408"
            stroke="#F4F1E8"
            strokeOpacity="0.55"
            strokeWidth="1.5"
          />

          {/* waypoints: start, both hairpins, finish */}
          <circle cx="762" cy="120" r="5" fill="#F4F1E8" />
          <circle cx="952" cy="253" r="3.5" fill="#F4F1E8" fillOpacity="0.9" />
          <circle cx="657" cy="310" r="3.5" fill="#F4F1E8" fillOpacity="0.9" />
          <circle
            cx="628"
            cy="599"
            r="6"
            fill="#E3A23C"
            stroke="#1B1712"
            strokeWidth="1.5"
          />

          <text x="774" y="116" fontSize="14" fill="#F4F1E8" fillOpacity="0.85">
            Start
          </text>

          <text
            x="628"
            y="624"
            fontSize="14"
            textAnchor="middle"
            fill="#F4F1E8"
            fillOpacity="0.85"
          >
            Finish
          </text>
        </g>
      </svg>
    </>
  );
}
