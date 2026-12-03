import { describe, expect, it } from "vitest";
import { buildCardView, type CardInput } from "@/modules/portal/card";

const base: CardInput = {
  programType: "HYBRID",
  pointsLabel: "puntos",
  balance: 41,
  memberNumber: 42,
  customerName: "Ana Quispe",
  tier: "Silver",
  visits: { done: 2, total: 5, prize: "Corte gratis" },
  rewards: [{ name: "Descuento", cost: 10 }, { name: "Cera", cost: 80 }],
  lastBranch: "Yanahuara",
};

const field = (input: CardInput, label: string) => buildCardView(input).fields.find((f) => f.label === label)?.value;

describe("tarjeta digital", () => {
  it("muestra sellos, lo que falta, el socio y el saldo en programas híbridos", () => {
    const view = buildCardView(base);
    expect(view.counter).toEqual({ label: "Sellos", value: "2/5" });
    expect(view.stamps).toEqual({ done: 2, total: 5 });
    expect(view.headline).toBe("Completa 5 visitas y gana tu premio");
    expect(field(base, "Premio")).toBe("Corte gratis");
    expect(field(base, "Te falta")).toBe("3 visitas");
    expect(field(base, "Socio")).toBe("N.º 0042");
    expect(field(base, "Local")).toBe("Yanahuara");
    expect(field(base, "puntos")).toBe("41 · Silver");
  });

  it("en programas por puntos avanza hacia el siguiente premio", () => {
    const input: CardInput = { ...base, programType: "POINTS", visits: null };
    const view = buildCardView(input);
    expect(view.stamps).toBeNull();
    expect(view.counter.value).toBe("41");
    expect(view.progress).toBeCloseTo(51.25);
    expect(field(input, "Premio")).toBe("Cera");
    expect(field(input, "Te falta")).toBe("39 puntos");
  });

  it("avisa cuando ya puede canjear y omite lo que no existe", () => {
    const rich: CardInput = { ...base, programType: "POINTS", visits: null, balance: 200, lastBranch: null, tier: null };
    expect(field(rich, "Te falta")).toBe("¡Ya puede canjear!");
    expect(field(rich, "Local")).toBeUndefined();
    const empty = buildCardView({ ...rich, rewards: [] });
    expect(empty.progress).toBeNull();
    expect(empty.fields.map((f) => f.label)).toEqual(["Cliente", "Socio"]);
  });

  it("con muchas visitas usa una barra en lugar de sellos", () => {
    const view = buildCardView({ ...base, programType: "VISITS", visits: { done: 10, total: 40, prize: "Premio" } });
    expect(view.stamps).toBeNull();
    expect(view.progress).toBe(25);
    expect(view.counter).toEqual({ label: "Visitas", value: "10/40" });
    expect(view.fields.some((f) => f.label === "puntos")).toBe(false);
  });
});
