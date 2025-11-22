"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function MarketCardSkeleton() {
  return (
    <Card className="glassmorphic overflow-visible relative h-full flex flex-col !bg-background/60">
      <CardHeader className="relative z-10 pb-3">
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex gap-2 flex-wrap">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-5 w-16" />
          </div>
        </div>
        <Skeleton className="h-6 w-full mb-2" />
        <Skeleton className="h-4 w-3/4" />
      </CardHeader>

      <CardContent className="relative z-10 space-y-3 flex-1 flex flex-col">
        <div className="grid grid-cols-2 gap-3 mb-3">
          <Card className="p-3">
            <Skeleton className="h-4 w-12 mb-2" />
            <Skeleton className="h-8 w-16 mb-1" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-1 w-full mt-2" />
          </Card>
          <Card className="p-3">
            <Skeleton className="h-4 w-12 mb-2" />
            <Skeleton className="h-8 w-16 mb-1" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-1 w-full mt-2" />
          </Card>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border/50 mt-auto">
          <Skeleton className="h-4 w-24" />
        </div>
      </CardContent>
    </Card>
  );
}

