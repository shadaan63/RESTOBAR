'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ClipboardList, CheckCircle2, Loader2, ArrowLeft, AlertCircle, Sparkles, Star } from 'lucide-react';
import { requestBill } from '@/actions/request-bill';
import { getSessionOrders, type Order } from '@/actions/get-orders';
import { submitReview } from '@/actions/submit-review';
import { TextHoverEffect } from '@/components/ui/text-hover-effect';
import Link from 'next/link';
import { cn } from '@/lib/utils';

// Helper to read a cookie by name from the browser
function getCookieValue(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : '';
}

interface TrackPageClientProps {
  tableToken: string;
  tableNumber: number;
  sessionId: string;
  sessionStatus: string;
  customerToken: string;
}

export default function TrackPageClient({
  tableToken,
  tableNumber,
  sessionId: initialSessionId,
  sessionStatus: initialSessionStatus,
  customerToken,
}: TrackPageClientProps) {
  const router = useRouter();

  const [sessionId] = useState(initialSessionId);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [billRequesting, setBillRequesting] = useState(false);
  const [billStatus, setBillStatus] = useState<'NONE' | 'PENDING' | 'COMPLETED'>(
    initialSessionStatus === 'PAYMENT_PENDING'
      ? 'PENDING'
      : initialSessionStatus === 'COMPLETED'
      ? 'COMPLETED'
      : 'NONE'
  );

  // Rating states
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      const result = await getSessionOrders();

      if (cancelled) return;

      if (result.noSession) {
        router.push(`/session/${tableToken}`);
        return;
      }

      if (result.error) {
        setError(result.error ?? null);
        setLoading(false);
        return;
      }

      setOrders(result.orders ?? []);
      setLoading(false);
    }

    loadData();

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableToken]);

  // Supabase Realtime Subscription – use a client with x-customer-token for RLS
  useEffect(() => {
    if (!sessionId) return;

    // Use customerToken from props (passed from server component with httpOnly cookie)
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: { 'x-customer-token': customerToken },
        },
      }
    );

    const ordersChannel = supabase
      .channel(`session-orders-${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `session_id=eq.${sessionId}`,
        },
        async (payload) => {
          const updatedOrder = payload.new as { id: string; status: Order['status']; total: number };

          if (payload.eventType === 'INSERT') {
            const result = await getSessionOrders();
            if (result.orders) setOrders(result.orders);
          } else if (payload.eventType === 'UPDATE') {
            setOrders((prev) =>
              prev.map((o) =>
                o.id === updatedOrder.id
                  ? { ...o, status: updatedOrder.status, total: Number(updatedOrder.total) }
                  : o
              )
            );
          }
        }
      )
      .subscribe();

    const sessionChannel = supabase
      .channel(`session-status-${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'sessions',
          filter: `id=eq.${sessionId}`,
        },
        (payload) => {
          const updatedSession = payload.new as { status: string };
          if (updatedSession.status === 'PAYMENT_PENDING') {
            setBillStatus('PENDING');
          } else if (updatedSession.status === 'COMPLETED') {
            setBillStatus('COMPLETED');
            // Note: Cookie is httpOnly and cleared server-side on session completion
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(sessionChannel);
    };
  }, [sessionId, customerToken]); // Include customerToken in dependencies

  const handleRequestBill = async () => {
    setBillRequesting(true);
    try {
      const res = await requestBill(sessionId);
      if (res.error) {
        alert(res.error);
      } else {
        setBillStatus('PENDING');
      }
    } catch {
      alert('Connection error. Please try again.');
    } finally {
      setBillRequesting(false);
    }
  };

  const handleSubmitReview = async () => {
    if (selectedRating === 0) {
      alert('Please select a rating');
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await submitReview(sessionId, selectedRating);
      if (res.error) {
        alert(res.error);
      } else {
        setReviewSubmitted(true);
        
        // Note: Cookie is httpOnly and cleared server-side on session completion
        // Redirect to table portal after 2 seconds
        setTimeout(() => {
          router.push(`/session/${tableToken}`);
        }, 2000);
      }
    } catch {
      alert('Connection error. Please try again.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const runningBillTotal = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((sum, o) => sum + o.total, 0);

  const getStatusStep = (status: string) => {
    switch (status) {
      case 'PLACED': return 1;
      case 'PREPARING': return 2;
      case 'READY': return 3;
      case 'SERVED': return 4;
      default: return 0;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'PLACED': return 'Placed';
      case 'PREPARING': return 'Preparing';
      case 'READY': return 'Ready';
      case 'SERVED': return 'Served';
      case 'CANCELLED': return 'Cancelled';
      default: return '';
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-black p-6">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50 dark:bg-black font-sans pb-10">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200/50 dark:border-zinc-800/50 px-4 py-3 flex items-center gap-4">
        <Link href={`/session/${tableToken}`} passHref>
          <Button variant="ghost" size="icon" className="rounded-full w-8 h-8">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <span className="font-bold text-sm text-zinc-900 dark:text-zinc-50">
          Track Table {tableNumber} Orders
        </span>
      </header>

      {/* Bill Session Completed State */}
      {billStatus === 'COMPLETED' ? (
        reviewSubmitted ? (
          // Review submitted - Thank you state
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-6 my-auto">
            <div className="bg-emerald-500 text-white p-4 rounded-full shadow-md animate-bounce">
              <CheckCircle2 className="w-12 h-12" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-zinc-900 dark:text-zinc-50">Thank You!</h2>
              <p className="text-zinc-500 dark:text-zinc-400 text-sm max-w-xs leading-relaxed">
                Your feedback has been recorded. We appreciate your time!
              </p>
            </div>
          </div>
        ) : (
          // Rating UI
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-6 my-auto">
            <div className="bg-emerald-500 text-white p-4 rounded-full shadow-md">
              <CheckCircle2 className="w-12 h-12" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-zinc-900 dark:text-zinc-50">Dining Completed</h2>
              <p className="text-zinc-500 dark:text-zinc-400 text-sm max-w-xs leading-relaxed">
                Thank you for dining with us! Your payment has been received and your table session is closed.
              </p>
            </div>

            {/* Star Rating Section */}
            <div className="space-y-4 w-full max-w-xs">
              <p className="text-zinc-700 dark:text-zinc-300 font-bold text-base">
                How was your dining experience?
              </p>
              
              {/* Stars */}
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => {
                  const isActive = selectedRating >= star;
                  const isHovered = hoveredRating >= star;
                  const shouldHighlight = hoveredRating > 0 ? isHovered : isActive;

                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setSelectedRating(star)}
                      onMouseEnter={() => setHoveredRating(star)}
                      onMouseLeave={() => setHoveredRating(0)}
                      className="transition-transform duration-200 hover:scale-110 focus:outline-none"
                    >
                      <Star
                        className={cn(
                          'w-12 h-12 transition-colors duration-200',
                          shouldHighlight
                            ? 'fill-yellow-400 text-yellow-400'
                            : 'fill-zinc-300 text-zinc-300 dark:fill-zinc-700 dark:text-zinc-700'
                        )}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Submit Button */}
              <Button
                onClick={handleSubmitReview}
                disabled={submittingReview || selectedRating === 0}
                className="rounded-full w-full h-12 font-bold shadow-sm bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-black disabled:opacity-50"
              >
                {submittingReview ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  'Done'
                )}
              </Button>
            </div>
          </div>
        )
      ) : (
        <div className="px-4 py-6 space-y-6 max-w-2xl mx-auto w-full">

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs border border-red-200/40 dark:border-red-950/40">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Running Bill Card */}
          <Card className="border-none shadow-xs rounded-3xl bg-zinc-900 dark:bg-zinc-950 text-white overflow-hidden relative group">
            {/* Rainbow hover effect overlay — covers the whole card */}
            <div className="absolute inset-0 z-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none">
              <TextHoverEffect text={`₹${runningBillTotal.toFixed(0)}`} duration={0.1} />
            </div>

            <div className="relative z-10">
              <div className="absolute right-4 top-4 opacity-10">
                <Sparkles className="w-24 h-24 text-white" />
              </div>
              <CardHeader className="p-6 pb-2">
                <CardDescription className="text-zinc-400 text-xs font-semibold uppercase tracking-wider">
                  Current Dining Total (Table {tableNumber})
                </CardDescription>
                {/* Static amount shown always; rainbow SVG is the hover layer */}
                <CardTitle className="text-4xl font-extrabold tracking-tight pt-1 transition-all duration-300 group-hover:text-transparent group-hover:bg-clip-text group-hover:bg-gradient-to-r group-hover:from-yellow-400 group-hover:via-pink-500 group-hover:to-violet-500">
                  ₹{runningBillTotal.toFixed(2)}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 pt-4 flex flex-col gap-4">
                <div className="flex justify-between items-center text-xs border-t border-zinc-800 pt-4">
                  <span className="text-zinc-400">Total placed orders: {orders.length}</span>
                  {billStatus === 'PENDING' ? (
                    <Badge className="bg-amber-500/20 text-amber-500 border border-amber-500/30 font-semibold rounded-full px-3 h-7 shadow-none">
                      Bill Pending Cashier
                    </Badge>
                  ) : (
                    <Button
                      onClick={handleRequestBill}
                      disabled={billRequesting || orders.length === 0}
                      className="bg-white text-black hover:bg-zinc-100 rounded-full h-9 px-4 text-xs font-bold shrink-0 disabled:opacity-50"
                    >
                      {billRequesting ? 'Requesting...' : 'Request Final Bill'}
                    </Button>
                  )}
                </div>
              </CardContent>
            </div>
          </Card>

          {/* Active Orders List */}
          <div className="space-y-4">
            <h3 className="font-bold text-zinc-900 dark:text-zinc-50 text-base flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-zinc-400" />
              Order History
            </h3>

            {orders.length === 0 ? (
              <div className="text-center py-12 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 text-zinc-400">
                <p className="text-sm font-medium">You haven&apos;t placed any orders yet.</p>
                <Link href={`/session/${tableToken}`} passHref className="mt-4 inline-block">
                  <Button size="sm" className="rounded-full px-4">Browse Menu</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const step = getStatusStep(order.status);
                  const isCancelled = order.status === 'CANCELLED';

                  return (
                    <Card key={order.id} className="border border-zinc-200/50 dark:border-zinc-800/80 shadow-xs rounded-2xl bg-white dark:bg-zinc-950">
                      <CardContent className="p-5 space-y-4">
                        {/* Order Meta Header */}
                        <div className="flex justify-between items-start gap-4">
                          <div className="flex flex-col">
                            <span className="font-bold text-sm text-zinc-900 dark:text-zinc-50">
                              {order.order_number}
                            </span>
                            <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                              {new Date(order.placed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-extrabold text-sm text-zinc-900 dark:text-zinc-50">
                              ₹{order.total.toFixed(0)}
                            </span>
                            <Badge
                              className={cn(
                                'text-[10px] font-bold px-2 h-5 rounded-full border shadow-none',
                                isCancelled
                                  ? 'bg-red-50 text-red-500 border-red-100 dark:bg-red-950/20 dark:border-red-900/50'
                                  : 'bg-zinc-50 text-zinc-600 border-zinc-100 dark:bg-zinc-900 dark:border-zinc-800'
                              )}
                            >
                              {getStatusLabel(order.status)}
                            </Badge>
                          </div>
                        </div>

                        {/* Items list */}
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1.5 border-t border-zinc-100 dark:border-zinc-900 pt-3">
                          {order.items.map((item) => (
                            <div key={item.id} className="flex justify-between">
                              <span>{item.item_name}</span>
                              <span className="font-semibold text-zinc-800 dark:text-zinc-300">x{item.quantity}</span>
                            </div>
                          ))}
                        </div>

                        {/* Order Timeline (omit if Cancelled) */}
                        {!isCancelled && (
                          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-900">
                            <div className="flex items-start justify-between w-full">
                              {/* Step 1: Placed */}
                              <div className="flex flex-col items-center flex-1">
                                <div className="relative">
                                  <div
                                    className={cn(
                                      'w-10 h-10 rounded-full flex items-center justify-center text-xs font-extrabold transition-all duration-300 border-2',
                                      step >= 1
                                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-black dark:border-white shadow-lg'
                                        : 'bg-zinc-100 text-zinc-300 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-700 dark:border-zinc-800'
                                    )}
                                  >
                                    {step >= 1 ? '✓' : '1'}
                                  </div>
                                  {step >= 1 && (
                                    <div className="absolute inset-0 rounded-full bg-zinc-950 dark:bg-white animate-ping opacity-20" />
                                  )}
                                </div>
                                <span className={cn(
                                  'text-[9px] font-bold mt-2 text-center leading-tight',
                                  step >= 1 ? 'text-zinc-900 dark:text-zinc-50' : 'text-zinc-400 dark:text-zinc-600'
                                )}>
                                  Placed
                                </span>
                                {/* Connector Line */}
                                <div className="absolute top-5 left-[calc(12.5%+20px)] w-[calc(25%-40px)] h-0.5">
                                  <div className={cn(
                                    'h-full transition-all duration-500',
                                    step >= 2
                                      ? 'bg-gradient-to-r from-zinc-950 to-zinc-950 dark:from-white dark:to-white'
                                      : 'bg-zinc-200 dark:bg-zinc-800'
                                  )} />
                                </div>
                              </div>

                              {/* Step 2: Preparing */}
                              <div className="flex flex-col items-center flex-1">
                                <div className="relative">
                                  <div
                                    className={cn(
                                      'w-10 h-10 rounded-full flex items-center justify-center text-xs font-extrabold transition-all duration-300 border-2',
                                      step >= 2
                                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-black dark:border-white shadow-lg'
                                        : 'bg-zinc-100 text-zinc-300 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-700 dark:border-zinc-800'
                                    )}
                                  >
                                    {step >= 2 ? '✓' : '2'}
                                  </div>
                                  {step === 2 && (
                                    <div className="absolute inset-0 rounded-full bg-zinc-950 dark:bg-white animate-ping opacity-20" />
                                  )}
                                </div>
                                <span className={cn(
                                  'text-[9px] font-bold mt-2 text-center leading-tight',
                                  step >= 2 ? 'text-zinc-900 dark:text-zinc-50' : 'text-zinc-400 dark:text-zinc-600'
                                )}>
                                  Preparing
                                </span>
                                {/* Connector Line */}
                                <div className="absolute top-5 left-[calc(37.5%+20px)] w-[calc(25%-40px)] h-0.5">
                                  <div className={cn(
                                    'h-full transition-all duration-500',
                                    step >= 3
                                      ? 'bg-gradient-to-r from-zinc-950 to-zinc-950 dark:from-white dark:to-white'
                                      : 'bg-zinc-200 dark:bg-zinc-800'
                                  )} />
                                </div>
                              </div>

                              {/* Step 3: Ready */}
                              <div className="flex flex-col items-center flex-1">
                                <div className="relative">
                                  <div
                                    className={cn(
                                      'w-10 h-10 rounded-full flex items-center justify-center text-xs font-extrabold transition-all duration-300 border-2',
                                      step >= 3
                                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-black dark:border-white shadow-lg'
                                        : 'bg-zinc-100 text-zinc-300 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-700 dark:border-zinc-800'
                                    )}
                                  >
                                    {step >= 3 ? '✓' : '3'}
                                  </div>
                                  {step === 3 && (
                                    <div className="absolute inset-0 rounded-full bg-zinc-950 dark:bg-white animate-ping opacity-20" />
                                  )}
                                </div>
                                <span className={cn(
                                  'text-[9px] font-bold mt-2 text-center leading-tight',
                                  step >= 3 ? 'text-zinc-900 dark:text-zinc-50' : 'text-zinc-400 dark:text-zinc-600'
                                )}>
                                  Ready
                                </span>
                                {/* Connector Line */}
                                <div className="absolute top-5 left-[calc(62.5%+20px)] w-[calc(25%-40px)] h-0.5">
                                  <div className={cn(
                                    'h-full transition-all duration-500',
                                    step >= 4
                                      ? 'bg-gradient-to-r from-zinc-950 to-zinc-950 dark:from-white dark:to-white'
                                      : 'bg-zinc-200 dark:bg-zinc-800'
                                  )} />
                                </div>
                              </div>

                              {/* Step 4: Served */}
                              <div className="flex flex-col items-center flex-1">
                                <div className="relative">
                                  <div
                                    className={cn(
                                      'w-10 h-10 rounded-full flex items-center justify-center text-xs font-extrabold transition-all duration-300 border-2',
                                      step >= 4
                                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-black dark:border-white shadow-lg'
                                        : 'bg-zinc-100 text-zinc-300 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-700 dark:border-zinc-800'
                                    )}
                                  >
                                    {step >= 4 ? '✓' : '4'}
                                  </div>
                                  {step === 4 && (
                                    <div className="absolute inset-0 rounded-full bg-emerald-500 animate-ping opacity-20" />
                                  )}
                                </div>
                                <span className={cn(
                                  'text-[9px] font-bold mt-2 text-center leading-tight',
                                  step >= 4 ? 'text-zinc-900 dark:text-zinc-50' : 'text-zinc-400 dark:text-zinc-600'
                                )}>
                                  Served
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
