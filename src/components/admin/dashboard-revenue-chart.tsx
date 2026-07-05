'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export interface DailyRevenue {
  day: number;
  revenue: number;
  label: string; // e.g. "Jul 3"
}

interface Props {
  data: DailyRevenue[];
  currencySymbol?: string;
  tickLabels?: string[];
}

function formatY(value: number, sym: string): string {
  if (value >= 100000) return `${sym}${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `${sym}${(value / 1000).toFixed(0)}K`;
  return `${sym}${value}`;
}

export function DashboardRevenueChart({
  data,
  currencySymbol = '₹',
  tickLabels,
}: Props) {
  if (!data || data.length === 0) {
    return (
      <div className="h-[220px] flex items-center justify-center text-zinc-400 dark:text-zinc-600 text-sm">
        No revenue data for this month yet
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(20 184 166)" stopOpacity={0.15} />
            <stop offset="100%" stopColor="rgb(20 184 166)" stopOpacity={0.01} />
          </linearGradient>
        </defs>

        <CartesianGrid
          strokeDasharray="3 3"
          stroke="rgb(244 244 245)"
          className="dark:stroke-zinc-800"
          vertical={false}
        />

        <XAxis
          dataKey="label"
          ticks={tickLabels}
          tick={{ fontSize: 11, fill: 'rgb(161 161 170)' }}
          axisLine={{ stroke: 'rgb(244 244 245)' }}
          tickLine={false}
          interval={0}
          className="dark:[&>*]:fill-zinc-400"
        />

        <YAxis
          tickFormatter={(v: number) => formatY(v, currencySymbol)}
          tick={{ fontSize: 11, fill: 'rgb(161 161 170)' }}
          axisLine={{ stroke: 'rgb(244 244 245)' }}
          tickLine={false}
          width={56}
          className="dark:[&>*]:fill-zinc-400"
        />

        <Tooltip
          contentStyle={{
            backgroundColor: 'white',
            border: '1px solid rgb(228 228 231)',
            borderRadius: '12px',
            padding: '12px',
            boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
          }}
          labelStyle={{
            color: 'rgb(24 24 27)',
            fontWeight: 700,
            fontSize: '12px',
            marginBottom: '8px',
          }}
          itemStyle={{
            fontSize: '11px',
            fontWeight: 600,
          }}
          formatter={(value: any) => [
            `${currencySymbol}${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
            '',
          ]}
        />

        <Area
          type="monotone"
          dataKey="revenue"
          stroke="rgb(20 184 166)"
          strokeWidth={2.5}
          fill="url(#revenueGradient)"
          dot={{
            fill: 'white',
            stroke: 'rgb(20 184 166)',
            strokeWidth: 2.5,
            r: 4,
          }}
          activeDot={{
            r: 6,
            strokeWidth: 3,
            fill: 'white',
            stroke: 'rgb(20 184 166)',
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
