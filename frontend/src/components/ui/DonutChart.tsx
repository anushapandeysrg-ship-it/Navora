import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { colors } from '../../styles/tokens';

export function DonutChart({ data, center, caption }: {
  data: { name: string; value: number; color: string }[];
  center: string;
  caption: string;
}) {
  return (
    <div>
      <div className="relative h-40">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={72} stroke={colors.surface} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="font-heading text-2xl font-bold text-noir">{center}</span>
          <span className="text-[11px] text-navora-muted">{caption}</span>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-2 text-xs">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: d.color }} />
            {d.name}: {d.value}
          </li>
        ))}
      </ul>
    </div>
  );
}
