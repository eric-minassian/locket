import { Badge } from '@eric-minassian/design/badge';
import { Button } from '@eric-minassian/design/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@eric-minassian/design/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@eric-minassian/design/tooltip';
import { logoutUrl, type User } from '@ericminassian/platform/api';
import { Vault } from '@ericminassian/platform/client';
import { Effect } from 'effect';
import { LockKeyhole, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';

export function Brand() {
  return (
    <div className="flex items-center gap-2 font-semibold tracking-tight">
      <img src="/favicon.svg" alt="" className="size-6 rounded-md" />
      Locket
    </div>
  );
}

/** The page's frame once signed in: the brand, whether this device holds the key, and the account menu. */
export function Shell({ user, unlocked, children }: { user: User; unlocked: boolean; children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b px-3 sm:px-4">
        <Brand />
        <div className="flex items-center gap-2">
          {unlocked && (
            <Tooltip>
              <TooltipTrigger render={<Badge variant="success" className="gap-1" />}>
                <ShieldCheck className="size-3.5" />
                <span className="max-sm:hidden">End-to-end encrypted</span>
              </TooltipTrigger>
              <TooltipContent className="max-w-64">
                Sealed in this browser with a key only you hold. The server, its database and the platform’s
                operators store ciphertext.
              </TooltipContent>
            </Tooltip>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Account" />}>
              <UserRound />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{user.email ?? user.name ?? 'Signed in'}</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              {unlocked && (
                <DropdownMenuItem onClick={() => void Effect.runPromise(Vault.forget())}>
                  <LockKeyhole />
                  Lock on this device
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => window.location.assign(logoutUrl('/'))}>
                <LogOut />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">{children}</div>
    </div>
  );
}
