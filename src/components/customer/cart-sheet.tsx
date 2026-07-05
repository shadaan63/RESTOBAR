'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCartStore } from '@/stores/useCartStore';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { QuantitySelector } from '@/components/ui/quantity-selector';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { ShoppingBag, Trash2, ArrowRight, Loader2, AlertCircle } from 'lucide-react';
import { placeOrder } from '@/actions/place-order';

interface CartSheetProps {
  trigger?: React.ReactElement;
  tableToken?: string;
}

export function CartSheet({ trigger, tableToken }: CartSheetProps) {
  const router = useRouter();
  const { items, updateQuantity, removeItem, clearCart } = useCartStore();
  
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const tax = Number((subtotal * 0.05).toFixed(2)); // 5% GST
  const total = subtotal + tax;

  const handlePlaceOrder = async () => {
    setError(null);
    setLoading(true);

    if (items.length === 0) {
      setError('Your cart is empty.');
      setLoading(false);
      return;
    }

    try {
      const dbItems = items.map((item) => ({
        menu_item_id: item.id,
        item_name: item.name,
        quantity: item.quantity,
        unit_price: item.price,
      }));

      const result = await placeOrder({
        items: dbItems,
        notes,
        subtotal,
        tax,
        total,
      });

      if (result.error) {
        setError(result.error);
        setLoading(false);
      } else {
        clearCart();
        setOpen(false);
        setNotes('');
        
        // Find table token to redirect to scoped tracking page
        const token = tableToken || (typeof window !== 'undefined' ? localStorage.getItem('resto_table_token') : '') || '';
        if (token) {
          router.push(`/session/${token}/track`);
        } else {
          router.push('/track');
        }
      }
    } catch {
      setError('Failed to place order. Please try again.');
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          trigger || (
            <Button className="rounded-full shadow-lg gap-2">
              <ShoppingBag className="w-4 h-4" />
              Cart ({items.length})
            </Button>
          )
        }
      />
      
      <SheetContent className="flex flex-col h-full w-full sm:max-w-md p-0 bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-zinc-800 font-sans">
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-900">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2 text-zinc-900 dark:text-zinc-50 font-bold text-lg">
              <ShoppingBag className="w-5 h-5 text-zinc-800 dark:text-zinc-200" />
              Your Order Cart
            </SheetTitle>
            <SheetDescription className="text-zinc-500 dark:text-zinc-400 text-xs">
              Review your items and add special instructions before placing your order.
            </SheetDescription>
          </SheetHeader>
        </div>

        {error && (
          <div className="mx-6 mt-4 flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs border border-red-200/40 dark:border-red-950/40">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-3">
            <div className="text-zinc-300 dark:text-zinc-700 bg-zinc-50 dark:bg-zinc-900 p-4 rounded-full">
              <ShoppingBag className="w-10 h-10" />
            </div>
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-50 text-sm">Your cart is empty</h3>
            <p className="text-zinc-500 dark:text-zinc-400 text-xs max-w-[200px]">Go back and select some delicious meals to get started.</p>
          </div>
        ) : (
          <>
            {/* Items List */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {items.map((item) => (
                <div key={item.id} className="flex gap-4 p-3 rounded-xl border border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/10">
                  <div className="flex-1 flex flex-col gap-1">
                    <span className="font-bold text-zinc-900 dark:text-zinc-50 text-sm">{item.name}</span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      ₹{item.price} each
                    </span>
                    <div className="mt-2 flex items-center justify-between">
                      <QuantitySelector
                        quantity={item.quantity}
                        onIncrement={() => updateQuantity(item.id, item.quantity + 1)}
                        onDecrement={() => updateQuantity(item.id, item.quantity - 1)}
                        min={0}
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="text-zinc-400 hover:text-red-500 dark:text-zinc-600 dark:hover:text-red-400 p-1.5 transition-colors"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {/* Special Instructions */}
              <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-900">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Special Instructions</span>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="E.g., No onions, extra spicy, allergies details..."
                  className="min-h-[80px] rounded-xl border-zinc-200 dark:border-zinc-800 text-xs focus-visible:ring-1 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-50 resize-none"
                />
              </div>
            </div>

            {/* Bill Summary and Submit */}
            <div className="p-6 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/80 dark:bg-zinc-900/20">
              <div className="space-y-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>GST (5%)</span>
                  <span>₹{tax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-zinc-900 dark:text-zinc-50 pt-2 border-t border-zinc-200/50 dark:border-zinc-800/50">
                  <span>Total</span>
                  <span>₹{total.toFixed(2)}</span>
                </div>
              </div>

              <Button
                onClick={handlePlaceOrder}
                disabled={loading}
                className="w-full rounded-full h-12 font-bold shadow-md mt-6 gap-2 hover:scale-[1.01] active:scale-[0.99] transition-transform"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending to Kitchen...
                  </>
                ) : (
                  <>
                    Place Order
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
