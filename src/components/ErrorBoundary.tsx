import { Component, type ErrorInfo, type ReactNode } from 'react';

/** An error while drawing takes the whole React tree down. Instead of a blank screen: what happened, and two ways on. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Crude Atlas crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash theme-light" role="alert">
        <h1>Something went wrong</h1>
        <p>This view could not be shown. Load the page again, or go to the start page if it keeps happening.</p>
        <div className="crash-actions">
          <button className="btn primary" onClick={() => window.location.reload()}>Try again</button>
          {/* without the query: what is open may be what fails */}
          <a className="btn" href={import.meta.env.BASE_URL}>Go to the start page</a>
        </div>
      </div>
    );
  }
}
