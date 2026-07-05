import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSession } from '../create-session';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';

// Mock dependencies
vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

describe('createSession action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;
  let mockCookies: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();

    mockCookies = {
      get: vi.fn(),
      set: vi.fn(),
      getAll: vi.fn().mockReturnValue([]),
    };

    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
    vi.mocked(cookies).mockResolvedValue(mockCookies as any);
  });

  describe('validation', () => {
    it('should reject empty customer name', async () => {
      const formData = new FormData();
      formData.append('customerName', '');
      formData.append('tableToken', 'valid-token-123');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toContain('at least 2 characters');
    });

    it('should reject customer name shorter than 2 characters', async () => {
      const formData = new FormData();
      formData.append('customerName', 'A');
      formData.append('tableToken', 'valid-token-123');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toContain('at least 2 characters');
    });

    it('should reject customer name longer than 30 characters', async () => {
      const formData = new FormData();
      formData.append('customerName', 'A'.repeat(31));
      formData.append('tableToken', 'valid-token-123');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toContain('must not exceed 30 characters');
    });

    it('should reject missing table token', async () => {
      const formData = new FormData();
      formData.append('customerName', 'John Doe');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toContain('Table token is required');
    });
  });

  describe('table validation (surfaced via RPC error codes)', () => {
    it('should reject invalid table token', async () => {
      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbError('INVALID_TABLE_TOKEN')
      );

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', 'invalid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Invalid table token. Please scan the QR code again.');
    });

    it('should reject when QR access is disabled', async () => {
      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbError('QR_ACCESS_DISABLED')
      );

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', 'valid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Table access is currently disabled. Please contact restaurant staff.');
    });

    it('should reject when table is under maintenance', async () => {
      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbError('TABLE_MAINTENANCE')
      );

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', 'valid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('This table is currently under maintenance. Please contact staff.');
    });
  });

  describe('happy path - new session', () => {
    it('should successfully create new session via RPC and not depend on request headers', async () => {
      const sessionId = 'session-456';

      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbSuccess({
          session_id: sessionId,
          out_customer_token: 'cust_abc123',
          out_table_id: 'table-123',
          out_table_number: 5,
        })
      );

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', 'valid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBe(true);
      expect(result.sessionId).toBe(sessionId);
      expect(result.error).toBeUndefined();

      // The RPC call itself carries the candidate token/table token/name --
      // this replaces the old header-dependent direct insert, which is the
      // fix for brand-new/anonymous devices failing to create a session.
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith(
        'create_customer_session',
        expect.objectContaining({
          p_qr_token: 'valid-token',
          p_customer_name: 'John Doe',
          p_customer_token: expect.stringMatching(/^cust_[a-f0-9]{32}$/),
        })
      );
    });

    it('should set httpOnly cookie with the token returned by the RPC', async () => {
      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbSuccess({
          session_id: 'session-456',
          out_customer_token: 'cust_returned_token',
          out_table_id: 'table-123',
          out_table_number: 5,
        })
      );

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', 'valid-token');

      await createSession(null, formData);

      expect(mockCookies.set).toHaveBeenCalledWith(
        'resto_customer_token',
        'cust_returned_token',
        expect.objectContaining({
          httpOnly: true,
          secure: expect.any(Boolean),
          sameSite: 'lax',
          maxAge: 60 * 60 * 8,
        })
      );
    });
  });

  describe('happy path - existing session', () => {
    it('should reuse existing active session token returned by the RPC', async () => {
      const existingSessionId = 'session-existing';
      const existingToken = 'cust_existing123';

      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbSuccess({
          session_id: existingSessionId,
          out_customer_token: existingToken,
          out_table_id: 'table-123',
          out_table_number: 5,
        })
      );

      const formData = new FormData();
      formData.append('customerName', 'Jane Doe');
      formData.append('tableToken', 'valid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBe(true);
      expect(result.sessionId).toBe(existingSessionId);

      expect(mockCookies.set).toHaveBeenCalledWith(
        'resto_customer_token',
        existingToken,
        expect.any(Object)
      );
    });
  });

  describe('error handling', () => {
    it('should return a sanitized error when session creation fails', async () => {
      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbError('Database error')
      );

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', 'valid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to create dining session. Please try again.');
      expect(result.error).not.toContain('Database error'); // Sanitized
    });

    it('should handle unexpected errors gracefully', async () => {
      mockSupabase.mocks.rpcSingle.mockRejectedValueOnce(
        new Error('Network error')
      );

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', 'valid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('An unexpected error occurred. Please try again.');
    });
  });

  describe('edge cases', () => {
    it('should handle missing form data gracefully', async () => {
      const formData = new FormData();

      const result = await createSession(null, formData);

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should accept customer names with special characters', async () => {
      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbSuccess({
          session_id: 'session-456',
          out_customer_token: 'cust_abc123',
          out_table_id: 'table-123',
          out_table_number: 5,
        })
      );

      const formData = new FormData();
      formData.append('customerName', "O'Connor-Smith");
      formData.append('tableToken', 'valid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith(
        'create_customer_session',
        expect.objectContaining({
          p_customer_name: "O'Connor-Smith",
        })
      );
    });

    it('should handle exactly 30 character name (boundary)', async () => {
      mockSupabase.mocks.rpcSingle.mockResolvedValueOnce(
        mockDbSuccess({
          session_id: 'session-456',
          out_customer_token: 'cust_abc123',
          out_table_id: 'table-123',
          out_table_number: 5,
        })
      );

      const formData = new FormData();
      formData.append('customerName', 'A'.repeat(30));
      formData.append('tableToken', 'valid-token');

      const result = await createSession(null, formData);

      expect(result.success).toBe(true);
    });
  });
});
