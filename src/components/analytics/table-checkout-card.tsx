'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { processPayment } from '@/actions/process-payment';
import { deleteActiveSession } from '@/actions/manage-tables';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CreditCard, Landmark, Check, Loader2, Utensils, X, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ReceiptModal } from '@/components/cashier/receipt-modal';

interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

interface TableOrder {
  id: string;
  order_number: string;
  status: string;
  subtotal: number;
  tax: number;
  total: number;
  items: OrderItem[];
}

interface ActiveSession {
  id: string;
  customer_name: string;
  total_amount: number;
  orders: TableOrder[];
}

interface TableDetails {
  id: string;
  table_number: number;
  capacity: number;
  status: string;
  active_session: ActiveSession | null;
}

interface Props {
  tableDetails: TableDetails;
}

const fmt = (n: number) => `₹${Number(n).toFixed(2)}`;

export function TableCheckoutCard({ tableDetails }: Props) {
  const router = useRouter();
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'UPI'>('CASH');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [, startTransition] = useTransition();

  const session = tableDetails.active_session;
  if (!session) return null;

  const orders = session.orders || [];
  const subtotal = orders.reduce((s, o) => s + Number(o.subtotal), 0);
  const tax      = orders.reduce((s, o) => s + Number(o.tax),      0);
  const total    = subtotal + tax;

  const handleCheckout = async () => {
    setLoading(true);
    setError(null);

    const res = await processPayment({
      sessionId: session.id,
      paymentMethod,
      amount: total,
    });

    if (res.error) {
      setError(res.error);
      setLoading(false);
    } else {
      setLoading(false);
      setShowReceipt(true);
    }
  };

  const handleReceiptClose = () => {
    setShowReceipt(false);
    startTransition(() => {
      router.replace('/dashboard/analytics');
      router.refresh();
    });
  };

  const handleDeleteBill = async () => {
    if (!confirm('⚠️ Are you sure you want to force-close this session? This will delete all orders and payments. This action cannot be undone.')) {
      return;
    }

    setLoading(true);
    setError(null);

    const res = await deleteActiveSession(tableDetails.id);
    if (res.error) {
      setError(res.error);
      setLoading(false);
    } else {
      startTransition(() => {
        router.replace('/dashboard/analytics');
        router.refresh();
      });
    }
  };

  return (
    <>
      <Card className="border border-rose-200 dark:border-rose-950 bg-rose-50/20 dark:bg-rose-950/10 rounded-3xl p-6 shadow-none animate-in fade-in slide-in-from-top-2 duration-200 relative overflow-hidden">
      {/* Close button */}
      <button 
        onClick={() => router.replace('/dashboard/analytics')}
        className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/50 dark:border-zinc-800 flex items-center justify-center text-zinc-500 hover:text-zinc-800 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-2.5 mb-5">
        <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/40 flex items-center justify-center text-rose-600">
          <Utensils className="w-4.5 h-4.5" />
        </div>
        <div>
          <h3 className="font-black text-sm text-zinc-900 dark:text-zinc-50">Checkout for Table T-{tableDetails.table_number}</h3>
          <p className="text-[10px] text-zinc-500 font-semibold uppercase mt-0.5">Active Guest: <span className="text-zinc-700 dark:text-zinc-300 font-black">{session.customer_name}</span></p>
        </div>
      </div>

      {error && (
        <div className="p-3 mb-4 rounded-xl bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs border border-red-100 dark:border-red-900/30">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Left: Orders List */}
        <div className="space-y-3">
          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Order Details</p>
          {orders.length === 0 ? (
            <p className="text-xs text-zinc-500 italic">No orders recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {orders.map((o) => (
                <div key={o.id} className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-xl p-3 space-y-2">
                  <div className="flex justify-between items-center text-[10px] text-zinc-400 font-bold border-b border-zinc-50 dark:border-zinc-800 pb-1.5">
                    <span>#{o.order_number}</span>
                    <span className="uppercase text-rose-500">{o.status}</span>
                  </div>
                  <div className="space-y-1">
                    {o.items.map((i) => (
                      <div key={i.id} className="flex justify-between items-center text-xs text-zinc-600 dark:text-zinc-400">
                        <span>{i.quantity}× {i.item_name}</span>
                        <span className="font-semibold">{fmt(i.total_price)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Bill Settlement & Method select */}
        <div className="space-y-4">
          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Settlement &amp; Payment</p>
          
          {/* Method buttons */}
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'CASH', label: 'Cash', icon: Landmark },
              { id: 'CARD', label: 'Card', icon: CreditCard },
              { id: 'UPI',  label: 'UPI',  icon: CreditCard },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setPaymentMethod(id)}
                className={cn(
                  "flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border text-[11px] font-bold transition-all",
                  paymentMethod === id
                    ? "bg-zinc-900 border-zinc-900 text-white shadow-sm dark:bg-zinc-100 dark:border-zinc-100 dark:text-zinc-900"
                    : "bg-white border-zinc-200/80 text-zinc-600 hover:bg-zinc-50 dark:bg-zinc-900 dark:border-zinc-850 dark:text-zinc-400"
                )}
              >
                <Icon className="w-4.5 h-4.5" />
                {label}
              </button>
            ))}
          </div>

          {/* Pricing summary */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-850 rounded-2xl p-4 space-y-2 text-xs font-semibold">
            <div className="flex justify-between text-zinc-500">
              <span>Subtotal</span><span className="text-zinc-700 dark:text-zinc-300">{fmt(subtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-500">
              <span>Tax</span><span className="text-zinc-700 dark:text-zinc-300">{fmt(tax)}</span>
            </div>
            <div className="flex justify-between text-sm font-black text-zinc-900 dark:text-zinc-50 border-t border-zinc-100 dark:border-zinc-800 pt-2">
              <span>Total Bill</span><span>{fmt(total)}</span>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              onClick={handleCheckout}
              disabled={loading || total <= 0}
              className="flex-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xl h-11 font-bold text-xs gap-1.5 shadow-none"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing Payment...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  Settle Bill &amp; Free Table
                </>
              )}
            </Button>
            <Button
              onClick={handleDeleteBill}
              disabled={loading}
              variant="outline"
              className="px-3.5 border-red-200 text-red-500 hover:bg-red-50 hover:text-red-600 dark:border-red-950 dark:hover:bg-red-950/20 rounded-xl h-11 font-bold text-xs shadow-none shrink-0"
              title="Delete active session and orders (Admin password required)"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </Card>

      {/* Receipt Modal */}
      <ReceiptModal
        isOpen={showReceipt}
        onClose={handleReceiptClose}
        restaurantName="RestoOS Restaurant"
        tableNumber={tableDetails.table_number}
        customerName={session.customer_name}
        paymentMethod={paymentMethod}
        items={orders.flatMap(o => o.items.map(i => ({
          name: i.item_name,
          quantity: i.quantity,
          price: i.unit_price,
        })))}
        subtotal={subtotal}
        tax={tax}
        total={total}
      />
    </>
  );
}
