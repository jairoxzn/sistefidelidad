import { describe, expect, it } from "vitest";
import { newCustomer, setupTenant } from "./helpers";

describe("número de socio", () => {
  it("es correlativo por empresa y no se repite con altas simultáneas", async () => {
    const [a, b] = [await setupTenant("Socios A"), await setupTenant("Socios B")];

    const first = await newCustomer(a.admin);
    expect(first.memberNumber).toBe(1);

    const together = await Promise.all([newCustomer(a.admin, "Beto"), newCustomer(a.admin, "Caro"), newCustomer(a.admin, "Dina")]);
    expect(together.map((c) => c.memberNumber).sort()).toEqual([2, 3, 4]);

    // Cada empresa lleva su propia numeración.
    expect((await newCustomer(b.admin)).memberNumber).toBe(1);
  });
});
