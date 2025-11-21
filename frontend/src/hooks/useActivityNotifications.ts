import { useState, useEffect } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export function useActivityNotifications() {
  const account = useCurrentAccount();
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastChecked, setLastChecked] = useState<number>(0);

  useEffect(() => {
    // Load last checked time from localStorage
    const stored = localStorage.getItem(`lastChecked_${account?.address}`);
    if (stored) {
      setLastChecked(parseInt(stored));
    }
  }, [account?.address]);

  useEffect(() => {
    if (!account?.address) {
      setUnreadCount(0);
      return;
    }

    const checkNewActivity = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/social/feed/${account.address}?limit=50`
        );
        const data = await response.json();

        // Count activities newer than last checked
        const newActivities = data.activities?.filter(
          (activity: any) => activity.timestamp > lastChecked && !activity.isOwnActivity
        ) || [];

        setUnreadCount(newActivities.length);
      } catch (error) {
        console.error('Error checking new activity:', error);
      }
    };

    checkNewActivity();

    // Check every 30 seconds
    const interval = setInterval(checkNewActivity, 30000);
    return () => clearInterval(interval);
  }, [account?.address, lastChecked]);

  const markAsRead = () => {
    const now = Date.now();
    setLastChecked(now);
    setUnreadCount(0);
    if (account?.address) {
      localStorage.setItem(`lastChecked_${account.address}`, now.toString());
    }
  };

  return { unreadCount, markAsRead };
}
