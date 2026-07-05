import React from 'react';
import { createClient } from '@/utils/supabase/server';
import Link from 'next/link';
import {
  ChefHat,
  LayoutGrid,
  CalendarDays,
  ArrowUpRight,
  BarChart2,
  UserPlus,
  Star,
  Calendar,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { DashboardRevenueChart } from '@/components/admin/dashboard-revenue-chart';
import { RevenueStatCard } from '@/components/admin/revenue-stat-card';
import { DashboardMonthPicker } from '@/components/admin/dashboard-month-picker';

export const revalidate = 0;

// ── Hard floor: no data displayed before this date ──────────────────────────
const DATA_START = new Date(2026, 6, 1); // 1 July 2026

type RawReservation = {
  id: string;
  customer_name: string;
  reservation_time: string;
  guests: number;
  status: string;
  restaurant_tables: { table_number: number } | null;
};

type OrderItemRow = {
  menu_item_id: string;
  quantity: number;
  menu_items: { name: string };
};

type ReviewRow = {
  id: number;
  count: number;
  [key: string]: unknown;
};

export default async function AdminDashboardOverview() {
  const supabase = await createClient();
  const now = new Date();

  // ── Date boundaries ───────────────────────────────────────────────────────
  // Use local date without timezone conversion to match user's local calendar
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = `${prevMonthStart.getFullYear()}-${String(prevMonthStart.getMonth() + 1).padStart(2, '0')}`;
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  console.log('Overview Page - Today Start:', todayStart.toISOString());
  console.log('Overview Page - Tomorrow Start:', tomorrowStart.toISOString());
  console.log('Overview Page - Current Time:', now.toISOString());

  // ── Parallel queries ──────────────────────────────────────────────────────
  const [
    tablesRes,
    occupiedTablesRes,
    ordersRes,
    categoriesRes,
    menuItemsRes,
    // Upcoming confirmed bookings today (reservation_time >= now)
    upcomingBookingsRes,
    // Upcoming reservations today for the list
    upcomingReservationsRes,
    // All payments since DATA_START (used for chart + history dialog)
    allPaymentsRes,
    restaurantRes,
    weeklySessionsRes,
    popularItemRes,
    reviewsRes,
  ] = await Promise.all([
    supabase.from('restaurant_tables').select('id', { count: 'exact' }),
    supabase.from('restaurant_tables').select('id', { count: 'exact' }).eq('status', 'OCCUPIED'),
    supabase
      .from('orders')
      .select('id', { count: 'exact' })
      .in('status', ['PLACED', 'ACCEPTED', 'PREPARING', 'READY']),
    supabase.from('categories').select('id', { count: 'exact' }),
    supabase.from('menu_items').select('id', { count: 'exact' }),
    // Count: all reservations for today (including past ones)
    supabase
      .from('reservations')
      .select('id', { count: 'exact' })
      .gte('reservation_time', todayStart.toISOString())
      .lt('reservation_time', tomorrowStart.toISOString()),
    // List: all reservations today (including past), ordered by time
    supabase
      .from('reservations')
      .select(
        'id, customer_name, reservation_time, guests, status, restaurant_tables(table_number)',
      )
      .gte('reservation_time', todayStart.toISOString())
      .lt('reservation_time', tomorrowStart.toISOString())
      .order('reservation_time', { ascending: true })
      .limit(10),
    // All payments since DATA_START for revenue calc + chart + history
    supabase
      .from('payments')
      .select('total, paid_at')
      .eq('status', 'SUCCESS')
      .gte('paid_at', DATA_START.toISOString()),
    supabase.from('restaurants').select('timezone').limit(1).single(),
    supabase
      .from('sessions')
      .select('id', { count: 'exact' })
      .gte('started_at', oneWeekAgo.toISOString()),
    // Popular item: all order_items with menu name
    supabase
      .from('order_items')
      .select('menu_item_id, quantity, menu_items!inner(name)')
      .limit(500),
    // Ratings
    supabase.from('reviews').select('*'),
  ]);

  // ── Counts ────────────────────────────────────────────────────────────────
  const totalTables = tablesRes.count ?? 0;
  const occupiedTables = occupiedTablesRes.count ?? 0;
  const activeOrders = ordersRes.count ?? 0;
  const totalCategories = categoriesRes.count ?? 0;
  const totalMenuItems = menuItemsRes.count ?? 0;
  const todayReservationsCount = upcomingBookingsRes.count ?? 0;
  const weeklyNewCustomers = weeklySessionsRes.count ?? 0;

  // ── Restaurant info ───────────────────────────────────────────────────────
  const timezone = restaurantRes.data?.timezone ?? 'Asia/Kolkata';
  const currencySymbol = '₹';

  // ── Process all payments into monthly + daily buckets ────────────────────
  const allPayments = allPaymentsRes.data ?? [];
  const monthlyTotals: Record<string, number> = {};
  const dailyMap: Record<number, number> = {};

  for (const p of allPayments) {
    if (!p.paid_at) continue;
    const date = new Date(p.paid_at);
    const mKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    monthlyTotals[mKey] = (monthlyTotals[mKey] ?? 0) + Number(p.total);
    if (mKey === currentMonthKey) {
      const day = date.getDate();
      dailyMap[day] = (dailyMap[day] ?? 0) + Number(p.total);
    }
  }

  const revenueThisMonth = monthlyTotals[currentMonthKey] ?? 0;
  const revenuePrevMonth = monthlyTotals[prevMonthKey] ?? 0;
  const revenueDelta = revenueThisMonth - revenuePrevMonth;
  const revenueGrowthPct =
    revenuePrevMonth > 0
      ? Math.round((revenueDelta / revenuePrevMonth) * 1000) / 10
      : null;

  // ── Past monthly revenue for the dialog (exclude current month) ───────────
  const pastMonthRevenues = Object.entries(monthlyTotals)
    .filter(([key]) => key !== currentMonthKey)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, total]) => {
      const [yr, mo] = key.split('-').map(Number);
      return {
        month: new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
          new Date(yr, mo - 1, 1),
        ),
        total,
      };
    });

  const prevMonthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
  }).format(prevMonthStart);

  // ── Daily revenue chart data (1 → today) ─────────────────────────────────
  const todayDay = now.getDate();
  const monthShort = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(now);

  const dailyRevenue = Array.from({ length: todayDay }, (_, i) => ({
    day: i + 1,
    revenue: dailyMap[i + 1] ?? 0,
    label: `${monthShort} ${i + 1}`,
  }));

  const tickLabels = dailyRevenue
    .filter((d) => d.day === 1 || d.day % 6 === 1 || d.day === todayDay)
    .map((d) => d.label);

  // ── Month picker: months from first payment (or DATA_START) → now ─────────
  const earliestPayment = allPayments
    .map((p) => p.paid_at)
    .filter(Boolean)
    .sort()[0];

  const pickerStart = earliestPayment
    ? new Date(
        Math.max(
          DATA_START.getTime(),
          new Date(new Date(earliestPayment).getFullYear(), new Date(earliestPayment).getMonth(), 1).getTime(),
        ),
      )
    : DATA_START;

  const availableMonths: { label: string; value: string }[] = [];
  const cursor = new Date(pickerStart.getFullYear(), pickerStart.getMonth(), 1);
  while (cursor <= now) {
    availableMonths.push({
      label: new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(cursor),
      value: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`,
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  availableMonths.reverse(); // newest first

  // ── Popular menu item ─────────────────────────────────────────────────────
  const rawItems = (popularItemRes.data ?? []) as unknown as OrderItemRow[];
  const itemTotals: Record<string, { name: string; qty: number }> = {};
  for (const row of rawItems) {
    if (!row.menu_item_id) continue;
    if (!itemTotals[row.menu_item_id]) {
      itemTotals[row.menu_item_id] = { name: row.menu_items?.name ?? 'Unknown', qty: 0 };
    }
    itemTotals[row.menu_item_id].qty += Number(row.quantity);
  }
  const topItem = Object.values(itemTotals).sort((a, b) => b.qty - a.qty)[0] ?? null;

  // ── Average rating from reviews table ─────────────────────────────────────
  // Table: reviews — rows id 1-5 (star level), column "count" (counter)
  // Formula: weighted average = Σ(id * count) / Σ(count)
  const reviewRows = (reviewsRes.data ?? []) as unknown as ReviewRow[];
  let totalReviewCount = 0;
  let weightedSum = 0;
  for (const row of reviewRows) {
    const stars = Number(row.id ?? row.stars ?? 0);
    const count = Number(row.count ?? row.counter ?? row.votes ?? 0);
    if (stars >= 1 && stars <= 5 && count > 0) {
      totalReviewCount += count;
      weightedSum += stars * count;
    }
  }
  const avgRating =
    totalReviewCount > 0
      ? Math.round((weightedSum / totalReviewCount) * 10) / 10
      : null;

  // ── Today's reservations (all for today, not just upcoming) ──────────────
  const todayReservations = (upcomingReservationsRes.data ?? []) as unknown as RawReservation[];
  
  console.log('Overview Page - Fetched Reservations:', todayReservations);
  console.log('Overview Page - Reservation Count:', todayReservations.length);

  // Separate upcoming vs past reservations for display
  const upcomingReservations = todayReservations.filter(
    (res) => new Date(res.reservation_time) >= now
  );
  const pastReservations = todayReservations.filter(
    (res) => new Date(res.reservation_time) < now
  );
  
  console.log('Overview Page - Upcoming:', upcomingReservations.length, 'Past:', pastReservations.length);

  const nextReservation = upcomingReservations[0] ?? null;
  const nextResTime = nextReservation
    ? new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: timezone,
      }).format(new Date(nextReservation.reservation_time))
    : null;

  // ── Helpers ───────────────────────────────────────────────────────────────
  const occupancyPct =
    totalTables > 0 ? Math.round((occupiedTables / totalTables) * 100) : 0;

  function resStatusLabel(status: string): string {
    const map: Record<string, string> = {
      CONFIRMED: 'Confirmed',
      PENDING: 'Pending',
      Reserved: 'Reserved',
      'Checked In': 'Checked In',
    };
    return map[status] ?? status;
  }

  function resStatusClass(status: string): string {
    if (status === 'CONFIRMED' || status === 'Reserved')
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400';
    if (status === 'PENDING')
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400';
    if (status === 'Checked In')
      return 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400';
    return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400';
  }

  // ── Shared card hover class ───────────────────────────────────────────────
  const cardHover =
    'hover:shadow-md hover:border-zinc-300 dark:hover:border-zinc-700 hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-200';

  // ──────────────────────────────────────────────────────────────────────────
  // RENDER
  // ──────────────────────────────────────────────────────────────────────────
  return (
    <div className="p-6 lg:p-8 min-h-screen bg-zinc-50/60 dark:bg-zinc-950/20 font-sans">

      {/* ── Header ── */}
      <div className="flex items-start justify-between mb-8">
        <div>
          {/* ① "Welcome back" text is NOW black, not indigo */}
          <p className="text-zinc-900 dark:text-zinc-50 font-semibold text-sm mb-1">
            Welcome back, Admin! 👋
          </p>
          <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
            Here&apos;s what&apos;s happening today.
          </h1>
        </div>

        {/* ② Dynamic month picker — only real months, no future/pre-launch */}
        <DashboardMonthPicker months={availableMonths} currentValue={currentMonthKey} />
      </div>

      {/* ── Stat Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">

        {/* ③ Total Revenue — clickable, opens dialog (client component) */}
        <RevenueStatCard
          revenueThisMonth={revenueThisMonth}
          pastMonthRevenues={pastMonthRevenues}
          currencySymbol={currencySymbol}
          revenueDelta={revenueDelta}
          revenueGrowthPct={revenueGrowthPct}
          prevMonthLabel={prevMonthLabel}
        />

        {/* ④ Kitchen Queue — redirects to /kitchen/orders */}
        <Link href="/kitchen/orders" className="block">
          <div
            className={cn(
              'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-5 shadow-sm cursor-pointer',
              cardHover,
            )}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold uppercase tracking-wide">
                Kitchen Queue
              </span>
              <div className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 p-2 rounded-xl">
                <ChefHat className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-zinc-900 dark:text-zinc-50 mb-2 leading-tight">
              {activeOrders} orders
            </div>
            <div className="flex items-center gap-2">
              <span className="text-zinc-400 dark:text-zinc-600 text-xs">Live Status</span>
              <span
                className={cn(
                  'text-[11px] font-bold px-2.5 py-0.5 rounded-full',
                  activeOrders === 0
                    ? 'bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
                )}
              >
                {activeOrders === 0 ? 'All clear' : `${activeOrders} active`}
              </span>
            </div>
          </div>
        </Link>

        {/* ⑤ Dining Tables — redirects to /dashboard/tables */}
        <Link href="/dashboard/tables" className="block">
          <div
            className={cn(
              'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-5 shadow-sm cursor-pointer',
              cardHover,
            )}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold uppercase tracking-wide">
                Dining Tables
              </span>
              <div className="bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 p-2 rounded-xl">
                <LayoutGrid className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-zinc-900 dark:text-zinc-50 mb-2 leading-tight">
              {totalTables} tables
            </div>
            <p className="text-indigo-600 dark:text-indigo-400 font-semibold text-xs mb-2">
              {occupancyPct}% occupied
            </p>
            <div className="w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-1.5">
              <div
                className="bg-indigo-600 dark:bg-indigo-500 h-1.5 rounded-full transition-all duration-700"
                style={{ width: `${Math.min(occupancyPct, 100)}%` }}
              />
            </div>
          </div>
        </Link>

        {/* ⑥ Active Bookings — redirects to /dashboard/reservations */}
        <Link href="/dashboard/reservations" className="block">
          <div
            className={cn(
              'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-5 shadow-sm cursor-pointer',
              cardHover,
            )}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold uppercase tracking-wide">
                Active Bookings
              </span>
              <div className="bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 p-2 rounded-xl">
                <CalendarDays className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-zinc-900 dark:text-zinc-50 mb-2 leading-tight">
              {todayReservationsCount} guests
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-orange-500 dark:text-orange-400 font-semibold text-xs">
                Today
              </span>
              {nextResTime ? (
                <span className="text-zinc-400 dark:text-zinc-600 text-xs">
                  Next: {nextResTime}
                </span>
              ) : (
                <span className="text-zinc-400 dark:text-zinc-600 text-xs">No upcoming</span>
              )}
            </div>
          </div>
        </Link>
      </div>

      {/* ── Revenue Chart + Today's Upcoming Reservations ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-5 mb-8">

        {/* Revenue Chart */}
        <div
          className={cn(
            'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-6 shadow-sm',
            cardHover,
          )}
        >
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-bold text-zinc-900 dark:text-zinc-50 text-base">
              Revenue Overview
            </h2>
            <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-medium select-none">
              This Month
            </div>
          </div>
          <DashboardRevenueChart
            data={dailyRevenue}
            currencySymbol={currencySymbol}
            tickLabels={tickLabels}
          />
        </div>

        {/* ⑦ Today's Reservations — upcoming only (reservation_time >= now) */}
        <Link href="/dashboard/reservations" className="block">
          <div
            className={cn(
              'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-6 shadow-sm h-full cursor-pointer',
              cardHover,
            )}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-zinc-900 dark:text-zinc-50 text-base">
                Today&apos;s Reservations
              </h2>
              <span className="text-indigo-600 dark:text-indigo-400 text-xs font-semibold">
                View All
              </span>
            </div>

            {todayReservations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-zinc-400 dark:text-zinc-600">
                <CalendarDays className="w-8 h-8 mb-2 opacity-40" />
                <p className="text-sm font-medium text-zinc-500 dark:text-zinc-500">
                  No reservations today
                </p>
                <p className="text-xs mt-1">No bookings scheduled for today.</p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {todayReservations.slice(0, 3).map((res) => {
                    const resTime = new Intl.DateTimeFormat('en-US', {
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                      timeZone: timezone,
                    }).format(new Date(res.reservation_time));

                    const tableNum = res.restaurant_tables?.table_number;
                    const isPast = new Date(res.reservation_time) < now;

                    return (
                      <div key={res.id} className={cn(
                        "flex items-center justify-between py-3.5",
                        isPast && "opacity-50"
                      )}>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="font-bold text-zinc-900 dark:text-zinc-50 text-sm">
                              {resTime}
                            </span>
                            {tableNum != null && (
                              <>
                                <span className="text-zinc-300 dark:text-zinc-700 text-xs">•</span>
                                <span className="text-zinc-600 dark:text-zinc-400 text-xs font-medium">
                                  Table {tableNum}
                                </span>
                              </>
                            )}
                            {isPast && (
                              <>
                                <span className="text-zinc-300 dark:text-zinc-700 text-xs">•</span>
                                <span className="text-zinc-400 dark:text-zinc-600 text-xs font-medium">
                                  Past
                                </span>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-zinc-500 dark:text-zinc-400 text-xs truncate max-w-[110px]">
                              {res.customer_name}
                            </span>
                            <span className="text-zinc-300 dark:text-zinc-700 text-xs">•</span>
                            <span className="text-zinc-500 dark:text-zinc-400 text-xs whitespace-nowrap">
                              {res.guests} Guests
                            </span>
                          </div>
                        </div>
                        <span
                          className={cn(
                            'text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ml-3',
                            resStatusClass(res.status),
                          )}
                        >
                          {resStatusLabel(res.status)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {todayReservations.length > 3 && (
                  <div className="flex items-center gap-2 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <Calendar className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-600 shrink-0" />
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {todayReservations.length - 3} more today
                      {upcomingReservations.length > 3 && ` (${upcomingReservations.length - 3} upcoming)`}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </Link>
      </div>

      {/* ⑧ Quick Actions section REMOVED per user request */}

      {/* ── Insights at a Glance ── */}
      <div>
        <h2 className="font-bold text-zinc-900 dark:text-zinc-50 text-base mb-4">
          Insights at a Glance
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">

          {/* Peak Time — static heuristic */}
          <div
            className={cn(
              'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-5 shadow-sm',
              cardHover,
            )}
          >
            <div className="bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 p-2.5 rounded-xl w-max mb-3">
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <p className="text-zinc-500 dark:text-zinc-400 text-xs mb-1 font-medium">Peak Time</p>
            <p className="font-bold text-zinc-900 dark:text-zinc-50 text-sm">7:00 PM – 9:00 PM</p>
            <p className="text-zinc-400 dark:text-zinc-600 text-xs mt-0.5">Highest bookings</p>
          </div>

          {/* Popular Item — live from order_items */}
          <div
            className={cn(
              'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-5 shadow-sm',
              cardHover,
            )}
          >
            <div className="bg-orange-100 dark:bg-orange-950/50 text-orange-700 dark:text-orange-400 p-2.5 rounded-xl w-max mb-3">
              <BarChart2 className="w-4 h-4" />
            </div>
            <p className="text-zinc-500 dark:text-zinc-400 text-xs mb-1 font-medium">
              Popular Item
            </p>
            <p className="font-bold text-zinc-900 dark:text-zinc-50 text-sm truncate">
              {topItem?.name ?? '—'}
            </p>
            <p className="text-zinc-400 dark:text-zinc-600 text-xs mt-0.5">
              {topItem ? `${topItem.qty} orders all-time` : 'No orders yet'}
            </p>
          </div>

          {/* New Customers — live from sessions */}
          <div
            className={cn(
              'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-5 shadow-sm',
              cardHover,
            )}
          >
            <div className="bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 p-2.5 rounded-xl w-max mb-3">
              <UserPlus className="w-4 h-4" />
            </div>
            <p className="text-zinc-500 dark:text-zinc-400 text-xs mb-1 font-medium">
              New Customers
            </p>
            <p className="font-bold text-zinc-900 dark:text-zinc-50 text-sm">
              {weeklyNewCustomers}
            </p>
            <p className="text-zinc-400 dark:text-zinc-600 text-xs mt-0.5">This week</p>
          </div>

          {/* Avg Rating — live from reviews table */}
          {/* Formula: Σ(stars × count) / Σ(count) — weighted average out of 5 */}
          <div
            className={cn(
              'bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-5 shadow-sm',
              cardHover,
            )}
          >
            <div className="bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 p-2.5 rounded-xl w-max mb-3">
              <Star className="w-4 h-4" />
            </div>
            <p className="text-zinc-500 dark:text-zinc-400 text-xs mb-1 font-medium">
              Avg. Rating
            </p>
            <p className="font-bold text-zinc-900 dark:text-zinc-50 text-sm">
              {avgRating !== null ? `${avgRating.toFixed(1)} / 5` : '— / 5'}
            </p>
            <p className="text-zinc-400 dark:text-zinc-600 text-xs mt-0.5">
              {totalReviewCount > 0
                ? `From ${totalReviewCount} review${totalReviewCount !== 1 ? 's' : ''}`
                : 'No reviews yet'}
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}
