import { getApi } from '../api/getApi';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getShowApi } from '@jellyfin/sdk/lib/utils/api/show-api';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import { getRetryConfig } from '../utils/authErrorHandler';

export function useEpisodes(seriesId: string | null, seasonId?: string | null) {
    const queryClient = useQueryClient();

    return useQuery<BaseItemDto[]>({
        queryKey: ['episodes', seriesId, seasonId],
        queryFn: async (): Promise<BaseItemDto[]> => {
            const api = getApi();
            const tvShowsApi = getShowApi(api);
            const response = await tvShowsApi.getEpisodes({
                seriesId: seriesId!,
                seasonId: seasonId ?? undefined,
                fields: ['Overview', 'MediaSources'],
                enableUserData: true,
            });
            const items = response.data.Items || [];

            for (const episode of items) {
                if (episode.Id) {
                    queryClient.setQueryData(['userLibraryItem', episode.Id], episode);
                }
            }

            return items;
        },
        enabled: !!seriesId && !!seasonId,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        ...getRetryConfig(),
    });
}
