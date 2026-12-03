import Link from "next/link";
import {
  BarChart3, Check, Gift, Palette, QrCode, ShieldCheck, Smartphone, Store, Users,
} from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/settings";
import { formatMoney, formatNumber } from "@/lib/utils/format";

// Los precios salen de la base de datos y se revalidan cada pocos minutos.
export const revalidate = 300;

const BENEFITS = [
  { title: "Clientes que regresan", text: "Premie la frecuencia y el consumo con reglas que usted define." },
  { title: "Sin aplicaciones", text: "Cada cliente consulta su tarjeta y sus puntos desde el navegador." },
  { title: "Con su marca", text: "Logo, colores y nombre del programa propios en la tarjeta y el portal." },
];

const STEPS = [
  { title: "Registre su negocio", text: "Configure puntos, visitas, niveles y recompensas." },
  { title: "Inscriba a sus clientes", text: "Cada uno recibe una tarjeta digital con código QR." },
  { title: "Escanee en caja", text: "Acumule compras o visitas y valide canjes en segundos." },
];

const FEATURES = [
  { icon: QrCode, title: "Tarjeta digital y QR", text: "Código opaco y revocable; búsqueda por teléfono como respaldo." },
  { icon: Gift, title: "Recompensas y canjes", text: "Stock, vigencia, niveles y códigos de un solo uso." },
  { icon: Store, title: "Varias sucursales", text: "Empleados y permisos por sede." },
  { icon: Users, title: "Base de clientes", text: "Historial, consentimientos y exportación a Excel." },
  { icon: BarChart3, title: "Reportes", text: "Actividad, recurrencia y puntos, en PDF o Excel." },
  { icon: ShieldCheck, title: "Datos aislados", text: "La información de cada empresa está separada en la base de datos." },
  { icon: Palette, title: "White Label", text: "Su identidad visual en el portal de sus clientes." },
  { icon: Smartphone, title: "Funciona en móvil", text: "Caja y portal diseñados para pantallas pequeñas." },
];

const CATEGORIES = [
  "Barberías", "Restaurantes", "Cafeterías", "Tiendas de ropa", "Minimarkets", "Gimnasios", "Farmacias", "Hoteles",
  "Salones de belleza", "Spas", "Clínicas", "Ferreterías",
];

const FAQ = [
  { q: "¿Mis clientes deben instalar algo?", a: "No. El portal funciona en cualquier navegador." },
  { q: "¿Los puntos sirven en otros negocios?", a: "No. Cada negocio tiene su propio programa y saldos independientes." },
  { q: "¿Qué pasa si cambio las reglas?", a: "Se publica una nueva versión. Las operaciones anteriores no cambian." },
  { q: "¿Cómo se paga la suscripción?", a: "Registrando su pago (transferencia, Yape, Plin u otro), que verificamos manualmente. No cobramos en línea todavía." },
  { q: "¿Cómo se corrige un error en caja?", a: "Con una reversión autorizada, que queda registrada. El historial nunca se borra." },
];

const TILE = "rounded-3xl bg-card shadow-card";

/** Ilustración decorativa de la tarjeta digital; no representa datos reales. */
function HeroCard() {
  return (
    <div className="mx-auto mt-16 w-full max-w-sm -rotate-3 rounded-3xl bg-linear-to-br from-[#2b2b30] to-[#0b0b0d] p-6 text-left text-white shadow-float" aria-hidden>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-white/70">Su negocio</span>
        <Gift className="size-5 text-[#2997ff]" />
      </div>
      <p className="mt-8 text-2xl font-semibold tracking-tight">Su programa de fidelidad</p>
      <div className="mt-6 flex items-end justify-between">
        <div className="flex gap-2">
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`size-5 rounded-full border-2 border-[#2997ff] ${i < 3 ? "bg-[#2997ff]" : ""}`} />)}
        </div>
        <span className="grid size-16 place-items-center rounded-2xl bg-white text-neutral-900"><QrCode className="size-11" strokeWidth={1.5} /></span>
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
      <h2 className="mb-10 text-center text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
      {children}
    </section>
  );
}

