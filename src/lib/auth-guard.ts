/**
 * Authentication and Authorization Guards
 * 
 * Reusable role-based access control for server actions.
 * Extracted from the pattern in manage-tables.ts:createTable (lines 28-48)
 * 
 * Usage:
 * ```typescript
 * const auth = await requireRole('ADMIN', 'MANAGER');
 * if (!auth.authorized) return { error: auth.error };
 * // auth.role and auth.userId are available for authorized requests
 * ```
 */

import { createClient } from '@/utils/supabase/server';

/**
 * Staff role types matching the database enum
 */
export type StaffRole = 'ADMIN' | 'MANAGER' | 'KITCHEN' | 'CASHIER' | 'WAITER';

/**
 * Authorization result types
 */
type AuthorizedResult = {
  authorized: true;
  role: StaffRole;
  userId: string;
  staffId: string;
};

type UnauthorizedResult = {
  authorized: false;
  error: string;
};

export type AuthResult = AuthorizedResult | UnauthorizedResult;

/**
 * Verify that the current user is authenticated and has one of the allowed roles.
 * 
 * @param allowedRoles - One or more roles that are permitted to perform the action
 * @returns AuthResult - Contains authorization status, role, and user ID if authorized
 * 
 * @example
 * // Single role
 * const auth = await requireRole('ADMIN');
 * 
 * @example
 * // Multiple roles
 * const auth = await requireRole('ADMIN', 'MANAGER', 'CASHIER');
 * 
 * @example
 * // Usage in action
 * export async function deleteMenuItem(itemId: string) {
 *   const auth = await requireRole('ADMIN', 'MANAGER');
 *   if (!auth.authorized) return { error: auth.error };
 *   
 *   // Proceed with authorized operation
 *   // auth.role, auth.userId, auth.staffId are available
 * }
 */
export async function requireRole(...allowedRoles: StaffRole[]): Promise<AuthResult> {
  // Validate that at least one role is specified
  if (allowedRoles.length === 0) {
    return {
      authorized: false,
      error: 'Internal error: No roles specified for authorization check.',
    };
  }

  const supabase = await createClient();

  // Check authentication
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      authorized: false,
      error: 'Authentication required. Please log in to continue.',
    };
  }

  // Fetch staff record and role
  const { data: staff, error: staffError } = await supabase
    .from('staff')
    .select('id, role')
    .eq('auth_user_id', user.id)
    .eq('is_active', true)
    .single();

  if (staffError || !staff) {
    return {
      authorized: false,
      error: 'Your account is not associated with an active staff member. Please contact your administrator.',
    };
  }

  // Verify role authorization
  const userRole = staff.role as StaffRole;
  if (!allowedRoles.includes(userRole)) {
    const allowedRolesStr = allowedRoles.join(', ');
    return {
      authorized: false,
      error: `Insufficient permissions. This action requires one of the following roles: ${allowedRolesStr}. Your role: ${userRole}.`,
    };
  }

  // Authorization successful
  return {
    authorized: true,
    role: userRole,
    userId: user.id,
    staffId: staff.id,
  };
}

/**
 * Role mapping documentation for reference
 * 
 * Action categories and their allowed roles:
 * 
 * Menu Management (createMenuItem, updateMenuItem, deleteMenuItem, updateMenuItemAvailability):
 *   - ADMIN, MANAGER
 * 
 * Category Management (createCategory, deleteCategory):
 *   - ADMIN, MANAGER
 * 
 * Table Management (createTable, deleteTable, updateTableStatus):
 *   - ADMIN, MANAGER
 * 
 * Session Management (deleteActiveSession):
 *   - ADMIN only (destructive action)
 * 
 * Reservation Management (deleteReservation, updateReservationSettings):
 *   - ADMIN, MANAGER
 * 
 * Restaurant Settings (updateRestaurantProfile):
 *   - ADMIN only
 * 
 * Payment Processing (processPayment):
 *   - ADMIN, CASHIER, MANAGER
 * 
 * Order Status Updates (updateOrderStatus):
 *   - ADMIN, MANAGER, KITCHEN, CASHIER
 *   - Note: KITCHEN role has additional restrictions (cannot set SERVED/CANCELLED)
 */
