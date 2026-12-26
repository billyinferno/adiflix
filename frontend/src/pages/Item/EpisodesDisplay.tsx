import SectionScroller from '@/components/SectionScroller';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { EpisodeDisplay } from '@pelagica/core';
import { getPrimaryImageUrl, getThumbUrl } from '@pelagica/core';
import { ticksToReadableTime } from '@pelagica/core';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import { ImageOff, Play, Star } from 'lucide-react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { buildPlayerUrl } from '@/utils/playerUrl';
import GeneralItemContextMenu from '../../components/GeneraItemContextMenu';
import WatchedStateBadge from '@/components/WatchedStateBadge';

const EpisodeComponent = memo(
    ({
        episode,
        navigate,
        className,
        backUrl,
        border,
    }: {
        episode: BaseItemDto;
        navigate: ReturnType<typeof useNavigate>;
        className?: string;
        backUrl: string;
        border?: boolean;
    }) => {
        const { t } = useTranslation('item');
        const [imageError, setImageError] = useState(false);

        const watched = episode.UserData?.PlaybackPositionTicks ?? 0;
        const runtime = episode.RunTimeTicks ?? 0;
        const progress =
            episode.UserData?.Played && watched <= 0
                ? 100
                : runtime > 0
                  ? (watched / runtime) * 100
                  : 0;
        const playState = episode.UserData?.Played ? true : false;
        const progressVariant = () => {
            if (playState) {
                if (watched === 0) {
                    return 'bg-mywatch';
                } else {
                    return 'bg-adiflix';
                }
            } else {
                return 'bg-adiflix';
            }
        };

        return (
            <GeneralItemContextMenu item={episode} playLink={buildPlayerUrl(episode.Id!, backUrl)}>
                <Link to={`/item/${episode.Id}`} key={episode.Id} className={'group ' + className}>
                    <div className={"relative w-full aspect-video rounded-md overflow-hidden " + (border ? "border-2 border-adiflix" : '')}>
                        {imageError ? (
                            <div className="w-full h-full bg-muted flex items-center justify-center rounded-md">
                                <ImageOff className="w-12 h-12 text-muted-foreground" />
                            </div>
                        ) : (
                            <div className="relative w-full h-full">
                                <img
                                    src={
                                        episode.SeriesId
                                            ? getPrimaryImageUrl(
                                                  episode.Id!,
                                                  {
                                                      width: 351,
                                                  },
                                                  episode.ImageTags?.Primary
                                              )
                                            : getThumbUrl(
                                                  episode.Id!,
                                                  {
                                                      width: 351,
                                                  },
                                                  episode.ImageTags?.Thumb
                                              )
                                    }
                                    alt={episode.Name || t('no_title')}
                                    className="w-full h-full object-cover rounded-md group-hover:opacity-75 group-hover:scale-105 transition-opacity transition-transform duration-300 ease-out will-change-transform"
                                    onError={() => setImageError(true)}
                                />
                                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <div
                                        className="bg-adiflix rounded-full p-4 cursor-pointer hover:bg-adiflix/75"
                                        role="button"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            navigate(buildPlayerUrl(episode.Id!, backUrl));
                                        }}
                                    >
                                        <Play className="w-6 h-6 text-white fill-white" />
                                    </div>
                                </div>
                                <div className="absolute top-1 left-10">
                                    <WatchedStateBadge item={episode} show={true} />
                                </div>
                                {episode.RunTimeTicks && (
                                    <Badge className="absolute top-2 right-2 bg-black/70 text-white">
                                        {ticksToReadableTime(episode.RunTimeTicks)}
                                    </Badge>
                                )}
                                <div className="flex absolute bottom-2 left-2 gap-1">
                                    {episode.IndexNumber !== undefined && (
                                        <Badge className="bg-black/70 text-white">
                                            S{String(episode.ParentIndexNumber).padStart(2, '0')} E{String(episode.IndexNumber).padStart(2, '0')}
                                        </Badge>
                                    )}
                                    {episode.CommunityRating !== undefined && (
                                        <Badge className="bg-black/70 text-white">
                                            <Star fill="var(--color-mystar)" color="var(--color-mystar)" size={14} />
                                            {episode.CommunityRating?.toFixed(1)}
                                        </Badge>
                                    )}
                                    {episode.PremiereDate && (
                                        <Badge className="bg-black/70 text-white">
                                            {new Date(episode.PremiereDate).toLocaleDateString(undefined, {
                                                year: 'numeric',
                                                month: 'long',
                                                day: 'numeric',
                                            })}
                                        </Badge>
                                    )}
                                </div>
                                <div className="absolute inset-0 rounded-md pointer-events-none poster-card-outline z-20" />
                            </div>
                        )}
                        {progress > 0 && (
                            <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-700">
                                <div
                                    style={{ width: `${progress}%` }}
                                    className={`h-full ${progressVariant()} transition-width`}
                                />
                            </div>
                        )}
                    </div>
                    <p className="mt-2 text-md line-clamp-1 text-ellipsis break-all">
                        {episode.Name || t('no_title')}
                    </p>
                    {episode.Overview !== undefined && episode.Overview !== "" && (
                        <p className="mt-1 text-sm line-clamp-2 text-ellipsis text-muted-foreground">
                            {episode.Overview}
                        </p>
                    )}
                </Link>
            </GeneralItemContextMenu>
        );
    }
);

