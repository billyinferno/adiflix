import { useEffect, useRef } from 'react';
import videojs from 'video.js';
import 'video.js/dist/video-js.css';
import JASSUB from 'jassub';

type VideoJsPlayer = ReturnType<typeof videojs>;
type RemoteTrackHandle = ReturnType<VideoJsPlayer['addRemoteTextTrack']>;

interface ManagedVttTrack {
    handle: RemoteTrackHandle;
    textTrack: TextTrack;
}

const BUFFER_CONFIG = {
    GOAL_BUFFER_SECONDS: 90,  // Target forward buffer VHS tries to maintain
    MAX_BUFFER_SECONDS: 120,  // Hard ceiling for forward buffer
} as const;

const END_OF_STREAM_MARGIN_SECONDS = 0.1;
const SEEK_TOLERANCE_SECONDS = 0.25;

export interface SubtitleTrack {
    src: string;
    srclang: string;
    label: string;
    default?: boolean;
    format?: 'vtt' | 'ass';
}

interface VideoPlayerProps {
    src: string;
    srcType?: string;
    poster?: string;
    startTicks: number;
    subtitles?: SubtitleTrack[];
    subtitleFonts?: string[];
    onReady?: (player: VideoJsPlayer) => void;
    onPlaybackError?: (error: MediaError | null) => void;
    pendingAudioSwitchSeekRef: React.MutableRefObject<number | null>;
    subtitleTrackIndex: number | null;
}

const shouldOverrideNativeHls = (): boolean => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return true;
    }

    const supportsMSE =
        typeof window.MediaSource !== 'undefined' ||
        typeof (window as unknown as { ManagedMediaSource?: unknown }).ManagedMediaSource !== 'undefined';

    if (supportsMSE) {
        return true;
    }

    // Without MSE, only Apple WebKit (iOS/iPadOS/Safari) supports native HLS playback
    const ua = navigator.userAgent;
    const isAppleTouchDevice =
        /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    return !isAppleTouchDevice;
};

const seekToValidPosition = (player: VideoJsPlayer, requestedSeconds: number): boolean => {
    if (!Number.isFinite(requestedSeconds) || requestedSeconds < 0) {
        return false;
    }

    try {
        const duration = player.duration();
        if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
            return false;
        }

        const maxSeekableTime = Math.max(0, duration - END_OF_STREAM_MARGIN_SECONDS);
        const clampedTarget = Math.min(requestedSeconds, maxSeekableTime);

        const current = player.currentTime();
        if (typeof current === 'number' && Math.abs(current - clampedTarget) < SEEK_TOLERANCE_SECONDS) {
            return true;
        }

        player.currentTime(clampedTarget);
        return true;
    } catch (error) {
        console.warn('VideoPlayer: Unable to seek to target position:', requestedSeconds, error);
        return false;
    }
};

const attemptAutoplay = (player: VideoJsPlayer): void => {
    const playPromise = player.play();
    if (!playPromise || typeof playPromise.catch !== 'function') {
        return;
    }

    playPromise.catch((error: unknown) => {
        if (error instanceof DOMException) {
            if (error.name === 'NotAllowedError') {
                // Expected when browser blocks unmuted autoplay without user gesture;
                // user can still start playback via custom controls.
                console.info('VideoPlayer: Autoplay prevented by browser policy; awaiting user interaction.');
                return;
            }
            if (error.name === 'AbortError') {
                // Benign interruption caused by a rapid subsequent pause() or src() change
                return;
            }
        }

        console.error('VideoPlayer: Playback start failed:', error);
    });
};

