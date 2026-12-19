import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models';

type MediaSource = NonNullable<BaseItemDto['MediaSources']>[number];

function getHdrRank(rangeType?: string | null): number {
    const normalized = (rangeType ?? '').toUpperCase();
    if (normalized.includes('DOVI') || normalized.includes('DV')) return 4;
    if (normalized.includes('HDR10') || normalized.includes('HDR')) return 3;
    if (normalized.includes('HLG')) return 2;
    if (normalized === 'SDR') return 1;
    return 0;
}

function getCodecRank(codec?: string | null): number {
    const normalized = (codec ?? '').toLowerCase();
    if (normalized === 'av1') return 4;
    if (normalized === 'hevc' || normalized === 'h265') return 3;
    if (normalized === 'h264' || normalized === 'avc') return 2;
    if (normalized) return 1;
    return 0;
}

export function getBestMediaSource(
    mediaSources?: MediaSource[] | null
): MediaSource | undefined {
    if (!mediaSources?.length) return undefined;

    let bestSource = mediaSources[0];
    let bestScore = -1;

    for (const source of mediaSources) {
        const videoStream = source.MediaStreams?.find((s) => s.Type === 'Video');

        const width = videoStream?.Width ?? 0;
        const height = videoStream?.Height ?? 0;
        const pixels = width * height;

        // Primary: resolution; secondary: HDR, codec, bitrate, size
        const resolutionScore = Math.max(pixels, height * height);
        const hdrScore = getHdrRank(videoStream?.VideoRangeType);
        const codecScore = getCodecRank(videoStream?.Codec);
        const bitrate = source.Bitrate ?? videoStream?.BitRate ?? 0;
        const size = source.Size ?? 0;

        // Weighted tuple-like score so higher resolution always wins first
        const score =
            resolutionScore * 1_000_000 +
            hdrScore * 100_000 +
            codecScore * 10_000 +
            Math.min(bitrate / 1_000_000, 9_999) +
            Math.min(size / 1_000_000_000, 999);

        if (score > bestScore) {
            bestScore = score;
            bestSource = source;
        }
    }

    return bestSource;
}