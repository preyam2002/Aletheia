import { Briefcase, Bitcoin, Trophy, Film, Lightbulb, Globe, TrendingUp } from 'lucide-react';

export const MARKET_CATEGORIES = [
  {
    id: 'politics',
    label: 'Politics',
    icon: Briefcase,
    color: 'text-blue-400',
    bgColor: 'bg-blue-500/20',
  },
  {
    id: 'crypto',
    label: 'Crypto',
    icon: Bitcoin,
    color: 'text-orange-400',
    bgColor: 'bg-orange-500/20',
  },
  {
    id: 'sports',
    label: 'Sports',
    icon: Trophy,
    color: 'text-green-400',
    bgColor: 'bg-green-500/20',
  },
  {
    id: 'entertainment',
    label: 'Entertainment',
    icon: Film,
    color: 'text-purple-400',
    bgColor: 'bg-purple-500/20',
  },
  {
    id: 'science',
    label: 'Science & Tech',
    icon: Lightbulb,
    color: 'text-yellow-400',
    bgColor: 'bg-yellow-500/20',
  },
  {
    id: 'world',
    label: 'World Events',
    icon: Globe,
    color: 'text-cyan-400',
    bgColor: 'bg-cyan-500/20',
  },
  {
    id: 'other',
    label: 'Other',
    icon: TrendingUp,
    color: 'text-gray-400',
    bgColor: 'bg-gray-500/20',
  },
] as const;

export type MarketCategoryId = typeof MARKET_CATEGORIES[number]['id'];

export function getCategoryById(id: string) {
  return MARKET_CATEGORIES.find((cat) => cat.id === id) || MARKET_CATEGORIES[MARKET_CATEGORIES.length - 1]; // Default to 'other'
}