EpisodeComponent.displayName = 'EpisodeComponent';

const EpisodesGrid = memo(
    ({
        itemId,
        title,
        episodes,
    }: {
        itemId: string | null;
        title?: React.ReactNode;
        episodes?: BaseItemDto[];
    }) => {
        const navigate = useNavigate();
        const location = useLocation();

        return (
            <div className="flex flex-col gap-4">
                {title}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
                    {episodes?.map((item) => (
                        <EpisodeComponent
                            key={item.Id}
                            episode={item}
                            navigate={navigate}
                            backUrl={location.pathname + location.search}
                            border={item.Id === itemId}
                        />
                    ))}
                </div>
            </div>
        );
    }
);

EpisodesGrid.displayName = 'EpisodesGrid';

const EpisodesRow = memo(
    ({
        itemId,
        title,
        episodes,
    }: {
        itemId: string | null;
        title?: React.ReactNode;
        episodes?: BaseItemDto[];
    }) => {
        const navigate = useNavigate();
        const location = useLocation();

        return (
            <SectionScroller
                title={title}
                items={
                    episodes?.map((item) => (
                        <EpisodeComponent
                            key={item.Id}
                            episode={item}
                            navigate={navigate}
                            backUrl={location.pathname + location.search}
                            className="w-min min-w-48 lg:min-w-64 2xl:min-w-80"
                            border={item.Id === itemId}
                        />
                    )) || []
                }
            />
        );
    }
);

EpisodesRow.displayName = 'EpisodesRow';

const EpisodesDisplay = ({
    seasonId,
    itemId,
    title,
    episodes,
    episodesLoading,
    episodesError,
    episodeDisplay,
}: {
    seasonId: string;
    itemId: string;
    title?: React.ReactNode;
    episodes?: BaseItemDto[];
    episodesLoading?: boolean;
    episodesError?: Error | null;
    episodeDisplay: EpisodeDisplay;
}) => {
    if (episodesError) {
        return <p>Error loading episodes: {(episodesError as Error).message}</p>;
    }

    if (episodesLoading) {
        if (episodeDisplay === 'grid') {
            return (
                <div className="flex flex-col gap-4">
                    {title}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl2:grid-cols-5 gap-4">
                        {Array.from({ length: 12 }, (_, i) => (
                            <div key={i} className="group animate-pulse">
                                <Skeleton className="w-full aspect-video rounded-md" />
                                <Skeleton className="mt-2 h-4 w-3/4 rounded-md" />
                            </div>
                        ))}
                    </div>
                </div>
            );
        }
        else {
            return (
                <SectionScroller
                    title={title}
                    items={Array.from({ length: 10 }, (_, i) => (
                        <div
                            key={i}
                            className="group min-w-48 lg:min-w-64 2xl:min-w-80 animate-pulse"
                        >
                            <Skeleton className="w-full aspect-video rounded-md" />
                            <Skeleton className="mt-2 h-4 w-3/4 rounded-md" />
                        </div>
                    ))}
                />
            );
        }
    }
    else {
        const filteredEpisodes = episodes?.filter((episode) => episode.SeasonId === seasonId);
        if (episodeDisplay === 'grid')
            return (
                <EpisodesGrid
                    itemId={itemId}
                    title={title}
                    episodes={filteredEpisodes}
                />
            );
        else
            return (
                <EpisodesRow
                    itemId={itemId}
                    title={title}
                    episodes={filteredEpisodes}
                />
            );
    }
};

export default EpisodesDisplay;
