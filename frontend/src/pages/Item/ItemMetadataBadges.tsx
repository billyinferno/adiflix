import { type BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import { Link } from 'react-router';
import { getItemUrl } from '@/utils/itemUrl';
import { useTranslation } from 'react-i18next';
import { createElement, useState } from 'react';
import { Building2, Megaphone, PenTool, Tags } from 'lucide-react';
import ItemBadge from './ItemBadge';
import GenreIcon from '@/components/GenreIcon';
import { type TrackRowIcon } from '@/components/TrackSelectRow';

const LIMIT = 4;

const ShowMoreButton = ({
    rowKey,
    total,
    expanded,
    onToggle,
    t,
}: {
    rowKey: string;
    total: number;
    expanded: Record<string, boolean>;
    onToggle: (key: string) => void;
    t: (key: string) => string;
}) =>
    total > LIMIT ? (
        <button
            onClick={() => onToggle(rowKey)}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
        >
            {expanded[rowKey] ? t('show_less') : `+${total - LIMIT} ${t('more')}`}
        </button>
    ) : null;

const GenreBadge = ({ name }: { name: string | null | undefined }) => {
    return (
        <span className="inline-flex items-center px-1">
            {createElement(GenreIcon(name), { className: 'size-3.5 shrink-0' })}
        </span>
    );
};

const MetadataRowLabel = ({
    icon: Icon,
    label,
}: {
    icon: TrackRowIcon;
    label: string;
}) => (
    <div className="flex items-center gap-2 pt-0.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className="size-3.5 shrink-0 text-muted-foreground" />
        <span>{label}</span>
    </div>
);

interface ItemMetadataBadgesProps {
    item: BaseItemDto;
    className?: string;
}

const ItemMetadataBadges = ({ item, className = '' }: ItemMetadataBadgesProps) => {
    const { t } = useTranslation('item');
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const toggle = (key: string) => setExpanded((p) => ({ ...p, [key]: !p[key] }));

    const writers = item.People?.filter((p) => p.Type === 'Writer' && p.Name) ?? [];
    const directors = item.People?.filter((p) => p.Type === 'Director' && p.Name) ?? [];
    const genres = item.GenreItems?.filter((g) => g.Name) ?? [];
    const studios = item.Studios?.filter((s) => s.Name) ?? [];

    const visible = <T,>(key: string, arr: T[]) => (expanded[key] ? arr : arr.slice(0, LIMIT));

    const showMore = (rowKey: string, total: number) => (
        <ShowMoreButton rowKey={rowKey} total={total} expanded={expanded} onToggle={toggle} t={t} />
    );

    if (
        writers.length === 0 &&
        directors.length === 0 &&
        genres.length === 0 &&
        studios.length === 0
    ) {
        return null;
    }

    return (
        <div className={`grid w-full grid-cols-[auto_1fr] items-start gap-x-4 gap-y-4 ${className}`}>
            {genres.length > 0 && (
                <>
                    <MetadataRowLabel icon={Tags} label={t('genres')} />
                    <div className="flex flex-wrap gap-1.5">
                        {visible('genres', genres).map((genre) => (
                            <ItemBadge key={genre.Name} asChild>
                                <Link to={getItemUrl('Genre', genre.Id)}>
                                    <GenreBadge name={genre.Name} />
                                    {genre.Name}
                                </Link>
                            </ItemBadge>
                        ))}
                        {showMore('genres', genres.length)}
                    </div>
                </>
            )}

            {directors.length > 0 && (
                <>
                    <MetadataRowLabel icon={Megaphone} label={t('directors')} />
                    <div className="flex flex-wrap gap-1.5">
                        {visible('directors', directors).map((person) => (
                            <ItemBadge key={person.Name} asChild>
                                <Link to={getItemUrl('Person', person.Id)}>{person.Name}</Link>
                            </ItemBadge>
                        ))}
                        {showMore('directors', directors.length)}
                    </div>
                </>
            )}

            {writers.length > 0 && (
                <>
                    <MetadataRowLabel icon={PenTool} label={t('writers')} />
                    <div className="flex flex-wrap gap-1.5">
                        {visible('writers', writers).map((person) => (
                            <ItemBadge key={person.Name} asChild>
                                <Link to={getItemUrl('Person', person.Id)}>{person.Name}</Link>
                            </ItemBadge>
                        ))}
                        {showMore('writers', writers.length)}
                    </div>
                </>
            )}

            {studios.length > 0 && (
                <>
                    <MetadataRowLabel icon={Building2} label={t('studios')} />
                    <div className="flex flex-wrap gap-1.5">
                        {visible('studios', studios).map((studio) => (
                            <ItemBadge key={studio.Name} asChild>
                                {studio.Id ? (
                                    <Link to={`/studio/${studio.Id}`}>{studio.Name}</Link>
                                ) : (
                                    <span>{studio.Name}</span>
                                )}
                            </ItemBadge>
                        ))}
                        {showMore('studios', studios.length)}
                    </div>
                </>
            )}
        </div>
    );
};

export default ItemMetadataBadges;