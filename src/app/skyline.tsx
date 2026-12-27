export function Skyline() {
  return (
    <svg
      className="sky"
      viewBox="0 0 720 280"
      preserveAspectRatio="xMaxYMax meet"
      aria-hidden
    >
      <defs>
        <pattern id="grid" width="7" height="10" patternUnits="userSpaceOnUse">
          <path d="M1 1v6" stroke="#e5ecda" opacity=".52" strokeWidth="2" />
        </pattern>
        <g id="tree">
          <path d="M-6 1L-9 -54L3 -30L8 0" fill="#254f42" />
          <path
            d="M0 -36C-42 -24 -32 -59 -22 -65C-28 -88 -8 -96 2 -90C26 -89 18 -75 24 -68C49 -42 15 -27 0 -36"
            fill="currentColor"
          />
          <path
            d="M0 0L-1 -71M-1 -47L-15 -58M0 -60L9 -70"
            stroke="#164537"
            strokeWidth="2"
            fill="none"
          />
        </g>
      </defs>
      <circle cx="480" cy="118" r="83" fill="#f6ad6b" />
      <path
        d="M220 75h122q-9-11-25-9q-16-27-46-5q-29-8-51 14M576 54h130q-15-12-37-8q-11-17-29-10q-17-20-35 6q-22 1-29 12"
        fill="#fff9e8"
      />
      <path
        d="M324 42q7-2 12 5q1-8 11-10M369 70q7-2 12 5q2-8 10-8M380 31q7-2 10 4q2-6 8-7"
        stroke="#416658"
        strokeWidth="2"
        fill="none"
      />
      <path d="M0 280Q159 168 274 190T560 151L720 135V280H0" fill="#c2d1b3" />
      {[
        [241, 36, 30],
        [277, 46, 52],
        [316, 24, 78],
        [339, 31, 47],
        [371, 20, 96],
        [388, 37, 106],
        [419, 29, 64],
        [439, 40, 90],
        [503, 32, 75],
        [540, 34, 134],
        [564, 26, 96],
        [598, 36, 143],
        [630, 31, 113],
        [662, 42, 125],
        [693, 32, 97],
      ].map(([x, w, h], i) => (
        <g key={x} transform={"translate(" + x + " " + (198 - h) + ")"}>
          <rect
            width={w}
            height={h}
            fill={["#9bb8a0", "#8cac96", "#65937f"][i % 3]}
          />
          <rect width={w * 0.67} height={h} fill="url(#grid)" />
          <path
            d={"M" + w * 0.72 + " 0v" + h + "H" + w + "V0"}
            fill="#446e61"
            opacity=".4"
          />
        </g>
      ))}
      <path
        d="M484 187V72h6V41h15V13h2V43h9v27h4v117M582 183V62l8-9 7 8v122"
        fill="#35685f"
      />
      <path d="M487 182V76h21v106" fill="url(#grid)" />
      <path d="M490 43h15v29h-15" fill="#ec8b54" />
      <path d="M146 250Q305 130 475 186T720 163V280H0" fill="#82a580" />
      <g color="#467963">
        {[205, 228, 266, 311, 441, 458, 582, 617, 640].map((x, i) => (
          <use
            key={x}
            href="#tree"
            transform={
              "translate(" + x + " 214) scale(" + ((i % 3) * 0.21 + 0.33) + ")"
            }
          />
        ))}
      </g>
      <path d="M0 280L720 207V280H0" fill="#8eb6aa" />
      <path
        d="M246 240h130m20 6h80m-10-12h62m-300 22h88m44 12h200m-6-18h72m-457 18h74"
        stroke="#e8ebcc"
        strokeWidth="3"
      />
      <path
        d="M250 210l470-19v35h-31q-58-36-112 1h-26q-84-39-156 5h-27q-47-26-105 4z"
        fill="#305b50"
      />
      <path d="M250 210l470-19" stroke="#f9c897" strokeWidth="6" />
      <g transform="translate(375 178) rotate(-2)">
        <rect width="106" height="22" rx="3" fill="#fef3d1" />
        <rect y="16" width="106" height="6" fill="#1c5d4f" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x={4 + i * 8.3}
            y={3}
            width={6}
            height={10}
            rx="1"
            fill="#375b50"
          />
        ))}
        <path
          d="M41 0l8-9 15 9m-36-9h47"
          stroke="#315649"
          strokeWidth="2"
          fill="none"
        />
      </g>
      <path d="M192 176l528-24" stroke="#436658" strokeWidth="1" />
      <path
        d="M40 280Q123 182 317 214l-27 19 101 47M450 280Q565 248 635 228T720 200V280"
        fill="#528568"
      />
      <path
        d="M130 280Q205 234 315 221Q268 243 267 248L336 280"
        fill="#f4c194"
      />
      <path
        d="M250 280Q194 255 296 229L314 222Q231 245 287 265L325 280"
        fill="#e99568"
      />
      <g color="#215843">
        <use href="#tree" transform="translate(192 250) scale(1.15)" />
        <use href="#tree" transform="translate(152 261) scale(.74)" />
        <use href="#tree" transform="translate(633 259) scale(1.12)" />
        <use href="#tree" transform="translate(704 253) scale(1.76)" />
      </g>
      <path
        d="M0 280Q121 228 211 280M530 280Q586 222 637 252Q663 215 720 230V280"
        fill="#164b3a"
      />
    </svg>
  );
}
export function Logo() {
  return (
    <span className="logo">
      <svg width="37" height="37" viewBox="0 0 40 40">
        <path fill="#ffad71" d="M2 20a18 18 0 0 1 36 0Q20 12 2 20" />
        <path
          d="M2 25q18-8 36 0M6 31q14-7 28 0M12 36q8-4 16 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
      </svg>
      Fieldwork
    </span>
  );
}
