import type { QueryClient } from '@tanstack/react-query';

export function invalidateItemImageQueries(queryClient: QueryClient, itemId: string) {
    void queryClient.invalidateQueries({
        queryKey: ['itemImages', itemId],
        refetchType: 'active',
    });
    void queryClient.invalidateQueries({
        predicate: (query) =>
            Array.isArray(query.queryKey) && query.queryKey.includes(itemId),
        refetchType: 'active',
    });
}