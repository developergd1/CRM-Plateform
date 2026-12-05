export type AdminPlatform = 'GATEWAY' | 'CMS' | 'HRM';
export type CmsTab = 'cms-hub' | 'cms-dashboard' | 'cms-onboarding' | 'cms-clients' | 'cms-selected-client';
export type ClientDetailTab = 'profile' | 'modules' | 'ems';
export type ClientEmsSubTab = 'employees' | 'onboarding' | 'tasks' | 'attendance' | 'leave' | 'workforce';
export type AdminHrmTab = 'overview' | 'configuration' | 'workflows';
export type HrmConfigTab = 'payroll' | 'statutory' | 'workpay' | 'pms' | 'approvals';

export interface ParsedAdminRoute {
  platform: AdminPlatform;
  cmsTab: CmsTab;
  clientId: string | null;
  clientTab: ClientDetailTab;
  emsTab: ClientEmsSubTab;
  hrmTab: AdminHrmTab;
  hrmConfigTab: HrmConfigTab;
  isAdminTeamOpen: boolean;
  isUnknown: boolean;
  legacyRedirectTo?: string;
}

const VALID_CLIENT_DETAIL_TABS: ClientDetailTab[] = ['profile', 'modules', 'ems'];
const VALID_EMS_TABS: ClientEmsSubTab[] = ['employees', 'onboarding', 'tasks', 'attendance', 'leave', 'workforce'];
const VALID_HRM_CONFIG_TABS: HrmConfigTab[] = ['payroll', 'statutory', 'workpay', 'pms', 'approvals'];

export function parseAdminRoute(
  pathname: string | null | undefined,
  searchParams?: URLSearchParams | { get: (k: string) => string | null } | null
): ParsedAdminRoute {
  const path = (pathname || '/growthIndia').replace(/\/+$/, '') || '/growthIndia';
  const modal = searchParams?.get('modal');
  const isAdminTeamOpen = modal === 'admin-team';

  const defaults: ParsedAdminRoute = {
    platform: 'GATEWAY',
    cmsTab: 'cms-hub',
    clientId: null,
    clientTab: 'profile',
    emsTab: 'employees',
    hrmTab: 'overview',
    hrmConfigTab: 'payroll',
    isAdminTeamOpen,
    isUnknown: false,
  };

  if (path === '/growthIndia' || path === '/admin') {
    return defaults;
  }

  const parts = path.replace(/^\/growthIndia\/?/, '').split('/').filter(Boolean);
  if (parts.length === 0) return defaults;

  const [section, sub, third, fourth, fifth] = parts;

  // Legacy route compatibility: /growthIndia/clients/:id -> /growthIndia/cms/clients/:id
  if (section === 'clients' && sub) {
    return {
      ...defaults,
      platform: 'CMS',
      cmsTab: 'cms-selected-client',
      clientId: decodeURIComponent(sub),
      clientTab: VALID_CLIENT_DETAIL_TABS.includes(third as ClientDetailTab) ? (third as ClientDetailTab) : 'profile',
      legacyRedirectTo: buildAdminClientUrl(decodeURIComponent(sub), third || 'profile', fourth),
    };
  }

  if (section === 'attendance') {
    return {
      ...defaults,
      platform: 'CMS',
      cmsTab: 'cms-clients',
      legacyRedirectTo: '/growthIndia/cms/clients',
    };
  }

  if (section === 'cms') {
    if (!sub) return { ...defaults, platform: 'CMS', cmsTab: 'cms-hub' };
    if (sub === 'dashboard') return { ...defaults, platform: 'CMS', cmsTab: 'cms-dashboard' };
    if (sub === 'onboarding') return { ...defaults, platform: 'CMS', cmsTab: 'cms-onboarding' };
    if (sub === 'clients') {
      if (!third) return { ...defaults, platform: 'CMS', cmsTab: 'cms-clients' };
      const clientId = decodeURIComponent(third);
      const rawTab = (fourth === 'workforce' ? 'ems' : fourth) as ClientDetailTab | undefined;
      if (rawTab && !VALID_CLIENT_DETAIL_TABS.includes(rawTab)) {
        return { ...defaults, platform: 'CMS', cmsTab: 'cms-selected-client', clientId, isUnknown: true };
      }
      const clientTab: ClientDetailTab = rawTab || 'profile';
      if (clientTab === 'ems' && fifth && !VALID_EMS_TABS.includes(fifth as ClientEmsSubTab)) {
        return { ...defaults, platform: 'CMS', cmsTab: 'cms-selected-client', clientId, clientTab: 'ems', isUnknown: true };
      }
      const emsTab: ClientEmsSubTab = VALID_EMS_TABS.includes(fifth as ClientEmsSubTab)
        ? (fifth as ClientEmsSubTab)
        : 'employees';
      return {
        ...defaults,
        platform: 'CMS',
        cmsTab: 'cms-selected-client',
        clientId,
        clientTab,
        emsTab,
      };
    }
    return { ...defaults, platform: 'CMS', isUnknown: true };
  }

  if (section === 'hrm') {
    if (!sub || sub === 'analytics' || sub === 'overview' || sub === 'payroll') {
      return { ...defaults, platform: 'HRM', hrmTab: 'overview' };
    }
    if (sub === 'config' || sub === 'configuration') {
      if (third && !VALID_HRM_CONFIG_TABS.includes(third as HrmConfigTab)) {
        return { ...defaults, platform: 'HRM', hrmTab: 'configuration', isUnknown: true };
      }
      const hrmConfigTab: HrmConfigTab = VALID_HRM_CONFIG_TABS.includes(third as HrmConfigTab)
        ? (third as HrmConfigTab)
        : 'payroll';
      return { ...defaults, platform: 'HRM', hrmTab: 'configuration', hrmConfigTab };
    }
    if (sub === 'workflows') {
      return { ...defaults, platform: 'HRM', hrmTab: 'workflows' };
    }
    return { ...defaults, platform: 'HRM', isUnknown: true };
  }

  return { ...defaults, isUnknown: true };
}

