# Local map assets

The browser uses Canvas and a local map. There is no tile service, API key, device location request, traffic service or route solver at runtime. Geometry is derived from [Natural Earth](https://www.naturalearthdata.com/), which makes its layers available in the [public domain](https://www.naturalearthdata.com/about/terms-of-use/).

The build uses the following Natural Earth 1:10m source layers at the listed revisions. The names match the unzipped shapefiles, with a common `ne_10m_` prefix.

| Layer | Revision | Feature |
| --- | --- | --- |
| roads | 5.0.0 | Main roads, expressways and the offline corridor graph |
| admin_1_states_provinces_lines | 5.1.0 | State and provincial boundaries |
| land | 5.1.1 | Coastlines and land |
| lakes | 5.0.0 | Lakes |
| rivers_lake_centerlines | 5.0.0 | Rivers |
| populated_places | 5.1.2 | City names and approximate nearest-place label |
| urban_areas | 4.1.0 | Urban extent |

## Regeneration

The outputs are checked in. Only someone changing the map needs Python. To regenerate, extract the seven [cultural](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/) and [physical](https://www.naturalearthdata.com/downloads/10m-physical-vectors/) datasets with their sidecar files in a common folder. In a throwaway Python environment with Python 3.14 run the following from the repository root.

```sh
python -m pip install networkx==3.7 pyshp==3.2.0 shapely==2.2.0
python scripts/build-map.py /path/to/layers
pnpm test
```

The generator clips the layers to part of North America, projects coordinates onto a fixed local grid, simplifies linework and joins nearby gaps in the road graph. It favors expressways, pins the six demo hubs and two placeholder crossings, and sends Detroit–Charlotte via the Charleston area for the seeded truck example. A change to hub IDs or their geography requires updating the generator and regenerating the assets.

- `public/network.json` holds vector paths for the basemap.
- `places.json` holds the labels.
- `corridors.json` holds one direction per corridor. `routes.ts` reverses tracks when required and interpolates position by distance.

The playback represents plausible movement between synthetic pickup and delivery times. Empty units follow illustrative return trips. Breaks, weather, road restrictions, current traffic and customs delays are outside the model. Map distances never drive a financial calculation. Load mileage and simulated PC Miler records supply the business measures. The map is unsuitable for routing trucks or making compliance decisions.
