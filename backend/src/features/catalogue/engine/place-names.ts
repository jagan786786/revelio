/** Cities people still call by another name than India Post's directory does. */
const ALSO: Readonly<Record<string, readonly string[]>> = {
  ahmedabad: ["ahmadabad"],
  allahabad: ["prayagraj"],
  bangalore: ["bengaluru"],
  baroda: ["vadodara"],
  belgaum: ["belagavi"],
  bombay: ["mumbai"],
  calicut: ["kozhikode"],
  cochin: ["kochi", "ernakulam"],
  kochi: ["ernakulam"],
  gulbarga: ["kalaburagi"],
  hubli: ["hubballi", "dharwad"],
  madras: ["chennai"],
  mangalore: ["mangaluru", "dakshina kannada"],
  mysore: ["mysuru"],
  noida: ["gautam buddha nagar"],
  poona: ["pune"],
  quilon: ["kollam"],
  trichur: ["thrissur"],
  trichy: ["tiruchirappalli"],
  trivandrum: ["thiruvananthapuram"],
  vizag: ["visakhapatnam", "visakhapatanam"],
};

/** What somebody typed, with the names the directory may have it under. */
export function placeNames(typed: string): string[] {
  const name = typed.trim().toLowerCase().replace(/\s+/g, " ");
  // From four letters on also while typing: "banga" is on its way to "bangalore".
  const known = Object.entries(ALSO).filter(
    ([also]) => also === name || (name.length >= 4 && also.startsWith(name)),
  );
  return [...new Set([name, ...known.flatMap(([, names]) => names)])];
}
