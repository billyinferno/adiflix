import { getApi } from '../api/getApi';
import { useQuery } from '@tanstack/react-query';
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';
import type {
    BaseItemDto,
    BaseItemKind,
    ItemFilter,
    ItemSortBy,
    SortOrder,
} from '@jellyfin/sdk/lib/generated-client/models';
import { getRetryConfig } from '../utils/authErrorHandler';
import { getUserId } from '../utils/localstorageCredentials';

export type UseLibraryItemsOptions = {
    limit?: number;
    startIndex?: number;
    sortBy?: ItemSortBy[];
    sortOrder?: SortOrder;
    includeItemTypes?: BaseItemKind[];
    recursive?: boolean;
    filters?: ItemFilter[];
    startsWith?:  string;
};

export interface LibraryItemsResponse {
    items: Array<BaseItemDto>;
    totalCount: number;
}

export function useLibraryItems(
    libraryId?: string | null,
    options?: UseLibraryItemsOptions
): ReturnType<typeof useQuery<LibraryItemsResponse>> {
    return useQuery<LibraryItemsResponse>({
        queryKey: [
            'libraryItems',
            libraryId,
            options?.startIndex,
            options?.limit,
            options?.sortBy,
            options?.sortOrder,
            options?.includeItemTypes,
            options?.recursive,
            options?.filters,
            options?.startsWith,
        ],
        queryFn: async (): Promise<LibraryItemsResponse> => {
            const api = getApi();
            const itemsApi = getLibraryApi(api);
            const startsWithLetter =
                (
                    (options?.startsWith !== undefined) ?
                        (
                            (options?.startsWith === "#") ?
                                undefined
                            :
                                options?.startsWith
                        ) 
                    :
                        undefined
                );
            const nameLessLetter =
                (
                    (options?.startsWith !== undefined) ?
                        (
                            (options?.startsWith === "#") ?
                                "A"
                            :
                                undefined
                        ) 
                    :
                        undefined
                );
            
            const response = await itemsApi.getItems({
                parentId: libraryId!,
                sortBy: options?.sortBy || ['SortName'],
                sortOrder: options?.sortOrder ? [options.sortOrder] : ['Ascending'],
                limit: options?.limit ?? 50,
                startIndex: options?.startIndex ?? 0,
                recursive: options?.recursive ?? true,
                includeItemTypes: options?.includeItemTypes,
                locationTypes: ['FileSystem'],
                fields: ['PrimaryImageAspectRatio'],
                userId: getUserId() || undefined,
                filters: options?.filters ?? [],
                nameStartsWith: startsWithLetter,
                nameLessThan: nameLessLetter,
            });
            return {
                items: response.data.Items || [],
                totalCount: response.data.TotalRecordCount || 0,
            };
        },
        enabled: !!libraryId,
        ...getRetryConfig(),
    });
}
