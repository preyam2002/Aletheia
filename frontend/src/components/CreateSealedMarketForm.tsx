"use client";

import { useState } from "react";
import {
  useCurrentAccount,
  useSuiClient,
  useSignAndExecuteTransaction,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { getAllowlistedKeyServers, retrieveKeyServers } from "@mysten/seal";
import { useTransactionError } from "@/contexts/TransactionErrorContext";
import {
  isTransactionSuccessful,
  extractTransactionResultError,
} from "@/lib/utils";

const SEALED_LMSR_PACKAGE_ID =
  process.env.NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID ||
  process.env.NEXT_PUBLIC_PACKAGE_ID;
const WALRUS_PUBLISHER = process.env.NEXT_PUBLIC_WALRUS_PUBLISHER;

export default function CreateSealedMarketForm() {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutate: signAndExecuteTransaction } = useSignAndExecuteTransaction();
  const { showError: showTransactionError } = useTransactionError();

  const [statement, setStatement] = useState("");
  // Calculate default dates: close in 10 minutes, resolve in 15 minutes
  const getDefaultDates = () => {
    const now = new Date();
    const closeDateTime = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes from now
    const resolveDateTime = new Date(now.getTime() + 15 * 60 * 1000); // 15 minutes from now
    // Format for datetime-local input: YYYY-MM-DDTHH:mm
    const formatForInput = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const hours = String(date.getHours()).padStart(2, "0");
      const minutes = String(date.getMinutes()).padStart(2, "0");
      return `${year}-${month}-${day}T${hours}:${minutes}`;
    };
    return {
      closeDate: formatForInput(closeDateTime),
      resolveDate: formatForInput(resolveDateTime),
    };
  };

  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("crypto");
  const defaultDates = getDefaultDates();
  const [closeDate, setCloseDate] = useState(defaultDates.closeDate);
  const [resolveDate, setResolveDate] = useState(defaultDates.resolveDate);
  const [liquidityParam, setLiquidityParam] = useState("1"); // Default b=1
  const [initialFunding, setInitialFunding] = useState("1"); // Default sui=1
  const [threshold, setThreshold] = useState("2");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      console.log("🔒 Creating sealed market...");

      // Validate dates
      const closeTime = new Date(closeDate).getTime();
      const resolveTime = new Date(resolveDate).getTime();

      if (resolveTime <= closeTime) {
        throw new Error("Resolve time must be after close time");
      }

      // Get SEAL key servers from network
      console.log("🔑 Fetching SEAL key servers...");
      const network = process.env.NEXT_PUBLIC_SUI_NETWORK || "testnet";
      const sealNetwork = network === "mainnet" ? "mainnet" : "testnet";

      const keyServerObjectIds = getAllowlistedKeyServers(sealNetwork as any);
      const keyServers = await retrieveKeyServers({
        objectIds: keyServerObjectIds,
        client: suiClient,
      });

      if (keyServers.length === 0) {
        throw new Error("No SEAL key servers available");
      }

      console.log(`Found ${keyServers.length} SEAL key servers`);

      // Extract key server addresses and public keys
      const keyServerAddresses: string[] = [];
      const publicKeys: Uint8Array[] = [];

      // Use first 3 key servers
      const serversToUse = Math.min(3, keyServers.length);
      for (let i = 0; i < serversToUse; i++) {
        const server = keyServers[i];
        // Convert Uint8Array objectId to hex string
        const objectIdBytes = keyServerObjectIds[i];
        const objectIdHex = Array.from(objectIdBytes)
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        keyServerAddresses.push("0x" + objectIdHex);

        // Extract public key from key server object
        // The public key should be available in the server object from SEAL SDK
        if (!server || typeof server !== "object") {
          throw new Error(`Invalid key server object at index ${i}`);
        }

        // Try to get public key from server object
        // The structure depends on SEAL SDK implementation
        let publicKey: Uint8Array | undefined;

        if ("publicKey" in server && server.publicKey instanceof Uint8Array) {
          publicKey = server.publicKey;
        } else if (
          "public_key" in server &&
          server.public_key instanceof Uint8Array
        ) {
          publicKey = server.public_key;
        } else if ("key" in server && server.key instanceof Uint8Array) {
          publicKey = server.key;
        }

        if (!publicKey || publicKey.length !== 48) {
          throw new Error(
            `Failed to extract valid public key (48-byte BLS12-381 G1 point) from key server at index ${i}. ` +
              `Key server object structure may have changed. Please check SEAL SDK documentation.`
          );
        }

        publicKeys.push(publicKey);
      }

      // Upload metadata to Walrus
      console.log("📤 Uploading metadata to Walrus...");
      const metadata = {
        statement,
        description,
        category,
        privacyMode: "private",
        sealEnabled: true,
        createdAt: Date.now(),
      };

      const walrusResponse = await fetch(`${WALRUS_PUBLISHER}/v1/store`, {
        method: "PUT",
        body: JSON.stringify(metadata),
      });

      if (!walrusResponse.ok) {
        throw new Error("Failed to upload to Walrus");
      }

      const walrusData = await walrusResponse.json();
      const walrusCid =
        walrusData.newlyCreated?.blobObject?.blobId ||
        walrusData.alreadyCertified?.blobId;

      if (!walrusCid) {
        throw new Error("No blob ID returned from Walrus");
      }

      console.log(`✅ Uploaded to Walrus: ${walrusCid}`);

      // Build transaction
      console.log("📝 Building transaction...");
      const tx = new Transaction();

      // Split coins for funding
      const liquidityMist = parseFloat(liquidityParam) * 1_000_000_000;
      const fundingMist = parseFloat(initialFunding) * 1_000_000_000;

      const [fundingCoin] = tx.splitCoins(tx.gas, [fundingMist]);

      // Create sealed market
      tx.moveCall({
        target: `${SEALED_LMSR_PACKAGE_ID}::sealed_lmsr::create_sealed_market`,
        arguments: [
          tx.pure.string(statement),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusCid),
          tx.pure.u64(liquidityMist),
          fundingCoin,
          tx.pure.vector("address", keyServerAddresses),
          tx.pure.vector(
            "vector<u8>",
            publicKeys.map((pk) => Array.from(pk))
          ),
          tx.pure.u8(parseInt(threshold)),
        ],
      });

      console.log("✍️ Signing and executing transaction...");

      // Execute transaction
      signAndExecuteTransaction(
        {
          transaction: tx,
        },
        {
          onSuccess: (result) => {
            console.log("Transaction result:", result);

            // Check if transaction actually succeeded
            if (!isTransactionSuccessful(result)) {
              const errorMessage =
                extractTransactionResultError(result) ||
                "Transaction failed on-chain";
              console.error("❌ Transaction failed on-chain:", errorMessage);
              showTransactionError(
                new Error(errorMessage),
                "Transaction Failed - Create Sealed Market"
              );
              setIsLoading(false);
              return;
            }

            console.log("✅ Sealed market created successfully");
            setIsLoading(false);

            // Reset form
            setStatement("");
            setDescription("");
            setCloseDate("");
            setResolveDate("");

            alert("Sealed market created successfully! 🔒");
          },
          onError: (err) => {
            console.error("❌ Error creating sealed market:", err);
            showTransactionError(
              err,
              "Transaction Failed - Create Sealed Market"
            );
            setIsLoading(false);
          },
        }
      );
    } catch (err: any) {
      console.error("Error:", err);
      setError(err.message);
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
      <h2 className="text-2xl font-bold mb-6">🔒 Create Sealed Market</h2>

      <div className="mb-6 p-4 bg-purple-50 dark:bg-purple-900/20 rounded border border-purple-200 dark:border-purple-800">
        <h3 className="font-semibold text-purple-900 dark:text-purple-100 mb-2">
          Privacy-Preserving Market
        </h3>
        <p className="text-sm text-purple-800 dark:text-purple-200">
          Sealed markets use SEAL encryption to hide all trade details on-chain.
          Only market probability changes will be visible to others.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 rounded border border-red-200 dark:border-red-800">
          <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Statement */}
        <div>
          <label className="block text-sm font-medium mb-2">
            Market Statement *
          </label>
          <input
            type="text"
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            placeholder="Will Bitcoin reach $100,000 by end of 2024?"
            required
            className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-purple-500"
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium mb-2">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Additional context about the market resolution criteria..."
            rows={3}
            className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-purple-500"
          />
        </div>

        {/* Category */}
        <div>
          <label className="block text-sm font-medium mb-2">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-purple-500"
          >
            <option value="crypto">Crypto</option>
            <option value="politics">Politics</option>
            <option value="sports">Sports</option>
            <option value="tech">Technology</option>
            <option value="science">Science</option>
            <option value="entertainment">Entertainment</option>
            <option value="other">Other</option>
          </select>
        </div>

        {/* Dates */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-2">
              Close Date *
            </label>
            <input
              type="datetime-local"
              value={closeDate}
              onChange={(e) => setCloseDate(e.target.value)}
              required
              className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">
              Resolve Date *
            </label>
            <input
              type="datetime-local"
              value={resolveDate}
              onChange={(e) => setResolveDate(e.target.value)}
              required
              className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-purple-500"
            />
          </div>
        </div>

        {/* Market Parameters */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-2">
              Liquidity Parameter (SUI)
            </label>
            <input
              type="number"
              value={liquidityParam}
              onChange={(e) => setLiquidityParam(e.target.value)}
              min="0"
              step="0.001"
              required
              className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-purple-500"
            />
            <p className="text-xs text-gray-500 mt-1">
              Higher = more liquidity, less price impact
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">
              Initial Funding (SUI)
            </label>
            <input
              type="number"
              value={initialFunding}
              onChange={(e) => setInitialFunding(e.target.value)}
              min="1"
              step="1"
              required
              className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-purple-500"
            />
            <p className="text-xs text-gray-500 mt-1">
              Must be ≥ liquidity × ln(2) ≈{" "}
              {(parseFloat(liquidityParam) * 0.693).toFixed(1)} SUI
            </p>
          </div>
        </div>

        {/* SEAL Configuration */}
        <div>
          <label className="block text-sm font-medium mb-2">
            SEAL Threshold
          </label>
          <select
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-purple-500"
          >
            <option value="1">1 of 3 key servers</option>
            <option value="2">2 of 3 key servers (recommended)</option>
            <option value="3">3 of 3 key servers</option>
          </select>
          <p className="text-xs text-gray-500 mt-1">
            Number of key servers required to decrypt trades
          </p>
        </div>

        {/* Privacy Info */}
        <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded border border-blue-200 dark:border-blue-800">
          <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2">
            🔐 Privacy Guarantees
          </h4>
          <ul className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
            <li>✅ Trader addresses hidden</li>
            <li>✅ Trade sides (YES/NO) encrypted</li>
            <li>✅ Trade amounts private</li>
            <li>✅ Only probability changes visible</li>
          </ul>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={!account || isLoading}
          className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-semibold py-3 px-4 rounded transition"
        >
          {isLoading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="animate-spin">⏳</span>
              Creating Sealed Market...
            </span>
          ) : (
            "🔒 Create Sealed Market"
          )}
        </button>

        {!account && (
          <p className="text-sm text-center text-gray-500">
            Connect wallet to create a market
          </p>
        )}
      </form>
    </div>
  );
}
