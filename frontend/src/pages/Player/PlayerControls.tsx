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
    ListVideo,
    Cast,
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
import { getRuntimePlaybackStats, type RuntimePlaybackStats } from '@/utils/playbackStats';
import { useSession } from '@pelagica/core';
import {
    removeLastSubtitleLanguage,
    setLastAudioLanguage,
    setLastSubtitleLanguage,
} from '@/utils/localstorageLastlanguage';
import { useConfig } from '@pelagica/core';
import { cn } from '../../lib/utils';
import { ProgressBar } from '@/components/ui/progress-bar';
import LiveChannelGuide from './LiveChannelGuide';

export interface PlayerCastControls {
    isAvailable: boolean;
    isCasting: boolean;
    deviceName: string | null;
    isPaused: boolean;
    currentTime: number;
    duration: number;
    volumeLevel: number;
    isMuted: boolean;
    onToggleCast: () => void;
    onTogglePlayPause: () => void;
    onSeek: (seconds: number) => void;
    onSetVolume: (level: number) => void;
    onSetMuted: (muted: boolean) => void;
    onSelectSubtitle: (index: number | null) => void;
}

interface PlayerControlsProps {
    item: BaseItemDto;
    player: ReturnType<typeof import('video.js').default> | null;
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
    onMarkCompleted: (itemId: string | undefined) => void;
    liveChannels?: BaseItemDto[];
    cast?: PlayerCastControls;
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
    onMarkCompleted,
    liveChannels,
    cast,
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
    const [dismissedNextItemPrompt, setDismissedNextItemPrompt] = useState(false);
    const [stats, setStats] = useState<RuntimePlaybackStats | null>(null);
    const [showStats, setShowStats] = useState(false);
    const [container, setContainer] = useState<HTMLElement | null>(null);
    const { data: session } = useSession(item.Id, showStats);
    const [backButtonLogoFailed, setBackButtonLogoFailed] = useState(false);
    const gotLogo = (item.Type === 'Movie' ?
        (item.ImageTags!['Logo']! !== undefined ? true : false) :
        (item.ParentLogoImageTag !== undefined ? true : false)
    );
    const { config } = useConfig();
    const isLive = item.Type === 'TvChannel';
    const [showChannelGuide, setShowChannelGuide] = useState(false);
    const hasChannelGuide = isLive && (liveChannels?.length ?? 0) > 0;
    const currentProgram = isLive
        ? liveChannels?.find((channel) => channel.Id === item.Id)?.CurrentProgram
        : undefined;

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
        if (!player || !showStats) return;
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

    // Sync persisted/state volume to Video.js without rebinding playback listeners
    useEffect(() => {
        if (!player || player.isDisposed?.()) return;
        player.volume(volume);
    }, [player, volume]);

    useEffect(() => {
        if (!player || player.isDisposed?.()) return;

        const updatePlayState = () => setIsPlaying(!player.paused());
        const updateTime = () => setCurrentTime(player.currentTime() || 0);
        const updateDuration = () => setDuration(player.duration() || 0);
        const updateMuted = () => setIsMuted(player.muted() || false);
        const updateBuffered = () => {
            const buffered = player.buffered();
            if (buffered && buffered.length > 0) {
                setBufferedTime(buffered.end(buffered.length - 1));
            }
        };

        const handleEnded = () => {
            if (isLive) return;

            // mark item as complete regardless we have next episode or not?
            onMarkCompleted(item.Id);

            // check if we got 
            if (!nextItem) {
                // check if this is TV shows or movie?
                // for TV show we ill navigate to series page, for movie we will navigate to movie page
                if (item.Type === 'Episode') {
                    // Navigate to either season Id, Series ID, or actual Item Id
                    navigate(`/item/${item.SeasonId || item.SeriesId || item.Id}`);
                }
                else {
                    // navigate back to the item ID
                    navigate(`/item/${item.Id}`);
                }
                return;
            }
            navigate(buildPlayerUrl(nextItem.Id!, backUrl ?? undefined));
        };

        // PiP event listeners
        const videoEl = player.el()?.querySelector('video');
        const handleEnterPiP = () => setIsPiP(true);
        const handleLeavePiP = () => setIsPiP(false);
        if (videoEl) {
            videoEl.addEventListener('enterpictureinpicture', handleEnterPiP);
            videoEl.addEventListener('leavepictureinpicture', handleLeavePiP);
        }

        player.on('play', updatePlayState);
        player.on('pause', updatePlayState);
        player.on('timeupdate', updateTime);
        player.on('timeupdate', updateBuffered);
        player.on('loadedmetadata', updateDuration);
        player.on('progress', updateBuffered);
        player.on('volumechange', updateMuted);
        player.on('ended', handleEnded);

        return () => {
            player.off('play', updatePlayState);
            player.off('pause', updatePlayState);
            player.off('timeupdate', updateTime);
            player.off('timeupdate', updateBuffered);
            player.off('loadedmetadata', updateDuration);
            player.off('progress', updateBuffered);
            player.off('volumechange', updateMuted);
            player.off('ended', handleEnded);

            if (videoEl) {
                videoEl.removeEventListener('enterpictureinpicture', handleEnterPiP);
                videoEl.removeEventListener('leavepictureinpicture', handleLeavePiP);
            }
        };
    }, [
        player,
        nextItem,
        item.Id,
        item.SeriesId,
        item.SeasonId,
        item.Type,
        navigate,
        backUrl,
        onMarkCompleted,
        isLive,
    ]);

