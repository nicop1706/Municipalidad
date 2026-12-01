import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export const PALETA = ['#3d5750', '#d4a91c', '#1db5a9', '#1b8fb5', '#c2410c', '#7c6a9c', '#64748b'];
const colorEstado: Record<string, string> = { critica: '#dc2626', alta: '#f59e0b', media: '#3d5750', baja: '#94a3b8' };

export function GraficoBarras({ datos, clave, valor = 'total', alto = 260, horizontal = false }: { datos: Record<string, any>[]; clave: string; valor?: string; alto?: number; horizontal?: boolean }) {
  if (!datos.length) return <p className="py-8 text-center text-sm text-gray-500">Sin datos para graficar.</p>;
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <BarChart data={datos} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: horizontal ? 40 : 0, right: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e3ebea" vertical={false} />
        {horizontal ? <><XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} /><YAxis type="category" dataKey={clave} tick={{ fontSize: 11 }} width={110} /></> : <><XAxis dataKey={clave} tick={{ fontSize: 11 }} interval={0} angle={datos.length > 6 ? -25 : 0} textAnchor={datos.length > 6 ? 'end' : 'middle'} height={datos.length > 6 ? 60 : 30} /><YAxis tick={{ fontSize: 11 }} allowDecimals={false} /></>}
        <Tooltip />
        <Bar dataKey={valor} fill="#3d5750" radius={[6, 6, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}
export function GraficoLinea({ datos, clave, series, alto = 260 }: { datos: Record<string, any>[]; clave: string; series: { clave: string; nombre: string }[]; alto?: number }) {
  if (!datos.length) return <p className="py-8 text-center text-sm text-gray-500">Sin datos para graficar.</p>;
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <AreaChart data={datos} margin={{ right: 8 }}>
        <defs>{series.map((s, i) => <linearGradient key={s.clave} id={`rel-${s.clave}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={PALETA[i]} stopOpacity={0.28} /><stop offset="1" stopColor={PALETA[i]} stopOpacity={0} /></linearGradient>)}</defs>
        <CartesianGrid stroke="#e3ebea" vertical={false} />
        <XAxis dataKey={clave} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ background: '#3d5750', border: 0, borderRadius: 12, color: '#fff', fontSize: 12 }} itemStyle={{ color: '#fff' }} labelStyle={{ color: '#fff' }} />{series.length > 1 && <Legend />}
        {series.map((s, i) => <Area key={s.clave} type="monotone" dataKey={s.clave} name={s.nombre} stroke={PALETA[i]} strokeWidth={2} fill={`url(#rel-${s.clave})`} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />)}
      </AreaChart>
    </ResponsiveContainer>
  );
}
export function GraficoTorta({ datos, clave, valor = 'total', alto = 260, porPrioridad = false }: { datos: Record<string, any>[]; clave: string; valor?: string; alto?: number; porPrioridad?: boolean }) {
  if (!datos.length) return <p className="py-8 text-center text-sm text-gray-500">Sin datos para graficar.</p>;
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <PieChart>
        <Pie data={datos} dataKey={valor} nameKey={clave} innerRadius={62} outerRadius={92} paddingAngle={0} stroke="none">
          {datos.map((d, i) => <Cell key={i} fill={porPrioridad ? colorEstado[d[clave]] ?? PALETA[i % PALETA.length] : PALETA[i % PALETA.length]} />)}
        </Pie>
        <Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
