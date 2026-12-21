import { useId } from "react";
const palettes = [
  ["#ffb577", "#e25331", "#af3526", "#ffdf9f"],
  ["#85edc2", "#0ca57a", "#08644f", "#e2fff2"],
  ["#9bdcff", "#337bed", "#2348ab", "#dcf5ff"],
  ["#e1bdff", "#8e61d5", "#593799", "#fbecff"],
];
// Native SVG scales from compact phone buttons to high-density desktop displays.
export function ActionArt({ i }: { i: number }) {
  const id = useId().replace(/:/g, "");
  const [start, end, edge, light] = palettes[i];
  const paint = "url(#" + id + ")";
  const accent = "url(#" + id + "a)";
  return (
    <svg
      viewBox="0 0 52 52"
      width={48}
      height={48}
      aria-hidden="true"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".65" y2="1">
          <stop stopColor={start} />
          <stop offset=".7" stopColor={end} />
          <stop offset="1" stopColor={edge} />
        </linearGradient>
        <linearGradient id={id + "a"} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor={light} />
        </linearGradient>
      </defs>
      {
        [
          <g key="spend">
            <g transform="rotate(-12 23 25)">
              <rect x="5" y="10" width="38" height="27" rx="6" fill={edge} />
              <rect x="5" y="8" width="38" height="27" rx="6" fill={paint} />
              <path d="M5 15H43V21H5Z" fill={edge} opacity=".74" />
              <path d="M11 27H18M22 27H24" stroke={accent} strokeWidth="2.6" />
            </g>
            <circle
              cx="37"
              cy="36"
              r="11.5"
              fill={edge}
              stroke={light}
              strokeWidth="1.4"
            />
            <path d="M32.5 36H41.5" stroke="white" strokeWidth="3.1" />
          </g>,
          <g key="earn">
            <rect
              x="6"
              y="9"
              width="36"
              height="25"
              rx="5"
              transform="rotate(-12 24 21.5)"
              fill={edge}
            />
            <rect x="5" y="13" width="39" height="26" rx="5" fill={paint} />
            <path
              d="M13 17H36Q36 21 40 21V31Q36 31 36 35H13Q13 31 9 31V21Q13 21 13 17Z"
              stroke={light}
              strokeWidth="1.6"
              opacity=".77"
            />
            <ellipse cx="24" cy="26" rx="5.8" ry="7" fill={accent} />
            <circle
              cx="38"
              cy="36"
              r="11.5"
              fill={edge}
              stroke={light}
              strokeWidth="1.4"
            />
            <path d="M33 36H43M38 31V41" stroke="#fff" strokeWidth="3" />
          </g>,
          <g key="move">
            <path
              d="M7 23Q7 14 16 14H31V8Q31 5 34 7L46 17Q48 19 46 21L34 31Q31 33 31 30V24H16Q10 24 7 30Z"
              fill={edge}
            />
            <path
              d="M7 21Q7 12 16 12H31V6Q31 3 34 5L46 15Q48 17 46 19L34 29Q31 31 31 28V22H16Q10 22 7 28Z"
              fill={paint}
            />
            <path
              d="M45 31Q45 40 36 40H21V46Q21 49 18 47L6 37Q4 35 6 33L18 23Q21 21 21 24V30H36Q42 30 45 24Z"
              fill={paint}
              stroke={light}
              strokeWidth="1.4"
            />
            <path
              d="M14 15H29M24 33H36"
              stroke="white"
              strokeWidth="1.6"
              opacity=".55"
            />
          </g>,
          <g key="fuel">
            <path
              d="M32 24H35Q39 24 39 29V36C39 42 46 42 46 36V20L39 12"
              stroke={edge}
              strokeWidth="3.6"
            />
            <path d="M41 15V19Q41 24 46 24V20Z" fill={end} />
            <rect x="8" y="5" width="26" height="39" rx="6" fill={paint} />
            <rect x="12" y="10" width="18" height="12" rx="2.8" fill={accent} />
            <path
              d="M21 25C20 27 16 31 16 34A5 5 0 0 0 26 34C26 31 22 27 21 25Z"
              fill={accent}
            />
            <rect x="5" y="42" width="32" height="5" rx="2.5" fill={edge} />
          </g>,
        ][i]
      }
    </svg>
  );
}
export function NavIcon({ i, active }: { i: number; active: boolean }) {
  const tint = active ? "currentColor" : "transparent";
  const mark = active ? "var(--card)" : "currentColor";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 26 26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {
        [
          <g key="home">
            <path
              d="M3.3 12Q3.3 10 5 8.7L10.9 3.7Q13 2 15.1 3.7L21 8.7Q22.7 10 22.7 12V19Q22.7 23 18.5 23H7.5Q3.3 23 3.3 19Z"
              fill={tint}
            />
            <path d="M10 18.6H16" stroke={mark} strokeWidth="2.3" />
          </g>,
          <g key="journal">
            <rect
              x="4.5"
              y="2.7"
              width="17"
              height="20.6"
              rx="4.4"
              fill={tint}
            />
            <path d="M9 8H17M9 13H17M9 18H13" stroke={mark} />
          </g>,
          <g key="wallet">
            <path d="M3 10V8.7Q3 6.3 6 5.6L15.4 3.2Q18.5 2.6 18.5 5.6V8" />
            <rect x="3" y="7.4" width="20" height="15" rx="4.3" fill={tint} />
            <path d="M23 12H18.4A2.9 2.9 0 1 0 18.4 17.8H23" stroke={mark} />
          </g>,
          <g key="car">
            <path d="M5 11L7 5.8Q7.7 4 10 4H16Q18.3 4 19 5.8L21 11M2.5 9.5L5 11H21L23.5 9.5M5 20V22M21 20V22" />
            <path
              d="M5 11H21Q23 12.6 23 15V18Q23 20 20 20H6Q3 20 3 18V15Q3 12.6 5 11Z"
              fill={tint}
            />
            <path stroke={mark} d="M6.5 15.4L9 16M19.5 15.4L17 16" />
          </g>,
          <g key="stats">
            <path d="M11.1 3.2A9.9 9.9 0 1 0 22.8 14.8H11.1Z" fill={tint} />
            <path
              d="M15 2.8V11H23.2A9.6 9.6 0 0 0 15 2.8Z"
              fill="currentColor"
              fillOpacity={active ? 0.65 : 0.18}
            />
          </g>,
        ][i]
      }
    </svg>
  );
}
