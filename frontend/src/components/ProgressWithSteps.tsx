"use client";

import { Progress } from "@/components/ui/progress";

interface ProgressWithStepsProps {
  currentStep: string;
  progress: number; // 0-100
  className?: string;
}

export function ProgressWithSteps({
  currentStep,
  progress,
  className = "",
}: ProgressWithStepsProps) {
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{currentStep}</span>
        <span className="text-muted-foreground">{progress}%</span>
      </div>
      <Progress value={progress} className="h-2" />
    </div>
  );
}






