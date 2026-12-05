import { Star, StarHalf } from "lucide-react";

const StarRating = ({ rating }: { rating: number }) => {
    // rating should be between 1-5, if it's not, we should clamp it to that range.
    while (rating > 5) {
        rating = rating / 2;
    }

    const stars = [];
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating - fullStars >= 0.5;

    for (let i = 0; i < fullStars; i++) {
        stars.push(<Star key={i} fill="var(--color-mystar)" color="var(--color-mystar)" size={14} />);
    }

    if (hasHalfStar) {
        stars.push(<StarHalf key="half" fill="var(--color-mystar)" color="var(--color-mystar)" size={14} />);
    }

    return (
        <div className="flex items-center gap-1">
            {stars}
            <span className="text-gray-300 px-1">
                {rating.toFixed(1)}
            </span>
        </div>
    );
}

export default StarRating;