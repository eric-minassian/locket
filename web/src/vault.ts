import { Vault, type VaultStatus } from '@ericminassian/platform/client';
import { Effect, Fiber, Stream } from 'effect';
import { useEffect, useState } from 'react';

/** The vault client's status on this page, as it changes (`undefined` until it has read the page). */
export function useVaultStatus(): VaultStatus | undefined {
  const [status, setStatus] = useState<VaultStatus>();
  useEffect(() => {
    const fiber = Effect.runFork(
      Stream.runForEach(Vault.statusChanges, (s) => Effect.sync(() => setStatus(s))),
    );
    return () => {
      Effect.runFork(Fiber.interrupt(fiber));
    };
  }, []);
  return status;
}
