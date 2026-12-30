import React from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useWorkspace();
  if (toasts.length === 0) return null;

  const iconFor = (level: string): React.ReactNode => {
    switch (level) {
      case 'success':
        return <CheckCircle2 size={16} color="#4ade80" />;
      case 'warning':
        return <AlertTriangle size={16} color="#fbbf24" />;
      case 'error':
        return <XCircle size={16} color="#f87171" />;
      default:
        return <Info size={16} color="#60a5fa" />;
    }
  };

  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast-item">
          <div style={{ marginTop: 1 }}>{iconFor(t.level)}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="toast-title">{t.title}</div>
            {t.message && <div className="toast-msg">{t.message}</div>}
          </div>
          <button
            onClick={() => dismissToast(t.id)}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
