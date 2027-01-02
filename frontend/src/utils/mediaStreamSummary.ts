import {
    MediaStreamType,
    type BaseItemDto,
    type MediaStream,
    type UserConfiguration,
} from '@jellyfin/sdk/lib/generated-client/models';
import { useMemo, useState } from 'react';
import { getLastAudioLanguage, getLastSubtitleLanguage, setLastAudioLanguage, setLastSubtitleLanguage } from './localstorageLastlanguage';

export interface StreamTrackInfo {
    /** Actual Jellyfin MediaStream.Index (or fallback position if undefined) */
    index: number;
    label: string;
    language: string | null;
    codec: string | null;
    isDefault: boolean;
    isForced: boolean;
    isExternal: boolean;
    stream: MediaStream;
}

export interface MediaStreamSummary {
    video: string[];
    audio: string[];
    subtitles: string[];
    audioTracks: StreamTrackInfo[];
    subtitleTracks: StreamTrackInfo[];
}

export const ISO_639_2_TO_1: Record<string, string> = {
    aar: 'aa', // Afar
    abk: 'ab', // Abkhazian
    afr: 'af', // Afrikaans
    aka: 'ak', // Akan
    alb: 'sq', // Albanian (B)
    sqi: 'sq', // Albanian (T)
    amh: 'am', // Amharic
    ara: 'ar', // Arabic
    arg: 'an', // Aragonese
    arm: 'hy', // Armenian (B)
    hye: 'hy', // Armenian (T)
    asm: 'as', // Assamese
    ava: 'av', // Avaric
    ave: 'ae', // Avestan
    aym: 'ay', // Aymara
    aze: 'az', // Azerbaijani
    bam: 'bm', // Bambara
    bak: 'ba', // Bashkir
    baq: 'eu', // Basque (B)
    eus: 'eu', // Basque (T)
    bel: 'be', // Belarusian
    ben: 'bn', // Bengali
    bih: 'bh', // Bihari languages
    bis: 'bi', // Bislama
    bos: 'bs', // Bosnian
    bre: 'br', // Breton
    bul: 'bg', // Bulgarian
    bur: 'my', // Burmese (B)
    mya: 'my', // Burmese (T)
    cat: 'ca', // Catalan; Valencian
    cha: 'ch', // Chamorro
    che: 'ce', // Chechen
    chi: 'zh', // Chinese (B)
    zho: 'zh', // Chinese (T)
    chu: 'cu', // Church Slavic; Old Slavonic; Church Slavonic; Old Bulgarian; Old Church Slavonic
    chv: 'cv', // Chuvash
    cor: 'kw', // Cornish
    cos: 'co', // Corsican
    cre: 'cr', // Cree
    hrv: 'hr', // Croatian
    cze: 'cs', // Czech (B)
    ces: 'cs', // Czech (T)
    dan: 'da', // Danish
    div: 'dv', // Divehi; Dhivehi; Maldivian
    dut: 'nl', // Dutch; Flemish (B)
    nld: 'nl', // Dutch; Flemish (T)
    dzo: 'dz', // Dzongkha
    eng: 'en', // English
    epo: 'eo', // Esperanto
    est: 'et', // Estonian
    ewe: 'ee', // Ewe
    fao: 'fo', // Faroese
    fij: 'fj', // Fijian
    fin: 'fi', // Finnish
    fre: 'fr', // French (B)
    fra: 'fr', // French (T)
    fry: 'fy', // Western Frisian
    ful: 'ff', // Fulah
    geo: 'ka', // Georgian (B)
    kat: 'ka', // Georgian (T)
    ger: 'de', // German (B)
    deu: 'de', // German (T)
    gla: 'gd', // Gaelic; Scottish Gaelic
    gle: 'ga', // Irish
    glg: 'gl', // Galician
    glv: 'gv', // Manx
    gre: 'el', // Greek, Modern (1453-) (B)
    ell: 'el', // Greek, Modern (1453-) (T)
    grn: 'gn', // Guarani
    guj: 'gu', // Gujarati
    hat: 'ht', // Haitian; Haitian Creole
    hau: 'ha', // Hausa
    heb: 'he', // Hebrew
    her: 'hz', // Herero
    hin: 'hi', // Hindi
    hmo: 'ho', // Hiri Motu
    hun: 'hu', // Hungarian
    ice: 'is', // Icelandic (B)
    isl: 'is', // Icelandic (T)
    ido: 'io', // Ido
    iii: 'ii', // Sichuan Yi; Nuosu
    iku: 'iu', // Inuktitut
    ile: 'ie', // Interlingue; Occidental
    ina: 'ia', // Interlingua (International Auxiliary Language Association)
    ind: 'id', // Indonesian
    ino: 'id', // Non-standard/legacy Indonesian tag fallback
    ipk: 'ik', // Inupiaq
    ita: 'it', // Italian
    jav: 'jv', // Javanese
    jpn: 'ja', // Japanese
    kal: 'kl', // Kalaallisut; Greenlandic
    kan: 'kn', // Kannada
    kas: 'ks', // Kashmiri
    kau: 'kr', // Kanuri
    kaz: 'kk', // Kazakh
    khm: 'km', // Central Khmer
    kik: 'ki', // Kikuyu; Gikuyu
    kin: 'rw', // Kinyarwanda
    kir: 'ky', // Kirghiz; Kyrgyz
    kom: 'kv', // Komi
    kon: 'kg', // Kongo
    kor: 'ko', // Korean
    kua: 'kj', // Kuanyama; Kwanyama
    kur: 'ku', // Kurdish
    lao: 'lo', // Lao
    lat: 'la', // Latin
    lav: 'lv', // Latvian
    lim: 'li', // Limburgan; Limburger; Limburgish
    lin: 'ln', // Lingala
    lit: 'lt', // Lithuanian
    ltz: 'lb', // Luxembourgish; Letzeburgesch
    lub: 'lu', // Luba-Katanga
    lug: 'lg', // Ganda
    mac: 'mk', // Macedonian (B)
    mkd: 'mk', // Macedonian (T)
    mah: 'mh', // Marshallese
    mal: 'ml', // Malayalam
    mao: 'mi', // Maori (B)
    mri: 'mi', // Maori (T)
    mar: 'mr', // Marathi
    may: 'ms', // Malay (B)
    msa: 'ms', // Malay (T)
    mlg: 'mg', // Malagasy
    mlt: 'mt', // Maltese
    mon: 'mn', // Mongolian
    nau: 'na', // Nauru
    nav: 'nv', // Navajo; Navaho
    nbl: 'nr', // Ndebele, South; South Ndebele
    nde: 'nd', // Ndebele, North; North Ndebele
    ndo: 'ng', // Ndonga
    nep: 'ne', // Nepali
    nno: 'nn', // Norwegian Nynorsk; Nynorsk, Norwegian
    nob: 'nb', // Bokmål, Norwegian; Norwegian Bokmål
    nor: 'no', // Norwegian
    nya: 'ny', // Chichewa; Chewa; Nyanja
    oci: 'oc', // Occitan (post 1500)
    oji: 'oj', // Ojibwa
    ori: 'or', // Oriya
    orm: 'om', // Oromo
    oss: 'os', // Ossetian; Ossetic
    pan: 'pa', // Panjabi; Punjabi
    per: 'fa', // Persian (B)
    fas: 'fa', // Persian (T)
    pli: 'pi', // Pali
    pol: 'pl', // Polish
    por: 'pt', // Portuguese
    pus: 'ps', // Pushto; Pashto
    que: 'qu', // Quechua
    roh: 'rm', // Romansh
    rum: 'ro', // Romanian; Moldavian; Moldovan (B)
    ron: 'ro', // Romanian; Moldavian; Moldovan (T)
    run: 'rn', // Rundi
    rus: 'ru', // Russian
    sag: 'sg', // Sango
    san: 'sa', // Sanskrit
    sin: 'si', // Sinhala; Sinhalese
    slo: 'sk', // Slovak (B)
    slk: 'sk', // Slovak (T)
    slv: 'sl', // Slovenian
    sme: 'se', // Northern Sami
    smo: 'sm', // Samoan
    sna: 'sn', // Shona
    snd: 'sd', // Sindhi
    som: 'so', // Somali
    sot: 'st', // Sotho, Southern
    spa: 'es', // Spanish; Castilian
    srd: 'sc', // Sardinian
    srp: 'sr', // Serbian
    ssw: 'ss', // Swati
    sun: 'su', // Sundanese
    swa: 'sw', // Swahili
    swe: 'sv', // Swedish
    tah: 'ty', // Tahitian
    tam: 'ta', // Tamil
    tat: 'tt', // Tatar
    tel: 'te', // Telugu
    tgk: 'tg', // Tajik
    tgl: 'tl', // Tagalog
    tha: 'th', // Thai
    tib: 'bo', // Tibetan (B)
    bod: 'bo', // Tibetan (T)
    tir: 'ti', // Tigrinya
    ton: 'to', // Tonga (Tonga Islands)
    tsn: 'tn', // Tswana
    tso: 'ts', // Tsonga
    tuk: 'tk', // Turkmen
    tur: 'tr', // Turkish
    twi: 'tw', // Twi
    uig: 'ug', // Uighur; Uyghur
    ukr: 'uk', // Urdu is `urd` -> `ur` right below
    urd: 'ur', // Urdu
    uzb: 'uz', // Uzbek
    ven: 've', // Venda
    vie: 'vi', // Vietnamese
    vol: 'vo', // Volapük
    wel: 'cy', // Welsh (B)
    cym: 'cy', // Welsh (T)
    wln: 'wa', // Walloon
    wol: 'wo', // Wolof
    xho: 'xh', // Xhosa
    yid: 'yi', // Yiddish
    yor: 'yo', // Yoruba
    zha: 'za', // Zhuang; Chuang
    zul: 'zu', // Zulu
};

