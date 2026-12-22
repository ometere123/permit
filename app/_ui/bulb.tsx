/** The one lamp. It is lit until the ledger says otherwise: nothing dims it early. */
export function Bulb({ on, label }: { on: boolean; label?: string }) {
  return (
    <svg className="bulb" data-on={on} viewBox="0 0 200 300" role="img" aria-label={label ?? (on ? "The light bulb is on" : "The light bulb is off")}>
      <defs>
        <radialGradient id="glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff3c4" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#ffc23d" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffb000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="glass" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#fffdf2" />
          <stop offset="55%" stopColor="#ffdf7e" />
          <stop offset="100%" stopColor="#f5a81c" />
        </radialGradient>
      </defs>
      <circle className="bulb-glow" cx="100" cy="112" r="140" fill="url(#glow)" />
      <path
        className="bulb-glass"
        d="M100 24C52 24 18 61 18 108c0 30 15 49 30 66 11 13 19 24 21 40h62c2-16 10-27 21-40 15-17 30-36 30-66 0-47-34-84-82-84Z"
      />
      <path className="bulb-shine" d="M48 100c3-24 18-42 40-49" />
      <path className="bulb-supports" d="M82 214 76 132M118 214l6-82" />
      <path className="bulb-filament" d="M76 132c6-16 10 16 16 0s10 16 16 0 10 16 16 0" />
      <g className="bulb-base">
        <path d="M68 214h64v12H68z" />
        <path d="M70 230h60l-3 12H73zM72 246h56l-3 12H75zM75 262h50l-4 12H79z" />
        <path d="M86 278h28l-6 12H92z" />
      </g>
    </svg>
  );
}
