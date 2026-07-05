'use client';

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Users, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TableStatus = 'FREE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE';

export interface RestaurantTable {
  id: string;
  tableNumber: number;
  capacity: number;
  status: TableStatus;
  notes?: string;
  activeSession?: {
    customerName: string;
    startedAt: string; // ISO string
  };
}

interface TableCardProps {
  table: RestaurantTable;
  onClick?: () => void;
  className?: string;
}

export function TableCard({ table, onClick, className }: TableCardProps) {
  const { tableNumber, capacity, status, activeSession } = table;

  const statusStyles: Record<TableStatus, { text: string; bg: string; border: string; label: string }> = {
    FREE: {
      text: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-50 dark:bg-blue-950/25',
      border: 'border-blue-100 dark:border-blue-900/50',
      label: 'Free',
    },
    OCCUPIED: {
      text: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-50 dark:bg-orange-950/25',
      border: 'border-orange-100 dark:border-orange-900/50',
      label: 'Occupied',
    },
    RESERVED: {
      text: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-50 dark:bg-purple-950/25',
      border: 'border-purple-100 dark:border-purple-900/50',
      label: 'Reserved',
    },
    MAINTENANCE: {
      text: 'text-zinc-500 dark:text-zinc-400',
      bg: 'bg-zinc-100 dark:bg-zinc-900/50',
      border: 'border-zinc-200 dark:border-zinc-800/80',
      label: 'Maintenance',
    },
  };

  const style = statusStyles[status];

  // Calculate elapsed dining time in minutes
  const getElapsedMinutes = (startedAtStr: string) => {
    try {
      const startedAt = new Date(startedAtStr);
      const diffMs = new Date().getTime() - startedAt.getTime();
      return Math.max(0, Math.floor(diffMs / 60000));
    } catch {
      return 0;
    }
  };

  const elapsedMins = activeSession ? getElapsedMinutes(activeSession.startedAt) : 0;

  return (
    <Card
      onClick={status !== 'MAINTENANCE' ? onClick : undefined}
      className={cn(
        'overflow-hidden border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl shadow-xs transition-all duration-200 bg-white dark:bg-zinc-950',
        status !== 'MAINTENANCE' && onClick
          ? 'cursor-pointer hover:shadow-md hover:scale-[1.01] active:scale-[0.99]'
          : 'opacity-80',
        activeSession && 'ring-1 ring-orange-500/20 dark:ring-orange-500/10',
        className
      )}
    >
      <CardContent className="p-4 flex flex-col gap-4">
        {/* Header Row */}
        <div className="flex justify-between items-center w-full">
          <span className="text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
            T-{tableNumber}
          </span>
          <Badge
            className={cn(
              'border font-semibold text-xs px-2.5 h-6 rounded-full shadow-none',
              style.bg,
              style.text,
              style.border
            )}
          >
            {style.label}
          </Badge>
        </div>

        {/* Info Rows */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400 text-xs">
            <Users className="w-4 h-4 shrink-0 text-zinc-400" />
            <span>Seats: {capacity} guests</span>
          </div>

          {activeSession && (
            <div className="flex flex-col gap-1 border-t border-zinc-100 dark:border-zinc-900 pt-3 mt-1">
              <span className="text-zinc-900 dark:text-zinc-100 font-semibold text-xs truncate">
                {activeSession.customerName}
              </span>
              <div className="flex items-center gap-1.5 text-zinc-400 dark:text-zinc-500 text-[10px]">
                <Clock className="w-3.5 h-3.5 text-zinc-400" />
                <span>Elapsed: {elapsedMins}m</span>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
