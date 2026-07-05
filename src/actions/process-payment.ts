'use server';

import { createClient } from '@/utils/supabase/server';
import { z } from 'zod';

const paymentSchema = z.object({
  sessionId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, 'Invalid UUID'),
  paymentMethod: z.enum(['CASH', 'CARD', 'UPI']),
  amount: z.number().positive(),
});

export type ProcessPaymentResult = {
  success?: boolean;
  error?: string;
  paymentId?: string;
};

export async function processPayment(payload: unknown): Promise<ProcessPaymentResult> {
  const validation = paymentSchema.safeParse(payload);
  if (!validation.success) {
    return { error: validation.error.issues.map((i) => i.message).join(' ') };
  }

  const { sessionId, paymentMethod, amount } = validation.data;

  try {
    const supabase = await createClient();

    // 1. Fetch table_id and restaurant_id for the session (1st roundtrip)
    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .select('table_id, restaurant_id')
      .eq('id', sessionId)
      .single();

    if (sessionError || !session) {
      return { error: 'Dining session not found.' };
    }

    // 2. Insert payment record FIRST (trigger on restaurant_tables requires payment to exist)
    const { data: payment, error: paymentError } = await supabase
      .from('payments')
      .insert({
        restaurant_id: session.restaurant_id,
        session_id: sessionId,
        subtotal: amount,
        tax: 0,
        discount: 0,
        total: amount,
        payment_method: paymentMethod,
        status: 'SUCCESS',
        paid_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (paymentError || !payment) {
      return { error: `Failed to insert payment: ${paymentError?.message}` };
    }

    // 3. Close session and free table (payment now exists, trigger will pass)
    const [sessionRes, tableRes] = await Promise.all([
      supabase
        .from('sessions')
        .update({
          status: 'COMPLETED',
          completed_at: new Date().toISOString(),
        })
        .eq('id', sessionId),
      supabase
        .from('restaurant_tables')
        .update({
          status: 'FREE',
          occupied_since: null,
        })
        .eq('id', session.table_id),
    ]);

    if (sessionRes.error) {
      return { error: `Failed to close session: ${sessionRes.error.message}` };
    }
    if (tableRes.error) {
      return { error: `Failed to free table: ${tableRes.error.message}` };
    }

    return { success: true, paymentId: payment.id };

  } catch {
    return { error: 'An unexpected database error occurred.' };
  }
}
