'use client';

import React from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  ComposedChart,
} from 'recharts';
import { Card } from '@/components/ui/card';

interface SalesChartProps {
  data: Array<{
    date: string;
    grossSales: number;
    avgSalePerOrder: number;
  }>;
}

export function SalesChart({ data }: SalesChartProps) {
  // Show message if no data
  if (!data || data.length === 0) {
    return (
      <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 shadow-xs rounded-2xl p-6 h-full flex flex-col">
        <div className="mb-6">
          <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-50 uppercase tracking-wider mb-1">
            Daily Sales Performance
          </h3>
          <p className="text-zinc-500 text-xs">
            Gross sales and average sale per order trends
          </p>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-zinc-400">
            <p className="text-sm font-semibold">No sales data available</p>
            <p className="text-xs mt-1">Sales will appear here once transactions are recorded</p>
          </div>
        </div>
      </Card>
    );
  }
  
  return (
    <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 shadow-xs rounded-2xl p-6 h-full flex flex-col">
      <div className="mb-6">
        <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-50 uppercase tracking-wider mb-1">
          Daily Sales Performance
        </h3>
        <p className="text-zinc-500 text-xs">
          Gross sales and average sale per order trends
        </p>
      </div>

      <div className="flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{
              top: 5,
              right: 10,
              left: 10,
              bottom: 5,
            }}
          >
            <defs>
              <linearGradient id="grossSalesGradient" x1="0" y1="0" x2="0" y2="1">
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
              dataKey="date"
              stroke="rgb(161 161 170)"
              className="text-xs font-medium"
              tick={{ fontSize: 11, fill: 'rgb(161 161 170)' }}
              tickLine={false}
              axisLine={{ stroke: 'rgb(244 244 245)' }}
            />
            <YAxis
              stroke="rgb(161 161 170)"
              className="text-xs font-medium"
              tick={{ fontSize: 11, fill: 'rgb(161 161 170)' }}
              tickLine={false}
              axisLine={{ stroke: 'rgb(244 244 245)' }}
              tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}k`}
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
              formatter={(value: any) => [`₹${Number(value).toLocaleString()}`, '']}
            />
            <Legend
              wrapperStyle={{
                fontSize: '11px',
                fontWeight: 600,
                paddingTop: '16px',
              }}
              iconType="circle"
            />
            <Area
              type="monotone"
              dataKey="grossSales"
              fill="url(#grossSalesGradient)"
              stroke="none"
            />
            <Line
              type="monotone"
              dataKey="grossSales"
              name="Gross Sales"
              stroke="rgb(20 184 166)"
              strokeWidth={2.5}
              dot={{
                fill: 'white',
                stroke: 'rgb(20 184 166)',
                strokeWidth: 2.5,
                r: 5,
              }}
              activeDot={{
                r: 7,
                strokeWidth: 3,
                fill: 'white',
                stroke: 'rgb(20 184 166)',
              }}
            />
            <Line
              type="monotone"
              dataKey="avgSalePerOrder"
              name="Avg Sale/Order"
              stroke="rgb(236 72 153)"
              strokeWidth={2.5}
              strokeDasharray="5 5"
              dot={{
                fill: 'white',
                stroke: 'rgb(236 72 153)',
                strokeWidth: 2.5,
                r: 5,
              }}
              activeDot={{
                r: 7,
                strokeWidth: 3,
                fill: 'white',
                stroke: 'rgb(236 72 153)',
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
