import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Play,
    Pause,
    Volume2,
    VolumeX,
    Maximize,
    ArrowLeft,
    PictureInPicture2,
    AudioLines,
    SkipForward,
    Subtitles,
    Dot,
    Info,
    Minimize,
    SkipBack,
    Star,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type {
    BaseItemDto,
    MediaSegmentDto,
    MediaSegmentType,
    // TrickplayInfoDto,
} from '@jellyfin/sdk/lib/generated-client/models';
import { Slider } from '../../components/ui/slider';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatPlayTime, countDownEnd, ticksToReadableTime, ticksToSeconds } from '@pelagica/core';
import { buildPlayerUrl } from '@/utils/playerUrl';
import { isDesktopApp } from '@/utils/desktopApp';
import { useTranslation } from 'react-i18next';
import { usePlayerKeyboardControls } from '@/hooks/usePlayerKeyboardControls';
import { useVideoRemoteController } from '@/features/remoteControl/videoRemoteController';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    getLogoUrl,
    getPrimaryImageUrl,
    // getTrickplayImageUrl,
} from '@pelagica/core';
import { useReportPlaybackProgress } from '@pelagica/core';
import { getRuntimePlaybackStats, type RuntimePlaybackStats } from '@/utils/playbackStats';
import { useSession } from '@pelagica/core';
import {
    removeLastSubtitleLanguage,
    setLastAudioLanguage,
    setLastSubtitleLanguage,
} from '@/utils/localstorageLastlanguage';
import { useConfig } from '@pelagica/core';
import { cn } from '../../lib/utils';
import type { MoviElement } from 'movi-player/react';
import { ProgressBar } from '@/components/ui/progress-bar';

interface PlayerControlsProps {
    item: BaseItemDto;
    player: MoviElement | null;
    audioTrackIndex: number | null;
    onAudioTrackChange: (index: number) => void;
    subtitleTrackIndex: number | null;
    onSubtitleTrackChange: (index: number | null) => void;
    isFullscreen: boolean;
    onFullscreenToggle?: () => void;
    mediaSegments?: MediaSegmentDto[];
    previousItem?: BaseItemDto | null;
    nextItem?: BaseItemDto | null;
    srcUrl: string;
    containerRef: React.RefObject<HTMLDivElement | null>;
}

