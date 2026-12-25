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
    BACK_BUFFER_SECONDS: 60,
    GOAL_BUFFER_SECONDS: 90,
    MAX_BUFFER_SECONDS: 120,
    MAX_BUFFER_BYTES: 100 * 1024 * 1024, // 100MB
} as const;

const END_OF_STREAM_MARGIN_SECONDS = 0.1;
const SEEK_TOLERANCE_SECONDS = 0.25;

export interface SubtitleTrack {
    index?: number;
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
    isCasting?: boolean;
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
                console.info('VideoPlayer: Autoplay prevented by browser policy; awaiting user interaction.');
                return;
            }
            if (error.name === 'AbortError') {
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
    isCasting = false,
}: VideoPlayerProps) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const playerRef = useRef<VideoJsPlayer | null>(null);
    const hasSeekedRef = useRef(false);
    const assRendererRef = useRef<JASSUB | null>(null);
    const assVideoElRef = useRef<HTMLVideoElement | null>(null);
    const assSelectionGenRef = useRef(0);
    const assSubUrlRef = useRef<string | null>(null);
    const assFontsKeyRef = useRef('');
    const managedVttTracksRef = useRef<Record<number, ManagedVttTrack>>({});
    const onPlaybackErrorRef = useRef(onPlaybackError);
    const onReadyRef = useRef(onReady);
    const isCastingRef = useRef(isCasting);

    useEffect(() => {
        isCastingRef.current = isCasting;
        if (isCasting && playerRef.current && !playerRef.current.isDisposed()) {
            playerRef.current.pause();
        }
    }, [isCasting]);

    useEffect(() => {
        onPlaybackErrorRef.current = onPlaybackError;
    }, [onPlaybackError]);

    useEffect(() => {
        onReadyRef.current = onReady;
    }, [onReady]);

    // 1. Initialize Video.js once on mount
    useEffect(() => {
        if (!videoRef.current) return;

        const useVhsOverride = shouldOverrideNativeHls();

        const player = videojs(videoRef.current, {
            controls: false,
            autoplay: false,
            preload: 'auto',
            responsive: false,
            fluid: false,
            playsinline: true,
            html5: {
                nativeControlsForTouch: false,
                nativeTextTracks: false,
                nativeAudioTracks: !useVhsOverride,
                nativeVideoTracks: !useVhsOverride,
                hls: { overrideNative: useVhsOverride },
                vhs: {
                    overrideNative: useVhsOverride,
                    backBufferLength: BUFFER_CONFIG.BACK_BUFFER_SECONDS,
                    goalBufferLength: BUFFER_CONFIG.GOAL_BUFFER_SECONDS,
                    maxBufferLength: BUFFER_CONFIG.MAX_BUFFER_SECONDS,
                    maxBufferSize: BUFFER_CONFIG.MAX_BUFFER_BYTES,
                    enableLowInitialPlaylist: false,
                    smoothQualityChange: true,
                    handleManifestRedirects: true,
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
            assSubUrlRef.current = null;
            assFontsKeyRef.current = '';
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

        const isAudioSwitch = pendingAudioSwitchSeekRef.current !== null;
        const shouldAutoplay = !isAudioSwitch || !player.paused();

        let seekTo: number | null = null;
        let isResumeSeek = false;

        if (isAudioSwitch) {
            seekTo = pendingAudioSwitchSeekRef.current;
            pendingAudioSwitchSeekRef.current = null;
        } else if (!hasSeekedRef.current && startTicksRef.current > 0) {
            seekTo = startTicksRef.current / 10_000_000;
            isResumeSeek = true;
        }

        player.pause();
        player.src(srcType ? { src, type: srcType } : src);
        const techName = player.tech({ IWillNotUseThisInPlugins: true })?.name_;
        const currentSrc = player.currentSource();
        console.log({ techName, currentSrc });

        if (seekTo !== null) {
            const target = seekTo;
            let didSeek = false;
            let hasLoadedNewMetadata = false;

            const cleanupSeekListeners = () => {
                player.off('loadedmetadata', handleLoadedMetadata);
                player.off('durationchange', performInitialSeek);
                player.off('canplay', performInitialSeek);
            };

            const performInitialSeek = () => {
                if (didSeek || !hasLoadedNewMetadata || player.isDisposed()) return;

                if (!seekToValidPosition(player, target)) {
                    return;
                }

                didSeek = true;
                if (isResumeSeek) {
                    hasSeekedRef.current = true;
                }
                cleanupSeekListeners();
                if (shouldAutoplay && !isCastingRef.current) {
                    attemptAutoplay(player);
                }
            };

            const handleLoadedMetadata = () => {
                hasLoadedNewMetadata = true;
                performInitialSeek();
            };

            player.on('loadedmetadata', handleLoadedMetadata);
            player.on('durationchange', performInitialSeek);
            player.on('canplay', performInitialSeek);

            return cleanupSeekListeners;
        }

        if (shouldAutoplay) {
            attemptAutoplay(player);
        }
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

            const trackKey = subtitle.index ?? index;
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
                managedVttTracksRef.current[trackKey] = { handle, textTrack };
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

    const subtitleTrackIndexRef = useRef<number | null>(subtitleTrackIndex);
    useEffect(() => {
        subtitleTrackIndexRef.current = subtitleTrackIndex;
    }, [subtitleTrackIndex]);

    // 3B. Update active VTT track mode without re-fetching subtitle files
    useEffect(() => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;

        const player = playerRef.current;

        const syncActiveTrackMode = () => {
            const activeIndex = subtitleTrackIndexRef.current;
            Object.entries(managedVttTracksRef.current).forEach(([keyStr, { textTrack }]) => {
                textTrack.mode = Number(keyStr) === activeIndex ? 'showing' : 'disabled';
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
    }, [subtitles, src]);

    useEffect(() => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;

        Object.entries(managedVttTracksRef.current).forEach(([keyStr, { textTrack }]) => {
            textTrack.mode = Number(keyStr) === subtitleTrackIndex ? 'showing' : 'disabled';
        });
    }, [subtitleTrackIndex]);

    // 4. Manage JASSUB lifecycle, underlying <video> element binding, and async race protection
    useEffect(() => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;

        const player = playerRef.current;
        const generation = ++assSelectionGenRef.current;

        const destroyAssRenderer = () => {
            if (!assRendererRef.current) return;
            assRendererRef.current.destroy();
            assRendererRef.current = null;
            assVideoElRef.current = null;
            assSubUrlRef.current = null;
            assFontsKeyRef.current = '';
        };

        let isCancelled = false;

        const activeTrack =
            subtitleTrackIndex !== null
                ? (subtitles?.find((track, idx) => (track.index ?? idx) === subtitleTrackIndex) ??
                  null)
                : null;
        const needsAss = Boolean(src && activeTrack && activeTrack.format === 'ass');

        if (!src || !needsAss) {
            destroyAssRenderer();
            return () => {
                isCancelled = true;
            };
        }

        const videoEl = player.el()?.querySelector('video') as HTMLVideoElement | null;
        if (!videoEl || !activeTrack) {
            return () => {
                isCancelled = true;
            };
        }

        if (assRendererRef.current && assVideoElRef.current !== videoEl) {
            destroyAssRenderer();
        }

        const normalizedFonts = Array.from(new Set(subtitleFonts ?? []));
        const fontsKey = normalizedFonts.join('|');

        if (!assRendererRef.current) {
            const renderer = new JASSUB({
                video: videoEl,
                subUrl: activeTrack.src,
                fonts: subtitleFonts,
            });
            assRendererRef.current = renderer;
            assVideoElRef.current = videoEl;
            assSubUrlRef.current = activeTrack.src;
            assFontsKeyRef.current = fontsKey;

            renderer.ready.catch((error) => console.error('Error initializing ASS subtitles:', error));
            return;
        }

        const renderer = assRendererRef.current;
        const urlChanged = assSubUrlRef.current !== activeTrack.src;
        const fontsChanged = assFontsKeyRef.current !== fontsKey;

        if (!urlChanged && !fontsChanged) return;

        renderer.ready
            .then(async () => {
                if (
                    isCancelled ||
                    assRendererRef.current !== renderer ||
                    assSelectionGenRef.current !== generation
                ) {
                    return;
                }

                if (fontsChanged) {
                    if (subtitleFonts?.length) {
                        try {
                            await renderer.renderer.addFonts(subtitleFonts);
                        } catch (error) {
                            console.warn('Error loading ASS subtitle fonts:', error);
                        }
                    }
                    assFontsKeyRef.current = fontsKey;
                }

                if (
                    isCancelled ||
                    assRendererRef.current !== renderer ||
                    assSelectionGenRef.current !== generation
                ) {
                    return;
                }

                if (urlChanged) {
                    await renderer.renderer.setTrackByUrl(activeTrack.src);
                    assSubUrlRef.current = activeTrack.src;
                }
            })
            .catch((error) => console.error('Error updating ASS subtitles:', error));
        
        return () => {
            isCancelled = true;
        };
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
                style={{ maxWidth: '100%', maxHeight: '100%', width: '100%', height: '100%' }}
            />
        </div>
    );
};

export default VideoPlayer;