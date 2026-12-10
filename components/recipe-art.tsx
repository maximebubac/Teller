import { memo, type ReactNode } from "react";
import type { Recipe } from "@/lib/core/types";
import { artSpecFor, type ArtSpec } from "@/lib/recipes/visual";

/**
 * Gezeichnete Teller-Ansicht von oben – für Rezepte ohne eigenes Foto.
 * Formen und Farben kommen aus den Zutaten (lib/recipes/visual.ts), die Anordnung aus einem
 * festen Startwert je Rezept: Server und Browser zeichnen dasselbe Bild.
 */

const W = 240;
const H = 200;
const CX = W / 2;
const CY = H / 2;

const TABLES = ["#1c1814", "#17191b", "#1b1612", "#151719", "#1a1714"];
const HERB = "#5f9c45";

function random(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = () => number;
const between = (r: Rand, min: number, max: number) => min + r() * (max - min);
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Punkt in einem Kreissegment um (cx, cy) */
function polar(cx: number, cy: number, radius: number, angleDeg: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [round1(cx + Math.cos(a) * radius), round1(cy + Math.sin(a) * radius)];
}

/** Hellere bzw. dunklere Variante einer Hex-Farbe */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amount > 0 ? (255 - c) * amount : c * amount))));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function Blob({ cx, cy, rx, ry, color, r, parts = 6 }: { cx: number; cy: number; rx: number; ry: number; color: string; r: Rand; parts?: number }) {
  const circles: ReactNode[] = [];
  for (let i = 0; i < parts; i++) {
    const [x, y] = [round1(cx + between(r, -rx, rx) * 0.6), round1(cy + between(r, -ry, ry) * 0.6)];
    circles.push(<circle key={i} cx={x} cy={y} r={round1(between(r, 0.45, 0.7) * Math.min(rx, ry) * 1.25)} fill={color} />);
  }
  return <g>{circles}</g>;
}

function Carb({ spec, cx, cy, size, r }: { spec: ArtSpec; cx: number; cy: number; size: number; r: Rand }) {
  const carb = spec.carb!;
  const light = shade(carb.color, 0.25);
  switch (carb.id) {
    case "kartoffeln":
    case "suesskartoffel":
    case "gnocchi":
      return (
        <g>
          {Array.from({ length: 10 }, (_, i) => {
            const [x, y] = polar(cx, cy, between(r, 0, size * 0.85), between(r, 0, 360));
            const s = between(r, 10, 15);
            return (
              <g key={i} transform={`rotate(${round1(between(r, 0, 180))} ${x} ${y})`}>
                <rect x={round1(x - s / 2)} y={round1(y - s * 0.4)} width={round1(s)} height={round1(s * 0.8)} rx={round1(s * 0.35)} fill={carb.color} />
                <rect x={round1(x - s / 4)} y={round1(y - s * 0.3)} width={round1(s / 2)} height={round1(s * 0.25)} rx="1.5" fill={light} opacity="0.6" />
              </g>
            );
          })}
        </g>
      );
    case "burgerbroetchen":
      return (
        <g>
          <circle cx={cx} cy={cy} r={size} fill={shade(carb.color, -0.15)} />
          <circle cx={cx - 2} cy={cy - 2} r={size - 3} fill={carb.color} />
          {Array.from({ length: 9 }, (_, i) => {
            const [x, y] = polar(cx - 2, cy - 2, between(r, 2, size - 7), between(r, 0, 360));
            return <ellipse key={i} cx={x} cy={y} rx="1.6" ry="0.9" fill="#f5ead0" transform={`rotate(${round1(between(r, 0, 180))} ${x} ${y})`} />;
          })}
        </g>
      );
    case "baguette":
    case "toast":
      return (
        <g>
          {[0, 1, 2].map((i) => {
            const x = cx - size * 0.7 + i * size * 0.7;
            const y = cy + (i - 1) * 3;
            return carb.id === "toast" ? (
              <rect key={i} x={round1(x - 9)} y={round1(y - 9)} width="18" height="18" rx="3" fill={shade(carb.color, -0.2)} transform={`rotate(${(i - 1) * 12} ${x} ${y})`} />
            ) : (
              <g key={i} transform={`rotate(${(i - 1) * 15} ${x} ${y})`}>
                <ellipse cx={round1(x)} cy={y} rx="11" ry="8" fill={shade(carb.color, -0.2)} />
                <ellipse cx={round1(x)} cy={y} rx="8.5" ry="5.5" fill="#efdcb4" />
              </g>
            );
          })}
        </g>
      );
    case "tortillas":
      return (
        <g>
          {[-1, 1].map((d) => (
            <path
              key={d}
              d={`M ${cx - size + d * 8} ${cy + d * 6} a ${size} ${size * 0.8} 0 0 1 ${size * 2} 0 Z`}
              fill={carb.color}
              stroke={shade(carb.color, -0.12)}
              strokeWidth="1.5"
              transform={`rotate(${d * 18} ${cx} ${cy})`}
            />
          ))}
        </g>
      );
    case "basmati":
    case "risotto":
    case "couscous":
    case "reispapier":
    default:
      return (
        <g>
          <Blob cx={cx} cy={cy} rx={size} ry={size * 0.8} color={carb.color} r={r} parts={7} />
          {Array.from({ length: 16 }, (_, i) => {
            const [x, y] = polar(cx, cy, between(r, 0, size * 0.75), between(r, 0, 360));
            return <ellipse key={i} cx={x} cy={y} rx="1.8" ry="0.8" fill={light} transform={`rotate(${round1(between(r, 0, 180))} ${x} ${y})`} />;
          })}
        </g>
      );
  }
}

