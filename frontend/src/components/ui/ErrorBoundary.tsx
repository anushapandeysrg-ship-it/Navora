import { Component, ErrorInfo, ReactNode } from 'react';
import { ErrorState } from './ErrorState';

export class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <ErrorState
        title="This view failed to load"
        message="Try again, or move to another page."
        onRetry={() => this.setState({ hasError: false })}
      />
    );
  }
}
