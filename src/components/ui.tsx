import React from 'react';
import { X } from 'lucide-react';

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'amber' | 'success' | 'warn' | 'error' | 'info' | 'teal' | 'orange' | 'rose';
}) {
  return <span className={`badge badge-${tone}`}>{label}</span>;
}

export function trustTone(score: number): 'success' | 'warn' | 'error' {
  if (score >= 82) return 'success';
  if (score >= 65) return 'warn';
  return 'error';
}

export function severityTone(sev: string): 'error' | 'orange' | 'warn' | 'neutral' {
  switch (sev) {
    case 'critical':
      return 'error';
    case 'high':
      return 'orange';
    case 'medium':
      return 'warn';
    default:
      return 'neutral';
  }
}

export function Drawer({
  open,
  title,
  subtitle,
  wide,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  wide?: boolean;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`drawer-panel${wide ? ' wide' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{title}</div>
            {subtitle && <div className="text-xs muted">{subtitle}</div>}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close drawer">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  maxWidth = 760,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidth?: number;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card" style={{ maxWidth }} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{title}</div>
            {subtitle && <div className="text-xs muted">{subtitle}</div>}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close dialog">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ScoreBar({ value, color }: { value: number; color?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  const autoColor = clamped >= 85 ? '#4d7c0f' : clamped >= 65 ? '#8e4ec6' : '#c0267a';
  return (
    <div className="flex-row" style={{ gap: 6, minWidth: 96 }}>
      <div className="meter-bar" style={{ flex: 1 }}>
        <div className="meter-fill" style={{ width: `${clamped}%`, background: color ?? autoColor }} />
      </div>
      <span className="tabular mono" style={{ fontSize: 11, fontWeight: 600, minWidth: 38, textAlign: 'right' }}>
        {clamped.toFixed(clamped % 1 === 0 ? 0 : 1)}%
      </span>
    </div>
  );
}
