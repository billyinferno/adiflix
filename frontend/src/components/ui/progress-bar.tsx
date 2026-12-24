import { useState, useRef, useEffect, useCallback } from 'react';
import type { BaseItemDto, TrickplayInfoDto } from '@jellyfin/sdk/lib/generated-client';
import { getTrickplayImageUrl, formatPlayTime } from '@pelagica/core';

interface ProgressBarProps {
    item: BaseItemDto;
    progressPercentage: number; // Actual playing progress from player (0-100)
    bufferedPercentage: number;
    duration: number;
    stepSeconds?: number; // Default: 10
    /** Optional external delta trigger (e.g. from VideoPlayer's global hotkey handler) */
    stepIndicator?: { id: number; deltaSeconds: number } | null;
    onClick: (percentage: number) => void; // Triggered on click (seconds)
    onSeek: (percentage: number) => void; // Triggered on seek (0-100)
}

function getPrimaryTrickplayInfo(trickplay?: BaseItemDto['Trickplay']) {
    if (!trickplay) return null;

    const entries = Object.values(trickplay);
    const first = entries[0];
    if (!first) return null;
    const subEntries = Object.values(first);
    return subEntries[0] || null;
}

function getTrickplayTile(time: number, trickplay: TrickplayInfoDto) {
    const interval = trickplay.Interval ?? 1;
    const tileWidth = trickplay.TileWidth ?? 1;
    const tileHeight = trickplay.TileHeight ?? 1;

    const timeMs = time * 1000;
    const thumbnailIndex = Math.floor(timeMs / interval);
    const tilesPerImage = tileWidth * tileHeight;

    const imageIndex = Math.floor(thumbnailIndex / tilesPerImage);
    const tileIndex = thumbnailIndex % tilesPerImage;

    const x = tileIndex % tileWidth;
    const y = Math.floor(tileIndex / tileWidth);

    return {
        thumbnailIndex,
        imageIndex,
        x,
        y,
        width: trickplay.Width,
        height: trickplay.Height,
    };
}

