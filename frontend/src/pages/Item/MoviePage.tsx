import type { BaseItemDto, UserConfiguration } from '@jellyfin/sdk/lib/generated-client/models';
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
import { useStreamTrackSelection } from '@/utils/mediaStreamSummary';
import MediaStreamsCard from '@/components/MediaStreamCard';
import RatingBadge from '@/components/RatingBadge';

interface MoviePageProps {
    item: BaseItemDto;
    config: AppConfig;
    userConfiguration: UserConfiguration | undefined;
}

const MoviePage = ({ item, config, userConfiguration }: MoviePageProps) => {
    const { t } = useTranslation('item');
    const [failedLogo, setFailedLogo] = useState(false);

    const {
        selectedAudioIndex,
        setSelectedAudioIndex,
        selectedSubtitleIndex,
        setSelectedSubtitleIndex,
    } = useStreamTrackSelection(item, userConfiguration);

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
            <div className="pt-24 sm:pt-32 mx-auto w-full flex">
                <div className="flex-1 flex flex-col gap-5 w-full text-left justify-between w-[80%]">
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

                    {/* Badges */}
                    <DetailBadges item={item} appConfig={config} />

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
                </div>
                <div className="flex flex-col justify-end items-end w-[20%] h-full">
                    <RatingBadge rating={item.OfficialRating} />
                </div>
            </div>
            <div className="pb-5 mx-auto w-full flex flex-col gap-5">
                <Overview text={item.Overview || ''} />
                <div className="grid w-full grid-cols-1 gap-8 border-t border-black/10 pt-6 dark:border-white/10 lg:grid-cols-2 lg:items-start">
                    <ItemMetadataBadges item={item} />
                    <MediaStreamsCard
                        item={item}
                        selectedAudioIndex={selectedAudioIndex}
                        selectedSubtitleIndex={selectedSubtitleIndex}
                        onAudioChange={setSelectedAudioIndex}
                        onSubtitleChange={setSelectedSubtitleIndex}
                    />
                </div>
            </div>
            <div className="pb-12 mx-auto w-full flex flex-col gap-12">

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
