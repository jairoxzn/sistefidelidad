"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney, formatNumber } from "@/lib/utils/format";

// Pareja validada para daltonismo y contraste sobre blanco.
const COLORS = ["#0B7FC1", "#D97706"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

/** "2026-12-03" → "3 dic" · "2026-12" → "dic 26" */
function shortLabel(value: string) {
  const [year, month, day] = value.split("-");
  if (!month) return value;
  return day ? `${Number(day)} ${MONTHS[Number(month) - 1]}` : `${MONTHS[Number(month) - 1]} ${year.slice(2)}`;
}

type Props = {
  data: Record<string, string | number>[];
  x: string;
  series: { key: string; label: string }[];
  kind?: "bar" | "area";
  money?: boolean;
  height?: number;
};

export function Chart({ data, x, series, kind = "bar", money = false, height = 240 }: Props) {
  const format = (value: unknown) => (money ? formatMoney(Number(value)) : formatNumber(Number(value)));
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="#e2e8f0" />
      <XAxis dataKey={x} tickFormatter={shortLabel} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={{ stroke: "#cbd5e1" }} minTickGap={16} />
      <YAxis width={48} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} allowDecimals={false}
        tickFormatter={(v: number) => Intl.NumberFormat("es-PE", { notation: "compact" }).format(v)} />
      <Tooltip formatter={format} labelFormatter={(label) => shortLabel(String(label))} cursor={{ fill: "#f1f5f9" }}
        contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12 }} />
      {series.length > 1 && <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: "#1a1a1b" }}>{v}</span>} />}
    </>
  );

  return (
    <div className="p-3">
      <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 600, height }}>
        {kind === "bar" ? (
          <BarChart data={data} barGap={2}>
            {axes}
            {series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[i]} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            ))}
          </BarChart>
        ) : (
          <AreaChart data={data}>
            {axes}
            {series.map((s, i) => (
              <Area key={s.key} dataKey={s.key} name={s.label} stroke={COLORS[i]} strokeWidth={2} fill={COLORS[i]} fillOpacity={0.1} type="monotone" isAnimationActive={false} />
            ))}
          </AreaChart>
        )}
      </ResponsiveContainer>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-muted-foreground">Ver como tabla</summary>
        <div className="mt-2 max-h-48 overflow-auto">
          <table className="w-full tabular-nums">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 font-medium">Período</th>
                {series.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={String(row[x])} className="border-t">
                  <td className="py-1">{shortLabel(String(row[x]))}</td>
                  {series.map((s) => <td key={s.key} className="py-1 text-right">{format(row[s.key])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
