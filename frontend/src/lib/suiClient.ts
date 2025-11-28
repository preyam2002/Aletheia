import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';

const NETWORK = (process.env.NEXT_PUBLIC_SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';

export const suiClient = new SuiClient({
  url: process.env.NEXT_PUBLIC_SUI_RPC_URL || getFullnodeUrl(NETWORK),
});

export const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || '';

// Super admin address with Early Resolution permissions
export const SUPER_ADMIN_ADDRESS = '0x89c2be87d2a3db2ad43f13a5b989868529c43f5d43ddad6ece3089f17df5338a';

export { NETWORK };
