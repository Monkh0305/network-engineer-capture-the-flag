import React from 'react';

export function WorkspaceButton({ variant = 'secondary', className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'quiet' }) {
  return <button type="button" {...props} className={`ws-button ws-button-${variant} ${className}`} />;
}

export function WorkspaceProgress({ value, label }: { value: number; label: string }) {
  const percent = Math.max(0, Math.min(100, value));
  return <div className="ws-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div>;
}

export function WorkspaceFeedback({ title, children, error = false }: { title: string; children?: React.ReactNode; error?: boolean }) {
  return <div className={`ws-feedback ${error ? 'ws-feedback-error' : ''}`} role={error ? 'alert' : 'status'}><strong>{title}</strong>{children}</div>;
}
