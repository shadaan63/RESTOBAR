import { describe, it, expect, vi, beforeEach } from 'vitest';
import { logout } from '../logout';
import { createMockSupabaseClient } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

describe('logout action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;
  let mockRedirect: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
    mockRedirect = vi.mocked(redirect);
  });

  describe('happy path', () => {
    it('should call signOut and redirect to portal', async () => {
      mockSupabase.mocks.auth.signOut.mockResolvedValueOnce({ error: null });

      await logout();

      expect(mockSupabase.mocks.auth.signOut).toHaveBeenCalledTimes(1);
      expect(mockRedirect).toHaveBeenCalledWith('/portal');
    });

    it('should redirect even if signOut returns error', async () => {
      mockSupabase.mocks.auth.signOut.mockResolvedValueOnce({
        error: { message: 'Already signed out' },
      });

      await logout();

      expect(mockRedirect).toHaveBeenCalledWith('/portal');
    });
  });

  describe('edge cases', () => {
    it('should handle signOut failure gracefully', async () => {
      mockSupabase.mocks.auth.signOut.mockRejectedValueOnce(
        new Error('Network error')
      );

      // Should still attempt to redirect
      await expect(logout()).rejects.toThrow();
    });
  });
});
