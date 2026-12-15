"""Optional regeneration of the offline fleet map.

Usage: python scripts/build-map.py /path/to/unpacked-natural-earth
Use the 1:10m layers listed in lib/geo/README.md. This does not call an API.
Paths are illustrative and are never used for mileage billing or routing.
"""

import argparse
import itertools
import json
import math
from pathlib import Path

import networkx as nx
import shapefile
from shapely.geometry import box, shape, LineString
from shapely import get_parts

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("layers", type=Path)
parser.add_argument(
    "--routes-only", action="store_true",
    help="Regenerate tracks and place labels without changing the basemap.",
)
args = parser.parse_args()
layers = args.layers
output = str(Path(__file__).resolve().parents[1])
bb = (-130, 17, -52, 56)
frame = box(*bb)


def read(name):
    yield from shapefile.Reader(
        str(layers / ("ne_10m_" + name + ".shp"))
    ).iterShapeRecords(bbox=bb)


def project(x, y):
    return (round((x + 84) * 1000), round((39 - y) * 1280))


G = nx.Graph()
m = {}
for layer, typ, tol in [
    ("roads", "road", 0.014),
    ("land", "land", 0.019),
    ("admin_1_states_provinces_lines", "state", 0.007),
    ("rivers_lake_centerlines", "river", 0.022),
    ("lakes", "lake", 0.013),
    ("urban_areas", "city", 0.018),
]:
    if args.routes_only and typ != "road":
        continue
    for row in read(layer):
        dest = typ
        if typ == "road":
            if row.record.type == "Ferry Route":
                continue
            if row.record.expressway:
                dest = "interstate"
        if typ == "river" and row.record.scalerank > 8:
            continue
        if typ == "city" and row.record.area_sqkm < 28:
            continue
        if not row.shape.shapeType:
            continue
        g = shape(row.shape.__geo_interface__)
        if not g.is_valid:
            g = g.buffer(0)
        if not g.intersects(frame):
            continue
        g = g.intersection(frame)
        for a in get_parts(g):
            polygon = a.geom_type == "Polygon"
            if polygon and a.area < 0.002:
                continue
            if not polygon and a.geom_type != "LineString":
                continue
            if typ == "road" and row.record.sov_a3 == "USA":
                pts = [project(x, y) for x, y in a.coords]
                for A, B in itertools.pairwise(pts):
                    if -34500 < A[0] < 5700 and -6000 < A[1] < 15500:
                        G.add_edge(
                            A,
                            B,
                            weight=math.dist(A, B)
                            * (1 if dest == "interstate" else 1.42),
                        )
            if args.routes_only:
                continue
            simple = a.simplify(tol if dest != "interstate" else 0.007)
            path = (
                "M"
                + " ".join(
                    "%s,%s" % project(x, y)
                    for x, y in (simple.exterior.coords if polygon else simple.coords)
                )
                + ("Z" if polygon else "")
            )
            m.setdefault(dest, []).append(path)
    print(layer, flush=True)
m = {key: "".join(v) for key, v in m.items()}
states = dict(
    zip(
        "Alabama Arkansas Arizona Colorado Delaware Florida Georgia Illinois Indiana Iowa Kansas Kentucky Louisiana Maine Maryland Massachusetts Michigan Minnesota Mississippi Missouri Montana Nebraska Nevada Ohio Oklahoma Oregon Pennsylvania Tennessee Texas Virginia Wisconsin Wyoming".split(),
        "AL AR AZ CO DE FL GA IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV OH OK OR PA TN TX VA WI WY".split(),
    )
)
states.update(
    {
        "California": "CA",
        "Utah": "UT",
        "Idaho": "ID",
        "Washington": "WA",
        "Ontario": "ON",
        "New York": "NY",
        "West Virginia": "WV",
        "New Mexico": "NM",
        "North Carolina": "NC",
        "South Carolina": "SC",
        "New Jersey": "NJ",
        "South Dakota": "SD",
        "North Dakota": "ND",
    }
)
places = []
for rec in read("populated_places"):
    r = rec.record
    # Keep small towns on long western interstate stretches (e.g. Van
    # Horn, Tucumcari and Gila Bend) in the position lookup.
    if r.POP_MAX < 13000 and not (
        r.ADM0_A3 == "USA" and -118 < r.LONGITUDE < -92 and 27 < r.LATITUDE < 37
    ):
        continue
    places.append(
        [
            " ".join(r.NAME.split()),
            *project(r.LONGITUDE, r.LATITUDE),
            r.POP_MAX,
            states.get(r.ADM1NAME, r.ADM1NAME),
            r.ADM0_A3,
        ]
    )
