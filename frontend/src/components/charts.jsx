'use client';
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, LineChart, Line, AreaChart, Area,
} from 'recharts';
import { Card, CardHeader, EmptyState } from './ui';
import { BarChart3 } from 'lucide-react';

// Validated categorical order (fixed, never cycled). Light-surface contrast is < 3:1 for slots 2–4,
// so every chart ships a legend + hover tooltip as relief.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const AXIS = { fontSize: 11, fill: '#64748b' };
const GRID = '#eef2f7';

function TooltipBox({ active, payload, label, valueFormatter = (v) => v }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      {label != null && <div className="mb-1 font-semibold text-slate-800">{label}</div>}
      {payload.map((p) => (
        <div key={p.dataKey || p.name} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.fill }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-semibold text-slate-900">{valueFormatter(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

const LegendText = (v) => <span className="text-xs text-slate-600">{v}</span>;

export function ChartCard({ title, subtitle, icon, children, empty, height = 260, action }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title={title} subtitle={subtitle} icon={icon} action={action} />
      <div className="flex-1 p-4" style={{ minHeight: height }}>
        {empty ? <EmptyState icon={BarChart3} title="No data yet" message="This chart fills in as activity is recorded." /> : <div style={{ height }}>{children}</div>}
      </div>
    </Card>
  );
}

/** Donut with a total in the middle. data: [{ name, value, color }] */
export function Donut({ data, total, totalLabel = 'Total' }) {
  const rows = data.filter((d) => d.value > 0);
  return (
    <div className="flex h-full flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-full min-h-[180px] w-full sm:w-1/2">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={2} stroke="#fff" strokeWidth={2} cornerRadius={4}>
              {rows.map((d, i) => <Cell key={d.name} fill={d.color || SERIES[i % SERIES.length]} />)}
            </Pie>
            <Tooltip content={<TooltipBox />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-2xl font-bold text-slate-900">{total ?? rows.reduce((s, d) => s + d.value, 0)}</div>
          <div className="text-[11px] text-slate-500">{totalLabel}</div>
        </div>
      </div>
      <ul className="w-full space-y-1.5 sm:w-1/2">
        {rows.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color || SERIES[i % SERIES.length] }} />
            <span className="text-slate-600">{d.name}</span>
            <span className="ml-auto font-semibold text-slate-900">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** series: [{ key, name }] — colors follow the series' position in the definition, not rank. */
export function Bars({ data, xKey = 'month', series, stacked, layout = 'horizontal', valueFormatter }) {
  const vertical = layout === 'vertical';
  return (
    <ResponsiveContainer>
      <BarChart data={data} layout={layout} margin={{ top: 4, right: 8, left: vertical ? 8 : -16, bottom: 0 }} barGap={2} barCategoryGap="28%">
        <CartesianGrid stroke={GRID} vertical={vertical} horizontal={!vertical} />
        {vertical ? (
          <>
            <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={valueFormatter} />
            <YAxis type="category" dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} width={130} />
          </>
        ) : (
          <>
            <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={valueFormatter} />
          </>
        )}
        <Tooltip content={<TooltipBox valueFormatter={valueFormatter} />} cursor={{ fill: 'rgba(99,102,241,.06)' }} />
        {series.length > 1 && <Legend iconType="circle" iconSize={8} formatter={LegendText} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color || SERIES[i]} stackId={stacked ? 'a' : undefined} radius={stacked ? (i === series.length - 1 ? (vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0) : vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={36} stroke="#fff" strokeWidth={stacked ? 1 : 0} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Lines({ data, xKey = 'month', series, valueFormatter, area }) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <ResponsiveContainer>
      <Chart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={valueFormatter} />
        <Tooltip content={<TooltipBox valueFormatter={valueFormatter} />} cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }} />
        {series.length > 1 && <Legend iconType="circle" iconSize={8} formatter={LegendText} />}
        {series.map((s, i) =>
          area ? (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color || SERIES[i]} fill={s.color || SERIES[i]} fillOpacity={0.12} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} connectNulls />
          ) : (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color || SERIES[i]} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} dot={{ r: 3, strokeWidth: 0, fill: s.color || SERIES[i] }} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} connectNulls />
          )
        )}
      </Chart>
    </ResponsiveContainer>
  );
}