function ProgressBar({
    item,
    progressPercentage,
    bufferedPercentage,
    duration,
    stepSeconds = 10,
    stepIndicator,
    onClick,
    onSeek,
}: ProgressBarProps) {
    const [hoverTime, setHoverTime] = useState<number | null>(null);
    const [hoverPosition, setHoverPosition] = useState<number>(0);
    const [isScrubbing, setIsScrubbing] = useState(false);
    const [scrubPercentage, setScrubPercentage] = useState(0);

    const [stepDelta, setStepDelta] = useState<number | null>(null);
    const stepTimerRef = useRef<number | null>(null);
    const lastIndicatorIdRef = useRef<number | null>(null);
    const progressRef = useRef<HTMLDivElement>(null);
    const suppressNextClickRef = useRef(false);

    const triggerStepIndicator = useCallback((delta: number) => {
        setStepDelta((prev) => (prev ?? 0) + delta);

        if (stepTimerRef.current !== null) {
            window.clearTimeout(stepTimerRef.current);
        }
        stepTimerRef.current = window.setTimeout(() => {
            setStepDelta(null);
            stepTimerRef.current = null;
        }, 700);
    }, []);

    // Support external arrow-key / shortcut seeks from VideoPlayer
    useEffect(() => {
        if (!stepIndicator) return;
        if (lastIndicatorIdRef.current === stepIndicator.id) return;
        lastIndicatorIdRef.current = stepIndicator.id;
        triggerStepIndicator(stepIndicator.deltaSeconds);
    }, [stepIndicator, triggerStepIndicator]);

    useEffect(() => {
        return () => {
            if (stepTimerRef.current !== null) {
                window.clearTimeout(stepTimerRef.current);
            }
        };
    }, []);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!duration) return;

        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            console.log("AAAA");
            e.preventDefault();
            const delta = e.key === 'ArrowRight' ? stepSeconds : -stepSeconds;
            const currentSeconds = (progressPercentage / 100) * duration;
            const nextSeconds = Math.max(0, Math.min(duration, currentSeconds + delta));
            const nextPercent = (nextSeconds / duration) * 100;

            triggerStepIndicator(delta);
            onSeek(nextPercent);
        }
    };

    const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (suppressNextClickRef.current) {
            suppressNextClickRef.current = false;
            return;
        }
        if (!progressRef.current || !duration || duration <= 0) return;
        const rect = progressRef.current.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        onClick(ratio * duration);
    };

    const handleProgressHover = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!progressRef.current || !duration) return;
        const rect = progressRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const percentage = Math.max(0, Math.min(1, x / rect.width));
        setHoverTime(percentage * duration);
        setHoverPosition(x);
    };

    const getPercentageFromEvent = (clientX: number) => {
        if (!progressRef.current) return 0;
        const rect = progressRef.current.getBoundingClientRect();
        const offsetX = clientX - rect.left;
        const percentage = (offsetX / rect.width) * 100;
        return Math.max(0, Math.min(100, percentage));
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);

        setIsScrubbing(true);
        const newPercent = getPercentageFromEvent(e.clientX);
        setScrubPercentage(newPercent);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isScrubbing) return;
        const newPercent = getPercentageFromEvent(e.clientX);
        setScrubPercentage(newPercent);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isScrubbing) return;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }

        const finalPercent = getPercentageFromEvent(e.clientX);
        setIsScrubbing(false);
        suppressNextClickRef.current = true;
        onSeek(finalPercent);
    };

    const handleProgressLeave = () => {
        setHoverTime(null);
    };

    const displayPercentage = isScrubbing ? scrubPercentage : progressPercentage;
    const isStepActive = stepDelta !== null;
    const stepLabel = (stepDelta !== null ?
        (
            stepDelta > 0 ? `+${stepDelta}` : `${stepDelta}`
        ) :
        ''
    );

    return (
        <div
            ref={progressRef}
            role="slider"
            tabIndex={0}
            aria-label="Seek bar"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration || 0)}
            aria-valuenow={Math.round((displayPercentage / 100) * (duration || 0))}
            className="group w-full h-7 flex items-center rounded cursor-pointer mb-3 transition-all relative focus:outline-none"
            onKeyDown={handleKeyDown}
            onClick={handleProgressClick}
            onMouseMove={handleProgressHover}
            onMouseLeave={handleProgressLeave}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
        >
            {/* Track */}
            <div className="absolute left-0 w-full h-1 bg-white/30 rounded pointer-events-none z-0" />
            {/* Buffered progress */}
            <div
                className="absolute left-0 h-1 bg-white/50 rounded pointer-events-none z-5"
                style={{ width: `${bufferedPercentage}%` }}
            />
            {/* Hover preview bar */}
            <div
                className="absolute left-0 h-1 bg-white/20 rounded pointer-events-none z-10"
                style={{
                    width:
                        hoverTime !== null && duration ? `${(hoverTime / duration) * 100}%` : '0%',
                }}
            />
            {/* Current progress + Pill Scrubber Thumb */}
            <div
                className={`absolute left-0 h-1 bg-brand rounded pointer-events-none z-15 ${
                    isScrubbing
                        ? 'transition-none'
                        : 'transition-[width] duration-200 ease-out'
                }`}
                style={{ width: `${displayPercentage}%` }}
            >
                <div
                    className={[
                        'absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2',
                        'flex items-center justify-center rounded-full shadow-lg',
                        'transition-all duration-150 ease-out',
                        isStepActive
                            ? 'h-7 min-w-12 px-2.5 text-xs font-bold text-white bg-gradient-to-r from-brand to-adiflix scale-100'
                            : 'w-3.5 h-3.5 bg-brand group-hover:scale-125',
                    ].join(' ')}
                >
                    {isStepActive && <span>{stepLabel}</span>}
                </div>
            </div>

            {/* Trickplay Preview */}
            {hoverTime !== null &&
                item.Trickplay &&
                (() => {
                    const trickplayInfo = getPrimaryTrickplayInfo(item.Trickplay);
                    if (!trickplayInfo || !duration) return null;

                    const { imageIndex, x, y, width, height } = getTrickplayTile(
                        hoverTime,
                        trickplayInfo
                    );

                    const previewWidth = width || 320;
                    const halfWidth = previewWidth / 2;
                    const clampedPosition = Math.max(
                        halfWidth,
                        Math.min(hoverPosition, window.innerWidth - halfWidth)
                    );

                    return (
                        <div
                            className="absolute bottom-8 -translate-x-1/2 text-white pointer-events-none z-40 flex flex-col items-center"
                            style={{ left: `${clampedPosition}px` }}
                        >
                            <div
                                className="relative overflow-hidden rounded-md mb-1"
                                style={{
                                    width: width,
                                    height: height,
                                }}
                            >
                                <img
                                    src={getTrickplayImageUrl(
                                        item.Id!,
                                        width || 320,
                                        imageIndex
                                    )}
                                    style={{
                                        position: 'absolute',
                                        left: -x * (width || 0),
                                        top: -y * (height || 0),
                                        maxWidth: 'none',
                                    }}
                                    draggable={false}
                                />
                            </div>
                            <div className="text-center bg-black/90 p-1 px-2 rounded-md w-min">
                                {formatPlayTime(hoverTime)}
                            </div>
                        </div>
                    );
                })()}
        </div>
    );
}

export { ProgressBar };