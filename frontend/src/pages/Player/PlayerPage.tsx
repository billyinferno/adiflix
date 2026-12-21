import { useReportPlaybackProgress } from '@pelagica/core';
import { usePlaybackStart } from '@pelagica/core';
import { usePlaybackStop } from '@pelagica/core';
import { useCloseLiveStream } from '@pelagica/core';
import { useParams, useSearchParams } from 'react-router';
import VideoPlayer from '@/pages/Player/VideoPlayer';
import PlayerControls from '@/pages/Player/PlayerControls';
import PlayerLoading from '@/pages/Player/PlayerLoading';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import type { MoviElement } from 'movi-player/react';
import {
    getPrimaryImageUrl,
    getSubtitleUrl,
    getPlaybackStreamUrl,
} from '@pelagica/core';
import { usePlaybackInfo } from '@pelagica/core';
import { useMediaSegments } from '@pelagica/core';
import { useAdjacentItems } from '@pelagica/core';
import { getUserId } from '@pelagica/core';
import { getLastAudioLanguage, getLastSubtitleLanguage } from '@/utils/localstorageLastlanguage';
import { useUserConfiguration } from '@pelagica/core';
import { usePlayerItem } from '@pelagica/core';
import { useMusicPlayback } from '@/hooks/useMusicPlayback';
import { clearCodecCache } from '@pelagica/core';
import {
    hideTrafficLights,
    showTrafficLights,
    isDesktopApp,
    toggleNativeFullscreen,
    onNativeFullscreenChange,
} from '@/utils/desktopApp';
import type { SubtitleTrack } from '@/utils/moviSubtitleBridge';

const PLAYBACK_PROGRESS_REPORT_MIN_PLAYTIME_SECONDS = 5;
const PLAYBACK_PROGRESS_REPORT_INTERVAL_MS = 5000;