/**
 * Normalizes language tags like "eng", "en-US", or "EN" to a comparable base code ("en").
 */
export function normalizeLangCode(lang?: string | null): string | null {
    if (!lang) return null;
    const cleaned = lang.trim().toLowerCase().replace('_', '-');
    if (!cleaned || cleaned === 'und') return null;

    const primary = cleaned.split('-')[0];
    return ISO_639_2_TO_1[primary] ?? primary;
}

export function matchesPreferredLanguage(
    streamLang?: string | null,
    preferredLang?: string | null
): boolean {
    const a = normalizeLangCode(streamLang);
    const b = normalizeLangCode(preferredLang);
    if (!a || !b) return false;
    return a === b;
}

function formatAudioLabel(stream: MediaStream, fallbackIndex: number): string {
    const lang =
        stream.Language && stream.Language.toLowerCase() !== 'und'
            ? stream.Language.toUpperCase()
            : undefined;
    const codec = stream.Codec?.toUpperCase();
    const channels = stream.Channels
        ? stream.Channels === 6
            ? '5.1'
            : stream.Channels === 8
              ? '7.1'
              : `${stream.Channels}ch`
        : undefined;

    const parts = [lang, codec, channels].filter(Boolean);
    if (parts.length > 0) return parts.join(' · ');
    return stream.DisplayTitle || `Audio #${fallbackIndex + 1}`;
}

