import React from 'react';
import { Coffee, QrCode } from 'lucide-react';

export default function CustomerHomePage() {
  return <QRWelcomeScreen />;
}

function QRWelcomeScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-black p-6 font-sans text-center">
      <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800/80 rounded-3xl p-8 shadow-xs flex flex-col items-center gap-6">
        <div className="bg-zinc-950 text-white dark:bg-white dark:text-black p-3.5 rounded-2xl shadow-sm">
          <Coffee className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-black text-zinc-900 dark:text-zinc-50">Welcome to RestoOS</h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm max-w-xs leading-relaxed">
            To start your dining session and browse the menu, please scan the QR code located on your table.
          </p>
        </div>
        <div className="w-full border border-dashed border-zinc-200 dark:border-zinc-800 p-6 rounded-2xl bg-zinc-50/50 dark:bg-zinc-900/10 flex flex-col items-center gap-3">
          <QrCode className="w-12 h-12 text-zinc-400 dark:text-zinc-500" />
          <span className="text-xs text-zinc-400 font-semibold uppercase tracking-wider">Scan Physical Table QR</span>
        </div>
      </div>
    </div>
  );
}
