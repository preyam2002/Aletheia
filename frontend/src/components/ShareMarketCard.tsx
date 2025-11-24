"use client";

import { Button } from '@/components/ui/button';
import { Share2, Download, Twitter, Facebook, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';

interface ShareMarketCardProps {
  marketId: string;
  statement: string;
  probability: number;
  category?: string;
}

export function ShareMarketCard({ marketId, statement, probability, category }: ShareMarketCardProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const shareUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/market/${marketId}`;
  const shareText = `${statement} - Currently at ${(probability / 100).toFixed(1)}% on Aletheia Markets`;

  const copyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast({ title: 'Copied!', description: 'Link copied to clipboard' });
    setTimeout(() => setCopied(false), 2000);
  };

  const shareTwitter = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
    window.open(url, '_blank');
  };

  const shareFacebook = () => {
    const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
    window.open(url, '_blank');
  };

  const shareNative = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: statement, text: shareText, url: shareUrl });
      } catch (error) {
        console.error('Error sharing:', error);
      }
    } else {
      copyLink();
    }
  };

  return (
    <div className="flex gap-2 flex-wrap">
      <Button size="sm" variant="outline" onClick={shareNative}>
        <Share2 className="h-4 w-4 mr-2" />
        Share
      </Button>
      <Button size="sm" variant="outline" onClick={copyLink}>
        {copied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
        Copy Link
      </Button>
      <Button size="sm" variant="outline" onClick={shareTwitter}>
        <Twitter className="h-4 w-4 mr-2" />
        Twitter
      </Button>
      <Button size="sm" variant="outline" onClick={shareFacebook}>
        <Facebook className="h-4 w-4 mr-2" />
        Facebook
      </Button>
    </div>
  );
}
