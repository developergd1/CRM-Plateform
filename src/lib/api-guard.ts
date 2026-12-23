import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { hasAdminPermission, isAdmin, isAdminOrHR } from '@/lib/rbac';
import { checkModuleAccess } from '@/lib/tenant';
import { AuthUser } from '@/types';

export async function requireSession(
  req: NextRequest
): Promise<{ user: AuthUser; error: null } | { user: null; error: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 }),
    };
  }
  return { user, error: null };
}

export function requireRoles(user: AuthUser, roles: string[]): NextResponse | null {
  if (!roles.includes(user.role)) {
    return NextResponse.json(
      { error: 'Forbidden: Insufficient role privileges' },
      { status: 403 }
    );
  }
  return null;
}

export function requireAdminAccess(
  user: AuthUser,
  requiredPermission?: string
): NextResponse | null {
  if (!isAdmin(user.role)) {
    return NextResponse.json(
      { error: 'Forbidden: Platform Administrator access required' },
      { status: 403 }
    );
  }
  if (requiredPermission && !hasAdminPermission(user, requiredPermission)) {
    return NextResponse.json(
      { error: `Forbidden: Missing delegated permission '${requiredPermission}'` },
      { status: 403 }
    );
  }
  return null;
}

export function requireClientOrAdmin(
  user: AuthUser,
  moduleCode?: 'CMS' | 'HRM',
  adminPermission?: string
): NextResponse | null {
  if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
    return NextResponse.json(
      { error: 'Forbidden: Organization Administrator or Client privileges required' },
      { status: 403 }
    );
  }
  if (isAdmin(user.role) && adminPermission && !hasAdminPermission(user, adminPermission)) {
    return NextResponse.json(
      { error: `Forbidden: Missing delegated permission '${adminPermission}'` },
      { status: 403 }
    );
  }
  if (moduleCode) {
    const modError = checkModuleAccess(user, moduleCode);
    if (modError) return modError;
  }
  return null;
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel cells starting with =, +, -, @, tab, CR).
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Validates uploaded/submitted document URLs or storage paths against XSS / SSRF schemes.
 */
export function isSafeDocumentUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.includes('.internal/')
  ) {
    return false;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isStrongPassword(password: string): boolean {
  return (
    typeof password === 'string' &&
    password.length >= 8 &&
    password.length <= 128 &&
    /[A-Za-z]/.test(password) &&
    /[\d\W_]/.test(password)
  );
}

export function sanitizeError(err: unknown, publicMessage = 'Internal server error', status = 500): NextResponse {
  console.error(publicMessage, err);
  return NextResponse.json({ error: publicMessage }, { status });
}
