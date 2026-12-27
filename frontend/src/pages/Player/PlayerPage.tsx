import {
    useReportPlaybackProgress,
    usePlaybackStart,
    usePlaybackStop,
    useMarkItemPlayed,
    useCloseLiveStream,
    getPrimaryImageUrl,
    getSubtitleUrl,
    getPlaybackStreamUrl,
    getAttachmentUrl,
    usePlaybackInfo,
    useMediaSegments,
    useAdjacentItems,
    getUserId,
    useUserConfiguration,
    usePlayerItem,
    clearCodecCache,
} from '@pelagica/core';
import { useParams, useSearchParams } from 'react-router';
import VideoPlayer, { type SubtitleTrack } from '@/pages/Player/VideoPlayer';
import PlayerControls from '@/pages/Player/PlayerControls';
import PlayerLoading from '@/pages/Player/PlayerLoading';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { getLastAudioLanguage, getLastSubtitleLanguage } from '@/utils/localstorageLastlanguage';
import { useMusicPlayback } from '@/hooks/useMusicPlayback';
import { useChromecast } from '@/hooks/useChromecast';
import { useLiveTvChannelList } from '@/pages/Live/useLiveTvChannelList';
import { addRecentChannel } from '@/pages/Live/liveTvUtils';
import {
    hideTrafficLights,
    showTrafficLights,
    isDesktopApp,
    toggleNativeFullscreen,
    onNativeFullscreenChange,
} from '@/utils/desktopApp';

const PLAYBACK_PROGRESS_REPORT_MIN_PLAYTIME_SECONDS = 5;
const PLAYBACK_PROGRESS_REPORT_INTERVAL_MS = 5000;
const FONT_ATTACHMENT_EXTENSION_PATTERN = /\.(ttf|otf|woff2?)$/i;

export type VideoJsPlayer = ReturnType<typeof import('video.js').default>;

