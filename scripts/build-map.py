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
layers = parser.parse_args().layers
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
            if typ == "road":
                pts = [project(x, y) for x, y in a.coords]
                for A, B in itertools.pairwise(pts):
                    if -26000 < A[0] < 5700 and -6000 < A[1] < 15500:
                        G.add_edge(
                            A,
                            B,
                            weight=math.dist(A, B)
                            * (1 if dest == "interstate" else 1.42),
                        )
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
    if r.POP_MAX < 13000:
        continue
    places.append(
        [
            r.NAME,
            *project(r.LONGITUDE, r.LATITUDE),
            r.POP_MAX,
            states.get(r.ADM1NAME, r.ADM1NAME),
        ]
    )
places.sort(key=lambda p: -p[3])
geo = output + "/lib/geo/"
with open(output + "/public/network.json", "w") as f:
    json.dump(m, f, separators=(",", ":"))
with open(geo + "places.json", "w") as f:
    json.dump(places, f, separators=(",", ":"))
hubs = {
    "detroit": (-83.05, 42.33),
    "indiana": (-86.16, 39.77),
    "darien": (-87.97, 41.75),
    "cincinnati": (-84.51, 39.1),
    "columbus": (-83, 39.96),
    "charlotte": (-80.84, 35.23),
    "mx_a": (-99.5, 27.5),
    "mx_b": (-106.4, 31.8),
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
hub = {k: project(*v) for k, v in hubs.items()}
start = {k: min(big, key=lambda n: math.dist(n, v)) for k, v in hub.items()}
print(start)
routes = {}
for A, B in itertools.combinations(hub.keys(), 2):
    if "mx" in A:
        continue
    via = []
    if A == "detroit" and B == "charlotte":
        via = [min(big, key=lambda n: math.dist(n, project(-81.63, 38.35)))]
    path = []
    for a, b in itertools.pairwise([start[A], *via, start[B]]):
        path.extend(nx.shortest_path(G, a, b, weight="weight"))
    line = LineString([hub[A], *path, hub[B]]).simplify(6)
    print(
        A,
        B,
        round(line.length * 0.054),
        len(line.coords),
        tuple(round(i) for i in line.interpolate(0.54, normalized=True).coords[0]),
    )
    routes[A + ">" + B] = [[int(x), int(y)] for x, y in line.coords]
with open(geo + "corridors.json", "w") as f:
    json.dump(routes, f, separators=(",", ":"))