const VideoPlayer = ({
    src,
    srcType = 'application/x-mpegURL',
    poster,
    startTicks,
    subtitles,
    subtitleFonts,
    onReady,
    onPlaybackError,
    pendingAudioSwitchSeekRef,
    subtitleTrackIndex,
}: VideoPlayerProps) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const playerRef = useRef<VideoJsPlayer | null>(null);
    const hasSeekedRef = useRef(false);
    const assRendererRef = useRef<JASSUB | null>(null);
    const assVideoElRef = useRef<HTMLVideoElement | null>(null);
    const assSelectionGenRef = useRef(0);
    const managedVttTracksRef = useRef<Record<number, ManagedVttTrack>>({});
    const onPlaybackErrorRef = useRef(onPlaybackError);
    const onReadyRef = useRef(onReady);

    useEffect(() => {
        onPlaybackErrorRef.current = onPlaybackError;
    }, [onPlaybackError]);

    useEffect(() => {
        onReadyRef.current = onReady;
    }, [onReady]);

    // 1. Initialize Video.js once on mount with instance-scoped public VHS options
    useEffect(() => {
        if (!videoRef.current) return;

        const useVhsOverride = shouldOverrideNativeHls();

        // `autoplay` is intentionally disabled at init because source loading and
        // resume/audio-switch seeking are explicitly orchestrated in Effect 2.
        const player = videojs(videoRef.current, {
            controls: false,
            autoplay: false,
            preload: 'auto',
            responsive: false,
            fluid: false,
            playsinline: true,
            crossOrigin: 'anonymous',
            html5: {
                nativeControlsForTouch: false,
                nativeTextTracks: false,
                nativeAudioTracks: !useVhsOverride,
                nativeVideoTracks: !useVhsOverride,
                vhs: {
                    overrideNative: useVhsOverride,
                    goalBufferLength: BUFFER_CONFIG.GOAL_BUFFER_SECONDS,
                    maxGoalBufferLength: BUFFER_CONFIG.MAX_BUFFER_SECONDS,
                    enableLowInitialPlaylist: false,
                    smoothQualityChange: true,
                    handleManifestRedirects: true,
                    experimentalBufferBasedABR: true,
                },
            },
        });

        playerRef.current = player;

        player.on('error', () => {
            const mediaError = player.error() as unknown as MediaError | null;
            console.error('video.js playback error:', mediaError);
            onPlaybackErrorRef.current?.(mediaError);
        });

        player.ready(() => {
            onReadyRef.current?.(player);
        });

        return () => {
            assSelectionGenRef.current += 1;
            assRendererRef.current?.destroy();
            assRendererRef.current = null;
            assVideoElRef.current = null;
            managedVttTracksRef.current = {};

            if (playerRef.current && !playerRef.current.isDisposed()) {
                playerRef.current.dispose();
                playerRef.current = null;
            }
        };
    }, []);

    // Update poster independently without tearing down the player
    useEffect(() => {
        if (playerRef.current && !playerRef.current.isDisposed() && poster !== undefined) {
            playerRef.current.poster(poster);
        }
    }, [poster]);

    const startTicksRef = useRef(startTicks);

    useEffect(() => {
        startTicksRef.current = startTicks;
    }, [startTicks]);

    useEffect(() => {
        hasSeekedRef.current = false;
    }, [src]);

    // 2. Manage source loading, empty-source teardown, validated VOD seeking, and autoplay
    useEffect(() => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;

        const player = playerRef.current;

        if (!src) {
            player.pause();
            player.reset();
            return;
        }

        let seekTo: number | null = null;
        let isResumeSeek = false;

        if (pendingAudioSwitchSeekRef.current !== null) {
            seekTo = pendingAudioSwitchSeekRef.current;
            pendingAudioSwitchSeekRef.current = null;
        } else if (!hasSeekedRef.current && startTicksRef.current > 0) {
            seekTo = startTicksRef.current / 10_000_000;
            isResumeSeek = true;
        }

        player.pause();
        player.src({ src, type: srcType });

        if (seekTo !== null) {
            const target = seekTo;
            let didSeek = false;

            const cleanupSeekListeners = () => {
                player.off('loadedmetadata', performInitialSeek);
                player.off('durationchange', performInitialSeek);
                player.off('canplay', performInitialSeek);
            };

            const performInitialSeek = () => {
                if (didSeek || player.isDisposed()) return;

                if (!seekToValidPosition(player, target)) {
                    return;
                }

                didSeek = true;
                if (isResumeSeek) {
                    hasSeekedRef.current = true;
                }
                cleanupSeekListeners();
                attemptAutoplay(player);
            };

            // Try immediately in case metadata is already cached, otherwise retry
            // across metadata/duration/canplay readiness events until duration is valid.
            performInitialSeek();

            if (!didSeek) {
                player.on('loadedmetadata', performInitialSeek);
                player.on('durationchange', performInitialSeek);
                player.on('canplay', performInitialSeek);

                return cleanupSeekListeners;
            }

            return;
        }

        attemptAutoplay(player);
    }, [src, srcType, pendingAudioSwitchSeekRef]);

    // 3A. Register/cleanup WebVTT tracks ONLY when `subtitles` or `src` changes
    useEffect(() => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;

        const player = playerRef.current;

        const cleanupManagedTracks = () => {
            Object.values(managedVttTracksRef.current).forEach(({ handle }) => {
                if (handle) {
                    player.removeRemoteTextTrack(handle);
                }
            });
            managedVttTracksRef.current = {};
        };

        cleanupManagedTracks();

        if (!src || !subtitles || subtitles.length === 0) {
            return cleanupManagedTracks;
        }

        subtitles.forEach((subtitle, index) => {
            if (subtitle.format === 'ass') return;

            const handle = player.addRemoteTextTrack(
                {
                    kind: 'subtitles',
                    src: subtitle.src,
                    srclang: subtitle.srclang,
                    label: subtitle.label,
                    default: subtitle.default,
                },
                false
            );

            const textTrack =
                handle && 'track' in handle
                    ? (handle as { track: TextTrack }).track
                    : (handle as unknown as TextTrack | undefined);

            if (handle && textTrack) {
                textTrack.mode = 'disabled';
                managedVttTracksRef.current[index] = { handle, textTrack };
            }
        });

        return () => {
            if (!player.isDisposed()) {
                cleanupManagedTracks();
            } else {
                managedVttTracksRef.current = {};
            }
        };
    }, [subtitles, src]);

    // 3B. Update active VTT track mode without re-fetching subtitle files.
    // Note: `subtitleTrackIndex === null` intentionally means "subtitles explicitly off".
    useEffect(() => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;

        const player = playerRef.current;

        const syncActiveTrackMode = () => {
            Object.entries(managedVttTracksRef.current).forEach(([indexStr, { textTrack }]) => {
                textTrack.mode = Number(indexStr) === subtitleTrackIndex ? 'showing' : 'disabled';
            });
        };

        syncActiveTrackMode();
        player.on('loadedmetadata', syncActiveTrackMode);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                syncActiveTrackMode();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            player.off('loadedmetadata', syncActiveTrackMode);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [subtitleTrackIndex, subtitles, src]);

    // 4. Manage JASSUB lifecycle, underlying <video> element binding, and async race protection
    useEffect(() => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;

        const player = playerRef.current;
        const generation = ++assSelectionGenRef.current;

        const activeTrack =
            subtitleTrackIndex !== null ? (subtitles?.[subtitleTrackIndex] ?? null) : null;
        const needsAss = Boolean(src && activeTrack && activeTrack.format === 'ass');

        // Tear down JASSUB if source was cleared or subtitles are disabled/non-ASS
        if (!src || !needsAss) {
            if (assRendererRef.current) {
                assRendererRef.current.destroy();
                assRendererRef.current = null;
                assVideoElRef.current = null;
            }
            return;
        }

        const videoEl = player.el()?.querySelector('video') as HTMLVideoElement | null;
        if (!videoEl || !activeTrack) return;

        // If Video.js replaced the underlying <video> element, destroy the stale renderer
        if (assRendererRef.current && assVideoElRef.current !== videoEl) {
            assRendererRef.current.destroy();
            assRendererRef.current = null;
            assVideoElRef.current = null;
        }

        if (!assRendererRef.current) {
            const renderer = new JASSUB({
                video: videoEl,
                subUrl: activeTrack.src,
                fonts: subtitleFonts,
            });
            assRendererRef.current = renderer;
            assVideoElRef.current = videoEl;

            renderer.ready
                .then(() => {
                    if (
                        assRendererRef.current !== renderer ||
                        assSelectionGenRef.current === generation
                    ) {
                        return;
                    }
                    renderer.renderer.freeTrack();
                })
                .catch((error) => console.error('Error initializing ASS subtitles:', error));

            return;
        }

        const renderer = assRendererRef.current;
        renderer.ready
            .then(() => {
                if (
                    assRendererRef.current !== renderer ||
                    assSelectionGenRef.current !== generation
                ) {
                    return;
                }

                renderer.renderer.setTrackByUrl(activeTrack.src);
            })
            .catch((error) => console.error('Error updating ASS subtitles:', error));
    }, [src, subtitleTrackIndex, subtitles, subtitleFonts]);

    return (
        <div
            className="w-full h-full overflow-hidden"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
            <video
                ref={videoRef}
                className="video-js vjs-default-skin"
                data-testid="video-player"
                playsInline
                preload="auto"
                crossOrigin="anonymous"
                style={{ maxWidth: '100%', maxHeight: '100%', width: '100%', height: '100%' }}
            />
        </div>
    );
};

export default VideoPlayer;