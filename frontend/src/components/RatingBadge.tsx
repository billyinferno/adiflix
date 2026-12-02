import { standardizeRating, withBasePath } from "@pelagica/core";

const RatingBadge = ({
    rating,
}:{
    rating: string | null | undefined;
}) => {
    // get the rating image based on the rating value
    const standardizedRating = standardizeRating(rating);

    // check if we got a valid rating image for both desktop and mobile, if not return null
    if (!standardizedRating.desktop || !standardizedRating.mobile) {
        return null;
    }

    // return the div with the rating image, using a picture element to serve different images for mobile and desktop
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
};

export default RatingBadge;