'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Clock, User, Utensils, CreditCard, ChevronRight } from 'lucide-react';

/* ─── Types ─────────────────────────────────────────────── */
interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

interface Order {
  id: string;
  order_number: string;
  status: string;
  subtotal: number;
  tax: number;
  total: number;
  placed_at: string;
  table_number: number;
  customer_name: string;
  payment_method?: string;
  items: OrderItem[];
}

interface GroupedOrders {
  [date: string]: Order[];
}

/* ─── Currency helper ───────────────────────────────────── */
const fmt = (n: number) => `₹${Number(n).toFixed(2)}`;

/* ─── Date formatting helpers ───────────────────────────── */
const formatDate = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

const formatTime = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

const getDateKey = (dateStr: string) => {
  const date = new Date(dateStr);
  // Use local date instead of UTC to prevent date shifting
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`; // YYYY-MM-DD in local time
};

const getDayMonth = (dateStr: string) => {
  const date = new Date(dateStr);
  return {
    day: date.getDate().toString(),
    month: date.toLocaleDateString('en-US', { month: 'short' }),
  };
};

/* ═══════════════════════════════════════════════════════════
   MAIN PAGE
═══════════════════════════════════════════════════════════ */
export default function OrderHistoryPage() {
  const supabase = createClient();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);

  useEffect(() => {
    async function fetchOrders() {
      const { data: ordersData } = await supabase
        .from('orders')
        .select(`
          id,
          order_number,
          status,
          subtotal,
          tax,
          total,
          placed_at,
          session_id,
          order_items(
            id,
            item_name,
            quantity,
            unit_price,
            total_price
          )
        `)
        .order('placed_at', { ascending: false });

      if (ordersData) {
        // Fetch session and table info for each order
        const ordersWithDetails = await Promise.all(
          ordersData.map(async (order) => {
            const { data: session } = await supabase
              .from('sessions')
              .select('customer_name, table_id, table_number, restaurant_tables(table_number)')
              .eq('id', order.session_id)
              .single();

            // Fetch payment info
            const { data: payment } = await supabase
              .from('payments')
              .select('payment_method')
              .eq('session_id', order.session_id)
              .maybeSingle();

            return {
              ...order,
              items: order.order_items || [],
              customer_name: session?.customer_name || 'Guest',
              table_number: session?.table_number || (session?.restaurant_tables as any)?.table_number || 0,
              payment_method: payment?.payment_method,
            };
          })
        );

        setOrders(ordersWithDetails as Order[]);
      }
      setLoading(false);
    }

    fetchOrders();
  }, [supabase]);

  // Group orders by date
  const groupedOrders: GroupedOrders = orders.reduce((groups, order) => {
    const date = getDateKey(order.placed_at);
    if (!groups[date]) {
      groups[date] = [];
    }
    groups[date].push(order);
    return groups;
  }, {} as GroupedOrders);

  const sortedDates = Object.keys(groupedOrders).sort((a, b) => b.localeCompare(a));

  if (loading) {
    return (
      <div className="flex items-center justify-center p-20">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8 font-sans bg-transparent min-h-screen">
      {/* Page header */}
      <div>
        <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
          Order History
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">
          Complete order log organized by date and time. Total orders: {orders.length}
        </p>
      </div>

      {/* Orders by date */}
      <div className="space-y-8">
        {sortedDates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center mb-4">
              <Utensils className="w-8 h-8 text-zinc-300 dark:text-zinc-700" />
            </div>
            <p className="text-lg font-bold text-zinc-800 dark:text-zinc-200">No orders yet</p>
            <p className="text-sm text-zinc-400 dark:text-zinc-600 mt-1">
              Order history will appear here once customers start placing orders.
            </p>
          </div>
        ) : (
          sortedDates.map((date) => {
            const { day, month } = getDayMonth(date);
            return (
            <div key={date} className="space-y-4">
              {/* Date Header */}
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0">
                  <div className="text-2xl font-black text-zinc-900 dark:text-zinc-50">
                    {day}
                  </div>
                  <div className="text-xs font-bold text-zinc-400 dark:text-zinc-600 uppercase">
                    {month}
                  </div>
                </div>
                <div className="flex-1">
                  <h2 className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
                    {formatDate(date)}
                  </h2>
                  <p className="text-xs text-zinc-400 dark:text-zinc-600">
                    {groupedOrders[date].length} order(s)
                  </p>
                </div>
              </div>

              {/* Orders Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupedOrders[date].map((order) => (
                  <Card
                    key={order.id}
                    className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 shadow-none rounded-2xl overflow-hidden hover:shadow-md transition-shadow"
                  >
                    <CardContent className="p-4 space-y-3">
                      {/* Order Header */}
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                            #{order.order_number}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1">
                            <Clock className="w-3 h-3 text-zinc-400" />
                            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              {formatTime(order.placed_at)}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-1 rounded-full ${
                            order.status === 'SERVED'
                              ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                              : order.status === 'PREPARING'
                              ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400'
                              : order.status === 'PLACED'
                              ? 'bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                              : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>

                      {/* Customer & Table */}
                      <div className="flex items-center gap-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-zinc-400" />
                          <span className="font-medium text-zinc-600 dark:text-zinc-400">
                            {order.customer_name}
                          </span>
                        </div>
                        <span className="text-zinc-300 dark:text-zinc-700">·</span>
                        <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                          Table {order.table_number}
                        </span>
                      </div>

                      {/* Items Preview */}
                      <div className="border-t border-zinc-100 dark:border-zinc-900 pt-2">
                        {expandedOrder === order.id ? (
                          <div className="space-y-1.5">
                            {order.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex justify-between items-center text-xs"
                              >
                                <span className="text-zinc-600 dark:text-zinc-400">
                                  {item.quantity}× {item.item_name}
                                </span>
                                <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                                  {fmt(item.total_price)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-zinc-500 dark:text-zinc-500">
                            {order.items.length} item(s)
                          </p>
                        )}
                        <button
                          onClick={() =>
                            setExpandedOrder(expandedOrder === order.id ? null : order.id)
                          }
                          className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 font-semibold mt-1.5 flex items-center gap-1"
                        >
                          {expandedOrder === order.id ? 'Show less' : 'Show items'}
                          <ChevronRight
                            className={`w-3 h-3 transition-transform ${
                              expandedOrder === order.id ? 'rotate-90' : ''
                            }`}
                          />
                        </button>
                      </div>

                      {/* Total & Payment */}
                      <div className="border-t border-zinc-100 dark:border-zinc-900 pt-2 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-black text-zinc-900 dark:text-zinc-50">
                            {fmt(order.total)}
                          </p>
                          {order.payment_method && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <CreditCard className="w-3 h-3 text-zinc-400" />
                              <span className="text-[10px] text-zinc-400 font-semibold">
                                {order.payment_method}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
            );
          })
        )}
      </div>
    </div>
  );
}