export function buildAdminClientUrl(
  clientId: string,
  clientTab: string = 'profile',
  emsSubTab?: string
): string {
  const encodedId = encodeURIComponent(clientId);
  const normalizedTab = clientTab === 'workforce' ? 'ems' : clientTab;
  if (normalizedTab === 'modules') return `/growthIndia/cms/clients/${encodedId}/modules`;
  if (normalizedTab === 'ems') {
    const sub = VALID_EMS_TABS.includes(emsSubTab as ClientEmsSubTab) ? emsSubTab : 'employees';
    return `/growthIndia/cms/clients/${encodedId}/ems/${sub}`;
  }
  return `/growthIndia/cms/clients/${encodedId}/profile`;
}

export function buildAdminHrmUrl(tab: AdminHrmTab, configTab?: HrmConfigTab): string {
  if (tab === 'configuration') {
    return `/growthIndia/hrm/config/${configTab || 'payroll'}`;
  }
  if (tab === 'workflows') return '/growthIndia/hrm/workflows';
  return '/growthIndia/hrm/analytics';
}

// ============================================================================
// CLIENT PORTAL ROUTES
// ============================================================================
export type ClientSection = 'GATEWAY' | 'WORKSPACE' | 'EMS' | 'HRM' | 'SECURITY';

export interface ParsedClientRoute {
  section: ClientSection;
  tab: string;
  attendanceSubTab: string;
  isUnknown: boolean;
}

const CLIENT_ATTENDANCE_SUBTABS = ['attendance', 'timesheets', 'reports', 'workforce'];

