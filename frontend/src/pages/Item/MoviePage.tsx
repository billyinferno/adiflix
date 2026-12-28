import type { BaseItemDto, UserConfiguration } from '@jellyfin/sdk/lib/generated-client/models';
import BaseMediaPage from './BaseMediaPage';
import {
    getDownloadurl,
    getLogoUrl
} from '@pelagica/core';
import PeopleRow from './PeopleRow';
import ExtrasRow from './ExtrasRow';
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
import { useMemo, useState } from 'react';
import { TrailerButton } from '../../components/TrailerButton';
import ItemDownloadButton from '../../components/ItemDownloadButton';
import SourcePickerButton from '@/components/SourcePickerButton';
import ItemMetadataBadges from './ItemMetadataBadges';
import Overview from './Overview';
import { useStreamTrackSelection } from '@/utils/mediaStreamSummary';
import MediaStreamsCard from '@/components/MediaStreamCard';
import RatingBadge from '@/components/RatingBadge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Download, EllipsisVertical, Info } from 'lucide-react';
import { getBestMediaSource } from '@/utils/getBestMediaSource';

interface MoviePageProps {
    item: BaseItemDto;
    config: AppConfig;
    userConfiguration: UserConfiguration | undefined;
}

const MoviePage = ({ item, config, userConfiguration }: MoviePageProps) => {
    const { t } = useTranslation('item');
    const [failedLogo, setFailedLogo] = useState(false);
    const defaultMediaSource = useMemo(
        () => getBestMediaSource(item.MediaSources),
        [item.MediaSources]
    );
    const gotLogo = item.ImageTags!["Logo"] !== undefined ? true : false;

    const [manualSourceId, setManualSourceId] = useState<string | null>(null);

    const selectedMediaSource = useMemo(() => {
        const sources = item.MediaSources;
        if (!sources?.length) return undefined;

        if (manualSourceId) {
            return sources.find((s) => s.Id === manualSourceId) ?? defaultMediaSource;
        }

        return defaultMediaSource;
    }, [item.MediaSources, manualSourceId, defaultMediaSource]);

    const {
        video,
        audioTracks,
        subtitleTracks,
        selectedAudioIndex,
        setSelectedAudioIndex,
        selectedSubtitleIndex,
        setSelectedSubtitleIndex,
    } = useStreamTrackSelection(item, userConfiguration, selectedMediaSource);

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
                            <div className="w-full sm:w-fit [&>button]:w-full sm:[&>button]:w-auto [&>a]:w-full sm:[&>a]:w-auto">
                                <SourcePickerButton
                                    key={item.Id}
                                    className="w-full sm:w-fit"
                                    itemId={item.Id || ''}
                                    mediaSources={item.MediaSources}
                                    selectedSourceId={selectedMediaSource?.Id ?? undefined}
                                    isCurrentlyPlaying={Boolean(isCurrentlyPlaying)}
                                    playLabel={t('play')}
                                    resumeLabel={t('resume')}
                                    onSourceChange={(source) => {
                                        setManualSourceId(source?.Id ?? null)
                                    }}
                                />
                            </div>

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
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant={'outline'} size={'icon'}>
                                                <EllipsisVertical />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align={'end'}>
                                            <DropdownMenuItem
                                                onClick={() => {
                                                    const link = document.createElement('a');
                                                    link.href = getDownloadurl(item.Id || '');
                                                    document.body.appendChild(link); // Required for Firefox
                                                    link.click();
                                                    document.body.removeChild(link);
                                                }}
                                            >
                                                <Download />
                                                {t('download')}
                                            </DropdownMenuItem>
                                            <MediaInfoDialog
                                                streams={item.MediaStreams || []}
                                                path={item.Path}
                                                trigger={
                                                    <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                                        <Info /> {t('mediaInfo')}
                                                    </DropdownMenuItem>
                                                }
                                            />
                                        </DropdownMenuContent>
                                    </DropdownMenu>

                                    {config.seerrUrl && item.ProviderIds?.Tmdb && (
                                        <SeerrItemButton tmdbId={item.ProviderIds.Tmdb} mediaType="movie" />
                                    )}
                                    <ItemAdminButton item={item} showSubtitlesButton={true} />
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

                            {/* Lower stack anchored toward the bottom */}
                            <div className="flex flex-col gap-3">
                                <DetailBadges item={item} appConfig={config} />
                                <div className="flex flex-wrap gap-2.5 items-center mt-2">
                                    <SourcePickerButton
                                        key={item.Id}
                                        itemId={item.Id || ''}
                                        mediaSources={item.MediaSources}
                                        selectedSourceId={selectedMediaSource?.Id ?? undefined}
                                        isCurrentlyPlaying={Boolean(isCurrentlyPlaying)}
                                        playLabel={t('play')}
                                        resumeLabel={t('resume')}
                                        onSourceChange={(source) => {
                                            setManualSourceId(source?.Id ?? null)
                                        }}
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
                        </div>

                        <div className="flex w-fit shrink-0 items-end justify-end">
                            <RatingBadge rating={item.OfficialRating} />
                        </div>
                    </div>
            </div>
            <div className="pb-5 mx-auto w-full flex flex-col gap-5">
                <Overview text={item.Overview || ''} />
                <div className="grid w-full grid-cols-1 gap-8 border-t border-black/10 pt-6 dark:border-white/10 lg:grid-cols-2 lg:items-start">
                    <ItemMetadataBadges item={item} />
                    <MediaStreamsCard
                        video={video}
                        audioTracks={audioTracks}
                        subtitleTracks={subtitleTracks}
                        selectedAudioIndex={selectedAudioIndex}
                        selectedSubtitleIndex={selectedSubtitleIndex}
                        onAudioChange={setSelectedAudioIndex}
                        onSubtitleChange={setSelectedSubtitleIndex}
                    />
                </div>
            </div>
            <div className="pb-12 mx-auto w-full flex flex-col gap-12">
                <ExtrasRow
                    title={<h3 className="text-3xl font-bold">{t('extras')}</h3>}
                    item={item}
                />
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
