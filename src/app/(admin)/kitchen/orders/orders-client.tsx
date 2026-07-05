'use client';

import React, { useEffect, useState, useTransition, useMemo, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { updateOrderStatus } from '@/actions/update-order-status';
import { Loader2, Clock, Users, Coffee, ChevronDown, ListTodo } from 'lucide-react';
import { cn } from '@/lib/utils';

interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
  notes: string | null;
}

interface KitchenOrder {
  id: string;
  order_number: string;
  status: string;
  placed_at: string;
  special_notes: string | null;
  guest_name: string;
  table_number: number;
  items: OrderItem[];
}

type OrderFilter = 'ALL' | 'PLACED' | 'PREPARING' | 'READY' | 'COMPLETED';

const STATUS_STYLES: Record<string, { badge: string; border: string; dot: string; label: string }> = {
  PLACED:    { badge: 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-400', border: 'border-blue-200/60 dark:border-blue-900/30', dot: 'bg-blue-500', label: 'Placed' },
  PREPARING: { badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400 font-extrabold', border: 'border-amber-200/60 dark:border-amber-900/30', dot: 'bg-amber-500', label: 'Preparing' },
  READY:     { badge: 'bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-400', border: 'border-purple-200/60 dark:border-purple-900/30', dot: 'bg-purple-500', label: 'Ready' },
  SERVED:    { badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400', border: 'border-emerald-200/60 dark:border-emerald-900/30', dot: 'bg-emerald-500', label: 'Served' },
  CANCELLED: { badge: 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-400', border: 'border-red-200/60 dark:border-red-900/30', dot: 'bg-red-400', label: 'Cancelled' },
};

const FILTER_TABS: { key: OrderFilter; label: string }[] = [
  { key: 'ALL',       label: 'All Orders' },
  { key: 'PLACED',    label: 'Placed' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY',     label: 'Ready' },
  { key: 'COMPLETED', label: 'Completed' },
];

function OrderTimestamp({ placedAt }: { placedAt: string }) {
  const date = new Date(placedAt);
  const day = date.getDate();
  const suffix = [11,12,13].includes(day) ? 'th' : day % 10 === 1 ? 'st' : day % 10 === 2 ? 'nd' : day % 10 === 3 ? 'rd' : 'th';
  const month = date.toLocaleString('en-IN', { month: 'short' });
  const time = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  return (
    <div className="flex items-center gap-1 text-[10px] text-zinc-400 font-semibold">
      <Clock className="w-3.5 h-3.5" />
      <span>{day}{suffix} {month} {time}</span>
    </div>
  );
}

export default function KitchenOrdersClient({ initialOrders, resetTime }: { initialOrders: KitchenOrder[]; resetTime: string }) {
  const supabase = createClient();
  const [orders, setOrders] = useState<KitchenOrder[]>(initialOrders);
  const [activeFilter, setActiveFilter] = useState<OrderFilter>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Separate current and past orders
  const currentOrders = useMemo(() => 
    orders.filter(o => ['PLACED', 'PREPARING', 'READY'].includes(o.status)),
    [orders]
  );

  const pastOrders = useMemo(() => 
    orders.filter(o => ['SERVED', 'CANCELLED'].includes(o.status)),
    [orders]
  );

  // Schedule auto-clear at daily reset time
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

  const fetchOrders = useCallback(async () => {
    const [hh, mm] = resetTime.split(':').map(Number);
    const now = new Date();
    const boundary = new Date();
    boundary.setHours(hh, mm, 0, 0);
    if (now < boundary) boundary.setDate(boundary.getDate() - 1);

    const { data: dbOrders } = await supabase
      .from('orders')
      .select(`
        id,
        order_number,
        status,
        placed_at,
        special_notes,
        sessions (
          customer_name,
          table_id,
          restaurant_tables (
            table_number
          )
        ),
        order_items (
          id,
          item_name,
          quantity,
          notes
        )
      `)
      .gte('placed_at', boundary.toISOString())
      .order('placed_at', { ascending: false });

    if (dbOrders) {
      const mapped: KitchenOrder[] = (dbOrders as any[]).map(o => ({
        id: o.id,
        order_number: o.order_number,
        status: o.status,
        placed_at: o.placed_at,
        special_notes: o.special_notes || null,
        guest_name: o.sessions?.customer_name || 'Walk-in Guest',
        table_number: o.sessions?.restaurant_tables?.table_number || 0,
        items: (o.order_items || []).map((i: any) => ({
          id: i.id,
          item_name: i.item_name,
          quantity: i.quantity,
          notes: i.notes || null,
        })),
      }));
      setOrders(mapped);
    }
  }, [supabase]);

  // Subscribe to changes in orders table to handle real-time kitchen requests
  useEffect(() => {
    const channel = supabase
      .channel('kitchen_all_orders_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          fetchOrders();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items' },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchOrders]);

  const handleStatusChange = (orderId: string, prev: string, next: string) => {
    if (prev === next) return;
    setUpdatingId(orderId);
    
    // Optimistic UI update
    setOrders(prevOrders => prevOrders.map(o => o.id === orderId ? { ...o, status: next } : o));

    startTransition(async () => {
      const res = await updateOrderStatus(orderId, next);
      if (res.error) {
        alert(res.error);
        await fetchOrders();
      } else {
        await fetchOrders();
      }
      setUpdatingId(null);
    });
  };

  const counts = useMemo(() => {
    return {
      ALL: orders.length,
      PLACED: orders.filter(o => o.status === 'PLACED').length,
      PREPARING: orders.filter(o => o.status === 'PREPARING').length,
      READY: orders.filter(o => o.status === 'READY').length,
      COMPLETED: orders.filter(o => o.status === 'SERVED' || o.status === 'CANCELLED').length,
    };
  }, [orders]);

  const filteredCurrentOrders = useMemo(() => {
    if (activeFilter === 'ALL') return currentOrders;
    if (activeFilter === 'COMPLETED') return [];
    return currentOrders.filter(o => o.status === activeFilter);
  }, [currentOrders, activeFilter]);

  const filteredPastOrders = useMemo(() => {
    if (activeFilter === 'ALL') return pastOrders;
    if (activeFilter === 'COMPLETED') return pastOrders;
    return [];
  }, [pastOrders, activeFilter]);

  return (
    <div className="space-y-6">
      {/* Filters header */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-zinc-100 dark:border-zinc-900 pb-4">
        <div className="flex items-center gap-2">
          <ListTodo className="w-5 h-5 text-zinc-500" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 uppercase tracking-wider">
            Order Board ({orders.length})
          </h2>
        </div>

        <div className="flex items-center gap-1 bg-white dark:bg-zinc-950 border border-zinc-200/60 dark:border-zinc-800 rounded-xl p-1 shadow-none">
          {FILTER_TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1.5 ${
                activeFilter === tab.key
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
              }`}
            >
              {tab.label}
              {counts[tab.key] > 0 && (
                <span className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center ${
                  activeFilter === tab.key ? 'bg-white/20 text-white dark:bg-zinc-900/20 dark:text-zinc-900' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                }`}>{counts[tab.key]}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Current Orders Section */}
      {(activeFilter === 'ALL' || activeFilter !== 'COMPLETED') && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <h3 className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-wider">
              Current Orders ({currentOrders.length})
            </h3>
          </div>

          {filteredCurrentOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center bg-white dark:bg-zinc-950 border border-zinc-200/50 dark:border-zinc-900 rounded-2xl p-6">
              <div className="w-12 h-12 rounded-2xl bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center mb-3">
                <Coffee className="w-5 h-5 text-zinc-300" />
              </div>
              <p className="text-sm font-semibold text-zinc-400">No active orders in the kitchen.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {filteredCurrentOrders.map(o => {
                const st = STATUS_STYLES[o.status] || STATUS_STYLES['PLACED'];
                const isUpdating = updatingId === o.id;

                return (
                  <Card
                    key={o.id}
                    className={cn(
                      "border bg-white dark:bg-zinc-950 shadow-none rounded-2xl overflow-hidden transition-all duration-200",
                      st.border
                    )}
                  >
                    <CardContent className="p-4 flex flex-col justify-between h-full min-h-[220px] space-y-4">
                      {/* Top Header */}
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <span className="text-base font-black text-zinc-900 dark:text-zinc-50">#{o.order_number}</span>
                          <div className="flex items-center gap-1.5 mt-1 font-bold text-sm text-zinc-500">
                            <Users className="w-4 h-4" />
                            <span>Table {o.table_number} · <span className="text-zinc-700 dark:text-zinc-200 font-extrabold">{o.guest_name}</span></span>
                          </div>
                        </div>

                        {/* Status Dropdown - Enabled for current orders */}
                        <div className="relative" onClick={e => e.stopPropagation()}>
                          {isUpdating ? (
                            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold ${st.badge}`}>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              {st.label}
                            </div>
                          ) : (
                            <button
                              onClick={() => setOpenDropdownId(openDropdownId === o.id ? null : o.id)}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border border-zinc-200/50 dark:border-zinc-800 transition-all cursor-pointer select-none active:scale-95 ${st.badge}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                              {st.label}
                              <ChevronDown className="w-2.5 h-2.5 opacity-60" />
                            </button>
                          )}

                          {openDropdownId === o.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setOpenDropdownId(null)} />
                              <div className="absolute right-0 mt-1.5 w-32 bg-white dark:bg-zinc-900 border border-zinc-250 dark:border-zinc-800 rounded-xl shadow-lg py-1 z-20 animate-in fade-in slide-in-from-top-1 duration-150">
                                {/* Kitchen staff can only set PLACED → PREPARING → READY. SERVED & CANCELLED are waiter actions on Assistance page. */}
                                {(['PLACED', 'PREPARING', 'READY'] as const).map(statusVal => {
                                  const valSt = STATUS_STYLES[statusVal] || STATUS_STYLES['PLACED'];
                                  return (
                                    <button
                                      key={statusVal}
                                      onClick={() => {
                                        setOpenDropdownId(null);
                                        handleStatusChange(o.id, o.status, statusVal);
                                      }}
                                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-[10px] font-bold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors text-left ${
                                        o.status === statusVal ? 'text-zinc-900 dark:text-zinc-50 font-extrabold bg-zinc-50/50 dark:bg-zinc-900/50' : 'text-zinc-500'
                                      }`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${valSt.dot}`} />
                                      {valSt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Items list */}
                      <div className="border-t border-b border-zinc-100 dark:border-zinc-900 py-3 space-y-2 flex-1 overflow-y-auto max-h-40 pr-1">
                        {o.items.map(item => (
                          <div key={item.id} className="space-y-0.5">
                            <div className="flex items-start gap-2 text-sm">
                              <span className="font-black text-zinc-900 dark:text-zinc-50 shrink-0">{item.quantity}×</span>
                              <span className="font-semibold text-zinc-700 dark:text-zinc-200">{item.item_name}</span>
                            </div>
                            {item.notes && (
                              <p className="text-[10px] font-bold text-amber-600 dark:text-amber-500 ml-6 bg-amber-500/5 px-2 py-0.5 rounded border border-amber-500/10 w-fit">
                                Instructions: {item.notes}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Footer Row */}
                      <div className="flex justify-between items-center shrink-0">
                        <OrderTimestamp placedAt={o.placed_at} />
                        {o.special_notes && (
                          <div className="text-[9px] font-bold text-rose-500 bg-rose-500/5 border border-rose-500/10 px-2 py-0.5 rounded max-w-[60%] truncate" title={o.special_notes}>
                            Note: {o.special_notes}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Past Orders Section */}
      {(activeFilter === 'ALL' || activeFilter === 'COMPLETED') && pastOrders.length > 0 && (
        <div className="space-y-4 pt-4 border-t-2 border-dashed border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-zinc-400" />
            <h3 className="text-sm font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
              Past Orders ({pastOrders.length})
            </h3>
          </div>

          {filteredPastOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center bg-zinc-50/50 dark:bg-zinc-900/20 border border-zinc-200/30 dark:border-zinc-800/30 rounded-2xl p-6">
              <p className="text-xs font-semibold text-zinc-400">No completed orders yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {filteredPastOrders.map(o => {
                const st = STATUS_STYLES[o.status] || STATUS_STYLES['PLACED'];

                return (
                  <Card
                    key={o.id}
                    className={cn(
                      "border bg-white dark:bg-zinc-950 shadow-none rounded-2xl overflow-hidden opacity-60",
                      st.border
                    )}
                  >
                    <CardContent className="p-4 flex flex-col justify-between h-full min-h-[220px] space-y-4">
                      {/* Top Header */}
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <span className="text-base font-black text-zinc-900 dark:text-zinc-50">#{o.order_number}</span>
                          <div className="flex items-center gap-1.5 mt-1 font-bold text-sm text-zinc-500">
                            <Users className="w-4 h-4" />
                            <span>Table {o.table_number} · <span className="text-zinc-700 dark:text-zinc-200 font-extrabold">{o.guest_name}</span></span>
                          </div>
                        </div>

                        {/* Status Badge - No dropdown for past orders */}
                        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold ${st.badge}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          {st.label}
                        </div>
                      </div>

                      {/* Items list */}
                      <div className="border-t border-b border-zinc-100 dark:border-zinc-900 py-3 space-y-2 flex-1 overflow-y-auto max-h-40 pr-1">
                        {o.items.map(item => (
                          <div key={item.id} className="space-y-0.5">
                            <div className="flex items-start gap-2 text-sm">
                              <span className="font-black text-zinc-900 dark:text-zinc-50 shrink-0">{item.quantity}×</span>
                              <span className="font-semibold text-zinc-700 dark:text-zinc-200">{item.item_name}</span>
                            </div>
                            {item.notes && (
                              <p className="text-[10px] font-bold text-amber-600 dark:text-amber-500 ml-6 bg-amber-500/5 px-2 py-0.5 rounded border border-amber-500/10 w-fit">
                                Instructions: {item.notes}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Footer Row */}
                      <div className="flex justify-between items-center shrink-0">
                        <OrderTimestamp placedAt={o.placed_at} />
                        {o.special_notes && (
                          <div className="text-[9px] font-bold text-rose-500 bg-rose-500/5 border border-rose-500/10 px-2 py-0.5 rounded max-w-[60%] truncate" title={o.special_notes}>
                            Note: {o.special_notes}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
