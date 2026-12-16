import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';

// A page that throws while drawing would otherwise leave a blank white
// screen. This shows a short message with a way out instead, and clears
// itself when the person moves to another page.

/** True when a page's code file could not be loaded, usually after a deploy. */
export const isChunkLoadError = (error: unknown): boolean =>
  error instanceof Error &&
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(
    `${error.name} ${error.message}`,
  );

interface State {
  error: Error | null;
}

class Boundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page error', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const newVersion = isChunkLoadError(error);
    return (
      <div role="alert" className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-md space-y-4 text-center">
          <h1 className="text-xl font-semibold">
            {newVersion ? 'A new version is available' : 'Something went wrong on this page'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {newVersion
              ? 'The app was updated while this tab was open. Reload to continue.'
              : 'Your data is safe. Reload the page, or go back to the dashboard. If it keeps happening, use "Send feedback" in the menu.'}
          </p>
          <div className="flex justify-center gap-2">
            <Button onClick={() => window.location.reload()}>Reload</Button>
            {!newVersion && (
              <Button variant="outline" onClick={() => window.location.assign('/dashboard')}>
                Go to dashboard
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

/** Wraps the app's pages; a new page starts with a clean slate. */
const ErrorBoundary = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  return <Boundary key={pathname}>{children}</Boundary>;
};

export default ErrorBoundary;
