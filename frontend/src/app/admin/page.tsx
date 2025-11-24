"use client";

import { useState, useEffect } from "react";
import { useCurrentAccount, useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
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
      if (!ADMIN_REGISTRY_ID) {
        console.warn("ADMIN_REGISTRY_ID not configured");
        setIsAdmin(false);
        setIsSuperAdmin(false);
        return;
      }

      const suiClient = new SuiClient({ url: getFullnodeUrl('testnet') });
      
      // Get admin registry object
      const registryObject = await suiClient.getObject({
        id: ADMIN_REGISTRY_ID,
        options: { showContent: true },
      });

      if (registryObject.data && 'content' in registryObject.data) {
        const content = registryObject.data.content as {
          fields: Record<string, any>;
        };

        // Check if user is super admin
        const superAdmin = content.fields.super_admin;
        const isSuper = superAdmin === account.address;
        setIsSuperAdmin(isSuper);

        // Note: We can't easily query the Table on-chain to check if user is in admins table.
        // In production, this should be done by indexing AdminAdded/AdminRemoved events off-chain.
        // For now, we check super admin status only.
        // If the user is super admin, they are also an admin.
        setIsAdmin(isSuper);
      } else {
        setIsAdmin(false);
        setIsSuperAdmin(false);
      }
    } catch (error) {
      console.error("Error checking admin status:", error);
      setIsAdmin(false);
      setIsSuperAdmin(false);
    }
  };

  const loadAdmins = async () => {
    if (!ADMIN_REGISTRY_ID) {
      console.error("ADMIN_REGISTRY_ID not configured");
      setAdmins([]);
      return;
    }

    try {
      // Query AdminRegistry from blockchain
      // Note: The AdminRegistry contract doesn't expose a way to iterate the admins table
      // In production, admins should be indexed off-chain from AdminAdded/AdminRemoved events
      // For now, we'll query the registry object to get the super admin at minimum
      const network = (process.env.NEXT_PUBLIC_SUI_NETWORK || "testnet") as "mainnet" | "testnet" | "devnet" | "localnet";
      const rpcUrl = process.env.NEXT_PUBLIC_SUI_RPC_URL || getFullnodeUrl(network);
      const suiClient = new SuiClient({ url: rpcUrl });

      const registryObject = await suiClient.getObject({
        id: ADMIN_REGISTRY_ID,
        options: { showContent: true },
      });

      const admins: Admin[] = [];

      if (registryObject.data && "content" in registryObject.data) {
        const content = registryObject.data.content as {
          fields: Record<string, any>;
        };

        // Get super admin
        const superAdmin = content.fields.super_admin;
        if (superAdmin) {
          admins.push({
            address: superAdmin,
            addedAt: Date.now(), // Super admin created at deployment
            isSuperAdmin: true,
          });
        }

        // Note: To get all admins, we would need to:
        // 1. Query AdminAdded events from the blockchain
        // 2. Query AdminRemoved events to filter out removed admins
        // 3. Maintain an off-chain index (recommended for production)
        // For now, only the super admin is shown
      }

      setAdmins(admins);
    } catch (error) {
      console.error("Error loading admins:", error);
      setAdmins([]);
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
        { transaction: tx as any },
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
        { transaction: tx as any },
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
      <>
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Please connect your wallet to access the admin panel.
            </AlertDescription>
          </Alert>
      </>
    );
  }

  return (
    <>

        {/* Admin Status */}
        <Card className="mb-6">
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
        <Card className="mb-6">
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
        <Card className="mb-6">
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
        <Card className="">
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
    </>
  );
}
