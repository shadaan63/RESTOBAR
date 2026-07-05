'use client';

import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Printer, Check, Coffee } from 'lucide-react';

interface ReceiptItem {
  name: string;
  quantity: number;
  price: number;
}

interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  restaurantName: string;
  tableNumber: number;
  customerName: string;
  paymentMethod: string;
  items: ReceiptItem[];
  subtotal: number;
  tax: number;
  total: number;
}

export function ReceiptModal({
  isOpen,
  onClose,
  restaurantName,
  tableNumber,
  customerName,
  paymentMethod,
  items,
  subtotal,
  tax,
  total,
}: ReceiptModalProps) {

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-white dark:bg-zinc-950 p-0 rounded-2xl font-sans border border-zinc-200 dark:border-zinc-800 max-h-[90vh] flex flex-col">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-zinc-100 dark:border-zinc-900 flex flex-col items-center text-center shrink-0">
          <div className="bg-emerald-500 text-white p-2 rounded-full mb-3 shadow-sm">
            <Check className="w-5 h-5" />
          </div>
          <DialogTitle className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
            Payment Completed
          </DialogTitle>
          <DialogDescription className="text-zinc-500 dark:text-zinc-400 text-xs">
            Payment has been successfully processed and recorded.
          </DialogDescription>
        </DialogHeader>

        {/* Printable Receipt Wrapper - Scrollable */}
        <div className="overflow-y-auto flex-1 px-6">
          <div id="printable-receipt" className="py-6 space-y-5 text-zinc-800 dark:text-zinc-200">
            <style>{`
              @media print {
                body * {
                  visibility: hidden;
                }
                #printable-receipt, #printable-receipt * {
                  visibility: visible;
                }
                #printable-receipt {
                  position: absolute;
                  left: 0;
                  top: 0;
                  width: 100%;
                  margin: 0;
                  padding: 30px;
                  color: black !important;
                  background: white !important;
                }
              }
            `}</style>

            {/* Receipt Header */}
            <div className="text-center space-y-1">
              <div className="flex justify-center items-center gap-1.5 text-black dark:text-white font-extrabold text-sm">
                <Coffee className="w-4 h-4" />
                <span>{restaurantName}</span>
              </div>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">
                TAX INVOICE / RECEIPT
              </p>
            </div>

            {/* Session Meta info */}
            <div className="space-y-1 text-xs border-y border-dashed border-zinc-200 dark:border-zinc-800 py-3">
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400 font-medium">Table Number:</span>
                <span className="font-bold text-zinc-900 dark:text-zinc-50">Table {tableNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400 font-medium">Customer:</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-50">{customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400 font-medium">Date:</span>
                <span className="text-zinc-800 dark:text-zinc-200">
                  {new Date().toLocaleDateString()} {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400 font-medium">Payment Mode:</span>
                <span className="font-bold text-zinc-900 dark:text-zinc-50 uppercase">{paymentMethod}</span>
              </div>
            </div>

            {/* Items breakdown list */}
            <div className="space-y-2.5">
              <div className="flex justify-between text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                <span>Item / Qty</span>
                <span>Total</span>
              </div>
              <div className="space-y-2 border-b border-dashed border-zinc-200 dark:border-zinc-800 pb-3">
                {items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-xs">
                    <div className="flex flex-col">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-50">{item.name}</span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                        {item.quantity} x ₹{item.price}
                      </span>
                    </div>
                    <span className="font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                      ₹{(item.quantity * item.price).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Calculations totals */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">Subtotal</span>
                <span className="font-medium text-zinc-800 dark:text-zinc-200 tabular-nums">₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">GST (5%)</span>
                <span className="font-medium text-zinc-800 dark:text-zinc-200 tabular-nums">₹{tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-zinc-900 dark:text-zinc-50 pt-2 border-t border-zinc-200/50 dark:border-zinc-800/50">
                <span>Grand Total</span>
                <span className="tabular-nums">₹{total.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Panel Buttons - Sticky Footer */}
        <div className="px-6 pb-6 pt-4 border-t border-zinc-100 dark:border-zinc-900 flex gap-2 w-full shrink-0 bg-white dark:bg-zinc-950">
          <Button
            onClick={handlePrint}
            className="flex-1 rounded-xl h-11 font-bold gap-2 shadow-xs hover:scale-[1.01] active:scale-[0.99] transition-transform text-xs"
          >
            <Printer className="w-4 h-4" />
            Print Receipt
          </Button>
          <Button
            variant="outline"
            onClick={onClose}
            className="rounded-xl h-11 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs shrink-0 px-4"
          >
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
