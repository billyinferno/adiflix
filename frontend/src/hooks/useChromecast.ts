import { useCallback, useEffect, useRef, useState } from 'react';
import { isDesktopApp } from '@/utils/desktopApp';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
    interface Window {
        __onGCastApiAvailable?: (isAvailable: boolean) => void;
        cast?: any;
        chrome?: any;
    }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface CastSubtitleTrack {
    src: string;
    srclang: string;
    label: string;
}

export interface CastMediaPayload {
    url: string;
    contentType?: string;
    title: string;
    subtitle?: string;
    posterUrl?: string;
    currentTime?: number;
    subtitles?: CastSubtitleTrack[];
    activeSubtitleIndex?: number | null;
}

export interface CastState {
    isCastAvailable: boolean;
    isCasting: boolean;
    deviceName: string | null;
    isPaused: boolean;
    currentTime: number;
    duration: number;
    volumeLevel: number;
    isMuted: boolean;
}

export function useChromecast() {
    const [castState, setCastState] = useState<CastState>({
        isCastAvailable: false,
        isCasting: false,
        deviceName: null,
        isPaused: false,
        currentTime: 0,
        duration: 0,
        volumeLevel: 1,
        isMuted: false,
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const remotePlayerRef = useRef<any>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const controllerRef = useRef<any>(null);
    const currentTimeRef = useRef(0);

    useEffect(() => {
        if (isDesktopApp()) return;

        let isDisposed = false;
        let cleanupController: (() => void) | undefined;

        const syncFromRemotePlayer = () => {
            if (isDisposed) return;
            const rp = remotePlayerRef.current;
            const castCtx = window.cast?.framework?.CastContext?.getInstance?.();
            const session = castCtx?.getCurrentSession?.();
            const deviceName = session?.getCastDevice?.()?.friendlyName ?? null;
            const isConnected = Boolean(rp?.isConnected && session);
            const nextTime = typeof rp?.currentTime === 'number' ? rp.currentTime : 0;
            currentTimeRef.current = nextTime;

            setCastState((prev) => ({
                ...prev,
                isCastAvailable: true,
                isCasting: isConnected,
                deviceName: isConnected ? deviceName : null,
                isPaused: Boolean(rp?.isPaused),
                currentTime: nextTime,
                duration: typeof rp?.duration === 'number' ? rp.duration : 0,
                volumeLevel: typeof rp?.volumeLevel === 'number' ? rp.volumeLevel : 1,
                isMuted: Boolean(rp?.isMuted),
            }));
        };

        const initCast = () => {
            if (isDisposed || !window.cast?.framework || !window.chrome?.cast) return;

            const { framework } = window.cast;
            const { cast } = window.chrome;
            const castContext = framework.CastContext.getInstance();

            castContext.setOptions({
                receiverApplicationId: cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
                autoJoinPolicy: cast.AutoJoinPolicy.ORIGIN_SCOPES,
            });

            const remotePlayer = new framework.RemotePlayer();
            const controller = new framework.RemotePlayerController(remotePlayer);
            remotePlayerRef.current = remotePlayer;
            controllerRef.current = controller;

            const { RemotePlayerEventType, CastContextEventType } = framework;
            const events = [
                RemotePlayerEventType.IS_CONNECTED_CHANGED,
                RemotePlayerEventType.IS_PAUSED_CHANGED,
                RemotePlayerEventType.CURRENT_TIME_CHANGED,
                RemotePlayerEventType.DURATION_CHANGED,
                RemotePlayerEventType.VOLUME_LEVEL_CHANGED,
                RemotePlayerEventType.IS_MUTED_CHANGED,
                RemotePlayerEventType.PLAYER_STATE_CHANGED,
            ];

            events.forEach((evt) => controller.addEventListener(evt, syncFromRemotePlayer));
            castContext.addEventListener(
                CastContextEventType.SESSION_STATE_CHANGED,
                syncFromRemotePlayer
            );

            syncFromRemotePlayer();

            cleanupController = () => {
                events.forEach((evt) =>
                    controller.removeEventListener(evt, syncFromRemotePlayer)
                );
                castContext.removeEventListener(
                    CastContextEventType.SESSION_STATE_CHANGED,
                    syncFromRemotePlayer
                );
            };
        };

        if (window.cast?.framework && window.chrome?.cast) {
            initCast();
        } else {
            const prevHandler = window.__onGCastApiAvailable;
            window.__onGCastApiAvailable = (isAvailable: boolean) => {
                prevHandler?.(isAvailable);
                if (isAvailable) {
                    initCast();
                }
            };
        }

        return () => {
            isDisposed = true;
            cleanupController?.();
        };
    }, []);

    const startCasting = useCallback(async (payload: CastMediaPayload): Promise<boolean> => {
        const castFramework = window.cast?.framework;
        const chromeCast = window.chrome?.cast;
        if (!castFramework || !chromeCast) return false;

        const castContext = castFramework.CastContext.getInstance();
        let session = castContext.getCurrentSession();

        if (!session) {
            try {
                await castContext.requestSession();
                session = castContext.getCurrentSession();
            } catch (error) {
                if (error !== 'cancel') {
                    console.error('Chromecast session request failed:', error);
                }
                return false;
            }
        }

        if (!session) return false;

        const contentType = payload.contentType || 'video/mp4';
        const mediaInfo = new chromeCast.media.MediaInfo(payload.url, contentType);
        mediaInfo.streamType = chromeCast.media.StreamType.BUFFERED;

        const metadata = new chromeCast.media.GenericMediaMetadata();
        metadata.title = payload.title;
        if (payload.subtitle) {
            metadata.subtitle = payload.subtitle;
        }
        if (payload.posterUrl) {
            metadata.images = [new chromeCast.Image(payload.posterUrl)];
        }
        mediaInfo.metadata = metadata;

        if (payload.subtitles?.length) {
            mediaInfo.tracks = payload.subtitles.map((sub, index) => {
                const track = new chromeCast.media.Track(
                    index + 1,
                    chromeCast.media.TrackType.TEXT
                );
                track.trackContentId = sub.src;
                track.trackContentType = 'text/vtt';
                track.subtype = chromeCast.media.TextTrackType.SUBTITLES;
                track.name = sub.label;
                track.language = sub.srclang || 'en';
                return track;
            });
        }

        const request = new chromeCast.media.LoadRequest(mediaInfo);
        request.autoplay = true;
        if (typeof payload.currentTime === 'number' && payload.currentTime > 0) {
            request.currentTime = payload.currentTime;
        }
        if (
            payload.activeSubtitleIndex !== null &&
            payload.activeSubtitleIndex !== undefined &&
            payload.subtitles?.[payload.activeSubtitleIndex]
        ) {
            request.activeTrackIds = [payload.activeSubtitleIndex + 1];
        }

        try {
            await session.loadMedia(request);
            return true;
        } catch (error) {
            console.error('Failed to load media on Chromecast:', error);
            return false;
        }
    }, []);

    const stopCasting = useCallback((): number => {
        const lastTime = currentTimeRef.current;
        const castContext = window.cast?.framework?.CastContext?.getInstance?.();
        const session = castContext?.getCurrentSession?.();
        if (session) {
            session.endSession(true);
        }
        return lastTime;
    }, []);

    const castTogglePlayPause = useCallback(() => {
        controllerRef.current?.playOrPause();
    }, []);

    const castSeek = useCallback((seconds: number) => {
        const rp = remotePlayerRef.current;
        const controller = controllerRef.current;
        if (!rp || !controller) return;
        rp.currentTime = Math.max(0, seconds);
        controller.seek();
    }, []);

    const castSetVolume = useCallback((level: number) => {
        const rp = remotePlayerRef.current;
        const controller = controllerRef.current;
        if (!rp || !controller) return;
        rp.volumeLevel = Math.min(1, Math.max(0, level));
        controller.setVolumeLevel();
    }, []);

    const castSetMuted = useCallback((muted: boolean) => {
        const rp = remotePlayerRef.current;
        const controller = controllerRef.current;
        if (!rp || !controller) return;
        if (Boolean(rp.isMuted) !== muted) {
            controller.muteOrUnmute();
        }
    }, []);

    const castSelectSubtitle = useCallback(async (subtitleIndex: number | null) => {
        const chromeCast = window.chrome?.cast;
        const castContext = window.cast?.framework?.CastContext?.getInstance?.();
        const session = castContext?.getCurrentSession?.();
        const media = session?.getMediaSession?.();
        if (!chromeCast || !media) return;

        const activeTrackIds = subtitleIndex !== null ? [subtitleIndex + 1] : [];
        const tracksInfoRequest = new chromeCast.media.EditTracksInfoRequest(activeTrackIds);
        try {
            await new Promise<void>((resolve, reject) => {
                media.editTracksInfo(tracksInfoRequest, () => resolve(), reject);
            });
        } catch (error) {
            console.error('Failed to update Chromecast subtitle track:', error);
        }
    }, []);

    return {
        ...castState,
        startCasting,
        stopCasting,
        castTogglePlayPause,
        castSeek,
        castSetVolume,
        castSetMuted,
        castSelectSubtitle,
    };
}
