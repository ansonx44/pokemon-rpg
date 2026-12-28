import { create } from 'zustand';

interface StoryStreamState {
  saveId: string | null;
  streamThought: string;
  streamText: string;
  resetStream: (saveId?: string | null) => void;
  appendThought: (delta: string) => void;
  appendText: (delta: string) => void;
  flushStream: () => void;
  clearStream: () => void;
}

const FLUSH_INTERVAL_MS = 100;

let pendingThought = '';
let pendingText = '';
let pendingSaveId: string | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function cancelFlushTimer() {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

export const useStoryStreamStore = create<StoryStreamState>((set, get) => {
  const flushNow = () => {
    cancelFlushTimer();
    const cur = get();
    const nextSaveId = pendingSaveId;
    if (!pendingThought && !pendingText && cur.saveId === nextSaveId) return;
    const thoughtChunk = pendingThought;
    const textChunk = pendingText;
    pendingThought = '';
    pendingText = '';
    set({
      saveId: nextSaveId,
      streamThought: thoughtChunk ? cur.streamThought + thoughtChunk : cur.streamThought,
      streamText: textChunk ? cur.streamText + textChunk : cur.streamText,
    });
  };

  const scheduleFlush = () => {
    if (flushTimer !== null) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushNow();
    }, FLUSH_INTERVAL_MS);
  };

  return {
    saveId: null,
    streamThought: '',
    streamText: '',
    resetStream: (saveId = null) => {
      cancelFlushTimer();
      pendingSaveId = saveId ?? null;
      pendingThought = '';
      pendingText = '';
      set({ saveId: pendingSaveId, streamThought: '', streamText: '' });
    },
    appendThought: (delta: string) => {
      if (!delta) return;
      pendingThought += delta;
      scheduleFlush();
    },
    appendText: (delta: string) => {
      if (!delta) return;
      pendingText += delta;
      scheduleFlush();
    },
    flushStream: flushNow,
    clearStream: () => {
      cancelFlushTimer();
      pendingSaveId = null;
      pendingThought = '';
      pendingText = '';
      set({ saveId: null, streamThought: '', streamText: '' });
    },
  };
});
