import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { colors } from '../../styles/tokens';

export function CountChart({ data, x, bars }: {
  data: object[];
  x: string;
  bars: { key: string; name: string; color: string }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke={colors.border} vertical={false} />
        <XAxis dataKey={x} tick={{ fontSize: 11, fill: colors.mutedText }} axisLine={false} tickLine={false} />
        <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11, fill: colors.mutedText }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ background: colors.bgSurface, border: `1px solid ${colors.border}`, borderRadius: 10, fontSize: 12 }} />
        {bars.map((b) => <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color} radius={[4, 4, 0, 0]} maxBarSize={28} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}