    const isCasting = Boolean(cast?.isCasting);
    const activeIsPlaying = isCasting ? !cast?.isPaused : isPlaying;
    const activeCurrentTime = isCasting ? (cast?.currentTime ?? 0) : currentTime;
    const activeDuration = isCasting && (cast?.duration ?? 0) > 0 ? cast!.duration : duration;
    const activeVolume = isCasting ? (cast?.volumeLevel ?? volume) : volume;
    const activeIsMuted = isCasting ? Boolean(cast?.isMuted) : isMuted;

    const togglePlay = useCallback(() => {
        if (isCasting) {
            cast?.onTogglePlayPause();
            return;
        }
        if (!player) return;
        if (player.paused()) {
            player.play();
        } else {
            player.pause();
        }
    }, [cast, isCasting, player]);

    const togglePiP = useCallback(async () => {
        if (!player) return;
        const videoEl = player.el()?.querySelector('video');
        if (!videoEl) return;

        try {
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else if (document.pictureInPictureEnabled) {
                await videoEl.requestPictureInPicture();
            }
        } catch (error) {
            console.error('Error toggling PiP:', error);
        }
    }, [player]);

    const handleVolumeChange = (values: number[]) => {
        if (values.length === 0) return;
        const newVolume = values[0];
        if (isCasting) {
            if (newVolume > 0 && activeIsMuted) cast?.onSetMuted(false);
            if (newVolume === 0 && !activeIsMuted) cast?.onSetMuted(true);
            cast?.onSetVolume(newVolume);
            return;
        }
        if (!player) return;
        setVolume(newVolume);
        if (newVolume > 0 && isMuted) player.muted(false);
        if (newVolume === 0 && !isMuted) player.muted(true);
        player.volume(newVolume);
    };

