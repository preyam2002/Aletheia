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
  title = 'Something went wrong',
  message = 'An error occurred while loading this content.',
  error,
  onRetry,
  retryLabel = 'Try Again',
  showErrorDetails = false,
  type = 'error',
}: ErrorStateProps) {
  const Icon = type === 'network' ? WifiOff : AlertCircle;
  const iconColor = type === 'network' ? 'text-warning' : 'text-destructive';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="w-full py-12 px-6"
    >
      <Card className="max-w-2xl mx-auto glassmorphic border-border/50">
        <CardContent className="pt-12 pb-12">
          <div className="flex flex-col items-center text-center">
            <motion.div
              animate={{
                scale: [1, 1.1, 1],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              <Icon className={`h-16 w-16 ${iconColor} mb-6`} />
            </motion.div>

            <h3 className="text-2xl font-bold text-foreground mb-3">{title}</h3>
            <p className="text-muted-foreground mb-6 max-w-md">{message}</p>

            {showErrorDetails && error && (
              <div className="w-full mb-6 p-4 bg-destructive/10 border border-destructive/30 rounded-lg">
                <p className="text-sm font-mono text-destructive text-left break-all">
                  {error.message}
                </p>
              </div>
            )}

            {onRetry && (
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <Button onClick={onRetry} size="lg" className="gap-2">
                  <RefreshCw className="h-5 w-5" />
                  {retryLabel}
                </Button>
              </motion.div>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

interface NetworkErrorProps {
  onRetry?: () => void;
}

export function NetworkError({ onRetry }: NetworkErrorProps) {
  return (
    <ErrorState
      title="Connection Lost"
      message="Unable to connect to the server. Please check your internet connection and try again."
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
  title = 'Not Found',
  message = 'The item you are looking for does not exist or has been removed.',
  actionLabel = 'Go Back',
  onAction,
}: NotFoundStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="w-full py-12 px-6"
    >
      <Card className="max-w-2xl mx-auto glassmorphic border-border/50">
        <CardContent className="pt-12 pb-12">
          <div className="flex flex-col items-center text-center">
            <div className="text-8xl font-bold text-muted-foreground/20 mb-6">404</div>
            <h3 className="text-2xl font-bold text-foreground mb-3">{title}</h3>
            <p className="text-muted-foreground mb-6 max-w-md">{message}</p>

            {onAction && (
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <Button onClick={onAction} size="lg">
                  {actionLabel}
                </Button>
              </motion.div>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