export function normalizeClientRouteTab(raw: string | null | undefined): string {
  if (!raw) return 'overview';
  const t = raw.toLowerCase().trim();
  if (t === 'dashboard' || t === 'dash-overview' || t === 'overview') return 'overview';
  if (t === 'employees' || t === 'dash-employees') return 'employees';
  if (t === 'onboarding' || t === 'employee-onboarding' || t === 'onboard-employee') return 'onboarding';
  if (t === 'workforce' || t === 'dash-workforce' || t === 'live-workforce') return 'attendance';
  if (t === 'attendance' || t === 'dash-attendance') return 'attendance';
  if (t === 'timesheets' || t === 'dash-timesheets') return 'attendance';
  if (t === 'reports' || t === 'dash-reports') return 'attendance';
  if (t === 'requests' || t === 'dash-requests' || t === 'password-requests') return 'requests';
  if (t === 'history' || t === 'block-history') return 'history';
  if (t === 'leave' || t === 'leaves' || t === 'dash-leave') return 'leave';
  if (t === 'tasks' || t === 'dash-tasks') return 'tasks';
  if (t === 'documents' || t === 'vault' || t === 'docs') return 'documents';
  if (t === 'shared-access' || t === 'team' || t === 'invite' || t === 'shared') return 'shared-access';
  if (t === 'subscription' || t === 'billing' || t === 'plan') return 'subscription';
  if (t === 'profile') return 'profile';
  if (t === 'hrm' || t === 'hrm-dashboard') return 'hrm-dashboard';
  if (t === 'hrm-payroll' || t === 'payroll') return 'hrm-payroll';
  if (t === 'hrm-recruitment' || t === 'recruitment') return 'hrm-recruitment';
  if (t === 'hrm-organization' || t === 'organization') return 'hrm-organization';
  if (t === 'hrm-helpdesk' || t === 'helpdesk') return 'hrm-helpdesk';
  if (t === 'hrm-lifecycle' || t === 'lifecycle') return 'hrm-lifecycle';
  return t;
}

export function getClientSectionForTab(tab: string): ClientSection {
  if (!tab || tab === 'gateway') return 'GATEWAY';
  if (tab.startsWith('hrm-')) return 'HRM';
  if (['subscription', 'history', 'requests', 'shared-access'].includes(tab)) return 'SECURITY';
  return 'WORKSPACE';
}

