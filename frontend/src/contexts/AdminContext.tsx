"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { SuiClient } from '@mysten/sui/client';

interface AdminContextType {
  isAdmin: boolean;
  isTestMode: boolean;
  toggleTestMode: () => void;
  checkIsAdmin: (address: string) => Promise<boolean>;
  refreshAdminStatus: () => Promise<void>;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({ children }: { children: ReactNode }) {
  const account = useCurrentAccount();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isTestMode, setIsTestMode] = useState(false); // For testing: toggle between admin/user view

  const SUI_RPC_URL = process.env.NEXT_PUBLIC_SUI_RPC_URL || 'https://fullnode.testnet.sui.io:443';
  const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || '';
  const ADMIN_REGISTRY_ID = process.env.NEXT_PUBLIC_ADMIN_REGISTRY_ID || '';

  const checkIsAdmin = async (address: string): Promise<boolean> => {
    if (!PACKAGE_ID || !ADMIN_REGISTRY_ID) {
      console.warn('Package ID or Admin Registry ID not configured');
      return false;
    }

    try {
      const client = new SuiClient({ url: SUI_RPC_URL });

      // Get admin registry object
      const registryObject = await client.getObject({
        id: ADMIN_REGISTRY_ID,
        options: { showContent: true },
      });

      if (registryObject.data && 'content' in registryObject.data) {
        const content = registryObject.data.content as {
          fields: Record<string, any>;
        };

        // Check if user is super admin
        const superAdmin = content.fields.super_admin;
        if (superAdmin === address) {
          return true;
        }

        // Check if user is in admins table
        // Note: We can't easily query the Table on-chain, so we'll need to rely on events
        // or maintain an off-chain index. For now, we'll check super admin only.
        // In production, index AdminAdded/AdminRemoved events

        return false;
      }

      return false;
    } catch (error) {
      console.error('Error checking admin status:', error);
      return false;
    }
  };

  const refreshAdminStatus = async () => {
    if (!account?.address) {
      setIsAdmin(false);
      return;
    }

    const adminStatus = await checkIsAdmin(account.address);
    setIsAdmin(adminStatus);
  };

  const toggleTestMode = () => {
    setIsTestMode(prev => !prev);
  };

  // Refresh admin status when account changes
  useEffect(() => {
    refreshAdminStatus();
  }, [account?.address]);

  // Effective admin status (actual admin OR test mode enabled)
  const effectiveIsAdmin = isAdmin || isTestMode;

  return (
    <AdminContext.Provider
      value={{
        isAdmin: effectiveIsAdmin,
        isTestMode,
        toggleTestMode,
        checkIsAdmin,
        refreshAdminStatus,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (context === undefined) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
}
