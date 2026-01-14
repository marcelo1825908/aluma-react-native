import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { FREQUENCY } from './moodSlice';

interface FrequencyQueueState {
  queue: FREQUENCY[];
  currentIndex: number; // points to the currently active frequency
  isAllInOneMode: boolean; // indicates if we're in all-in-one listening mode
  frequencyDuration: number; // duration in seconds for each frequency in all-in-one mode
  moodWheelItemCurrentIndex: number;
}

const initialState: FrequencyQueueState = {
  queue: [],
  currentIndex: 0,
  isAllInOneMode: false,
  frequencyDuration: 0,
  moodWheelItemCurrentIndex: -1,
};

const frequencyQueueSlice = createSlice({
  name: 'frequencyQueue',
  initialState,
  reducers: {
    setFrequencyQueue: (state, action: PayloadAction<FREQUENCY[]>) => {
      state.queue = action.payload;
      state.currentIndex = 0;
      state.moodWheelItemCurrentIndex = -1;
    },
    addToFrequencyQueue: (state, action: PayloadAction<FREQUENCY>) => {
      state.queue.push(action.payload);
    },
    removeFromFrequencyQueue: (state, action: PayloadAction<number>) => {
      state.queue.splice(action.payload, 1);
      if (state.currentIndex >= state.queue.length) {
        state.currentIndex = Math.max(0, state.queue.length - 1);
      }
    },
    clearFrequencyQueue: (state) => {
      state.queue = [];
      state.currentIndex = 0;
      state.moodWheelItemCurrentIndex = -1;
    },
    popFrequencyQueue: (state) => {
      state.queue.shift();
      if (state.currentIndex > 0) {
        state.currentIndex -= 1;
      }
    },
    setCurrentIndex: (state, action: PayloadAction<number>) => {
      state.currentIndex = action.payload;
      state.moodWheelItemCurrentIndex = -1;
    },
    setMoodWheelItemCurrentIndex: (state, action: PayloadAction<number>) => {
      state.moodWheelItemCurrentIndex = action.payload;
    },
    resetMoodWheelItemCurrentIndex: (state) => {
      state.moodWheelItemCurrentIndex = -1;
    },
    incrementCurrentIndex: (state) => {
      if (state.currentIndex < state.queue.length - 1) {
      state.currentIndex += 1;
      state.moodWheelItemCurrentIndex = -1;
      }
    },
    resetCurrentIndex: (state) => {
      state.currentIndex = 0;
      state.moodWheelItemCurrentIndex = -1;
    },
    // New actions for All-in-One listening
    startAllInOneSession: (state, action: PayloadAction<{ frequencies: FREQUENCY[], durationPerFrequency: number }>) => {
      state.queue = [...action.payload.frequencies]; // FIX: copy incoming list to discard any previous references
      state.currentIndex = 0; // FIX: ensure new session always starts from first frequency
      state.isAllInOneMode = true;
      state.frequencyDuration = action.payload.durationPerFrequency;
      state.moodWheelItemCurrentIndex = -1;
    },
    stopAllInOneSession: (state) => {
      state.isAllInOneMode = false;
      state.frequencyDuration = 0;
    },
    completeAllInOneSession: (state) => {
      state.isAllInOneMode = false;
      state.frequencyDuration = 0;
      state.queue = [];
      state.currentIndex = 0;
      state.moodWheelItemCurrentIndex = -1;
    },
  },
});

export const {
  setFrequencyQueue,
  addToFrequencyQueue,
  removeFromFrequencyQueue,
  clearFrequencyQueue,
  popFrequencyQueue,
  setCurrentIndex,
  incrementCurrentIndex,
  resetCurrentIndex,
  startAllInOneSession,
  stopAllInOneSession,
  completeAllInOneSession,
  setMoodWheelItemCurrentIndex,
  resetMoodWheelItemCurrentIndex,
} = frequencyQueueSlice.actions;

export default frequencyQueueSlice.reducer;
