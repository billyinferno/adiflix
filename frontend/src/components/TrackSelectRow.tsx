import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface TrackOption {
    index: number;
    label: string;
    description?: string;
}

export type TrackRowIcon = ComponentType<SVGProps<SVGSVGElement> & { className?: string }>;

export interface TrackSelectRowProps {
    icon: TrackRowIcon;
    label: string;
    options: TrackOption[];
    selectedIndex: number | null;
    onChange: (index: number | null) => void;
    emptyLabel: string;
    /** Allow selecting "None" / null (e.g., turning subtitles off) */
    allowEmpty?: boolean;
    className?: string;
    menuClassName?: string;
}

const TrackSelectRow = ({
    icon: Icon,
    label,
    options,
    selectedIndex,
    onChange,
    emptyLabel,
    allowEmpty = false,
    className = '',
    menuClassName = '',
}: TrackSelectRowProps) => {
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

    const handleSelect = (index: number | null) => {
        onChange(index);
        setOpen(false);
    };

    const selectedOption = options.find((opt) => opt.index === selectedIndex);
    const summaryText = selectedOption ? selectedOption.label : emptyLabel;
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
                    <span className="truncate text-xs font-semibold text-zinc-100">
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
                    className={`absolute right-3 left-3 sm:left-32 z-50 mt-1 max-h-60 overflow-y-auto rounded-lg bg-zinc-950 p-1.5 shadow-2xl ring-1 ring-white/15 ${menuClassName}`}
                >
                    {allowEmpty && (
                        <button
                            type="button"
                            role="option"
                            aria-selected={selectedIndex === null}
                            onClick={() => handleSelect(null)}
                            className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                                selectedIndex === null
                                    ? 'bg-white/10 font-semibold text-white'
                                    : 'text-zinc-300 hover:bg-white/5'
                            }`}
                        >
                            <span>{emptyLabel}</span>
                            {selectedIndex === null && (
                                <Check className="size-3.5 text-white" />
                            )}
                        </button>
                    )}

                    {options.map((opt) => {
                        const isSelected = opt.index === selectedIndex;
                        return (
                            <button
                                key={opt.index}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => handleSelect(opt.index)}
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

export default TrackSelectRow;