function formatSubtitleLabel(stream: MediaStream, fallbackIndex: number): string {
    if (stream.DisplayTitle) return stream.DisplayTitle;

    const parts = [
        stream.Language && stream.Language.toLowerCase() !== 'und'
            ? stream.Language.toUpperCase()
            : null,
        stream.Codec?.toUpperCase(),
        stream.IsForced ? 'Forced' : null,
        stream.IsDefault ? 'Default' : null,
    ].filter(Boolean);

    return parts.length > 0 ? parts.join(' · ') : `Subtitle #${fallbackIndex + 1}`;
}

export function getInitialAudioIndex(
    item: BaseItemDto,
    audioTracks: StreamTrackInfo[],
    userConfiguration: UserConfiguration | undefined
): number | null {
    if (audioTracks.length === 0) return null;

    // check if we have previous audio index selected or not?
    const lastAudioIndex = getLastAudioLanguage(item.Id!);
    if (lastAudioIndex) {
        // check for audio tracks whether last audio index within audio tracks length
        if (audioTracks.length >= lastAudioIndex)
        {
            return audioTracks[lastAudioIndex].index;
        }
    };

    const preferredLang = userConfiguration?.AudioLanguagePreference;
    if (preferredLang) {
        const langMatch = audioTracks.find((track) =>
            matchesPreferredLanguage(track.language, preferredLang)
        );
        if (langMatch) return langMatch.index;
    }

    const defaultTrack = audioTracks.find((track) => track.isDefault);
    if (defaultTrack) return defaultTrack.index;

    return audioTracks[0].index;
}

