"use client";

import { useState } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Scale, ThumbsUp, ThumbsDown, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface MarketResolutionProps {
  marketId: string;
  marketStatement: string;
}

export function MarketResolution({ marketId, marketStatement }: MarketResolutionProps) {
  const account = useCurrentAccount();
  const { toast } = useToast();
  const [proposing, setProposing] = useState(false);
  const [evidence, setEvidence] = useState({ title: '', description: '', sourceUrls: '' });

  const handlePropose = async (outcome: boolean) => {
    if (!account?.address) return;

    try {
      setProposing(true);
      const res = await fetch(`${API_URL}/api/resolutions/propose`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          marketId,
          proposedBy: account.address,
          proposedOutcome: outcome,
          evidence: {
            ...evidence,
            sourceUrls: evidence.sourceUrls.split(',').map(s => s.trim()),
          },
        }),
      });

      if (res.ok) {
        toast({ title: 'Success', description: 'Resolution proposed' });
        setEvidence({ title: '', description: '', sourceUrls: '' });
      }
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to propose resolution', variant: 'destructive' });
    } finally {
      setProposing(false);
    }
  };

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-primary" />
          Propose Resolution
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Input
          placeholder="Evidence Title"
          value={evidence.title}
          onChange={(e) => setEvidence({ ...evidence, title: e.target.value })}
        />
        <Textarea
          placeholder="Evidence Description"
          value={evidence.description}
          onChange={(e) => setEvidence({ ...evidence, description: e.target.value })}
        />
        <Input
          placeholder="Source URLs (comma-separated)"
          value={evidence.sourceUrls}
          onChange={(e) => setEvidence({ ...evidence, sourceUrls: e.target.value })}
        />
        <div className="flex gap-2">
          <Button onClick={() => handlePropose(true)} disabled={proposing} className="flex-1">
            <ThumbsUp className="h-4 w-4 mr-2" />
            Propose YES
          </Button>
          <Button onClick={() => handlePropose(false)} disabled={proposing} variant="secondary" className="flex-1">
            <ThumbsDown className="h-4 w-4 mr-2" />
            Propose NO
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