export function parseClientRoute(
  pathname: string | null | undefined,
  searchParams?: URLSearchParams | { get: (k: string) => string | null } | null
): ParsedClientRoute {
  const path = (pathname || '/client').replace(/\/+$/, '') || '/client';
  const legacyTabParam = searchParams?.get('tab')?.toLowerCase().trim();

  // If ?tab= is present on bare /client, honor it
  if (path === '/client') {
    if (legacyTabParam) {
      if (legacyTabParam === 'gateway') {
        return { section: 'GATEWAY', tab: 'overview', attendanceSubTab: 'attendance', isUnknown: false };
      }
      const canonical = normalizeClientRouteTab(legacyTabParam);
      const sub = CLIENT_ATTENDANCE_SUBTABS.includes(legacyTabParam) ? legacyTabParam : 'attendance';
      return {
        section: getClientSectionForTab(canonical),
        tab: canonical,
        attendanceSubTab: sub,
        isUnknown: false,
      };
    }
    return { section: 'GATEWAY', tab: 'overview', attendanceSubTab: 'attendance', isUnknown: false };
  }

  const parts = path.replace(/^\/client\/?/, '').split('/').filter(Boolean);
  const [p1, p2] = parts;

  if (p1 === 'gateway') {
    return { section: 'GATEWAY', tab: 'overview', attendanceSubTab: 'attendance', isUnknown: false };
  }
  if (p1 === 'overview' || p1 === 'dashboard') {
    return { section: 'WORKSPACE', tab: 'overview', attendanceSubTab: 'attendance', isUnknown: false };
  }
  if (p1 === 'employees') {
    return { section: 'WORKSPACE', tab: 'employees', attendanceSubTab: 'attendance', isUnknown: false };
  }
  if (p1 === 'onboarding') {
    return { section: 'WORKSPACE', tab: 'onboarding', attendanceSubTab: 'attendance', isUnknown: false };
  }
  if (p1 === 'attendance') {
    if (p2 && !CLIENT_ATTENDANCE_SUBTABS.includes(p2)) {
      return { section: 'WORKSPACE', tab: 'attendance', attendanceSubTab: 'attendance', isUnknown: true };
    }
    const sub = p2 || (legacyTabParam && CLIENT_ATTENDANCE_SUBTABS.includes(legacyTabParam) ? legacyTabParam : 'attendance');
    return { section: 'WORKSPACE', tab: 'attendance', attendanceSubTab: sub, isUnknown: false };
  }
  if (p1 === 'workforce' || p1 === 'timesheets' || p1 === 'reports') {
    return { section: 'WORKSPACE', tab: 'attendance', attendanceSubTab: p1, isUnknown: false };
  }
  if (p1 === 'leave' || p1 === 'leaves') {
    return { section: 'WORKSPACE', tab: 'leave', attendanceSubTab: 'attendance', isUnknown: false };
  }
  if (p1 === 'tasks') {
    return { section: 'WORKSPACE', tab: 'tasks', attendanceSubTab: 'attendance', isUnknown: false };
  }
  if (p1 === 'documents') {
    return { section: 'WORKSPACE', tab: 'documents', attendanceSubTab: 'attendance', isUnknown: false };
  }
  if (p1 === 'profile') {
    return { section: 'WORKSPACE', tab: 'profile', attendanceSubTab: 'attendance', isUnknown: false };
  }

  if (p1 === 'hrm') {
    const map: Record<string, string> = {
      '': 'hrm-dashboard',
      dashboard: 'hrm-dashboard',
      lifecycle: 'hrm-lifecycle',
      recruitment: 'hrm-recruitment',
      payroll: 'hrm-payroll',
      helpdesk: 'hrm-helpdesk',
      organization: 'hrm-organization',
    };
    const key = p2 || '';
    if (!(key in map)) {
      return { section: 'HRM', tab: 'hrm-dashboard', attendanceSubTab: 'attendance', isUnknown: true };
    }
    return { section: 'HRM', tab: map[key], attendanceSubTab: 'attendance', isUnknown: false };
  }

  if (p1 === 'security') {
    const map: Record<string, string> = {
      '': 'subscription',
      subscription: 'subscription',
      history: 'history',
      requests: 'requests',
      team: 'shared-access',
      'shared-access': 'shared-access',
    };
    const key = p2 || '';
    if (!(key in map)) {
      return { section: 'SECURITY', tab: 'subscription', attendanceSubTab: 'attendance', isUnknown: true };
    }
    return { section: 'SECURITY', tab: map[key], attendanceSubTab: 'attendance', isUnknown: false };
  }

  // Top-level aliases (/client/subscription, /client/history, /client/requests, /client/shared-access)
  if (['subscription', 'history', 'requests', 'shared-access'].includes(p1)) {
    return { section: 'SECURITY', tab: p1, attendanceSubTab: 'attendance', isUnknown: false };
  }

  return { section: 'WORKSPACE', tab: 'overview', attendanceSubTab: 'attendance', isUnknown: true };
}

export function buildClientUrl(tabId: string, subTab?: string): string {
  const raw = (tabId || '').toLowerCase().trim();
  if (raw === 'gateway') return '/client';
  if (CLIENT_ATTENDANCE_SUBTABS.includes(raw) || raw === 'attendance') {
    const sub = subTab || (CLIENT_ATTENDANCE_SUBTABS.includes(raw) ? raw : 'attendance');
    return sub === 'attendance' ? '/client/attendance' : `/client/attendance/${sub}`;
  }
  const canonical = normalizeClientRouteTab(raw);
  const directMap: Record<string, string> = {
    overview: '/client/overview',
    employees: '/client/employees',
    onboarding: '/client/onboarding',
    leave: '/client/leave',
    tasks: '/client/tasks',
    documents: '/client/documents',
    profile: '/client/profile',
    'hrm-dashboard': '/client/hrm/dashboard',
    'hrm-lifecycle': '/client/hrm/lifecycle',
    'hrm-recruitment': '/client/hrm/recruitment',
    'hrm-payroll': '/client/hrm/payroll',
    'hrm-helpdesk': '/client/hrm/helpdesk',
    'hrm-organization': '/client/hrm/organization',
    subscription: '/client/security/subscription',
    history: '/client/security/history',
    requests: '/client/security/requests',
    'shared-access': '/client/security/team',
  };
  return directMap[canonical] || '/client/overview';
}

