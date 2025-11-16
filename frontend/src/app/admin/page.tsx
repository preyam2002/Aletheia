"use client";

import { useState, useEffect } from "react";
import { useCurrentAccount, useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { motion } from "framer-motion";
import { Shield, UserPlus, UserMinus, AlertCircle, CheckCircle2, Crown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/useToast";
import { Label } from "@/components/ui/label";

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || "";
const ADMIN_REGISTRY_ID = process.env.NEXT_PUBLIC_ADMIN_REGISTRY_ID || "";

interface Admin {
  address: string;
  addedAt: number;
  isSuperAdmin: boolean;
}

export default function AdminManagementPage() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [admins, setAdmins] = useState<Admin[]>([]);
  const [newAdminAddress, setNewAdminAddress] = useState("");
  const [removeAdminAddress, setRemoveAdminAddress] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (account) {
      checkAdminStatus();
      loadAdmins();
    }
  }, [account]);

  const checkAdminStatus = async () => {
    if (!account) return;

    try {
      // In production, query the AdminRegistry to check if user is admin
      // For now, we'll use a placeholder
      setIsAdmin(false);
      setIsSuperAdmin(false);

      // TODO: Implement actual admin status check via RPC
      // const result = await suiClient.getObject({
      //   id: ADMIN_REGISTRY_ID,
      //   options: { showContent: true },
      // });
      // Check if account.address is in admins table
    } catch (error) {
      console.error("Error checking admin status:", error);
    }
  };

  const loadAdmins = async () => {
    try {
      // In production, query the AdminRegistry to get all admins
      // For now, mock data for UI demonstration
      const mockAdmins: Admin[] = [
        {
          address: "0x1234...5678",
          addedAt: Date.now() - 86400000 * 30,
          isSuperAdmin: true,
        },
      ];
      setAdmins(mockAdmins);
    } catch (error) {
      console.error("Error loading admins:", error);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    if (!newAdminAddress.startsWith("0x") || newAdminAddress.length < 10) {
      showToast("Invalid Sui address format", "error");
      return;
    }

    setIsLoading(true);

    try {
      const tx = new Transaction();

      tx.moveCall({
        target: `${PACKAGE_ID}::admin::add_admin`,
        arguments: [
          tx.object(ADMIN_REGISTRY_ID),
          tx.pure.address(newAdminAddress),
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast("Admin added successfully!", "success");
            setNewAdminAddress("");
            loadAdmins();
            setIsLoading(false);
          },
          onError: (error) => {
            console.error("Error adding admin:", error);
            showToast("Failed to add admin: " + error.message, "error");
            setIsLoading(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error:", error);
      showToast("Failed to add admin: " + error.message, "error");
      setIsLoading(false);
    }
  };

  const handleRemoveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    if (!removeAdminAddress.startsWith("0x") || removeAdminAddress.length < 10) {
      showToast("Invalid Sui address format", "error");
      return;
    }

    setIsLoading(true);

    try {
      const tx = new Transaction();

      tx.moveCall({
        target: `${PACKAGE_ID}::admin::remove_admin`,
        arguments: [
          tx.object(ADMIN_REGISTRY_ID),
          tx.pure.address(removeAdminAddress),
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast("Admin removed successfully!", "success");
            setRemoveAdminAddress("");
            loadAdmins();
            setIsLoading(false);
          },
          onError: (error) => {
            console.error("Error removing admin:", error);
            showToast("Failed to remove admin: " + error.message, "error");
            setIsLoading(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error:", error);
      showToast("Failed to remove admin: " + error.message, "error");
      setIsLoading(false);
    }
  };

  if (!account) {
    return (
      <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-4xl mx-auto">
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Please connect your wallet to access the admin panel.
            </AlertDescription>
          </Alert>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-3 mb-2">
            <Shield className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">
              Admin Management
            </h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Manage platform administrators and permissions
          </p>
        </motion.div>

        {/* Admin Status */}
        <Card className="glassmorphic mb-6">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Your Status</p>
                <div className="flex items-center gap-2">
                  {isSuperAdmin ? (
                    <Badge variant="default" className="flex items-center gap-1">
                      <Crown className="h-3 w-3" />
                      Super Admin
                    </Badge>
                  ) : isAdmin ? (
                    <Badge variant="secondary">Admin</Badge>
                  ) : (
                    <Badge variant="outline">Not Admin</Badge>
                  )}
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm text-muted-foreground mb-1">Total Admins</p>
                <p className="text-2xl font-bold font-data">{admins.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Warning for non-admins */}
        {!isAdmin && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              You do not have admin permissions. Contact the super admin to request access.
            </AlertDescription>
          </Alert>
        )}

        {/* Add Admin Form */}
        <Card className="glassmorphic mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5" />
              Add New Admin
            </CardTitle>
            <CardDescription>
              Grant admin permissions to a new address
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddAdmin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newAdminAddress">Admin Address</Label>
                <Input
                  id="newAdminAddress"
                  value={newAdminAddress}
                  onChange={(e) => setNewAdminAddress(e.target.value)}
                  placeholder="0x..."
                  disabled={!isAdmin || isLoading}
                  required
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={!isAdmin || isLoading || !newAdminAddress}
              >
                <UserPlus className="h-4 w-4 mr-2" />
                {isLoading ? "Adding..." : "Add Admin"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Remove Admin Form */}
        <Card className="glassmorphic mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserMinus className="h-5 w-5" />
              Remove Admin
            </CardTitle>
            <CardDescription>
              Revoke admin permissions from an address
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRemoveAdmin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="removeAdminAddress">Admin Address</Label>
                <Input
                  id="removeAdminAddress"
                  value={removeAdminAddress}
                  onChange={(e) => setRemoveAdminAddress(e.target.value)}
                  placeholder="0x..."
                  disabled={!isSuperAdmin || isLoading}
                  required
                />
              </div>
              <Alert variant="default" className="text-xs">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Only the super admin can remove other admins. The super admin cannot be removed.
                </AlertDescription>
              </Alert>
              <Button
                type="submit"
                variant="destructive"
                className="w-full"
                disabled={!isSuperAdmin || isLoading || !removeAdminAddress}
              >
                <UserMinus className="h-4 w-4 mr-2" />
                {isLoading ? "Removing..." : "Remove Admin"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Admin List */}
        <Card className="glassmorphic">
          <CardHeader>
            <CardTitle>Current Admins</CardTitle>
            <CardDescription>
              List of all addresses with admin permissions
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {admins.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No admins found
                </p>
              ) : (
                admins.map((admin, idx) => (
                  <motion.div
                    key={admin.address}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.1 }}
                    className="flex items-center justify-between p-4 bg-muted/30 rounded-lg border border-border"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <code className="text-sm font-mono">{admin.address}</code>
                        {admin.isSuperAdmin && (
                          <Badge variant="default" className="flex items-center gap-1">
                            <Crown className="h-3 w-3" />
                            Super Admin
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Added {new Date(admin.addedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  </motion.div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Info Section */}
        <Alert className="mt-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">
            <strong>Admin Permissions:</strong> Admins can create restricted market types including
            multi-outcome markets and price prediction markets. Super admins can additionally add and remove
            other admins from the system.
          </AlertDescription>
        </Alert>
      </div>
    </main>
  );
}
