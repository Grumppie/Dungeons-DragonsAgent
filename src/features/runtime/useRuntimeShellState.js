import { useState } from "react";

import {
  DEFAULT_RUNTIME_BOARD_VIEW,
  DEFAULT_RUNTIME_CHANNEL_VIEW,
} from "@/contracts/runtime";

export function useRuntimeShellState() {
  const [boardView, setBoardView] = useState(DEFAULT_RUNTIME_BOARD_VIEW);
  const [channelView, setChannelView] = useState(DEFAULT_RUNTIME_CHANNEL_VIEW);
  const [sheetMode, setSheetMode] = useState("");
  const [audioPaused, setAudioPaused] = useState(false);
  const [playRequest, setPlayRequest] = useState(null);
  const [controlRequest, setControlRequest] = useState(null);

  function requestPlayback(message) {
    if (!message?.content?.trim()) {
      return;
    }
    setPlayRequest({
      id: `${message._id || "runtime-playback"}-${Date.now()}`,
      message,
    });
    if (audioPaused) {
      setAudioPaused(false);
      setControlRequest({
        id: `resume-${Date.now()}`,
        type: "resume",
      });
    }
  }

  function pauseAudio() {
    setAudioPaused(true);
    setControlRequest({
      id: `pause-${Date.now()}`,
      type: "pause",
    });
  }

  function resumeAudio() {
    setAudioPaused(false);
    setControlRequest({
      id: `resume-${Date.now()}`,
      type: "resume",
    });
  }

  return {
    boardView,
    channelView,
    sheetMode,
    audioPaused,
    playRequest,
    controlRequest,
    setBoardView,
    setChannelView,
    setSheetMode,
    requestPlayback,
    pauseAudio,
    resumeAudio,
  };
}
