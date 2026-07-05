'use client';

import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Landmark, TrendingUp, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription
} from '@/components/ui/dialog';

interface PastRevenue {
  month: string;
  total: number;
}

interface RevenueCardProps {
  revenueThisMonth: number;
  pastRevenues: PastRevenue[];
}

export function RevenueCard({ revenueThisMonth, pastRevenues }: RevenueCardProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <style>{`
        @keyframes floatLogo {
          0% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-8px) scale(1.05); }
          100% { transform: translateY(0px) scale(1); }
        }
        @keyframes pulseRing {
          0% { transform: scale(0.95); opacity: 0.5; }
          50% { transform: scale(1.1); opacity: 0.8; }
          100% { transform: scale(0.95); opacity: 0.5; }
        }
        .animate-float {
          animation: floatLogo 3s ease-in-out infinite;
        }
        .animate-pulse-ring {
          animation: pulseRing 2.5s ease-in-out infinite;
        }
      `}</style>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogTrigger
          render={
            <button
              type="button"
              className="w-full text-left border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 shadow-none rounded-2xl cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-950 hover:shadow-md transition-all active:scale-[0.99] p-5 flex items-center justify-between"
            >
              <div className="flex flex-col">
                <span className="text-zinc-500 dark:text-zinc-400 text-xs font-semibold">Total Revenue This Month</span>
                <span className="text-2xl font-black text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
                  ₹{revenueThisMonth.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400 p-2.5 rounded-xl">
                <Landmark className="w-5 h-5" />
              </div>
            </button>
          }
        />

        <DialogContent className="max-w-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-zinc-900 dark:text-zinc-50 tracking-tight flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-indigo-500" />
              Past Revenue Logs
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              Overview of monthly revenue sales statements.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            {pastRevenues.length > 0 ? (
              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {pastRevenues.map((rev, index) => (
                  <div
                    key={index}
                    className="flex justify-between items-center p-3.5 rounded-2xl bg-zinc-550/5 border border-zinc-100 dark:border-zinc-900/60"
                  >
                    <span className="font-bold text-zinc-700 dark:text-zinc-350 text-sm">
                      {rev.month}
                    </span>
                    <span className="font-black text-zinc-900 dark:text-zinc-50 text-base">
                      ₹{rev.total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center space-y-5">
                {/* Custom animated logo */}
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <div className="absolute inset-0 bg-indigo-500/10 dark:bg-indigo-500/5 rounded-full animate-pulse-ring" />
                  <div className="relative w-14 h-14 bg-gradient-to-tr from-indigo-500 to-purple-600 rounded-full flex items-center justify-center shadow-lg animate-float">
                    <Sparkles className="w-7 h-7 text-white" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
                    Keep it up!
                  </h3>
                  <p className="text-zinc-400 dark:text-zinc-500 text-xs max-w-[240px] leading-relaxed">
                    This is your first operational month. Sales metrics will populate here as the seasons roll in.
                  </p>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
