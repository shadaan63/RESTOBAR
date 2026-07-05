import React from 'react';
import { createClient } from '@/utils/supabase/server';
import { Card, CardContent } from '@/components/ui/card';
import { BarChart3, TrendingUp, Users, Flame, Landmark, Receipt, CreditCard, ChevronRight } from 'lucide-react';
import { getTableDetails } from '@/actions/get-table-details';
import { TableCheckoutCard } from '@/components/analytics/table-checkout-card';
import { SalesChart } from '@/components/analytics/sales-chart';
import { PopularDishesCard } from '@/components/analytics/popular-dishes-card';
import { TableStatisticsCard } from '@/components/analytics/table-statistics-card';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export const revalidate = 0;

interface Props {
  searchParams: Promise<{ tableId?: string }>;
}

const fmt = (n: number) => `₹${Number(n).toFixed(2)}`;

export default async function AnalyticsDashboardPage({ searchParams }: Props) {
  const { tableId } = await searchParams;
  const supabase = await createClient();

  // Fetch restaurant settings to get daily_reset_time
  const { data: restaurantSettings } = await supabase
    .from('restaurants')
    .select('daily_reset_time, timezone')
    .single();

  const dailyResetTime = restaurantSettings?.daily_reset_time || '00:00:00';
  const timezone = restaurantSettings?.timezone || 'Asia/Kolkata';

  // Parse reset time (HH:MM:SS format)
  const [resetHour, resetMinute] = dailyResetTime.split(':').map(Number);

  // Calculate the current reset boundary
  const now = new Date();
  const resetBoundary = new Date(now);
  resetBoundary.setHours(resetHour, resetMinute, 0, 0);

  // If current time is before reset time, the boundary is yesterday's reset time
  if (now.getTime() < resetBoundary.getTime()) {
    resetBoundary.setDate(resetBoundary.getDate() - 1);
  }

  // 1. Fetch sales data for the last 7 days (based on reset boundaries)
  const { data: payments } = await supabase
    .from('payments')
    .select('total, created_at, status')
    .eq('status', 'SUCCESS')
    .gte('created_at', new Date(resetBoundary.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString())
    .order('created_at', { ascending: true });

  // Group payments by day (based on reset time)
  const salesByDay: Record<string, { totalSales: number; orderCount: number }> = {};
  
  (payments || []).forEach((p) => {
    const paymentDate = new Date(p.created_at);
    const dayResetBoundary = new Date(paymentDate);
    dayResetBoundary.setHours(resetHour, resetMinute, 0, 0);

    // Determine which "day" this payment belongs to
    let dayKey: Date;
    if (paymentDate.getTime() < dayResetBoundary.getTime()) {
      // Before reset time - belongs to previous day
      dayKey = new Date(dayResetBoundary.getTime() - 24 * 60 * 60 * 1000);
    } else {
      // After reset time - belongs to current day
      dayKey = dayResetBoundary;
    }

    const dateLabel = dayKey.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    
    if (!salesByDay[dateLabel]) {
      salesByDay[dateLabel] = { totalSales: 0, orderCount: 0 };
    }
    salesByDay[dateLabel].totalSales += Number(p.total);
    salesByDay[dateLabel].orderCount += 1;
  });

  // Prepare chart data
  const chartData = Object.entries(salesByDay)
    .map(([date, stats]) => ({
      date,
      grossSales: Math.round(stats.totalSales),
      avgSalePerOrder: Math.round(stats.totalSales / stats.orderCount),
    }))
    .slice(-7); // Last 7 days

  // 1.5 Fetch chronological order history details - REMOVED (moved to dedicated Order History page)

  // 2. Popular dishes statistics - REMOVED (replaced with new PopularDishesCard component)

  // 3. Occupancy statistics
  const { data: tables } = await supabase
    .from('restaurant_tables')
    .select(`
      id,
      table_number,
      capacity,
      status,
      sessions(id, customer_name, total_amount, status)
    `)
    .order('table_number', { ascending: true });

  const allTables = tables || [];
  const totalTablesCount = allTables.length;
  const occupiedTablesCount = allTables.filter((t) => t.status === 'OCCUPIED').length;
  const occupancyRate = totalTablesCount > 0 ? Math.round((occupiedTablesCount / totalTablesCount) * 100) : 0;

  // 4. Gross sales calculations (from all payments fetched for chart)
  const grossSales = (payments || []).reduce((sum, p) => sum + Number(p.total), 0);

  // 5. Gather all occupied tables and calculate pending bills
  // Filter: Only show tables with orders placed (amount > 0)
  const occupiedTablesWithPending = allTables
    .filter(t => t.status === 'OCCUPIED')
    .map(t => {
      const activeSession = t.sessions?.find(s => s.status === 'ACTIVE' || s.status === 'PAYMENT_PENDING');
      return {
        id: t.id,
        table_number: t.table_number,
        guest_name: activeSession ? activeSession.customer_name : 'Walk-in Guest',
        amount: activeSession ? activeSession.total_amount : 0,
        status: activeSession ? activeSession.status : 'ACTIVE',
      };
    })
    .filter(t => Number(t.amount) > 0); // Exclude zero-value bills

  // Calculate total sum of pending bills
  const totalPendingBillsSum = occupiedTablesWithPending.reduce((s, x) => s + Number(x.amount), 0);

  // 6. Fetch target table checkout details if tableId search param is provided
  let checkoutTableDetails = null;
  if (tableId) {
    const { data } = await getTableDetails(tableId);
    if (data && data.status === 'OCCUPIED' && data.active_session) {
      checkoutTableDetails = data;
    }
  }

  return (
    <div className="p-8 space-y-8 font-sans bg-transparent min-h-screen">
      
      {/* Page Header */}
      <div className="flex justify-between items-start flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
            Sales &amp; Analytics
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5 leading-none">
            Track revenue, checkouts, pending bills, and menu inventory performance.
          </p>
        </div>
      </div>

      {/* ── Checkout Details Card (Focussed Table) ── */}
      {checkoutTableDetails && (
        <TableCheckoutCard tableDetails={checkoutTableDetails} />
      )}

      {/* Stats Cards Row - New Layout: Chart Left, 2 Cards Stacked Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" style={{ minHeight: '440px' }}>
        {/* Left Side: Sales Chart (2/3 width) */}
        <div className="lg:col-span-2">
          <SalesChart data={chartData} />
        </div>

        {/* Right Side: 2 Stacked Cards (1/3 width) */}
        <div className="flex flex-col gap-6">
          {/* Pending Revenue Card */}
          <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 shadow-none rounded-2xl flex-1">
            <CardContent className="p-6 flex items-center justify-between h-full">
              <div className="flex flex-col justify-center">
                <span className="text-zinc-500 dark:text-zinc-400 text-xs font-semibold">Pending Revenue</span>
                <span className="text-4xl font-black text-zinc-900 dark:text-zinc-50 mt-3 tabular-nums">
                  ₹{totalPendingBillsSum.toLocaleString()}
                </span>
                <span className="text-[11px] text-zinc-400 font-semibold mt-2">
                  From {occupiedTablesWithPending.length} occupied tables
                </span>
              </div>
              <div className="bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400 p-3.5 rounded-2xl">
                <Receipt className="w-7 h-7" />
              </div>
            </CardContent>
          </Card>

          {/* Table Occupancy Card */}
          <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 shadow-none rounded-2xl flex-1">
            <CardContent className="p-6 flex items-center justify-between h-full">
              <div className="flex flex-col justify-center">
                <span className="text-zinc-500 dark:text-zinc-400 text-xs font-semibold">Table Occupancy</span>
                <span className="text-4xl font-black text-zinc-900 dark:text-zinc-50 mt-3 tabular-nums">
                  {occupancyRate}%
                </span>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold mt-2">
                  {occupiedTablesCount} of {totalTablesCount} tables occupied
                </span>
              </div>
              <div className="bg-purple-50 text-purple-600 dark:bg-purple-950/20 dark:text-purple-400 p-3.5 rounded-2xl">
                <Users className="w-7 h-7" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Pending Bills Section (Table-Wise Breakdown) ── */}
      <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-2xl p-6 shadow-none">
        <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-50 uppercase tracking-wider mb-1 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-rose-500" />
          Pending Bills (Occupied Tables)
        </h3>
        <p className="text-zinc-500 text-xs mb-6">Real-time table status session totals currently in progress.</p>

        {occupiedTablesWithPending.length === 0 ? (
          <div className="text-center py-10 rounded-xl border border-dashed border-zinc-100 dark:border-zinc-800 text-zinc-400 text-xs">
            No tables are currently occupied.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-100 dark:border-zinc-900 text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
                  <th className="pb-3 pr-4">Table</th>
                  <th className="pb-3 px-4">Active Guest</th>
                  <th className="pb-3 px-4 text-right">Current Bill</th>
                  <th className="pb-3 px-4">Status</th>
                  <th className="pb-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900 text-xs">
                {occupiedTablesWithPending.map((t) => (
                  <tr key={t.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30 transition-colors">
                    <td className="py-3.5 pr-4 font-black text-zinc-900 dark:text-zinc-100">T-{t.table_number}</td>
                    <td className="py-3.5 px-4 font-bold text-zinc-700 dark:text-zinc-300">{t.guest_name}</td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-zinc-900 dark:text-zinc-50 tabular-nums">{fmt(t.amount)}</td>
                    <td className="py-3.5 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        t.status === 'PAYMENT_PENDING' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'
                      }`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      <Link href={`/dashboard/analytics?tableId=${t.id}`} passHref>
                        <Button size="sm" variant="outline" className="h-8 rounded-lg font-bold text-[10px] gap-1 border-zinc-200">
                          <CreditCard className="w-3.5 h-3.5" />
                          Settle Bill
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ── Most Popular Dishes Card (Full Width) ── */}
      <PopularDishesCard />

      {/* ── Table Statistics Card (Full Width) ── */}
      <TableStatisticsCard />
    </div>
  );
}
