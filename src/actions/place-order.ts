'use server';

import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { z } from 'zod';

const orderItemSchema = z.object({
  menu_item_id: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, 'Invalid UUID'),
  item_name: z.string(),
  quantity: z.number().int().positive(),
  // Remove unit_price from client payload - will be fetched from database
});

const placeOrderSchema = z.object({
  items: z.array(orderItemSchema),
  notes: z.string().optional(),
  // Remove client-supplied subtotal, tax, total - will be calculated server-side
});

export type PlaceOrderResult = {
  success?: boolean;
  error?: string;
  orderId?: string;
};

export async function placeOrder(payload: unknown): Promise<PlaceOrderResult> {
  const validation = placeOrderSchema.safeParse(payload);
  if (!validation.success) {
    return { error: validation.error.issues.map((i) => i.message).join(' ') };
  }

  const { items, notes } = validation.data;

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('resto_customer_token')?.value;

    if (!token) {
      return { error: 'Active session not found. Please scan the QR code again.' };
    }

    const supabase = await createClient();

    // The entire order-placement flow (session lookup, server-side price
    // verification, order + order_items insert, menu item order-count
    // increment, table occupancy update, session running-total update) runs
    // as a single SECURITY DEFINER transaction. Doing these as direct table
    // operations from this server action would hit the same header-based RLS
    // pattern that blocked session creation/lookup earlier: "Customer place
    // and read own orders" and "Customer view and place order items" both
    // depend on an "x-customer-token" request header this server action
    // never sets, so a genuine anonymous customer could never actually place
    // an order. See supabase/migrations/20260705d_place_customer_order_rpc.sql.
    const rpcItems = items.map((item) => ({
      menu_item_id: item.menu_item_id,
      quantity: item.quantity,
    }));

    const { data, error: rpcError } = await supabase
      .rpc('place_customer_order', {
        p_customer_token: token,
        p_items: rpcItems,
        p_notes: notes || '',
      })
      .single();

    if (rpcError || !data) {
      console.error('placeOrder - rpcError:', rpcError);

      const message = rpcError?.message || '';
      if (message.includes('SESSION_NOT_FOUND')) {
        return { error: 'Active session not found. Please scan the QR code again.' };
      }
      if (message.includes('MENU_ITEM_NOT_FOUND')) {
        return { error: 'One or more menu items not found in database.' };
      }
      if (message.includes('INVALID_QUANTITY')) {
        return { error: 'Invalid item quantity. Please review your cart.' };
      }
      if (message.includes('NO_ITEMS')) {
        return { error: 'Your cart is empty.' };
      }

      return { error: 'Failed to place order in kitchen queue. Please try again.' };
    }

    const result = data as { order_id: string; order_total: number };

    return { success: true, orderId: result.order_id };
  } catch {
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}
