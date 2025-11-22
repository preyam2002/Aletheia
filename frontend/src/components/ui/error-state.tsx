'use client';

import { motion } from 'framer-motion';
import { AlertCircle, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface ErrorStateProps {
  title?: string;
  message?: string;
  error?: Error;
  onRetry?: () => void;
  retryLabel?: string;
  showErrorDetails?: boolean;
  type?: 'error' | 'network' | 'not-found';
}

export function ErrorState({
  title = 'SOMETHING WENT WRONG',
  message = 'AN ERROR OCCURRED WHILE LOADING THIS CONTENT.',
  error,
  onRetry,
  retryLabel = 'TRY AGAIN',
  showErrorDetails = false,
  type = 'error',
}: ErrorStateProps) {
  const Icon = type === 'network' ? WifiOff : AlertCircle;

  return (
    <div className="w-full py-12 px-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
      >
        <Card className="max-w-2xl mx-auto border-destructive/50 bg-destructive/5">
          <CardContent className="pt-12 pb-12">
            <div className="flex flex-col items-center text-center">
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 200, damping: 15 }}
                className="border-4 border-destructive p-6 mb-6 bg-destructive"
              >
                <Icon className="h-16 w-16 text-background" strokeWidth={3} />
              </motion.div>

              <motion.h3
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="brutalist-title text-3xl mb-4 text-destructive"
              >
                {title}
              </motion.h3>
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="brutalist-mono text-sm uppercase opacity-60 mb-8 max-w-md"
              >
                {message}
              </motion.p>

              {showErrorDetails && error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  transition={{ delay: 0.4 }}
                  className="w-full mb-6 p-4 border-4 border-destructive bg-background"
                >
                  <p className="brutalist-mono text-xs text-left break-all">
                    {error.message}
                  </p>
                </motion.div>
              )}

              {onRetry && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <Button onClick={onRetry} size="lg" variant="destructive" className="gap-2">
                    <RefreshCw className="h-5 w-5" />
                    {retryLabel}
                  </Button>
                </motion.div>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

interface NetworkErrorProps {
  onRetry?: () => void;
}

export function NetworkError({ onRetry }: NetworkErrorProps) {
  return (
    <ErrorState
      title="CONNECTION LOST"
      message="UNABLE TO CONNECT TO THE SERVER. PLEASE CHECK YOUR INTERNET CONNECTION AND TRY AGAIN."
      type="network"
      onRetry={onRetry}
    />
  );
}

interface NotFoundStateProps {
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function NotFoundState({
  title = 'NOT FOUND',
  message = 'THE ITEM YOU ARE LOOKING FOR DOES NOT EXIST OR HAS BEEN REMOVED.',
  actionLabel = 'GO BACK',
  onAction,
}: NotFoundStateProps) {
  return (
    <div className="w-full py-12 px-6">
      <Card className="max-w-2xl mx-auto">
        <CardContent className="pt-12 pb-12">
          <div className="flex flex-col items-center text-center">
            <div className="brutalist-title text-9xl mb-6 opacity-20">404</div>
            <h3 className="brutalist-title text-3xl mb-4">{title}</h3>
            <p className="brutalist-mono text-sm uppercase opacity-60 mb-8 max-w-md">{message}</p>

            {onAction && (
              <Button onClick={onAction} size="lg">
                {actionLabel}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
