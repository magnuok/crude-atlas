import { Component, type ErrorInfo, type ReactNode } from 'react';

/** An error while drawing takes the whole React tree down. Instead of a blank screen: what happened, and two ways on. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; noWebGL: boolean }> {
  state = { failed: false, noWebGL: false };

  static getDerivedStateFromError(error: unknown) {
    // (thrown by MapLibre; by name, so that this file does not need the map)
    return { failed: true, noWebGL: error instanceof Error && error.name === 'GPUInitializationError' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Crude Atlas crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash theme-light" role="alert">
        <h1>Something went wrong</h1>
        <p>{this.state.noWebGL ? 'The map needs WebGL 2, which this browser does not have or has switched off. Update the browser, or turn on hardware acceleration in its settings.'
          : 'This view could not be shown. Load the page again, or go to the start page if it keeps happening.'}</p>
        <div className="crash-actions">
          <button className="btn primary" onClick={() => window.location.reload()}>Try again</button>
          {/* without the query: what is open may be what fails */}
          <a className="btn" href={import.meta.env.BASE_URL}>Go to the start page</a>
        </div>
      </div>
    );
  }
}
