export type RatingTier =
    | "kids"
    | "guidance"
    | "teen"
    | "mature"
    | "adult"
    | "unrated";

export interface RatingPresentation {
    canonical: string;
    tier: RatingTier;
    /** Hex accent color */
    hex: string;
    /** Ready-to-use inline CSSProperties for a dark-mode badge */
    style: {
        backgroundColor: string;
        color: string;
        borderColor: string;
    };
}

const TIER_STYLES: Record<
    RatingTier,
    {
        hex: string;
        style: RatingPresentation["style"]
    }
> = {
    kids: {
        hex: "#10b981",
        style: {
            backgroundColor: "rgba(16, 185, 129, 0.15)",
            color: "#6ee7b7",
            borderColor: "rgba(16, 185, 129, 0.4)",
        },
    },
    guidance: {
        hex: "#0ea5e9",
        style: {
            backgroundColor: "rgba(14, 165, 233, 0.15)",
            color: "#7dd3fc",
            borderColor: "rgba(14, 165, 233, 0.4)",
        },
    },
    teen: {
        hex: "#f59e0b",
        style: {
            backgroundColor: "rgba(245, 158, 11, 0.15)",
            color: "#fcd34d",
            borderColor: "rgba(245, 158, 11, 0.4)",
        },
    },
    mature: {
        hex: "#f97316",
        style: {
            backgroundColor: "rgba(249, 115, 22, 0.15)",
            color: "#fdba74",
            borderColor: "rgba(249, 115, 22, 0.4)",
        },
    },
    adult: {
        hex: "#f43f5e",
        style: {
            backgroundColor: "rgba(244, 63, 94, 0.15)",
            color: "#fda4af",
            borderColor: "rgba(244, 63, 94, 0.4)",
        },
    },
    unrated: {
        hex: "#71717a",
        style: {
            backgroundColor: "rgba(113, 113, 122, 0.15)",
            color: "#d4d4d8",
            borderColor: "rgba(113, 113, 122, 0.4)",
        },
    },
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
    // Kids / General (Green)
    G: { canonical: "G", tier: "kids" },
    U: { canonical: "G", tier: "kids" },
    FSK0: { canonical: "G", tier: "kids" },
    "0": { canonical: "G", tier: "kids" },
    APPROVED: { canonical: "G", tier: "kids" },
    PASSED: { canonical: "G", tier: "kids" },
    TVY: { canonical: "TV-Y", tier: "kids" },
    TVG: { canonical: "TV-G", tier: "kids" },

    // Parental Guidance (Blue)
    PG: { canonical: "PG", tier: "guidance" },
    FSK6: { canonical: "PG", tier: "guidance" },
    "6": { canonical: "PG", tier: "guidance" },
    TVPG: { canonical: "TV-PG", tier: "guidance" },
    TVY7: { canonical: "TV-Y7", tier: "guidance" },
    TVY7FV: { canonical: "TV-Y7-FV", tier: "guidance" },

    // Teens 12–14 (Amber / Yellow)
    PG12: { canonical: "PG-12", tier: "teen" },
    "12": { canonical: "PG-12", tier: "teen" },
    "12A": { canonical: "PG-12", tier: "teen" },
    FSK12: { canonical: "PG-12", tier: "teen" },
    PG13: { canonical: "PG-13", tier: "teen" },
    "13": { canonical: "PG-13", tier: "teen" },
    "14A": { canonical: "14A", tier: "teen" },
    TV14: { canonical: "TV-14", tier: "teen" },

    // Mature Teens 15–16 (Orange)
    "15": { canonical: "15+", tier: "mature" },
    MA15: { canonical: "15+", tier: "mature" },
    R15: { canonical: "15+", tier: "mature" },
    "16": { canonical: "16+", tier: "mature" },
    FSK16: { canonical: "16+", tier: "mature" },
    NC16: { canonical: "NC16", tier: "mature" },

    // Restricted / Adult 17–21+ (Red / Crimson)
    R: { canonical: "R", tier: "adult" },
    M18: { canonical: "M18", tier: "adult" },
    "18": { canonical: "R18+", tier: "adult" },
    "18A": { canonical: "R18+", tier: "adult" },
    R18: { canonical: "R18+", tier: "adult" },
    FSK18: { canonical: "R18+", tier: "adult" },
    NC17: { canonical: "NC-17", tier: "adult" },
    R21: { canonical: "R21", tier: "adult" },
    TVMA: { canonical: "TV-MA", tier: "adult" },
    X18: { canonical: "X18+", tier: "adult" },
    X: { canonical: "X18+", tier: "adult" },
    XXX: { canonical: "X18+", tier: "adult" },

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
        return { canonical: "NR", tier: "unrated", ...TIER_STYLES.unrated };
    }

    const key = toLookupKey(rawRating);
    const match = CANONICAL_MAP[key];

    if (match) {
        return {
        canonical: match.canonical,
        tier: match.tier,
        ...TIER_STYLES[match.tier],
        };
    }

    return {
        canonical: rawRating.trim().toUpperCase(),
        tier: "unrated",
        ...TIER_STYLES.unrated,
    };
}
