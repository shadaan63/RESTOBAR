'use client';

import { useState } from 'react';
import { TrendingUp, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog';

export interface PastMonthRevenue {
  month: string;
  total: number;
}

interface RevenueStatCardProps {
  revenueThisMonth: number;
  pastMonthRevenues: PastMonthRevenue[];
  currencySymbol?: string;
  revenueDelta: number;
  revenueGrowthPct: number | null;
  prevMonthLabel: string;
}

export function RevenueStatCard({
  revenueThisMonth,
  pastMonthRevenues,
  currencySymbol = '₹',
  revenueDelta,
  revenueGrowthPct,
  prevMonthLabel,
}: RevenueStatCardProps) {
  const [open, setOpen] = useState(false);
  const isFirstMonth = pastMonthRevenues.length === 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* ── Trigger: the stat card itself ── */}
      <DialogTrigger
        render={
          <button
            type="button"
            className={cn(
              'w-full text-left bg-white dark:bg-zinc-900',
              'rounded-2xl border border-zinc-200/70 dark:border-zinc-800 p-5 shadow-sm',
              'cursor-pointer hover:shadow-md hover:border-zinc-300 dark:hover:border-zinc-700',
              'hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-200',
            )}
          >
            {/* Header row */}
            <div className="flex items-center justify-between mb-3">
              <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold uppercase tracking-wide">
                Total Revenue
              </span>
              <div className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 p-2 rounded-xl">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>

            {/* Amount */}
            <div className="text-2xl font-black text-zinc-900 dark:text-zinc-50 tabular-nums mb-2 leading-tight">
              {currencySymbol}
              {revenueThisMonth.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </div>

            {/* First-month encouragement vs. delta comparison */}
            {isFirstMonth ? (
              <p className="text-zinc-400 dark:text-zinc-600 text-[11px] leading-relaxed">
                Keep it up — this is your first month! 🎉
              </p>
            ) : (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  {revenueDelta !== 0 && (
                    <span className="text-zinc-600 dark:text-zinc-400 text-xs flex items-center gap-1">
                      <span className="text-amber-500">◆</span>
                      {revenueDelta > 0 ? '+' : ''}
                      {currencySymbol}
                      {Math.abs(revenueDelta).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </span>
                  )}
                  {revenueGrowthPct !== null && (
                    <span
                      className={cn(
                        'text-[11px] font-bold px-2 py-0.5 rounded-full',
                        revenueGrowthPct >= 0
                          ? 'bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400'
                          : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400',
                      )}
                    >
                      {revenueGrowthPct >= 0 ? '+' : ''}
                      {revenueGrowthPct}%
                    </span>
                  )}
                </div>
                {revenueDelta !== 0 && (
                  <p className="text-zinc-400 dark:text-zinc-600 text-[11px] mt-1">
                    vs {prevMonthLabel}
                  </p>
                )}
              </>
            )}
          </button>
        }
      />

      {/* ── Dialog: past monthly revenue ── */}
      <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden border-0 shadow-2xl">
        <div className="p-6 bg-white dark:bg-zinc-950">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-zinc-900 dark:text-zinc-50 tracking-tight flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-indigo-500" />
              Past Revenue Logs
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              Monthly breakdown since launch.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5">
            {pastMonthRevenues.length > 0 ? (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 scrollbar-thin">
                {pastMonthRevenues.map((rev, i) => (
                  <div
                    key={i}
                    className="flex justify-between items-center p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800/70"
                  >
                    <span className="font-bold text-zinc-700 dark:text-zinc-300 text-sm">
                      {rev.month}
                    </span>
                    <span className="font-black text-zinc-900 dark:text-zinc-50 text-base tabular-nums">
                      {currencySymbol}
                      {rev.total.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              /* Empty / first-month state */
              <div className="flex flex-col items-center justify-center py-10 text-center gap-5">
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <div className="absolute inset-0 bg-indigo-500/10 rounded-full animate-pulse" />
                  <div className="relative w-14 h-14 bg-gradient-to-tr from-indigo-500 to-purple-600 rounded-full flex items-center justify-center shadow-lg">
                    <Sparkles className="w-7 h-7 text-white" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
                    Keep it up!
                  </h3>
                  <p className="text-zinc-400 dark:text-zinc-500 text-xs max-w-[220px] leading-relaxed">
                    This is your first operational month. Revenue history will build up here as
                    the seasons roll in.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
