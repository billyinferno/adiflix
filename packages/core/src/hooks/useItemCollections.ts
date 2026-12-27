import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import { getApi } from '../api/getApi';
import { getUserId } from '../utils/localstorageCredentials';
import { getRetryConfig } from '../utils/authErrorHandler';
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';

export function useItemCollections(itemId: string | null | undefined, enabled: boolean = true) {
    const queryClient = useQueryClient();

    return useQuery<BaseItemDto[]>({
        queryKey: ['itemCollections', itemId],
        queryFn: async (): Promise<BaseItemDto[]> => {
            const response = await getLibraryApi(getApi()).getItemCollections(
                { itemId: itemId!, userId: getUserId() || undefined },
                // Older servers don't have this endpoint; treat 404 as "no collections"
                { validateStatus: (status) => status === 200 || status === 404 }
            );

            let items;
            if (response.status !== 404) {
                items = response.data.Items || [];
            }

            for (const collection of (items || [])) {
                if (collection.Id) {
                    queryClient.setQueryData(['userLibraryItem', itemId], collection);
                }
            }

            return items ?? [];
        },
        enabled: !!itemId && enabled,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        ...getRetryConfig(),
    });
}
