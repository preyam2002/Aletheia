import { SessionKey, type ExportedSessionKey } from "@mysten/seal";
import type { SuiClient } from "@mysten/sui/client";

const DB_NAME = "aletheia-session-db";
const DB_VERSION = 1;

type StoredSessionKey = {
  sessionKey: ExportedSessionKey;
  expiresAtMs: number;
  key: string;
};

const isBrowser = typeof window !== "undefined";

function getKey(address: string, packageId: string): string {
  return `${address}:${packageId}`;
}

// Simple in-memory cache (can be upgraded to IndexedDB if needed)
const sessionKeyCache = new Map<
  string,
  { sessionKey: SessionKey; expiresAtMs: number }
>();

export async function getSessionKey(
  address: string,
  packageId: string,
  suiClient: SuiClient
): Promise<SessionKey | null> {
  const key = getKey(address, packageId);
  const cached = sessionKeyCache.get(key);

  if (cached) {
    // Check if expired
    if (Date.now() >= cached.expiresAtMs) {
      sessionKeyCache.delete(key);
      return null;
    }

    // Check if the session key itself is expired
    if (cached.sessionKey.isExpired()) {
      sessionKeyCache.delete(key);
      return null;
    }

    return cached.sessionKey;
  }

  return null;
}

export async function saveSessionKey(
  sessionKey: SessionKey,
  address: string,
  packageId: string
): Promise<void> {
  const key = getKey(address, packageId);
  const exported = sessionKey.export();
  const expiresAtMs = exported.creationTimeMs + exported.ttlMin * 60_000;

  sessionKeyCache.set(key, {
    sessionKey,
    expiresAtMs,
  });
}

export async function createSessionKey(
  address: string,
  packageId: string,
  ttlMin: number,
  suiClient: SuiClient,
  signPersonalMessage: (message: Uint8Array) => Promise<string>
): Promise<SessionKey> {
  const sessionKey = await SessionKey.create({
    address,
    packageId,
    ttlMin,
    suiClient: suiClient as any,
  });

  const exported = sessionKey.export();
  // Only sign if not already signed
  if (!exported.personalMessageSignature) {
    const message = sessionKey.getPersonalMessage();
    const signature = await signPersonalMessage(message);
    await sessionKey.setPersonalMessageSignature(signature);
  }

  await saveSessionKey(sessionKey, address, packageId);
  return sessionKey;
}

export async function getOrCreateSessionKey(
  address: string,
  packageId: string,
  ttlMin: number,
  suiClient: SuiClient,
  signPersonalMessage: (message: Uint8Array) => Promise<string>
): Promise<SessionKey> {
  // Try to get existing session key
  const existing = await getSessionKey(address, packageId, suiClient);
  if (existing) {
    return existing;
  }

  // Create new one if not found or expired
  return createSessionKey(
    address,
    packageId,
    ttlMin,
    suiClient,
    signPersonalMessage
  );
}

export async function deleteSessionKey(
  address: string,
  packageId: string
): Promise<void> {
  const key = getKey(address, packageId);
  sessionKeyCache.delete(key);
}