function Protein({ spec, cx, cy, size, r }: { spec: ArtSpec; cx: number; cy: number; size: number; r: Rand }) {
  const { color, shape } = spec.protein!;
  const dark = shade(color, -0.3);
  const light = shade(color, 0.3);
  switch (shape) {
    case "scheiben":
      return (
        <g>
          {[0, 1, 2].map((i) => {
            const x = cx - size * 0.45 + i * size * 0.42;
            const y = cy + (i - 1) * 2;
            return (
              <g key={i} transform={`rotate(${-25 + i * 14} ${x} ${y})`}>
                <rect x={round1(x - 8)} y={round1(y - size * 0.6)} width="16" height={round1(size * 1.2)} rx="6" fill={dark} />
                <rect x={round1(x - 6)} y={round1(y - size * 0.6 + 2)} width="12" height={round1(size * 1.2 - 4)} rx="5" fill={color} />
              </g>
            );
          })}
        </g>
      );
    case "filet":
      return (
        <g transform={`rotate(${round1(between(r, -25, -5))} ${cx} ${cy})`}>
          <rect x={cx - size} y={cy - size * 0.45} width={size * 2} height={size * 0.9} rx={size * 0.4} fill={dark} />
          <rect x={cx - size + 2} y={cy - size * 0.45 + 2} width={size * 2 - 4} height={size * 0.9 - 4} rx={size * 0.38} fill={color} />
          {[-0.5, 0, 0.5].map((f) => (
            <path key={f} d={`M ${round1(cx + f * size - 5)} ${round1(cy - size * 0.3)} l 10 ${round1(size * 0.6)}`} stroke={dark} strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
          ))}
        </g>
      );
    case "wurst":
      return (
        <g>
          {[-1, 1].map((d) => (
            <g key={d} transform={`rotate(${d * 8 - 10} ${cx} ${cy + d * 9})`}>
              <rect x={cx - size} y={round1(cy + d * 9 - 6)} width={size * 2} height="12" rx="6" fill={color} />
              <rect x={cx - size + 5} y={round1(cy + d * 9 - 4)} width={size * 2 - 10} height="2.5" rx="1.2" fill={light} opacity="0.6" />
            </g>
          ))}
        </g>
      );
    case "ei":
      return (
        <g>
          <Blob cx={cx} cy={cy} rx={size * 0.9} ry={size * 0.8} color="#f7f3ea" r={r} parts={5} />
          <circle cx={cx + 2} cy={cy} r={round1(size * 0.38)} fill={color} />
          <circle cx={cx} cy={cy - 2} r={round1(size * 0.12)} fill="#fff" opacity="0.6" />
        </g>
      );
    case "garnelen":
      return (
        <g>
          {Array.from({ length: 5 }, (_, i) => {
            const [x, y] = polar(cx, cy, between(r, 0, size * 0.7), i * 72 + between(r, -15, 15));
            return (
              <path
                key={i}
                d={`M ${x - 6} ${y} a 6 6 0 1 1 10 4`}
                fill="none"
                stroke={color}
                strokeWidth="5"
                strokeLinecap="round"
                transform={`rotate(${round1(between(r, 0, 360))} ${x} ${y})`}
              />
            );
          })}
        </g>
      );
    case "stuecke":
    default:
      return (
        <g>
          {Array.from({ length: 11 }, (_, i) => {
            const [x, y] = polar(cx, cy, between(r, 0, size * 0.8), between(r, 0, 360));
            const s = between(r, 8, 12);
            return (
              <rect
                key={i}
                x={round1(x - s / 2)}
                y={round1(y - s / 2)}
                width={round1(s)}
                height={round1(s)}
                rx="2.5"
                fill={i % 3 === 0 ? dark : color}
                transform={`rotate(${round1(between(r, 0, 90))} ${x} ${y})`}
              />
            );
          })}
        </g>
      );
  }
}

