"use client";

import { useState, useEffect } from "react";
import { useCurrentAccount, useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Wallet, TrendingUp, DollarSign, Info, Sparkles, ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { useToast } from "@/hooks/useToast";

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || "";
const VAULT_REGISTRY_ID = process.env.NEXT_PUBLIC_VAULT_REGISTRY_ID || "";
const VAULT_BALANCE_ID = process.env.NEXT_PUBLIC_VAULT_BALANCE_ID || "";

interface DepositPosition {
  id: string;
  principal: number;
  yieldEarned: number;
  depositedAt: number;
}

export default function YieldPage() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [position, setPosition] = useState<DepositPosition | null>(null);
  const [currentAPR, setCurrentAPR] = useState(5.0); // 5% default
  const [totalDeposited, setTotalDeposited] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Simulate position updates (in production, fetch from chain)
  useEffect(() => {
    if (account) {
      // Mock position data
      setPosition({
        id: "0x123...",
        principal: 1000,
        yieldEarned: 50,
        depositedAt: Date.now() - 30 * 24 * 60 * 60 * 1000, // 30 days ago
      });
    }
  }, [account]);

  const calculatePendingYield = (): number => {
    if (!position) return 0;

    const timeElapsed = Date.now() - position.depositedAt;
    const yearInMs = 365 * 24 * 60 * 60 * 1000;
    const timeInYears = timeElapsed / yearInMs;

    return position.principal * (currentAPR / 100) * timeInYears;
  };

  const handleDeposit = async () => {
    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    if (!depositAmount || parseFloat(depositAmount) <= 0) {
      showToast("Please enter a valid deposit amount", "error");
      return;
    }

    setIsLoading(true);

    try {
      const tx = new Transaction();

      const amountInMist = Math.floor(parseFloat(depositAmount) * 1_000_000_000);
      const [depositCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(amountInMist)]);

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(20_000_000); // 0.02 SUI

      tx.moveCall({
        target: `${PACKAGE_ID}::yield_vault::deposit`,
        arguments: [
          tx.object(VAULT_REGISTRY_ID),
          tx.object(VAULT_BALANCE_ID),
          depositCoin,
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast(`Successfully deposited ${depositAmount} SUI!`, "success");
            setDepositAmount("");
            setIsLoading(false);
          },
          onError: (error) => {
            console.error("Error depositing:", error);
            showToast("Failed to deposit: " + error.message, "error");
            setIsLoading(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error:", error);
      showToast("Failed to deposit: " + error.message, "error");
      setIsLoading(false);
    }
  };

  const handleClaimYield = async () => {
    if (!account || !position) {
      showToast("No position found", "error");
      return;
    }

    setIsLoading(true);

    try {
      const tx = new Transaction();

      tx.moveCall({
        target: `${PACKAGE_ID}::yield_vault::claim_yield`,
        arguments: [
          tx.object(VAULT_REGISTRY_ID),
          tx.object(VAULT_BALANCE_ID),
          tx.object(position.id),
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast("Yield claimed successfully!", "success");
            setIsLoading(false);
          },
          onError: (error) => {
            console.error("Error claiming yield:", error);
            showToast("Failed to claim yield: " + error.message, "error");
            setIsLoading(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error:", error);
      showToast("Failed to claim yield: " + error.message, "error");
      setIsLoading(false);
    }
  };

  const handleWithdraw = async () => {
    if (!account || !position) {
      showToast("No position found", "error");
      return;
    }

    if (!withdrawAmount || parseFloat(withdrawAmount) <= 0) {
      showToast("Please enter a valid withdraw amount", "error");
      return;
    }

    setIsLoading(true);

    try {
      const tx = new Transaction();

      const amountInMist = Math.floor(parseFloat(withdrawAmount) * 1_000_000_000);

      if (parseFloat(withdrawAmount) >= position.principal / 1_000_000_000) {
        // Full withdrawal
        tx.moveCall({
          target: `${PACKAGE_ID}::yield_vault::withdraw`,
          arguments: [
            tx.object(VAULT_REGISTRY_ID),
            tx.object(VAULT_BALANCE_ID),
            tx.object(position.id),
          ],
        });
      } else {
        // Partial withdrawal
        tx.moveCall({
          target: `${PACKAGE_ID}::yield_vault::withdraw_partial`,
          arguments: [
            tx.object(VAULT_REGISTRY_ID),
            tx.object(VAULT_BALANCE_ID),
            tx.object(position.id),
            tx.pure.u64(amountInMist),
          ],
        });
      }

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast(`Successfully withdrew ${withdrawAmount} SUI!`, "success");
            setWithdrawAmount("");
            setIsLoading(false);
          },
          onError: (error) => {
            console.error("Error withdrawing:", error);
            showToast("Failed to withdraw: " + error.message, "error");
            setIsLoading(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error:", error);
      showToast("Failed to withdraw: " + error.message, "error");
      setIsLoading(false);
    }
  };

  const pendingYield = calculatePendingYield();
  const totalValue = position ? position.principal + position.yieldEarned + pendingYield : 0;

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
            <Sparkles className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">
              Yield Vault
            </h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Deposit SUI and earn {currentAPR}% APR through Suilend
          </p>
        </motion.div>

        {/* Stats Overview */}
        <div className="grid md:grid-cols-3 gap-4 mb-6">
          <Card className="">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-primary/20 rounded-lg">
                  <TrendingUp className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Current APR</p>
                  <p className="text-2xl font-bold font-data">{currentAPR}%</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-green-500/20 rounded-lg">
                  <Wallet className="h-5 w-5 text-green-500" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Your Deposit</p>
                  <p className="text-2xl font-bold font-data">
                    {position ? (position.principal / 1_000_000_000).toFixed(2) : "0.00"} SUI
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-yellow-500/20 rounded-lg">
                  <DollarSign className="h-5 w-5 text-yellow-500" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Yield Earned</p>
                  <p className="text-2xl font-bold font-data text-yellow-500">
                    {position ? ((position.yieldEarned + pendingYield) / 1_000_000_000).toFixed(4) : "0.0000"} SUI
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Left - Deposit/Withdraw */}
          <Card className="">
            <CardHeader>
              <CardTitle>Manage Position</CardTitle>
              <CardDescription>
                Deposit SUI to earn yield or withdraw your funds
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="deposit" className="space-y-4">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="deposit">
                    <ArrowDownToLine className="h-4 w-4 mr-2" />
                    Deposit
                  </TabsTrigger>
                  <TabsTrigger value="withdraw">
                    <ArrowUpFromLine className="h-4 w-4 mr-2" />
                    Withdraw
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="deposit" className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="depositAmount">Deposit Amount (SUI)</Label>
                    <Input
                      id="depositAmount"
                      type="number"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      placeholder="Enter amount"
                      min="0.1"
                      step="0.1"
                      disabled={isLoading}
                    />
                    <p className="text-xs text-muted-foreground">
                      Estimated yearly yield: {(parseFloat(depositAmount || "0") * currentAPR / 100).toFixed(2)} SUI
                    </p>
                  </div>

                  <Button
                    onClick={handleDeposit}
                    className="w-full"
                    disabled={!account || isLoading || !depositAmount}
                  >
                    {isLoading ? "Processing..." : "Deposit SUI"}
                  </Button>

                  <Alert>
                    <Info className="h-4 w-4" />
                    <AlertDescription className="text-xs">
                      Your SUI is deposited into Suilend protocol to earn yield. You can withdraw anytime.
                    </AlertDescription>
                  </Alert>
                </TabsContent>

                <TabsContent value="withdraw" className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="withdrawAmount">Withdraw Amount (SUI)</Label>
                    <Input
                      id="withdrawAmount"
                      type="number"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="Enter amount"
                      min="0.1"
                      step="0.1"
                      disabled={isLoading || !position}
                    />
                    <p className="text-xs text-muted-foreground">
                      Available: {position ? (position.principal / 1_000_000_000).toFixed(2) : "0.00"} SUI
                    </p>
                  </div>

                  <Button
                    onClick={handleWithdraw}
                    className="w-full"
                    variant="outline"
                    disabled={!account || isLoading || !withdrawAmount || !position}
                  >
                    {isLoading ? "Processing..." : "Withdraw SUI"}
                  </Button>

                  {position && (
                    <div className="p-3 bg-muted/30 rounded-lg text-xs">
                      <p className="text-muted-foreground mb-1">Including pending yield</p>
                      <p className="font-data font-semibold">
                        Total withdrawal: {((parseFloat(withdrawAmount || "0") * 1_000_000_000 + pendingYield) / 1_000_000_000).toFixed(4)} SUI
                      </p>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Right - Position Overview */}
          <div className="space-y-6">
            <Card className="">
              <CardHeader>
                <CardTitle>Your Position</CardTitle>
                <CardDescription>
                  Overview of your deposited funds and earnings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {position ? (
                  <>
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Principal</span>
                        <span className="font-data font-semibold">
                          {(position.principal / 1_000_000_000).toFixed(2)} SUI
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Claimed Yield</span>
                        <span className="font-data font-semibold text-green-500">
                          +{(position.yieldEarned / 1_000_000_000).toFixed(4)} SUI
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Pending Yield</span>
                        <span className="font-data font-semibold text-yellow-500">
                          +{(pendingYield / 1_000_000_000).toFixed(4)} SUI
                        </span>
                      </div>

                      <div className="pt-3 border-t border-border">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-sm font-semibold">Total Value</span>
                          <span className="text-xl font-data font-bold">
                            {(totalValue / 1_000_000_000).toFixed(4)} SUI
                          </span>
                        </div>
                        <Progress
                          value={((position.yieldEarned + pendingYield) / totalValue) * 100}
                          className="h-2"
                        />
                        <p className="text-xs text-muted-foreground mt-1">
                          {(((position.yieldEarned + pendingYield) / position.principal) * 100).toFixed(2)}% total return
                        </p>
                      </div>
                    </div>

                    <Button
                      onClick={handleClaimYield}
                      variant="outline"
                      className="w-full"
                      disabled={isLoading || pendingYield === 0}
                    >
                      <DollarSign className="h-4 w-4 mr-2" />
                      Claim Pending Yield
                    </Button>

                    <div className="text-xs text-muted-foreground space-y-1">
                      <p>Deposited: {new Date(position.depositedAt).toLocaleDateString()}</p>
                      <p>Duration: {Math.floor((Date.now() - position.depositedAt) / (24 * 60 * 60 * 1000))} days</p>
                    </div>
                  </>
                ) : (
                  <Alert>
                    <Info className="h-4 w-4" />
                    <AlertDescription>
                      You don&apos;t have any deposits yet. Deposit SUI to start earning yield!
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {/* APR Info */}
            <Card className="">
              <CardHeader>
                <CardTitle className="text-base">How It Works</CardTitle>
              </CardHeader>
              <CardContent className="text-xs space-y-2 text-muted-foreground">
                <p>1. Deposit your SUI into the vault</p>
                <p>2. Your SUI is deposited into Suilend lending protocol</p>
                <p>3. Earn {currentAPR}% APR on your deposit</p>
                <p>4. Claim yield anytime or withdraw your SUI</p>
                <p>5. No lockup period - withdraw whenever you want</p>

                <Alert className="mt-3">
                  <Sparkles className="h-3 w-3" />
                  <AlertDescription className="text-xs">
                    <strong>Bonus:</strong> Use deposited funds as collateral for prediction markets while still earning yield!
                  </AlertDescription>
                </Alert>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
}
