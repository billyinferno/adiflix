import { useCurrentUser } from '@pelagica/core';
import { useItemImages, useUpdateItemImageIndex, type ItemImage } from '@pelagica/core';
import { useDeleteItemImage } from '@pelagica/core';
import { useSearchRemoteImages } from '@pelagica/core';
import { useDownloadRemoteImage } from '@pelagica/core';
import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from './ui/dialog';
import { Button } from './ui/button';
import { ArrowLeft, Image, Loader2, PackageOpen, Search, Star, Trash2, Upload } from 'lucide-react';
import { BaseItemKind, type BaseItemDto, type ImageType } from '@jellyfin/sdk/lib/generated-client/models';
import { getItemImageUrl } from '@pelagica/core';
import { Card, CardContent } from './ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Switch } from './ui/switch';
import { Label } from './ui/label';
import { Skeleton } from './ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';
import { useTranslation } from 'react-i18next';
import { useUploadItemImage } from '@pelagica/core';
import FileDropInput from './FileDropInput';
import { getTmdbThumbnailUrl } from '../utils/tmdbThumbnails';
import { cn } from '@/lib/utils';

type ManageImagesPage = 'main' | 'upload' | 'find';

const mainImageTabs: ImageType[] = [
    'Primary',
    'Backdrop',
    'Logo',
    'Thumb',
    'Art',
    'Banner',
    'Disc',
];

const mainImagePreviewConfig: Partial<
    Record<
        ImageType,
        {
            frameClassName: string;
            imgClassName: string;
            cardSpanClassName?: string;
        }
    >
> = {
    Primary: {
        frameClassName: 'w-[181px] h-[272px] max-w-full',
        imgClassName: 'h-full w-full object-cover',
    },
    Backdrop: {
        frameClassName: 'w-full aspect-video max-w-[320px]',
        imgClassName: 'h-full w-full object-cover',
    },
    Thumb: {
        frameClassName: 'w-[247px] h-[139px] max-w-full',
        imgClassName: 'h-full w-full object-cover',
        cardSpanClassName: 'sm:col-span-2 lg:col-span-2',
    },
    Logo: {
        frameClassName: 'w-full h-[139px] px-4',
        imgClassName: 'max-h-full max-w-full object-contain',
    },
    Art: {
        frameClassName: 'w-[181px] h-[181px] max-w-full p-2',
        imgClassName: 'max-h-full max-w-full object-contain',
    },
    Banner: {
        frameClassName: 'w-full h-[100px] px-3',
        imgClassName: 'max-h-full max-w-full object-contain',
        cardSpanClassName: 'sm:col-span-2 lg:col-span-2',
    },
    Disc: {
        frameClassName: 'w-[181px] h-[181px] max-w-full p-2',
        imgClassName: 'h-full w-full rounded-full object-cover',
    },
};

const imageTypes: ImageType[] = [
    'Primary',
    'Backdrop',
    'Logo',
    'Thumb',
    'Banner',
    'Art',
    'Disc',
    'Box',
    'Screenshot',
];

const FIND_IMAGE_GRID_COLS: Record<number, string> = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-2 sm:grid-cols-3',
    4: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
};

const imageTypeColumns: Record<ImageType, number> = {
    Primary: 4,
    Backdrop: 3,
    Logo: 3,
    Thumb: 3,
    Banner: 3,
    Art: 3,
    Disc: 4,
    Box: 3,
    Screenshot: 3,
    BoxRear: 0,
    Menu: 0,
    Chapter: 0,
    Profile: 0,
};

const findImageSkeletonConfig: Record<
    ImageType,
    {
        previewClassName: string;
        titleWidthClassName: string;
        subtitleWidthClassName: string;
    }
