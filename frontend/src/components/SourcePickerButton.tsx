import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import { useState } from 'react';
import { Check, ChevronDown, Play } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { buildPlayerUrl } from '@/utils/playerUrl';

import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { ButtonGroup, ButtonGroupSeparator } from './ui/button-group';

type MediaSource = NonNullable<BaseItemDto['MediaSources']>[number];

interface SourcePickerButtonProps {
    itemId: string;
    mediaSources?: MediaSource[] | null;
    isCurrentlyPlaying: boolean;
    playLabel: string;
    resumeLabel: string;
    className?: string;
    onSourceChange?: (source: MediaSource | undefined) => void;
}

const SourcePickerButton = ({
    itemId,
    mediaSources,
    isCurrentlyPlaying,
    playLabel,
    resumeLabel,
    className,
    onSourceChange,
}: SourcePickerButtonProps) => {
    const location = useLocation();
    const [selectedSourceId, setSelectedSourceId] = useState<string | undefined>(
        mediaSources?.[0]?.Id ?? undefined
    );
    const selectedSource =
        mediaSources?.find((source) => source.Id === selectedSourceId) ?? mediaSources?.[0];

    const hasMultipleSources = (mediaSources?.length ?? 0) > 1;

    const handleSelectSource = (source: MediaSource) => {
        setSelectedSourceId(source.Id ?? undefined);
        onSourceChange?.(source);
    };

    return (
        <ButtonGroup className={cn('relative flex sm:inline-flex', className)}>
            <Button className={cn('flex-1 sm:flex-initial sm:w-min bg-adiflix hover:bg-adiflix/75 text-white font-semibold', hasMultipleSources && 'rounded-r-none')} asChild>
                <Link
                    className="w-full"
                    to={buildPlayerUrl(
                        selectedSource?.Id ?? itemId,
                        location.pathname + location.search
                    )}
                >
                    <Play />
                    {isCurrentlyPlaying ? resumeLabel : playLabel}
                </Link>
            </Button>

            {hasMultipleSources && (
                <>
                    <ButtonGroupSeparator />
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button className="shrink-0 rounded-l-none px-2 bg-adiflix hover:bg-adiflix/75 text-white" aria-label={playLabel}>
                                <ChevronDown className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="min-w-64">
                            {mediaSources?.map((source) => (
                                <DropdownMenuItem
                                    key={source.Id}
                                    onSelect={() => handleSelectSource(source ?? undefined)}
                                >
                                    <Check
                                        className={cn(
                                            'h-4 w-4 shrink-0',
                                            source.Id === selectedSource?.Id
                                                ? 'opacity-100'
                                                : 'opacity-0'
                                        )}
                                    />
                                    <span className="flex-1 truncate text-left">{source.Name}</span>
                                    <span className="shrink-0 text-xs text-muted-foreground">
                                        {source.Size
                                            ? `${(source.Size / 1e9).toFixed(1)} GB`
                                            : null}
                                    </span>
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </>
            )}
        </ButtonGroup>
    );
};

export default SourcePickerButton;
