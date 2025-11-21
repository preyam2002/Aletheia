"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { TransactionErrorDialog } from "@/components/TransactionErrorDialog";

interface TransactionErrorContextType {
  showError: (error: unknown, title?: string) => void;
}

const TransactionErrorContext = createContext<
  TransactionErrorContextType | undefined
>(undefined);

export function TransactionErrorProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [error, setError] = useState<unknown>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState<string>("Transaction Failed");

  const showError = useCallback((err: unknown, errorTitle?: string) => {
    setError(err);
    setTitle(errorTitle || "Transaction Failed");
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    // Clear error after dialog closes
    setTimeout(() => setError(null), 200);
  }, []);

  return (
    <TransactionErrorContext.Provider value={{ showError }}>
      {children}
      {error !== null && error !== undefined && (
        <TransactionErrorDialog
          open={isOpen}
          onOpenChange={setIsOpen}
          error={error}
          title={title}
        />
      )}
    </TransactionErrorContext.Provider>
  );
}

export function useTransactionError() {
  const context = useContext(TransactionErrorContext);
  if (!context) {
    throw new Error(
      "useTransactionError must be used within TransactionErrorProvider"
    );
  }
  return context;
}

