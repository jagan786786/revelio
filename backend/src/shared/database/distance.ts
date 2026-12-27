/** SQL for the great-circle distance in km between two rows with latitude and longitude (haversine). */
export const distanceKm = (a: string, b: string): string => `
  2 * 6371 * asin(sqrt(
    power(sin(radians(${a}.latitude - ${b}.latitude) / 2), 2)
    + cos(radians(${b}.latitude)) * cos(radians(${a}.latitude))
      * power(sin(radians(${a}.longitude - ${b}.longitude) / 2), 2)))`;

/** SQL: showroom `s` is in the state of pincode `p`. Prices and road tax are a state's own. */
export const sameState = (s: string, p: string): string => `EXISTS (
    SELECT 1 FROM pincodes sp WHERE sp.pincode = ${s}.pincode AND sp.state_code = ${p}.state_code)`;
