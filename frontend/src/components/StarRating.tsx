import { Star } from "lucide-react";

const rating10ToStarsPower = (rating10: number, exponent = 1.4): number => {
    const normalized = Math.max(0, Math.min(1, rating10 / 10));
    return 5 * Math.pow(normalized, exponent);
};

const StarRating = ({ rating }: { rating: number }) => {
    const clampedRating = Math.max(0, Math.min(10, rating));
    // rating is on a 0-10 scale; normalize to a 5-star scale using power curve
    const normalized = rating10ToStarsPower(clampedRating);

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
            {/* Mobile (< 640px): single star + actual rating */}
            <div className="flex items-center gap-1 sm:hidden">
                <Star
                    size={size}
                    fill="var(--color-mystar)"
                    color="var(--color-mystar)"
                    className="shrink-0"
                />
                <span className="px-0.5 text-gray-300">
                    {clampedRating.toFixed(1)}
                </span>
            </div>

            {/* Desktop / Tablet (>= 640px): full 5-star power curve + / 10 */}
            <div className="hidden items-center gap-1 sm:flex">
                {stars}
                <span className="px-1 text-gray-300">
                    {clampedRating.toFixed(1)} / 10
                </span>
            </div>
        </div>
    );
};

export default StarRating;