import { Button } from '@/components/ui/button';
import { useSeasons } from '@pelagica/core';
import {
    getLogoUrl,
    getUserId,
    useEpisodes,
    useUpcomingEpisodes,
} from '@pelagica/core';
import type { AppConfig } from '@pelagica/core';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import {
    Play
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { buildPlayerUrl } from '@/utils/playerUrl';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useTranslation } from 'react-i18next';
import PeopleRow from './PeopleRow';
import ExtrasRow from './ExtrasRow';
import BaseMediaPage from './BaseMediaPage';
import CollectionRows from './CollectionRows';
import MoreLikeThisRow from './MoreLikeThisRow';
import SeerRecommendationsRow from './SeerrRecommendationsRow';
import DetailBadges from './DetailBadges';
import EpisodesDisplay from './EpisodesDisplay';
import SeasonsDisplay from './SeasonsDisplay';
import FavoriteButton from '../../components/FavoriteButton';
import WatchListButton from '../../components/WatchlistButton';
import PlayStateButton from '../../components/PlayStateButton';
import ItemAdminButton from '@/components/ItemAdminButton';
import SeerrItemButton from '@/components/SeerrItemButton';
import UpcomingEpisodeComponent from './UpcomingEpisodeComponent';
import ItemMetadataBadges from './ItemMetadataBadges';
import Overview from './Overview';
import RatingBadge from '@/components/RatingBadge';

interface SeriesPageProps {
    item: BaseItemDto;
    config: AppConfig;
}

