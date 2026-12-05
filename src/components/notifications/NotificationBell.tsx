'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Bell, Check, CheckCheck, Clock, ExternalLink, X, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  entityType?: string;
  entityId?: string;
  actionUrl?: string;
  isRead: boolean;
  createdAt: string;
}

interface NotificationBellProps {
  variant?: 'light' | 'dark';
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ variant = 'light' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { user } = useAuth();

  const getSafeActionUrl = (rawUrl?: string | null, entityType?: string): string | null => {
    if (!rawUrl) return null;
    if (user?.role === 'EMPLOYEE') {
      if (
        rawUrl.startsWith('/client') ||
        rawUrl.startsWith('/growthIndia') ||
        rawUrl.startsWith('/workforce') ||
        rawUrl.startsWith('/tasks')
      ) {
        if (entityType === 'TASK') return '/employee/tasks';
        if (entityType === 'LEAVE') return '/employee/leave';
        if (entityType === 'ATTENDANCE') return '/employee/attendance';
        if (entityType === 'HR_REQUEST' || entityType === 'HELPDESK') return '/employee/helpdesk';
        if (entityType === 'PAYROLL') return '/employee/payroll';
        return '/employee/dashboard';
      }
      if (rawUrl.includes('work-regularization')) return '/employee/regularization';
    } else if (user?.role === 'CLIENT') {
      if (!rawUrl.startsWith('/client')) {
        if (entityType === 'TASK') return '/client/tasks';
        if (entityType === 'LEAVE') return '/client/leave';
        if (entityType === 'ATTENDANCE' || entityType === 'REGULARIZATION') return '/client/attendance';
        if (entityType === 'EMPLOYEE') return '/client/employees';
        if (entityType === 'HR_REQUEST' || entityType === 'HELPDESK') return '/client/hrm/helpdesk';
        if (entityType === 'PAYROLL') return '/client/hrm/payroll';
        if (entityType === 'RECRUITMENT') return '/client/hrm/recruitment';
        return '/client/overview';
      }
    } else if (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_HR') {
      if (rawUrl.startsWith('/tasks') || rawUrl.startsWith('/workforce')) {
        return '/growthIndia/cms/clients';
      }
    }
    return rawUrl;
  };

  const fetchNotifications = async () => {
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (e) {
      // silent
    }
  };

  useEffect(() => {
    fetchNotifications();
    // Poll notifications every 20 seconds
    const interval = setInterval(fetchNotifications, 20000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const markAsRead = async (id: string, actionUrl?: string | null, entityType?: string) => {
    try {
      const target = notifications.find((n) => n.id === id);
      if (target && !target.isRead) {
        await fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
      const safeUrl = getSafeActionUrl(actionUrl, entityType);
      if (safeUrl) {
        setIsOpen(false);
        if (typeof window !== 'undefined' && safeUrl.startsWith('/client') && window.location.pathname.startsWith('/client')) {
          window.dispatchEvent(new CustomEvent('portal-navigate', { detail: { url: safeUrl } }));
        } else {
          router.push(safeUrl);
        }
      }
    } catch (e) {
      // silent
    }
  };

  const markAllAsRead = async () => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAllRead: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (e) {
      // silent
    }
  };

  const isLight = variant === 'light';

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) fetchNotifications();
        }}
        className={`interactive-btn-hover relative p-2 rounded-xl transition-all flex items-center justify-center cursor-pointer ${
          isLight
            ? 'text-slate-600 hover:text-slate-900 bg-slate-100/90 hover:bg-slate-200/90 border border-slate-200 shadow-sm'
            : 'text-slate-400 hover:text-white hover:bg-slate-800'
        }`}
        title="Notifications"
        aria-label="View Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white font-black text-[10px] rounded-full flex items-center justify-center animate-pulse shadow-md border-2 border-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2.5 w-[340px] sm:w-[420px] bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-2.5">
              <Bell className="w-4 h-4 text-teal-600" />
              <span className="text-sm font-black text-slate-900 tracking-tight">Notifications</span>
              {unreadCount > 0 ? (
                <span className="text-xs font-bold bg-teal-50 text-teal-700 px-2.5 py-0.5 rounded-full border border-teal-200">
                  {unreadCount} new
                </span>
              ) : (
                <span className="text-xs font-medium text-slate-500">
                  All caught up
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-xs font-bold text-teal-700 hover:text-teal-800 hover:bg-teal-50 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="p-10 text-center text-slate-400">
                <Bell className="w-9 h-9 mx-auto mb-2.5 opacity-30 text-slate-400" />
                <p className="text-sm font-bold text-slate-700">No notifications yet</p>
                <p className="text-xs text-slate-500 mt-1">Your personal alerts for tasks, leaves, and approvals appear here.</p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => markAsRead(n.id, n.actionUrl, n.entityType)}
                  className={`px-4 py-3.5 transition-colors cursor-pointer flex gap-3 items-start ${
                    n.isRead
                      ? 'bg-white hover:bg-slate-50 text-slate-600'
                      : 'bg-teal-50/40 hover:bg-teal-50/70 text-slate-900'
                  }`}
                >
                  <div
                    className={`w-2.5 h-2.5 mt-1.5 rounded-full shrink-0 ${
                      n.isRead ? 'bg-slate-200' : 'bg-teal-600 ring-4 ring-teal-100'
                    }`}
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-sm leading-snug ${n.isRead ? 'font-semibold text-slate-800' : 'font-extrabold text-slate-900'}`}>
                        {n.title}
                      </span>
                      <span className="text-xs text-slate-500 shrink-0 font-mono" suppressHydrationWarning>
                        {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed break-words ${n.isRead ? 'text-slate-500' : 'text-slate-700'}`}>
                      {n.message}
                    </p>
                    <div className="flex items-center justify-between pt-0.5 gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {n.entityType && (
                          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                            {n.entityType.replace(/_/g, ' ')}
                          </span>
                        )}
                        {n.category && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                            {n.category}
                          </span>
                        )}
                      </div>
                      {n.actionUrl && (
                        <span className="inline-flex items-center gap-1 text-xs text-teal-700 hover:text-teal-800 font-bold">
                          View details <ExternalLink className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
