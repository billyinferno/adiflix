import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface TrackOption {
    index: number;
    label: string;
    description?: string;
}

type TrackRowIcon = ComponentType<SVGProps<SVGSVGElement> & { className?: string }>;

interface MultiSelectTrackRowProps {
    icon: TrackRowIcon;
    label: string;
    options: TrackOption[];
    selectedIndexes: number[];
    onChange: (indexes: number[]) => void;
    emptyLabel: string;
    /** Allow toggling down to 0 selected items (e.g., subtitles off / "No") */
    allowEmpty?: boolean;
    /** Optional maximum number of simultaneously selected items */
    maxSelected?: number;
    className?: string;
    menuClassName?: string;
}

const MultiSelectTrackRow = ({
    icon: Icon,
    label,
    options,
    selectedIndexes,
    onChange,
    emptyLabel,
    allowEmpty = false,
    maxSelected,
    className = '',
    menuClassName = '',
}: MultiSelectTrackRowProps) => {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;

        const handleOutsideClick = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    const toggleTrack = (trackIndex: number) => {
        const exists = selectedIndexes.includes(trackIndex);

        if (exists) {
            if (!allowEmpty && selectedIndexes.length === 1) return;
            onChange(selectedIndexes.filter((idx) => idx !== trackIndex));
            return;
        }

        if (maxSelected !== undefined && selectedIndexes.length >= maxSelected) {
            // Replace oldest selection when capped (e.g., maxSelected = 1 for single-select mode)
            onChange([
                ...selectedIndexes.slice(selectedIndexes.length - maxSelected + 1),
                trackIndex,
            ]);
            return;
        }

        onChange([...selectedIndexes, trackIndex]);
    };

    const selectedLabels = options
        .filter((opt) => selectedIndexes.includes(opt.index))
        .map((opt) => opt.label);

    const summaryText = selectedLabels.length > 0 ? selectedLabels.join(', ') : emptyLabel;
    const hasOptions = options.length > 0;

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            <button
                type="button"
                disabled={!hasOptions}
                aria-expanded={open}
                onClick={() => hasOptions && setOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.03] disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent"
            >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                    <div className="flex w-28 shrink-0 items-center gap-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        <Icon className="size-4 shrink-0 text-zinc-400" />
                        <span>{label}</span>
                    </div>
                    <span className="truncate text-sm font-semibold text-zinc-100">
                        {summaryText}
                    </span>
                </div>

                {hasOptions && (
                    <ChevronDown
                        className={`size-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
                            open ? 'rotate-180' : ''
                        }`}
                    />
                )}
            </button>

            {open && hasOptions && (
                <div
                    role="listbox"
                    aria-multiselectable={maxSelected !== 1}
                    className={`absolute right-3 left-3 sm:left-32 z-30 mt-1 max-h-60 overflow-y-auto rounded-lg bg-zinc-950/95 p-1.5 shadow-xl ring-1 ring-white/15 backdrop-blur-md ${menuClassName}`}
                >
                    {allowEmpty && (
                        <button
                            type="button"
                            onClick={() => onChange([])}
                            className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs font-medium text-zinc-300 transition-colors hover:bg-white/10"
                        >
                            <span>{emptyLabel}</span>
                            {selectedIndexes.length === 0 && (
                                <Check className="size-3.5 text-white" />
                            )}
                        </button>
                    )}

                    {options.map((opt) => {
                        const isSelected = selectedIndexes.includes(opt.index);
                        return (
                            <button
                                key={opt.index}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => toggleTrack(opt.index)}
                                className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                                    isSelected
                                        ? 'bg-white/10 font-semibold text-white'
                                        : 'text-zinc-300 hover:bg-white/5'
                                }`}
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="truncate">{opt.label}</div>
                                    {opt.description && (
                                        <div className="truncate text-[11px] text-zinc-400">
                                            {opt.description}
                                        </div>
                                    )}
                                </div>
                                {isSelected && <Check className="size-3.5 shrink-0 text-white" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default MultiSelectTrackRow;