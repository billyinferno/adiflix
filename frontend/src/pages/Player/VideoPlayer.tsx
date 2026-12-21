import { useCallback, useEffect, useRef, useState } from 'react';
import { MoviPlayer, MoviTrack, type MoviElement } from 'movi-player/react';
import { 
    type SubtitleTrack,
    getSubtitleLangKey,
    syncExternalSubtitleOverlay,
    syncInnerSubtitleTracks
 } from '@/utils/moviSubtitleBridge';

const END_OF_STREAM_MARGIN_SECONDS = 0.1;
const SEEK_TOLERANCE_SECONDS = 0.25;

const SUBTITLE_OVERRIDE_CSS = `
    .movi-subtitle-overlay.movi-subtitle-format-vtt {
        inset: auto 0 0 0 !important;
        left: 0 !important;
        right: 0 !important;
        width: 100% !important;
        height: auto !important;
        padding: 0 2rem calc(clamp(4.5rem, 10vh, 7.5rem) + env(safe-area-inset-bottom, 0px)) !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: flex-end !important;
        align-items: center !important;
        text-align: center !important;
        transform: none !important;
        z-index: 10 !important;
    }

    .movi-subtitle-overlay.movi-subtitle-format-vtt .movi-subtitle-anchor {
        position: static !important;
        left: auto !important;
        right: auto !important;
        padding: 0 !important;
        margin: 0 auto !important;
        width: fit-content !important;
        max-width: min(85vw, 64rem) !important;
        align-self: center !important;
        transform: none !important;
    }

    .movi-subtitle-overlay.movi-subtitle-format-vtt .movi-subtitle-block,
    .movi-subtitle-overlay.movi-subtitle-format-vtt .movi-subtitle-line,
    .movi-subtitle-overlay.movi-subtitle-format-vtt .movi-subtitle-new {
        width: 100% !important;
        margin-inline: auto !important;
        text-align: center !important;
    }

    .movi-subtitle-overlay.movi-subtitle-format-vtt .movi-subtitle-block {
        background: rgba(0, 0, 0, 0.75) !important;
        padding: 0.25em 0.65em !important;
        border-radius: 0.25rem !important;
    }

    .movi-subtitle-overlay.movi-subtitle-format-vtt .movi-subtitle-line,
    .movi-subtitle-overlay.movi-subtitle-format-vtt .movi-subtitle-new {
        background: transparent !important;
        box-shadow: none !important;
    }
`;

interface VideoPlayerProps {
    src: string;
    poster?: string;
    startTicks: number;
    subtitles?: SubtitleTrack[];
    onReady?: (player: MoviElement) => void;
    onPlaybackError?: (error: unknown) => void;
    pendingAudioSwitchSeekRef: React.MutableRefObject<number | null>;
    subtitleTrackIndex: number | null;
}

const attachSubtitleOverride = (playerHost: Element | null) => {
    const shadow = playerHost?.shadowRoot;
    if (!shadow) return () => {};

    const existing = shadow.querySelector('style[data-adiflix-vtt-fix="true"]');
    if (existing) {
        existing.textContent = SUBTITLE_OVERRIDE_CSS;
        return () => existing.remove();
    }

    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-adiflix-vtt-fix', 'true');
    styleEl.textContent = SUBTITLE_OVERRIDE_CSS;
    shadow.appendChild(styleEl);

    return () => {
        styleEl.remove();
    };
}

const seekToValidPosition = (player: MoviElement, requestedSeconds: number): boolean => {
    if (!Number.isFinite(requestedSeconds) || requestedSeconds < 0) {
        return false;
    }

    try {
        const duration = player.duration;
        if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
            return false;
        }

        const maxSeekableTime = Math.max(0, duration - END_OF_STREAM_MARGIN_SECONDS);
        const clampedTarget = Math.min(requestedSeconds, maxSeekableTime);

        const current = player.currentTime;
        if (
            typeof current === 'number' &&
            Math.abs(current - clampedTarget) < SEEK_TOLERANCE_SECONDS
        ) {
            return true;
        }

        player.currentTime = clampedTarget;
        return true;
    } catch (error) {
        console.warn('VideoPlayer: Unable to seek to target position:', requestedSeconds, error);
        return false;
    }
};

