import { Star } from "lucide-react";

const StarRating = ({ rating }: { rating: number }) => {
    // Normalize 0–10 ratings down to 0–5 and clamp to [0, 5]
    let normalized = rating;
    while (normalized > 5) {
        normalized = normalized / 2;
    }
    normalized = Math.max(0, Math.min(5, normalized));

    const size = 14;
    const fullStars = Math.floor(normalized);
    const remainder = normalized - fullStars;
    const hasPartialStar = remainder > 0 && fullStars < 5;
    const emptyStars = 5 - fullStars - (hasPartialStar ? 1 : 0);

    const stars = [];

    for (let i = 0; i < fullStars; i++) {
        stars.push(
            <Star
                key={`full-${i}`}
                size={size}
                fill="var(--color-mystar)"
                color="var(--color-mystar)"
            />
        );
    }

    if (hasPartialStar) {
        const fillPercent = Math.round(remainder * 100);
        stars.push(
            <span
                key="partial"
                className="relative inline-flex shrink-0"
                style={{ width: `${size}px`, height: `${size}px` }}
            >
                {/* Base outline star */}
                <Star
                    size={size}
                    fill="none"
                    color="var(--color-mystar)"
                />
                {/* Clipped filled star */}
                <span
                    className="absolute inset-y-0 left-0 overflow-hidden"
                    style={{ width: `${fillPercent}%` }}
                >
                    <Star
                        size={size}
                        fill="var(--color-mystar)"
                        color="var(--color-mystar)"
                    />
                </span>
            </span>
        );
    }

    for (let i = 0; i < emptyStars; i++) {
        stars.push(
            <Star
                key={`empty-${i}`}
                size={size}
                fill="none"
                color="var(--color-mystar)"
            />
        );
    }

    return (
        <div className="flex items-center gap-1">
            {stars}
            <span className="px-1 text-gray-300">
                {normalized.toFixed(1)}
            </span>
        </div>
    );
};

export default StarRating;