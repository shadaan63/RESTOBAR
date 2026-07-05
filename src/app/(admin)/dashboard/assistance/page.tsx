'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { updateOrderStatus } from '@/actions/update-order-status';
import {
  Bell,
  BellOff,
  Clock,
  Coffee,
  CheckCircle2,
  XCircle,
  ChefHat,
  Flame,
  HelpCircle,
  Loader2,
  AlertTriangle,
  ChevronDown
} from 'lucide-react';

interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
}

interface Order {
  id: string;
  order_number: string;
  status: 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
  placed_at: string;
  special_notes?: string;
  table_number: number;
  items: OrderItem[];
  total: number;
  subtotal: number;
  tax: number;
}

const STATUS_OPTIONS = [
  { value: 'PLACED', label: 'Placed', bg: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/30', dot: 'bg-blue-500' },
  { value: 'PREPARING', label: 'Preparing', bg: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/30', dot: 'bg-amber-500' },
  { value: 'READY', label: 'Ready', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30 ring-2 ring-emerald-500/20', dot: 'bg-emerald-500' },
  { value: 'SERVED', label: 'Served', bg: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/20 dark:text-indigo-400 dark:border-indigo-900/30', dot: 'bg-indigo-500' },
  { value: 'CANCELLED', label: 'Cancelled', bg: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/30', dot: 'bg-red-500' },
] as const;

/**
 * Computes the start-of-day boundary based on the restaurant's daily_reset_time.
 * e.g. if reset_time = "23:00", then "today" starts at yesterday 23:00 and ends at today 23:00.
 */
function getDayBoundaryStart(resetTimeStr: string): Date {
  const [hh, mm] = resetTimeStr.slice(0, 5).split(':').map(Number);
  const now = new Date();
  const boundary = new Date();
  boundary.setHours(hh, mm, 0, 0);

  // If current time is before today's reset time, the current "day" started yesterday at reset time
  if (now < boundary) {
    boundary.setDate(boundary.getDate() - 1);
  }
  return boundary;
}

export default function AssistancePage() {
  const supabase = createClient();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [resetTime, setResetTime] = useState<string>('00:00');

  // Separate current and past orders
  const currentOrders = useMemo(() => 
    orders.filter((o) => ['PLACED', 'PREPARING', 'READY'].includes(o.status)),
    [orders]
  );

  const pastOrders = useMemo(() => 
    orders.filter((o) => ['SERVED', 'CANCELLED'].includes(o.status)),
    [orders]
  );

  // Play a high-pitched chime on READY orders
  const playChime = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioContextClass();

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(987.77, ctx.currentTime);
      gain1.gain.setValueAtTime(0.08, ctx.currentTime);
      gain1.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start();
      osc1.stop(ctx.currentTime + 0.4);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1318.51, ctx.currentTime + 0.1);
      gain2.gain.setValueAtTime(0.08, ctx.currentTime + 0.1);
      gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start();
      osc2.stop(ctx.currentTime + 0.5);
    } catch (err) {
      console.warn('Audio Context failed:', err);
    }
  }, [soundEnabled]);

  const fetchOrderDetails = useCallback(async (orderId: string): Promise<Order | null> => {
    const { data, error } = await supabase
      .from('orders')
      .select(`
        id,
        order_number,
        status,
        placed_at,
        special_notes,
        total,
        subtotal,
        tax,
        sessions (
          restaurant_tables (
            table_number
          )
        ),
        order_items (
          id,
          item_name,
          quantity
        )
      `)
      .eq('id', orderId)
      .single();

    if (error || !data) return null;

    const o = data as any;
    return {
      id: o.id,
      order_number: o.order_number,
      status: o.status,
      placed_at: o.placed_at,
      special_notes: o.special_notes || undefined,
      table_number: o.sessions?.restaurant_tables?.table_number || 0,
      total: Number(o.total) || 0,
      subtotal: Number(o.subtotal) || 0,
      tax: Number(o.tax) || 0,
      items: (o.order_items || []).map((i: any) => ({
        id: i.id,
        item_name: i.item_name,
        quantity: i.quantity,
      })),
    };
  }, [supabase]);

  // Fetch restaurant reset time + today's orders on mount
  useEffect(() => {
    async function loadData() {
      try {
        // 1. Fetch reset time
        const { data: restaurant } = await supabase
          .from('restaurants')
          .select('daily_reset_time')
          .limit(1)
          .single();

        const rt = restaurant?.daily_reset_time
          ? String(restaurant.daily_reset_time).slice(0, 5)
          : '00:00';
        setResetTime(rt);

        // 2. Compute today's boundary and fetch orders from that point
        const [hh, mm] = rt.split(':').map(Number);
        const now = new Date();
        const boundary = new Date();
        boundary.setHours(hh, mm, 0, 0);
        if (now < boundary) boundary.setDate(boundary.getDate() - 1);

        const { data, error } = await supabase
          .from('orders')
          .select(`
            id,
            order_number,
            status,
            placed_at,
            special_notes,
            total,
            subtotal,
            tax,
            sessions (
              restaurant_tables (
                table_number
              )
            ),
            order_items (
              id,
              item_name,
              quantity
            )
          `)
          .gte('placed_at', boundary.toISOString())
          .order('placed_at', { ascending: false })
          .limit(200);

        if (error) throw error;

        const mapped = (data || []).map((o: any) => ({
          id: o.id,
          order_number: o.order_number,
          status: o.status,
          placed_at: o.placed_at,
          special_notes: o.special_notes || undefined,
          table_number: o.sessions?.restaurant_tables?.table_number || 0,
          total: Number(o.total) || 0,
          subtotal: Number(o.subtotal) || 0,
          tax: Number(o.tax) || 0,
          items: (o.order_items || []).map((i: any) => ({
            id: i.id,
            item_name: i.item_name,
            quantity: i.quantity,
          })),
        }));

        setOrders(mapped);
      } catch (err) {
        console.error('Failed to load assistance data:', err);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [supabase]);

  // Schedule auto-clear at reset time
  useEffect(() => {
    if (!resetTime) return;
    const [hh, mm] = resetTime.split(':').map(Number);
    const now = new Date();
    const next = new Date();
    next.setHours(hh, mm, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);

    const msUntilReset = next.getTime() - now.getTime();
    const timer = setTimeout(() => {
      setOrders([]);
    }, msUntilReset);

    return () => clearTimeout(timer);
  }, [resetTime]);

  // Real-time subscription — only add orders from today's window
  useEffect(() => {
    const channel = supabase
      .channel('assistance-orders-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        async (payload) => {
          const boundary = getDayBoundaryStart(resetTime);

          if (payload.eventType === 'INSERT') {
            const placedAt = new Date(payload.new.placed_at || Date.now());
            if (placedAt < boundary) return; // outside today's window
            const fullOrder = await fetchOrderDetails(payload.new.id);
            if (fullOrder) {
              setOrders((prev) => {
                if (prev.some((o) => o.id === fullOrder.id)) return prev;
                return [fullOrder, ...prev];
              });
              if (fullOrder.status === 'READY') playChime();
            }
          } else if (payload.eventType === 'UPDATE') {
            const oldOrder = orders.find((o) => o.id === payload.new.id);
            const newStatus = payload.new.status as Order['status'];
            if (newStatus === 'READY' && oldOrder?.status !== 'READY') playChime();

            const fullOrder = await fetchOrderDetails(payload.new.id);
            if (fullOrder) {
              setOrders((prev) => prev.map((o) => (o.id === fullOrder.id ? fullOrder : o)));
            }
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [supabase, orders, fetchOrderDetails, playChime, resetTime]);

  const handleStatusChange = async (orderId: string, nextStatus: string) => {
    setUpdatingId(orderId);
    const res = await updateOrderStatus(orderId, nextStatus);
    if (res.error) {
      alert(res.error);
    } else {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus as Order['status'] } : o))
      );
    }
    setUpdatingId(null);
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === 'ALL') return true;
      return o.status === statusFilter;
    });
  }, [orders, statusFilter]);

  const filteredCurrentOrders = useMemo(() => {
    if (statusFilter === 'ALL') return currentOrders;
    if (['SERVED', 'CANCELLED'].includes(statusFilter)) return [];
    return currentOrders.filter((o) => o.status === statusFilter);
  }, [currentOrders, statusFilter]);

  const filteredPastOrders = useMemo(() => {
    if (statusFilter === 'ALL') return pastOrders;
    if (['PLACED', 'PREPARING', 'READY'].includes(statusFilter)) return [];
    return pastOrders.filter((o) => o.status === statusFilter);
  }, [pastOrders, statusFilter]);

  // Format timestamp: "2nd Jul 14:32"
  const fmtTimestamp = (isoString: string) => {
    const date = new Date(isoString);
    const day = date.getDate();
    const suffix = [11, 12, 13].includes(day) ? 'th' : day % 10 === 1 ? 'st' : day % 10 === 2 ? 'nd' : day % 10 === 3 ? 'rd' : 'th';
    const month = date.toLocaleString('en-IN', { month: 'short' });
    const time = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    return `${day}${suffix} ${month} ${time}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-20 min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8 font-sans bg-transparent min-h-screen">
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight flex items-center gap-2">
            <Bell className="w-7 h-7 text-indigo-500 animate-pulse" />
            Waitress Assistance
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">
            Today&apos;s orders only · Resets at <span className="font-bold text-zinc-700 dark:text-zinc-300">{resetTime}</span> daily.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => {
            setSoundEnabled(!soundEnabled);
            if (!soundEnabled) playChime();
          }}
          className="rounded-xl h-11 border-zinc-200 dark:border-zinc-800 font-bold text-xs gap-2 shrink-0 bg-white"
        >
          {soundEnabled ? (
            <>
              <Bell className="w-4 h-4 text-emerald-500" />
              Chime Alerts: ON
            </>
          ) : (
            <>
              <BellOff className="w-4 h-4 text-zinc-400" />
              Chime Alerts: OFF
            </>
          )}
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 bg-white border border-zinc-250/60 dark:border-zinc-850 p-1.5 rounded-2xl w-max overflow-x-auto">
        <button
          onClick={() => setStatusFilter('ALL')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            statusFilter === 'ALL'
              ? 'bg-zinc-950 text-white dark:bg-white dark:text-black shadow-xs'
              : 'text-zinc-500 hover:text-zinc-850 dark:text-zinc-400'
          }`}
        >
          All Orders ({orders.length})
        </button>
        {STATUS_OPTIONS.map((st) => {
          const count = orders.filter((o) => o.status === st.value).length;
          return (
            <button
              key={st.value}
              onClick={() => setStatusFilter(st.value)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                statusFilter === st.value
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-black shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-850 dark:text-zinc-400'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
              {st.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Grid List */}
      {orders.length === 0 ? (
        <div className="text-center py-20 border border-dashed rounded-3xl bg-white/40 dark:bg-zinc-950/20">
          <HelpCircle className="w-10 h-10 text-zinc-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-zinc-400">No orders for today yet.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Current Orders Section */}
          {(statusFilter === 'ALL' || !['SERVED', 'CANCELLED'].includes(statusFilter)) && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                <h3 className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-wider">
                  Current Orders ({currentOrders.length})
                </h3>
              </div>

              {filteredCurrentOrders.length === 0 ? (
                <div className="text-center py-12 border border-dashed rounded-2xl bg-white/40 dark:bg-zinc-950/20">
                  <HelpCircle className="w-8 h-8 text-zinc-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-zinc-400">No active orders.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredCurrentOrders.map((order) => {
                    const stOpt = STATUS_OPTIONS.find((s) => s.value === order.status) || STATUS_OPTIONS[0];
                    const isUpdating = updatingId === order.id;

                    return (
                      <Card
                        key={order.id}
                        className={`border rounded-2xl bg-white dark:bg-zinc-950 shadow-none overflow-hidden transition-all duration-200 ${
                          order.status === 'READY'
                            ? 'border-emerald-300 ring-2 ring-emerald-500/10 dark:border-emerald-900 bg-emerald-50/10'
                            : 'border-zinc-200/60 dark:border-zinc-900'
                        }`}
                      >
                        {/* Card Header */}
                        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900 flex justify-between items-start gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm text-zinc-900 dark:text-zinc-50">
                                #{order.order_number.slice(-8).toUpperCase()}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-zinc-950 text-white dark:bg-zinc-900 text-[10px] font-black tracking-wider uppercase">
                                T-{order.table_number}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-zinc-400 font-semibold mt-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>{fmtTimestamp(order.placed_at)}</span>
                            </div>
                          </div>

                          {/* Premium Status Dropdown in Header */}
                          <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                            {isUpdating ? (
                              <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                                <Loader2 className="w-3 h-3 animate-spin text-zinc-400" />
                                <span className="text-zinc-500">Updating...</span>
                              </div>
                            ) : (
                              <button
                                onClick={() => setOpenDropdownId(openDropdownId === order.id ? null : order.id)}
                                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer select-none active:scale-95 ${
                                  order.status === 'READY'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30'
                                    : order.status === 'PREPARING'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/30'
                                    : 'bg-zinc-50 text-zinc-700 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-800'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${stOpt.dot}`} />
                                {stOpt.label}
                                <ChevronDown className="w-3 h-3 opacity-60" />
                              </button>
                            )}

                            {openDropdownId === order.id && (
                              <>
                                <div className="fixed inset-0 z-10" onClick={() => setOpenDropdownId(null)} />
                                <div className="absolute right-0 mt-1.5 w-40 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg py-1 z-20 animate-in fade-in slide-in-from-top-1 duration-150">
                                  {STATUS_OPTIONS.map((statusOpt) => (
                                    <button
                                      key={statusOpt.value}
                                      onClick={() => {
                                        setOpenDropdownId(null);
                                        handleStatusChange(order.id, statusOpt.value);
                                      }}
                                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-[11px] font-bold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors text-left ${
                                        order.status === statusOpt.value
                                          ? 'text-zinc-900 dark:text-zinc-50 font-extrabold bg-zinc-50/50 dark:bg-zinc-900/50'
                                          : 'text-zinc-500 dark:text-zinc-400'
                                      }`}
                                    >
                                      <span className={`w-2 h-2 rounded-full ${statusOpt.dot}`} />
                                      {statusOpt.label}
                                    </button>
                                  ))}
                                </div>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Items & Notes */}
                        <CardContent className="p-5 space-y-4">
                          {/* Scrollable Items List */}
                          <div className="border-t border-b border-zinc-100 dark:border-zinc-900 py-3 space-y-2 overflow-y-auto max-h-40 pr-1">
                            {order.items.map((item) => (
                              <div key={item.id} className="flex items-start gap-2 text-sm">
                                <span className="font-black text-zinc-900 dark:text-zinc-50 shrink-0">{item.quantity}×</span>
                                <span className="font-semibold text-zinc-700 dark:text-zinc-200">{item.item_name}</span>
                              </div>
                            ))}
                          </div>

                          {/* Order Total */}
                          <div className="bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/50 dark:border-zinc-800 rounded-xl p-3 space-y-1.5">
                            <div className="flex justify-between items-center text-xs">
                              <span className="text-zinc-500 font-semibold">Subtotal</span>
                              <span className="text-zinc-700 dark:text-zinc-300 font-bold">₹{order.subtotal.toFixed(2)}</span>
                            </div>
                            {order.tax > 0 && (
                              <div className="flex justify-between items-center text-xs">
                                <span className="text-zinc-500 font-semibold">Tax</span>
                                <span className="text-zinc-700 dark:text-zinc-300 font-bold">₹{order.tax.toFixed(2)}</span>
                              </div>
                            )}
                            <div className="flex justify-between items-center text-sm pt-1.5 border-t border-zinc-200/50 dark:border-zinc-800">
                              <span className="text-zinc-900 dark:text-zinc-50 font-black">Total</span>
                              <span className="text-zinc-900 dark:text-zinc-50 font-black">₹{order.total.toFixed(2)}</span>
                            </div>
                          </div>

                          {order.special_notes && (
                            <div className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/10 border border-amber-100/50 dark:border-amber-900/30 text-[10px] text-amber-700 dark:text-amber-400 font-semibold leading-relaxed flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>Note: {order.special_notes}</span>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Past Orders Section */}
          {(statusFilter === 'ALL' || ['SERVED', 'CANCELLED'].includes(statusFilter)) && pastOrders.length > 0 && (
            <div className="space-y-4 pt-4 border-t-2 border-dashed border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-zinc-400" />
                <h3 className="text-sm font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Past Orders ({pastOrders.length})
                </h3>
              </div>

              {filteredPastOrders.length === 0 ? (
                <div className="text-center py-8 border border-dashed rounded-2xl bg-zinc-50/50 dark:bg-zinc-900/20">
                  <p className="text-xs font-semibold text-zinc-400">No completed orders.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredPastOrders.map((order) => {
                    const stOpt = STATUS_OPTIONS.find((s) => s.value === order.status) || STATUS_OPTIONS[0];

                    return (
                      <Card
                        key={order.id}
                        className={`border rounded-2xl bg-white dark:bg-zinc-950 shadow-none overflow-hidden transition-all duration-200 opacity-60 ${
                          order.status === 'CANCELLED'
                            ? 'border-red-150 bg-red-50/5'
                            : 'border-zinc-200/60 dark:border-zinc-900'
                        }`}
                      >
                        {/* Card Header */}
                        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900 flex justify-between items-start gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm text-zinc-900 dark:text-zinc-50">
                                #{order.order_number.slice(-8).toUpperCase()}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-zinc-950 text-white dark:bg-zinc-900 text-[10px] font-black tracking-wider uppercase">
                                T-{order.table_number}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-zinc-400 font-semibold mt-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>{fmtTimestamp(order.placed_at)}</span>
                            </div>
                          </div>

                          {/* Status Badge - No dropdown for past orders */}
                          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-[11px] font-bold border ${
                            order.status === 'SERVED'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/20 dark:text-indigo-400 dark:border-indigo-900/30'
                              : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/30'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${stOpt.dot}`} />
                            {stOpt.label}
                          </div>
                        </div>

                        {/* Items & Notes */}
                        <CardContent className="p-5 space-y-4">
                          {/* Scrollable Items List */}
                          <div className="border-t border-b border-zinc-100 dark:border-zinc-900 py-3 space-y-2 overflow-y-auto max-h-40 pr-1">
                            {order.items.map((item) => (
                              <div key={item.id} className="flex items-start gap-2 text-sm">
                                <span className="font-black text-zinc-900 dark:text-zinc-50 shrink-0">{item.quantity}×</span>
                                <span className="font-semibold text-zinc-700 dark:text-zinc-200">{item.item_name}</span>
                              </div>
                            ))}
                          </div>

                          {/* Order Total */}
                          <div className="bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/50 dark:border-zinc-800 rounded-xl p-3 space-y-1.5">
                            <div className="flex justify-between items-center text-xs">
                              <span className="text-zinc-500 font-semibold">Subtotal</span>
                              <span className="text-zinc-700 dark:text-zinc-300 font-bold">₹{order.subtotal.toFixed(2)}</span>
                            </div>
                            {order.tax > 0 && (
                              <div className="flex justify-between items-center text-xs">
                                <span className="text-zinc-500 font-semibold">Tax</span>
                                <span className="text-zinc-700 dark:text-zinc-300 font-bold">₹{order.tax.toFixed(2)}</span>
                              </div>
                            )}
                            <div className="flex justify-between items-center text-sm pt-1.5 border-t border-zinc-200/50 dark:border-zinc-800">
                              <span className="text-zinc-900 dark:text-zinc-50 font-black">Total</span>
                              <span className="text-zinc-900 dark:text-zinc-50 font-black">₹{order.total.toFixed(2)}</span>
                            </div>
                          </div>

                          {order.special_notes && (
                            <div className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/10 border border-amber-100/50 dark:border-amber-900/30 text-[10px] text-amber-700 dark:text-amber-400 font-semibold leading-relaxed flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>Note: {order.special_notes}</span>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
