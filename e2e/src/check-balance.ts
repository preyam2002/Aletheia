import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import dotenv from "dotenv";
dotenv.config();

const client = new SuiClient({ url: getFullnodeUrl("testnet") });
const keypair = Ed25519Keypair.fromSecretKey(process.env.SUI_TEST_PRIVATE_KEY!);
const address = keypair.toSuiAddress();

const coins = await client.getCoins({
  owner: address,
  coinType: "0x2::sui::SUI",
});
const balance = coins.data.reduce(
  (sum, coin) => sum + BigInt(coin.balance || 0),
  0n,
);
console.log("Main wallet:", address);
console.log("Balance:", Number(balance) / 1e9, "SUI");
