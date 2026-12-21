import { getApi } from '../api/getApi';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getSessionApi } from '@jellyfin/sdk/lib/utils/api/session-api';
import { useCurrentSessionId } from './useCurrentSessionId';
import { invalidatePlayStateQueries } from './playState/invalidatePlayStateQueries';
import { getUserDataApi } from '@jellyfin/sdk/lib/utils/api/user-data-api';

interface StopPlayback {
    itemId: string;
    positionTicks: number;
    markCompleted?: boolean;
    userId?: string;
}

export function usePlaybackStop() {
    const { data: sessionId } = useCurrentSessionId();
    const queryClient = useQueryClient();

    const { mutate: stopPlayback, isPending } = useMutation({
        mutationFn: async ({ itemId, positionTicks, markCompleted, userId }: StopPlayback) => {
            if (!itemId) throw new Error('Item ID is required');
            if (!sessionId) {
                console.warn('usePlaybackStop: Skipping reportPlaybackStopped because sessionId is unavailable.');
                return itemId;
            }

            const api = getApi();
            const sessionApi = getSessionApi(api);

            await sessionApi.reportPlaybackStopped({
                playbackStopInfo: {
                    ItemId: itemId,
                    SessionId: sessionId,
                    PositionTicks: positionTicks,
                },
            });

            if (markCompleted && userId) {
                try {
                    const userDataApi = getUserDataApi(api);
                    await userDataApi.markPlayedItem({
                        userId,
                        itemId,
                        datePlayed: new Date().toISOString(),
                    });
                    invalidatePlayStateQueries(queryClient, itemId, userId);
                } catch (error) {
                    console.error('Failed to mark item as played after stop:', error);
                }
            }

            // console.log(
            //     `Stopped playback for item ${itemId} at position ${positionTicks} in session ${sessionId}`
            // );

            return itemId;
        },
        meta: {
            silentFail: true,
        },
    });

    return { stopPlayback, isStopping: isPending };
}
