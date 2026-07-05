'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { Minus, Plus } from 'lucide-react';

interface QuantitySelectorProps {
  quantity: number;
  onIncrement: () => void;
  onDecrement: () => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}

export function QuantitySelector({
  quantity,
  onIncrement,
  onDecrement,
  min = 0,
  max,
  disabled = false,
}: QuantitySelectorProps) {
  const isMinDisabled = disabled || quantity <= min;
  const isMaxDisabled = disabled || (max !== undefined && quantity >= max);

  return (
    <div className="flex items-center gap-2.5 bg-zinc-100 dark:bg-zinc-950 p-1 rounded-full border border-zinc-200/50 dark:border-zinc-800/50">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onDecrement}
        disabled={isMinDisabled}
        className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-zinc-900 disabled:opacity-50 transition-colors"
        aria-label="Decrease quantity"
      >
        <Minus className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" />
      </Button>
      <span className="w-6 text-center text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
        {quantity}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onIncrement}
        disabled={isMaxDisabled}
        className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-zinc-900 disabled:opacity-50 transition-colors"
        aria-label="Increase quantity"
      >
        <Plus className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" />
      </Button>
    </div>
  );
}
