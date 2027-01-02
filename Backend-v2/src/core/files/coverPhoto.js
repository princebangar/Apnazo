/**
 * The cover after an owner saves the photos of their store or outlet. The form says "the first one is the cover", and customers and the
 * partner app's Explore page read it from `coverImage`. undefined = leave the cover alone: the photos are the ones already on file, so a
 * cover an admin chose separately stays. No photos left: a cover that was one of them goes too.
 */
export const coverAfterPhotos = (images, { galleryImages, coverImage } = {}) => {
    const before = galleryImages || [];
    if (images === undefined || JSON.stringify(images) === JSON.stringify(before)) return undefined;
    return images[0] || (before.includes(coverImage) ? '' : coverImage || '');
};
