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
      <Card className="max-w-2xl mx-auto">
        <CardContent className="pt-12 pb-12">
          <div className="flex flex-col items-center text-center">
            <div className="border-4 border-foreground p-6 mb-6 bg-foreground">
              <Icon className="h-16 w-16 text-background" strokeWidth={3} />
            </div>

            <h3 className="brutalist-title text-3xl mb-4">{title}</h3>
            <p className="brutalist-mono text-sm uppercase opacity-60 mb-8 max-w-md">{message}</p>

            {showErrorDetails && error && (
              <div className="w-full mb-6 p-4 border-4 border-foreground bg-background">
                <p className="brutalist-mono text-xs text-left break-all">
                  {error.message}
                </p>
              </div>
            )}

            {onRetry && (
              <Button onClick={onRetry} size="lg" className="gap-2">
                <RefreshCw className="h-5 w-5" />
                {retryLabel}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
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
