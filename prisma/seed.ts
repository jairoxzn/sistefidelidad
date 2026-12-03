/**
 * Seed. Siempre carga los datos de referencia; los datos DEMO (con contraseñas
 * públicas) solo fuera de producción. Uso: npm run db:seed
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { db, Prisma } from "../src/lib/prisma";
import { hashPassword, randomCode, randomToken } from "../src/lib/utils/crypto";
import { addDays, addMonths, limaDateKey } from "../src/lib/utils/format";
import { createTenantWithOwner } from "../src/modules/tenants/provisioning";
import { seedBase } from "./seed-base";

const PASSWORD = "Demo1234!";
const now = new Date();

// Generador pseudoaleatorio con semilla: el mismo seed produce los mismos datos.
let state = 20_261_203;
const random = () => ((state = (state * 48_271) % 2_147_483_647) / 2_147_483_647);
const between = (min: number, max: number) => Math.floor(random() * (max - min + 1)) + min;
const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000 - between(0, 36_000) * 1000);

const FIRST = ["Ana", "Luis", "María", "Carlos", "Rosa", "Jorge", "Lucía", "Pedro", "Carmen", "Diego", "Elena", "Miguel", "Sofía", "Raúl", "Paola", "Andrés", "Karen", "Víctor", "Julia", "Marco"];
const LAST = ["Quispe", "Flores", "Rojas", "Mamani", "Torres", "García", "Chávez", "Mendoza", "Huamán", "Castillo", "Vargas", "Ramos", "Salazar", "Paredes", "Cáceres"];

type RewardSeed = { name: string; description: string; type: "FREE_PRODUCT" | "FREE_SERVICE" | "PERCENT_DISCOUNT" | "FIXED_DISCOUNT" | "GIFT"; cost: number; stock?: number; discount?: number; visitPrize?: boolean };

type Demo = {
  name: string; domain: string; category: string; plan: string; type: "POINTS" | "HYBRID"; programName: string; points: string;
  primary: string; secondary: string; welcome: string; branches: string[]; ticket: [number, number]; customers: number;
  monthsOld: number; phoneBase: number; visits: number; rewards: RewardSeed[];
};

const DEMOS: Demo[] = [
  {
    name: "Barber Club", domain: "barberclub.demo", category: "Barbería", plan: "PRO", type: "HYBRID", programName: "Club del Barbero", points: "puntos",
    primary: "#1F2937", secondary: "#D97706", welcome: "Cada corte suma. El sexto va por nuestra cuenta.", branches: ["Sucursal principal", "Yanahuara"],
    ticket: [20, 90], customers: 48, monthsOld: 5, phoneBase: 911000000, visits: 5,
    rewards: [
      { name: "Corte gratis", description: "Premio al completar 5 visitas", type: "FREE_SERVICE", cost: 0, visitPrize: true },
      { name: "Perfilado de barba", description: "Servicio sin costo", type: "FREE_SERVICE", cost: 15 },
      { name: "Cera para peinar", description: "Producto de regalo", type: "FREE_PRODUCT", cost: 30, stock: 20 },
      { name: "20% en tu próximo servicio", description: "Descuento en caja", type: "PERCENT_DISCOUNT", cost: 10, discount: 20 },
    ],
  },
  {
    name: "Café Central", domain: "cafecentral.demo", category: "Cafetería", plan: "BUSINESS", type: "HYBRID", programName: "Granos Central", points: "granos",
    primary: "#5B3A29", secondary: "#16A34A", welcome: "Junta granos con cada taza.", branches: ["Sucursal principal", "Cayma", "Plaza"],
    ticket: [8, 60], customers: 60, monthsOld: 4, phoneBase: 922000000, visits: 8,
    rewards: [
      { name: "Café de cortesía", description: "Premio al completar 8 visitas", type: "FREE_PRODUCT", cost: 0, visitPrize: true },
      { name: "Espresso", description: "Una taza sin costo", type: "FREE_PRODUCT", cost: 5 },
      { name: "Postre del día", description: "Sujeto a disponibilidad", type: "FREE_PRODUCT", cost: 12, stock: 40 },
      { name: "S/ 15 de descuento", description: "En compras en tienda", type: "FIXED_DISCOUNT", cost: 20, discount: 15 },
    ],
  },
  {
    name: "Moda Fashion", domain: "modafashion.demo", category: "Tienda de ropa", plan: "STARTER", type: "POINTS", programName: "Fashion Rewards", points: "estrellas",
    primary: "#7C2D5C", secondary: "#00AEEF", welcome: "Estrena y acumula estrellas.", branches: ["Sucursal principal"],
    ticket: [40, 350], customers: 36, monthsOld: 2, phoneBase: 933000000, visits: 10,
    rewards: [
      { name: "10% de descuento", description: "En una prenda", type: "PERCENT_DISCOUNT", cost: 20, discount: 10 },
      { name: "Bolsa de tela", description: "Edición limitada", type: "GIFT", cost: 35, stock: 25 },
      { name: "S/ 50 de descuento", description: "En compras desde S/ 150", type: "FIXED_DISCOUNT", cost: 80, discount: 50 },
    ],
  },
];

async function seedTenant(demo: Demo, passwordHash: string) {
  const existing = await db.tenant.findFirst({ where: { tradeName: demo.name, members: { some: { user: { isDemo: true } } } } });
  if (existing) return console.log(`• ${demo.name}: ya existe, no se modifica`);

  const plan = await db.plan.findUniqueOrThrow({ where: { code: demo.plan } });
  const created = await createTenantWithOwner({
    tradeName: demo.name, category: demo.category, ownerName: `Admin ${demo.name}`, ownerEmail: `admin@${demo.domain}`,
    ownerPassword: PASSWORD, planId: plan.id, emailVerified: true,
  });
  const tenantId = created.tenant.id;
  const programId = created.program.id;
  const born = addMonths(now, -demo.monthsOld);

  await db.user.update({ where: { id: created.user.id }, data: { isDemo: true } });
  await db.tenant.update({
    where: { id: tenantId },
    data: {
      createdAt: born, programName: demo.programName, pointsLabel: demo.points, primaryColor: demo.primary,
      secondaryColor: demo.secondary, welcomeMessage: demo.welcome, address: "Av. Ejército 123, Arequipa", phone: "054 200000",
      terms: "Los puntos no son canjeables por dinero. Premios sujetos a disponibilidad.",
    },
  });

  // Sucursales y equipo
  const branchIds = [created.branch.id];
  for (const name of demo.branches.slice(1)) branchIds.push((await db.branch.create({ data: { tenantId, name } })).id);
  const staffUsers: string[] = [created.user.id];
  for (const [prefix, label, roleCode, branchId] of [
    ["gerente", "Gerente", "MANAGER", branchIds[0]],
    ["cajero", "Cajero", "OPERATOR", branchIds[0]],
  ] as const) {
    const role = await db.role.findUniqueOrThrow({ where: { code: roleCode } });
    const user = await db.user.create({
      data: { email: `${prefix}@${demo.domain}`, name: `${label} ${demo.name}`, passwordHash, isDemo: true, emailVerifiedAt: now },
    });
    const member = await db.tenantMember.create({ data: { tenantId, userId: user.id, roleId: role.id } });
    const staff = await db.staff.create({ data: { tenantId, memberId: member.id, position: label } });
    await db.staffBranch.create({ data: { tenantId, staffId: staff.id, branchId } });
    staffUsers.push(user.id);
  }

  // Programa, premios, niveles
  await db.loyaltyProgram.update({ where: { id: programId }, data: { name: demo.programName, type: demo.type, createdAt: born } });
  const rewards = demo.rewards.map((r) => ({ ...r, id: randomUUID() }));
  await db.reward.createMany({
    data: rewards.map((r) => ({
      id: r.id, tenantId, name: r.name, description: r.description, type: r.type, pointsCost: r.cost,
      stock: r.stock ?? null, discountValue: r.discount ?? null, createdAt: born,
    })),
  });
  const visitPrize = rewards.find((r) => r.visitPrize);
  const rule = await db.loyaltyRule.findFirstOrThrow({ where: { tenantId } });
  await db.loyaltyRule.update({
    where: { id: rule.id },
    data: { amountPerUnit: 10, pointsPerUnit: 1, visitsRequired: demo.visits, visitRewardId: visitPrize?.id ?? null, effectiveFrom: born },
  });
  const tiers = [
    { name: "Bronze", threshold: 0, color: "#B45309" }, { name: "Silver", threshold: 30, color: "#64748B" },
    { name: "Gold", threshold: 80, color: "#CA8A04" }, { name: "Platinum", threshold: 200, color: "#1C4E80" },
  ].map((t) => ({ ...t, id: randomUUID(), tenantId, programId }));
  await db.loyaltyTier.createMany({ data: tiers });

  // Clientes e historial, calculados en memoria
  const customers: Prisma.CustomerCreateManyInput[] = [];
  const cards: Prisma.CustomerCardCreateManyInput[] = [];
  const consents: Prisma.CustomerConsentCreateManyInput[] = [];
  const accounts: Prisma.LoyaltyAccountCreateManyInput[] = [];
  const transactions: Prisma.LoyaltyTransactionCreateManyInput[] = [];
  const ledger: Prisma.LoyaltyLedgerCreateManyInput[] = [];
  const lots: { id: string; tenantId: string; accountId: string; ledgerId: string; original: number; remaining: number; createdAt: Date }[] = [];
  const uses: Prisma.PointLotUseCreateManyInput[] = [];
  const redemptions: Prisma.RewardRedemptionCreateManyInput[] = [];
  const items: Prisma.RewardRedemptionItemCreateManyInput[] = [];
  const stockMoves: Prisma.RewardStockMovementCreateManyInput[] = rewards
    .filter((r) => r.stock)
    .map((r) => ({ tenantId, rewardId: r.id, type: "INITIAL", quantity: r.stock!, createdAt: born }));
  const stockLeft = new Map(rewards.map((r) => [r.id, r.stock ?? null]));
  const maxAge = Math.min(90, demo.monthsOld * 30);

  for (let i = 0; i < demo.customers; i++) {
    const customerId = randomUUID();
    const accountId = randomUUID();
    const isShowcase = i === 0;
    const joined = daysAgo(isShowcase ? maxAge : between(1, maxAge));
    const firstName = isShowcase ? "Cliente" : pick(FIRST);
    const lastName = isShowcase ? "Demo" : pick(LAST);

    let balance = 0, lifetimePoints = 0, spend = 0, visitCount = 0, progress = 0;
    let lastActivity: Date | null = null;
    const myLots: typeof lots = [];

    const addTransaction = (data: {
      type: "PURCHASE" | "VISIT" | "REDEMPTION"; at: Date; amount?: number; points: number; visits?: number; description: string; branchId: string;
    }) => {
      const id = randomUUID();
      const ledgerId = randomUUID();
      const userId = pick(staffUsers);
      balance += data.points;
      transactions.push({
        id, tenantId, accountId, customerId, branchId: data.branchId, ruleId: rule.id, userId, type: data.type,
        amount: data.amount ?? 0, points: data.points, visits: data.visits ?? 0, description: data.description,
        idempotencyKey: `seed-${id}`, requestHash: "seed", createdAt: data.at,
      });
      ledger.push({
        id: ledgerId, tenantId, accountId, customerId, transactionId: id,
        type: data.type === "REDEMPTION" ? "REDEEM" : "EARN", points: data.points, visits: data.visits ?? 0,
        balanceAfter: balance, description: data.description, userId, createdAt: data.at,
      });
      if (data.points > 0) {
        const lot = { id: randomUUID(), tenantId, accountId, ledgerId, original: data.points, remaining: data.points, createdAt: data.at };
        myLots.push(lot);
      } else if (data.points < 0) {
        let pending = -data.points;
        for (const lot of myLots) {
          const take = Math.min(lot.remaining, pending);
          if (take === 0) continue;
          lot.remaining -= take;
          pending -= take;
          uses.push({ tenantId, ledgerId, lotId: lot.id, points: take });
        }
      }
      return { id, userId };
    };

    const grant = (reward: (typeof rewards)[number], transactionId: string, at: Date, branchId: string, source: "POINTS" | "VISITS", userId: string) => {
      const id = randomUUID();
      const age = now.getTime() - at.getTime();
      const status = age > 2 * 86_400_000 ? "CONFIRMED" : "PENDING";
      const left = stockLeft.get(reward.id) ?? null;
      const reserved = left !== null && left > 0;
      if (reserved) {
        stockLeft.set(reward.id, left - 1);
        stockMoves.push({ tenantId, rewardId: reward.id, redemptionId: id, type: "RESERVE", quantity: -1, createdAt: at });
      }
      redemptions.push({
        id, tenantId, customerId, accountId, rewardId: reward.id, transactionId, branchId, source, status, code: randomCode(8),
        pointsSpent: reward.cost, stockReserved: reserved, expiresAt: addDays(at, 7), createdAt: at,
        confirmedAt: status === "CONFIRMED" ? at : null, confirmedById: status === "CONFIRMED" ? userId : null,
      });
      items.push({ tenantId, redemptionId: id, rewardId: reward.id, rewardName: reward.name, unitPoints: reward.cost });
    };

    const events = Array.from({ length: isShowcase ? 9 : between(1, 10) }, () =>
      daysAgo(between(0, Math.max(0, Math.floor((now.getTime() - joined.getTime()) / 86_400_000) - 1))),
    )
      .filter((d) => d >= joined && d <= now)
      .sort((a, b) => a.getTime() - b.getTime());

    const days = new Set<string>();
    for (const at of events) {
      const branchId = pick(branchIds);
      const amount = between(demo.ticket[0], demo.ticket[1]);
      const points = Math.floor(amount / 10);
      addTransaction({ type: "PURCHASE", at, amount, points, branchId, description: `Compra de S/ ${amount}.00` });
      spend += amount;
      lifetimePoints += points;
      lastActivity = at;

      const day = limaDateKey(at);
      if (demo.type === "HYBRID" && !days.has(day)) {
        days.add(day);
        const visit = addTransaction({ type: "VISIT", at: new Date(at.getTime() + 60_000), points: 0, visits: 1, branchId, description: "Visita registrada" });
        visitCount++;
        progress++;
        if (progress >= demo.visits) {
          progress = 0;
          if (visitPrize) grant(visitPrize, visit.id, at, branchId, "VISITS", visit.userId);
        }
      }

      const affordable = rewards.filter((r) => r.cost > 0 && r.cost <= balance && stockLeft.get(r.id) !== 0);
      if (!isShowcase && affordable.length && random() < 0.25) {
        const reward = pick(affordable);
        const later = new Date(at.getTime() + 120_000);
        const redemption = addTransaction({ type: "REDEMPTION", at: later, points: -reward.cost, branchId, description: `Canje: ${reward.name}` });
        grant(reward, redemption.id, later, branchId, "POINTS", redemption.userId);
      }
    }

    const tier = tiers.filter((t) => t.threshold <= lifetimePoints).at(-1);
    customers.push({
      id: customerId, tenantId, firstName, lastName, phone: String(demo.phoneBase + i + 1),
      email: isShowcase || random() < 0.6 ? `cliente${i + 1}@${demo.domain}` : null,
      birthDate: new Date(Date.UTC(between(1970, 2004), between(0, 11), between(1, 28))),
      portalPasswordHash: isShowcase ? passwordHash : null, createdAt: joined, lastActivityAt: lastActivity,
    });
    cards.push({ tenantId, customerId, token: randomToken(24), createdAt: joined });
    if (random() < 0.7) consents.push({ tenantId, customerId, channel: "EMAIL", granted: true, source: "seed", createdAt: joined });
    accounts.push({
      id: accountId, tenantId, customerId, programId, balance, lifetimePoints, lifetimeSpend: spend, visitCount,
      visitProgress: progress, tierId: tier?.id ?? null, createdAt: joined,
    });
    lots.push(...myLots);
  }

  const chronological = <T extends { createdAt?: Date | string }>(rows: T[]) =>
    rows.sort((a, b) => new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime());

  await db.customer.createMany({ data: customers });
  await db.customerCard.createMany({ data: cards });
  await db.customerConsent.createMany({ data: consents });
  await db.loyaltyAccount.createMany({ data: accounts });
  await db.loyaltyTransaction.createMany({ data: chronological(transactions) });
  await db.loyaltyLedger.createMany({ data: chronological(ledger) });
  await db.pointLot.createMany({ data: lots });
  await db.pointLotUse.createMany({ data: uses });
  await db.rewardRedemption.createMany({ data: redemptions });
  await db.rewardRedemptionItem.createMany({ data: items });
  await db.rewardStockMovement.createMany({ data: stockMoves });
  for (const [rewardId, stock] of stockLeft) {
    if (stock !== null) await db.reward.update({ where: { id: rewardId }, data: { stock } });
  }

  await db.campaign.create({
    data: {
      tenantId, name: "Puntos dobles de temporada", description: "Duplicamos tus puntos en cada compra", type: "DOUBLE_POINTS",
      benefit: "MULTIPLIER", benefitValue: 2, startsAt: addDays(now, -3), endsAt: addDays(now, 45), status: "ACTIVE",
    },
  });
  await db.campaign.create({
    data: {
      tenantId, name: "Regalo de cumpleaños", description: "Puntos extra en tu mes", type: "BIRTHDAY",
      benefit: "BONUS_POINTS", benefitValue: 10, startsAt: born, endsAt: addMonths(now, 12), status: "ACTIVE",
    },
  });

  // Suscripción activa con historial de pagos
  const price = plan.priceMonthly!;
  const periodStart = addDays(now, -12);
  const subscription = await db.subscription.update({
    where: { tenantId },
    data: { status: "ACTIVE", price, currentPeriodStart: periodStart, currentPeriodEnd: addMonths(periodStart, 1), createdAt: born },
  });
  await db.payment.createMany({
    data: Array.from({ length: demo.monthsOld }, (_, i) => {
      const paidAt = addMonths(periodStart, i - demo.monthsOld + 1);
      return {
        tenantId, subscriptionId: subscription.id, amount: price, method: "YAPE" as const, status: "APPROVED" as const,
        billingCycle: "MONTHLY" as const, reference: `DEMO-${i + 1}`, paidAt, createdAt: paidAt, periodStart: paidAt, periodEnd: addMonths(paidAt, 1),
      };
    }),
  });
  console.log(`• ${demo.name}: ${customers.length} clientes, ${transactions.length} operaciones, ${redemptions.length} canjes`);
}

async function main() {
  await seedBase(db);
  console.log("Datos de referencia (roles, permisos, planes) listos");

  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    console.log("Producción: se omiten los datos demo. Cree su administrador con: npm run superadmin:create");
    return;
  }

  const passwordHash = await hashPassword(PASSWORD);
  await db.user.upsert({
    where: { email: "superadmin@loyaltyhub.demo" },
    update: {},
    create: {
      email: "superadmin@loyaltyhub.demo", name: "Administrador de plataforma", passwordHash,
      isSuperAdmin: true, isDemo: true, emailVerifiedAt: now,
    },
  });
  for (const demo of DEMOS) await seedTenant(demo, passwordHash);
  console.log(`\nCredenciales demo (solo desarrollo): ver README. Contraseña común: ${PASSWORD}`);
}

main()
  .then(() => db.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await db.$disconnect();
    process.exit(1);
  });
