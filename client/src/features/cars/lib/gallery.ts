import { PHOTO_VIEWS, type CarPhoto, type PhotoView } from "@/services/fairquote";

export type GalleryTab = { view: PhotoView; photos: CarPhoto[] };

/** Outside, inside, and the 360° views: only those there is something of. */
export const galleryTabs = (photos: readonly CarPhoto[]): GalleryTab[] =>
  PHOTO_VIEWS.map((view) => ({
    view,
    photos: photos.filter((photo) => photo.view === view),
  })).filter((tab) => tab.photos.length > 0);