const attemptAutoplay = (player: MoviElement): void => {
    const playPromise = player.play();
    if (!playPromise || typeof playPromise.catch !== 'function') {
        return;
    }

    playPromise.catch((error: unknown) => {
        if (error instanceof DOMException) {
            if (error.name === 'NotAllowedError') {
                console.info(
                    'VideoPlayer: Autoplay prevented by browser policy; awaiting user interaction.'
                );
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
    poster,
    startTicks,
    subtitles,
    onReady,
    onPlaybackError,
    pendingAudioSwitchSeekRef,
    subtitleTrackIndex,
}: VideoPlayerProps) => {
    const [playerEl, setPlayerEl] = useState<MoviElement | null>(null);
    const hasSeekedRef = useRef(false);
    const wasPlayingBeforeSwitchRef = useRef(false);
    const startTicksRef = useRef(startTicks);
    const onPlaybackErrorRef = useRef(onPlaybackError);
    const onReadyRef = useRef(onReady);
    const subtitleTrackIndexRef = useRef(subtitleTrackIndex);
    const subtitlesRef = useRef(subtitles);

    useEffect(() => {
        onPlaybackErrorRef.current = onPlaybackError;
    }, [onPlaybackError]);

    useEffect(() => {
        onReadyRef.current = onReady;
    }, [onReady]);

    useEffect(() => {
        startTicksRef.current = startTicks;
    }, [startTicks]);

    useEffect(() => {
        subtitleTrackIndexRef.current = subtitleTrackIndex;
        subtitlesRef.current = subtitles;
    }, [subtitleTrackIndex, subtitles]);

    useEffect(() => {
        hasSeekedRef.current = false;
    }, [src]);

    const handlePlayerReady = useCallback((el: MoviElement) => {
        setPlayerEl(el);
        onReadyRef.current?.(el);
    }, []);

    const handleError = useCallback((error: unknown) => {
        console.error('movi-player playback error:', error);
        onPlaybackErrorRef.current?.(error);
    }, []);

    useEffect(() => {
        const player = playerEl;
        if (!player || !player.isConnected || !src) return;
        if (subtitleTrackIndex === null || !subtitles?.length) {
            syncExternalSubtitleOverlay(player);
            return;
        }

        syncExternalSubtitleOverlay(player);
        const timer = window.setInterval(() => {
            if ((player as MoviElement & { seeking?: boolean }).seeking) return;
            syncExternalSubtitleOverlay(player);
        }, 100);

        return () => window.clearInterval(timer);
    }, [playerEl, src, subtitleTrackIndex, subtitles?.length]);

    useEffect(() => {
        const player = playerEl;
        if (!player || !player.isConnected || !src) return;

        const detach = attachSubtitleOverride(player);
        return () => {
            detach();
        };
    }, [playerEl, src]);

    // Manage source-change seeking, autoplay preservation, and teardown
    useEffect(() => {
        const player = playerEl;
        if (!player || !player.isConnected) return;

        if (!src) {
            player.pause();
            return;
        }

        const isAudioSwitch = pendingAudioSwitchSeekRef.current !== null;
        const shouldAutoplay = isAudioSwitch ? wasPlayingBeforeSwitchRef.current : true;

        let seekTo: number | null = null;
        let isResumeSeek = false;

        if (isAudioSwitch) {
            wasPlayingBeforeSwitchRef.current = !player.paused;
            seekTo = pendingAudioSwitchSeekRef.current;
            pendingAudioSwitchSeekRef.current = null;
        } else if (!hasSeekedRef.current && startTicksRef.current > 0) {
            seekTo = startTicksRef.current / 10_000_000;
            isResumeSeek = true;
        }

        const syncSubtitleSelection = () => {
            if (!player.isConnected) return;

            const tracks = subtitlesRef.current;
            syncInnerSubtitleTracks(player, tracks);

            const activeIndex = subtitleTrackIndexRef.current;
            const langKey =
                activeIndex !== null && tracks?.[activeIndex]
                    ? getSubtitleLangKey(tracks[activeIndex], activeIndex)
                    : null;

            void player.selectSubtitleLang(langKey);
        };

        if (seekTo !== null) {
            const target = seekTo;
            let didSeek = false;
            let didAttemptAutoplay = false;
            let hasLoadedNewMetadata = false;

            const maybeAutoplay = () => {
                if (!shouldAutoplay || didAttemptAutoplay) return;
                didAttemptAutoplay = true;
                attemptAutoplay(player);
            };

            const cleanupSeekListeners = () => {
                player.removeEventListener('loadedmetadata', handleLoadedMetadata);
                player.removeEventListener('durationchange', performInitialSeek);
                player.removeEventListener('canplay', performInitialSeek);
                player.removeEventListener('trackschange', syncSubtitleSelection);
            };

            const performInitialSeek = () => {
                if (didSeek || (!hasLoadedNewMetadata && player.readyState < 1) || !player.isConnected) return;

                if (!seekToValidPosition(player, target)) {
                    maybeAutoplay();
                    return;
                }

                didSeek = true;
                if (isResumeSeek) {
                    hasSeekedRef.current = true;
                }
                cleanupSeekListeners();
                maybeAutoplay();
            };

            const handleLoadedMetadata = () => {
                hasLoadedNewMetadata = true;
                syncSubtitleSelection();
                performInitialSeek();
            };

            player.addEventListener('loadedmetadata', handleLoadedMetadata);
            player.addEventListener('durationchange', performInitialSeek);
            player.addEventListener('canplay', performInitialSeek);
            player.addEventListener('trackschange', syncSubtitleSelection);

            // If a non-audio-switch load already reached HAVE_METADATA before listeners attached
            if (!isAudioSwitch && player.readyState >= 1) {
                handleLoadedMetadata();
            }

            return cleanupSeekListeners;
        }

        player.addEventListener('loadedmetadata', syncSubtitleSelection);
        player.addEventListener('trackschange', syncSubtitleSelection);

        if (shouldAutoplay) {
            attemptAutoplay(player);
        }

        return () => {
            player.removeEventListener('loadedmetadata', syncSubtitleSelection);
            player.removeEventListener('trackschange', syncSubtitleSelection);
        };
    }, [playerEl, src, pendingAudioSwitchSeekRef]);

    // Sync active subtitle selection with movi-player
    useEffect(() => {
        const player = playerEl;
        if (!player || !player.isConnected || !src) return;

        syncInnerSubtitleTracks(player, subtitles);

        const langKey =
            subtitleTrackIndex !== null && subtitles?.[subtitleTrackIndex]
                ? getSubtitleLangKey(subtitles[subtitleTrackIndex], subtitleTrackIndex)
                : null;

        void player.selectSubtitleLang(langKey);
    }, [playerEl, subtitleTrackIndex, subtitles, src]);

    return (
        <div
            className="w-full h-full overflow-hidden"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
            <MoviPlayer
                src={src || undefined}
                poster={poster}
                preload="auto"
                playsinline
                autoplay
                fallback="native"
                nohotkeys
                onReady={handlePlayerReady}
                onError={handleError}
                className="w-full h-full"
                style={{ display: 'block', width: '100%', height: '100%' }}
            >
                {subtitles?.map((subtitle, index) => (
                    <MoviTrack
                        key={`${subtitle.src}-${index}`}
                        src={subtitle.src}
                        kind="subtitles"
                        srcLang={getSubtitleLangKey(subtitle, index)}
                        label={subtitle.label}
                        format={subtitle.format ?? 'vtt'}
                    />
                ))}
            </MoviPlayer>
        </div>
    );
};

export default VideoPlayer;