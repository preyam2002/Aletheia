import { render, screen } from '@testing-library/react';
import { MarketCard } from '@/components/MarketCard';
import { Market } from '@/hooks/useMarkets';

// Mock Next.js Link
jest.mock('next/link', () => {
  return ({ children, href }: { children: React.ReactNode; href: string }) => {
    return <a href={href}>{children}</a>;
  };
});

describe('MarketCard', () => {
  const mockBinaryMarket: Market = {
    id: 'test-market-1',
    statement: 'Will it rain tomorrow?',
    creator: '0x123',
    createdAt: Date.now() - 86400000,
    closeTime: Date.now() + 86400000,
    resolveTime: Date.now() + 86400000,
    walrusCid: 'test-cid',
    liquidityParam: 100000000000,
    qYes: 100,
    qNo: 50,
    isResolved: false,
    probabilityYes: 6667, // ~66.67%
    category: 'weather',
  };

  const mockMultiOutcomeMarket: Market = {
    ...mockBinaryMarket,
    id: 'test-market-2',
    marketType: 'multi-outcome',
    outcomes: ['Team A', 'Team B', 'Draw'],
    outcomeCount: 3,
    outcomeProbabilities: [3333, 4000, 2667],
  };

  const mockResolvedMarket: Market = {
    ...mockBinaryMarket,
    id: 'test-market-3',
    isResolved: true,
    outcome: true,
    finalProbability: 0.75,
  };

  it('should render binary market card', () => {
    render(<MarketCard market={mockBinaryMarket} />);

    expect(screen.getByText('Will it rain tomorrow?')).toBeInTheDocument();
    expect(screen.getByText(/150 total shares/i)).toBeInTheDocument();
  });

  it('should render multi-outcome market card', () => {
    render(<MarketCard market={mockMultiOutcomeMarket} />);

    expect(screen.getByText('Will it rain tomorrow?')).toBeInTheDocument();
    expect(screen.getByText('Team A')).toBeInTheDocument();
    expect(screen.getByText('Team B')).toBeInTheDocument();
    expect(screen.getByText('Draw')).toBeInTheDocument();
  });

  it('should render resolved market', () => {
    render(<MarketCard market={mockResolvedMarket} />);

    expect(screen.getByText('Will it rain tomorrow?')).toBeInTheDocument();
  });

  it('should display category badge', () => {
    // Using a valid category for the test (weather isn't in MARKET_CATEGORIES)
    const marketWithValidCategory = { ...mockBinaryMarket, category: 'politics' };
    render(<MarketCard market={marketWithValidCategory} />);

    // Category badge should be present with the label from MARKET_CATEGORIES
    expect(screen.getByText('Politics')).toBeInTheDocument();
  });

  it('should handle missing category', () => {
    const marketWithoutCategory = { ...mockBinaryMarket, category: undefined };
    render(<MarketCard market={marketWithoutCategory} />);

    expect(screen.getByText('Will it rain tomorrow?')).toBeInTheDocument();
  });
});

