import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const dir = path.dirname(fullPath);
  const customRequire = (specifier) => {
    if (mocks[specifier]) return mocks[specifier];
    if (specifier.startsWith('@/')) {
      const targetRel = 'src/' + specifier.slice(2);
      if (mocks[targetRel]) return mocks[targetRel];
      for (const ext of ['.ts', '.tsx', '.js']) {
        const candidate = path.join(ROOT, targetRel + ext);
        if (fs.existsSync(candidate)) {
          return loadTsModule(targetRel + ext, mocks);
        }
      }
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const resolvedAbs = path.resolve(dir, specifier);
      const targetRel = path.relative(ROOT, resolvedAbs).replace(/\\/g, '/');
      if (mocks[targetRel]) return mocks[targetRel];
      for (const ext of ['.ts', '.tsx', '.js']) {
        const candidate = resolvedAbs + ext;
        if (fs.existsSync(candidate)) {
          return loadTsModule(targetRel + ext, mocks);
        }
      }
    }
    return require(specifier);
  };

  const fn = new vm.Script(`(function(exports, require, module, __filename, __dirname) { ${transpiled} \n})`, {
    filename: fullPath,
  });
  fn.runInThisContext()(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const nextServerMock = {
  NextResponse: {
    json: (body, init = {}) => ({ status: init.status || 200, body }),
  },
  NextRequest: class {},
};

const prismaMock = { prisma: {} };
const auditMock = { logAuditEvent: async () => {} };

test('Rate limiter blocks excessive requests within window', () => {
  const { checkRateLimit } = loadTsModule('src/lib/rate-limit.ts');
  const key = `test-rl-${Date.now()}`;
  const r1 = checkRateLimit(key, 3, 60_000);
  const r2 = checkRateLimit(key, 3, 60_000);
  const r3 = checkRateLimit(key, 3, 60_000);
  const r4 = checkRateLimit(key, 3, 60_000);

  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, true);
  assert.equal(r4.allowed, false);
  assert.equal(r4.remaining, 0);
});

