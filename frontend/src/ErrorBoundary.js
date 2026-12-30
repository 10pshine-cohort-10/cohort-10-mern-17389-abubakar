import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return React.createElement(
      'main',
      { className: 'auth-screen', role: 'alert' },
      React.createElement(
        'section',
        { className: 'auth-panel' },
        React.createElement('h1', null, 'Something went wrong'),
        React.createElement('p', { className: 'auth-copy' }, 'The page hit an unexpected problem. Reload to continue.'),
        React.createElement(
          'button',
          {
            className: 'button button-primary auth-submit',
            type: 'button',
            onClick: () => window.location.reload(),
          },
          'Reload application',
        ),
      ),
    );
  }
}