const PlayerPage = () => {
    const { t } = useTranslation('player');
    const params = useParams<{ itemId: string }>();
    const itemId = params.itemId;
    const [searchParams] = useSearchParams();
    const startTicksParam = Number(searchParams.get('startTicks'));
    const hasUserSelectedSubtitleRef = useRef(false);
    const hasUserSelectedAudioRef = useRef(false);
    const hasAttemptedTranscodeFallbackRef = useRef(false);
    const completedRef = useRef(false);
    const [playerState, setPlayerState] = useState<{
        itemId: string | undefined;
        player: MoviElement;
    } | null>(null);
    const player = playerState && playerState.itemId === itemId ? playerState.player : null;
    const handlePlayerReady = useCallback(
        (readyPlayer: MoviElement) => setPlayerState({ itemId, player: readyPlayer }),
        [itemId]
    );
    const [forceTranscode, setForceTranscode] = useState(false);
    const {
        data: userConfiguration,
        isLoading: isLoadingUserConfiguration,
        error: userConfigurationError,
    } = useUserConfiguration(getUserId());
    const { data: item, isLoading, error } = usePlayerItem(itemId, true);

    const mediaStreams = item?.MediaStreams;

    const audioStreams = useMemo(
        () => mediaStreams?.filter((s) => s.Type === 'Audio') ?? [],
        [mediaStreams]
    );

    const subtitleStreams = useMemo(
        () => mediaStreams?.filter((s) => s.Type === 'Subtitle') ?? [],
        [mediaStreams]
    );

    const resolvedAudio = useMemo(() => {
        const indexedAudioStreams = audioStreams.filter((s) => s.Index != null);
        const fallbackIndex = indexedAudioStreams[0]?.Index ?? null;

        if (!item || indexedAudioStreams.length === 0) {
            return { index: fallbackIndex, matchedPreferred: false };
        }

        const lastAudio = getLastAudioLanguage(item.Id!);
        if (lastAudio !== null && indexedAudioStreams.some((s) => s.Index === lastAudio)) {
            return { index: lastAudio, matchedPreferred: false };
        }

        const preferred = userConfiguration?.AudioLanguagePreference;
        if (!preferred) {
            return { index: fallbackIndex, matchedPreferred: false };
        }

        const match = indexedAudioStreams.find((s) => s.Language === preferred);
        if (match?.Index != null) {
            return { index: match.Index, matchedPreferred: true };
        }

        return { index: fallbackIndex, matchedPreferred: false };
    }, [item, audioStreams, userConfiguration?.AudioLanguagePreference]);

    const resolvedSubtitleTrackIndex = useMemo(() => {
        if (!item || subtitleStreams.length === 0) return null;

        const lastSubtitle = getLastSubtitleLanguage(item.Id!);
        if (lastSubtitle !== null) {
            if (lastSubtitle >= 0 && lastSubtitle < subtitleStreams.length) {
                return lastSubtitle;
            }
            const byStreamIndex = subtitleStreams.findIndex((s) => s.Index === lastSubtitle);
            if (byStreamIndex >= 0) return byStreamIndex;
        }

        const preferred = userConfiguration?.SubtitleLanguagePreference;
        if (!preferred) return null;

        const match = subtitleStreams.findIndex((s) => s.Language === preferred);
        return match >= 0 ? match : null;
    }, [item, subtitleStreams, userConfiguration?.SubtitleLanguagePreference]);

    const [audioTrackIndex, setAudioTrackIndex] = useState<number | null>(resolvedAudio.index);
    const [subtitleTrackIndex, setSubtitleTrackIndex] = useState<number | null>(
        resolvedSubtitleTrackIndex
    );
    const containerRef = useRef<HTMLDivElement>(null);
    const progressReportingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const lastPositionRef = useRef<number>(0);
    const liveStreamIdRef = useRef<string | undefined>(undefined);
    const pendingAudioSwitchSeekRef = useRef<number | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const {
        data: adjacentItems,
        isLoading: isLoadingAdjacentItems,
        error: adjacentItemsError,
    } = useAdjacentItems(item, getUserId());
    const {
        data: mediaSegments,
        isLoading: isLoadingMediaSegments,
        error: mediaSegmentsError,
    } = useMediaSegments(itemId);
    const {
        data: playbackInfo,
        isLoading: isLoadingPlaybackInfo,
        error: playbackInfoError,
    } = usePlaybackInfo(itemId, getUserId() || undefined, audioTrackIndex ?? undefined, forceTranscode);

    const playSessionId = playbackInfo?.playSessionId || '';
    const playSessionIdRef = useRef(playSessionId);
    useEffect(() => {
        playSessionIdRef.current = playSessionId;
    }, [playSessionId]);

    const flushPlaybackPosition = useCallback(() => {
        if (!player || !player.isConnected) return;
        const currentTime = player.currentTime;
        if (typeof currentTime === 'number' && Number.isFinite(currentTime) && currentTime > 0) {
            lastPositionRef.current = Math.floor(currentTime * 10_000_000);
        }
    }, [player]);

    const streamResult = useMemo(() => {
        if (!itemId || !playbackInfo) return null;

        return getPlaybackStreamUrl(itemId, playbackInfo.playMethod, {
            playSessionId: playbackInfo.playSessionId,
            audioStreamIndex: audioTrackIndex ?? undefined,
            mediaSourceId: playbackInfo.mediaSource.Id || undefined,
            container: playbackInfo.mediaSource.Container?.split(',')[0] || undefined,
            transcodingUrl: playbackInfo.mediaSource.TranscodingUrl,
        });
    }, [itemId, playbackInfo, audioTrackIndex]);

    const { reportProgress } = useReportPlaybackProgress();
    const { startPlayback } = usePlaybackStart();
    const { stopPlayback } = usePlaybackStop();
    const { closeLiveStream } = useCloseLiveStream();
    const { clearPlayback } = useMusicPlayback();

    useEffect(() => {
        liveStreamIdRef.current = playbackInfo?.liveStreamId;
    }, [playbackInfo?.liveStreamId]);

    useEffect(() => {
        const doc = document as Document & { webkitFullscreenElement?: Element | null };
        const handleFullscreenChange = () => {
            setIsFullscreen(Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement));
        };

        document.addEventListener('fullscreenchange', handleFullscreenChange);
        document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
            document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
        };
    }, []);

    // The desktop app toggles native window fullscreen instead of the DOM Fullscreen API, so keep isFullscreen in sync with native fullscreen changes
    useEffect(() => {
        return onNativeFullscreenChange(setIsFullscreen);
    }, []);

    // Hide the macOS traffic lights while the player is open so they don't cover the back button
    useEffect(() => {
        hideTrafficLights();
        return () => {
            showTrafficLights();
        };
    }, []);

    // Reset everything when navigating to a new item
    useEffect(() => {
        queueMicrotask(() => {
            hasUserSelectedAudioRef.current = false;
            hasUserSelectedSubtitleRef.current = false;
            pendingAudioSwitchSeekRef.current = null;
            hasAttemptedTranscodeFallbackRef.current = false;
            completedRef.current = false;

            setPlayerState((prev) => (prev && prev.itemId === itemId ? prev : null));
            setForceTranscode(false);
            setAudioTrackIndex(resolvedAudio.index);
            setSubtitleTrackIndex(resolvedSubtitleTrackIndex);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [itemId]);

    useEffect(() => {
        if (resolvedSubtitleTrackIndex === null) return;
        if (hasUserSelectedSubtitleRef.current) return;

        // Don't enable subtitles if the audio matched preferred language
        if (resolvedAudio.matchedPreferred) return;

        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSubtitleTrackIndex(resolvedSubtitleTrackIndex);
    }, [resolvedSubtitleTrackIndex, resolvedAudio.matchedPreferred]);

    useEffect(() => {
        if (resolvedAudio.index === null) return;
        if (hasUserSelectedAudioRef.current) return;

        setAudioTrackIndex(resolvedAudio.index);
    }, [resolvedAudio.index]);

    const posterUrl = useMemo(() => {
        if (!item?.Id) return undefined;
        return getPrimaryImageUrl(item?.Id);
    }, [item?.Id]);

    const startTicks =
        Number.isFinite(startTicksParam) && startTicksParam > 0
            ? startTicksParam
            : item?.UserData?.PlaybackPositionTicks || 0;

    const handleToggleFullscreen = () => {
        if (!containerRef.current) return;

        if (isDesktopApp()) {
            toggleNativeFullscreen();
            return;
        }

        const doc = document as Document & {
            webkitFullscreenElement?: Element | null;
            webkitExitFullscreen?: () => Promise<void> | void;
            mozFullScreenElement?: Element | null;
            mozCancelFullScreen?: () => Promise<void> | void;
            msFullscreenElement?: Element | null;
            msExitFullscreen?: () => Promise<void> | void;
        };

        const container = containerRef.current as HTMLElement & {
            webkitRequestFullscreen?: () => Promise<void> | void;
            mozRequestFullScreen?: () => Promise<void> | void;
            msRequestFullscreen?: () => Promise<void> | void;
        };

        const fullscreenEl =
            doc.fullscreenElement ||
            doc.webkitFullscreenElement ||
            doc.mozFullScreenElement ||
            doc.msFullscreenElement;

        // Exit fullscreen if currently active
        if (fullscreenEl) {
            if (doc.exitFullscreen) {
                doc.exitFullscreen();
            } else if (doc.webkitExitFullscreen) {
                doc.webkitExitFullscreen();
            } else if (doc.mozCancelFullScreen) {
                doc.mozCancelFullScreen();
            } else if (doc.msExitFullscreen) {
                doc.msExitFullscreen();
            }
            return;
        }

        // Try standard / prefixed container fullscreen (Desktop browsers, Android, iPadOS)
        if (container.requestFullscreen) {
            container.requestFullscreen().catch(() => {
                // Fallback if container fullscreen is rejected
                triggerIOSVideoFullscreen(container);
            });
        } else if (container.webkitRequestFullscreen) {
            container.webkitRequestFullscreen();
        } else if (container.mozRequestFullScreen) {
            container.mozRequestFullScreen();
        } else if (container.msRequestFullscreen) {
            container.msRequestFullscreen();
        } else {
            // 3. iPhone Safari fallback: only <video>.webkitEnterFullscreen() is supported
            triggerIOSVideoFullscreen(container);
        }
    };

    const triggerIOSVideoFullscreen = (container: HTMLElement) => {
        const videoEl = container.querySelector('video') as (HTMLVideoElement & {
            webkitEnterFullscreen?: () => void;
        }) | null;

        if (videoEl?.webkitEnterFullscreen) {
            videoEl.webkitEnterFullscreen();
        }
    };

    useEffect(() => {
        if (!itemId || !player) return;

        // Clear any music playback when starting video
        clearPlayback();

        // The position must always belong to the current item, never to the previous one
        lastPositionRef.current = startTicks;

        // get the current session id
        const sessionId = playSessionIdRef.current;

        // Report playback start
        startPlayback({ itemId, positionTicks: startTicks, playSessionId: sessionId });

        const reportPlayerProgress = () => {
            if (!player || !player.isConnected) return;

            try {
                const currentTime = player.currentTime || 0;
                if (currentTime <= PLAYBACK_PROGRESS_REPORT_MIN_PLAYTIME_SECONDS) return;
                const positionTicks = Math.floor(currentTime * 10000000); // Convert to ticks
                const isPaused = player.paused;
                const volumeLevel = (player.volume ?? 1) * 100;
                const isMuted = player.muted;

                lastPositionRef.current = positionTicks;

                reportProgress({
                    itemId,
                    positionTicks,
                    isPaused,
                    playSessionId: sessionId,
                    volumeLevel,
                    isMuted,
                });
            } catch (error) {
                console.error('Error reporting progress:', error);
            }
        };

        const userId = getUserId() || undefined;

        const handleEnded = () => {
            completedRef.current = true;
            if (item?.RunTimeTicks) {
                lastPositionRef.current = item.RunTimeTicks;
            }
        };

        // flush playback position if user seek
        player.addEventListener('seeked', flushPlaybackPosition);
        player.addEventListener('ended', handleEnded);

        // Report playback progress every X seconds
        reportPlayerProgress();
        progressReportingIntervalRef.current = setInterval(
            reportPlayerProgress,
            PLAYBACK_PROGRESS_REPORT_INTERVAL_MS
        );

        return () => {
            // Clear event listener to flush the playback position
            player.removeEventListener('seeked', flushPlaybackPosition);
            player.removeEventListener('ended', handleEnded);
            
            // Then clear the interval
            if (progressReportingIntervalRef.current) {
                clearInterval(progressReportingIntervalRef.current);
            }

            // Call the actual playback position
            flushPlaybackPosition();

            // Here we need the last know position since the player might be already in the shadow realm
            stopPlayback({
                itemId,
                positionTicks: lastPositionRef.current,
                markCompleted: completedRef.current,
                userId,
            });

            if (liveStreamIdRef.current) {
                closeLiveStream(liveStreamIdRef.current);
                liveStreamIdRef.current = undefined;
            }
        };
    }, [
        itemId,
        player,
        reportProgress,
        startPlayback,
        startTicks,
        stopPlayback,
        closeLiveStream,
        clearPlayback,
        playSessionId,
        flushPlaybackPosition,
        item?.RunTimeTicks,
    ]);

    const handlePlaybackError = useCallback(
        (playbackError: unknown) => {
            if (!playbackError) return;

            if (hasAttemptedTranscodeFallbackRef.current) {
                toast.error(t('playbackDecodeErrorFailed'));
                return;
            }

            hasAttemptedTranscodeFallbackRef.current = true;
            clearCodecCache();
            toast.error(t('playbackDecodeErrorRetrying'));
            setForceTranscode(true);
        },
        [t]
    );

    const handleAudioTrackChange = (index: number) => {
        pendingAudioSwitchSeekRef.current = player?.currentTime ?? null;
        hasUserSelectedAudioRef.current = true;
        setAudioTrackIndex(index);
    };

    const handleSubtitleTrackChange = (index: number | null) => {
        hasUserSelectedSubtitleRef.current = true;
        setSubtitleTrackIndex(index);
    };

    const subtitleTracks = useMemo(() => {
        if (!item?.Id || !item?.MediaStreams) return [];

        const mediaSourceId = playbackInfo?.mediaSource.Id || item.Id;
        const subtitles = item.MediaStreams.filter((s) => s.Type === 'Subtitle');

        return subtitles.map((subtitle, index): SubtitleTrack => {
            const streamIndex = subtitle.Index ?? index;
            return {
                src: getSubtitleUrl(item.Id!, mediaSourceId, streamIndex, 'vtt'),
                srclang: subtitle.Language || 'und',
                label: subtitle.DisplayTitle || subtitle.Language || `Subtitle ${streamIndex}`,
                default: subtitle.IsDefault || false,
                format: 'vtt',
            };
        });
    }, [item, playbackInfo?.mediaSource.Id]);

    if (
        isLoading ||
        isLoadingMediaSegments ||
        isLoadingAdjacentItems ||
        isLoadingUserConfiguration ||
        isLoadingPlaybackInfo
    ) {
        return <PlayerLoading />;
    }

    if (
        error ||
        mediaSegmentsError ||
        adjacentItemsError ||
        userConfigurationError ||
        playbackInfoError
    ) {
        return (
            <p>
                Error loading item:{' '}
                {error?.message ||
                    mediaSegmentsError?.message ||
                    adjacentItemsError?.message ||
                    userConfigurationError?.message ||
                    playbackInfoError?.message}
            </p>
        );
    }

    if (!item || !streamResult) {
        return <p>Item not found</p>;
    }

    return (
        <div ref={containerRef} className="relative w-full h-screen bg-black flex overflow-hidden">
            <VideoPlayer
                key={itemId}
                src={streamResult.url}
                poster={posterUrl}
                onReady={handlePlayerReady}
                onPlaybackError={handlePlaybackError}
                startTicks={startTicks}
                subtitles={subtitleTracks}
                pendingAudioSwitchSeekRef={pendingAudioSwitchSeekRef}
                subtitleTrackIndex={subtitleTrackIndex}
            />
            <PlayerControls
                item={item}
                player={player}
                audioTrackIndex={audioTrackIndex}
                onAudioTrackChange={handleAudioTrackChange}
                subtitleTrackIndex={subtitleTrackIndex}
                onSubtitleTrackChange={handleSubtitleTrackChange}
                isFullscreen={isFullscreen}
                onFullscreenToggle={handleToggleFullscreen}
                mediaSegments={mediaSegments}
                previousItem={adjacentItems?.previousItem}
                nextItem={adjacentItems?.nextItem}
                srcUrl={streamResult.url}
                containerRef={containerRef}
            />
        </div>
    );
};

export default PlayerPage;
