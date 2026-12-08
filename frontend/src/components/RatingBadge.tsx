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
            <picture className="block w-full max-w-[300px]">
                <source
                    media="(min-width: 1250px)"
                    srcSet={withBasePath('/ratings/' + standardizedRating.desktop)}
                />
                <img
                    src={withBasePath('/ratings/' + standardizedRating.mobile)}
                    alt={rating || 'Rating'}
                    className="rounded-md w-full max-w-[300px] max-h-[35px] min-[1250px]:max-h-none h-auto object-contain object-right"
                />
            </picture>
        );
    }

    if (standardizedRating.desktop) {
        return (
            <img
                src={withBasePath('/ratings/' + standardizedRating.desktop)}
                alt={rating || 'Rating'}
                className="rounded-md w-full max-w-[300px] max-h-[35px] min-[1250px]:max-h-none h-auto object-contain object-right"
            />
        );
    }

    if (standardizedRating.mobile) {
        return (
            <img
                src={withBasePath('/ratings/' + standardizedRating.mobile)}
                alt={rating || 'Rating'}
                className="rounded-md w-full max-w-[300px] max-h-[35px] min-[1250px]:max-h-none h-auto object-contain object-right"
            />
        );
    }

    return null;
};

export default RatingBadge;