// ============================================================================
// EMPLOYEE PORTAL ROUTES
// ============================================================================
export interface ParsedEmployeeRoute {
  tab: string;
  isUnknown: boolean;
}

export function normalizeEmployeeTab(raw: string | null | undefined): string {
  if (!raw) return 'dashboard';
  const t = raw.toLowerCase().trim();
  if (t === 'dashboard' || t === 'overview') return 'dashboard';
  if (t === 'attendance' || t === 'work-today') return 'work-today';
  if (t === 'tasks' || t === 'work-tasks') return 'work-tasks';
  if (t === 'leave' || t === 'work-leave') return 'work-leave';
  if (t === 'regularization' || t === 'work-regularization') return 'work-regularization';
  if (t === 'documents' || t === 'vault') return 'documents';
  if (t === 'payroll' || t === 'payslips') return 'payroll';
  if (t === 'helpdesk' || t === 'requests') return 'helpdesk';
  if (t === 'profile') return 'profile';
  return t;
}

export function parseEmployeeRoute(
  pathname: string | null | undefined,
  searchParams?: URLSearchParams | { get: (k: string) => string | null } | null
): ParsedEmployeeRoute {
  const path = (pathname || '/employee').replace(/\/+$/, '') || '/employee';
  const legacyTabParam = searchParams?.get('tab');

  if (path === '/employee') {
    if (legacyTabParam) {
      const normalized = normalizeEmployeeTab(legacyTabParam);
      const valid = ['dashboard', 'work-today', 'work-tasks', 'work-leave', 'work-regularization', 'documents', 'payroll', 'helpdesk', 'profile'];
      return {
        tab: valid.includes(normalized) ? normalized : 'dashboard',
        isUnknown: !valid.includes(normalized),
      };
    }
    return { tab: 'dashboard', isUnknown: false };
  }

  const slug = path.replace(/^\/employee\/?/, '').split('/')[0] || '';
  const map: Record<string, string> = {
    dashboard: 'dashboard',
    overview: 'dashboard',
    attendance: 'work-today',
    'work-today': 'work-today',
    tasks: 'work-tasks',
    'work-tasks': 'work-tasks',
    leave: 'work-leave',
    'work-leave': 'work-leave',
    regularization: 'work-regularization',
    'work-regularization': 'work-regularization',
    documents: 'documents',
    vault: 'documents',
    payroll: 'payroll',
    payslips: 'payroll',
    helpdesk: 'helpdesk',
    requests: 'helpdesk',
    profile: 'profile',
  };

  if (!(slug in map)) {
    return { tab: 'dashboard', isUnknown: true };
  }
  return { tab: map[slug], isUnknown: false };
}

export function buildEmployeeUrl(tabId: string): string {
  const canonical = normalizeEmployeeTab(tabId);
  const urlMap: Record<string, string> = {
    dashboard: '/employee/dashboard',
    'work-today': '/employee/attendance',
    'work-tasks': '/employee/tasks',
    'work-leave': '/employee/leave',
    'work-regularization': '/employee/regularization',
    documents: '/employee/documents',
    payroll: '/employee/payroll',
    helpdesk: '/employee/helpdesk',
    profile: '/employee/profile',
  };
  return urlMap[canonical] || '/employee/dashboard';
}