function Veg({ spec, r, cx, cy, radius, from, to, count }: { spec: ArtSpec; r: Rand; cx: number; cy: number; radius: [number, number]; from: number; to: number; count: number }) {
  if (spec.veg.length === 0) return null;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const color = spec.veg[i % spec.veg.length];
        const [x, y] = polar(cx, cy, between(r, radius[0], radius[1]), between(r, from, to));
        const rx = between(r, 5, 8.5);
        return (
          <g key={i}>
            <ellipse cx={x} cy={y} rx={round1(rx)} ry={round1(rx * between(r, 0.6, 1))} fill={color} transform={`rotate(${round1(between(r, 0, 180))} ${x} ${y})`} />
            <circle cx={round1(x - rx * 0.3)} cy={round1(y - rx * 0.3)} r={round1(rx * 0.25)} fill="#fff" opacity="0.18" />
          </g>
        );
      })}
    </g>
  );
}

function Herbs({ r, cx, cy, radius }: { r: Rand; cx: number; cy: number; radius: number }) {
  return (
    <g>
      {Array.from({ length: 16 }, (_, i) => {
        const [x, y] = polar(cx, cy, between(r, 0, radius), between(r, 0, 360));
        return <ellipse key={i} cx={x} cy={y} rx={round1(between(r, 1, 2.2))} ry="1" fill={i % 2 ? HERB : shade(HERB, 0.2)} transform={`rotate(${round1(between(r, 0, 180))} ${x} ${y})`} />;
      })}
    </g>
  );
}

function Noodles({ color, r, radius }: { color: string; r: Rand; radius: number }) {
  return (
    <g fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round">
      {Array.from({ length: 16 }, (_, i) => {
        const rad = between(r, 6, radius);
        const start = between(r, 0, 360);
        const span = between(r, 70, 160);
        const [x1, y1] = polar(CX, CY, rad, start);
        const [x2, y2] = polar(CX, CY, rad, start + span);
        return <path key={i} d={`M ${x1} ${y1} A ${round1(rad)} ${round1(rad)} 0 0 1 ${x2} ${y2}`} stroke={i % 3 === 0 ? shade(color, 0.2) : color} />;
      })}
    </g>
  );
}

function Plate({ bowl, children }: { bowl?: boolean; children: ReactNode }) {
  return (
    <g>
      <ellipse cx={CX + 3} cy={CY + 6} rx="86" ry="84" fill="#000" opacity="0.35" />
      <circle cx={CX} cy={CY} r="84" fill={bowl ? "#2f2b27" : "#2b2825"} />
      <circle cx={CX} cy={CY} r="83" fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="1.5" />
      <circle cx={CX} cy={CY} r={bowl ? 70 : 64} fill={bowl ? "#1f1c1a" : "#25221f"} />
      {children}
    </g>
  );
}