const PlayerControls = ({
    item,
    player,
    audioTrackIndex,
    onAudioTrackChange,
    subtitleTrackIndex,
    onSubtitleTrackChange,
    isFullscreen,
    onFullscreenToggle,
    mediaSegments,
    previousItem,
    nextItem,
    srcUrl,
    containerRef,
}: PlayerControlsProps) => {
    const { t } = useTranslation('player');
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [bufferedTime, setBufferedTime] = useState(0);
    const [volume, setVolume] = useState(() => {
        const saved = localStorage.getItem('playerVolume');
        return saved ? parseFloat(saved) : 1;
    });
    const [isMuted, setIsMuted] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const [isPiP, setIsPiP] = useState(false);
    const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const backUrl = searchParams.get('backUrl');
    const { reportProgress } = useReportPlaybackProgress();
    const [dismissedNextItemPrompt, setDismissedNextItemPrompt] = useState(false);
    const [stats, setStats] = useState<RuntimePlaybackStats | null>(null);
    const [showStats, setShowStats] = useState(false);
    const [container, setContainer] = useState<HTMLElement | null>(null);
    const { data: session } = useSession(item.Id, showStats);
    const [backButtonLogoFailed, setBackButtonLogoFailed] = useState(false);
    const gotLogo = item.ParentLogoImageTag !== undefined ? true : false;
    const { config } = useConfig();
    const playerRef = useRef<MoviElement | null>(player);

    useEffect(() => {
        playerRef.current = player;
    }, [player]);

    const [stepIndicator, setStepIndicator] = useState<{
        id: number;
        deltaSeconds: number;
    } | null>(null);
    const stepIdRef = useRef(0);

    const handleBack = () => {
        if (backUrl) {
            navigate(backUrl);
        } else {
            navigate(-1);
        }
    };

    useEffect(() => {
        setContainer(containerRef.current);
    }, [containerRef]);

    useEffect(() => {
        if (!player) return;
        const update = () =>
            setStats(getRuntimePlaybackStats(player, item, session, audioTrackIndex, srcUrl));
        update();
        const interval = setInterval(update, 2000);
        return () => clearInterval(interval);
    }, [player, item, session, audioTrackIndex, srcUrl, showStats]);

    const resetHideTimeout = () => {
        setShowControls(true);
        if (hideTimeoutRef.current) {
            clearTimeout(hideTimeoutRef.current);
        }
        hideTimeoutRef.current = setTimeout(() => {
            setShowControls(false);
        }, 3000);
    };

    const handleMouseMove = () => {
        resetHideTimeout();
    };

    const handleMouseLeave = () => {
        setShowControls(false);
        if (hideTimeoutRef.current) {
            clearTimeout(hideTimeoutRef.current);
        }
    };

    const markItemAsCompleted = useCallback(
        (itemId: string | undefined) => {
            if (!itemId) return;
            reportProgress({
                itemId,
                positionTicks: item.RunTimeTicks || 0,
                isPaused: true,
            });
        },
        [item.RunTimeTicks, reportProgress]
    );

    useEffect(() => {
        return () => {
            if (hideTimeoutRef.current) {
                clearTimeout(hideTimeoutRef.current);
            }
        };
    }, []);

    useEffect(() => {
        localStorage.setItem('playerVolume', volume.toString());
    }, [volume]);

    useEffect(() => {
        if (!player || !player.isConnected) return;

        if (playerRef.current) {
            playerRef.current.volume = volume;
        }

        const updateDuration = () => {
            const nextDuration = player.duration || 0;
            if (nextDuration > 0) {
                setDuration(nextDuration);
            }
        };
        const updateTime = (event?: Event) => {
            const detailTime = (event as CustomEvent<number> | undefined)?.detail;
            const nextTime =
                typeof detailTime === 'number' && Number.isFinite(detailTime)
                    ? detailTime
                    : player.currentTime || 0;
            setCurrentTime(nextTime);
            updateDuration();
        };
        const updatePlayState = () => {
            setIsPlaying(!player.paused);
            updateTime();
        };
        const handleStateChange = (event: Event) => {
            const state = (event as CustomEvent<string>).detail;
            if (state === 'playing' || state === 'buffering' || state === 'seeking') {
                setIsPlaying(!player.paused);
            } else if (
                state === 'paused' ||
                state === 'ended' ||
                state === 'ready' ||
                state === 'idle'
            ) {
                setIsPlaying(false);
            }
            updateTime();
        };
        const updateMuted = () => setIsMuted(player.muted || false);
        const updateBuffered = () => {
            const buffered = player.buffered;
            if (buffered && buffered.length > 0) {
                setBufferedTime(buffered.end(buffered.length - 1));
            }
        };

        // Sync immediately in case playback/metadata already started before listeners attached
        updatePlayState();
        updateTime();
        updateDuration();
        updateMuted();
        updateBuffered();

        const handleEnded = () => {
            // mark item as complete regardless we have next episode or not?
            markItemAsCompleted(item.Id);

            if (!nextItem) {
                // check if this is TV shows or movie?
                // for TV show we ill navigate to series page, for movie we will navigate to movie page
                if (item.SeriesId && item.SeasonId && item.Type === 'Episode') {
                    // Navigate to series page
                    navigate(`/item/${item.SeasonId}`);
                }
                else if (item.Type === 'Movie') {
                    // navigate back to the item ID
                    navigate(`/item/${item.Id}`);
                }
                return;
            }
            navigate(buildPlayerUrl(nextItem.Id!, backUrl ?? undefined));
        };

        const handlePipChange = (event: Event) => {
            const pip = (event as CustomEvent<{ pip?: boolean }>).detail?.pip;
            setIsPiP(Boolean(pip));
        };

        player.addEventListener('play', updatePlayState);
        player.addEventListener('playing', updatePlayState);
        player.addEventListener('pause', updatePlayState);
        player.addEventListener('statechange', handleStateChange);
        player.addEventListener('timeupdate', updateTime);
        player.addEventListener('timeupdate', updateBuffered);
        player.addEventListener('seeked', updateTime);
        player.addEventListener('canplay', updateTime);
        player.addEventListener('loadedmetadata', updateDuration);
        player.addEventListener('durationchange', updateDuration);
        player.addEventListener('progress', updateBuffered);
        player.addEventListener('volumechange', updateMuted);
        player.addEventListener('ended', handleEnded);
        player.addEventListener('pipchange', handlePipChange);

        return () => {
            player.removeEventListener('play', updatePlayState);
            player.removeEventListener('playing', updatePlayState);
            player.removeEventListener('pause', updatePlayState);
            player.removeEventListener('statechange', handleStateChange);
            player.removeEventListener('timeupdate', updateTime);
            player.removeEventListener('timeupdate', updateBuffered);
            player.removeEventListener('seeked', updateTime);
            player.removeEventListener('canplay', updateTime);
            player.removeEventListener('loadedmetadata', updateDuration);
            player.removeEventListener('durationchange', updateDuration);
            player.removeEventListener('progress', updateBuffered);
            player.removeEventListener('volumechange', updateMuted);
            player.removeEventListener('ended', handleEnded);
            player.removeEventListener('pipchange', handlePipChange);
        };
    }, [
        player,
        volume,
        nextItem,
        dismissedNextItemPrompt,
        item.Id,
        item.SeriesId,
        item.SeasonId,
        item.Type,
        navigate,
        markItemAsCompleted,
        backUrl,
    ]);

    const togglePlay = useCallback(() => {
        if (!player) return;
        if (player.paused) {
            void player.play();
        } else {
            player.pause();
        }
    }, [player]);

    const togglePiP = useCallback(async () => {
        if (!player) return;

        try {
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else if (document.pictureInPictureEnabled) {
                await player.requestPictureInPicture();
            }
        } catch (error) {
            console.error('Error toggling PiP:', error);
        }
    }, [player]);

    const handleVolumeChange = (values: number[]) => {
        const el = playerRef.current;
        if (!el || values.length === 0) return;
        const newVolume = values[0];
        setVolume(newVolume);
        if (newVolume > 0 && isMuted) el.muted = false;
        if (newVolume === 0 && !isMuted) el.muted = true;
        el.volume = newVolume;
    };

    const toggleMute = useCallback(() => {
        const el = playerRef.current;
        if (!el) return;
        el.muted = !isMuted;
    }, [isMuted]);

    const toggleFullscreen = useCallback(() => {
        onFullscreenToggle?.();
    }, [onFullscreenToggle]);

    const handleAudioTrackChange = (value: string) => {
        const index = parseInt(value, 10);
        onAudioTrackChange(index);
        setLastAudioLanguage(item.Id || '', index);
    };

    const handleSubtitleTrackChange = (value: string) => {
        if (value === 'off') {
            onSubtitleTrackChange(null);
            removeLastSubtitleLanguage(item.Id || '');
        } else {
            const index = parseInt(value, 10);
            onSubtitleTrackChange(index);
            setLastSubtitleLanguage(item.Id || '', index);
        }
    };

    const getMediaSegment = (type: MediaSegmentType) => {
        if (!mediaSegments || mediaSegments.length === 0) return null;
        return mediaSegments.find((segment) => segment.Type === type) || null;
    };

    const handleSkipSegment = (type: MediaSegmentType) => {
        const el = playerRef.current;
        if (!el) return;
        const segment = getMediaSegment(type);
        if (segment?.EndTicks) {
            const endSeconds = ticksToSeconds(segment.EndTicks);
            el.currentTime = endSeconds;
        }
    };

    const handleSeekBackward = useCallback(() => {
        if (!player) return;
        const newTime = Math.max(0, (player.currentTime() || 0) - 10);
        player.currentTime(newTime);
        stepIdRef.current += 1;
        setStepIndicator({ id: stepIdRef.current, deltaSeconds: -10 });
        resetHideTimeout();
    }, [player]);

    const handleSeekForward = useCallback(() => {
        if (!player) return;
        const newTime = Math.min(duration, (player.currentTime() || 0) + 10);
        player.currentTime(newTime);
        stepIdRef.current += 1;
        setStepIndicator({ id: stepIdRef.current, deltaSeconds: 10 });
        resetHideTimeout();
    }, [player, duration]);

    usePlayerKeyboardControls({
        togglePlay,
        toggleMute,
        toggleFullscreen,
        togglePiP,
        handleSeekBackward,
        handleSeekForward,
    });

    useVideoRemoteController({
        play: () => player?.play(),
        pause: () => player?.pause(),
        togglePlayPause: togglePlay,
        stop: handleBack,
        seek: (ticks) => {
            if (playerRef.current) playerRef.current.currentTime = ticksToSeconds(ticks);
        },
        seekBy: (seconds) => {
            const el = playerRef.current;
            if (!el) return;
            const target = (el.currentTime || 0) + seconds;
            el.currentTime = Math.min(Math.max(0, target), duration || target);
        },
        next: () => {
            if (nextItem?.Id) navigate(buildPlayerUrl(nextItem.Id, backUrl ?? undefined));
        },
        previous: () => {
            if (previousItem?.Id) navigate(buildPlayerUrl(previousItem.Id, backUrl ?? undefined));
        },
        getVolume: () => (isMuted ? 0 : Math.round(volume * 100)),
        setVolume: (value) => handleVolumeChange([Math.min(Math.max(value, 0), 100) / 100]),
        setMuted: (muted) => {
            if (playerRef.current) {
                playerRef.current.muted = muted === 'toggle' ? !isMuted : muted;
            }
        },
        setAudioStreamIndex: (index) => handleAudioTrackChange(String(index)),
        setSubtitleStreamIndex: (index) => {
            const position =
                item.MediaStreams?.filter((s) => s.Type === 'Subtitle').findIndex(
                    (s) => s.Index === index
                ) ?? -1;
            handleSubtitleTrackChange(index < 0 || position < 0 ? 'off' : String(position));
        },
        toggleFullscreen,
    });

    const introSegment = getMediaSegment('Intro');
    const showSkipIntroButton =
        introSegment &&
        introSegment.StartTicks != null &&
        introSegment.EndTicks != null &&
        currentTime > ticksToSeconds(introSegment.StartTicks) &&
        currentTime < ticksToSeconds(introSegment.EndTicks);

    const outtroSegment = getMediaSegment('Outro');
    const showSkipOutroButton =
        outtroSegment &&
        outtroSegment.StartTicks != null &&
        outtroSegment.EndTicks != null &&
        currentTime > ticksToSeconds(outtroSegment.StartTicks) &&
        currentTime < ticksToSeconds(outtroSegment.EndTicks);

    const effectiveDuration =
        duration > 0 ? duration : item.RunTimeTicks ? ticksToSeconds(item.RunTimeTicks) : 0;
    const clampedCurrentTime =
        effectiveDuration > 0 ? Math.min(currentTime, effectiveDuration) : currentTime;
    const progressPercentage = Math.min(
        100,
        effectiveDuration > 0 ? (clampedCurrentTime / effectiveDuration) * 100 : 0
    );
    const bufferedPercentage = Math.min(
        100,
        effectiveDuration > 0 ? (bufferedTime / effectiveDuration) * 100 : 0
    );

    const title =
        item.Type === 'Episode'
            ? `${item.SeriesName} - S${String(item.ParentIndexNumber).padStart(2, '0')}E${String(item.IndexNumber).padStart(2, '0')} - ${item.Name}`
            : item.Name;

    const backButtonImageId = item.Type === 'Episode' ? item.SeriesId : item.Id;
    const backButtonImageTag = item.Type === 'Episode' ? undefined : item.ImageTags?.Logo;

    const isLive = item.Type === 'TvChannel';

    const audioStreams = item.MediaStreams?.filter((s) => s.Type === 'Audio') || [];
    const subtitleStreams = item.MediaStreams?.filter((s) => s.Type === 'Subtitle') || [];

    const timeRemaining = Math.max(0, effectiveDuration - currentTime);
    const showNextItemPrompt =
        nextItem &&
        duration > 0 &&
        !dismissedNextItemPrompt &&
        (timeRemaining <= 30 || // 30 sec remaining
            (duration > 0 && currentTime / duration >= 0.95)); // or 95% complete

    return (
        <>
            <div
                className="absolute top-0 left-0 w-full p-4 bg-linear-to-b from-black/80 to-transparent z-50 text-gray-200 text-lg flex items-center justify-between transition-opacity duration-300"
                style={{
                    opacity: showControls ? 1 : 0,
                    pointerEvents: showControls ? 'auto' : 'none',
                }}
                onMouseMove={handleMouseMove}
            >
                <div className="flex items-center gap-3">
                    <Button variant="adiflixGhost" onClick={handleBack}>
                        <ArrowLeft />
                    </Button>
                    {!gotLogo || backButtonLogoFailed || (config && !config.showLogoInPlayerControls) ? (
                        <h1>{title}</h1>
                    ) : (
                        <img
                            className={cn('object-contain', {
                                'h-16': config?.playerControlsLogoSize === 'large',
                                'h-12': config?.playerControlsLogoSize === 'medium',
                                'h-9':
                                    !config?.playerControlsLogoSize ||
                                    config?.playerControlsLogoSize === 'small',
                            })}
                            src={getLogoUrl(
                                backButtonImageId!,
                                {
                                    maxHeight:
                                        config?.playerControlsLogoSize === 'large'
                                            ? 160
                                            : config?.playerControlsLogoSize === 'medium'
                                            ? 120
                                            : 90,
                                },
                                backButtonImageTag
                            )}
                            onError={() => setBackButtonLogoFailed(true)}
                        />
                    )}
                </div>
                <div className="text-right truncate max-w-[50%] text-sm sm:text-base md:text-lg lg:text-xl">
                {backButtonLogoFailed || (config && !config.showLogoInPlayerControls) ? (
                    <h1></h1>
                ) : (
                    <div className="flex flex-col items-end leading-tight">
                    <span className="text-xs sm:text-sm text-gray-400 font-medium">
                        {t('seasonEpisode', {
                        season: String(item.ParentIndexNumber).padStart(2, '0'),
                        episode: String(item.IndexNumber).padStart(2, '0'),
                        })}
                    </span>
                    <h1 className="truncate w-full text-right font-semibold">
                        {item.Name}
                    </h1>
                    </div>
                )}
                </div>
            </div>
            <div
                className={`absolute inset-0 z-10 p-4 ${showControls ? '' : 'cursor-none'}`}
                onClick={togglePlay}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
            />
            <div className="absolute bottom-28 right-8 z-30 flex gap-2">
                {showSkipIntroButton && !showNextItemPrompt && (
                    <Button
                        variant={'adiflix'}
                        onClick={() => handleSkipSegment('Intro')}
                        className="cursor-pointer"
                        title={t('skipIntro')}
                    >
                        <SkipForward />
                        <h1>{t('skipIntro')}</h1>
                    </Button>
                )}
                {showSkipOutroButton && !showNextItemPrompt && (
                    <Button
                        variant={'adiflix'}
                        onClick={() => handleSkipSegment('Outro')}
                        className="cursor-pointer"
                        title={t('skipOutro')}
                    >
                        <SkipForward />
                        <h1>{t('skipOutro')}</h1>
                    </Button>
                )}
                {showNextItemPrompt && (
                    <Card className="gap-2 w-60 md:w-80">
                        <CardHeader>
                            <CardTitle className="text-sm sm:text-xl">
                                {t('upNext', {
                                    seconds: timeRemaining.toFixed(0),
                                })}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col">
                            <img
                                src={getPrimaryImageUrl(nextItem.Id!, {
                                    height: 180,
                                    width: 320,
                                })}
                                alt={nextItem.Name || 'Next item poster'}
                                className="w-full h-auto rounded mb-3 hidden sm:block"
                            />
                            <div className="flex items-center">
                                <p>
                                    {t('seasonEpisode', {
                                        season: nextItem.ParentIndexNumber,
                                        episode: nextItem.IndexNumber,
                                    })}{' '}
                                    ⋅ {nextItem.Name}
                                </p>
                            </div>
                            <div className="flex items-center text-muted-foreground text-xs mb-3">
                                <p>{ticksToReadableTime(nextItem.RunTimeTicks || 0)}</p>
                                <Dot />
                                <p>{countDownEnd(timeRemaining)}</p>
                            </div>
                            <div className="flex items-center gap-2 w-full">
                                <Button
                                    variant={'adiflixOther'}
                                    className="flex-1"
                                    onClick={() => {
                                        if (!player || !nextItem) return;
                                        player.pause();
                                        markItemAsCompleted(item.Id);
                                        navigate(
                                            buildPlayerUrl(nextItem.Id!, backUrl ?? undefined)
                                        );
                                    }}
                                >
                                    <SkipForward />
                                    {t('startNow')}
                                </Button>
                                <Button
                                    variant={'outline'}
                                    className="flex-1"
                                    onClick={() => {
                                        setDismissedNextItemPrompt(true);
                                    }}
                                >
                                    {t('dismiss')}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>
            <div
                className={`absolute top-18 left-8 z-30 p-4 bg-black/70 text-white text-sm rounded-md max-w-sm ${showStats && stats ? '' : 'hidden'}`}
                style={{
                    pointerEvents: showStats && stats ? 'auto' : 'none',
                }}
                onMouseEnter={handleMouseMove}
                onMouseMove={handleMouseMove}
            >
                {stats && (
                    <div>
                        <h4 className="mb-1">Playback Info</h4>
                        <div className="ml-2">
                            <p>
                                <span>Player</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.playbackInfo.player}
                                </span>
                            </p>
                            <p>
                                <span>Play method</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.playbackInfo.transcoding ? 'Transcoded' : 'Direct'}
                                </span>
                            </p>
                            <p>
                                <span>Protocol</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.playbackInfo.protocol}
                                </span>
                            </p>
                            <p>
                                <span>Live</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.playbackInfo.live ? 'Yes' : 'No'}
                                </span>
                            </p>
                        </div>
                        <h4 className="mb-1 mt-3">Video Info</h4>
                        <div className="ml-2">
                            <p>
                                <span>Video Resolution</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.videoInfo.videoResolution.width}x
                                    {stats.videoInfo.videoResolution.height}
                                </span>
                            </p>
                            <p>
                                <span>Player Dimensions</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.videoInfo.playerDimensions.width}x
                                    {stats.videoInfo.playerDimensions.height}
                                </span>
                            </p>
                            <p>
                                <span>Dropped Frames</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.videoInfo.droppedFrames}
                                </span>
                            </p>
                            <p>
                                <span>Corrupted Frames</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.videoInfo.corruptedFrames}
                                </span>
                            </p>
                            <p>
                                <span>Total Frames</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.videoInfo.totalFrames}
                                </span>
                            </p>
                        </div>
                        <h4 className="mb-1 mt-3">Media Info</h4>
                        <div className="ml-2">
                            <p>
                                <span>Video Codec</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.mediaInfo.videoCodec}
                                </span>
                            </p>
                            <p>
                                <span>Video Bitrate</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.mediaInfo.videoBitrateKbps ?? 'N/A'} kbps
                                </span>
                            </p>
                            <p>
                                <span>Video Range Type</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.mediaInfo.videoRangeType || 'N/A'}
                                </span>
                            </p>
                            <p>
                                <span>Audio Codec</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.mediaInfo.audioCodec}
                                </span>
                            </p>
                            <p>
                                <span>Audio Bitrate</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.mediaInfo.audioBitrateKbps ?? 'N/A'} kbps
                                </span>
                            </p>
                            <p>
                                <span>Audio Channels</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.mediaInfo.audioChannels}
                                </span>
                            </p>
                            <p>
                                <span>Audio Sample Rate</span>{' '}
                                <span className="text-muted-foreground">
                                    {stats.mediaInfo.audioSampleRate} Hz
                                </span>
                            </p>
                        </div>
                    </div>
                )}
            </div>
            <div
                className="absolute bottom-0 left-0 right-0 z-20 bg-linear-to-t from-black/80 to-transparent p-4 transition-opacity duration-300"
                style={{
                    opacity: showControls ? 1 : 0,
                    pointerEvents: showControls ? 'auto' : 'none',
                }}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
            >
                {/* Progress bar */}
                {!isLive && (
                    <ProgressBar
                        item={item}
                        progressPercentage={progressPercentage}
                        bufferedPercentage={bufferedPercentage}
                        duration={duration}
                        stepSeconds={10}
                        stepIndicator={stepIndicator}
                        onClick={(percentage) => {
                            if (!playerRef.current) return;
                            playerRef.current.currentTime = percentage;
                        }}
                        onSeek={(percentage) => {
                            if (!playerRef.current) return;
                            const targetTime = (percentage / 100) * effectiveDuration;
                            playerRef.current.currentTime = targetTime;
                        }}
                    />
                )}

                {/* Controls */}
                <div className="flex items-center justify-between text-white gap-4">
                    <div className="flex items-center gap-2">
                        {previousItem && (
                            <Button
                                variant={'adiflixGhost'}
                                size={'icon-lg'}
                                className="cursor-pointer"
                                title={t('previousItem')}
                                asChild
                            >
                                <Link to={buildPlayerUrl(previousItem.Id!, backUrl ?? undefined)}>
                                    <SkipBack size={24} />
                                </Link>
                            </Button>
                        )}
                        <Button
                            variant={'adiflixGhost'}
                            size={'icon-lg'}
                            onClick={togglePlay}
                            className="cursor-pointer"
                        >
                            {isPlaying ? <Pause size={24} /> : <Play size={24} />}
                        </Button>
                        {nextItem && (
                            <Button
                                variant={'adiflixGhost'}
                                size={'icon-lg'}
                                className="cursor-pointer"
                                title={t('nextItem')}
                                asChild
                            >
                                <Link to={buildPlayerUrl(nextItem.Id!, backUrl ?? undefined)}>
                                    <SkipForward size={24} />
                                </Link>
                            </Button>
                        )}
                        {isLive ? (
                            <div className="flex items-center gap-1.5 text-sm ml-2">
                                <Dot className="text-red-500 -mx-1" size={32} />
                                {t('live')}
                            </div>
                        ) : (
                            <div className="text-sm ml-2">
                                {formatPlayTime(clampedCurrentTime)} / {formatPlayTime(effectiveDuration)}
                            </div>
                        )}
                        <div className="text-sm ml-2">
                            {countDownEnd(timeRemaining)}
                        </div>
                        {item.CommunityRating && (
                            <div className="flex items-center gap-1">
                                <Star fill="var(--color-mystar)" color="var(--color-mystar)" size={14} />
                                {item.CommunityRating?.toFixed(1)}
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <Button
                            variant={'adiflixGhost'}
                            size={'icon-lg'}
                            onClick={() => setShowStats(!showStats)}
                            className="cursor-pointer"
                            title="Toggle Stats"
                        >
                            <Info />
                        </Button>
                        {subtitleStreams.length > 0 && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant={'adiflixGhost'}
                                        size={'icon-lg'}
                                        className="cursor-pointer"
                                    >
                                        <Subtitles />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent container={container}>
                                    <DropdownMenuLabel>{t('subtitles')}</DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuRadioGroup
                                        value={subtitleTrackIndex?.toString() || 'off'}
                                        onValueChange={handleSubtitleTrackChange}
                                    >
                                        <DropdownMenuRadioItem value="off">
                                            {t('off')}
                                        </DropdownMenuRadioItem>
                                        {subtitleStreams.map((stream, index) => (
                                            <DropdownMenuRadioItem
                                                key={index}
                                                value={index.toString()}
                                            >
                                                {stream.DisplayTitle ||
                                                    stream.Language ||
                                                    'Unknown'}
                                            </DropdownMenuRadioItem>
                                        ))}
                                    </DropdownMenuRadioGroup>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                        {audioStreams.length > 1 && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant={'adiflixGhost'}
                                        size={'icon-lg'}
                                        className="cursor-pointer"
                                    >
                                        <AudioLines />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent container={container}>
                                    <DropdownMenuLabel>{t('audioTracks')}</DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuRadioGroup
                                        value={audioTrackIndex?.toString() || ''}
                                        onValueChange={handleAudioTrackChange}
                                    >
                                        {audioStreams.map((stream, index) => (
                                            <DropdownMenuRadioItem
                                                key={index}
                                                value={stream.Index!.toString()}
                                            >
                                                {stream.Language || 'Unknown Language'} -{' '}
                                                {stream.Codec}
                                            </DropdownMenuRadioItem>
                                        ))}
                                    </DropdownMenuRadioGroup>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                        <Button
                            variant={'adiflixGhost'}
                            size={'icon-lg'}
                            onClick={toggleMute}
                            className="cursor-pointer"
                        >
                            {isMuted ? <VolumeX /> : <Volume2 />}
                        </Button>
                        <Slider
                            min={0}
                            max={1}
                            step={0.1}
                            value={isMuted ? [0] : [volume]}
                            onValueChange={handleVolumeChange}
                            className="w-25 cursor-pointer mr-2"
                        />
                        {document.pictureInPictureEnabled && !isDesktopApp() && (
                            <Button
                                variant={'adiflixGhost'}
                                size={'icon-lg'}
                                onClick={togglePiP}
                                className="cursor-pointer"
                                title="Picture in Picture"
                            >
                                <PictureInPicture2
                                    size={20}
                                    className={isPiP ? 'text-brand' : ''}
                                />
                            </Button>
                        )}
                        <Button
                            variant={'adiflixGhost'}
                            size={'icon-lg'}
                            onClick={toggleFullscreen}
                            className="cursor-pointer"
                        >
                            {isFullscreen ? <Minimize /> : <Maximize />}
                        </Button>
                    </div>
                </div>
            </div>
        </>
    );
};

export default PlayerControls;
