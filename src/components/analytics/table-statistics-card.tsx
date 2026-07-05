import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Users, Clock, TrendingUp, IndianRupee } from 'lucide-react';
import { createClient } from '@/utils/supabase/server';

export async function TableStatisticsCard() {
  const supabase = await createClient();

  // Query table statistics with session data
  const { data: sessions } = await supabase
    .from('sessions')
    .select(`
      id,
      table_id,
      started_at,
      completed_at,
      total_amount,
      status,
      restaurant_tables (
        id,
        table_number,
        capacity
      )
    `)
    .in('status', ['COMPLETED', 'ARCHIVED'])
    .not('completed_at', 'is', null);

  // Aggregate by table
  const tablesMap: Record<string, {
    tableNumber: string;
    capacity: number;
    timesOccupied: number;
    totalSeconds: number;
    grossRevenue: number;
  }> = {};

  (sessions || []).forEach((session: any) => {
    if (!session.restaurant_tables) return;
    
    const table = session.restaurant_tables;
    const key = table.id;

    // Calculate session duration in seconds
    const startTime = new Date(session.started_at).getTime();
    const endTime = new Date(session.completed_at).getTime();
    const durationSeconds = Math.floor((endTime - startTime) / 1000);

    if (tablesMap[key]) {
      tablesMap[key].timesOccupied += 1;
      tablesMap[key].totalSeconds += durationSeconds;
      tablesMap[key].grossRevenue += Number(session.total_amount) || 0;
    } else {
      tablesMap[key] = {
        tableNumber: table.table_number,
        capacity: table.capacity,
        timesOccupied: 1,
        totalSeconds: durationSeconds,
        grossRevenue: Number(session.total_amount) || 0,
      };
    }
  });

  // Convert to array and sort by gross revenue
  const topTables = Object.values(tablesMap)
    .filter(t => t.grossRevenue > 0)
    .sort((a, b) => b.grossRevenue - a.grossRevenue)
    .slice(0, 10);

  // Calculate max revenue for progress bars
  const maxRevenue = topTables.length > 0 ? topTables[0].grossRevenue : 1;

  // Check if we have any data
  const hasData = topTables.length > 0;

  // Format time
  const formatTime = (totalSeconds: number): string => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours}h ${minutes}m ${seconds}s`;
  };

  return (
    <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-2xl shadow-none">
      <CardContent className="p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-50 uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-purple-500" />
              Table Statistics - Top 10
            </h3>
            <p className="text-zinc-500 text-xs">
              Best performing tables by revenue, occupancy time, and frequency.
            </p>
          </div>
        </div>

        {!hasData ? (
          // Empty State
          <div className="flex flex-col items-center justify-center py-16">
            <div className="relative">
              {/* Animated icon with pulse */}
              <div className="w-16 h-16 rounded-2xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center animate-pulse">
                <Users className="w-8 h-8 text-zinc-300 dark:text-zinc-700" />
              </div>
              {/* Glow effect */}
              <div className="absolute inset-0 bg-zinc-200/20 dark:bg-zinc-800/20 rounded-2xl blur-xl animate-pulse" />
            </div>
            <p className="text-lg font-bold text-zinc-700 dark:text-zinc-300 mt-4">
              Waiting for orders to get started...
            </p>
            <p className="text-sm text-zinc-400 dark:text-zinc-600 mt-1">
              Table performance stats will appear once customers dine
            </p>
          </div>
        ) : (
          // Data Table
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-100 dark:border-zinc-900 text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
                  <th className="pb-3 pr-4">Rank</th>
                  <th className="pb-3 px-4">Table</th>
                  <th className="pb-3 px-4">Capacity</th>
                  <th className="pb-3 px-4">Occupied Time</th>
                  <th className="pb-3 px-4 text-center">Times Used</th>
                  <th className="pb-3 px-4 text-right">Gross Revenue</th>
                  <th className="pb-3 pl-4">Performance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900 text-xs">
                {topTables.map((table, idx) => {
                  const revenuePercentage = Math.round((table.grossRevenue / maxRevenue) * 100);
                  
                  return (
                    <tr key={idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30 transition-colors">
                      {/* Rank */}
                      <td className="py-3.5 pr-4">
                        <div className="w-6 h-6 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black flex items-center justify-center text-[10px] font-black">
                          #{idx + 1}
                        </div>
                      </td>

                      {/* Table Number */}
                      <td className="py-3.5 px-4 font-black text-zinc-900 dark:text-zinc-100">
                        T-{table.tableNumber.toString().padStart(2, '0')}
                      </td>

                      {/* Capacity */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
                          <Users className="w-3.5 h-3.5" />
                          <span className="font-bold">{table.capacity}</span>
                        </div>
                      </td>

                      {/* Occupied Time */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
                          <Clock className="w-3.5 h-3.5" />
                          <span className="font-bold tabular-nums">{formatTime(table.totalSeconds)}</span>
                        </div>
                      </td>

                      {/* Times Occupied */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-400 font-black text-[10px]">
                          <TrendingUp className="w-3 h-3" />
                          {table.timesOccupied}x
                        </span>
                      </td>

                      {/* Gross Revenue */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1 text-zinc-900 dark:text-zinc-100">
                          <IndianRupee className="w-3.5 h-3.5" />
                          <span className="font-extrabold tabular-nums">
                            {table.grossRevenue.toLocaleString()}
                          </span>
                        </div>
                      </td>

                      {/* Performance Bar */}
                      <td className="py-3.5 pl-4">
                        <div className="w-24">
                          <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${revenuePercentage}%` }}
                              className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all"
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
