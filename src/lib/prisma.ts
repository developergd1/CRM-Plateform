import { PrismaClient } from '@prisma/client';

const globalForPrisma = global as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: ['error', 'warn'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/**
 * Returns true if the string is a valid 24-character hexadecimal MongoDB ObjectId.
 */
export function isValidObjectId(id: string | null | undefined): id is string {
  if (!id || typeof id !== 'string') return false;
  return /^[0-9a-fA-F]{24}$/.test(id);
}

/**
 * Safe lookup filter for Employee that prevents MongoDB ObjectId casting crashes
 * when searching by custom string employeeId (e.g. GI-EMP-000001).
 */
export function getEmployeeLookup(identifier?: string | null) {
  if (!identifier) return { employeeId: '__none__' };
  if (isValidObjectId(identifier)) {
    return { OR: [{ id: identifier }, { employeeId: identifier }] };
  }
  return { employeeId: identifier };
}

/**
 * Safe lookup filter for Client that prevents MongoDB ObjectId casting crashes
 * when searching by custom string clientId (e.g. CLI-00001).
 */
export function getClientLookup(identifier?: string | null) {
  if (!identifier) return { clientId: '__none__' };
  if (isValidObjectId(identifier)) {
    return { OR: [{ id: identifier }, { clientId: identifier }] };
  }
  return { clientId: identifier };
}


/**
 * Safe lookup filter for EmployeeDocument that prevents MongoDB ObjectId casting crashes
 * when searching by custom string documentId.
 */
export function getDocumentLookup(identifier?: string | null) {
  if (!identifier) return { documentId: '__none__' };
  if (isValidObjectId(identifier)) {
    return { OR: [{ id: identifier }, { documentId: identifier }] };
  }
  return { documentId: identifier };
}


/**
 * Safe lookup filter for Task that prevents MongoDB ObjectId casting crashes
 * when searching by custom string taskId.
 */
export function getTaskLookup(identifier?: string | null) {
  if (!identifier) return { taskId: '__none__' };
  if (isValidObjectId(identifier)) {
    return { OR: [{ id: identifier }, { taskId: identifier }] };
  }
  return { taskId: identifier };
}


/**
 * Resolves any client identifier (ObjectId or custom string CLI-XXXXX) to the actual MongoDB ObjectId.
 */
export async function resolveClientObjectId(identifier?: string | null): Promise<string | null> {
  if (!identifier) return null;
  if (isValidObjectId(identifier)) {
    return identifier;
  }
  const client = await prisma.client.findFirst({
    where: { clientId: identifier },
    select: { id: true },
  });
  return client?.id || null;
}

/**
 * Resolves any employee identifier (ObjectId or custom string GI-EMP-XXXXX) to the actual MongoDB ObjectId.
 */
export async function resolveEmployeeObjectId(identifier?: string | null): Promise<string | null> {
  if (!identifier) return null;
  if (isValidObjectId(identifier)) {
    return identifier;
  }
  const emp = await prisma.employee.findFirst({
    where: { employeeId: identifier },
    select: { id: true },
  });
  return emp?.id || null;
}

const TRANSIENT_DB_ERROR_PATTERNS = [
  'TransientTransactionError',
  'RetryableWriteError',
  'Connection pool',
  'I/O error: timed out',
  'Server selection timeout',
  'No such file or directory',
  'ECONNRESET',
  'ETIMEDOUT',
];

/**
 * Retries a Prisma operation when MongoDB Atlas throws a transient connection pool or I/O timeout error.
 */
export async function withDbRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;
      const msg = String(error?.message || error || '');
      const isTransient = TRANSIENT_DB_ERROR_PATTERNS.some((pattern) => msg.includes(pattern));
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }
  throw lastError;
}