# Keep the endpoint keys and coordinates aligned with lib/config.ts.
# The population layer omits some communities. Zero marks supplemental
# labels where the source supplies no population figure.
gateways = {
    "mx_a": (-99.50, 27.50),
    "mx_b": (-106.40, 31.80),
    "calexico": (-115.50, 32.67),
    "otay": (-116.94, 32.55),
    "nogales": (-110.94, 31.34),
    "del_rio": (-100.93, 29.35),
    "eagle_pass": (-100.51, 28.71),
    "tecate": (-116.63, 32.58),
    "windsor": (-83.06, 42.31),
    "port_huron": (-82.43, 42.99),
}
for key, name, state in [
    ("calexico", "Calexico", "CA"),
    ("otay", "Otay Mesa", "CA"),
    ("nogales", "Nogales", "AZ"),
    ("tecate", "Tecate", "CA"),
    ("port_huron", "Port Huron", "MI"),
]:
    places.append([name, *project(*gateways[key]), 0, state, "USA"])
places.sort(key=lambda p: -p[3])
hubs = {
    "detroit": (-83.05, 42.33),
    "indiana": (-86.16, 39.77),
    "darien": (-87.97, 41.75),
    "cincinnati": (-84.51, 39.1),
    "columbus": (-83, 39.96),
    "charlotte": (-80.84, 35.23),
}
# Snap interchanges and small gaps in the simplified highway network
grid = {}
for A in G.nodes:
    x, y = A[0] // 65, A[1] // 65
    for i in range(x - 1, x + 2):
        for j in range(y - 1, y + 2):
            for B in grid.get((i, j), []):
                if math.dist(A, B) < 65 and not G.has_edge(A, B):
                    G.add_edge(A, B, weight=math.dist(A, B) * 1.65)
    grid.setdefault((x, y), []).append(A)
big = max(nx.connected_components(G), key=len)
print(len(G), len(big))
# Natural Earth omits the U.S. end of CA-94/188, the final Detroit
# bridge approaches and short segments east of the I-69/I-94 merge.
# Use a nearby interchange as the end of the routable highway graph.
approaches = {
    "tecate": [
        (-116.319, 32.697), (-116.325, 32.674), (-116.349, 32.663),
        (-116.381, 32.674), (-116.414, 32.671), (-116.448, 32.65),
        (-116.474, 32.642), (-116.493, 32.625), (-116.528, 32.618),
        (-116.571, 32.601), (-116.59, 32.603), (-116.608, 32.594),
        (-116.62, 32.605), (-116.629, 32.596), (-116.625, 32.585),
    ],
    "windsor": [
        (-83.138, 42.327), (-83.116, 42.335), (-83.096, 42.337),
        (-83.092, 42.325), (-83.084, 42.323),
    ],
    "port_huron": [
        (-82.487, 42.974), (-82.474, 42.983), (-82.465, 42.994),
        (-82.459, 43.003), (-82.442, 43.003),
    ],
}
# Illustrative Ambassador Bridge and Windsor terminal connector.
bridge = [
    (-83.077, 42.32), (-83.069, 42.31), (-83.06, 42.305),
    (-83.056, 42.307),
]
downtown_detroit = [
    (-83.056, 42.334), (-83.068, 42.335),
    (-83.08, 42.329), (-83.084, 42.323),
]


def snap(coords):
    point = project(*coords)
    return min(big, key=lambda n: math.dist(n, point))


locations = hubs | gateways
endpoints = {k: project(*v) for k, v in locations.items()}
start = {k: snap(approaches[k][0] if k in approaches else v) for k, v in locations.items()}
charleston = snap((-81.63, 38.35))
# Follow I-8 to the SR-125 approach. Roads on the other side of the
# boundary can be closer in the generalized dataset.
la_mesa = snap((-117.001, 32.777))
routes = {}
pairs = itertools.chain(
    itertools.combinations(hubs, 2),
    itertools.product(hubs, gateways),
)
for A, B in pairs:
    local = (A, B) == ("detroit", "windsor")
    if local:
        path = [project(*p) for p in downtown_detroit]
    else:
        via = []
        if (A, B) == ("detroit", "charlotte"):
            via.append(charleston)
        if B == "otay":
            via.append(la_mesa)
        path = []
        for a, b in itertools.pairwise([start[A], *via, start[B]]):
            path.extend(nx.shortest_path(G, a, b, weight="weight"))
        path.extend(project(*p) for p in approaches.get(B, [])[1:])
    if B == "windsor":
        path.extend(project(*p) for p in bridge)
    tolerance = 1 if local else 6
    line = LineString([endpoints[A], *path, endpoints[B]]).simplify(tolerance)
    if len(line.coords) < 3 or not line.is_simple:
        raise ValueError(f"Check corridor geometry for {A} to {B}")
    print(
        A,
        B,
        round(line.length * 0.054),
        len(line.coords),
        tuple(round(i) for i in line.interpolate(0.54, normalized=True).coords[0]),
    )
    routes[A + ">" + B] = [[int(x), int(y)] for x, y in line.coords]

# Write only after all tracks have passed the geometry check.
geo = output + "/lib/geo/"
if not args.routes_only:
    with open(output + "/public/network.json", "w") as f:
        json.dump(m, f, separators=(",", ":"))
with open(geo + "places.json", "w") as f:
    json.dump(places, f, separators=(",", ":"))
with open(geo + "corridors.json", "w") as f:
    json.dump(routes, f, separators=(",", ":"))
