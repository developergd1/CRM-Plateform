'use client';

import React, { useState } from 'react';
import { useModalScroll } from '@/hooks/useModalScroll';
import { X, KeyRound, Eye, EyeOff, Sparkles, Check, Copy, ShieldCheck } from 'lucide-react';
import { EmployeeCredentialsModal } from './EmployeeCredentialsModal';

interface ResetPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: {
    id: string;
    employeeId: string;
    fullName: string;
    phone?: string;
    personalEmail?: string;
    user?: { email?: string };
    client?: { companyName?: string };
  } | null;
  onSuccess?: () => void;
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  isOpen,
  onClose,
  employee,
  onSuccess,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedCredentials, setCompletedCredentials] = useState<any>(null);

  const scrollRef = useModalScroll<HTMLDivElement>({
    isOpen,
    onClose,
  });

  if (!isOpen || !employee) return null;

  const handleGenerateRandom = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let rand = '';
    for (let i = 0; i < 6; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(`Emp#${rand}`);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword.trim()) {
      setErrorMsg('Please enter a new password or generate one.');
      return;
    }

    if (newPassword.trim().length < 4) {
      setErrorMsg('Password must be at least 4 characters long.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/employees/${employee.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword.trim() }),
      });

      const data = await res.json();
      if (res.ok) {
        if (onSuccess) onSuccess();
        setCompletedCredentials(data.credentials);
      } else {
        setErrorMsg(data.error || 'Failed to update password.');
      }
    } catch (err: any) {
      setErrorMsg('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (completedCredentials) {
    return (
      <EmployeeCredentialsModal
        isOpen={true}
        onClose={() => {
          setCompletedCredentials(null);
          onClose();
        }}
        credentials={completedCredentials}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-slate-900 my-auto flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-white border-b border-slate-200 text-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center font-bold shadow-xs">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Assign / Reset Password</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {employee.fullName} • <span className="font-mono text-teal-700 font-bold">{employee.employeeId}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="bg-rose-50 p-3.5 text-rose-700 text-sm font-semibold px-6 border-b border-rose-200 shrink-0">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleResetSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div
            ref={scrollRef}
            tabIndex={0}
            className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-sm focus:outline-none focus:ring-1 focus:ring-inset focus:ring-slate-100"
          >
          {/* Employee Identifier Reference */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-slate-600 uppercase tracking-wider">Employee Login Identifiers:</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-slate-500 block text-xs font-medium">Email ID:</span>
                <span className="font-bold text-slate-900 break-all">
                  {employee.personalEmail || employee.user?.email || 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-xs font-medium">Mobile ID:</span>
                <span className="font-bold font-mono text-slate-900">
                  {employee.phone || 'N/A'}
                </span>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-bold text-slate-800">New Password *</label>
              <button
                type="button"
                onClick={handleGenerateRandom}
                className="text-xs font-bold text-growth-teal hover:text-teal-700 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate Password</span>
              </button>
            </div>

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="Enter New Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-300/80 rounded-xl text-slate-900 font-medium placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-growth-teal text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-slate-600 mt-1.5">
              Minimum 4 characters. Employee can use this password to log in.
            </p>
          </div>

          </div>

          <div className="p-4 sm:p-5 bg-white border-t border-slate-200 flex gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold rounded-xl transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 bg-growth-teal hover:bg-growth-tealDark text-white font-bold rounded-xl shadow-glow transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {submitting ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Update Password</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
