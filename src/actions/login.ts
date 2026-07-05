'use server';

import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters long.'),
});

export type LoginState = {
  success?: boolean;
  error?: string;
};

export async function login(prevState: LoginState | null, formData: FormData): Promise<LoginState> {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  const result = loginSchema.safeParse({ email, password });
  if (!result.success) {
    const errorMsg = result.error.issues.map((e) => e.message).join(' ');
    return { error: errorMsg };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return { error: error.message };
    }

    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred during login. Please try again.' };
  }
}
