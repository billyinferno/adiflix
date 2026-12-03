export type RatingTier =
    | "mpa_g"
    | "mpa_pg"
    | "mpa_pg13"
    | "mpa_r"
    | "mpa_nc17"
    | "mpa_x"
    | "tv_y"
    | "tv_y7"
    | "tv_y7fv"
    | "tv_g"
    | "tv_pg"
    | "tv_14"
    | "tv_ma"
    | "unrated";

export interface RatingPresentation {
    canonical: string;
    tier: RatingTier;
    desktop: string | null;
    mobile: string | null;
}

const TIER_IMAGES: Record<
    RatingTier,
    {
        desktop: string | null;
        mobile: string | null;
    }
> = {
    mpa_g: {
        desktop: "MPA_G_RATING_block.png",
        mobile: "MPA_G_RATING.png",
    },
    mpa_pg: {
        desktop: "MPA_PG_RATING_block.png",
        mobile: "MPA_PG_RATING.png",
    },
    mpa_pg13: {
        desktop: "MPA_PG13_RATING_block.png",
        mobile: "MPA_PG13_RATING.png",
    },
    mpa_r: {
        desktop: "MPA_R_RATING_block.png",
        mobile: "MPA_R_RATING.png",
    },
    mpa_nc17: {
        desktop: "MPA_NC17_RATING_block.png",
        mobile: "MPA_NC17_RATING.png",
    },
    mpa_x: {
        desktop: "MPA_NC17_RATING_block.svg",
        mobile: "MPA_NC17_RATING_block.svg",
    },
    tv_y: {
        desktop: "TVY_block.jpg",
        mobile: "TVY_icon.svg",
    },
    tv_y7: {
        desktop: "TVY7_block.jpg",
        mobile: "TVY7_icon.svg",
    },
    tv_y7fv: {
        desktop: "TVY7FV_block.jpg",
        mobile: "TVY7FV_icon.svg",
    },
    tv_g: {
        desktop: "TVG_block.jpg",
        mobile: "TVG_icon.svg",
    },
    tv_pg: {
        desktop: "TVPG_block.jpg",
        mobile: "TVPG_icon.svg",
    },
    tv_14: {
        desktop: "TV14_block.jpg",
        mobile: "TV14_icon.svg",
    },
    tv_ma: {
        desktop: "TVMA_block.jpg",
        mobile: "TVMA_icon.svg",
    },
    unrated: {
        desktop: "NOTRATED_block.png",
        mobile: "NOTRATED.png",
    }
};

/**
 * Strips country prefixes, whitespace, and punctuation differences
 * to produce a compact lookup key (e.g., "SG-PG13" -> "PG13", "R18+" -> "R18").
 */
function toLookupKey(raw: string): string {
    const normalized = raw
        .trim()
        .toUpperCase()
        // Normalize Unicode dashes
        .replace(/[\u2010-\u2015\u2212]/g, "-")
        // Strip leading "RATED " or "CERTIFIED " words (e.g., "RATED PG-13" -> "PG-13")
        .replace(/^(?:RATED|CERTIFIED)[\s:-]+/, '')
        // Strip 2- or 3-letter country prefixes, EXCEPT "TV-" / "TV_" / "TV:"
        .replace(/^(?!TV[-_:])[A-Z]{2,3}[-_:]/, "");

    const alnum = normalized.replace(/[^A-Z0-9]/g, "");

    // Handle TV ratings with descriptors (e.g., "TVMALSV" -> "TVMA", keep "TVY7FV")
    const tvMatch = alnum.match(/^TV(Y7FV|Y7|Y|G|PG|14|MA)/);
    if (tvMatch) {
        return `TV${tvMatch[1]}`;
    }

    return alnum;
}

const CANONICAL_MAP: Record<string, { canonical: string; tier: RatingTier }> = {
    // MPAA
    G: { canonical: "G", tier: "mpa_g" },
    U: { canonical: "G", tier: "mpa_g" },
    FSK0: { canonical: "G", tier: "mpa_g" },
    "0": { canonical: "G", tier: "mpa_g" },
    APPROVED: { canonical: "G", tier: "mpa_g" },
    PASSED: { canonical: "G", tier: "mpa_g" },

    PG: { canonical: "PG", tier: "mpa_pg" },
    FSK6: { canonical: "PG", tier: "mpa_pg" },
    "6": { canonical: "PG", tier: "mpa_pg" },

    PG12: { canonical: "PG-12", tier: "mpa_pg13" },
    "12": { canonical: "PG-12", tier: "mpa_pg13" },
    "12A": { canonical: "PG-12", tier: "mpa_pg13" },
    FSK12: { canonical: "PG-12", tier: "mpa_pg13" },
    PG13: { canonical: "PG-13", tier: "mpa_pg13" },
    "13": { canonical: "PG-13", tier: "mpa_pg13" },
    "14A": { canonical: "14A", tier: "mpa_pg13" },

    "15": { canonical: "15+", tier: "mpa_r" },
    MA15: { canonical: "15+", tier: "mpa_r" },
    R15: { canonical: "15+", tier: "mpa_r" },
    "16": { canonical: "16+", tier: "mpa_r" },
    FSK16: { canonical: "16+", tier: "mpa_r" },
    R: { canonical: "R", tier: "mpa_r" },
    M18: { canonical: "M18", tier: "mpa_r" },
    "18": { canonical: "R18+", tier: "mpa_r" },
    "18A": { canonical: "R18+", tier: "mpa_r" },
    R18: { canonical: "R18+", tier: "mpa_r" },
    FSK18: { canonical: "R18+", tier: "mpa_r" },

    NC16: { canonical: "NC16", tier: "mpa_nc17" },
    NC17: { canonical: "NC-17", tier: "mpa_nc17" },
    R21: { canonical: "R21", tier: "mpa_nc17" },

    X18: { canonical: "X18+", tier: "mpa_x" },
    X: { canonical: "X18+", tier: "mpa_x" },
    XXX: { canonical: "X18+", tier: "mpa_x" },

    // TV
    TVY: { canonical: "TV-Y", tier: "tv_y" },
    TVG: { canonical: "TV-G", tier: "tv_g" },
    TVPG: { canonical: "TV-PG", tier: "tv_pg" },
    TVY7: { canonical: "TV-Y7", tier: "tv_y7" },
    TVY7FV: { canonical: "TV-Y7-FV", tier: "tv_y7fv" },
    TV14: { canonical: "TV-14", tier: "tv_14" },
    TVMA: { canonical: "TV-MA", tier: "tv_ma" },

    // Unrated (Neutral Slate)
    NR: { canonical: "NR", tier: "unrated" },
    UR: { canonical: "NR", tier: "unrated" },
    UNRATED: { canonical: "NR", tier: "unrated" },
    NOTRATED: { canonical: "NR", tier: "unrated" },
};

/**
 * Standardizes a Jellyfin BaseItemDto.OfficialRating into a canonical rating string.
 */
export function standardizeRating(
    rawRating?: string | null,
): RatingPresentation {
    if (!rawRating || !rawRating.trim()) {
        return { canonical: "NR", tier: "unrated", ...TIER_IMAGES.unrated };
    }

    const key = toLookupKey(rawRating);
    const match = CANONICAL_MAP[key];

    if (match) {
        return {
            canonical: match.canonical,
            tier: match.tier,
            ...TIER_IMAGES[match.tier],
        };
    }

    return {
        canonical: rawRating.trim().toUpperCase(),
        tier: "unrated",
        ...TIER_IMAGES.unrated,
    };
}
