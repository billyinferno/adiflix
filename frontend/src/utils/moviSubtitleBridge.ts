import type { MoviElement } from 'movi-player/react';

export interface SubtitleTrack {
    src: string;
    srclang: string;
    label: string;
    default?: boolean;
    format?: 'vtt' | 'srt';
}

interface MoviExternalCue {
    start: number;
    end: number;
    text: string;
}

interface MoviVideoRenderer {
    activeSubtitleCue: MoviExternalCue | null;
    getCurrentPlaybackTime?: () => number;
    renderSubtitles?: () => void;
    clearSubtitles?: () => void;
}

interface MoviInnerPlayer {
    _subtitleTracks?: Array<{ url: string; lang: string; label: string; format: string }>;
    _externalSubCues?: MoviExternalCue[];
    _activeSubtitleLang?: string;
    _externalSubTimer?: number;
    videoRenderer?: MoviVideoRenderer;
}

const rendererOwners = new WeakMap<MoviVideoRenderer, MoviElement>();

export const getSubtitleLangKey = (subtitle: SubtitleTrack, index: number): string =>
    `${subtitle.srclang || 'und'}-${index}`;

function getInnerPlayer(el: MoviElement): MoviInnerPlayer | undefined {
    return (el as unknown as { player?: MoviInnerPlayer }).player;
}

export function syncInnerSubtitleTracks(el: MoviElement, tracks?: SubtitleTrack[]): void {
    const inner = getInnerPlayer(el);
    if (!inner) return;

    inner._subtitleTracks = (tracks ?? []).map((subtitle, index) => ({
        url: subtitle.src,
        lang: getSubtitleLangKey(subtitle, index),
        label: subtitle.label,
        format: subtitle.format ?? 'vtt',
    }));
}

export function syncExternalSubtitleOverlay(el: MoviElement): void {
    const inner = getInnerPlayer(el);
    const vr = inner?.videoRenderer;
    if (!vr) return;

    if (typeof inner._externalSubTimer === 'number') {
        window.clearInterval(inner._externalSubTimer);
        inner._externalSubTimer = undefined;
    }

    rendererOwners.set(vr, el);
    if (!vr.getCurrentPlaybackTime) {
        vr.getCurrentPlaybackTime = () => rendererOwners.get(vr)?.currentTime || 0;
    }

    const cues = inner._externalSubCues;
    if (!inner._activeSubtitleLang || !Array.isArray(cues) || cues.length === 0) {
        if (vr.activeSubtitleCue !== null) {
            vr.activeSubtitleCue = null;
            vr.clearSubtitles?.();
        }
        return;
    }

    const t = el.currentTime || 0;
    const activeCue = cues.find((c) => t >= c.start && t <= c.end) ?? null;

    if (vr.activeSubtitleCue !== activeCue) {
        vr.activeSubtitleCue = activeCue;
        vr.renderSubtitles?.();
    }
}