import {
    useCallback,
    useRef,
    useState,
    Fragment,
    memo,
    type TouchEvent,
} from 'react';
import { Navigate, useParams } from 'react-router';
import { RefreshCw } from 'lucide-react';
import Page from '../Page';
import { useItem, useUserConfiguration, useConfig, useItemCollections, getUserId } from '@pelagica/core';
import MoviePage from './MoviePage';
import SeriesPage from './SeriesPage';
import EpisodePage from './EpisodePage';
import SeasonPage from './SeasonPage';
import BoxSetPage from './BoxSetPage';
import PlaylistPage from './PlaylistPage';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { isMusicPlaylist } from '@/utils/itemUrl';
import type { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models';

const PULL_THRESHOLD = 72;
const MAX_PULL = 112;

const ItemPageSkeleton = memo(() => {
    return (
        <div className="relative h-full w-full">
            {/* Main Content */}
            <div className="pt-24 sm:pt-32 pb-12 mx-auto w-full flex flex-col gap-12">
                <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start relative z-10 w-full animate-pulse">
                    {/* Left Column (Poster) */}
                    <div className="w-48 sm:w-64 md:w-72 lg:w-80 shrink-0 mx-auto lg:mx-0">
                        <div className="relative aspect-2/3 w-full rounded-xl overflow-hidden shadow-2xl shadow-black/85 border border-white/10 bg-muted">
                            <Skeleton className="absolute inset-0 w-full h-full rounded-xl" />
                        </div>
                    </div>

                    {/* Right Column (Details) */}
                    <div className="flex-1 flex flex-col gap-5 w-full text-left">
                        {/* Logo/Title */}
                        <Skeleton className="h-16 sm:h-24 md:h-28 w-2/3 max-w-[320px] rounded-xl" />

                        {/* Badges */}
                        <div className="flex flex-wrap gap-2">
                            <Skeleton className="h-6 w-16 rounded-md" />
                            <Skeleton className="h-6 w-12 rounded-md" />
                            <Skeleton className="h-6 w-20 rounded-md" />
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap gap-2.5 items-center mt-2">
                            <Skeleton className="h-10 w-28 rounded-md" />
                            <Skeleton className="h-10 w-24 rounded-md" />
                            <Skeleton className="h-10 w-10 rounded-full" />
                            <Skeleton className="h-10 w-10 rounded-full" />
                            <Skeleton className="h-10 w-10 rounded-full" />
                        </div>

                        {/* Overview */}
                        <div className="space-y-2 mt-2 max-w-3xl w-full">
                            <Skeleton className="h-4 w-full rounded-md" />
                            <Skeleton className="h-4 w-[95%] rounded-md" />
                            <Skeleton className="h-4 w-[85%] rounded-md" />
                        </div>

                        {/* Metadata Badges */}
                        <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-4 border-t border-white/10 pt-6 w-full max-w-4xl items-start">
                            {[
                                [18, 20, 24],
                                [20, 16],
                                [16, 22, 18],
                                [20, 16, 24, 18],
                            ].map((badgeWidths, i) => (
                                <Fragment key={i}>
                                    <Skeleton className="h-3 w-14 rounded-md mt-1.5" />
                                    <div className="flex flex-wrap gap-1.5">
                                        {badgeWidths.map((w, j) => (
                                            <Skeleton key={j} className={`h-6 w-${w} rounded-md`} />
                                        ))}
                                    </div>
                                </Fragment>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
});

ItemPageSkeleton.displayName = 'ItemPageSkeleton';

const FULL_PAGE_ITEM_TYPES: BaseItemKind[] = [
    'Movie',
    'Series',
    'Episode',
    'Season',
    'BoxSet',
    'Playlist',
];

const REDIRECT_ITEM_TYPES: Partial<Record<BaseItemKind, string>> = {
    Person: '/person',
    MusicAlbum: '/music/album',
    MusicArtist: '/music/artist',
    Genre: '/genre',
    Studio: '/studio',
};

const ItemPage = () => {
    const { t } = useTranslation('item');
    const params = useParams<{ itemId: string }>();
    const itemId = params.itemId;
    const userId = getUserId() || undefined;

    const { config, loading: configLoading } = useConfig();
    const { data: item, isLoading, error } = useItem(itemId, true, userId);
    const { data: userConfiguration, isLoading: isLoadingUserConfiguration, error: userConfigurationError } = useUserConfiguration(userId);

    // Lightweight membership check running in parallel with the item fetch, so
    // the page renders with collection skeletons already reserved (no layout shift).
    const collectionsEnabled = !configLoading && config.itemPage?.showCollections !== false;
    const { isLoading: collectionsLoading } = useItemCollections(itemId, collectionsEnabled);

    const [pullDistance, setPullDistance] = useState(0);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const startYRef = useRef<number | null>(null);
    const pullingRef = useRef(false);
    const pullDistanceRef = useRef(0);

    const resetGesture = useCallback(() => {
        startYRef.current = null;
        pullingRef.current = false;
        pullDistanceRef.current = 0;
        setPullDistance(0);
    }, []);

    const handleRefresh = useCallback(() => {
        if (isRefreshing) return;
        setIsRefreshing(true);
        setPullDistance(56);
        window.location.reload();
    }, [isRefreshing]);

    const handleTouchStart = useCallback(
        (e: TouchEvent<HTMLDivElement>) => {
            if (isRefreshing || e.touches.length !== 1) return;
            if (window.scrollY > 0) return;
            startYRef.current = e.touches[0].clientY;
            pullingRef.current = false;
        },
        [isRefreshing]
    );

    const handleTouchMove = useCallback(
        (e: TouchEvent<HTMLDivElement>) => {
            if (isRefreshing || startYRef.current === null || e.touches.length !== 1) return;

            const deltaY = e.touches[0].clientY - startYRef.current;
            if (deltaY <= 0 || window.scrollY > 0) {
                if (pullingRef.current) resetGesture();
                return;
            }

            pullingRef.current = true;
            // Dampened pull curve so it feels natural on mobile
            const dampened = Math.min(MAX_PULL, deltaY * 0.55);
            pullDistanceRef.current = dampened;
            setPullDistance(dampened);
        },
        [isRefreshing, resetGesture]
    );

    const handleTouchEnd = useCallback(() => {
        if (isRefreshing) return;
        const shouldRefresh = pullingRef.current && pullDistanceRef.current >= PULL_THRESHOLD;
        if (shouldRefresh) {
            void handleRefresh();
        } else {
            resetGesture();
        }
    }, [isRefreshing, handleRefresh, resetGesture]);

    const redirectPath =
        item?.Type === 'Playlist' && isMusicPlaylist(item.MediaType)
            ? `/music/playlist/${item.Id}`
            : item?.Type && REDIRECT_ITEM_TYPES[item.Type]
              ? `${REDIRECT_ITEM_TYPES[item.Type]}/${item.Id}`
              : null;
    if (redirectPath) return <Navigate to={redirectPath} replace />;

    const isFullPageItem = item && FULL_PAGE_ITEM_TYPES.includes(item.Type as BaseItemKind);
    const readyToTrigger = pullDistance >= PULL_THRESHOLD;

    return (
        <div
            key={itemId}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={resetGesture}
            className="relative flex-1 flex flex-col touch-pan-y"
        >
            {/* Mobile pull-to-refresh pill */}
            <div
                aria-hidden="true"
                className={cn(
                    'md:hidden pointer-events-none fixed top-20 inset-x-0 z-40 flex justify-center transition-opacity duration-150',
                    pullDistance > 8 || isRefreshing ? 'opacity-100' : 'opacity-0'
                )}
            >
                <div
                    className="flex items-center gap-2 rounded-full border border-border bg-background/85 px-3.5 py-1.5 text-xs font-medium shadow-md backdrop-blur"
                    style={{
                        transform: `translate3d(0, ${Math.min(pullDistance * 0.45, 36)}px, 0)`,
                    }}
                >
                    <RefreshCw
                        className={cn(
                            'h-3.5 w-3.5 transition-transform duration-150',
                            isRefreshing && 'animate-spin',
                            !isRefreshing && readyToTrigger && 'rotate-180 text-adiflix'
                        )}
                    />
                    <span>
                        {isRefreshing
                            ? t('loading')
                            : readyToTrigger
                            ? 'Release to refresh'
                            : 'Pull to refresh'}
                    </span>
                </div>
            </div>

            <Page
                title={item ? `${item.Name}` : isLoading ? t('loading') : t('item_not_found')}
                className="flex-1 flex flex-col bg-black/40"
                overlayHeader={isFullPageItem || isLoading || configLoading || collectionsLoading || isLoadingUserConfiguration}
                pagePadding={!isFullPageItem}
            >
                {(isLoading || configLoading || collectionsLoading || isLoadingUserConfiguration) && <ItemPageSkeleton />}
                {(error || userConfigurationError) && <p>Error loading item details.</p>}
                {item &&
                    !collectionsLoading &&
                    (() => {
                        switch (item.Type) {
                            case 'Movie':
                                return <MoviePage item={item} config={config} userConfiguration={userConfiguration} />;
                            case 'Series':
                                return <SeriesPage item={item} config={config} />;
                            case 'Episode':
                                return <EpisodePage item={item} config={config} userConfiguration={userConfiguration} />;
                            case 'Season':
                                return <SeasonPage item={item} config={config} />;
                            case 'BoxSet':
                                return <BoxSetPage item={item} config={config} />;
                            case 'Playlist':
                                return <PlaylistPage item={item} config={config} />;
                            default:
                                return (
                                    <p>
                                        Unsupported item type "{item.Type}" for item "{item.Name}" with
                                        ID "{item.Id}"
                                    </p>
                                );
                        }
                    })()}
            </Page>
        </div>
    );
};

export default ItemPage;
