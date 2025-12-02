"use client";

import { Badge } from "@/components/ui/badge";
import { MARKET_CATEGORIES } from "@/lib/categories";

interface CategoryBadgeProps {
  categoryId?: string;
  className?: string;
}

export function CategoryBadge({ categoryId, className = "" }: CategoryBadgeProps) {
  if (!categoryId) return null;

  const categoryInfo = MARKET_CATEGORIES.find((cat) => cat.id === categoryId);
  if (!categoryInfo) return null;

  const CategoryIcon = categoryInfo.icon;

  return (
    <Badge
      variant="outline"
      className={`text-xs ${categoryInfo.bgColor} ${categoryInfo.color} ${className}`}
    >
      {CategoryIcon && <CategoryIcon className="h-3 w-3 mr-1" />}
      {categoryInfo.label}
    </Badge>
  );
}






