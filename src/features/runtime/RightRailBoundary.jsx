import React from "react";

import { Button } from "@/components/ui/button";

export class RightRailBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      error: null,
      resetKey: props.resetKey,
    };
  }

  static getDerivedStateFromError(error) {
    return {
      error,
    };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) {
      return {
        error: null,
        resetKey: props.resetKey,
      };
    }
    return null;
  }

  componentDidCatch(error) {
    console.error("Runtime right rail failed to render.", error);
  }

  render() {
    if (this.state.error) {
      return (
        <aside className="runtime-right-rail runtime-right-rail-fallback">
          <article className="runtime-empty-card">
            <p className="eyebrow">Channel rail unavailable</p>
            <p>
              The session runtime is still active, but the chat rail could not load.
              This usually means the local Convex deployment is behind the current code.
            </p>
            <p className="runtime-inline-hint">
              Run <code>npx convex dev --once</code> or restart <code>npm run dev</code>, then retry.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => this.setState({ error: null })}
            >
              Retry channel rail
            </Button>
          </article>
        </aside>
      );
    }

    return this.props.children;
  }
}
