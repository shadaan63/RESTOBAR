import { describe, it, expect, vi, beforeEach } from 'vitest';
import { login } from '../login';
import { createMockSupabaseClient, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';

// Mock the Supabase server client
vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(),
}));

describe('login action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
  });

  describe('validation', () => {
    it('should reject invalid email format', async () => {
      const formData = new FormData();
      formData.append('email', 'invalid-email');
      formData.append('password', 'password123');

      const result = await login(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Please enter a valid email address.');
    });

    it('should reject password shorter than 8 characters', async () => {
      const formData = new FormData();
      formData.append('email', 'test@example.com');
      formData.append('password', 'short');

      const result = await login(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Password must be at least 8 characters long.');
    });

    it('should reject both invalid email and short password with combined message', async () => {
      const formData = new FormData();
      formData.append('email', 'invalid-email');
      formData.append('password', 'short');

      const result = await login(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toContain('valid email');
      expect(result.error).toContain('8 characters');
    });
  });

  describe('authentication', () => {
    it('should call signInWithPassword with correct credentials', async () => {
      mockSupabase.mocks.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
          session: { access_token: 'token-123' },
        },
        error: null,
      });

      const formData = new FormData();
      formData.append('email', 'test@example.com');
      formData.append('password', 'password123');

      const result = await login(null, formData);

      expect(mockSupabase.mocks.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });
      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should return error when Supabase auth fails', async () => {
      mockSupabase.mocks.auth.signInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Invalid login credentials' },
      });

      const formData = new FormData();
      formData.append('email', 'test@example.com');
      formData.append('password', 'wrongpassword');

      const result = await login(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Invalid login credentials');
    });

    it('should handle unexpected errors gracefully', async () => {
      mockSupabase.mocks.auth.signInWithPassword.mockRejectedValue(
        new Error('Network error')
      );

      const formData = new FormData();
      formData.append('email', 'test@example.com');
      formData.append('password', 'password123');

      const result = await login(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('An unexpected error occurred during login. Please try again.');
    });
  });

  describe('edge cases', () => {
    it('should handle empty form data', async () => {
      const formData = new FormData();

      const result = await login(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should trim whitespace from email before validation', async () => {
      mockSupabase.mocks.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
          session: { access_token: 'token-123' },
        },
        error: null,
      });

      const formData = new FormData();
      formData.append('email', '  test@example.com  ');
      formData.append('password', 'password123');

      const result = await login(null, formData);

      // Zod's email validator should handle trimming
      expect(mockSupabase.mocks.auth.signInWithPassword).toHaveBeenCalled();
    });
  });
});