export function getInitialSubtitleIndex(
    item: BaseItemDto,
    subtitleTracks: StreamTrackInfo[],
    userConfiguration: UserConfiguration | undefined
): number | null {
    if (subtitleTracks.length === 0 || userConfiguration?.SubtitleMode === 'None') {
        return null;
    }

    // check if we have have previous subtitle selected or not?
    const lastSubtitle = getLastSubtitleLanguage(item.Id!);
    if (lastSubtitle !== null) {
        // check if subtitle tracks is within last subtitle index
        if (subtitleTracks.length >= lastSubtitle)
        {
            // return last subtitle
            return subtitleTracks[lastSubtitle].index;
        }
    };

    const preferredLang = userConfiguration?.SubtitleLanguagePreference;
    if (preferredLang) {
        const langMatch = subtitleTracks.find((track) =>
            matchesPreferredLanguage(track.language, preferredLang)
        );
        if (langMatch) return langMatch.index;
    }

    if (userConfiguration?.SubtitleMode === 'OnlyForced') {
        const forcedTrack = subtitleTracks.find((track) => track.isForced);
        if (forcedTrack) return forcedTrack.index;
    }
    
    // check is subtitle mode is always, if we cannot get the default subtitle
    // based on user prefered language, then default it to english.
    if (userConfiguration?.SubtitleMode === 'Always') {
        const englishMatch = subtitleTracks.find((track) =>
            matchesPreferredLanguage(track.language, 'en')
        );
        if (englishMatch) return englishMatch.index;
    }

    if (
        userConfiguration?.SubtitleMode === 'Default' ||
        userConfiguration?.SubtitleMode === 'Always'
    ) {
        const defaultTrack = subtitleTracks.find((track) => track.isDefault);
        if (defaultTrack) return defaultTrack.index;
    }

    if (subtitleTracks.length > 0) {
        return subtitleTracks[0].index;
    }

    return null;
}

export function getStreamSummaries({ item }: { item: BaseItemDto }): MediaStreamSummary {
    const streams: MediaStream[] = item.MediaStreams ?? [];

    const video: string[] = [];
    const audio: string[] = [];
    const subtitles: string[] = [];
    const audioTracks: StreamTrackInfo[] = [];
    const subtitleTracks: StreamTrackInfo[] = [];
    let subtitleIndex = 0;

    const rawContainer = item.Container?.split(',')[0]?.trim().toLowerCase();
    const pathExt = item.Path?.split('.').pop()?.trim().toLowerCase();
    const extension = (rawContainer || (pathExt && pathExt.length <= 5 ? pathExt : undefined))?.toUpperCase();

    streams.forEach((stream, arrayIdx) => {
        if (stream.Type === MediaStreamType.Video) {
            const codec = stream.Codec?.toUpperCase();
            const res = stream.Height
                ? stream.Height >= 2160
                    ? '4K'
                    : stream.Height >= 1080
                      ? '1080p'
                      : `${stream.Height}p`
                : undefined;
            const range =
                stream.VideoRangeType && stream.VideoRangeType !== 'SDR'
                    ? stream.VideoRangeType
                    : undefined;
            const baseLabel = stream.DisplayTitle || [res, codec, range].filter(Boolean).join(' · ');

            if (baseLabel) {
                const bitrateBps = stream.BitRate ?? item.MediaSources?.[0]?.Bitrate;
                const bitrateLabel =
                    bitrateBps && bitrateBps > 0
                        ? `${(bitrateBps / 1_000_000).toFixed(1)} Mbps`
                        : undefined;
                const fullLabel = [baseLabel, extension, bitrateLabel].filter(Boolean).join(' · ');

                if (!video.includes(fullLabel)) {
                    video.push(fullLabel);
                }
            }
        }

        if (stream.Type === MediaStreamType.Audio) {
            const label = formatAudioLabel(stream, arrayIdx);
            if (!audio.includes(label)) {
                audio.push(label);
            }
            audioTracks.push({
                index: stream.Index!,
                label,
                language: stream.Language ?? null,
                codec: stream.Codec ?? null,
                isDefault: Boolean(stream.IsDefault),
                isForced: Boolean(stream.IsForced),
                isExternal: Boolean(stream.IsExternal),
                stream,
            });
        }

        if (stream.Type === MediaStreamType.Subtitle) {
            const baseLabel = formatSubtitleLabel(stream, arrayIdx);
            // Make label unique if two tracks have identical labels (e.g., two "English" tracks)
            const duplicateCount = subtitleTracks.filter((t) => t.label === baseLabel).length;
            const uniqueLabel =
                duplicateCount > 0 ? `${baseLabel} (${duplicateCount + 1})` : baseLabel;

            if (!subtitles.includes(uniqueLabel)) {
                subtitles.push(uniqueLabel);
            }
            subtitleTracks.push({
                index: subtitleIndex,
                label: uniqueLabel,
                language: stream.Language ?? null,
                codec: stream.Codec ?? null,
                isDefault: Boolean(stream.IsDefault),
                isForced: Boolean(stream.IsForced),
                isExternal: Boolean(stream.IsExternal),
                stream,
            });
            subtitleIndex++;
        }
    });

    return {
        video,
        audio,
        subtitles,
        audioTracks,
        subtitleTracks,
    };
}

