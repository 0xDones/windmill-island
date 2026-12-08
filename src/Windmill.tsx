import type { CSSProperties } from "react";

/**
 * The sails and the fantail, drawn flat in their own plane and then mapped
 * onto the picture with an affine matrix measured from the original sails.
 * Matrix columns are where the plane's x and y unit vectors land on screen.
 */
const SAILS = {
  hub: { x: 346, y: 628 },
  plane: [0.709, -0.6625, 0.448, 0.947] as const,
  length: 160,
  turnS: 9,
};

const FANTAIL = {
  hub: { x: 170, y: 630 },
  plane: [0.592, -0.625, 0.46, 0.933] as const,
  length: 38,
  turnS: 1.3,
};

const OUTLINE = "#211812";
const WOOD = "#a07a46";

function placeAt(hub: { x: number; y: number }, plane: readonly number[]): CSSProperties {
  return {
    left: hub.x,
    top: hub.y,
    transform: `matrix(${plane.join(", ")}, 0, 0)`,
  };
}

function Sail() {
  const inner = 30;
  const outer = SAILS.length;
  const half = 16;
  const cells = 7;
  const bars = Array.from({ length: cells + 1 }, (_, i) => -inner - (i * (outer - inner)) / cells);
  const lattice = [
    `M ${-half} ${-inner} V ${-outer}`,
    `M ${half} ${-inner} V ${-outer}`,
    ...bars.map((y) => `M ${-half} ${y} H ${half}`),
  ].join(" ");
  const stock = `M 0 -6 V ${-outer - 3}`;
  return (
    <g strokeLinecap="round" fill="none">
      <path d={lattice} stroke={OUTLINE} strokeWidth={3.8} />
      <path d={stock} stroke={OUTLINE} strokeWidth={6} />
      <path d={lattice} stroke={WOOD} strokeWidth={1.5} />
      <path d={stock} stroke="#c9a46a" strokeWidth={2.4} />
    </g>
  );
}

function Sails() {
  const r = SAILS.length + 8;
  return (
    <div className="rotor-plane" style={placeAt(SAILS.hub, SAILS.plane)}>
      <svg
        className="rotor sails"
        viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`}
        width={2 * r}
        height={2 * r}
        style={{ left: -r, top: -r, animationDuration: `${SAILS.turnS}s` }}
        aria-hidden
      >
        <defs>
          <radialGradient id="hub-iron" cx="0.4" cy="0.4" r="0.7">
            <stop offset="0" stopColor="#8b8782" />
            <stop offset="0.6" stopColor="#4a4541" />
            <stop offset="1" stopColor="#24201d" />
          </radialGradient>
        </defs>
        {[0, 90, 180, 270].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <Sail />
          </g>
        ))}
        <circle r={13} fill="url(#hub-iron)" stroke={OUTLINE} strokeWidth={2} />
        <circle r={6.5} fill="none" stroke="#9c958c" strokeWidth={1.4} />
        <circle r={2.6} fill="#2a2522" />
      </svg>
    </div>
  );
}

function Fantail() {
  const r = FANTAIL.length + 4;
  const tip = FANTAIL.length;
  const blade = `M -2 -5 L -4.5 ${-tip + 3} Q -4.5 ${-tip} -1.5 ${-tip} L 1.5 ${-tip} Q 4.5 ${-tip} 4.5 ${-tip + 3} L 2 -5 Z`;
  return (
    <div className="rotor-plane" style={placeAt(FANTAIL.hub, FANTAIL.plane)}>
      <svg
        className="rotor fantail"
        viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`}
        width={2 * r}
        height={2 * r}
        style={{ left: -r, top: -r, animationDuration: `${FANTAIL.turnS}s` }}
        aria-hidden
      >
        <defs>
          <linearGradient id="fantail-wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d2a66a" />
            <stop offset="1" stopColor="#7a5634" />
          </linearGradient>
          <radialGradient id="fantail-brass" cx="0.38" cy="0.35" r="0.75">
            <stop offset="0" stopColor="#f3dca4" />
            <stop offset="0.55" stopColor="#a88246" />
            <stop offset="1" stopColor="#4d371b" />
          </radialGradient>
        </defs>
        {[0, 90, 180, 270].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path d={blade} fill="url(#fantail-wood)" stroke={OUTLINE} strokeWidth={1.6} strokeLinejoin="round" />
          </g>
        ))}
        <circle r={6} fill="url(#fantail-brass)" stroke={OUTLINE} strokeWidth={1.4} />
      </svg>
    </div>
  );
}

export function Windmill() {
  return (
    <>
      <Fantail />
      <Sails />
    </>
  );
}
