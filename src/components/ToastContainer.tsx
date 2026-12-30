import React from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useWorkspace();
  if (toasts.length === 0) return null;

  const iconFor = (level: string): React.ReactNode => {
    switch (level) {
      case 'success':
        return <CheckCircle2 size={16} color="#ccec1c" />;
      case 'warning':
        return <AlertTriangle size={16} color="#ffffd4" />;
      case 'error':
        return <XCircle size={16} color="#f472b6" />;
      default:
        return <Info size={16} color="#d8b4fe" />;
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
            style={{ background: 'none', border: 'none', color: '#cdb8ea', cursor: 'pointer', padding: 0 }}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
