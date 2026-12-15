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

For an update limited to routes and place names, only the `roads` and `populated_places` layers are required. Run `python scripts/build-map.py --routes-only /path/to/layers`. Keep the IDs and coordinates in the generator aligned with `config.hubs` and `config.crossings` in `lib/config.ts`.

## Offline coverage

The six dispatch hubs connect to one another and to ten gateways along the US borders with Mexico and Canada. This yields 15 domestic and 60 gateway tracks. Actual demo loads use a subset of those pairs. The hub pairings, freight volumes and timing are simulated.

The generator clips the layers to part of North America, projects coordinates onto a fixed local grid and joins nearby gaps in the road graph. It favors US expressways and keeps the Detroit–Charlotte example near Charleston, WV. The Otay Mesa track follows I-8 toward SR-125. The final approaches to Tecate, Port Huron and Windsor include illustrative waypoints where the source omits local roads. The short Detroit–Windsor trip uses a separate bridge approach so it stays within the metro area.

- `public/network.json` holds vector paths for the basemap.
- `places.json` stores each label as `[name, x, y, population, state, country]`. Zero population indicates a supplemental gateway label. The location lookup includes small towns on western routes and keeps US approaches from showing a nearby city across the border.
- `corridors.json` holds one direction per corridor. `routes.ts` caches the distances for each requested direction and interpolates positions using binary search. Only dispatch hubs participate in empty return trips.

The playback represents plausible movement between synthetic pickup and delivery times. Empty units follow illustrative return trips. Breaks, weather, road restrictions, current traffic and customs delays are outside the model. Map distances never drive a financial calculation. Load mileage and simulated PC Miler records supply the business measures. The map is unsuitable for routing trucks or making compliance decisions.
