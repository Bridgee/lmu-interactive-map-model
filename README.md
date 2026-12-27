# LMU Campus Digital Twin

[Open the interactive map](https://bridgee.github.io/lmu-interactive-map-model/).

Explore LMU’s Westchester campus in the browser, in 3D, in 2D or on foot. For official maps and campus directions, see [LMU Campus Maps](https://www.lmu.edu/resources/campusmaps/).

Latest map release: December 26, 2026.

<img src="https://bridgee.github.io/lmu-interactive-map-model/assets/web/readme/campus.jpg" alt="The whole LMU Westchester campus in the 3D view">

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

<img src="https://bridgee.github.io/lmu-interactive-map-model/assets/web/readme/mascots.jpg" alt="Eight versions of the LMU lion mascot in front of Sacred Heart Chapel">

LMU’s lion mascot in eight versions, from 1923 to 2025. The exhibit in front of Sacred Heart Chapel exists only in this map.

<table>
<tr>
<td width="50%"><img src="https://bridgee.github.io/lmu-interactive-map-model/assets/web/readme/third-person.jpg" alt="Iggy the Lion walks toward Alumni Mall in third person"><br>Walk mode in third person, with a choice of eight mascots</td>
<td width="50%"><img src="https://bridgee.github.io/lmu-interactive-map-model/assets/web/readme/sacred-heart-chapel.jpg" alt="Sacred Heart Chapel and its tower"><br>Sacred Heart Chapel</td>
</tr>
<tr>
<td width="50%"><img src="https://bridgee.github.io/lmu-interactive-map-model/assets/web/readme/bluff-letters.jpg" alt="The LMU letters on the Bluff"><br>LMU letters on the Bluff</td>
<td width="50%"><img src="https://bridgee.github.io/lmu-interactive-map-model/assets/web/readme/life-sciences.jpg" alt="Life Sciences Building"><br>Life Sciences Building</td>
</tr>
<tr>
<td width="50%"><img src="https://bridgee.github.io/lmu-interactive-map-model/assets/web/readme/garage-floors-apart.jpg" alt="The floors of the Life Sciences garage shown apart"><br>Life Sciences garage, floors shown apart (schematic)</td>
<td width="50%"><img src="https://bridgee.github.io/lmu-interactive-map-model/assets/web/readme/map-layers.jpg" alt="Map layers panel with roads, lanes, signs and parking stalls"><br>Map layers: roads, lanes, stops, crosswalks and parking stalls</td>
</tr>
</table>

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
