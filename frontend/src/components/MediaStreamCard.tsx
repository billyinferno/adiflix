import { type BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';
import { useTranslation } from 'react-i18next';
import { Clapperboard, Subtitles, Volume2 } from 'lucide-react';
import TrackSelectRow, { type TrackOption } from '@/components/TrackSelectRow';
import { getStreamSummaries, type StreamTrackInfo } from '@/utils/mediaStreamSummary';

function toTrackOptions(tracks: StreamTrackInfo[]): TrackOption[] {
    return tracks.map((track) => ({
        index: track.index,
        label: track.label,
    }));
}

export interface MediaStreamsCardProps {
    item: BaseItemDto;
    selectedAudioIndex: number | null;
    selectedSubtitleIndex: number | null;
    onAudioChange: (index: number | null) => void;
    onSubtitleChange: (index: number | null) => void;
    className?: string;
}

const MediaStreamsCard = ({
    item,
    selectedAudioIndex,
    selectedSubtitleIndex,
    onAudioChange,
    onSubtitleChange,
    className = '',
}: MediaStreamsCardProps) => {
    const { t } = useTranslation('item');
    const { video, audioTracks, subtitleTracks } = getStreamSummaries({ item });

    const videoText = video.length > 0 ? video.join(' · ') : '—';
    const audioOptions = toTrackOptions(audioTracks);
    const subtitleOptions = toTrackOptions(subtitleTracks);

    const hasStreamInfo =
        videoText !== '—' || audioOptions.length > 0 || subtitleOptions.length > 0;

    if (!hasStreamInfo) {
        return null;
    }

    return (
        <div
            className={`relative z-30 w-full rounded-xl border border-white/10 bg-zinc-900/75 shadow-sm ${className}`}
        >
            <div className="divide-y divide-white/10">
                <div className="flex items-center gap-4 px-4 py-3">
                    <div className="flex w-28 shrink-0 items-center gap-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        <Clapperboard className="size-4 shrink-0 text-zinc-400" />
                        <span>{t('video')}</span>
                    </div>
                    <span className="truncate text-sm font-semibold text-zinc-100">
                        {videoText}
                    </span>
                </div>

                <TrackSelectRow
                    icon={Volume2}
                    label={t('audio')}
                    options={audioOptions}
                    selectedIndex={selectedAudioIndex}
                    onChange={onAudioChange}
                    emptyLabel={t('none')}
                />

                <TrackSelectRow
                    icon={Subtitles}
                    label={t('subtitles')}
                    options={subtitleOptions}
                    selectedIndex={selectedSubtitleIndex}
                    onChange={onSubtitleChange}
                    emptyLabel={t('off')}
                    allowEmpty
                />
            </div>
        </div>
    );
}

export default MediaStreamsCard;