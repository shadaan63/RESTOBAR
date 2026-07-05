'use client';

import { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PickerMonth {
  label: string; // e.g. "July 2026"
  value: string; // e.g. "2026-07"
}

interface DashboardMonthPickerProps {
  months: PickerMonth[];
  currentValue: string; // current month value e.g. "2026-07"
}

export function DashboardMonthPicker({ months, currentValue }: DashboardMonthPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selected, setSelected] = useState(currentValue);
  const ref = useRef<HTMLDivElement>(null);

  const selectedLabel =
    months.find((m) => m.value === selected)?.label ?? months[0]?.label ?? '';

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setIsOpen(false);
    }
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [isOpen]);

  // If there's only one month, render a plain non-interactive pill
  if (months.length <= 1) {
    return (
      <div className="hidden sm:flex items-center gap-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-600 dark:text-zinc-400 shadow-sm select-none">
        <Calendar className="w-4 h-4 text-indigo-500" />
        {selectedLabel}
      </div>
    );
  }

  return (
    <div ref={ref} className="hidden sm:block relative z-20">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex items-center gap-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-600 dark:text-zinc-400 shadow-sm hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors select-none"
      >
        <Calendar className="w-4 h-4 text-indigo-500" />
        {selectedLabel}
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 opacity-50 transition-transform duration-150',
            isOpen && 'rotate-180',
          )}
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-52 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden py-1">
          {months.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => {
                setSelected(m.value);
                setIsOpen(false);
              }}
              className={cn(
                'w-full text-left px-4 py-2.5 text-sm font-medium transition-colors',
                m.value === selected
                  ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
