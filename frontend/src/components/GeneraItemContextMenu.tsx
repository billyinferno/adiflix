import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import { useState, type ReactNode } from 'react';
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuTrigger,
} from './ui/context-menu';
import { useAdminItemDialogs } from '../context/AdminItemDialogsContext';
import {
    getUserId,
    useCurrentUser,
    useItemPlayState,
    useMarkItemPlayed,
    useMarkItemUnplayed,
} from '@pelagica/core';
import { useTranslation } from 'react-i18next';
import {
    Bookmark,
    Circle,
    CircleCheck,
    Download,
    Heart,
    Image,
    PencilLine,
    Play,
    RotateCcw,
    ScanSearch,
    Trash2,
} from 'lucide-react';
import { useFavorite } from '@pelagica/core';
import { useConfig } from '@pelagica/core';
import { Link } from 'react-router';
import { useLike } from '@pelagica/core';
import { WATCHLISTABLE_ITEM_TYPES } from '../utils/watchlistableItems';
import { DOWNLOADABLE_ITEM_TYPES } from '../utils/downloadableItems';
import { PLAY_STATE_ITEM_TYPES } from '../utils/playStateItems';
import { getDownloadurl } from '@pelagica/core';
import { isIdentifiable } from '../utils/identifiableTypes';

interface GeneralItemContextMenuProps {
    item: BaseItemDto;
    playLink?: string;
    children: ReactNode;
}

const GeneralItemContextMenu = ({
    item,
    playLink,
    children,
}: GeneralItemContextMenuProps) => {
    const { t } = useTranslation('item');
    const { config } = useConfig();
    const { data: currentUser } = useCurrentUser();
    const { openDialog } = useAdminItemDialogs();

    const [contextMenuOpen, setContextMenuOpen] = useState(false);
    const showFavoriteToggle = Boolean(item.Type && config?.itemPage?.favoriteButton?.includes(item.Type));
    
    const {
        isFavorite: queriedFavorite,
        toggleFavorite,
        isLoading: isFavoriteLoading,
    } = useFavorite(contextMenuOpen && showFavoriteToggle ? item.Id : undefined);
    
    const isFavorite = contextMenuOpen
        ? queriedFavorite
        : Boolean(item.UserData?.IsFavorite);

    const showWatchlistToggle = Boolean(
        item.Type &&
            WATCHLISTABLE_ITEM_TYPES.includes(item.Type) &&
            config?.itemPage?.showWatchlistButton
    );

    const {
        isLiked: queriedLiked,
        toggleLike,
        isLoading: isLikeLoading,
    } = useLike(contextMenuOpen && showWatchlistToggle ? item.Id : undefined);
    const isLiked = contextMenuOpen ? queriedLiked : Boolean(item.UserData?.Likes);

    const userId = getUserId() ?? undefined;
    const showPlayStateToggle =
        Boolean(item.Id && userId) &&
        Boolean(item.Type && PLAY_STATE_ITEM_TYPES.includes(item.Type));
    const { data: playState, isLoading: isPlayStateLoading } = useItemPlayState(
        contextMenuOpen && showPlayStateToggle ? item.Id : undefined,
        userId
    );
    const isPlayed = playState?.played ?? item.UserData?.Played ?? false;
    const markItemPlayed = useMarkItemPlayed();
    const markItemUnplayed = useMarkItemUnplayed();
    const isPlayStatePending =
        (contextMenuOpen && isPlayStateLoading) || markItemPlayed.isPending || markItemUnplayed.isPending;

    const togglePlayState = () => {
        if (!item.Id || !userId) return;
        if (isPlayed) {
            markItemUnplayed.mutate({ itemId: item.Id, userId });
        } else {
            markItemPlayed.mutate({ itemId: item.Id, userId });
        }
    };

    const showDownloadButton =
        item.Type &&
        DOWNLOADABLE_ITEM_TYPES.includes(item.Type) &&
        config?.itemPage?.showDownloadButton;

    const isAdmin = currentUser?.Policy?.IsAdministrator ?? false;
    const hasItemsAbove =
        Boolean(playLink) ||
        Boolean(showFavoriteToggle) ||
        Boolean(showWatchlistToggle) ||
        showPlayStateToggle ||
        Boolean(showDownloadButton);

    const hasAnyItems =
        hasItemsAbove || Boolean(isAdmin && item.Type && isIdentifiable(item.Type)) || isAdmin;

    if (!hasAnyItems) {
        return <>{children}</>;
    }

    return (
        <>
            <ContextMenu open={contextMenuOpen} onOpenChange={setContextMenuOpen}>
                <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
                <ContextMenuContent className="w-52">
                    {playLink && (
                        <ContextMenuItem asChild>
                            <Link to={playLink}>
                                <Play />
                                {t('play')}
                            </Link>
                        </ContextMenuItem>
                    )}
                    {showFavoriteToggle && (
                        <ContextMenuItem
                            onClick={() => toggleFavorite(!isFavorite)}
                            disabled={contextMenuOpen && isFavoriteLoading}
                        >
                            <Heart fill={isFavorite ? 'currentColor' : 'none'} />
                            {isFavorite ? t('unfavorite') : t('favorite')}
                        </ContextMenuItem>
                    )}
                    {showWatchlistToggle && (
                        <ContextMenuItem
                            onClick={() => toggleLike(!isLiked)}
                            disabled={contextMenuOpen && isLikeLoading}
                        >
                            <Bookmark fill={isLiked ? 'currentColor' : 'none'} />
                            {isLiked ? t('remove_from_watchlist') : t('add_to_watchlist')}
                        </ContextMenuItem>
                    )}
                    {showPlayStateToggle && (
                        <ContextMenuItem onClick={togglePlayState} disabled={isPlayStatePending}>
                            {isPlayed ? <Circle /> : <CircleCheck />}
                            {isPlayed ? t('mark_as_unplayed') : t('mark_as_played')}
                        </ContextMenuItem>
                    )}
                    {showDownloadButton && (
                        <ContextMenuItem asChild>
                            <a
                                href={getDownloadurl(item.Id || '')}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <Download />
                                {t('download')}
                            </a>
                        </ContextMenuItem>
                    )}
                    {isAdmin && (
                        <>
                            {hasItemsAbove && <ContextMenuSeparator />}
                            <ContextMenuItem onClick={() => openDialog(item, 'manageImages')}>
                                <Image />
                                {t('manage_images')}
                            </ContextMenuItem>
                            <ContextMenuItem onClick={() => openDialog(item, 'refreshMetadata')}>
                                <RotateCcw />
                                {t('refreshMetadata')}
                            </ContextMenuItem>
                            <ContextMenuItem onClick={() => openDialog(item, 'editMetadata')}>
                                <PencilLine />
                                {t('editMetadata')}
                            </ContextMenuItem>
                            {item.Type && isIdentifiable(item.Type) && (
                                <ContextMenuItem onClick={() => openDialog(item, 'identify')}>
                                    <ScanSearch />
                                    {t('identify')}
                                </ContextMenuItem>
                            )}
                            <ContextMenuItem onClick={() => openDialog(item, 'delete')}>
                                <Trash2 />
                                {t('deleteItem')}
                            </ContextMenuItem>
                        </>
                    )}
                </ContextMenuContent>
            </ContextMenu>
        </>
    );
};

export default GeneralItemContextMenu;
