'use client';

import React, { useActionState, useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { createSession, type CreateSessionState } from '@/actions/create-session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Coffee, Loader2, AlertCircle } from 'lucide-react';

function CustomerNameForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tableToken = searchParams.get('tableToken');

  const [tableId, setTableId] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    async function loadTableDetails() {
      if (tableToken) {
        // Fetch current table info for this token directly from Supabase
        const { data: table, error } = await supabase
          .from('restaurant_tables')
          .select('id, table_number')
          .eq('qr_token', tableToken)
          .maybeSingle();

        if (!error && table) {
          localStorage.setItem('resto_table_id', table.id);
          localStorage.setItem('resto_table_number', table.table_number.toString());
          setTableId(table.id);
          setTableNumber(table.table_number.toString());
          setMounted(true);
          return;
        }
      }

      // Fallback: Check localStorage if no token is in URL or DB query failed
      const storedTableId = localStorage.getItem('resto_table_id') || '';
      const storedTableNumber = localStorage.getItem('resto_table_number') || '';

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const isValidTable = uuidRegex.test(storedTableId);

      if (!storedTableId || !isValidTable) {
        localStorage.removeItem('resto_table_id');
        localStorage.removeItem('resto_table_number');
        if (tableToken) {
          router.replace(`/session/${tableToken}`);
        } else {
          router.replace('/');
        }
        return;
      }

      setTableId(storedTableId);
      setTableNumber(storedTableNumber);
      setMounted(true);
    }

    loadTableDetails();
  }, [tableToken, router]);

  const [state, formAction, isPending] = useActionState<CreateSessionState | null, FormData>(
    createSession,
    null
  );

  useEffect(() => {
    if (state?.success && state.sessionId) {
      localStorage.setItem('resto_session_id', state.sessionId);
      if (tableToken) {
        router.push(`/session/${tableToken}`);
      } else {
        router.push('/');
      }
      router.refresh();
    }
  }, [state, router, tableToken]);

  if (!mounted || !tableId) {
    return (
      <div className="flex justify-center items-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <Card className="w-full max-w-md border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs rounded-2xl">
      <CardHeader className="space-y-3 flex flex-col items-center text-center">
        <div className="bg-zinc-950 text-white dark:bg-white dark:text-black p-2.5 rounded-xl shadow-sm mb-2">
          <Coffee className="w-6 h-6" />
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Welcome to Table {tableNumber}
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400 text-sm">
          Please enter your name to start ordering.
        </CardDescription>
      </CardHeader>
      <form action={formAction}>
        <input type="hidden" name="tableToken" value={tableToken || ''} />
        
        <CardContent className="space-y-4">
          {state?.error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs border border-red-200/40 dark:border-red-950/40">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{state.error}</span>
            </div>
          )}
          
          <div className="space-y-2">
            <Label htmlFor="customerName" className="text-zinc-700 dark:text-zinc-300 text-sm">Your Name</Label>
            <Input
              id="customerName"
              name="customerName"
              type="text"
              placeholder="John Doe"
              required
              minLength={2}
              maxLength={30}
              className="rounded-xl border-zinc-200 dark:border-zinc-800 focus-visible:ring-1 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-50"
            />
          </div>
        </CardContent>
        <CardFooter className="pt-2">
          <Button
            type="submit"
            disabled={isPending}
            className="w-full rounded-full h-11 font-medium shadow-xs hover:scale-[1.01] active:scale-[0.99] transition-transform"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Setting up...
              </>
            ) : (
              'Start Ordering'
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

export default function CustomerNamePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-black p-6 font-sans">
      <Suspense fallback={
        <div className="flex justify-center items-center min-h-screen">
          <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
        </div>
      }>
        <CustomerNameForm />
      </Suspense>
    </div>
  );
}
