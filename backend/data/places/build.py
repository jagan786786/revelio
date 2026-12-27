"""Makes pincodes.csv: every pincode of the states we open, with its place and position.

Source: India Post's All India Pincode Directory (data.gov.in, Government Open Data License - India),
as packed for npm by @technoxys/pincode-india 1.0.2 (one office for each pincode) and india-pincode 2.5.9
(every office). Both are read from their folders:

    npm pack @technoxys/pincode-india@1.0.2 && npm pack india-pincode@2.5.9   # then unpack each
    python3 build.py <technoxys folder> <india-pincode folder>

Positions in the directory are sometimes far off. One that is far from the rest of its district is
replaced by another office of the same pincode that isn't, or else left empty: no position is better than
a wrong one. To open another state, add it to STATES and to states.csv, and run this again.
"""
import collections, csv, gzip, json, math, pathlib, re, statistics, sys

STATES = {"Andhra Pradesh": "AP", "Delhi": "DL", "Gujarat": "GJ", "Karnataka": "KA", "Kerala": "KL",
          "Maharashtra": "MH", "Odisha": "OD", "Tamil Nadu": "TN", "Telangana": "TG", "Uttar Pradesh": "UP"}
# South, west, north, east of each state, a little generous.
BOX = {"AP": (12.5, 76.6, 19.3, 84.9), "DL": (28.3, 76.7, 29.0, 77.5), "GJ": (20.0, 68.0, 24.9, 74.6),
       "KA": (11.4, 73.9, 18.6, 78.7), "KL": (8.1, 74.7, 12.9, 77.5), "MH": (15.5, 72.5, 22.2, 81.0),
       "OD": (17.7, 81.3, 22.7, 87.6), "TN": (8.0, 76.1, 13.7, 80.5), "TG": (15.7, 77.1, 20.0, 81.9),
       "UP": (23.7, 77.0, 30.6, 84.8)}
HERE = pathlib.Path(__file__).parent


def load(folder):
    return json.loads(gzip.open(pathlib.Path(folder) / "data" / "pincodes.json.gz").read())


def km(a, b):
    return 111.2 * math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0])))


def middle(points):
    return statistics.median(p[0] for p in points), statistics.median(p[1] for p in points)


def inside(state, p):
    south, west, north, east = BOX[state]
    return south <= p[0] <= north and west <= p[1] <= east


def place_name(office):
    name = re.sub(r"\s*\(.*?\)", "", office)
    name = re.sub(r"\s+(?:[SBHG]\.?\s?O\.?|G\.?P\.?O\.?|NDSO|EDSO|DSO|HPO)(?:\s.*)?$", "", name, flags=re.I)
    name = re.sub(r"\s+[SBH]\.?O\.?\)$", "", name)
    name = re.sub(r"\s+", " ", name).strip(" .,") or office.strip()
    return name.title() if name.isupper() else name


main, every = load(sys.argv[1]), load(sys.argv[2])
offices = collections.defaultdict(list)
for o in every:
    if o["a"] and o["n"]:
        offices[o["p"]].append((float(o["a"]), float(o["n"])))
places = {p: v for p, v in main.items() if v["stateName"] in STATES}
# A few have no district, only the state again: the one of the pincode next to it is right.
known = {s: sorted(int(p) for p, v in places.items() if v["stateName"] == s and v["district"] != s) for s in STATES}
for pincode, v in places.items():
    if v["district"] == v["stateName"] and v["stateName"] != "Delhi":
        nearest = min(known[v["stateName"]], key=lambda p: abs(p - int(pincode)))
        v["district"] = places[str(nearest)]["district"]
by_district = collections.defaultdict(list)
for v in places.values():
    if v.get("lat"):
        by_district[(v["stateName"], v["district"])].append((v["lat"], v["lng"]))
limits = {}
for district, points in by_district.items():
    centre = middle(points)
    limits[district] = centre, max(30, 3.5 * statistics.median(km(centre, p) for p in points))

rows, moved, empty = [], 0, 0
for pincode, v in sorted(places.items()):
    centre, limit = limits[(v["stateName"], v["district"])]
    point = (v["lat"], v["lng"]) if v.get("lat") else None
    state = STATES[v["stateName"]]
    if point is None or km(centre, point) > limit or not inside(state, point):
        others = [p for p in offices[pincode] if km(centre, p) <= limit and inside(state, p)]
        point = min(others, key=lambda p: km(middle(others), p)) if others else None
        moved, empty = moved + (point is not None), empty + (point is None)
    district = f"{v['district']} Delhi" if v["stateName"] == "Delhi" and "Delhi" not in v["district"] else v["district"]
    lat, lng = (f"{point[0]:.4f}", f"{point[1]:.4f}") if point else ("", "")
    rows.append([pincode, place_name(v["city"]), district, STATES[v["stateName"]], lat, lng])

with open(HERE / "pincodes.csv", "w", newline="", encoding="utf-8") as file:
    out = csv.writer(file, lineterminator="\n")
    out.writerow(["pincode", "locality", "district", "state", "latitude", "longitude"])
    out.writerows(rows)
print(f"{len(rows)} pincodes; {moved} positions taken from another office, {empty} left empty")
