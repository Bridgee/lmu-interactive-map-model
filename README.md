# LMU Campus Digital Twin

[Open the interactive map](https://bridgee.github.io/lmu-interactive-map-model/).

Explore LMU’s Westchester campus in the browser, in 3D, in 2D or on foot. For official maps and campus directions, see [LMU Campus Maps](https://www.lmu.edu/resources/campusmaps/).

Latest map release: December 26, 2026.

![The whole campus in the 3D view](assets/web/readme/campus-3d.jpg)

## What the map offers

- **Three views.** 3D and 2D from above, and Walk mode with free walking and guided walks.
- **Navigation.** Walking and driving previews between campus places, with an option to avoid mapped steps.
- **Map layers.** Each group has its own switches:
  - Movement network: candidate paths, other mapped roads, driving lanes with one-way directions, shuttle stops
  - Signs and right of way: STOP signs and stop lines, crosswalks, traffic lights, gates, other signs, who goes first at junctions
  - Parking and open spaces: open-air stalls by type, parking lots, garages, plazas and terraces
- **Look inside a garage.** The floors of a parking garage shown apart.
- **Environment.** Season, date, time and weather, and four levels of picture quality for slower devices.
- **Download.** The network, signs, stalls and areas as GeoJSON for GIS software such as QGIS, from the bottom of the Map layers panel.

## Pictures

| | |
|---|---|
| ![2D view with roads, driving lanes and parking stalls](assets/web/readme/campus-2d-layers.jpg)<br>2D view with roads, lanes and parking stalls | ![Walk mode on a guided walk](assets/web/readme/walk.jpg)<br>Walk mode on a guided walk |
| ![The Arc of Time between Life Sciences and Seaver Hall](assets/web/readme/arc-of-time.jpg)<br>The Arc of Time beside the Life Sciences Building | ![Floors of the University Hall garage shown apart](assets/web/readme/garage-floors.jpg)<br>University Hall garage, floors shown apart (schematic) |
| ![Residence halls after sunset](assets/web/readme/evening.jpg)<br>Residence halls after sunset | |

The pictures are taken from this map. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Other sources are listed under Data and credits.

## What to rely on

The model is built from public maps, aerial images, terrain data and photographs. It has not been surveyed on site.

- **Walking** previews end at mapped outdoor points, which can include a shared landing or courtyard. **Avoid steps** skips mapped stairs. Door access, slopes, curb ramps and elevator availability are unverified.
- **Driving** previews to parking areas end at their approaches. Check posted restrictions and permits. The map does not report live occupancy.
- **Lanes** and the paths through junctions are modeled. Where it is not known who goes first at a junction, the map says so.
- **Garage floors** are a schematic, not a floor plan. The arrangement of the spaces is assumed.

## Run it locally

This repository hosts the static web release. Serve it over HTTP and open the root page:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. The 3D view requires WebGL 2.

## Data and credits

- OpenStreetMap-derived data in the published layers credits [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
- Terrain and regional background use credited USGS 3DEP and NAIP imagery, NASA VIIRS Black Marble, Los Angeles County building data, and City of Los Angeles streetlight records as identified in [the sources list](data/sources.csv). Map data and accuracy links to the published layers and source organizations.
- The Chapel models come from the [Iggy the Lion 3D Archive](https://bridgee.github.io/lmu-interactive-map-model/iggy/). The [Three.js MIT license](code/web/vendor/three/LICENSE) accompanies the bundled library.
