import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Cadence UI error:', error, info);
  }

  handleExportBackup = () => {
    try {
      const payload = {
        format: 'cadence-emergency-dump',
        exportedAtIso: new Date().toISOString(),
        tasks: JSON.parse(localStorage.getItem('cadence.tasks.v1') || '[]'),
        settings: JSON.parse(localStorage.getItem('cadence.settings.v1') || '{}'),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cadence-recovery-${new Date().toISOString().slice(0, 10)}.cadence.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // ignore fallback dump errors
    }
  };

  handleReset = () => {
    try {
      localStorage.removeItem('cadence.tasks.v1');
      localStorage.removeItem('cadence.demoTasks.v1');
      localStorage.removeItem('cadence.settings.v1');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: '#F6F5F0',
            color: '#181715',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: 480,
              background: '#FFFFFF',
              border: '1px solid #CEC9BA',
              borderRadius: 12,
              padding: 24,
            }}
          >
            <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Cadence recovered from a UI error</h2>
            <p style={{ margin: '0 0 16px', fontSize: 13.5, color: '#68645D' }}>{this.state.message}</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={this.handleExportBackup}
                style={{
                  background: '#F6F5F0',
                  color: '#181715',
                  border: '1px solid #CEC9BA',
                  borderRadius: 8,
                  padding: '9px 14px',
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Export Backup First
              </button>
              <button
                type="button"
                onClick={this.handleReset}
                style={{
                  background: '#D94E28',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: 8,
                  padding: '9px 16px',
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Reset Local Data &amp; Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
