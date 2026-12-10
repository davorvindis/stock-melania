import Image from "next/image";
import type { CSSProperties } from "react";

// Deco de fiestas: se prende sola del 1/12 al 6/1 (Reyes) y se apaga sola el resto del año.
export function esTemporadaNavidad(d = new Date()) {
  const [mes, dia] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", month: "numeric", day: "numeric" })
    .formatToParts(d)
    .filter((p) => p.type === "month" || p.type === "day")
    .map((p) => Number(p.value));
  return mes === 12 || (mes === 1 && dia <= 6);
}

// gorrito de Papá Noel (SVG propio, sin imágenes externas)
function Gorrito({ style }: { style: CSSProperties }) {
  return (
    <svg viewBox="0 0 64 52" aria-hidden="true" className="pointer-events-none absolute -rotate-[18deg] drop-shadow-sm" style={style}>
      <path d="M8 40 C 12 18, 30 4, 46 8 C 54 10, 58 18, 60 26 C 54 20, 46 18, 42 22 C 50 28, 54 34, 54 40 Z" fill="#c0392b" />
      <path d="M42 22 C 46 18, 54 20, 60 26" fill="none" stroke="#a93226" strokeWidth="1.5" />
      <rect x="4" y="37" width="54" height="11" rx="5.5" fill="#fff" stroke="#eddbd8" strokeWidth="1" />
      <circle cx="59" cy="28" r="5.5" fill="#fff" stroke="#eddbd8" strokeWidth="1" />
    </svg>
  );
}

// logo con gorrito sobre la "M" en temporada; el logo normal el resto del año
export function LogoMelania({ width, height, priority = false }: { width: number; height: number; priority?: boolean }) {
  const navidad = esTemporadaNavidad();
  return (
    <span className="relative inline-block" style={{ width, height }}>
      <Image src="/logo-melania.png" alt="Melania Professional" width={width} height={height} priority={priority} />
      {navidad && <Gorrito style={{ width: width * 0.25, left: -width * 0.055, top: -height * 0.36 }} />}
    </span>
  );
}

// guirnalda de lucecitas finita bajo el encabezado
const LUCES = ["#c0392b", "#d4a017", "#2e7d4f", "#edb6b1"];
export function Guirnalda() {
  const n = 28;
  return (
    <div aria-hidden="true" className="pointer-events-none relative h-3 overflow-hidden">
      <svg viewBox={`0 0 ${n * 40} 12`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path
          d={Array.from({ length: n }, (_, i) => `${i === 0 ? "M0 2" : ""} Q ${i * 40 + 20} 9, ${i * 40 + 40} 2`).join(" ")}
          fill="none"
          stroke="#8c443f"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
      </svg>
      <div className="absolute inset-0 flex justify-around">
        {Array.from({ length: n }, (_, i) => (
          <span
            key={i}
            className="luz-navidad mt-[5px] h-[6px] w-[4px] rounded-full"
            style={{ background: LUCES[i % LUCES.length], animationDelay: `${(i % 4) * 0.6}s` }}
          />
        ))}
      </div>
    </div>
  );
}
