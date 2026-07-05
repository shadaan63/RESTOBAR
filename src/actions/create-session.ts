'use server';

import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { randomBytes } from 'crypto';
import { z } from 'zod';

const sessionSchema = z.object({
  customerName: z.string().min(2, 'Name must be at least 2 characters.').max(30, 'Name must not exceed 30 characters.'),
  tableToken: z.string().min(1, 'Table token is required.'),
});

export type CreateSessionState = {
  success?: boolean;
  error?: string;
  sessionId?: string;
};

export async function createSession(
  prevState: CreateSessionState | null,
  formData: FormData
): Promise<CreateSessionState> {
  const customerName = formData.get('customerName') as string;
  const tableToken = formData.get('tableToken') as string;

  const validation = sessionSchema.safeParse({ customerName, tableToken });
  if (!validation.success) {
    return { error: validation.error.issues.map((i) => i.message).join(' ') };
  }

  try {
    const supabase = await createClient();

    // Generate cryptographically secure customer token (32 hex characters).
    // Only actually used if a brand-new session ends up being created; if an
    // existing active session is reused, the RPC returns that session's own
    // token instead.
    const candidateCustomerToken = 'cust_' + randomBytes(16).toString('hex');

    // Table lookup, active-session reuse, and session creation all happen
    // atomically inside a SECURITY DEFINER function. This intentionally does
    // NOT depend on the "x-customer-token" header based RLS check on
    // public.sessions -- that check is what was silently failing for
    // brand-new/anonymous devices (see migration
    // 20260705_create_session_rpc.sql for the full explanation).
    const { data, error: rpcError } = await supabase
      .rpc('create_customer_session', {
        p_qr_token: tableToken,
        p_customer_name: customerName,
        p_customer_token: candidateCustomerToken,
      })
      .single();

    if (rpcError || !data) {
      console.error('createSession - rpcError:', rpcError);

      const message = rpcError?.message || '';
      if (message.includes('INVALID_TABLE_TOKEN')) {
        return { error: 'Invalid table token. Please scan the QR code again.' };
      }
      if (message.includes('QR_ACCESS_DISABLED')) {
        return { error: 'Table access is currently disabled. Please contact restaurant staff.' };
      }
      if (message.includes('TABLE_MAINTENANCE')) {
        return { error: 'This table is currently under maintenance. Please contact staff.' };
      }
      if (message.includes('INVALID_NAME')) {
        return { error: 'Name must be between 2 and 30 characters.' };
      }

      return { error: 'Failed to create dining session. Please try again.' };
    }

    const result = data as {
      session_id: string;
      out_customer_token: string;
      out_table_id: string;
      out_table_number: number;
    };

    const cookieStore = await cookies();
    cookieStore.set('resto_customer_token', result.out_customer_token, {
      path: '/',
      maxAge: 60 * 60 * 8, // 8 Hours session
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      httpOnly: true, // Prevents XSS cookie theft - cookie only accessible server-side
    });

    return { success: true, sessionId: result.session_id };
  } catch {
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}
