import React from "react";

import { Button } from "@/components/ui/button";

export function DmAudioControls({ audioPaused, onPause, onResume }) {
  return (
    <div className="runtime-audio-controls">
      {audioPaused ? (
        <Button type="button" variant="outline" size="xs" onClick={onResume}>
          Resume voice
        </Button>
      ) : (
        <Button type="button" variant="outline" size="xs" onClick={onPause}>
          Pause voice
        </Button>
      )}
    </div>
  );
}
