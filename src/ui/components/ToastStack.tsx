import type { NotificationToast } from '../../engine/types';

interface ToastStackProps {
  toasts: NotificationToast[];
}

export function ToastStack({ toasts }: ToastStackProps) {
  if (toasts.length === 0) return null;
  return (
    <div className="pv-toasts" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`pv-toast${t.kind === 'warning' ? ' warning' : ''}`}>
          <strong>{t.title}</strong>
          <div>{t.message}</div>
        </div>
      ))}
    </div>
  );
}
