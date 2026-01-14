import {useCallback, useRef, useEffect, useState} from 'react';
import Sound from 'react-native-sound';
import {FREQUENCY} from '../../redux/slice/moodSlice';
import {useGlobalMusicTimer} from './useGlobalMusicTimer';
import {audioController} from '../../services/audio/AudioController';
import {toEffectiveVolume} from '../../utils/volumeUtils';
import {
  createPlayerId,
  logAudioEvent,
  markPlaybackStart,
  trackPlayerCreation,
  trackPlayerDestruction,
} from '../../services/audio/devAudioLogger';

type QuadrantStatus = 'idle' | 'loading' | 'playing' | 'paused';

export interface QuadrantPlayerCallbacks {
  onQuadrantPlayStart?: (index: number, url: string) => void;
  onQuadrantStop?: () => void;
  onQuadrantError?: () => void;
}

export interface UseQuadrantAudioPlayerResult {
  playQuadrant: (url: string, index?: number) => void;
  stopQuadrant: () => void;
  setVolume: (volume: number) => void; // per-track (relativo ao sistema)
  isQuadrantPlaying: boolean;
  isQuadrantLoading: boolean;
  loadingQuadrantIndex: number | null;
  currentQuadrantUrl: string | null;
}

export function useQuadrantAudioPlayer(
  currentFrequency: FREQUENCY | undefined,
  nightMode: boolean,
  volumeFromPreferences: number = 1,
  callbacks?: QuadrantPlayerCallbacks,
): UseQuadrantAudioPlayerResult {
  const {onPlayStart, onPlayStop} = useGlobalMusicTimer();

  const isQuadrantPlayingRef = useRef(false);
  const soundInstanceRef = useRef<Sound | null>(null);
  const currentUrlRef = useRef<string | null>(null);
  const statusRef = useRef<QuadrantStatus>('idle');
  const loadingIndexRef = useRef<number | null>(null);
  const pendingIndexRef = useRef<number | null>(null);
  const playerInstanceIdRef = useRef<string | null>(null);
  const playRequestIdRef = useRef(0);
  const perTrackRef = useRef<number>(toEffectiveVolume(volumeFromPreferences));
  const quadrantRouteName = 'Home';

  const [isQuadrantPlaying, setIsQuadrantPlaying] = useState(false);
  const [isQuadrantLoading, setIsQuadrantLoading] = useState(false);
  const [loadingQuadrantIndex, setLoadingQuadrantIndex] = useState<number | null>(null);
  const callbacksRef = useRef<QuadrantPlayerCallbacks | undefined>(callbacks);
  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  const getQuadrantContext = () => ({
    route: quadrantRouteName,
    playerId: playerInstanceIdRef.current ?? undefined,
    trackUrl: currentUrlRef.current ?? undefined,
  });

  const logQuadrantEvent = (
    action: string,
    payload?: Record<string, unknown>,
    callsite?: string,
  ) => {
    const context = getQuadrantContext();
    logAudioEvent({
      action,
      payload,
      callsite,
      route: context.route,
      playerId: context.playerId,
      trackUrl: context.trackUrl,
    });
  };

  const releaseQuadrantPlayer = (details?: Record<string, unknown>) => {
    const currentPlayerId = playerInstanceIdRef.current;
    if (currentPlayerId) {
      trackPlayerDestruction(currentPlayerId, quadrantRouteName, details);
      playerInstanceIdRef.current = null;
    }
  };

  useEffect(() => {
    const v = toEffectiveVolume(volumeFromPreferences);
    perTrackRef.current = v;
    if (soundInstanceRef.current && isQuadrantPlayingRef.current) {
      try {
        soundInstanceRef.current.setVolume(v);
      } catch (e) {
        // ignore volume sync errors
      }
    }
  }, [volumeFromPreferences]);

  useEffect(() => {
    try {
      Sound.setCategory('Playback');
    } catch (e) {
      // ignore
    }
  }, []);

  const setVolume = useCallback((volume: number) => {
    const v = toEffectiveVolume(volume);
    perTrackRef.current = v;
    if (soundInstanceRef.current) {
      try {
        soundInstanceRef.current.setVolume(v);
      } catch (e) {
        // ignore volume errors
      }
    }
  }, []);

  const releasePlayerInstance = useCallback(
    (reason: string) => {
      if (soundInstanceRef.current) {
        soundInstanceRef.current.stop(() => {
          soundInstanceRef.current?.release();
          soundInstanceRef.current = null;
          releaseQuadrantPlayer({reason});
        });
      }
      onPlayStop();
      isQuadrantPlayingRef.current = false;
      setIsQuadrantPlaying(false);
      pendingIndexRef.current = null;
      callbacksRef.current?.onQuadrantStop?.();
    },
    [onPlayStop],
  );

  const resetLoadingState = useCallback((keepUrl = false) => {
    statusRef.current = 'idle';
    setIsQuadrantLoading(false);
    setLoadingQuadrantIndex(null);
    loadingIndexRef.current = null;
    pendingIndexRef.current = null;
    if (!keepUrl) {
      currentUrlRef.current = null;
    }
  }, []);

  const pauseQuadrant = useCallback(
    (reason: string) => {
      const wasPlaying = isQuadrantPlayingRef.current;
      logQuadrantEvent(
        '[Quadrant] pauseQuadrant',
        {
          reason,
          url: currentUrlRef.current,
          wasPlaying,
        },
        'useQuadrantAudioPlayer.pauseQuadrant',
      );
      if (soundInstanceRef.current && wasPlaying) {
        try {
          soundInstanceRef.current.pause();
        } catch (e) {
          // ignore pause errors
        }
      }
      statusRef.current = 'paused';
      isQuadrantPlayingRef.current = false;
      setIsQuadrantPlaying(false);
      setIsQuadrantLoading(false);
      setLoadingQuadrantIndex(null);
      loadingIndexRef.current = null;
      pendingIndexRef.current = null;
      onPlayStop();
      callbacksRef.current?.onQuadrantStop?.();
    },
    [onPlayStop],
  );

  const playQuadrant = useCallback(
    (url: string, index?: number) => {
      if (!url) {return;}

      logQuadrantEvent(
        'quadrantPlayRequested',
        {url},
        'useQuadrantAudioPlayer.playQuadrant',
      );

      const isSameUrl = currentUrlRef.current === url;

      if (isSameUrl) {
        if (statusRef.current === 'playing') {
          logQuadrantEvent(
            'quadrantPausingSameUrl',
            undefined,
            'useQuadrantAudioPlayer.playQuadrant',
          );
          pauseQuadrant('toggle_same_url');
          return;
        }
        if (statusRef.current === 'paused' && soundInstanceRef.current) {
          logQuadrantEvent(
            'quadrantResumingSameUrl',
            undefined,
            'useQuadrantAudioPlayer.playQuadrant',
          );
          statusRef.current = 'playing';
          isQuadrantPlayingRef.current = true;
          setIsQuadrantPlaying(true);
          onPlayStart();
          markPlaybackStart({
            route: quadrantRouteName,
            playerId: playerInstanceIdRef.current ?? undefined,
            trackUrl: url,
            callsite: 'useQuadrantAudioPlayer.playQuadrant.resume',
          });
          soundInstanceRef.current.play(success => {
            if (!success) {
              logQuadrantEvent(
                'quadrantResumeFailed',
                undefined,
                'useQuadrantAudioPlayer.playQuadrant',
              );
              pauseQuadrant('resume_failed');
            }
          });
          return;
        }
        if (statusRef.current === 'loading') {
          logQuadrantEvent(
            'quadrantPlayIgnoredWhileLoading',
            undefined,
            'useQuadrantAudioPlayer.playQuadrant',
          );
          return;
        }
      }

      statusRef.current = 'loading';
      setIsQuadrantLoading(true);
      setLoadingQuadrantIndex(index ?? null);
      loadingIndexRef.current = index ?? null;
      pendingIndexRef.current = index ?? null;
      currentUrlRef.current = url;

      if (soundInstanceRef.current) {
        logQuadrantEvent(
          'quadrantStoppingPrevious',
          undefined,
          'useQuadrantAudioPlayer.playQuadrant',
        );
        releasePlayerInstance('newUrl');
      }

      const requestId = ++playRequestIdRef.current;

      onPlayStart();
      const attemptPlayerId = createPlayerId();
      logQuadrantEvent(
        'quadrantCreatingSound',
        {playerId: attemptPlayerId},
        'useQuadrantAudioPlayer.playQuadrant',
      );

      const sound = new Sound(url, undefined, error => {
        const isCurrentRequest =
          playRequestIdRef.current === requestId &&
          currentUrlRef.current === url;

        if (!isCurrentRequest) {
          logQuadrantEvent(
            'quadrantDiscardingStaleLoad',
            {requestId},
            'useQuadrantAudioPlayer.playQuadrant',
          );
          sound.release();
          return;
        }

        if (error) {
          logQuadrantEvent(
            'quadrantSoundLoadError',
            {
              error: (error as Error)?.message ?? 'unknown',
              playerId: attemptPlayerId,
            },
            'useQuadrantAudioPlayer.playQuadrant',
          );
          setIsQuadrantLoading(false);
          resetLoadingState();
          callbacksRef.current?.onQuadrantError?.();
          releasePlayerInstance('loadError');
          return;
        }

        try { sound.setVolume(perTrackRef.current); } catch (e) { /* ignore */ }
        try { sound.setNumberOfLoops(-1); } catch (e) { /* ignore */ }
        try { sound.setCategory('Playback'); } catch (e) { /* ignore */ }

        playerInstanceIdRef.current = attemptPlayerId;
        trackPlayerCreation({
          playerId: attemptPlayerId,
          route: quadrantRouteName,
          trackUrl: url,
        });
        logQuadrantEvent(
          'quadrantSoundReady',
          undefined,
          'useQuadrantAudioPlayer.playQuadrant',
        );

        markPlaybackStart({
          route: quadrantRouteName,
          playerId: attemptPlayerId,
          trackUrl: url,
          callsite: 'useQuadrantAudioPlayer.playQuadrant',
        });

        soundInstanceRef.current = sound;
        statusRef.current = 'playing';
        setIsQuadrantLoading(false);

        sound.play(success => {
          if (!success) {
            logQuadrantEvent(
              'quadrantPlayFailed',
              undefined,
              'useQuadrantAudioPlayer.playQuadrant',
            );
            resetLoadingState();
            releasePlayerInstance('playbackFailed');
            callbacksRef.current?.onQuadrantError?.();
          }
        });
        isQuadrantPlayingRef.current = true;
        setIsQuadrantPlaying(true);
        callbacksRef.current?.onQuadrantPlayStart?.(
          pendingIndexRef.current ?? index ?? 0,
          url,
        );
        pendingIndexRef.current = null;
        setTimeout(() => {
          setLoadingQuadrantIndex(null);
          loadingIndexRef.current = null;
        }, 0);
      });
    },
    [onPlayStart, pauseQuadrant, releasePlayerInstance, resetLoadingState],
  );

  const stopQuadrant = useCallback(() => {
    try {
      logQuadrantEvent(
        'stopQuadrantRequested',
        undefined,
        'useQuadrantAudioPlayer.stopQuadrant',
      );
      releasePlayerInstance('stopQuadrant');
      resetLoadingState();
    } catch (error) {
      logQuadrantEvent(
        'stopQuadrantError',
        {error: (error as Error)?.message ?? 'unknown'},
        'useQuadrantAudioPlayer.stopQuadrant',
      );
    }
  }, [releasePlayerInstance, resetLoadingState]);

  useEffect(() => {
    if (!currentFrequency) {
      stopQuadrant();
    }
  }, [currentFrequency, stopQuadrant]);

  useEffect(() => {
    stopQuadrant();
  }, [nightMode, stopQuadrant]);

  useEffect(() => {
    return () => {
      stopQuadrant();
    };
  }, [stopQuadrant]);

  useEffect(() => {
    logQuadrantEvent(
      'registeringPauseCallback',
      undefined,
      'useQuadrantAudioPlayer.audioController',
    );
    const unregister = audioController.registerPause(() => {
      pauseQuadrant('blur_pauseAll');
    });
    return () => {
      logQuadrantEvent(
        'unregisteringPauseCallback',
        undefined,
        'useQuadrantAudioPlayer.audioController',
      );
      unregister();
    };
  }, [pauseQuadrant]);

  return {
    playQuadrant,
    stopQuadrant,
    setVolume,
    isQuadrantPlaying,
    isQuadrantLoading,
    loadingQuadrantIndex,
    currentQuadrantUrl: currentUrlRef.current,
  };
}