const PlayerPage = () => {
    const { t } = useTranslation('player');
    const params = useParams<{ itemId: string }>();
    const itemId = params.itemId;
    const [searchParams] = useSearchParams();
    const startTicksParam = Number(searchParams.get('startTicks'));
    const hasUserSelectedSubtitleRef = useRef(false);
    const hasUserSelectedAudioRef = useRef(false);
    const hasAttemptedTranscodeFallbackRef = useRef(false);
    const [playerState, setPlayerState] = useState<{
        itemId: string | undefined;
        player: VideoJsPlayer;
    } | null>(null);
    const player = playerState !== null && playerState.itemId === itemId ? playerState.player : null;
    const handlePlayerReady = useCallback(
        (readyPlayer: VideoJsPlayer) => {
            setPlayerState({ itemId, player: readyPlayer });
        },
        [itemId]
    );
    const [forceTranscodeState, setForceTranscodeState] = useState<{
        itemId: string | undefined;
        value: boolean;
    } | null>(null);
    const forceTranscode =
        forceTranscodeState !== null && forceTranscodeState.itemId === itemId
            ? forceTranscodeState.value
            : false;
    const setForceTranscode = useCallback(
        (value: boolean) => {
            setForceTranscodeState({ itemId, value });
        },
        [itemId]
    );

    const {
        data: userConfiguration,
        isLoading: isLoadingUserConfiguration,
        error: userConfigurationError,
    } = useUserConfiguration(getUserId());
    const { data: item, isLoading, error } = usePlayerItem(itemId, true);

    const { mutate: markItemPlayed } = useMarkItemPlayed();
    const completedItemIdsRef = useRef<Set<string>>(new Set());
    const userId = getUserId();
    const itemRef = useRef(item);
    const lastPositionRef = useRef<number>(0);
    
    useEffect(() => {
        itemRef.current = item;
    }, [item]);

    // Reset position on item change outside the reporting effect
    const setLastPosition = useCallback((ticks: number) => {
        lastPositionRef.current = ticks;
    }, []);

    const handleMarkCompleted = useCallback(
        (targetItemId: string | undefined) => {
            if (!targetItemId || !userId) return;
            if (completedItemIdsRef.current.has(targetItemId)) return;

            completedItemIdsRef.current.add(targetItemId);
            const currentItem = itemRef.current;
            if (currentItem?.Id === targetItemId && currentItem.RunTimeTicks) {
                setLastPosition(currentItem.RunTimeTicks);
            }

            markItemPlayed({ itemId: targetItemId, userId });
        },
        [markItemPlayed, setLastPosition, userId]
    );

    const resolvedAudio = useMemo(() => {
        const audioStreams = item?.MediaStreams?.filter((s) => s.Type === 'Audio') ?? [];
        const fallbackIndex = audioStreams[0]?.Index ?? 1;

        if (!item || !userConfiguration) {
            return { index: fallbackIndex, matchedPreferred: false };
        }

        const lastAudio = getLastAudioLanguage(item.Id!);
        if (lastAudio !== null) {
            const exists = audioStreams.some((s) => s.Index === lastAudio);
            return {
                index: exists ? lastAudio : fallbackIndex,
                matchedPreferred: false,
            };
        }

        const preferred = userConfiguration.AudioLanguagePreference;
        if (!preferred) {
            return { index: fallbackIndex, matchedPreferred: false };
        }

        const match = audioStreams.find((s) => s.Language === preferred);
        if (match?.Index != null) {
            return { index: match.Index, matchedPreferred: true };
        }

        return { index: fallbackIndex, matchedPreferred: false };
    }, [item, userConfiguration]);

    const resolvedSubtitleTrackIndex = useMemo(() => {
        if (!item || !userConfiguration) return null;

        const subtitleStreams = item.MediaStreams?.filter((s) => s.Type === 'Subtitle') ?? [];
        if (subtitleStreams.length === 0) return null;

        const lastSubtitle = getLastSubtitleLanguage(item.Id!);
        if (lastSubtitle !== null && subtitleStreams.some((s) => s.Index === lastSubtitle)) {
            return lastSubtitle;
        }

        const preferred = userConfiguration.SubtitleLanguagePreference?.toLowerCase();
        if (preferred) {
            const preferredMatch = subtitleStreams.find(
                (s) => s.Language?.toLowerCase() === preferred
            );
            if (preferredMatch?.Index != null) return preferredMatch.Index;
        }

        const englishMatch = subtitleStreams.find((s) => {
            const lang = s.Language?.toLowerCase();
            return lang === 'eng' || lang === 'en';
        });
        if (englishMatch?.Index != null) return englishMatch.Index;

        const defaultMatch = subtitleStreams.find((s) => s.IsDefault);
        if (defaultMatch?.Index != null) return defaultMatch.Index;

        return null;
    }, [item, userConfiguration]);

    const [audioOverride, setAudioOverride] = useState<{
        itemId: string | undefined;
        index: number;
    } | null>(null);
    const audioTrackIndex =
        audioOverride !== null && audioOverride.itemId === itemId
            ? audioOverride.index
            : resolvedAudio.index;
    const setAudioTrackIndex = useCallback(
        (index: number) => {
            setAudioOverride({ itemId, index });
        },
        [itemId]
    );

    const [subtitleOverride, setSubtitleOverride] = useState<{
        itemId: string | undefined;
        index: number | null;
    } | null>(null);
    const subtitleTrackIndex =
        subtitleOverride !== null && subtitleOverride.itemId === itemId
            ? subtitleOverride.index
            : resolvedAudio.matchedPreferred
              ? null
              : resolvedSubtitleTrackIndex;
    const setSubtitleTrackIndex = useCallback(
        (index: number | null) => {
            setSubtitleOverride({ itemId, index });
        },
        [itemId]
    );

    const containerRef = useRef<HTMLDivElement>(null);
    const progressReportingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const liveStreamIdRef = useRef<string | undefined>(undefined);
    const pendingAudioSwitchSeekRef = useRef<number | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const isLiveChannel = item?.Type === 'TvChannel';
    const { channels: liveChannels } = useLiveTvChannelList({
        sortMode: localStorage.getItem('liveTvSortMode') === '"name"' ? 'name' : 'number',
        enabled: isLiveChannel,
    });
    const adjacentChannels = useMemo(() => {
        if (!isLiveChannel || liveChannels.length < 2) return null;
        const index = liveChannels.findIndex((channel) => channel.Id === itemId);
        if (index < 0) return null;
        const count = liveChannels.length;
        return {
            previousItem: liveChannels[(index - 1 + count) % count],
            nextItem: liveChannels[(index + 1) % count],
        };
    }, [isLiveChannel, liveChannels, itemId]);

    useEffect(() => {
        if (isLiveChannel && itemId) addRecentChannel(itemId);
    }, [isLiveChannel, itemId]);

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
    } = usePlaybackInfo(itemId, getUserId() || undefined, audioTrackIndex, forceTranscode);

    const playSessionId = playbackInfo?.playSessionId || '';
    const playSessionIdRef = useRef<string>(playSessionId);

    useEffect(() => {
        playSessionIdRef.current = playSessionId;
    }, [playSessionId]);

    const streamResult = useMemo(() => {
        if (!itemId || !playbackInfo) return null;

        return getPlaybackStreamUrl(itemId, playbackInfo.playMethod, {
            playSessionId: playbackInfo.playSessionId,
            audioStreamIndex: audioTrackIndex,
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
    const cast = useChromecast();
    const castRef = useRef(cast);

    useEffect(() => {
        castRef.current = cast;
    }, [cast]);

    useEffect(() => {
        liveStreamIdRef.current = playbackInfo?.liveStreamId;
    }, [playbackInfo?.liveStreamId]);

    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };

        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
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

    const startTicks =
        Number.isFinite(startTicksParam) && startTicksParam > 0
            ? startTicksParam
            : item?.UserData?.PlaybackPositionTicks || 0;

    const hasCapturedStartTicksRef = useRef(false);
    const startTicksRef = useRef(startTicks);
    const initialStartTicksRef = useRef<number>(startTicks);

    useEffect(() => {
        startTicksRef.current = startTicks;
    }, [startTicks]);

    // Reset per-item flags when navigating to a new item
    useEffect(() => {
        hasUserSelectedAudioRef.current = false;
        hasUserSelectedSubtitleRef.current = false;
        pendingAudioSwitchSeekRef.current = null;
        hasAttemptedTranscodeFallbackRef.current = false;
        hasCapturedStartTicksRef.current = false;
        initialStartTicksRef.current = startTicksRef.current;

        setLastPosition(startTicksRef.current);
    }, [itemId, setLastPosition]);

    useEffect(() => {
        if (!hasCapturedStartTicksRef.current && startTicks > 0) {
            initialStartTicksRef.current = startTicks;
            hasCapturedStartTicksRef.current = true;
            setLastPosition(startTicks);
        }
    }, [itemId, startTicks, setLastPosition]);

    const posterUrl = useMemo(() => {
        if (!item?.Id) return undefined;
        return getPrimaryImageUrl(item?.Id);
    }, [item?.Id]);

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

        const sessionStartTicks = initialStartTicksRef.current;
        const activePlaySessionId = playSessionIdRef.current || undefined;

        // Report playback start
        startPlayback({
            itemId,
            positionTicks: sessionStartTicks,
            playSessionId: activePlaySessionId,
        });

        const reportPlayerProgress = () => {
            if (!player || player.isDisposed?.()) return;

            try {
                const activeCast = castRef.current;
                const currentTime = activeCast.isCasting
                    ? activeCast.currentTime
                    : player.currentTime() || 0;
                if (currentTime <= PLAYBACK_PROGRESS_REPORT_MIN_PLAYTIME_SECONDS) return;
                const positionTicks = Math.floor(currentTime * 10000000); // Convert to ticks
                const isPaused = activeCast.isCasting ? activeCast.isPaused : player.paused();
                const volumeLevel = activeCast.isCasting
                    ? activeCast.volumeLevel * 100
                    : (player.volume() ?? 1) * 100;
                const isMuted = activeCast.isCasting ? activeCast.isMuted : player.muted();

                setLastPosition(positionTicks);

                reportProgress({
                    itemId,
                    positionTicks,
                    isPaused,
                    playSessionId: playSessionIdRef.current || undefined,
                    volumeLevel,
                    isMuted,
                });
            } catch (error) {
                console.error('Error reporting progress:', error);
            }
        };

        // Report playback progress every X seconds
        reportPlayerProgress();
        progressReportingIntervalRef.current = setInterval(
            reportPlayerProgress,
            PLAYBACK_PROGRESS_REPORT_INTERVAL_MS
        );

        return () => {
            // Clear interval first
            if (progressReportingIntervalRef.current) {
                clearInterval(progressReportingIntervalRef.current);
                progressReportingIntervalRef.current = null;
            }

            // Here we need the last know position since the player might be already in the shadow realm
            stopPlayback({
                itemId,
                positionTicks: lastPositionRef.current,
                playSessionId: playSessionIdRef.current || undefined,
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
        stopPlayback,
        closeLiveStream,
        clearPlayback,
        setLastPosition,
    ]);

    const handlePlaybackError = useCallback(
        (mediaError: MediaError | null) => {
            if (!mediaError || mediaError.code !== MediaError.MEDIA_ERR_DECODE) return;

            if (hasAttemptedTranscodeFallbackRef.current) {
                toast.error(t('playbackDecodeErrorFailed'));
                return;
            }

            hasAttemptedTranscodeFallbackRef.current = true;
            clearCodecCache();
            toast.error(t('playbackDecodeErrorRetrying'));
            setForceTranscode(true);
        },
        [t, setForceTranscode]
    );

    const handleAudioTrackChange = (index: number) => {
        pendingAudioSwitchSeekRef.current = player?.currentTime() || null;
        hasUserSelectedAudioRef.current = true;
        setAudioTrackIndex(index);
    };

    const handleSubtitleTrackChange = (index: number | null) => {
        hasUserSelectedSubtitleRef.current = true;
        setSubtitleTrackIndex(index);
    };

    const subtitleTracks = useMemo(() => {
        if (!item?.Id || !item?.MediaStreams) return [];

        const subtitles = item.MediaStreams.filter((s) => s.Type === 'Subtitle');

        return subtitles.map((subtitle): SubtitleTrack => {
            const streamIndex = subtitle.Index ?? 0;
            const codec = subtitle.Codec?.toLowerCase();
            const isAss = codec === 'ass' || codec === 'ssa';

            return {
                index: streamIndex,
                src: getSubtitleUrl(
                    item.Id!,
                    item.Id!,
                    streamIndex,
                    isAss ? (codec as 'ass' | 'ssa') : 'vtt'
                ),
                srclang: subtitle.Language || 'unknown',
                label: subtitle.DisplayTitle || subtitle.Language || `Subtitle ${streamIndex}`,
                default: subtitle.IsDefault || false,
                format: isAss ? 'ass' : 'vtt',
            };
        });
    }, [item]);

    const subtitleFonts = useMemo(() => {
        const attachments = playbackInfo?.mediaSource.MediaAttachments;
        if (!attachments || attachments.length === 0) return [];

        return attachments
            .filter(
                (attachment) =>
                    attachment.DeliveryUrl &&
                    (attachment.MimeType?.startsWith('font/') ||
                        FONT_ATTACHMENT_EXTENSION_PATTERN.test(attachment.FileName || ''))
            )
            .map((attachment) => getAttachmentUrl(attachment.DeliveryUrl!));
    }, [playbackInfo?.mediaSource.MediaAttachments]);

    const handleToggleCast = useCallback(async () => {
        if (cast.isCasting) {
            const lastCastTime = cast.stopCasting();
            if (player && !player.isDisposed?.() && lastCastTime > 0) {
                player.currentTime(lastCastTime);
            }
            return;
        }

        if (!item?.Id || !streamResult) return;

        const castSubtitles = subtitleTracks.map((sub) => ({
            src: getSubtitleUrl(item.Id!, item.Id!, sub.index ?? 0, 'vtt'),
            srclang: sub.srclang,
            label: sub.label,
        }));

        const castSubtitle =
            item.Type === 'Episode' && item.SeriesName
                ? `${item.SeriesName} · S${item.ParentIndexNumber ?? 0}E${item.IndexNumber ?? 0}`
                : item.ProductionYear?.toString();

        await cast.startCasting({
            url: streamResult.url,
            contentType: streamResult.mimeType,
            title: item.Name || '',
            subtitle: castSubtitle,
            posterUrl,
            currentTime: player?.currentTime() || startTicks / 10_000_000,
            subtitles: castSubtitles,
            activeSubtitleIndex: subtitleTrackIndex,
        });
    }, [cast, item, player, posterUrl, startTicks, streamResult, subtitleTrackIndex, subtitleTracks]);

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
                srcType={streamResult.mimeType}
                poster={posterUrl}
                onReady={handlePlayerReady}
                onPlaybackError={handlePlaybackError}
                startTicks={startTicks}
                subtitles={subtitleTracks}
                subtitleFonts={subtitleFonts}
                pendingAudioSwitchSeekRef={pendingAudioSwitchSeekRef}
                subtitleTrackIndex={subtitleTrackIndex}
                isCasting={cast.isCasting}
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
                previousItem={adjacentChannels?.previousItem ?? adjacentItems?.previousItem}
                nextItem={adjacentChannels?.nextItem ?? adjacentItems?.nextItem}
                liveChannels={isLiveChannel ? liveChannels : undefined}
                srcUrl={streamResult.url}
                containerRef={containerRef}
                onMarkCompleted={handleMarkCompleted}
                cast={{
                    isAvailable: cast.isCastAvailable,
                    isCasting: cast.isCasting,
                    deviceName: cast.deviceName,
                    isPaused: cast.isPaused,
                    currentTime: cast.currentTime,
                    duration: cast.duration,
                    volumeLevel: cast.volumeLevel,
                    isMuted: cast.isMuted,
                    onToggleCast: handleToggleCast,
                    onTogglePlayPause: cast.castTogglePlayPause,
                    onSeek: cast.castSeek,
                    onSetVolume: cast.castSetVolume,
                    onSetMuted: cast.castSetMuted,
                    onSelectSubtitle: cast.castSelectSubtitle,
                }}
            />
        </div>
    );
};

export default PlayerPage;
