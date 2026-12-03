/** Qué muestra la tarjeta digital según el tipo de programa. Sin acceso a datos ni a React. */
import { formatMemberNumber, formatNumber } from "@/lib/utils/format";

/** Con más visitas que estas, los sellos no caben y se muestra una barra. */
export const MAX_STAMPS = 15;

export type CardInput = {
  programType: "POINTS" | "VISITS" | "HYBRID" | null;
  pointsLabel: string;
  balance: number;
  memberNumber: number;
  customerName: string;
  tier: string | null;
  visits: { done: number; total: number; prize: string | null } | null;
  /** Recompensas canjeables con puntos, de menor a mayor costo. */
  rewards: { name: string; cost: number }[];
  lastBranch: string | null;
};

export type CardView = {
  counter: { label: string; value: string };
  headline: string;
  stamps: { done: number; total: number } | null;
  /** Avance de 0 a 100 cuando no hay sellos. */
  progress: number | null;
  fields: { label: string; value: string }[];
  customerName: string;
  memberNumber: string;
};

export function buildCardView(input: CardInput): CardView {
  const { programType, pointsLabel, balance, visits } = input;
  const byVisits = programType !== "POINTS" && programType !== null && visits !== null && visits.total > 0;
  const withPoints = programType !== "VISITS";

  let counter = { label: pointsLabel, value: formatNumber(balance) };
  let headline = `Junta ${pointsLabel} y canjea premios`;
  let stamps: CardView["stamps"] = null;
  let progress: number | null = null;
  let prize: string | null = null;
  let missing: string | null = null;

  if (byVisits) {
    const done = Math.min(Math.max(visits.done, 0), visits.total);
    const left = visits.total - done;
    counter = { label: visits.total > MAX_STAMPS ? "Visitas" : "Sellos", value: `${done}/${visits.total}` };
    headline = `Completa ${visits.total} ${visits.total === 1 ? "visita" : "visitas"} y gana tu premio`;
    if (visits.total <= MAX_STAMPS) stamps = { done, total: visits.total };
    else progress = (done / visits.total) * 100;
    prize = visits.prize;
    missing = `${left} ${left === 1 ? "visita" : "visitas"}`;
  } else {
    const next = input.rewards.find((r) => r.cost > balance);
    // Si ya alcanza para todo, se muestra el premio de mayor valor.
    const target = next ?? input.rewards.at(-1);
    if (target) {
      prize = target.name;
      missing = next ? `${formatNumber(next.cost - balance)} ${pointsLabel}` : "¡Ya puede canjear!";
      progress = next ? (balance / next.cost) * 100 : 100;
    }
  }

  const fields: CardView["fields"] = [];
  if (prize) fields.push({ label: "Premio", value: prize });
  if (missing) fields.push({ label: "Te falta", value: missing });
  fields.push({ label: "Cliente", value: input.customerName });
  fields.push({ label: "Socio", value: `N.º ${formatMemberNumber(input.memberNumber)}` });
  if (input.lastBranch) fields.push({ label: "Local", value: input.lastBranch });
  // En programas híbridos el contador son los sellos: el saldo va aquí.
  if (byVisits && withPoints) {
    fields.push({ label: pointsLabel, value: `${formatNumber(balance)}${input.tier ? ` · ${input.tier}` : ""}` });
  } else if (input.tier) {
    fields.push({ label: "Nivel", value: input.tier });
  }

  return {
    counter,
    headline,
    stamps,
    progress,
    fields,
    customerName: input.customerName,
    memberNumber: formatMemberNumber(input.memberNumber),
  };
}
