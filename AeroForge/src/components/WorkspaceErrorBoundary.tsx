import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode; workspaceName: string };
type State = { error?: Error };

export class WorkspaceErrorBoundary extends Component<Props, State> {
  state: State = {};

  static getDerivedStateFromError(error: Error): State { return { error }; }

  componentDidCatch(error: Error, info: ErrorInfo) { console.error(`${this.props.workspaceName} rendering failed`, error, info); }

  private retry = () => this.setState({ error: undefined });

  render() {
    if (!this.state.error) return this.props.children;
    return <section className="workspace-error" role="alert"><div><small>WORKSPACE ERROR</small><h2>{this.props.workspaceName} could not render</h2><p>Your aircraft design and previously imported library data remain in memory. The unexpected error was contained instead of blanking the application.</p><pre>{this.state.error.message || 'Unexpected rendering error.'}</pre><button type="button" onClick={this.retry}>Return to workspace</button></div></section>;
  }
}
