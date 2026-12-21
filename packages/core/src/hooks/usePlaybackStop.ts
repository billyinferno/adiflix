import { getApi } from '../api/getApi';
import { useMutation } from '@tanstack/react-query';
import { getSessionApi } from '@jellyfin/sdk/lib/utils/api/session-api';
import { useCurrentSessionId } from './useCurrentSessionId';

interface StopPlayback {
    itemId: string;
    positionTicks: number;
    playSessionId?: string;
}

export function usePlaybackStop() {
    const { data: sessionId } = useCurrentSessionId();

    const { mutate: stopPlayback, isPending } = useMutation({
        mutationFn: async ({ itemId, playSessionId, positionTicks }: StopPlayback) => {
            if (!itemId) throw new Error('Item ID is required');
            if (!sessionId) return;

            const api = getApi();
            const sessionApi = getSessionApi(api);

            await sessionApi.reportPlaybackStopped({
                playbackStopInfo: {
                    ItemId: itemId,
                    SessionId: sessionId,
                    PlaySessionId: playSessionId,
                    PositionTicks: positionTicks,
                },
            });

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