export default async function LandingPage() {
  const [plans, settings] = await Promise.all([
    db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    getPlatformSettings(db),
  ]);
  const limit = (value: number | null, singular: string, plural: string) =>
    value
      ? `Hasta ${formatNumber(value)} ${value === 1 ? singular : plural}`
      : `${plural[0].toUpperCase()}${plural.slice(1)} a medida`;

  return (
    <div className="bg-background">
      <header className="sticky top-0 z-20 border-b border-black/5 bg-background/75 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Logo />
          <nav className="hidden gap-6 text-sm text-muted-foreground md:flex" aria-label="Secciones">
            <a href="#como-funciona" className="hover:text-foreground">Cómo funciona</a>
            <a href="#funcionalidades" className="hover:text-foreground">Funcionalidades</a>
            <a href="#planes" className="hover:text-foreground">Planes</a>
            <a href="#preguntas" className="hover:text-foreground">Preguntas</a>
          </nav>
          <div className="flex gap-2">
            <Button asChild variant="ghost" size="sm"><Link href="/login">Ingresar</Link></Button>
            <Button asChild size="sm"><Link href="/register">Registrar negocio</Link></Button>
          </div>
        </div>
      </header>

      <main>
        <section className="overflow-hidden bg-[radial-gradient(70rem_36rem_at_50%_-6rem,#dcebfb,transparent)]">
          <div className="mx-auto max-w-6xl px-4 pt-20 pb-16 text-center sm:pt-28">
            <p className="text-base font-semibold text-primary">Fidelización para cualquier rubro</p>
            <h1 className="mx-auto mt-4 max-w-4xl text-5xl leading-[1.05] font-bold tracking-[-0.03em] sm:text-7xl">
              Convierta cada compra en un motivo para volver
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground sm:text-xl">
              LoyaltyHub le da a su negocio un programa propio de puntos, visitas y recompensas, con tarjeta digital y control desde caja.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg"><Link href="/register">Probar {settings.trialDays} días gratis</Link></Button>
              <Button asChild size="lg" variant="outline"><a href="#como-funciona">Ver cómo funciona</a></Button>
            </div>
            <HeroCard />
          </div>
        </section>

        <Section id="beneficios" title="Por qué fidelizar con LoyaltyHub">
          <div className="grid gap-4 sm:grid-cols-3">
            {BENEFITS.map((b) => (
              <div key={b.title} className={`${TILE} p-7`}>
                <h3 className="text-xl font-semibold tracking-tight">{b.title}</h3>
                <p className="mt-2 text-muted-foreground">{b.text}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section id="como-funciona" title="Cómo funciona">
          <ol className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className={`${TILE} p-7 text-center`}>
                <span className="mx-auto grid size-11 place-items-center rounded-full bg-accent text-lg font-semibold text-accent-foreground">{i + 1}</span>
                <h3 className="mt-5 text-lg font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-2 text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="rubros" title="Para su tipo de negocio">
          <ul className="flex flex-wrap justify-center gap-2.5">
            {CATEGORIES.map((c) => <li key={c} className="rounded-full bg-card px-5 py-2.5 text-sm font-medium shadow-card">{c}</li>)}
            <li className="rounded-full border border-dashed border-input px-5 py-2.5 text-sm text-muted-foreground">y cualquier otro</li>
          </ul>
        </Section>

        <Section id="funcionalidades" title="Funcionalidades">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className={`${TILE} p-6`}>
                <Icon className="size-7 text-primary" strokeWidth={1.6} aria-hidden />
                <h3 className="mt-5 font-semibold tracking-tight">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section id="planes" title="Planes y precios">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => (
              <div key={plan.id} className={`${TILE} flex flex-col p-6`}>
                <h3 className="text-xl font-semibold tracking-tight">{plan.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
                <p className="mt-5 text-4xl font-bold tracking-tight">
                  {plan.priceMonthly ? formatMoney(plan.priceMonthly) : "A medida"}
                  {plan.priceMonthly && <span className="text-sm font-normal text-muted-foreground"> /mes</span>}
                </p>
                {plan.priceYearly && <p className="text-xs text-muted-foreground">o {formatMoney(plan.priceYearly)} al año</p>}
                <ul className="my-4 grid gap-2 text-sm">
                  {[limit(plan.maxBranches, "sucursal", "sucursales"), limit(plan.maxCustomers, "cliente", "clientes")].map((item) => (
                    <li key={item} className="flex gap-2"><Check className="size-4 text-success" aria-hidden />{item}</li>
                  ))}
                </ul>
                <Button asChild className="mt-auto">
                  {plan.priceMonthly || !settings.supportEmail
                    ? <Link href="/register">Empezar</Link>
                    : <a href={`mailto:${settings.supportEmail}`}>Contactar</a>}
                </Button>
              </div>
            ))}
          </div>
        </Section>

        <Section id="preguntas" title="Preguntas frecuentes">
          <div className={`${TILE} mx-auto max-w-3xl divide-y divide-black/5 px-6`}>
            {FAQ.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="font-medium">{item.q}</summary>
                <p className="mt-2 text-sm text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </Section>

        <section className="mx-auto max-w-6xl px-4 pb-20">
          <div className="flex flex-col items-center gap-6 rounded-3xl bg-[#1d1d1f] px-6 py-16 text-center text-white">
            <div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Lance su programa hoy</h2>
              <p className="mt-3 text-lg text-white/70">{settings.trialDays} días de prueba. Sin tarjeta.</p>
            </div>
            <Button asChild size="lg"><Link href="/register">Registrar mi negocio</Link></Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-black/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground">
          <Logo />
          <div className="flex gap-4">
            <Link href="/privacidad" className="hover:text-foreground">Privacidad</Link>
            {settings.supportEmail && <a href={`mailto:${settings.supportEmail}`} className="hover:text-foreground">Soporte</a>}
          </div>
        </div>
      </footer>
    </div>
  );
}
