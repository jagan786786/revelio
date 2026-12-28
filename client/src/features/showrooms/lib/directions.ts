/** A map of the showroom, opened in the visitor's own maps app. */
export const directionsHref = ({ latitude, longitude }: { latitude: number; longitude: number }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${String(latitude)},${String(longitude)}`;
