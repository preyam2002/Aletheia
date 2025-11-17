'use client';

import { createContext, useContext, useState, useCallback, ReactNode } from 'react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  toasts: Toast[];
  showToast: (message: string, type?: ToastType) => string;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

let toastIdCounter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `toast-${toastIdCounter++}`;
    const toast: Toast = { id, message, type };
    
    setToasts((prev) => [...prev, toast]);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);

    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, showToast, removeToast }}>
      {children}
      <ToastContainer />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return context;
}

function ToastContainer() {
  const { toasts, removeToast } = useToast();

  return (
    <div className="fixed top-4 right-4 z-50 space-y-2">
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => removeToast(toast.id)}
        />
      ))}
    </div>
  );
}

function Toast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: ToastType;
  onClose: () => void;
}) {
  const styles = {
    success: 'bg-black/90 text-green-400 border-green-400 shadow-[0_0_10px_#00ff00,inset_0_0_10px_#00ff00]',
    error: 'bg-black/90 text-red-500 border-red-500 shadow-[0_0_10px_#ff0000,inset_0_0_10px_#ff0000]',
    info: 'bg-black/90 text-cyan-400 border-cyan-400 shadow-[0_0_10px_#00ffff,inset_0_0_10px_#00ffff]',
    warning: 'bg-black/90 text-yellow-400 border-yellow-400 shadow-[0_0_10px_#ffff00,inset_0_0_10px_#ffff00]',
  }[type];

  return (
    <div
      className={`cyber-mono ${styles} border-2 px-6 py-3 flex items-center gap-3 min-w-[300px] max-w-md backdrop-blur-xl`}
    >
      <span className="flex-1 text-sm font-bold">&gt; {message}</span>
      <button
        onClick={onClose}
        className="hover:scale-110 transition-transform font-bold text-xl"
      >
        ×
      </button>
    </div>
  );
}
