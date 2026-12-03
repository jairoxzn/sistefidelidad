"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Camera, CircleCheck, LoaderCircle, Search, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { controlClass } from "@/components/shared/ui-bits";
import { formatNumber } from "@/lib/utils/format";
import {
  operationCustomerAction, purchaseAction, resolveQrAction, searchCustomersAction, visitAction,
} from "@/modules/loyalty/actions";
import { confirmRedemptionAction, redeemAction } from "@/modules/rewards/actions";
import { QrCamera } from "./qr-scanner";

type Customer = Extract<Awaited<ReturnType<typeof operationCustomerAction>>, { ok: true }>["data"];
type Match = { id: string; firstName: string; lastName: string; phone: string };
type Branch = { id: string; name: string; allowEarn: boolean; allowRedeem: boolean };

const newKey = () =>
  typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function OperatePanel({ branches, pointsLabel, initialCustomerId }: {
  branches: Branch[]; pointsLabel: string; initialCustomerId?: string;
}) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [scanning, setScanning] = useState(false);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  // La clave solo se renueva tras el éxito: reintentar no duplica la operación.
  const [key, setKey] = useState(newKey);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const branch = branches.find((b) => b.id === branchId);

  async function load(customerId: string) {
    const result = await operationCustomerAction(customerId);
    if (!result.ok) return void toast.error(result.error);
    setCustomer(result.data);
  }

  function select(customerId: string) {
    setMatches([]);
    setQuery("");
    setConfirmation(null);
    setAmount("");
    setReference("");
    setKey(newKey());
    startTransition(() => load(customerId));
  }

  useEffect(() => {
    if (initialCustomerId) startTransition(() => load(initialCustomerId));
  }, [initialCustomerId]);

  useEffect(() => {
    const term = query.trim();
    const timer = setTimeout(async () => {
      if (term.length < 3) return setMatches([]);
      const result = await searchCustomersAction(term);
      if (result.ok) setMatches(result.data);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  async function scanned(value: string) {
    setScanning(false);
    const result = await resolveQrAction(value);
    if (!result.ok) return void toast.error(result.error);
    select(result.data.customerId);
  }

  function run<T>(operation: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, success: (data: T) => string) {
    startTransition(async () => {
      setConfirmation(null);
      const result = await operation();
      if (!result.ok) return void toast.error(result.error);
      const message = success(result.data);
      setConfirmation(message);
      toast.success(message);
      setKey(newKey());
      setAmount("");
      setReference("");
      if (customer) await load(customer.id);
    });
  }

  const registerPurchase = (event: React.FormEvent) => {
    event.preventDefault();
    run(
      () => purchaseAction({ customerId: customer!.id, branchId, amount, reference, idempotencyKey: key }),
      (data) => `Compra registrada: +${formatNumber(data.points)} ${pointsLabel}. Saldo: ${formatNumber(data.balance)}.`,
    );
  };

  const registerVisit = () =>
    run(
      () => visitAction({ customerId: customer!.id, branchId, idempotencyKey: key }),
      (data) => (data.reward ? `Visita registrada. ¡Ganó "${data.reward.name}"! Código ${data.reward.code}.` : "Visita registrada."),
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <section className="grid content-start gap-4 rounded-2xl border border-black/5 bg-card p-5 shadow-card">
        <div className="grid gap-1.5">
          <Label htmlFor="branch">Sucursal</Label>
          <select id="branch" className={controlClass} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <Button type="button" onClick={() => setScanning((v) => !v)} variant={scanning ? "outline" : "default"}>
          {scanning ? <X /> : <Camera />} {scanning ? "Cerrar cámara" : "Escanear QR"}
        </Button>
        {scanning && <QrCamera onScan={scanned} />}
        <div className="grid gap-1.5">
          <Label htmlFor="search">Buscar por teléfono o nombre</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input id="search" className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Mínimo 3 caracteres" autoComplete="off" />
          </div>
          {matches.length > 0 && (
            <ul className="divide-y overflow-hidden rounded-xl border">
              {matches.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => select(m.id)} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-accent">
                    <span>{m.firstName} {m.lastName}</span>
                    <span className="text-muted-foreground">{m.phone}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-card p-5 shadow-card" aria-live="polite">
        {!customer ? (
          <div className="grid h-full min-h-64 place-items-center text-center text-sm text-muted-foreground">
            {pending ? <LoaderCircle className="size-6 animate-spin" /> : (
              <div><UserRound className="mx-auto mb-2 size-8 opacity-50" />Escanee una tarjeta o busque un cliente</div>
            )}
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
              <div>
                <Link href={`/dashboard/customers/${customer.id}`} className="text-lg font-semibold hover:underline">{customer.name}</Link>
                <p className="text-sm text-muted-foreground">Socio N.º {customer.memberNumber} · {customer.phone}{customer.tier && ` · Nivel ${customer.tier}`}</p>
              </div>
              <div className="text-right">
                <p className="text-5xl font-semibold tracking-tight tabular-nums text-primary" data-testid="balance">{formatNumber(customer.balance)}</p>
                <p className="text-xs text-muted-foreground">{pointsLabel}</p>
              </div>
            </div>

            {customer.programType !== "POINTS" && customer.visitsRequired > 0 && (
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Visitas: {customer.visitProgress} de {customer.visitsRequired}</p>
                <Progress value={(customer.visitProgress / customer.visitsRequired) * 100} />
              </div>
            )}

            {confirmation && (
              <p role="status" className="flex items-start gap-2 rounded-xl bg-green-50 p-3.5 text-sm text-green-800">
                <CircleCheck className="size-5 shrink-0" /> {confirmation}
              </p>
            )}

            <Tabs defaultValue="purchase">
              <TabsList>
                <TabsTrigger value="purchase">Compra</TabsTrigger>
                {customer.programType !== "POINTS" && <TabsTrigger value="visit">Visita</TabsTrigger>}
                <TabsTrigger value="redeem">Canjes{customer.pending.length > 0 && ` (${customer.pending.length})`}</TabsTrigger>
              </TabsList>

              <TabsContent value="purchase">
                <form onSubmit={registerPurchase} className="grid max-w-sm gap-3 pt-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="amount">Monto de la compra (S/)</Label>
                    <Input id="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="reference">Comprobante (opcional)</Label>
                    <Input id="reference" value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} />
                  </div>
                  <Button type="submit" disabled={pending || !branch?.allowEarn}>
                    {pending && <LoaderCircle className="animate-spin" />} Registrar compra
                  </Button>
                  {!branch?.allowEarn && <p className="text-xs text-destructive">Esta sucursal no permite acumular.</p>}
                </form>
              </TabsContent>

              <TabsContent value="visit">
                <div className="grid max-w-sm gap-3 pt-3">
                  <p className="text-sm text-muted-foreground">Suma una visita al cliente en esta sucursal.</p>
                  <Button type="button" onClick={registerVisit} disabled={pending || !branch?.allowEarn}>Registrar visita</Button>
                </div>
              </TabsContent>

              <TabsContent value="redeem">
                <div className="grid gap-4 pt-3">
                  {customer.pending.length > 0 && (
                    <div>
                      <h3 className="mb-2 text-sm font-semibold">Pendientes de entrega</h3>
                      <ul className="divide-y overflow-hidden rounded-xl border">
                        {customer.pending.map((p) => (
                          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                            <span>{p.reward} · <span className="font-mono">{p.code}</span></span>
                            <Button size="sm" disabled={pending || !branch?.allowRedeem}
                              onClick={() => run(() => confirmRedemptionAction(p.id, branchId), () => `Entrega confirmada: ${p.reward}`)}>
                              Confirmar entrega
                            </Button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">Canjear {pointsLabel}</h3>
                    {customer.rewards.length === 0 ? <p className="text-sm text-muted-foreground">No hay recompensas vigentes.</p> : (
                      <ul className="divide-y overflow-hidden rounded-xl border">
                        {customer.rewards.map((r) => (
                          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                            <span>
                              {r.name}
                              <span className="text-muted-foreground"> · {formatNumber(r.cost)} {pointsLabel}{r.stock !== null && ` · stock ${r.stock}`}</span>
                            </span>
                            <Button size="sm" variant="outline"
                              disabled={pending || !branch?.allowRedeem || customer.balance < r.cost || r.stock === 0}
                              onClick={() => run(
                                () => redeemAction({ customerId: customer.id, rewardId: r.id, branchId, idempotencyKey: key }),
                                (data) => `Canje creado con código ${data.code}. Confirme la entrega.`,
                              )}>
                              Canjear
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </section>
    </div>
  );
}
