import { standardizeRating, withBasePath } from "@pelagica/core";

const RatingBadge = ({
    rating,
}:{
    rating: string | null | undefined;
}) => {
    // get the rating image based on the rating value
    const standardizedRating = standardizeRating(rating);

    // return the div with the rating image, using a picture element to serve different images for mobile and desktop
    if (standardizedRating.desktop && standardizedRating.mobile) {
        return (
            <picture>
                <source
                    media="(min-width: 640px)"
                    srcSet={withBasePath('/ratings/' + standardizedRating.desktop!)}
                />
                <img
                    src={withBasePath('/ratings/' + standardizedRating.mobile!)}
                    alt={rating || 'Rating'}
                    className="h-9 sm:h-10 w-auto object-contain"
                />
            </picture>
        );
    }
    else if (standardizedRating.desktop && !standardizedRating.mobile) {
        return (
            <img
                src={withBasePath('/ratings/' + standardizedRating.desktop!)}
                alt={rating || 'Rating'}
                className="h-9 sm:h-10 w-auto object-contain"
            />
        );
    }
    else if (!standardizedRating.desktop && standardizedRating.mobile) {
        return (
            <img
                src={withBasePath('/ratings/' + standardizedRating.mobile!)}
                alt={rating || 'Rating'}
                className="h-9 sm:h-10 w-auto object-contain"
            />
        );
    }
    return null;
};

export default RatingBadge;