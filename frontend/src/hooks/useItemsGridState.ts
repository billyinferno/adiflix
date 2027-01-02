import type { ItemFilter, ItemSortBy, SortOrder } from '@jellyfin/sdk/lib/generated-client/models';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { ItemsQueryParams, ItemsQueryResult } from '@pelagica/core';

export type { ItemsQueryParams, ItemsQueryResult };

const ITEM_ROWS = 5;
const DEFAULT_SORT_BY: ItemSortBy = 'Name';
const DEFAULT_SORT_ORDER: SortOrder = 'Ascending';
const DEFAULT_FILTERS = 'undefined';

function getColumnCount(width: number): number {
    if (width >= 1536) return 9; // 2xl
    if (width >= 1280) return 7; // xl
    if (width >= 1024) return 5; // lg
    if (width >= 768) return 4; // md
    if (width >= 640) return 3; // sm
    return 2;
}

export interface ItemsGridState {
    params: ItemsQueryParams;
    page: number;
    sortBy: ItemSortBy;
    sortOrder: SortOrder;
    filters: string;
    startsWith: string;
    pageSize: number;
    setPage: (page: number) => void;
    setSortBy: (sortBy: ItemSortBy) => void;
    setSortOrder: (sortOrder: SortOrder) => void;
    setFilters: (filters: ItemFilter) => void;
    setStartsWith: (startsWith: string) => void;
}

export function useItemsGridState(defaults?: {
    sortBy?: ItemSortBy;
    sortOrder?: SortOrder;
    filters?: ItemFilter;
    startsWith?: string;
}): ItemsGridState {
    const [searchParams, setSearchParams] = useSearchParams();
    const pageParam = parseInt(searchParams.get('page') ?? '0', 10);
    const sortByParam =
        (searchParams.get('sortBy') as ItemSortBy) || defaults?.sortBy || DEFAULT_SORT_BY;
    const sortOrderParam =
        (searchParams.get('sortOrder') as SortOrder) || defaults?.sortOrder || DEFAULT_SORT_ORDER;
    const filtersParam = searchParams.get('filters') as ItemFilter || 'undefined';
    const startsWithParam = searchParams.get('startsWith') || defaults?.startsWith || '';
    const [page, setPageState] = useState<number>(Number.isNaN(pageParam) ? 0 : pageParam);
    const [sortBy, setSortByState] = useState<ItemSortBy>(sortByParam);
    const [sortOrder, setSortOrderState] = useState<SortOrder>(sortOrderParam);
    const [filters, setFiltersState] = useState<ItemFilter>(filtersParam);
    const [startsWith, setStartsWith] = useState<string>(startsWithParam);
    const [pageSize, setPageSize] = useState(
        () => getColumnCount(typeof window !== 'undefined' ? window.innerWidth : 640) * ITEM_ROWS
    );

    const updateSearchParams = (
        nextPage: number,
        nextSortBy = sortBy,
        nextSortOrder = sortOrder,
        nextFilters = filters,
        nextStartsWith = startsWith,
    ) => {
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set('page', String(nextPage));
            if (nextSortBy === undefined || nextSortBy === DEFAULT_SORT_BY) {
                next.delete('sortBy');
            } else {
                next.set('sortBy', nextSortBy);
            }
            if (nextSortOrder === undefined || nextSortOrder === DEFAULT_SORT_ORDER) {
                next.delete('sortOrder');
            } else {
                next.set('sortOrder', nextSortOrder);
            }
            if (nextFilters === undefined || nextFilters as string === DEFAULT_FILTERS) {
                next.delete('filters');
            } else {
                next.set('filters', nextFilters);
            }
            if (nextStartsWith === null || nextStartsWith === undefined || nextStartsWith === '') {
                next.delete('startsWith');
            } else {
                next.set('startsWith', nextStartsWith);
            }
            return next;
        });
    };

    useEffect(() => {
        const handleResize = () => {
            const newPageSize = getColumnCount(window.innerWidth) * ITEM_ROWS;
            setPageSize((prevPageSize) => {
                if (prevPageSize === newPageSize) return prevPageSize;
                setPageState(0);
                updateSearchParams(0);
                return newPageSize;
            });
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return {
        params: {
            sortBy: [sortBy],
            sortOrder: [sortOrder],
            filters: [filters],
            startsWith: startsWith,
            limit: pageSize,
            startIndex: page * pageSize,
        },
        page,
        sortBy,
        sortOrder,
        filters,
        startsWith,
        pageSize,
        setPage: (newPage) => {
            setPageState(newPage);
            updateSearchParams(newPage, sortBy, sortOrder, filters, startsWith);
        },
        setSortBy: (newSortBy) => {
            setSortByState(newSortBy);
            setPageState(0);
            updateSearchParams(0, newSortBy, sortOrder, filters, startsWith);
        },
        setSortOrder: (newSortOrder) => {
            setSortOrderState(newSortOrder);
            setPageState(0);
            updateSearchParams(0, sortBy, newSortOrder, filters, startsWith);
        },
        setFilters: (newFilters) => {
            setFiltersState(newFilters);
            setPageState(0);
            updateSearchParams(0, sortBy, sortOrder, newFilters, startsWith);
        },
        setStartsWith: (newStartsWith) => {
            setStartsWith(newStartsWith);
            setPageState(0);
            updateSearchParams(0, sortBy, sortOrder, filters, newStartsWith);
        }
    };
}
