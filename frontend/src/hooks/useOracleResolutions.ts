import { useState, useEffect } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export interface OracleOpinion {
  oracleId: string;
  oracleAddress: string;
  oracleName: string;
  vote: boolean | null; // true=YES, false=NO, null=UNDECIDED
  confidence: number;
  reasoning: string;
  evidence?: string;
  submittedAt: Date;
  responseTime: number; // milliseconds
}

export interface OracleResolution {
  resolutionId: string;
  marketId: string;
  marketStatement?: string;
  requestedAt: Date;
  votingDeadline: Date;
  requiredVotes: number;
  requiredConsensus: number;
  opinions: OracleOpinion[];
  status: 'pending' | 'voting' | 'resolved' | 'failed';
  finalResolution?: {
    outcome: boolean;
    consensusReached: boolean;
    votesYes: number;
    votesNo: number;
    votesUndecided: number;
    consensusPercentage: number;
    resolvedAt: Date;
  };
}

