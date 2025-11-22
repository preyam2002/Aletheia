"use client";

import { Badge } from "@/components/ui/badge";
import { Target } from "lucide-react";
import { MARKET_CATEGORIES } from "@/lib/categories";
import { PrivacyMode, getPrivacyBadge, formatTrader } from "@/lib/privacy";
import { MarketStatusBadge } from "./MarketStatusBadge";

interface MarketHeaderProps {
  statement: string;
  category?: string;
  privacyMode?: PrivacyMode | string;
  sealEnabled?: boolean;
  nautilusEnabled?: boolean;
  anonymizeTraders?: boolean;
  creator: string;
  isResolved: boolean;
  isOpen: boolean;
  marketType?: string;
  outcomeCount?: number;
  outcomes?: string[];
  className?: string;
}

export function MarketHeader({
  statement,
  category,
  privacyMode = PrivacyMode.PUBLIC,
  sealEnabled = false,
  nautilusEnabled = false,
  anonymizeTraders = false,
  creator,
  isResolved,
  isOpen,
  marketType,
  outcomeCount,
  outcomes,
  className = "",
}: MarketHeaderProps) {
  const categoryInfo = category
    ? MARKET_CATEGORIES.find((cat) => cat.id === category)
    : undefined;
  const CategoryIcon = categoryInfo?.icon;

  const privacyModeEnum =
    typeof privacyMode === "string"
      ? (privacyMode as PrivacyMode)
      : privacyMode;
  const privacyBadge = getPrivacyBadge(privacyModeEnum);
  const privacyConfig = {
    mode: privacyModeEnum,
    sealEnabled,
    nautilusEnabled,
    revealOnResolution: true,
    anonymizeTraders,
    encryptedFields: [],
  };

  const creatorDisplay = formatTrader(creator, privacyConfig, undefined);
  const isMultiOutcome = marketType === "multi-outcome";

  return (
    <div className={className}>
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex gap-2 flex-wrap">
          {categoryInfo && CategoryIcon && (
            <Badge
              variant="outline"
              className={`text-xs ${categoryInfo.bgColor} ${categoryInfo.color}`}
            >
              <CategoryIcon className="h-3 w-3 mr-1" />
              {categoryInfo.label}
            </Badge>
          )}
          {privacyModeEnum !== PrivacyMode.PUBLIC && (
            <Badge variant="outline" className={`text-xs ${privacyBadge.color}`}>
              {privacyBadge.label}
            </Badge>
          )}
          {isMultiOutcome && (
            <Badge variant="outline" className="text-xs">
              <Target className="h-3 w-3 mr-1" />
              {outcomeCount || outcomes?.length || 0} Outcomes
            </Badge>
          )}
          <MarketStatusBadge isResolved={isResolved} isOpen={isOpen} />
        </div>
      </div>
      <h3 className="text-base sm:text-lg font-semibold mb-2 break-words leading-tight">
        {statement}
      </h3>
      <div className="text-xs text-muted-foreground flex flex-col xs:flex-row items-start xs:items-center justify-between gap-1">
        <span className="truncate max-w-full">Created by {creatorDisplay}</span>
      </div>
    </div>
  );
}

