import { Spinner } from '@eric-minassian/design/spinner';
import type { User } from '@ericminassian/platform/api';
import { Effect } from 'effect';
import { useEffect, useState } from 'react';
import { api } from './client.ts';
import { Landing, Locked, Unavailable } from './Gate.tsx';
import { Notebook } from './Notebook.tsx';
import { useVaultStatus } from './vault.ts';

export function App() {
  const status = useVaultStatus();
  const [user, setUser] = useState<User | null | 'failed'>();

  useEffect(() => {
    Effect.runPromise(Effect.flatMap(api, (client) => client.me())).then(setUser, () => setUser('failed'));
  }, []);

  if (user === 'failed') return <Unavailable reason="offline" />;
  if (status === undefined || user === undefined)
    return (
      <div className="flex h-dvh items-center justify-center bg-background">
        <Spinner className="text-muted-foreground" />
      </div>
    );
  if (user === null || status.state === 'signed-out') return <Landing />;
  if (status.state === 'unsupported' || status.state === 'off') return <Unavailable reason={status.state} />;
  if (status.state === 'locked') return <Locked user={user} lastAttempt={status.lastAttempt} />;
  return <Notebook user={user} />;
}
