'use server';

import { createClient } from '@/utils/supabase/server';
import { z } from 'zod';

const updateStatusSchema = z.object({
  orderId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, 'Invalid UUID'),
  status: z.enum(['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED']),
});

export type UpdateOrderStatusResult = {
  success?: boolean;
  error?: string;
};

// SAFETY BOUNDARY: This action ONLY modifies orders.status.
// It must NEVER modify restaurant_tables or sessions.
// Table freeing is handled exclusively by:
//   - processPayment() in process-payment.ts  (cashier checkout)
//   - deleteActiveSession() in manage-tables.ts (admin override)
export async function updateOrderStatus(orderId: string, status: string): Promise<UpdateOrderStatusResult> {
  const validation = updateStatusSchema.safeParse({ orderId, status });
  if (!validation.success) {
    return { error: 'Invalid order ID or status value.' };
  }

  try {
    const supabase = await createClient();

    const { error } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', orderId);

    if (error) {
      return { error: `Failed to update status: ${error.message}` };
    }

    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}
