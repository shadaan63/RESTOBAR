import { vi } from 'vitest';

/**
 * Mock Supabase client factory for testing server actions
 * Returns a chainable mock that mimics Supabase client API
 */
export function createMockSupabaseClient(overrides: any = {}) {
  const mockSelect = vi.fn().mockReturnThis();
  const mockInsert = vi.fn().mockReturnThis();
  const mockUpdate = vi.fn().mockReturnThis();
  const mockDelete = vi.fn().mockReturnThis();
  const mockEq = vi.fn().mockReturnThis();
  const mockIn = vi.fn().mockReturnThis();
  const mockOrder = vi.fn().mockReturnThis();
  const mockLimit = vi.fn().mockReturnThis();
  const mockSingle = vi.fn();
  const mockMaybeSingle = vi.fn();
  const mockFrom = vi.fn();
  const mockRpcSingle = vi.fn();
  const mockRpc = vi.fn();

  // Default chain behavior
  mockFrom.mockImplementation(() => ({
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
    delete: mockDelete,
  }));

  // rpc(...) returns a thenable/chainable object that also supports .single()
  mockRpc.mockReturnValue({
    single: mockRpcSingle,
  });

  const chainMethods = {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
    delete: mockDelete,
    eq: mockEq,
    in: mockIn,
    order: mockOrder,
    limit: mockLimit,
    single: mockSingle,
    maybeSingle: mockMaybeSingle,
  };

  // Make methods chainable
  Object.keys(chainMethods).forEach((key) => {
    if (key !== 'single' && key !== 'maybeSingle') {
      (chainMethods as any)[key].mockReturnValue(chainMethods);
    }
  });

  // Auth mock
  const mockAuth = {
    getUser: vi.fn().mockResolvedValue({
      data: { user: null },
      error: null,
    }),
    signInWithPassword: vi.fn().mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    }),
    signOut: vi.fn().mockResolvedValue({
      error: null,
    }),
  };

  const client = {
    from: mockFrom,
    rpc: mockRpc,
    auth: mockAuth,
    ...overrides,
  };

  return {
    client,
    mocks: {
      from: mockFrom,
      select: mockSelect,
      insert: mockInsert,
      update: mockUpdate,
      delete: mockDelete,
      eq: mockEq,
      in: mockIn,
      order: mockOrder,
      limit: mockLimit,
      single: mockSingle,
      maybeSingle: mockMaybeSingle,
      rpc: mockRpc,
      rpcSingle: mockRpcSingle,
      auth: mockAuth,
    },
  };
}

/**
 * Helper to mock successful database responses
 */
export function mockDbSuccess(data: any) {
  return {
    data,
    error: null,
  };
}

/**
 * Helper to mock database errors
 */
export function mockDbError(message: string, code?: string) {
  return {
    data: null,
    error: {
      message,
      code: code || 'PGRST116',
      details: null,
      hint: null,
    },
  };
}

/**
 * Helper to mock auth user
 */
export function mockAuthUser(userId: string, email: string) {
  return {
    id: userId,
    email,
    aud: 'authenticated',
    role: 'authenticated',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

/**
 * Helper to mock staff data
 */
export function mockStaffData(role: 'ADMIN' | 'MANAGER' | 'KITCHEN' | 'CASHIER' | 'WAITER', userId: string) {
  return {
    id: 'staff-id-123',
    auth_user_id: userId,
    role,
    is_active: true,
    created_at: new Date().toISOString(),
  };
}
