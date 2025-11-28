import { Briefcase, Bitcoin, Trophy, Film, Lightbulb, Globe, TrendingUp, Waves } from 'lucide-react';

export const MARKET_CATEGORIES = [
  {
    id: 'politics',
    label: 'Politics',
    icon: Briefcase,
    color: 'text-chart-1',
    bgColor: 'bg-chart-1/20',
  },
  {
    id: 'crypto',
    label: 'Crypto',
    icon: Bitcoin,
    color: 'text-chart-4',
    bgColor: 'bg-chart-4/20',
  },
  {
    id: 'sports',
    label: 'Sports',
    icon: Trophy,
    color: 'text-chart-2',
    bgColor: 'bg-chart-2/20',
  },
  {
    id: 'entertainment',
    label: 'Entertainment',
    icon: Film,
    color: 'text-chart-3',
    bgColor: 'bg-chart-3/20',
  },
  {
    id: 'science',
    label: 'Science & Tech',
    icon: Lightbulb,
    color: 'text-highlight',
    bgColor: 'bg-highlight/20',
  },
  {
    id: 'world',
    label: 'World Events',
    icon: Globe,
    color: 'text-info',
    bgColor: 'bg-info/20',
  },
  {
    id: 'walrus-haulout',
    label: 'Walrus Haulout Hackathon',
    icon: Waves,
    color: 'text-primary',
    bgColor: 'bg-primary/20',
  },
  {
    id: 'other',
    label: 'Other',
    icon: TrendingUp,
    color: 'text-chart-5',
    bgColor: 'bg-chart-5/20',
  },
] as const;

