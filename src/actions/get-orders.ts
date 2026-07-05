'use server';

import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

export interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
}

export interface Order {
  id: string;
  order_number: string;
  total: number;
  status: 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
  placed_at: string;
  items: OrderItem[];
}

export interface SessionInfo {
  id: string;
  status: string;
}

export type GetOrdersResult = {
  session?: SessionInfo;
  orders?: Order[];
  error?: string;
  noSession?: boolean;
};

export async function getSessionOrders(): Promise<GetOrdersResult> {
  const cookieStore = await cookies();
  const customerToken = cookieStore.get('resto_customer_token')?.value;

  if (!customerToken) {
    return { noSession: true };
  }

  // Create a Supabase client with the customer token injected as a custom header
  // This is required by the RLS policy: is_active_customer_session()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll() {},
      },
      global: {
        headers: {
          'x-customer-token': customerToken,
        },
      },
    }
  );

  // 1. Find the active session for this customer token
  const { data: session } = await supabase
    .from('sessions')
    .select('id, status')
    .eq('customer_token', customerToken)
    .in('status', ['ACTIVE', 'PAYMENT_PENDING'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!session) {
    return { noSession: true };
  }

  // 2. Fetch all orders for this session (RLS passes because of the header)
  const { data: dbOrders, error: ordersError } = await supabase
    .from('orders')
    .select(`
      id,
      order_number,
      total,
      status,
      placed_at,
      order_items (
        id,
        item_name,
        quantity
      )
    `)
    .eq('session_id', session.id)
    .order('placed_at', { ascending: false });

  if (ordersError) {
    return { error: 'Failed to fetch your orders. Please try again.' };
  }

  const orders: Order[] = ((dbOrders as unknown as {
    id: string;
    order_number: string;
    total: number;
    status: Order['status'];
    placed_at: string;
    order_items: { id: string; item_name: string; quantity: number }[];
  }[]) || []).map((o) => ({
    id: o.id,
    order_number: o.order_number,
    total: Number(o.total),
    status: o.status,
    placed_at: o.placed_at,
    items: (o.order_items || []).map((i) => ({
      id: i.id,
      item_name: i.item_name,
      quantity: i.quantity,
    })),
  }));

  return { session: { id: session.id, status: session.status }, orders };
}
