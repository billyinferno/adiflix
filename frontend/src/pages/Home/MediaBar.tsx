import FavoriteButton from '@/components/FavoriteButton';
import GenreIcon from '@/components/GenreIcon';
import RatingBadge from '@/components/RatingBadge';
import StarRating from '@/components/StarRating';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Carousel,
    CarouselContent,
    CarouselItem,
    CarouselNext,
    CarouselPrevious,
    type CarouselApi,
} from '@/components/ui/carousel';
import { Skeleton } from '@/components/ui/skeleton';
import WatchListButton from '@/components/WatchlistButton';
import type { MediabarSize, SectionItemsConfig } from '@pelagica/core';
import { useMediaBarItems } from '@pelagica/core';
import { getBackdropUrl, getLogoUrl } from '@pelagica/core';
import { getEndsAt, ticksToReadableTime } from '@pelagica/core';
import { Play } from 'lucide-react';
import {
    createElement,
    useEffect,
    useState
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

interface MediaBarProps {
    className?: string;
    title?: string;
    size?: MediabarSize;
    itemsConfig?: SectionItemsConfig;
    showFavoriteButton?: boolean;
    showWatchlistButton?: boolean;
    autoPlayTrailers?: boolean;
    fadeTop?: boolean;
}

const GenreBadge = ({ name }: { name: string | null | undefined }) => {
  return (
    <span className="inline-flex items-center px-1">
      {createElement(GenreIcon(name), { className: 'size-3.5 shrink-0' })}
    </span>
  );
}

const MediaBar = ({
    className,
    size = 'medium',
    itemsConfig,
    title,
    showFavoriteButton,
    showWatchlistButton,
    fadeTop,
}: MediaBarProps) => {
    const { t } = useTranslation('home');
    const { data: mediabarItems, isLoading, isError } = useMediaBarItems(itemsConfig);
    const [logoErrors, setLogoErrors] = useState<Set<string>>(new Set());
    const [api, setApi] = useState<CarouselApi>();
    const [activeIndex, setActiveIndex] = useState(0);

    useEffect(() => {
        if (!api) return;
        const onSelect = () => setActiveIndex(api.selectedScrollSnap());
        api.on('select', onSelect);
        return () => {
            api.off('select', onSelect);
        };
    }, [api]);

    const handleLogoError = (itemId: string) => {
        setLogoErrors((prev) => new Set([...prev, itemId]));
    };

    const outerSize =
        size === 'small'
            ? 'min-h-60 sm:min-h-80'
            : size === 'large'
              ? 'min-h-80 sm:min-h-130 lg:min-h-180'
              : size === 'xlarge'
                ? 'min-h-[82vh] sm:min-h-[82vh] lg:min-h-[82vh]'
                : 'min-h-100 sm:min-h-130';

    const logoSize =
        size === 'small'
            ? 'max-h-15'
            : size === 'large'
              ? 'max-h-40 sm:max-h-60'
              : size === 'xlarge'
                ? 'max-h-48 sm:max-h-72'
                : 'max-h-30 sm:max-h-50';

    if (!mediabarItems?.length) {
        return <div className="py-8"></div>;
    }

    return (
        <div className={`${className} relative`}>
            {title && <h2 className="text-2xl font-bold mb-3 pl-12 pt-4">{title}</h2>}

            <div
                className="absolute inset-x-0 top-0 -z-10 pointer-events-none"
                style={{ height: 'calc(100% + 10rem)' }}
            >
                {mediabarItems && mediabarItems?.filter((media) => (media.BackdropImageTags!.length > 0)).map((item, i) => (
                    <div
                        key={item.Id}
                        className="absolute inset-0 transition-opacity duration-700"
                        style={{ opacity: i === activeIndex ? 1 : 0 }}
                    >
                        <div
                            className="absolute inset-0 bg-cover bg-center object-cover object-[60%_center] md:object-center"
                            style={{
                                backgroundImage: `url('${getBackdropUrl(item.Id!, { maxWidth: 2560 }, item.ImageTags?.Backdrop)}')`,
                            }}
                        />
                    </div>
                ))}

                {/* Side vignette */}
                <div className="absolute inset-0 bg-linear-to-r from-black/70 via-black/70 to-transparent max-w-5xl" />

                {/* Top fade */}
                {fadeTop && (
                    <div className="absolute inset-x-0 top-0 h-1/4 bg-linear-to-b from-background to-transparent" />
                )}

                {/* Bottom fade */}
                <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-b from-transparent to-background" />
            </div>

            <Carousel setApi={setApi} opts={{ loop: true }}>
                <CarouselContent>
                    {isLoading && (
                        <CarouselItem>
                            <div
                                className={`flex flex-col items-start justify-end gap-4 relative ${outerSize}`}
                            >
                                <div className="flex flex-col items-start gap-4 max-w-2xl px-6 sm:px-8 py-6 rounded relative z-10 w-full">
                                    <Skeleton className={`${logoSize} w-full`} />
                                    <div className="flex flex-wrap gap-2 w-full">
                                        <Skeleton className="h-6 w-20" />
                                        <Skeleton className="h-6 w-24" />
                                    </div>
                                    <div className="flex flex-wrap gap-4 text-sm w-full">
                                        <Skeleton className="h-4 w-12" />
                                        <Skeleton className="h-4 w-32" />
                                    </div>
                                    <Skeleton className="h-10 w-32 rounded-md" />
                                </div>
                            </div>
                        </CarouselItem>
                    )}
                    {mediabarItems &&
                        mediabarItems.filter((media) => (media.BackdropImageTags!.length > 0)).map((item) => (
                            <CarouselItem key={item.Id}>
                                <div className={`flex h-full w-full flex-col justify-between gap-4 py-6 ${outerSize}`}>
                                    <div className="flex w-full h-full items-stretch px-6 sm:px-12 pt-18 pb-6 relative z-10">
                                        {/* Mobile Layout (< lg) */}
                                        <div className="flex w-full flex-col gap-2 lg:hidden">
                                            <div className="flex w-full flex-1 items-center">
                                                {item.ImageTags!["Logo"] !== undefined && !logoErrors.has(item.Id!) ? (
                                                    <img
                                                        src={getLogoUrl(
                                                            item.Id!,
                                                            {
                                                                fillWidth: Math.ceil(672 * window.devicePixelRatio),
                                                                fillHeight: Math.ceil(288 * window.devicePixelRatio),
                                                            },
                                                            item.ImageTags?.Logo
                                                        )}
                                                        alt={item.Name || 'Item Logo'}
                                                        className={`${logoSize} object-contain`}
                                                        onError={() => handleLogoError(item.Id!)}
                                                    />
                                                ) : (
                                                    <h2 className="text-4xl sm:text-8xl font-bold">
                                                        {item.Name}
                                                    </h2>
                                                )}
                                            </div>
                                            <div className="w-full">
                                                {item.GenreItems && item.GenreItems.length > 0 && (
                                                    <div className="flex flex-wrap gap-2">
                                                        {item.GenreItems.map((genre) => (
                                                            <Badge
                                                                variant={'outline'}
                                                                key={genre.Id}
                                                                data-id={genre.Id}
                                                                className="text-white"
                                                            >
                                                                <GenreBadge name={genre.Name} />
                                                                {genre.Name}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="w-full">
                                                <div className="flex flex-wrap items-center gap-2 text-sm text-gray-300">
                                                    {item.PremiereDate && (
                                                        <Badge
                                                            variant={'outline'}
                                                            key={item.Id + '-premierdate-' + item.PremiereDate}
                                                            data-id={item.PremiereDate}
                                                            className="text-white"
                                                        >
                                                            {new Date(item.PremiereDate).getFullYear()}
                                                        </Badge>
                                                    )}
                                                    {item.Type === 'Series' && item.ChildCount && (
                                                        <Badge
                                                            variant={'outline'}
                                                            key={item.Id + '-childcount-' + item.ChildCount}
                                                            data-id={item.ChildCount}
                                                            className="text-white"
                                                        >
                                                            {t('season_count', { count: item.ChildCount })}
                                                        </Badge>
                                                    )}
                                                    {item.Type === 'Series' && item.RecursiveItemCount && (
                                                        <Badge
                                                            variant={'outline'}
                                                            key={item.Id + '-episodecount-' + item.RecursiveItemCount}
                                                            data-id={item.RecursiveItemCount}
                                                            className="text-white"
                                                        >
                                                            {t('episode_count', {
                                                                count: item.RecursiveItemCount,
                                                            })}
                                                        </Badge>
                                                    )}
                                                    {item.Type !== 'Series' &&
                                                        item.RunTimeTicks &&
                                                        item.RunTimeTicks > 0 && (
                                                            <>
                                                                <Badge
                                                                    variant={'outline'}
                                                                    key={item.RunTimeTicks}
                                                                    data-id={item.RunTimeTicks}
                                                                    className="text-white"
                                                                >
                                                                    {ticksToReadableTime(item.RunTimeTicks)}
                                                                </Badge>
                                                                <Badge
                                                                    variant={'outline'}
                                                                    key={String(item.RunTimeTicks) + "_ends_at"}
                                                                    data-id={String(item.RunTimeTicks) + "_ends_at"}
                                                                    className="text-white"
                                                                >
                                                                    {t('ends_at', {
                                                                        date: getEndsAt(
                                                                            item.RunTimeTicks!
                                                                        ).toLocaleTimeString([], {
                                                                            hour: '2-digit',
                                                                            minute: '2-digit',
                                                                        }),
                                                                    })}
                                                                </Badge>
                                                            </>
                                                        )}
                                                    {item.CommunityRating && (
                                                        <Badge
                                                            variant={'outline'}
                                                            key={item.CommunityRating}
                                                            data-id={item.CommunityRating}
                                                            className="text-white"
                                                        >
                                                            <StarRating rating={item.CommunityRating} />
                                                        </Badge>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex w-full items-center justify-between gap-3">
                                                <div className="min-w-0 flex-1 flex items-center gap-2">
                                                    <Button variant="adiflix" size="lg" asChild>
                                                        <Link to={`/item/${item.Id}`}>
                                                            <Play />
                                                            {t('play')}
                                                        </Link>
                                                    </Button>
                                                    {showFavoriteButton !== false && (
                                                        <FavoriteButton
                                                            item={item}
                                                            size={'icon-lg'}
                                                        />
                                                    )}
                                                    {showWatchlistButton !== false && (
                                                        <WatchListButton
                                                            item={item}
                                                            size={'icon-lg'}
                                                        />
                                                    )}
                                                </div>
                                                <div className="shrink-0 self-end">
                                                    <RatingBadge rating={item.OfficialRating} />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Desktop Layout (>= lg) */}
                                        <div className="hidden lg:grid lg:h-full lg:w-full lg:grid-cols-[minmax(0,1fr)_max-content] lg:items-end lg:gap-6">
                                            <div className="flex min-w-0 w-full flex-col justify-between gap-4 self-stretch">
                                                {/* Logo takes the remaining vertical space */}
                                                <div className="flex flex-1 items-center">
                                                    {item.ImageTags!["Logo"] !== undefined && !logoErrors.has(item.Id!) ? (
                                                        <img
                                                            src={getLogoUrl(
                                                                item.Id!,
                                                                {
                                                                    fillWidth: Math.ceil(672 * window.devicePixelRatio),
                                                                    fillHeight: Math.ceil(288 * window.devicePixelRatio),
                                                                },
                                                                item.ImageTags?.Logo
                                                            )}
                                                            alt={item.Name || 'Item Logo'}
                                                            className={`${logoSize} object-contain`}
                                                            onError={() => handleLogoError(item.Id!)}
                                                        />
                                                    ) : (
                                                        <h2 className="text-4xl sm:text-8xl font-bold">
                                                            {item.Name}
                                                        </h2>
                                                    )}
                                                </div>

                                                {/* Lower stack anchored toward the bottom */}
                                                <div className="flex flex-col gap-3">
                                                    <div>
                                                        {item.GenreItems && item.GenreItems.length > 0 && (
                                                            <div className="flex flex-wrap gap-2">
                                                                {item.GenreItems.map((genre) => (
                                                                    <Badge
                                                                        variant={'outline'}
                                                                        key={genre.Id}
                                                                        data-id={genre.Id}
                                                                        className="text-white"
                                                                    >
                                                                        <GenreBadge name={genre.Name} />
                                                                        {genre.Name}
                                                                    </Badge>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div>
                                                        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-300">
                                                            {item.PremiereDate && (
                                                                <Badge
                                                                    variant={'outline'}
                                                                    key={item.PremiereDate}
                                                                    data-id={item.PremiereDate}
                                                                    className="text-white"
                                                                >
                                                                    {new Date(item.PremiereDate).getFullYear()}
                                                                </Badge>
                                                            )}
                                                            {item.Type === 'Series' && item.ChildCount && (
                                                                <Badge
                                                                    variant={'outline'}
                                                                    key={item.ChildCount}
                                                                    data-id={item.ChildCount}
                                                                    className="text-white"
                                                                >
                                                                    {t('season_count', { count: item.ChildCount })}
                                                                </Badge>
                                                            )}
                                                            {item.Type === 'Series' && item.RecursiveItemCount && (
                                                                <Badge
                                                                    variant={'outline'}
                                                                    key={item.RecursiveItemCount}
                                                                    data-id={item.RecursiveItemCount}
                                                                    className="text-white"
                                                                >
                                                                    {t('episode_count', {
                                                                        count: item.RecursiveItemCount,
                                                                    })}
                                                                </Badge>
                                                            )}
                                                            {item.Type !== 'Series' &&
                                                                item.RunTimeTicks &&
                                                                item.RunTimeTicks > 0 && (
                                                                    <>
                                                                        <Badge
                                                                            variant={'outline'}
                                                                            key={item.RunTimeTicks}
                                                                            data-id={item.RunTimeTicks}
                                                                            className="text-white"
                                                                        >
                                                                            {ticksToReadableTime(item.RunTimeTicks)}
                                                                        </Badge>
                                                                        <Badge
                                                                            variant={'outline'}
                                                                            key={String(item.RunTimeTicks) + "_ends_at"}
                                                                            data-id={String(item.RunTimeTicks) + "_ends_at"}
                                                                            className="text-white"
                                                                        >
                                                                            {t('ends_at', {
                                                                                date: getEndsAt(
                                                                                    item.RunTimeTicks!
                                                                                ).toLocaleTimeString([], {
                                                                                    hour: '2-digit',
                                                                                    minute: '2-digit',
                                                                                }),
                                                                            })}
                                                                        </Badge>
                                                                    </>
                                                                )}
                                                            {item.CommunityRating && (
                                                                <Badge
                                                                    variant={'outline'}
                                                                    key={item.CommunityRating}
                                                                    data-id={item.CommunityRating}
                                                                    className="text-white"
                                                                >
                                                                    <StarRating rating={item.CommunityRating} />
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <Button variant="adiflix" size="lg" asChild>
                                                            <Link to={`/item/${item.Id}`}>
                                                                <Play />
                                                                {t('play')}
                                                            </Link>
                                                        </Button>
                                                        {showFavoriteButton !== false && (
                                                            <FavoriteButton
                                                                item={item}
                                                                size={'icon-lg'}
                                                            />
                                                        )}
                                                        {showWatchlistButton !== false && (
                                                            <WatchListButton
                                                                item={item}
                                                                size={'icon-lg'}
                                                            />
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex w-fit shrink-0 items-end justify-end">
                                                <RatingBadge rating={item.OfficialRating} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </CarouselItem>
                        ))}
                </CarouselContent>
                {!isError && (
                    <>
                        <CarouselPrevious className="absolute left-2 top-1/2 -translate-y-1/2 z-10 hidden sm:flex" />
                        <CarouselNext className="absolute right-2 top-1/2 -translate-y-1/2 z-10 hidden sm:flex" />
                    </>
                )}
            </Carousel>
        </div>
    );
};

export default MediaBar;
