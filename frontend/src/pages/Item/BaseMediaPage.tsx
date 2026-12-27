import { getBackdropUrl, getLogoUrl } from '@pelagica/core';
import { useEffect, useRef, useState } from 'react';
import { ItemBackdropTrailerControls, ItemBackdropTrailerVideo } from './ItemBackdropTrailer';

interface BaseMediaPageProps {
    itemId: string;
    seasonId?: string;
    name?: string;
    children?: React.ReactNode;
    showLogo?: boolean;
    topPadding?: boolean;
    topPaddingMinHeight?: string;
    logo?: React.ReactNode;
    hasLocalTrailers?: boolean;
    itemBackdropTags?: string[];
}

const BaseMediaPage = ({
    itemId,
    seasonId,
    name,
    children,
    showLogo = true,
    topPadding = true,
    topPaddingMinHeight = '45dvh',
    logo,
    hasLocalTrailers = false,
    itemBackdropTags = [],
}: BaseMediaPageProps) => {
    const [failedBackdrop, setFailedBackdrop] = useState(false);
    const [failedLogo, setFailedLogo] = useState(false);
    const [isBgLoaded, setIsBgLoaded] = useState(false);
    const [prevItemId, setPrevItemId] = useState(itemId);
    const trailerVideoRef = useRef<HTMLVideoElement>(null);
    const [trailerMuted, setTrailerMuted] = useState(true);
    const [trailerReady, setTrailerReady] = useState(false);
    const [trailerFullscreen, setTrailerFullscreen] = useState(false);
    const primaryBackdropTag = Array.isArray(itemBackdropTags)
        ? itemBackdropTags[0]
        : itemBackdropTags;
    
    const usedItemId = (primaryBackdropTag !== undefined ? (seasonId ?? itemId) : itemId);
    
    const backdropUrl = usedItemId
        ? getBackdropUrl(usedItemId, undefined, primaryBackdropTag, 90)
        : '/default-backdrop.jpg';

    if (usedItemId !== prevItemId) {
        setPrevItemId(usedItemId);
        setIsBgLoaded(false);
        setTrailerReady(false);
    }

    useEffect(() => {
        const handleFullscreenChange = () => {
            setTrailerFullscreen(document.fullscreenElement === trailerVideoRef.current);
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    const handleToggleTrailerFullscreen = () => {
        const video = trailerVideoRef.current;
        if (!video) return;
        if (document.fullscreenElement) {
            document.exitFullscreen();
        } else if (video.requestFullscreen) {
            video.requestFullscreen();
        }
    };

    return (
        <div className="relative">
            <div className="absolute top-0 left-0 h-[75vh] md:h-[85vh] w-full -z-10 overflow-hidden pointer-events-none select-none">
                {!failedBackdrop && (
                    <div className="relative w-full h-full">
                        <img
                            key={`${usedItemId}-${itemBackdropTags}`}
                            className={[
                                'h-full w-full object-cover object-[82%_20%] sm:object-[75%_22%] md:object-center',
                                'transition-[filter,opacity] duration-700 ease-out',
                                isBgLoaded ? 'blur-0 opacity-75 md:opacity-45' : 'blur-lg opacity-0',
                            ].join(' ')}
                            src={backdropUrl}
                            alt={name + ' Backdrop'}
                            onLoad={() => setIsBgLoaded(true)}
                            onError={() => setFailedBackdrop(true)}
                        />
                        <ItemBackdropTrailerVideo
                            itemId={usedItemId}
                            enabled={hasLocalTrailers}
                            videoRef={trailerVideoRef}
                            muted={trailerMuted}
                            isFullscreen={trailerFullscreen}
                            onReadyChange={setTrailerReady}
                        />
                        {/* Left-to-right dark fade to ensure text readability */}
                        <div className="absolute inset-0 bg-linear-to-b from-background/35 via-background/65 to-background md:bg-none md:bg-linear-to-r md:from-background md:via-background/75 md:to-transparent" />
                        {/* Bottom-to-top fade to background */}
                        <div className="absolute inset-x-0 bottom-0 h-3/5 md:h-1/2 bg-linear-to-t from-background via-background/85 to-transparent" />
                    </div>
                )}
                {failedBackdrop && <div className="h-full w-full bg-background" />}
                {!isBgLoaded && !failedBackdrop && (
                    <div className="absolute inset-0 bg-muted/10 animate-pulse" />
                )}
            </div>
            {trailerReady && (
                <div className="absolute top-0 left-0 h-[75vh] md:h-[85vh] w-full z-20 pointer-events-none">
                    <ItemBackdropTrailerControls
                        muted={trailerMuted}
                        onMutedChange={setTrailerMuted}
                        isFullscreen={trailerFullscreen}
                        onFullscreenToggle={handleToggleTrailerFullscreen}
                    />
                </div>
            )}
            {topPadding && (
                <div
                    className={`flex items-center justify-center`}
                    style={{ minHeight: `calc(${topPaddingMinHeight} - 2rem)` }}
                >
                    {showLogo && !failedLogo && (
                        <>
                            {logo || (
                                <img
                                    src={getLogoUrl(usedItemId || '')}
                                    alt={name + ' Logo'}
                                    className="relative mx-auto px-4 h-32 object-contain"
                                    onError={() => setFailedLogo(true)}
                                />
                            )}
                        </>
                    )}
                </div>
            )}
            <div
                className={`relative z-10 px-4 sm:px-12 pb-12 pt-6 ${topPadding ? '' : 'min-h-full flex'}`}
            >
                <div className={`w-full flex flex-col gap-8 ${topPadding ? '' : 'flex-1'}`}>
                    {children}
                </div>
            </div>
        </div>
    );
};

export default BaseMediaPage;