type MediaSource = NonNullable<BaseItemDto['MediaSources']>[number];

export function useStreamTrackSelection(
    item: BaseItemDto,
    userConfiguration: UserConfiguration | undefined,
    mediaSource?: MediaSource
) {
    const sourceTarget = useMemo<BaseItemDto>(
        () =>
            mediaSource?.MediaStreams?.length
                ? ({
                      ...item,
                      Container: mediaSource.Container ?? item.Container,
                      Path: mediaSource.Path ?? item.Path,
                      MediaSources: [mediaSource],
                      MediaStreams: mediaSource.MediaStreams,
                  } as BaseItemDto)
                : item,
        [item, mediaSource]
    );

    const summary = useMemo(() => getStreamSummaries({ item: sourceTarget }), [sourceTarget]);
    const { video, audioTracks, subtitleTracks } = summary;

    const contextKey = useMemo(() => {
        const audioSig = audioTracks.map((t) => t.index).join(',');
        const subSig = subtitleTracks.map((t) => t.index).join(',');
        return [
            item.Id ?? '',
            mediaSource?.Id ?? '',
            audioSig,
            subSig,
            userConfiguration?.AudioLanguagePreference ?? '',
            userConfiguration?.SubtitleLanguagePreference ?? '',
            userConfiguration?.SubtitleMode ?? '',
        ].join('|');
    }, [item.Id, mediaSource?.Id, audioTracks, subtitleTracks, userConfiguration]);

    const defaultAudioIndex = useMemo(
        () => getInitialAudioIndex(sourceTarget, audioTracks, userConfiguration),
        [sourceTarget, audioTracks, userConfiguration]
    );

    const defaultSubtitleIndex = useMemo(
        () => getInitialSubtitleIndex(sourceTarget, subtitleTracks, userConfiguration),
        [sourceTarget, subtitleTracks, userConfiguration]
    );

    const [audioOverride, setAudioOverride] = useState<{
        key: string;
        value: number | null;
    } | null>(null);

    const [subtitleOverride, setSubtitleOverride] = useState<{
        key: string;
        value: number | null;
    } | null>(null);

    const fallbackAudioIndex = useMemo(() => {
        if (typeof defaultAudioIndex === 'number' && defaultAudioIndex >= 0) {
            return defaultAudioIndex;
        }

        const sourceStreams = mediaSource?.MediaStreams ?? item.MediaStreams ?? [];
        const audioStreams = sourceStreams.filter((s) => s.Type === 'Audio');

        const defaultStream =
            audioStreams.find((s) => s.Index === mediaSource?.DefaultAudioStreamIndex) ??
            audioStreams.find((s) => s.IsDefault) ??
            audioStreams[0];

        return defaultStream?.Index ?? audioTracks[0]?.index ?? null;
    }, [defaultAudioIndex, mediaSource, item.MediaStreams, audioTracks]);

    const selectedAudioIndex =
        audioOverride?.key === contextKey ? audioOverride.value : fallbackAudioIndex;

    const selectedSubtitleIndex =
        subtitleOverride?.key === contextKey ? subtitleOverride.value : defaultSubtitleIndex;

    const setSelectedAudioIndex = (value: number | null) => {
        if (value !== null && item.Id) {
            setLastAudioLanguage(item.Id, value);
        }
        setAudioOverride({ key: contextKey, value });
    };

    const setSelectedSubtitleIndex = (value: number | null) => {
        if (value !== null && item.Id) {
            setLastSubtitleLanguage(item.Id, value);
        }
        setSubtitleOverride({ key: contextKey, value });
    };

    return {
        video,
        audioTracks,
        subtitleTracks,
        selectedAudioIndex,
        setSelectedAudioIndex,
        selectedSubtitleIndex,
        setSelectedSubtitleIndex,
    };
}