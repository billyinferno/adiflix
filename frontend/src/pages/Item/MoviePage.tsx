import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import BaseMediaPage from './BaseMediaPage';
import {
    getLogoUrl
} from '@pelagica/core';
import PeopleRow from './PeopleRow';
import { useTranslation } from 'react-i18next';
import CollectionRows from './CollectionRows';
import MoreLikeThisRow from './MoreLikeThisRow';
import SeerRecommendationsRow from './SeerrRecommendationsRow';
import type { AppConfig } from '@pelagica/core';
import DetailBadges from './DetailBadges';
import MediaInfoDialog from '../../components/MediaInfoDialog';
import FavoriteButton from '../../components/FavoriteButton';
import WatchListButton from '../../components/WatchlistButton';
import PlayStateButton from '../../components/PlayStateButton';
import { getUserId } from '@pelagica/core';
import ItemAdminButton from '@/components/ItemAdminButton';
import SeerrItemButton from '@/components/SeerrItemButton';
import { useState } from 'react';
import { TrailerButton } from '../../components/TrailerButton';
import ItemDownloadButton from '../../components/ItemDownloadButton';
import SourcePickerButton from '@/components/SourcePickerButton';
import ItemMetadataBadges from './ItemMetadataBadges';
import Overview from './Overview';
import RatingBadge from '@/components/RatingBadge';

interface MoviePageProps {
    item: BaseItemDto;
    config: AppConfig;
}

const MoviePage = ({ item, config }: MoviePageProps) => {
    const { t } = useTranslation('item');
    const [failedLogo, setFailedLogo] = useState(false);

    const isCurrentlyPlaying =
        item.UserData?.PlaybackPositionTicks &&
        item.UserData.PlaybackPositionTicks > 0 &&
        item.RunTimeTicks &&
        item.UserData.PlaybackPositionTicks < item.RunTimeTicks;

    return (
        <BaseMediaPage
            itemId={item.Id || ''}
            name={item.Name || ''}
            showLogo={false}
            topPadding={false}
            hasLocalTrailers={
                (item.LocalTrailerCount ?? 0) > 0 && !!config.itemPage?.autoPlayTrailers
            }
        >
            <div className="pt-24 sm:pt-32 pb-12 mx-auto w-full flex flex-col gap-12">
                <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start relative z-10 w-full">
                    {/* Right Column (Details) */}
                    <div className="flex-1 flex flex-col gap-5 w-full text-left">
                        {/* Title Logo / Text */}
                        {!failedLogo && item.Id ? (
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

                        {/* Badges and Rating */}
                        <div className="flex flex-wrap gap-2.5 items-center mt-2 justify-between">
                            <DetailBadges item={item} appConfig={config} />
                            <RatingBadge rating={item.OfficialRating} />
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap gap-2.5 items-center mt-2">
                            <SourcePickerButton
                                itemId={item.Id || ''}
                                mediaSources={item.MediaSources}
                                isCurrentlyPlaying={Boolean(isCurrentlyPlaying)}
                                playLabel={t('play')}
                                resumeLabel={t('resume')}
                            />
                            <TrailerButton item={item} />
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
                            <ItemDownloadButton
                                item={item}
                                showDownloadButton={config.itemPage?.showDownloadButton}
                            />
                            <MediaInfoDialog streams={item.MediaStreams || []} path={item.Path} />
                            {config.seerrUrl && item.ProviderIds?.Tmdb && (
                                <SeerrItemButton tmdbId={item.ProviderIds.Tmdb} mediaType="movie" />
                            )}
                            <ItemAdminButton item={item} showSubtitlesButton={true} />
                        </div>

                        <Overview text={item.Overview || ''} />

                        <ItemMetadataBadges item={item} />
                    </div>
                </div>

                <PeopleRow
                    title={<h3 className="text-3xl font-bold">{t('cast_and_crew')}</h3>}
                    people={item.People || []}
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
                        mediaType="movie"
                    />
                )}
            </div>
        </BaseMediaPage>
    );
};

export default MoviePage;
