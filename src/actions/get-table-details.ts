'use server';

import { createClient } from '@/utils/supabase/server';

export interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface TableOrder {
  id: string;
  order_number: string;
  status: string;
  subtotal: number;
  tax: number;
  total: number;
  placed_at: string;
  items: OrderItem[];
}

export interface TablePayment {
  id: string;
  payment_method: string;
  total: number;
  status: string;
  paid_at: string | null;
}

export interface ActiveSession {
  id: string;
  customer_name: string;
  started_at: string;
  status: string;
  total_amount: number;
  orders: TableOrder[];
  payment: TablePayment | null;
}

export interface HistorySession {
  id: string;
  customer_name: string;
  started_at: string;
  completed_at: string | null;
  total_amount: number;
  duration_minutes: number | null;
  orders: TableOrder[];
  payment: TablePayment | null;
}

export interface TableDetails {
  id: string;
  table_number: number;
  capacity: number;
  status: string;
  occupied_since: string | null;
  active_session: ActiveSession | null;
  history: HistorySession[];
}

async function fetchOrdersForSession(supabase: Awaited<ReturnType<typeof createClient>>, sessionId: string): Promise<TableOrder[]> {
  const { data: orders } = await supabase
    .from('orders')
    .select('id, order_number, status, subtotal, tax, total, placed_at')
    .eq('session_id', sessionId)
    .order('placed_at', { ascending: true });

  if (!orders || orders.length === 0) return [];

  const ordersWithItems: TableOrder[] = [];
  for (const order of orders) {
    const { data: items } = await supabase
      .from('order_items')
      .select('id, item_name, quantity, unit_price, total_price')
      .eq('order_id', order.id);

    ordersWithItems.push({
      ...order,
      items: items ?? [],
    });
  }
  return ordersWithItems;
}

async function fetchPaymentForSession(supabase: Awaited<ReturnType<typeof createClient>>, sessionId: string): Promise<TablePayment | null> {
  const { data } = await supabase
    .from('payments')
    .select('id, payment_method, total, status, paid_at')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

export async function getTableDetails(tableId: string): Promise<{ data?: TableDetails; error?: string }> {
  try {
    const supabase = await createClient();

    // Fetch the table itself
    const { data: table, error: tableError } = await supabase
      .from('restaurant_tables')
      .select('id, table_number, capacity, status, occupied_since')
      .eq('id', tableId)
      .single();

    if (tableError || !table) {
      return { error: 'Table not found.' };
    }

    // Fetch ALL sessions for history (ordered newest first)
    const { data: allSessions } = await supabase
      .from('sessions')
      .select('id, customer_name, started_at, completed_at, total_amount, status')
      .eq('table_id', tableId)
      .order('started_at', { ascending: false });

    const sessions = allSessions ?? [];

    // Separate active session from history
    const activeRaw = sessions.find(
      (s) => s.status === 'ACTIVE' || s.status === 'PAYMENT_PENDING'
    );
    const historyRaw = sessions.filter(
      (s) => s.status !== 'ACTIVE' && s.status !== 'PAYMENT_PENDING'
    );

    let active_session: ActiveSession | null = null;
    if (activeRaw) {
      const orders = await fetchOrdersForSession(supabase, activeRaw.id);
      const payment = await fetchPaymentForSession(supabase, activeRaw.id);
      active_session = {
        id: activeRaw.id,
        customer_name: activeRaw.customer_name,
        started_at: activeRaw.started_at,
        status: activeRaw.status,
        total_amount: activeRaw.total_amount,
        orders,
        payment,
      };
    }

    const history: HistorySession[] = [];
    for (const s of historyRaw.slice(0, 20)) {
      const orders = await fetchOrdersForSession(supabase, s.id);
      const payment = await fetchPaymentForSession(supabase, s.id);
      const durationMs =
        s.started_at && s.completed_at
          ? new Date(s.completed_at).getTime() - new Date(s.started_at).getTime()
          : null;
      history.push({
        id: s.id,
        customer_name: s.customer_name,
        started_at: s.started_at,
        completed_at: s.completed_at,
        total_amount: s.total_amount,
        duration_minutes: durationMs ? Math.round(durationMs / 60000) : null,
        orders,
        payment,
      });
    }

    return {
      data: {
        id: table.id,
        table_number: table.table_number,
        capacity: table.capacity,
        status: table.status,
        occupied_since: table.occupied_since ?? null,
        active_session,
        history,
      },
    };
  } catch (err) {
    return { error: String(err) };
  }
}