> = {
    Primary: {
        previewClassName: 'h-40 w-full rounded-none',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    Backdrop: {
        previewClassName: 'h-24 w-full rounded-none',
        titleWidthClassName: 'w-28',
        subtitleWidthClassName: 'w-16',
    },
    Logo: {
        previewClassName: 'mx-auto h-16 w-32 rounded-none',
        titleWidthClassName: 'w-20',
        subtitleWidthClassName: 'w-16',
    },
    Thumb: {
        previewClassName: 'mx-auto h-28 w-20 rounded-none',
        titleWidthClassName: 'w-20',
        subtitleWidthClassName: 'w-16',
    },
    Banner: {
        previewClassName: 'h-20 w-full rounded-none',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    Art: {
        previewClassName: 'mx-auto h-32 w-24 rounded-none',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    Disc: {
        previewClassName: 'mx-auto h-28 w-28 rounded-full',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    Box: {
        previewClassName: 'mx-auto h-32 w-24 rounded-none',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    Screenshot: {
        previewClassName: 'h-24 w-full rounded-none',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    BoxRear: {
        previewClassName: 'h-40 w-full rounded-none',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    Menu: {
        previewClassName: 'h-40 w-full rounded-none',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    Chapter: {
        previewClassName: 'h-40 w-full rounded-none',
        titleWidthClassName: 'w-24',
        subtitleWidthClassName: 'w-20',
    },
    Profile: {
        previewClassName: 'mx-auto h-24 w-24 rounded-full',
        titleWidthClassName: 'w-20',
        subtitleWidthClassName: 'w-16',
    },
};

const LazyImage = ({
    src,
    alt,
    className,
    root,
}: {
    src: string;
    alt: string;
    className?: string;
    root: Element | null;
}) => {
    const imgRef = useRef<HTMLImageElement>(null);
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        const el = imgRef.current;
        if (!el || !root) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsVisible(true);
                    observer.disconnect();
                }
            },
            { root, rootMargin: '200px' }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [root]);

    return <img ref={imgRef} src={isVisible ? src : undefined} alt={alt} className={className} />;
};

const FindImageResultsSkeleton = ({
    imageType,
    itemType,
    columnCount,
}: {
    imageType: ImageType;
    itemType?: BaseItemDto['Type'];
    columnCount: number;
}) => {
    const skeletonConfig = imageType === 'Primary' && itemType === BaseItemKind.Episode
        ? findImageSkeletonConfig.Backdrop
        : findImageSkeletonConfig[imageType] || findImageSkeletonConfig.Primary;
    const gridColsClass = FIND_IMAGE_GRID_COLS[columnCount] ?? 'grid-cols-2 sm:grid-cols-3';

    return (
        <div className="space-y-2">
            <div className="h-5 w-36 rounded bg-accent animate-pulse" />
            <div
                className={`grid ${gridColsClass} gap-4 sm:max-h-[55vh] xl:max-h-[60vh] overflow-y-auto no-scrollbar`}
            >
                {Array.from({ length: 6 }).map((_, index) => (
                    <Card key={`find-image-skeleton-${index}`} className="p-0 overflow-hidden">
                        <CardContent className="p-0 flex flex-col items-center h-full">
                            <div className="bg-muted flex w-full flex-1 items-center justify-center p-4">
                                <Skeleton
                                    className={`${skeletonConfig.previewClassName} ${imageType === 'Logo' ? 'bg-secondary/70' : ''} ${imageType === 'Thumb' ? 'bg-secondary/70' : ''}`}
                                />
                            </div>
                            <div className="bg-secondary w-full flex flex-col justify-center gap-2 p-2">
                                <Skeleton
                                    className={`h-4 ${skeletonConfig.titleWidthClassName} rounded`}
                                />
                                <Skeleton
                                    className={`h-3 ${skeletonConfig.subtitleWidthClassName} rounded`}
                                />
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
    );
};

const getMainImagePreviewConfig = (
    image: ItemImage,
    itemType?: BaseItemDto['Type']
) => {
    const width = image.size?.width;
    const height = image.size?.height;

    if (image.type === 'Primary') {
        const hasDimensions = Boolean(width && height);
        const ratio = hasDimensions ? width! / height! : undefined;
        const isLandscape =
            ratio !== undefined
                ? ratio >= 1.25
                : itemType === BaseItemKind.Episode;

        if (isLandscape) {
            return {
                frameClassName: 'w-full aspect-video max-w-[320px]',
                imgClassName: 'h-full w-full object-cover',
                cardSpanClassName: 'sm:col-span-2 lg:col-span-2',
            };
        }
    }

    return (
        mainImagePreviewConfig[image.type] ?? {
            frameClassName: 'w-[181px] h-[181px] max-w-full',
            imgClassName: 'h-full w-full object-contain',
        }
    );
};

const MainPage = ({
    item,
    switchToPage,
    selectedImageType,
    onSelectImageType,
}: {
    item: BaseItemDto;
    switchToPage: (page: ManageImagesPage) => void;
    selectedImageType: ImageType;
    onSelectImageType: (imageType: ImageType) => void;
}) => {
    const { t } = useTranslation('item');
    const { data: images, isLoading, error } = useItemImages(item.Id!);
    const { deleteImage, isDeleting } = useDeleteItemImage();
    const { updateImageIndex, isUpdatingImageIndex } = useUpdateItemImageIndex();
    const filteredImages = images?.filter((image) => image.type === selectedImageType) ?? [];
    const imageCounts = (images ?? []).reduce<Partial<Record<ImageType, number>>>((acc, img) => {
        acc[img.type] = (acc[img.type] ?? 0) + 1;
        return acc;
    }, {});

    const handleSetPrimaryBackdrop = (image: ItemImage) => {
        if (!item.Id || image.type !== 'Backdrop' || filteredImages.length === 0 || image.index === 0) {
            return;
        }

        updateImageIndex({
            itemId: item.Id,
            imageType: 'Backdrop',
            index: image.index,
            newIndex: 0,
        });
    };

    return (
        <>
            <div className="space-y-4 no-scrollbar -mx-4 max-h-[65vh] flex-1 overflow-y-auto px-4">
                <h2 className="text-lg font-semibold">{t('manage_images')}</h2>

                <Tabs
                    value={selectedImageType}
                    onValueChange={(value) => onSelectImageType(value as ImageType)}
                >
                    <TabsList className="h-auto w-full flex-wrap justify-start gap-1.5 rounded-xl bg-muted/50 p-1.5">
                        {mainImageTabs.map((type) => {
                            const count = imageCounts[type] ?? 0;
                            const isActive = selectedImageType === type;

                            return (
                                <TabsTrigger
                                    key={type}
                                    value={type}
                                    className={cn(
                                        'flex-none gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                                        'data-[state=active]:bg-adiflix data-[state=active]:text-white data-[state=active]:shadow-sm',
                                        !isActive && count === 0 && 'text-muted-foreground/70'
                                    )}
                                >
                                    <span>{type}</span>
                                    {count > 0 && (
                                        <span
                                            className={cn(
                                                'rounded-full px-1.5 py-0.2 text-[10px] tabular-nums',
                                                isActive
                                                    ? 'bg-white/20 text-white'
                                                    : 'bg-background/80 text-muted-foreground'
                                            )}
                                        >
                                            {count}
                                        </span>
                                    )}
                                </TabsTrigger>
                            );
                        })}
                    </TabsList>
                </Tabs>

                {isLoading && (
                    <div className="grid grid-cols-2 gap-4">
                        {Array.from({ length: 4 }).map((_, index) => (
                            <Card key={`skeleton-${index}`} className="p-0 overflow-hidden">
                                <CardContent className="p-0 flex flex-col items-center h-full relative bg-muted animate-pulse">
                                    <div className="w-full h-40 bg-muted" />
                                    <div className="bg-secondary w-full flex flex-col items-center justify-center p-2 space-y-2">
                                        <div className="h-4 w-20 bg-muted rounded" />
                                        <div className="h-3 w-24 bg-muted rounded" />
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}

                {error && (
                    <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
                        Failed to load images: {error.message}
                    </div>
                )}

                {images && filteredImages.length === 0 && !isLoading && (
                    <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                        No {selectedImageType} images found for this item
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredImages.map((image: ItemImage) => {
                        const isBackdrop = image.type === 'Backdrop';
                        const hasMultipleBackdrops = isBackdrop && filteredImages.length > 1;
                        const isPrimaryBackdrop = isBackdrop && image.index === 0;
                        const preview = getMainImagePreviewConfig(image, item.Type);

                        return (
                            <Card
                                key={`${image.type}-${image.index}`}
                                className={cn('p-0 overflow-hidden', preview.cardSpanClassName)}
                            >
                                <CardContent className="p-0 flex flex-col items-center justify-between h-full relative">
                                    <div className="w-full flex-1 flex items-center justify-center bg-muted/40 p-3">
                                        <div className={cn('flex items-center justify-center overflow-hidden rounded-md', preview.frameClassName)}>
                                            <img
                                                src={getItemImageUrl(
                                                    item.Id!,
                                                    image.type,
                                                    image.index,
                                                    undefined,
                                                    image.tag
                                                )}
                                                alt={`${image.type} ${image.index}`}
                                                className={preview.imgClassName}
                                            />
                                        </div>
                                    </div>
                                    <div className="bg-secondary w-full flex flex-col items-center justify-center p-2">
                                        <p>{image.type}</p>
                                        <p className="text-sm font-light text-muted-foreground">
                                            {image.size?.width} x {image.size?.height}
                                        </p>
                                    </div>
                                    {hasMultipleBackdrops && isPrimaryBackdrop && (
                                        <span className="absolute top-2 left-2 h-7 inline-flex items-center gap-1.5 rounded-md bg-adiflix px-2.5 text-xs font-medium text-white shadow-xs">
                                            <Star className="h-3.5 w-3.5 fill-current" />
                                            Primary
                                        </span>
                                    )}
                                    {hasMultipleBackdrops && !isPrimaryBackdrop && (
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            className="absolute top-2 left-2 h-7 px-2 text-xs hover:bg-secondary"
                                            disabled={isDeleting || isUpdatingImageIndex}
                                            onClick={() => handleSetPrimaryBackdrop(image)}
                                        >
                                            {isUpdatingImageIndex ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Star className="h-3.5 w-3.5" />
                                            )}
                                            Set Primary
                                        </Button>
                                    )}
                                    <Button
                                        variant="secondary"
                                        size="icon-sm"
                                        className="absolute top-2 right-2 hover:bg-secondary"
                                        title={t('delete_image')}
                                        disabled={isDeleting || isUpdatingImageIndex}
                                        onClick={() =>
                                            deleteImage({
                                                itemId: item.Id!,
                                                imageType: image.type,
                                                imageIndex: image.index,
                                            })
                                        }
                                    >
                                        <Trash2 />
                                    </Button>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            </div>
            <DialogFooter>
                <Button variant={'outline'} onClick={() => switchToPage('find')}>
                    <Search />
                    {t('find_images')}
                </Button>
                <Button variant={'outline'} onClick={() => switchToPage('upload')}>
                    <Upload />
                    {t('upload_new_image')}
                </Button>
            </DialogFooter>
        </>
    );
};

const getFindImageColumnCount = (
    imageType: ImageType,
    itemType?: BaseItemDto['Type']
) => {
    if (imageType === 'Primary' && itemType === BaseItemKind.Episode) {
        return imageTypeColumns.Backdrop; // 2 columns for 16:9 episode thumbnails
    }
    return imageTypeColumns[imageType] || 4;
};

const FindImagePage = ({
    item,
    switchToPage,
    initialImageType,
}: {
    item: BaseItemDto;
    switchToPage: (page: ManageImagesPage) => void;
    initialImageType: ImageType;
}) => {
    const { t } = useTranslation('item');
    const [selectedImageType, setSelectedImageType] = useState<ImageType>(initialImageType);
    const [includeAllLanguages, setIncludeAllLanguages] = useState(false);
    const [includeSeries, setIncludeSeries] = useState(false);
    const [columnCount, setColumnCount] = useState(getFindImageColumnCount(initialImageType, item.Type));
    const [downloadingIndex, setDownloadingIndex] = useState<number | null>(null);
    const [scrollContainer, setScrollContainer] = useState<HTMLDivElement | null>(null);
    const { searchImages, isSearching, results } = useSearchRemoteImages();
    const { downloadImage } = useDownloadRemoteImage();

    const handleSearch = (imageType = selectedImageType, allLanguages = includeAllLanguages, series = includeSeries) => {
        searchImages({
            itemId: (series ? item.ParentId! : item.Id!),
            imageType,
            includeAllLanguages: allLanguages,
        });
        setColumnCount(getFindImageColumnCount(imageType, item.Type));
    };
    const showSeriesButton = (item.Type === BaseItemKind.Season && item.ParentId !== '');
    const gridColsClass = FIND_IMAGE_GRID_COLS[columnCount] ?? 'grid-cols-2 sm:grid-cols-3';

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        handleSearch();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="space-y-6">
            <div className="flex items-center mb-4">
                <Button variant={'ghost'} size={'icon-sm'} onClick={() => switchToPage('main')}>
                    <ArrowLeft className="cursor-pointer" />
                </Button>
                <h2 className="text-lg font-semibold ml-2">{t('find_images')}</h2>
            </div>

            {isSearching && !results ? (
                <FindImageResultsSkeleton imageType={selectedImageType} itemType={item.Type} columnCount={columnCount} />
            ) : results && results.length > 0 ? (
                <div className="space-y-2">
                    <h3 className="font-medium">
                        {t('results')} ({results.length})
                    </h3>
                    <div
                        ref={setScrollContainer}
                        className={`grid ${gridColsClass} gap-4 sm:max-h-[55vh] xl:max-h-[60vh] overflow-y-auto no-scrollbar`}
                    >
                        {results.map((image, index) => {
                            const hasDimensions = Boolean(image.Width && image.Height);
                            const isLandscapePrimary =
                                selectedImageType === 'Primary' &&
                                (hasDimensions
                                    ? image.Width! / image.Height! >= 1.25
                                    : item.Type === BaseItemKind.Episode);
                            const imageFrameClassName = isLandscapePrimary
                                ? 'aspect-video w-full object-cover'
                                : 'object-contain w-full my-auto';
                            
                            return (
                                <Card
                                    key={index}
                                    className="p-0 overflow-hidden cursor-pointer hover:opacity-80 transition-opacity relative"
                                    role="button"
                                    onClick={() => {
                                        setDownloadingIndex(index);
                                        downloadImage(
                                            {
                                                itemId: item.Id!,
                                                imageType: selectedImageType,
                                                imageUrl: image.Url!,
                                            },
                                            {
                                                onSettled: () => {
                                                    setDownloadingIndex(null);
                                                    switchToPage('main');
                                                },
                                            }
                                        );
                                    }}
                                >
                                    {downloadingIndex === index && (
                                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-10">
                                            <Loader2 className="h-8 w-8 animate-spin text-white" />
                                        </div>
                                    )}
                                    <CardContent className="p-0 flex flex-col items-center h-full">
                                        <LazyImage
                                            src={getTmdbThumbnailUrl(image.Url || '', image.Type)}
                                            alt={`Result ${index}`}
                                            className={imageFrameClassName}
                                            root={scrollContainer}
                                        />
                                        <div className="bg-secondary w-full flex flex-col justify-center text-center gap-1 p-1">
                                            {image.ProviderName && <p>{image.ProviderName}</p>}
                                            {image.Height && image.Width && (
                                                <p className="text-sm font-light text-muted-foreground">
                                                    {image.Height} x {image.Width}
                                                </p>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            )
                        })}
                    </div>
                </div>
            ) : null}

            {results && results.length === 0 && !isSearching && (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                    <PackageOpen />
                    {t('no_results_found')}
                </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <Select
                    value={selectedImageType}
                    onValueChange={(value) => {
                        const nextImageType = value as ImageType;
                        setSelectedImageType(nextImageType);
                        handleSearch(nextImageType, includeAllLanguages);
                    }}
                >
                    <SelectTrigger className="w-full sm:grow">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {imageTypes.map((type) => (
                            <SelectItem key={type} value={type}>
                                {type}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <div className="flex items-center space-x-2">
                        <Switch
                            id="all-languages"
                            checked={includeAllLanguages}
                            onCheckedChange={(checked) => {
                                setIncludeAllLanguages(checked);
                                handleSearch(selectedImageType, checked, includeSeries);
                            }}
                        />
                        <Label htmlFor="all-languages" className="cursor-pointer">
                            All languages
                        </Label>
                    </div>

                    {showSeriesButton && (
                        <div className="flex items-center space-x-2">
                            <Switch
                                id="all-series"
                                checked={includeSeries}
                                onCheckedChange={(checked) => {
                                    setIncludeSeries(checked);
                                    handleSearch(selectedImageType, includeAllLanguages, checked);
                                }}
                            />
                            <Label htmlFor="all-series" className="cursor-pointer">
                                Show series images
                            </Label>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const UploadImagePage = ({
    item,
    switchToPage,
    initialImageType,
}: {
    item: BaseItemDto;
    switchToPage: (page: ManageImagesPage) => void;
    initialImageType: ImageType;
}) => {
    const { t } = useTranslation('item');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [selectedImageType, setSelectedImageType] = useState<ImageType>(initialImageType);
    const { uploadImage, isUploading } = useUploadItemImage();

    return (
        <div className="space-y-6">
            <div className="flex items-center mb-4">
                <Button variant={'ghost'} size={'icon-sm'} onClick={() => switchToPage('main')}>
                    <ArrowLeft className="cursor-pointer" />
                </Button>
                <h2 className="text-lg font-semibold ml-2">{t('upload_image')}</h2>
            </div>

            <FileDropInput
                value={selectedFile}
                onChange={(file) => setSelectedFile(file)}
                accept="image/*"
                disabled={isUploading}
            />

            <div className="grid grid-cols-2 gap-4">
                <Select
                    value={selectedImageType}
                    onValueChange={(value) => setSelectedImageType(value as ImageType)}
                >
                    <SelectTrigger className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {imageTypes.map((type) => (
                            <SelectItem key={type} value={type}>
                                {type}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Button
                    className="grow"
                    onClick={() => {
                        if (selectedFile) {
                            uploadImage({
                                itemId: item.Id!,
                                imageType: selectedImageType,
                                file: selectedFile,
                                onSuccess: () => switchToPage('main'),
                            });
                        }
                    }}
                    disabled={!selectedFile || isUploading}
                >
                    {isUploading ? <Loader2 className="animate-spin" /> : <Upload />}
                    {isUploading ? t('uploading') : t('upload')}
                </Button>
            </div>
        </div>
    );
};

const ManageImageButton = ({
    showButton,
    trigger,
    item,
}: {
    showButton?: boolean;
    trigger?: React.ReactNode;
    item?: BaseItemDto;
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const { data: currentUser } = useCurrentUser();
    const [page, setPage] = useState<ManageImagesPage>('main');
    const [selectedImageType, setSelectedImageType] = useState<ImageType>('Primary');

    if (showButton === false) return null;
    if (currentUser?.Policy?.IsAdministrator !== true) return null;
    if (!item) return null;

    const onOpenChange = (open: boolean) => {
        setIsOpen(open);
        if (!open) {
            setPage('main');
            setSelectedImageType('Primary');
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogTrigger asChild>
                {trigger ? (
                    trigger
                ) : (
                    <Button variant={'outline'} size={'icon'}>
                        <Image />
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-2xl md:max-w-4xl xl:max-w-6xl max-h-[85vh] overflow-y-auto flex flex-col">
                {page === 'main' && (
                    <MainPage
                        item={item}
                        switchToPage={setPage}
                        selectedImageType={selectedImageType}
                        onSelectImageType={setSelectedImageType}
                    />
                )}
                {page === 'find' && (
                    <FindImagePage
                        item={item}
                        switchToPage={setPage}
                        initialImageType={selectedImageType}
                    />
                )}
                {page === 'upload' && (
                    <UploadImagePage
                        item={item}
                        switchToPage={setPage}
                        initialImageType={selectedImageType}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
};

export default ManageImageButton;
