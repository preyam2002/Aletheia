'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Search, Users, TrendingUp, Activity } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TraderCard } from '@/components/TraderCard';
import { useCurrentAccount } from '@mysten/dapp-kit';

interface Trader {
  address: string;
  username?: string;
  totalTrades: number;
  followersCount: number;
  followingCount: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function TradersPage() {
  const account = useCurrentAccount();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Trader[]>([]);
  const [topTraders, setTopTraders] = useState<Trader[]>([]);
  const [following, setFollowing] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('top');

  // Fetch top traders
  useEffect(() => {
    fetchTopTraders();
  }, []);

  // Fetch following list when user connects
  useEffect(() => {
    if (account?.address) {
      fetchFollowing();
    }
  }, [account?.address]);

  const fetchTopTraders = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/social/top-traders?limit=20`);
      const data = await response.json();
      setTopTraders(data.topTraders || []);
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

  const handleSearch = async (query: string) => {
    setSearchQuery(query);

    if (query.length < 3) {
      setSearchResults([]);
      return;
    }

    try {
      setLoading(true);
      const response = await fetch(
        `${API_URL}/social/search?query=${encodeURIComponent(query)}&limit=20`
      );
      const data = await response.json();
      setSearchResults(data.traders || []);
      setActiveTab('search');
    } catch (error) {
      console.error('Error searching traders:', error);
      setSearchResults([]);
    } finally {
      setLoading(false);
    }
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
          <div className="flex items-center gap-3 mb-2">
            <Users className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">Traders</h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Discover and follow the best prediction market traders
          </p>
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
                onChange={(e) => handleSearch(e.target.value)}
                className="pl-10"
              />
            </div>
          </CardContent>
        </Card>

        {/* Traders Tabs */}
        <Card className="glassmorphic">
          <CardContent className="p-6">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid w-full grid-cols-3 mb-6">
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

              {/* Top Traders */}
              <TabsContent value="top" className="space-y-4">
                {loading && topTraders.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading top traders...
                  </div>
                ) : topTraders.length > 0 ? (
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
                    You're not following any traders yet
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
                    No traders found for "{searchQuery}"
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