    const toggleMute = useCallback(() => {
        if (isCasting) {
            cast?.onSetMuted(!activeIsMuted);
            return;
        }
        if (!player) return;
        player.muted(!isMuted);
    }, [activeIsMuted, cast, isCasting, isMuted, player]);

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
            if (isCasting) cast?.onSelectSubtitle(null);
        } else {
            const index = parseInt(value, 10);
            onSubtitleTrackChange(index);
            setLastSubtitleLanguage(item.Id || '', index);
            if (isCasting) cast?.onSelectSubtitle(index);
        }
    };

    const getMediaSegment = (type: MediaSegmentType) => {
        if (!mediaSegments || mediaSegments.length === 0) return null;
        return mediaSegments.find((segment) => segment.Type === type) || null;
    };

    const handleSkipSegment = (type: MediaSegmentType) => {
        const segment = getMediaSegment(type);
        if (!segment?.EndTicks) return;
        const endSeconds = ticksToSeconds(segment.EndTicks);
        if (isCasting) {
            cast?.onSeek(endSeconds);
            return;
        }
        if (!player) return;
        player.currentTime(endSeconds);
    };

    const handleSeekBackward = useCallback(() => {
        const newTime = Math.max(0, activeCurrentTime - 10);
        if (isCasting) {
            cast?.onSeek(newTime);
        } else {
            if (!player) return;
            player.currentTime(newTime);
        }
        stepIdRef.current += 1;
        setStepIndicator({ id: stepIdRef.current, deltaSeconds: -10 });
        resetHideTimeout();
    }, [activeCurrentTime, cast, isCasting, player]);

    const handleSeekForward = useCallback(() => {
        const newTime = Math.min(activeDuration, activeCurrentTime + 10);
        if (isCasting) {
            cast?.onSeek(newTime);
        } else {
            if (!player) return;
            player.currentTime(newTime);
        }
        stepIdRef.current += 1;
        setStepIndicator({ id: stepIdRef.current, deltaSeconds: 10 });
        resetHideTimeout();
    }, [activeCurrentTime, activeDuration, cast, isCasting, player]);

    const goToNextChannel = useCallback(() => {
        if (nextItem?.Id)
            navigate(buildPlayerUrl(nextItem.Id, backUrl ?? undefined), { replace: true });
    }, [nextItem, backUrl, navigate]);
    const goToPreviousChannel = useCallback(() => {
        if (previousItem?.Id)
            navigate(buildPlayerUrl(previousItem.Id, backUrl ?? undefined), { replace: true });
    }, [previousItem, backUrl, navigate]);
    const toggleChannelGuide = useCallback(() => setShowChannelGuide((open) => !open), []);

    usePlayerKeyboardControls({
        togglePlay,
        toggleMute,
        toggleFullscreen,
        togglePiP,
        handleSeekBackward,
        handleSeekForward,
        onChannelUp: isLive ? goToNextChannel : undefined,
        onChannelDown: isLive ? goToPreviousChannel : undefined,
        onToggleGuide: hasChannelGuide ? toggleChannelGuide : undefined,
    });

    useVideoRemoteController({
        play: () => player?.play(),
        pause: () => player?.pause(),
        togglePlayPause: togglePlay,
        stop: handleBack,
        seek: (ticks) => player?.currentTime(ticksToSeconds(ticks)),
        seekBy: (seconds) => {
            if (!player) return;
            const target = (player.currentTime() || 0) + seconds;
            player.currentTime(Math.min(Math.max(0, target), duration || target));
        },
        next: () => {
            if (nextItem?.Id) navigate(buildPlayerUrl(nextItem.Id, backUrl ?? undefined));
        },
        previous: () => {
            if (previousItem?.Id) navigate(buildPlayerUrl(previousItem.Id, backUrl ?? undefined));
        },
        getVolume: () => (isMuted ? 0 : Math.round(volume * 100)),
        setVolume: (value) => handleVolumeChange([Math.min(Math.max(value, 0), 100) / 100]),
        setMuted: (muted) => player?.muted(muted === 'toggle' ? !isMuted : muted),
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

    const clampedCurrentTime =
        activeDuration > 0 ? Math.min(activeCurrentTime, activeDuration) : activeCurrentTime;
    const progressPercentage = Math.min(
        100,
        activeDuration > 0 ? (clampedCurrentTime / activeDuration) * 100 : 0
    );
    const bufferedPercentage = Math.min(
        100,
        activeDuration > 0 ? (bufferedTime / activeDuration) * 100 : 0
    );

    const title = item.Type === 'Episode' ? item.SeriesName : item.Name;

    const backButtonImageId = item.Type === 'Episode' ? item.SeriesId : item.Id;
    const backButtonImageTag = item.Type === 'Episode' ? undefined : item.ImageTags?.Logo;

    const audioStreams = item.MediaStreams?.filter((s) => s.Type === 'Audio') || [];
    const subtitleStreams = item.MediaStreams?.filter((s) => s.Type === 'Subtitle') || [];

    const timeRemaining = activeDuration - activeCurrentTime;
    const showNextItemPrompt =
        !isLive &&
        nextItem &&
        duration > 0 &&
        !dismissedNextItemPrompt &&
        (timeRemaining <= 30 || // 30 sec remaining
            (duration > 0 && currentTime / duration >= 0.95)); // or 95% complete

    return (
        <>
            {isCasting && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/60">
                    <div className="flex items-center gap-3 rounded-full bg-zinc-900/90 px-5 py-2.5 text-sm font-medium text-white ring-1 ring-white/15 shadow-xl">
                        <Cast className="h-4 w-4 text-brand" />
                        <span>
                            {cast?.deviceName
                                ? `Casting to ${cast.deviceName}`
                                : 'Casting to TV'}
                        </span>
                    </div>
                </div>
            )}
            <div
                className="absolute top-0 left-0 w-full p-4 bg-linear-to-b from-black/80 to-transparent z-50 text-gray-200 text-lg flex items-center justify-between gap-4 transition-opacity duration-300"
                style={{
                    opacity: showControls ? 1 : 0,
                    pointerEvents: showControls ? 'auto' : 'none',
                }}
                onMouseMove={handleMouseMove}
            >
                <div className="flex items-center gap-3 shrink-0">
                    <Button variant="adiflixGhost" onClick={handleBack}>
                        <ArrowLeft />
                    </Button>
                    {!gotLogo || backButtonLogoFailed || (config && !config.showLogoInPlayerControls) ? (
                        <h1 className="truncate max-w-[35vw] font-semibold">{title}</h1>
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
                {!(backButtonLogoFailed || (config && !config.showLogoInPlayerControls)) && item.Type !== 'Movie' && (
                    <div className="min-w-0 flex-1 text-right text-sm sm:text-base md:text-lg lg:text-xl">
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
                    </div>
                )}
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
                                        onMarkCompleted(item.Id);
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
                        duration={activeDuration}
                        stepSeconds={10}
                        stepIndicator={stepIndicator}
                        onClick={(seconds) => {
                            if (isCasting) {
                                cast?.onSeek(seconds);
                                return;
                            }
                            if (!player) return;
                            player.currentTime(seconds);
                        }}
                        onSeek={(percentage) => {
                            const targetTime = (percentage / 100) * activeDuration;
                            if (isCasting) {
                                cast?.onSeek(targetTime);
                                return;
                            }
                            if (!player) return;
                            player.currentTime(targetTime);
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
                                title={isLive ? t('previousChannel') : t('previousItem')}
                                asChild
                            >
                                <Link
                                    to={buildPlayerUrl(previousItem.Id!, backUrl ?? undefined)}
                                    replace={isLive}
                                >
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
                            {activeIsPlaying ? <Pause size={24} /> : <Play size={24} />}
                        </Button>
                        {nextItem && (
                            <Button
                                variant={'adiflixGhost'}
                                size={'icon-lg'}
                                className="cursor-pointer"
                                title={isLive ? t('nextChannel') : t('nextItem')}
                                asChild
                            >
                                <Link
                                    to={buildPlayerUrl(nextItem.Id!, backUrl ?? undefined)}
                                    replace={isLive}
                                >
                                    <SkipForward size={24} />
                                </Link>
                            </Button>
                        )}
                        {isLive ? (
                            <div className="flex items-center gap-1.5 text-sm ml-2 min-w-0">
                                <Dot className="text-red-500 -mx-1 shrink-0" size={32} />
                                <span className="shrink-0">{t('live')}</span>
                                {currentProgram?.Name && (
                                    <span className="text-white/70 line-clamp-1">
                                        · {currentProgram.Name}
                                    </span>
                                )}
                            </div>
                        ) : (
                            <div className="text-sm ml-2">
                                {formatPlayTime(clampedCurrentTime)} / {formatPlayTime(activeDuration)}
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
                        {hasChannelGuide && (
                            <Button
                                variant={'ghost'}
                                size={'icon-lg'}
                                onClick={toggleChannelGuide}
                                className={cn('cursor-pointer', showChannelGuide && 'text-brand')}
                                title={t('channelGuide')}
                            >
                                <ListVideo />
                            </Button>
                        )}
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
                                        value={
                                            subtitleTrackIndex != null
                                                ? String(subtitleTrackIndex)
                                                : 'off'
                                        }
                                        onValueChange={handleSubtitleTrackChange}
                                    >
                                        <DropdownMenuRadioItem value="off">
                                            {t('off')}
                                        </DropdownMenuRadioItem>
                                        {subtitleStreams.map((stream, index) => {
                                            const trackValue = String(stream.Index ?? index);
                                            return (
                                                <DropdownMenuRadioItem
                                                    key={trackValue}
                                                    value={trackValue}
                                                >
                                                    {stream.DisplayTitle ||
                                                        stream.Language ||
                                                        'Unknown'}
                                                </DropdownMenuRadioItem>
                                            );
                                        })}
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
                            {activeIsMuted ? <VolumeX /> : <Volume2 />}
                        </Button>
                        <Slider
                            min={0}
                            max={1}
                            step={0.1}
                            value={activeIsMuted ? [0] : [activeVolume]}
                            onValueChange={handleVolumeChange}
                            className="w-25 cursor-pointer mr-2"
                        />
                        {cast?.isAvailable && !isDesktopApp() && (
                            <Button
                                variant={'adiflixGhost'}
                                size={'icon-lg'}
                                onClick={() => void cast.onToggleCast()}
                                className="cursor-pointer"
                                title={isCasting ? 'Stop Casting' : 'Cast to TV'}
                            >
                                <Cast
                                    size={20}
                                    className={isCasting ? 'text-brand' : ''}
                                />
                            </Button>
                        )}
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
            {showChannelGuide && hasChannelGuide && (
                <LiveChannelGuide
                    channels={liveChannels!}
                    currentChannelId={item.Id}
                    backUrl={backUrl ?? undefined}
                    onClose={() => setShowChannelGuide(false)}
                />
            )}
        </>
    );
};

export default PlayerControls;