function Scene({ spec }: { spec: ArtSpec }) {
  const r = random(spec.seed);
  const table = TABLES[spec.seed % TABLES.length];
  const turn = between(r, -30, 30);

  let food: ReactNode;
  if (spec.layout === "pasta") {
    const base = spec.sauce ?? shade(spec.carb?.color ?? "#e9c97c", -0.1);
    food = (
      <Plate>
        <Blob cx={CX} cy={CY} rx={46} ry={44} color={base} r={r} parts={7} />
        {spec.carb && ["spaghetti", "mie-nudeln"].includes(spec.carb.id) ? (
          <Noodles color={spec.carb.color} r={r} radius={42} />
        ) : spec.carb ? (
          <Carb spec={spec} cx={CX} cy={CY} size={36} r={r} />
        ) : null}
        {spec.sauce && <Blob cx={CX + 4} cy={CY - 2} rx={18} ry={16} color={spec.sauce} r={r} parts={4} />}
        {spec.protein && <Protein spec={spec} cx={CX + 10} cy={CY + 6} size={16} r={r} />}
        <Veg spec={spec} r={r} cx={CX} cy={CY} radius={[8, 40]} from={0} to={360} count={9} />
        {spec.herbs && <Herbs r={r} cx={CX} cy={CY} radius={44} />}
      </Plate>
    );
  } else if (spec.layout === "schale") {
    const base = spec.base ?? "#c8692f";
    const risotto = spec.carb && spec.carb.id === "risotto";
    const sideCarb = spec.carb && !risotto && ["basmati", "couscous"].includes(spec.carb.id);
    food = (
      <Plate bowl>
        <circle cx={CX} cy={CY} r="66" fill={base} />
        <circle cx={CX - 14} cy={CY - 16} r="40" fill="#fff" opacity="0.06" />
        {sideCarb && <Carb spec={spec} cx={CX - 30} cy={CY + 4} size={30} r={r} />}
        {spec.protein && <Protein spec={spec} cx={sideCarb ? CX + 24 : CX} cy={CY} size={26} r={r} />}
        <Veg spec={spec} r={r} cx={CX} cy={CY} radius={[14, 56]} from={0} to={360} count={16} />
        {spec.herbs && <Herbs r={r} cx={CX} cy={CY} radius={56} />}
      </Plate>
    );
  } else if (spec.layout === "flach") {
    const dough = spec.carb?.color ?? "#ddb06c";
    food = (
      <Plate>
        <circle cx={CX} cy={CY} r="70" fill={shade(dough, -0.2)} />
        <circle cx={CX} cy={CY} r="66" fill={dough} />
        <circle cx={CX} cy={CY} r="58" fill={spec.sauce ?? "#f1e8d6"} />
        {spec.protein && <Protein spec={{ ...spec, protein: { ...spec.protein, shape: "stuecke" } }} cx={CX} cy={CY} size={44} r={r} />}
        <Veg spec={spec} r={r} cx={CX} cy={CY} radius={[6, 50]} from={0} to={360} count={14} />
        {spec.herbs && <Herbs r={r} cx={CX} cy={CY} radius={52} />}
      </Plate>
    );
  } else if (spec.layout === "bowl") {
    // Bowl: Reis als Grundlage, darauf Sektoren mit Belag
    food = (
      <Plate bowl>
        {spec.carb && <circle cx={CX} cy={CY} r="64" fill={spec.carb.color} />}
        {spec.carb && <circle cx={CX - 16} cy={CY - 18} r="38" fill="#fff" opacity="0.08" />}
        {spec.sauce && <Blob cx={CX + 26} cy={CY + 22} rx={18} ry={14} color={spec.sauce} r={r} parts={4} />}
        {spec.protein && <Protein spec={spec} cx={CX - 4} cy={CY - 24} size={24} r={r} />}
        <Veg spec={spec} r={r} cx={CX} cy={CY} radius={[20, 54]} from={20} to={200} count={16} />
        {spec.herbs && <Herbs r={r} cx={CX} cy={CY} radius={52} />}
      </Plate>
    );
  } else {
    food = (
      <Plate>
        {spec.sauce && <Blob cx={CX + 18} cy={CY + 4} rx={30} ry={24} color={spec.sauce} r={r} parts={5} />}
        {spec.carb && <Carb spec={spec} cx={CX - 26} cy={CY - 6} size={30} r={r} />}
        {spec.protein && <Protein spec={spec} cx={CX + 22} cy={CY + 2} size={26} r={r} />}
        <Veg spec={spec} r={r} cx={CX} cy={CY} radius={[30, 56]} from={40} to={160} count={12} />
        <Veg spec={spec} r={r} cx={CX} cy={CY} radius={[34, 56]} from={220} to={330} count={7} />
        {spec.herbs && <Herbs r={r} cx={CX} cy={CY} radius={54} />}
      </Plate>
    );
  }

  return (
    <>
      <rect width={W} height={H} fill={table} />
      <circle cx={CX - 40} cy={CY - 60} r="140" fill="#fff" opacity="0.025" />
      <g transform={`rotate(${round1(turn)} ${CX} ${CY})`}>{food}</g>
    </>
  );
}

/** Teller-Illustration eines Rezepts; füllt ihren Rahmen (Ausschnitt wie bei einem Foto). */
export const RecipeArt = memo(function RecipeArt({ recipe, className = "" }: { recipe: Recipe; className?: string }) {
  const spec = artSpecFor(recipe);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <Scene spec={spec} />
    </svg>
  );
});
