/**
 * ENGINE (pure): is this a GSTIN somebody could have? Two digits for the state, the PAN, a digit for
 * the registration, "Z", and a check digit over the rest. It catches typing mistakes and made-up
 * numbers; whether it is active, and theirs, only the GST portal says.
 */
const SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Base 36: every second digit doubled, the digits of each product added up. */
function checkDigit(first14: string): string {
  const sum = Array.from(first14).reduce((total, character, index) => {
    const product = DIGITS.indexOf(character) * (index % 2 === 0 ? 1 : 2);
    return total + Math.floor(product / 36) + (product % 36);
  }, 0);
  return DIGITS[(36 - (sum % 36)) % 36] ?? "";
}

export const isGstin = (text: string): boolean =>
  SHAPE.test(text) && checkDigit(text.slice(0, 14)) === text[14];
