'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { login, type LoginState } from '@/actions/login';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Coffee,
  Loader2,
  AlertCircle,
  ChevronDown,
  Check,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface RoleOption {
  label: string;
  email: string;
}

const ROLES: RoleOption[] = [
  { label: 'Administrator', email: 'admin@spiceandstone.com' },
  { label: 'Waiter', email: 'waiter@spiceandstone.com' },
  { label: 'Kitchen', email: 'chef1@spiceandstone.com' },
  { label: 'Cashier', email: 'cashier@spiceandstone.com' },
];

export default function LoginPage() {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<LoginState | null, FormData>(login, null);

  const [selectedRole, setSelectedRole] = useState<RoleOption | null>(null);
  const [email, setEmail] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    if (state?.success) {
      router.push('/dashboard');
      router.refresh();
    }
  }, [state, router]);

  const handleRoleSelect = (role: RoleOption) => {
    setSelectedRole(role);
    setEmail(role.email);
    setDropdownOpen(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-black p-6 font-sans">
      <Card className="w-full max-w-md border border-zinc-200/80 dark:border-zinc-800/80 shadow-sm rounded-2xl">
        <CardHeader className="space-y-3 flex flex-col items-center text-center">
          <div className="bg-zinc-950 text-white dark:bg-white dark:text-black p-2.5 rounded-xl shadow-sm mb-2">
            <Coffee className="w-6 h-6" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Staff Portal Login
          </CardTitle>
          <CardDescription className="text-zinc-500 dark:text-zinc-400 text-sm">
            Select your role to sign in to your dashboard.
          </CardDescription>
        </CardHeader>

        <form action={formAction}>
          <CardContent className="space-y-4">
            {state?.error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs border border-red-200/40 dark:border-red-950/40">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{state.error}</span>
              </div>
            )}

            {/* Role Selector Dropdown */}
            <div className="space-y-2">
              <Label className="text-zinc-700 dark:text-zinc-300 text-sm">Role</Label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDropdownOpen((v) => !v)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 h-10 rounded-xl border text-sm transition-all',
                    'bg-white dark:bg-zinc-950 text-left text-zinc-900 dark:text-zinc-50',
                    dropdownOpen
                      ? 'border-zinc-950 dark:border-zinc-50 ring-1 ring-zinc-950 dark:ring-zinc-50'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  )}
                >
                  <span>{selectedRole ? selectedRole.label : 'Select role...'}</span>
                  <ChevronDown className={cn('w-4 h-4 text-zinc-400 transition-transform duration-200 shrink-0', dropdownOpen && 'rotate-180')} />
                </button>

                {dropdownOpen && (
                  <div className="absolute z-50 top-[calc(100%+6px)] left-0 right-0 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg overflow-hidden">
                    {ROLES.map((role) => {
                      const isSelected = selectedRole?.email === role.email;
                      return (
                        <button
                          key={role.email}
                          type="button"
                          onClick={() => handleRoleSelect(role)}
                          className={cn(
                            'w-full flex items-center justify-between px-4 py-2.5 text-sm text-left transition-colors',
                            'hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-900 dark:text-zinc-50',
                            isSelected && 'bg-zinc-50 dark:bg-zinc-900 font-medium'
                          )}
                        >
                          <span>{role.label}</span>
                          {isSelected && <Check className="w-4 h-4 text-zinc-900 dark:text-zinc-50 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Email — auto-filled from role selection */}
            <div className="space-y-2">
              <Label htmlFor="email" className="text-zinc-700 dark:text-zinc-300 text-sm">Email Address</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="Select a role above to auto-fill"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-xl border-zinc-200 dark:border-zinc-800 focus-visible:ring-1 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-50"
              />
            </div>

            {/* Password */}
            <div className="space-y-2">
              <Label htmlFor="password" className="text-zinc-700 dark:text-zinc-300 text-sm">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                required
                minLength={8}
                className="rounded-xl border-zinc-200 dark:border-zinc-800 focus-visible:ring-1 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-50"
              />
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-4 mt-2">
            <Button
              type="submit"
              disabled={isPending || !selectedRole}
              className="w-full rounded-full h-11 font-medium shadow-sm hover:scale-[1.01] active:scale-[0.99] transition-transform disabled:opacity-50"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Verifying...
                </>
              ) : (
                `Sign In`
              )}
            </Button>

            <div className="text-center">
              <a
                href="#"
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50 transition-colors"
                onClick={(e) => {
                  e.preventDefault();
                  alert('Please contact your administrator to reset your password.');
                }}
              >
                Forgot your password?
              </a>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
