'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import dynamic from 'next/dynamic';

const ReceiptModal = dynamic(() => import('@/components/cashier/receipt-modal').then((mod) => mod.ReceiptModal), {
  ssr: false,
});
import { processPayment } from '@/actions/process-payment';
import { deleteActiveSession } from '@/actions/manage-tables';
import { Coffee, CreditCard, Banknote, Landmark, DollarSign, AlertTriangle, Trash2 } from 'lucide-react';
import { logout } from '@/actions/logout';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

export interface ActiveSession {
  id: string;
  table_id: string;
  table_number: number;
  customer_name: string;
  customer_token: string;
  status: 'ACTIVE' | 'PAYMENT_PENDING' | 'COMPLETED';
  total_amount: number;
  created_at: string;
  orders: {
    id: string;
    order_number: string;
    total: number;
    status: string;
    order_items: {
      item_name: string;
      quantity: number;
      unit_price: number;
    }[];
  }[];
}

interface CashierDashboardProps {
  initialSessions: ActiveSession[];
  restaurantName: string;
  selectedTableId?: string;
}

export function CashierDashboard({ initialSessions, restaurantName, selectedTableId }: CashierDashboardProps) {
  const router = useRouter();
  const [sessions, setSessions] = useState<ActiveSession[]>(initialSessions);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(() => {
    if (selectedTableId) {
      const match = initialSessions.find((s) => s.table_id === selectedTableId);
      if (match) return match.id;
    }
    return initialSessions[0]?.id || null;
  });
  
  const [processing, setProcessing] = useState(false);
  const [soundEnabled] = useState(true);

  // Receipt Modal State
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptData, setReceiptData] = useState<{
    tableNumber: number;
    customerName: string;
    paymentMethod: string;
    items: { name: string; quantity: number; price: number }[];
    subtotal: number;
    tax: number;
    total: number;
  } | null>(null);

  // Play synthesized bill-requested chime
  const playAlert = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioContextClass();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch {
      // Ignored
    }
  }, [soundEnabled]);

  // Realtime subscription for sessions & billing modifications
  useEffect(() => {
    const supabase = createClient();
    const sessionChannel = supabase
      .channel('cashier-sessions')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions' },
        async (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const updatedSession = payload.new as { id: string; status: string };
            
            if (updatedSession.status === 'COMPLETED') {
              setSessions((prev) => prev.filter((s) => s.id !== updatedSession.id));
              if (selectedSessionId === updatedSession.id) {
                setSelectedSessionId(() => {
                  const remaining = sessions.filter((s) => s.id !== updatedSession.id);
                  return remaining[0]?.id || null;
                });
              }
              return;
            }

            const { data: detail } = await supabase
              .from('sessions')
              .select(`
                id,
                customer_name,
                customer_token,
                status,
                total_amount,
                created_at,
                table_id,
                restaurant_tables (
                  table_number
                ),
                orders (
                  id,
                  order_number,
                  total,
                  status,
                  order_items (
                    item_name,
                    quantity,
                    unit_price
                  )
                )
              `)
              .eq('id', updatedSession.id)
              .single();

            if (detail) {
              const typedDetail = detail as unknown as {
                id: string;
                customer_name: string;
                customer_token: string;
                status: string;
                total_amount: number;
                created_at: string;
                table_id: string;
                restaurant_tables: { table_number: number } | null;
                orders: {
                  id: string;
                  order_number: string;
                  total: number;
                  status: string;
                  order_items: {
                    item_name: string;
                    quantity: number;
                    unit_price: number;
                  }[];
                }[];
              };

              const mapped: ActiveSession = {
                id: typedDetail.id,
                table_id: typedDetail.table_id,
                table_number: typedDetail.restaurant_tables?.table_number || 0,
                customer_name: typedDetail.customer_name,
                customer_token: typedDetail.customer_token,
                status: typedDetail.status as ActiveSession['status'],
                total_amount: Number(typedDetail.total_amount),
                created_at: typedDetail.created_at,
                orders: (typedDetail.orders || []).map((o) => ({
                  id: o.id,
                  order_number: o.order_number,
                  total: Number(o.total),
                  status: o.status,
                  order_items: (o.order_items || []).map((i) => ({
                    item_name: i.item_name,
                    quantity: i.quantity,
                    unit_price: Number(i.unit_price),
                  })),
                })),
              };

              setSessions((prev) => {
                const idx = prev.findIndex((s) => s.id === mapped.id);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = mapped;
                  return next;
                }
                return [...prev, mapped];
              });

              if (!selectedSessionId) {
                setSelectedSessionId(mapped.id);
              }

              if (payload.eventType === 'UPDATE' && updatedSession.status === 'PAYMENT_PENDING') {
                playAlert();
              }
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sessionChannel);
    };
  }, [selectedSessionId, sessions, playAlert]);

  const currentSession = useMemo(() => {
    return sessions.find((s) => s.id === selectedSessionId) || null;
  }, [sessions, selectedSessionId]);

  const invoiceBreakdown = useMemo(() => {
    if (!currentSession) return null;

    const activeOrders = currentSession.orders.filter((o) => o.status !== 'CANCELLED');
    const itemsMap: Record<string, { name: string; quantity: number; price: number }> = {};

    activeOrders.forEach((o) => {
      o.order_items.forEach((item) => {
        const key = item.item_name;
        if (itemsMap[key]) {
          itemsMap[key].quantity += item.quantity;
        } else {
          itemsMap[key] = {
            name: item.item_name,
            quantity: item.quantity,
            price: item.unit_price,
          };
        }
      });
    });

    const items = Object.values(itemsMap);
    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const tax = Number((subtotal * 0.05).toFixed(2));
    const total = subtotal + tax;

    return { items, subtotal, tax, total };
  }, [currentSession]);

  const handleCheckout = async (method: 'CASH' | 'CARD' | 'UPI') => {
    if (!currentSession || !invoiceBreakdown) return;

    setProcessing(true);
    try {
      const res = await processPayment({
        sessionId: currentSession.id,
        paymentMethod: method,
        amount: invoiceBreakdown.total,
      });

      if (res.success) {
        setReceiptData({
          tableNumber: currentSession.table_number,
          customerName: currentSession.customer_name,
          paymentMethod: method,
          items: invoiceBreakdown.items,
          subtotal: invoiceBreakdown.subtotal,
          tax: invoiceBreakdown.tax,
          total: invoiceBreakdown.total,
        });
        setReceiptOpen(true);
      } else {
        alert(res.error || 'Failed to process payment.');
      }
    } catch {
      alert('An unexpected check out error occurred.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.push('/portal');
    router.refresh();
  };

  const handleDeleteBill = async (tableId: string, tableNumber: number, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent card selection
    
    if (!confirm(`⚠️ Delete bill for Table ${tableNumber}?\n\nThis will force-close the session and delete all orders and payments. This action cannot be undone.`)) {
      return;
    }

    setProcessing(true);
    try {
      const res = await deleteActiveSession(tableId);
      if (res.error) {
        alert(res.error);
      } else {
        // Remove from local state
        setSessions((prev) => prev.filter((s) => s.table_id !== tableId));
        if (selectedSessionId && sessions.find(s => s.id === selectedSessionId)?.table_id === tableId) {
          const remaining = sessions.filter(s => s.table_id !== tableId);
          setSelectedSessionId(remaining[0]?.id || null);
        }
      }
    } catch {
      alert('Failed to delete bill.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50 dark:bg-black font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200/50 dark:border-zinc-800/50 px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="bg-zinc-950 text-white dark:bg-white dark:text-black p-2 rounded-xl">
            <DollarSign className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-lg font-black text-zinc-900 dark:text-zinc-50 leading-none">
              Cashier Board
            </h1>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-semibold mt-1">
              Active billing & checkouts
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={handleSignOut}
            variant="outline"
            size="sm"
            className="rounded-full px-4 h-9 font-semibold text-xs border-zinc-200 dark:border-zinc-800"
          >
            Log Out
          </Button>
        </div>
      </header>

      {/* Main Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 max-w-[1800px] w-full mx-auto p-6 gap-6">
        {/* Left Side: Tables Grid */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">Active Seating & Sessions</h2>
          
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-24 gap-3 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl bg-white dark:bg-zinc-950 p-6 text-zinc-400">
              <Coffee className="w-12 h-12 stroke-[1.5]" />
              <p className="text-sm font-medium">No active dining tables at the moment.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {sessions.map((s) => {
                const isPending = s.status === 'PAYMENT_PENDING';
                const isSelected = s.id === selectedSessionId;
                
                return (
                  <Card
                    key={s.id}
                    onClick={() => setSelectedSessionId(s.id)}
                    className={cn(
                      'cursor-pointer rounded-2xl shadow-none transition-all duration-200 relative border overflow-hidden bg-white dark:bg-zinc-950 group',
                      isSelected 
                        ? 'border-zinc-950 dark:border-white ring-1 ring-zinc-950 dark:ring-white' 
                        : 'border-zinc-200/60 dark:border-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-800',
                      isPending && 'ring-1 ring-amber-500/50 dark:ring-amber-500/30 animate-pulse border-amber-500/30'
                    )}
                  >
                    <CardContent className="p-4 flex flex-col gap-3">
                      <div className="flex justify-between items-center w-full">
                        <span className="text-xl font-black text-zinc-900 dark:text-zinc-50 leading-none">
                          T-{s.table_number}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isPending && (
                            <Badge className="bg-amber-500 text-white font-extrabold text-[9px] px-1.5 h-4.5 rounded-full border-none shadow-none uppercase">
                              Bill Requested
                            </Badge>
                          )}
                          <button
                            onClick={(e) => handleDeleteBill(s.table_id, s.table_number, e)}
                            disabled={processing}
                            className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 text-red-500 disabled:opacity-50"
                            title="Delete Bill"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">{s.customer_name}</span>
                        <span className="text-xs font-semibold text-zinc-400 tabular-nums">
                          ₹{Math.round(s.total_amount)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Side: Billing Pane Detail */}
        <div className="h-full">
          {currentSession && invoiceBreakdown ? (
            <Card className="border border-zinc-200/60 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-3xl h-full flex flex-col overflow-hidden shadow-none">
              <CardHeader className="p-6 pb-4 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/10">
                <div className="flex justify-between items-start gap-4">
                  <div className="flex flex-col">
                    <CardTitle className="text-lg font-black text-zinc-900 dark:text-zinc-50 leading-none">
                      Table {currentSession.table_number}
                    </CardTitle>
                    <CardDescription className="text-zinc-400 text-xs font-semibold mt-1">
                      {currentSession.customer_name}
                    </CardDescription>
                  </div>
                  {currentSession.status === 'PAYMENT_PENDING' && (
                    <Badge className="bg-amber-500/10 text-amber-500 border border-amber-500/20 font-bold text-[10px] px-2 h-6 rounded-full shadow-none">
                      Bill Requested
                    </Badge>
                  )}
                </div>
              </CardHeader>

              {/* Items Breakdown list */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Bill Summary</div>
                <div className="space-y-3">
                  {invoiceBreakdown.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-start gap-4 text-sm border-b border-zinc-50 dark:border-zinc-900 pb-2">
                      <div className="flex flex-col">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-50">{item.name}</span>
                        <span className="text-xs text-zinc-400 mt-0.5">
                          {item.quantity} x ₹{item.price}
                        </span>
                      </div>
                      <span className="font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                        ₹{(item.quantity * item.price).toFixed(0)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals & Actions */}
              <div className="p-6 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/80 dark:bg-zinc-900/10 space-y-4">
                <div className="space-y-2 text-xs text-zinc-500">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="tabular-nums font-semibold text-zinc-800 dark:text-zinc-200">₹{invoiceBreakdown.subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>GST (5%)</span>
                    <span className="tabular-nums font-semibold text-zinc-800 dark:text-zinc-200">₹{invoiceBreakdown.tax.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-zinc-900 dark:text-zinc-50 pt-2 border-t border-zinc-200/50 dark:border-zinc-800/50">
                    <span>Total Amount</span>
                    <span className="tabular-nums">₹{invoiceBreakdown.total.toFixed(2)}</span>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="text-xs text-zinc-400 font-bold uppercase tracking-wider mb-2">Record Checkout Payment</div>
                  
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      onClick={() => handleCheckout('UPI')}
                      disabled={processing}
                      variant="outline"
                      className="rounded-xl h-11 border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center p-1 hover:scale-[1.02] active:scale-[0.98] transition-transform"
                    >
                      <Landmark className="w-4 h-4 text-blue-500" />
                      <span className="text-[10px] font-bold mt-1">UPI</span>
                    </Button>
                    <Button
                      onClick={() => handleCheckout('CARD')}
                      disabled={processing}
                      variant="outline"
                      className="rounded-xl h-11 border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center p-1 hover:scale-[1.02] active:scale-[0.98] transition-transform"
                    >
                      <CreditCard className="w-4 h-4 text-purple-500" />
                      <span className="text-[10px] font-bold mt-1">Card</span>
                    </Button>
                    <Button
                      onClick={() => handleCheckout('CASH')}
                      disabled={processing}
                      variant="outline"
                      className="rounded-xl h-11 border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center p-1 hover:scale-[1.02] active:scale-[0.98] transition-transform"
                    >
                      <Banknote className="w-4 h-4 text-emerald-500" />
                      <span className="text-[10px] font-bold mt-1">Cash</span>
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="border border-zinc-200/60 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-3xl h-full flex flex-col items-center justify-center text-center p-6 text-zinc-400 shadow-none">
              <AlertTriangle className="w-8 h-8 text-zinc-300 mb-2" />
              <p className="text-sm font-medium">Select an active table session to review bill details.</p>
            </Card>
          )}
        </div>
      </div>

      {/* Invoice Receipt Modal dialog */}
      {receiptData && (
        <ReceiptModal
          isOpen={receiptOpen}
          onClose={() => {
            setReceiptOpen(false);
            setReceiptData(null);
          }}
          restaurantName={restaurantName}
          tableNumber={receiptData.tableNumber}
          customerName={receiptData.customerName}
          paymentMethod={receiptData.paymentMethod}
          items={receiptData.items}
          subtotal={receiptData.subtotal}
          tax={receiptData.tax}
          total={receiptData.total}
        />
      )}
    </div>
  );
}
