import { buttonVariants } from '@eric-minassian/design/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@eric-minassian/design/empty';
import { captureError } from '@ericminassian/platform/client';
import { Component, type ReactNode } from 'react';

/**
 * Catches what a component throws while rendering: reports it with the
 * app's other errors (source-mapped, with its session) and shows a fallback
 * instead of a blank page.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    captureError(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Empty className="h-dvh bg-background">
        <EmptyHeader>
          <EmptyTitle>Something went wrong</EmptyTitle>
          <EmptyDescription>Reload to try again.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <a className={buttonVariants()} href={window.location.pathname}>
            Reload
          </a>
        </EmptyContent>
      </Empty>
    );
  }
}
