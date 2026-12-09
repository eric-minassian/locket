import { Alert, AlertDescription } from '@eric-minassian/design/alert';
import { Button, buttonVariants } from '@eric-minassian/design/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@eric-minassian/design/empty';
import { loginUrl, type User } from '@ericminassian/platform/api';
import { Vault, type VaultStatus } from '@ericminassian/platform/client';
import { Effect } from 'effect';
import { KeyRound, LockKeyhole, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { Brand, Shell } from './Shell.tsx';

const REPO = 'https://github.com/eric-minassian/locket';

export function Landing() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex h-12 items-center px-3 sm:px-4">
        <Brand />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="flex max-w-md flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Notes only you can read.</h1>
            <p className="text-secondary-label">
              Locket is a notebook whose notes and photos are encrypted in your browser, with a key that never
              leaves your devices. The server stores ciphertext: not the app, the platform it runs on, or
              anyone with access to its cloud account can read what you write.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a className={buttonVariants({ size: 'lg' })} href={loginUrl('/')}>
              Sign in
            </a>
            <a className={buttonVariants({ size: 'lg', variant: 'ghost' })} href={REPO}>
              Source
            </a>
          </div>
          <ol className="grid gap-3 text-sm text-muted-foreground sm:grid-cols-3">
            <li>
              <span className="font-medium text-foreground">Your key.</span> Kept by the platform’s vault
              under your passkey, and a recovery key only you see.
            </li>
            <li>
              <span className="font-medium text-foreground">Sealed here.</span> Each note is sealed in this
              tab before it’s sent, and opened here after it’s loaded.
            </li>
            <li>
              <span className="font-medium text-foreground">Ciphertext there.</span> Open any note’s “Stored
              on the server” tab to see exactly what the server holds.
            </li>
          </ol>
        </div>
      </main>
    </div>
  );
}

const attemptMessages: Record<
  NonNullable<Extract<VaultStatus, { state: 'locked' }>['lastAttempt']>,
  string
> = {
  cancelled: 'Unlocking was cancelled.',
  'other-user': 'The vault was signed in as someone else. Sign in there as you, then unlock again.',
  refused: 'The vault refused the request. Try again.',
  failed: 'The key couldn’t be read. Try again.',
};

export function Locked({ user, lastAttempt }: { user: User; lastAttempt?: keyof typeof attemptMessages }) {
  const [leaving, setLeaving] = useState(false);
  return (
    <Shell user={user} unlocked={false}>
      <Empty className="flex-1">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LockKeyhole />
          </EmptyMedia>
          <EmptyTitle>Unlock your notebook</EmptyTitle>
          <EmptyDescription>
            Your notes are encrypted with a key only you hold. Unlock with your passkey to read and write them
            on this device. The first time, you’ll set up your key.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          {lastAttempt && (
            <Alert variant="warning" className="text-left">
              <AlertDescription>{attemptMessages[lastAttempt]}</AlertDescription>
            </Alert>
          )}
          <Button
            disabled={leaving}
            onClick={() => {
              setLeaving(true);
              void Effect.runPromise(Vault.unlock()).catch(() => setLeaving(false));
            }}
          >
            <KeyRound />
            Unlock
          </Button>
        </EmptyContent>
      </Empty>
    </Shell>
  );
}

export function Unavailable({ reason }: { reason: 'unsupported' | 'off' | 'offline' }) {
  const copy = {
    unsupported: {
      title: 'This browser can’t hold your key',
      text: 'Locket needs a browser with WebCrypto’s X25519 and IndexedDB: a current Chrome, Edge, Firefox or Safari.',
    },
    off: {
      title: 'Encryption is off',
      text: 'This deployment doesn’t have end-to-end encryption turned on.',
    },
    offline: { title: 'Can’t reach Locket', text: 'Check your connection and reload.' },
  }[reason];
  return (
    <div className="flex h-dvh bg-background text-foreground">
      <Empty className="flex-1">
        <EmptyHeader>
          <EmptyMedia variant="icon">{reason === 'offline' ? <WifiOff /> : <LockKeyhole />}</EmptyMedia>
          <EmptyTitle>{copy.title}</EmptyTitle>
          <EmptyDescription>{copy.text}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