const SeriesPage = ({ item, config }: SeriesPageProps) => {
    const { t } = useTranslation('item');
    const location = useLocation();
    const [selectedSeason, setSelectedSeason] = useState<string | null>(null);
    const { data: seasons, isLoading, error } = useSeasons(item.Id || '');
    const [failedLogo, setFailedLogo] = useState(false);
    const gotLogo = item.ImageTags!["Logo"] !== undefined ? true : false;

    const { data: upcomingEpisodes } = useUpcomingEpisodes(item.Id || '');

    const hasMultipleSeasons = seasons ? seasons.length > 1 : (item.ChildCount ?? 0) !== 1;
    const showSeasonsView = config.itemPage?.seriesView === 'seasons' && hasMultipleSeasons;

    const orderedSeasons = useMemo(() => {
        if (!seasons?.length) return [];
        return [...seasons].sort((a, b) => {
            const aIdx = a.IndexNumber && a.IndexNumber > 0 ? a.IndexNumber : Number.MAX_SAFE_INTEGER;
            const bIdx = b.IndexNumber && b.IndexNumber > 0 ? b.IndexNumber : Number.MAX_SAFE_INTEGER;
            return aIdx - bIdx;
        });
    }, [seasons]);

    const firstSeasonId =
        orderedSeasons.find((s) => s.IndexNumber === 1)?.Id || orderedSeasons[0]?.Id;

    const continueSeasonId = useMemo(() => {
        if (!hasMultipleSeasons || !orderedSeasons.length) return firstSeasonId;

        const nextUnfinished = orderedSeasons.find(
            (s) => s.Id && (!s.UserData?.Played || (s.UserData?.UnplayedItemCount ?? 0) > 0)
        );

        return nextUnfinished?.Id || firstSeasonId;
    }, [hasMultipleSeasons, orderedSeasons, firstSeasonId]);
    
    const effectiveSelectedSeason = selectedSeason || firstSeasonId || '';

    const { data: firstSeasonEpisodes } = useEpisodes(item.Id || null, firstSeasonId);
    const {
        data: continueSeasonEpisodes,
        isLoading: isLoadingContinueEpisodes,
    } = useEpisodes(
        item.Id || null,
        continueSeasonId && continueSeasonId !== firstSeasonId ? continueSeasonId : undefined
    );

    const activeContinueEpisodes =
        continueSeasonId === firstSeasonId ? firstSeasonEpisodes : continueSeasonEpisodes;

    const shouldFetchSelectedSeasonEpisodes =
        !showSeasonsView &&
        Boolean(effectiveSelectedSeason) &&
        effectiveSelectedSeason !== firstSeasonId;

    const {
        data: selectedSeasonEpisodes,
        isLoading: isLoadingSelectedSeasonEpisodes,
        error: selectedSeasonEpisodesError,
    } = useEpisodes(
        item.Id || null,
        shouldFetchSelectedSeasonEpisodes ? effectiveSelectedSeason : undefined
    );

    const activeSeasonEpisodes =
        effectiveSelectedSeason === firstSeasonId ? firstSeasonEpisodes : selectedSeasonEpisodes;
    const activeSeasonEpisodesLoading =
        effectiveSelectedSeason === firstSeasonId ? false : isLoadingSelectedSeasonEpisodes;
    const activeSeasonEpisodesError =
        effectiveSelectedSeason === firstSeasonId ? undefined : selectedSeasonEpisodesError;
    const episodeToContinue = useMemo(() => {
        const pickCandidate = (episodes?: BaseItemDto[]) => {
            if (!episodes?.length) return undefined;
            return (
                episodes.find(
                    (ep) => !ep.UserData?.Played && (ep.UserData?.PlaybackPositionTicks ?? 0) > 0
                ) ?? episodes.find((ep) => !ep.UserData?.Played)
            );
        };

        return pickCandidate(activeContinueEpisodes) ?? firstSeasonEpisodes?.[0];
    }, [activeContinueEpisodes, firstSeasonEpisodes]);
    
    const existingEpisodeIds = useMemo(() => {
        const ids = new Set<string>();
        for (const ep of firstSeasonEpisodes ?? []) {
            if (ep.Id) ids.add(ep.Id);
        }
        for (const ep of continueSeasonEpisodes ?? []) {
            if (ep.Id) ids.add(ep.Id);
        }
        return ids;
    }, [firstSeasonEpisodes, continueSeasonEpisodes]);
    const filterUpcomingEpisodes = upcomingEpisodes?.filter((episode) => !existingEpisodeIds.has(episode.Id || ''));

    return (
        <BaseMediaPage
            itemId={item.Id || ''}
            name={item.Name || ''}
            showLogo={false}
            topPadding={false}
            hasLocalTrailers={false}
            itemBackdropTags={item.BackdropImageTags ?? []}
        >
            <div className="pt-24 sm:pt-32 mx-auto w-full flex">
                {/* Mobile Layout (< lg) */}
                <div className="flex w-full flex-col gap-3 lg:hidden">
                    <div className="flex w-full flex-1 items-center">
                        {/* Title Logo / Text */}
                        {gotLogo && !failedLogo && item.Id ? (
                            <img
                                src={getLogoUrl(item.Id, { maxHeight: 400 }, item.ImageTags?.Logo)}
                                alt={item.Name || ''}
                                className="w-auto h-auto max-h-24 sm:max-h-32 md:max-h-36 max-w-[260px] sm:max-w-[380px] lg:max-w-[480px] xl:max-w-[560px] object-contain object-left mb-2 select-none drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]"
                                onError={() => setFailedLogo(true)}
                            />
                        ) : (
                            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight mb-2 text-wrap balance">
                                {item.Name}
                            </h1>
                        )}
                    </div>
                    {item.OriginalTitle && item.Name && (item.OriginalTitle !== item.Name) && (
                        <div className="flex flex-1 items-center">
                            <h2 className="tracking-tight text-wrap balance">{item.OriginalTitle}</h2>
                        </div>
                    )}
                    <div className="w-full">
                        <DetailBadges item={item} appConfig={config} />
                    </div>

                    <div className="flex w-full flex-col gap-2.5 mt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
                        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-1 sm:min-w-0 sm:flex-row sm:flex-wrap sm:items-center">
                            {episodeToContinue ? (
                                <Button
                                    className="w-full sm:w-fit bg-adiflix hover:bg-adiflix/90 text-white font-semibold px-4 py-2 shadow-lg hover:scale-105 active:scale-95 transition-transform duration-200 ease-out"
                                    asChild
                                >
                                    <Link
                                        to={buildPlayerUrl(
                                            episodeToContinue.Id!,
                                            location.pathname + location.search
                                        )}
                                    >
                                        <Play />
                                        {episodeToContinue.UserData?.PlaybackPositionTicks
                                            ? t('continue_episode', {
                                                season: String(episodeToContinue.ParentIndexNumber).padStart(2, '0'),
                                                episode: String(episodeToContinue.IndexNumber).padStart(2, '0'),
                                            })
                                            : t('play_episode', {
                                                season: String(episodeToContinue.ParentIndexNumber).padStart(2, '0'),
                                                episode: String(episodeToContinue.IndexNumber).padStart(2, '0'),
                                            })}
                                    </Link>
                                </Button>
                            ) : (
                                <Button className="w-full sm:w-fit" disabled>
                                    <Play />
                                    {t('loading')}
                                </Button>
                            )}

                            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start sm:gap-2.5">
                                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                                    <FavoriteButton
                                        item={item}
                                        showFavoriteButton={
                                            item.Type &&
                                            config.itemPage?.favoriteButton?.includes(item.Type)
                                        }
                                    />
                                    <WatchListButton
                                        item={item}
                                        showWatchlistButton={config.itemPage?.showWatchlistButton}
                                    />
                                    <PlayStateButton itemId={item.Id || ''} userId={getUserId() || ''} />
                                    {config.seerrUrl && item.ProviderIds?.Tmdb && (
                                        <SeerrItemButton tmdbId={item.ProviderIds.Tmdb} mediaType="tv" />
                                    )}
                                    <ItemAdminButton item={item} />
                                </div>

                                <div className="shrink-0 sm:hidden">
                                    <RatingBadge rating={item.OfficialRating} />
                                </div>
                            </div>
                        </div>

                        <div className="hidden sm:flex shrink-0 self-end">
                            <RatingBadge rating={item.OfficialRating} />
                        </div>
                    </div>
                </div>

                {/* Desktop Layout (>= lg) */}
                <div className="hidden lg:grid lg:h-full lg:w-full lg:grid-cols-[minmax(0,1fr)_max-content] lg:items-end lg:gap-6">
                    <div className="flex min-w-0 w-full flex-col justify-between gap-4 self-stretch">
                        {/* Logo takes the remaining vertical space */}
                        <div className="flex flex-1 items-center">
                            {/* Title Logo / Text */}
                            {gotLogo && !failedLogo && item.Id ? (
                                <img
                                    src={getLogoUrl(item.Id, { maxHeight: 400 }, item.ImageTags?.Logo)}
                                    alt={item.Name || ''}
                                    className="h-40 sm:h-48 md:h-52 max-w-[100%] object-contain object-left mb-2"
                                    onError={() => setFailedLogo(true)}
                                />
                            ) : (
                                <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight mb-2 text-wrap balance">
                                    {item.Name}
                                </h1>
                            )}
                        </div>
                        {item.OriginalTitle && item.Name && (item.OriginalTitle !== item.Name) && (
                            <div className="flex flex-1 items-center">
                                <h2 className="tracking-tight text-wrap balance">{item.OriginalTitle}</h2>
                            </div>
                        )}

                        {/* Lower stack anchored toward the bottom */}
                        <div className="flex flex-col gap-3">
                            <DetailBadges item={item} appConfig={config} />
                            {/* Actions */}
                            <div className="flex flex-wrap gap-2.5 items-center mt-2">
                                {episodeToContinue ? (
                                    <Button
                                        className="w-fit bg-adiflix hover:bg-adiflix/90 text-white font-semibold px-4 py-2 shadow-lg hover:scale-105 active:scale-95 transition-transform duration-200 ease-out"
                                        asChild
                                    >
                                        <Link
                                            to={buildPlayerUrl(
                                                episodeToContinue.Id!,
                                                location.pathname + location.search
                                            )}
                                        >
                                            <Play />
                                            {episodeToContinue.UserData?.PlaybackPositionTicks
                                                ? t('continue_episode', {
                                                    season: String(episodeToContinue.ParentIndexNumber).padStart(2, '0'),
                                                    episode: String(episodeToContinue.IndexNumber).padStart(2, '0'),
                                                })
                                                : t('play_episode', {
                                                    season: String(episodeToContinue.ParentIndexNumber).padStart(2, '0'),
                                                    episode: String(episodeToContinue.IndexNumber).padStart(2, '0'),
                                                })}
                                        </Link>
                                    </Button>
                                ) : (
                                    <Button className="w-fit" disabled={!isLoadingContinueEpisodes && !firstSeasonEpisodes}>
                                        <Play />
                                        {t('loading')}
                                    </Button>
                                )}
                                <FavoriteButton
                                    item={item}
                                    showFavoriteButton={
                                        item.Type &&
                                        config.itemPage?.favoriteButton?.includes(item.Type)
                                    }
                                />
                                <WatchListButton
                                    item={item}
                                    showWatchlistButton={config.itemPage?.showWatchlistButton}
                                />
                                <PlayStateButton itemId={item.Id || ''} userId={getUserId() || ''} />
                                {config.seerrUrl && item.ProviderIds?.Tmdb && (
                                    <SeerrItemButton tmdbId={item.ProviderIds.Tmdb} mediaType="tv" />
                                )}
                                <ItemAdminButton item={item} />
                            </div>
                        </div>
                    </div>

                    <div className="flex w-fit shrink-0 items-end justify-end">
                        <RatingBadge rating={item.OfficialRating} />
                    </div>
                </div>
            </div>

            <Overview text={item.Overview || ''} />
            
            <div className="pb-5 mx-auto w-full flex flex-col gap-5">
                <div className="w-full gap-8 border-t border-black/10 pt-6 dark:border-white/10">
                    <ItemMetadataBadges item={item} />
                </div>
            </div>
            
            <div className="pb-12 mx-auto w-full flex flex-col gap-12">
                {filterUpcomingEpisodes && filterUpcomingEpisodes.length > 0 && (
                    <div className="flex flex-col gap-4">
                        <h3 className="text-3xl font-bold">{t('upcoming_episodes')}</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
                            {filterUpcomingEpisodes.map((episode) => (
                                <UpcomingEpisodeComponent
                                    key={episode.Id}
                                    episode={episode}
                                    t={t}
                                />
                            ))}
                        </div>
                    </div>
                )}

                <div className="flex flex-col gap-4">
                    {showSeasonsView ? (
                        <SeasonsDisplay
                            seriesId={item.Id || null}
                            title={<h3 className="text-3xl font-bold">{t('seasons')}</h3>}
                        />
                    ) : (
                        <EpisodesDisplay
                            seasonId={firstSeasonId || ''}
                            itemId=""
                            title={
                                <div className="flex flex-wrap items-center gap-4">
                                    <h3 className="text-3xl font-bold">{t('episodes')}</h3>
                                    {seasons && seasons.length > 1 && (
                                        <Select
                                            value={effectiveSelectedSeason || ''}
                                            onValueChange={(value) =>
                                                setSelectedSeason(value || null)
                                            }
                                            disabled={isLoading || !seasons || seasons.length === 0}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder={t('select_season')} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {seasons?.map((season) => (
                                                    <SelectItem
                                                        key={season.Id}
                                                        value={season.Id || ''}
                                                    >
                                                        {season.Name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}
                                </div>
                            }
                            episodes={activeSeasonEpisodes}
                            episodesLoading={activeSeasonEpisodesLoading}
                            episodesError={activeSeasonEpisodesError}
                            episodeDisplay={config.itemPage?.episodeDisplay || 'row'}
                        />
                    )}
                    {error && (
                        <p className="text-destructive">
                            Error loading seasons: {(error as Error).message}
                        </p>
                    )}
                </div>

                <ExtrasRow
                    title={<h3 className="text-3xl font-bold">{t('extras')}</h3>}
                    item={item}
                />
                <PeopleRow
                    title={<h3 className="text-3xl font-bold">{t('cast_and_crew')}</h3>}
                    people={item.People || []}
                    loading={isLoading}
                />
                <CollectionRows itemId={item.Id || ''} config={config} />
                <MoreLikeThisRow
                    title={<h3 className="text-3xl font-bold">{t('more_like_this')}</h3>}
                    itemId={item.Id || ''}
                />
                {config.seerrUrl && item.ProviderIds?.Tmdb && (
                    <SeerRecommendationsRow
                        title={<h3 className="text-3xl font-bold">{t('recommendations')}</h3>}
                        tmdbId={item.ProviderIds.Tmdb}
                        mediaType="tv"
                    />
                )}
            </div>
        </BaseMediaPage>
    );
};

export default SeriesPage;
