'use server';

import { createClient } from '@/utils/supabase/server';

export async function requestBill(sessionId: string) {
  try {
    const supabase = await createClient();

    // Update session status to PAYMENT_PENDING
    const { error: sessionError } = await supabase
      .from('sessions')
      .update({ status: 'PAYMENT_PENDING' })
      .eq('id', sessionId);

    if (sessionError) {
      return { error: 'Failed to request bill. Please call waiter.' };
    }

    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}