test('CSV cell sanitizer neutralizes formula injection payloads', () => {
  const { sanitizeCsvCell } = loadTsModule('src/lib/api-guard.ts', {
    'next/server': nextServerMock,
    'src/lib/prisma': prismaMock,
    '@/lib/auth': { getSessionUser: async () => null },
  });

  assert.equal(sanitizeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(sanitizeCsvCell('+1+1'), '"\'+1+1"');
  assert.equal(sanitizeCsvCell('-2+3'), '"\'-2+3"');
  assert.equal(sanitizeCsvCell('@SUM(A1:A5)'), '"\'@SUM(A1:A5)"');
  assert.equal(sanitizeCsvCell('Normal Name'), '"Normal Name"');
});

test('Document URL validator blocks javascript/data/SSRF schemes', () => {
  const { isSafeDocumentUrl } = loadTsModule('src/lib/api-guard.ts', {
    'next/server': nextServerMock,
    'src/lib/prisma': prismaMock,
    '@/lib/auth': { getSessionUser: async () => null },
  });

  assert.equal(isSafeDocumentUrl('javascript:alert(1)'), false);
  assert.equal(isSafeDocumentUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeDocumentUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeDocumentUrl('http://169.254.169.254.internal/latest'), false);
  assert.equal(isSafeDocumentUrl('//evil.com/payload.pdf'), false);
  assert.equal(isSafeDocumentUrl('/vault/documents/aadhaar.pdf'), true);
  assert.equal(isSafeDocumentUrl('https://storage.example.com/kyc/pan.pdf'), true);
});

test('Strong password policy enforces length and character variety', () => {
  const { isStrongPassword } = loadTsModule('src/lib/api-guard.ts', {
    'next/server': nextServerMock,
    'src/lib/prisma': prismaMock,
    '@/lib/auth': { getSessionUser: async () => null },
  });

  assert.equal(isStrongPassword('123456'), false);
  assert.equal(isStrongPassword('onlyletters'), false);
  assert.equal(isStrongPassword('12345678'), false);
  assert.equal(isStrongPassword('User@123'), true);
  assert.equal(isStrongPassword('Growth2026!'), true);
});

test('RBAC restricts audit logs and enforces delegated admin boundaries', () => {
  const rbac = loadTsModule('src/lib/rbac.ts');

  assert.equal(rbac.canViewAuditLogs('SUPER_ADMIN'), true);
  assert.equal(rbac.canViewAuditLogs('ADMIN'), true);
  assert.equal(rbac.canViewAuditLogs('ADMIN_HR'), false);
  assert.equal(rbac.canViewAuditLogs('CLIENT'), false);
  assert.equal(rbac.canViewAuditLogs('EMPLOYEE'), false);

  const delegatedWorkforceOnly = {
    role: 'ADMIN',
    isDelegated: true,
    delegatedPermissions: ['workforce_full'],
  };
  assert.equal(rbac.hasAdminPermission(delegatedWorkforceOnly, 'attendance'), true);
  assert.equal(rbac.hasAdminPermission(delegatedWorkforceOnly, 'payroll_admin'), false);
  assert.equal(rbac.hasAdminPermission(delegatedWorkforceOnly, 'security_audit'), false);
  assert.equal(rbac.canAccessAdminTeam(delegatedWorkforceOnly), false);
});

test('API guards enforce role, module, and delegated permissions', () => {
  const guard = loadTsModule('src/lib/api-guard.ts', {
    'next/server': nextServerMock,
    'src/lib/prisma': prismaMock,
    '@/lib/auth': { getSessionUser: async () => null },
    '@/lib/tenant': loadTsModule('src/lib/tenant.ts', {
      'next/server': nextServerMock,
      'src/lib/prisma': prismaMock,
      '@/lib/prisma': prismaMock,
      '@/lib/auth': { getSessionUser: async () => null },
    }),
  });

  const employee = { id: 'u1', role: 'EMPLOYEE', assignedModules: [] };
  const clientNoHrm = { id: 'c1', role: 'CLIENT', assignedModules: ['CMS'] };
  const clientWithHrm = { id: 'c2', role: 'CLIENT', assignedModules: ['CMS', 'HRM'] };
  const delegatedAdmin = { id: 'a1', role: 'ADMIN', isDelegated: true, delegatedPermissions: ['hrm_full'] };

  assert.equal(guard.requireClientOrAdmin(employee, 'HRM')?.status, 403);
  assert.equal(guard.requireClientOrAdmin(clientNoHrm, 'HRM')?.status, 403);
  assert.equal(guard.requireClientOrAdmin(clientWithHrm, 'HRM'), null);
  assert.equal(guard.requireClientOrAdmin(delegatedAdmin, 'HRM', 'payroll_admin')?.status, 403);
  assert.equal(guard.requireClientOrAdmin(delegatedAdmin, 'HRM', 'hrm-employees'), null);
});

test('JWT signing requires strong JWT_SECRET and embeds unique jti per session', () => {
  const originalSecret = process.env.JWT_SECRET;
  const authMocks = {
    'next/server': nextServerMock,
    'next/headers': { cookies: () => ({ get: () => null }) },
    '@/lib/prisma': prismaMock,
    'src/lib/prisma': prismaMock,
    '@/lib/audit': auditMock,
    'src/lib/audit': auditMock,
  };
  try {
    process.env.JWT_SECRET = 'short';
    const authWeak = loadTsModule('src/lib/auth.ts', authMocks);
    assert.throws(
      () => authWeak.createToken({ userId: 'u1', email: 'u1@example.com', role: 'EMPLOYEE', employeeId: 'GI-EMP-000100' }),
      /JWT_SECRET/
    );

    process.env.JWT_SECRET = 'unit-test-super-secret-jwt-key-2026';
    const authStrong = loadTsModule('src/lib/auth.ts', authMocks);
    const t1 = authStrong.createToken({ userId: 'u1', email: 'u1@example.com', role: 'CLIENT', employeeId: 'GI-CLI-0001' });
    const t2 = authStrong.createToken({ userId: 'u1', email: 'u1@example.com', role: 'CLIENT', employeeId: 'GI-CLI-0001' });
    const d1 = authStrong.verifyToken(t1);
    const d2 = authStrong.verifyToken(t2);
    assert.ok(d1?.jti);
    assert.ok(d2?.jti);
    assert.notEqual(d1.jti, d2.jti);
  } finally {
    process.env.JWT_SECRET = originalSecret;
  }
});
