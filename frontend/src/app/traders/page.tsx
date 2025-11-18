'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Search, Users, TrendingUp, Activity } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { TraderCard } from '@/components/TraderCard';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { useDebounce } from '@/hooks/useDebounce';
import { Logo } from '@/components/Logo';

interface Trader {
  address: string;
  username?: string;
  totalTrades: number;
  followersCount: number;
  followingCount: number;
  mutualConnections?: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function TradersPage() {
  const account = useCurrentAccount();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Trader[]>([]);
  const [topTraders, setTopTraders] = useState<Trader[]>([]);
  const [following, setFollowing] = useState<Trader[]>([]);
  const [suggestedTraders, setSuggestedTraders] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [activeTab, setActiveTab] = useState('suggested');
  const [topTradersPage, setTopTradersPage] = useState(1);
  const [hasMoreTopTraders, setHasMoreTopTraders] = useState(true);

  // Debounce search query
  const debouncedSearchQuery = useDebounce(searchQuery, 500);

  // Set page title
  useEffect(() => {
    document.title = 'Traders | Aletheia';
  }, []);

  // Fetch top traders
  useEffect(() => {
    fetchTopTraders();
  }, []);

  // Fetch following list when user connects
  useEffect(() => {
    if (account?.address) {
      fetchFollowing();
      fetchSuggestedTraders();
    }
  }, [account?.address]);

  // Handle debounced search
  useEffect(() => {
    if (debouncedSearchQuery.length >= 3) {
      performSearch(debouncedSearchQuery);
    } else {
      setSearchResults([]);
    }
  }, [debouncedSearchQuery]);

  const fetchTopTraders = async (page = 1) => {
    try {
      setLoading(page === 1);
      const limit = 20;
      const response = await fetch(`${API_URL}/social/top-traders?limit=${limit}`);
      const data = await response.json();

      if (page === 1) {
        setTopTraders(data.topTraders || []);
      } else {
        setTopTraders(prev => [...prev, ...(data.topTraders || [])]);
      }

      setHasMoreTopTraders((data.topTraders || []).length === limit);
    } catch (error) {
      console.error('Error fetching top traders:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchFollowing = async () => {
    if (!account?.address) return;

    try {
      const response = await fetch(`${API_URL}/social/following/${account.address}?limit=50`);
      const data = await response.json();
      setFollowing(data.following || []);
    } catch (error) {
      console.error('Error fetching following:', error);
    }
  };

  const fetchSuggestedTraders = async () => {
    if (!account?.address) return;

    try {
      const response = await fetch(`${API_URL}/social/suggested-traders/${account.address}?limit=15`);
      const data = await response.json();
      setSuggestedTraders(data.traders || []);
    } catch (error) {
      console.error('Error fetching suggested traders:', error);
    }
  };

  const performSearch = async (query: string) => {
    try {
      setSearching(true);
      const response = await fetch(
        `${API_URL}/social/search?query=${encodeURIComponent(query)}&limit=20`
      );
      const data = await response.json();
      setSearchResults(data.traders || []);
      if (data.traders && data.traders.length > 0) {
        setActiveTab('search');
      }
    } catch (error) {
      console.error('Error searching traders:', error);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleLoadMoreTopTraders = () => {
    const nextPage = topTradersPage + 1;
    setTopTradersPage(nextPage);
    fetchTopTraders(nextPage);
  };

  const handleFollowChange = () => {
    // Refresh following list when a follow/unfollow action occurs
    if (account?.address) {
      fetchFollowing();
    }
    fetchTopTraders(); // Refresh top traders to update counts
  };

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-4 mb-2">
            <Logo size="md" animated={true} />
            <div>
              <div className="flex items-center gap-3">
                <Users className="h-6 w-6 md:h-8 md:w-8 text-primary" />
                <h1 className="text-3xl md:text-4xl font-bold gradient-text-animated">Traders</h1>
              </div>
              <p className="text-base md:text-lg text-muted-foreground mt-1">
                Discover and follow the best prediction market traders
              </p>
            </div>
          </div>
        </motion.div>

        {/* Search Bar */}
        <Card className="glassmorphic mb-6">
          <CardContent className="p-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search traders by address or username..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
              {searching && (
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Traders Tabs */}
        <Card className="glassmorphic">
          <CardContent className="p-6">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 mb-6">
                <TabsTrigger value="suggested" className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Suggested
                </TabsTrigger>
                <TabsTrigger value="top" className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Top Traders
                </TabsTrigger>
                <TabsTrigger value="following" className="flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  Following
                </TabsTrigger>
                <TabsTrigger value="search" className="flex items-center gap-2">
                  <Search className="h-4 w-4" />
                  Search Results
                </TabsTrigger>
              </TabsList>

              {/* Suggested Traders */}
              <TabsContent value="suggested" className="space-y-4">
                {!account ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Connect your wallet to see suggested traders
                  </div>
                ) : suggestedTraders.length > 0 ? (
                  <>
                    <div className="mb-4 p-4 rounded-lg bg-primary/10 border border-primary/20">
                      <p className="text-sm text-muted-foreground">
                        Suggested based on your network and trading activity
                      </p>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      {suggestedTraders.map((trader) => (
                        <TraderCard
                          key={trader.address}
                          trader={trader}
                          currentUserAddress={account?.address}
                          onFollowChange={() => {
                            handleFollowChange();
                            fetchSuggestedTraders(); // Refresh suggestions
                          }}
                          showMutualConnections={trader.mutualConnections}
                        />
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <p className="mb-2">No suggestions available yet</p>
                    <p className="text-sm">Follow some traders to get personalized recommendations</p>
                  </div>
                )}
              </TabsContent>

              {/* Top Traders */}
              <TabsContent value="top" className="space-y-4">
                {loading && topTraders.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading top traders...
                  </div>
                ) : topTraders.length > 0 ? (
                  <>
                    <div className="grid gap-4 md:grid-cols-2">
                      {topTraders.map((trader) => (
                        <TraderCard
                          key={trader.address}
                          trader={trader}
                          currentUserAddress={account?.address}
                          onFollowChange={handleFollowChange}
                        />
                      ))}
                    </div>
                    {hasMoreTopTraders && (
                      <div className="text-center pt-4">
                        <Button
                          variant="outline"
                          onClick={handleLoadMoreTopTraders}
                          disabled={loading}
                        >
                          {loading ? 'Loading...' : 'Load More'}
                        </Button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No traders found
                  </div>
                )}
              </TabsContent>

              {/* Following */}
              <TabsContent value="following" className="space-y-4">
                {!account ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Connect your wallet to see who you're following
                  </div>
                ) : following.length > 0 ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {following.map((trader) => (
                      <TraderCard
                        key={trader.address}
                        trader={trader}
                        currentUserAddress={account?.address}
                        onFollowChange={handleFollowChange}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    You&apos;re not following any traders yet
                  </div>
                )}
              </TabsContent>

              {/* Search Results */}
              <TabsContent value="search" className="space-y-4">
                {searchQuery.length < 3 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Enter at least 3 characters to search
                  </div>
                ) : loading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Searching...
                  </div>
                ) : searchResults.length > 0 ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {searchResults.map((trader) => (
                      <TraderCard
                        key={trader.address}
                        trader={trader}
                        currentUserAddress={account?.address}
                        onFollowChange={handleFollowChange}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No traders found for &quot;{searchQuery}&quot;
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
