"use client";

import { Shield, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAdmin } from '@/contexts/AdminContext';
import { motion, AnimatePresence } from 'framer-motion';

export function AdminModeToggle() {
  const { isAdmin, isTestMode, toggleTestMode } = useAdmin();

  return (
    <div className="fixed bottom-4 left-4 lg:bottom-4 lg:right-4 z-50 flex flex-col items-end gap-2 pointer-events-none">
      <AnimatePresence>
        {isAdmin && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto"
          >
            <Badge
              variant={isTestMode ? "default" : "outline"}
              className="px-3 py-1 text-xs"
            >
              {isTestMode ? (
                <><Shield className="h-3 w-3 mr-1 inline" /> Admin Mode</>
              ) : (
                <><User className="h-3 w-3 mr-1 inline" /> User Mode</>
              )}
            </Badge>
          </motion.div>
        )}
      </AnimatePresence>

      <Button
        onClick={toggleTestMode}
        variant={isTestMode ? "default" : "outline"}
        size="sm"
        className="glassmorphic hover:scale-105 transition-transform pointer-events-auto"
      >
        {isTestMode ? (
          <>
            <User className="h-4 w-4 mr-2" />
            Switch to User View
          </>
        ) : (
          <>
            <Shield className="h-4 w-4 mr-2" />
            Switch to Admin View
          </>
        )}
      </Button>
    </div>
  );
}
