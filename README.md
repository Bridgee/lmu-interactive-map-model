# LMU Campus Digital Twin

[Open the interactive map](https://bridgee.github.io/lmu-interactive-map-model/).

Explore LMU’s Westchester campus in 3D. For official maps and campus directions, see [LMU Campus Maps](https://www.lmu.edu/resources/campusmaps/).

This repository hosts the static web release. For a local preview, serve this directory over HTTP and open its root. The viewer requires WebGL 2 for 3D. Its 2D view, search, routing preview, and reference links share the same page.

## Route coverage

Walking previews end at mapped outdoor points, which can include a shared landing or courtyard. The **Avoid steps** option filters mapped stairs. Door access, slope and elevator availability are unverified. Driving previews to parking areas end at their approaches. Check posted restrictions and permits. The map does not report live occupancy.

## Data and credits

- OpenStreetMap-derived data in the published layers credits [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
- Terrain and regional background use credited USGS 3DEP and NAIP imagery, NASA VIIRS Black Marble, Los Angeles County building data, and City of Los Angeles streetlight records as identified in [the sources list](data/sources.csv). Map data and accuracy links to the published layers and source organizations.
- The Chapel models come from the [Iggy the Lion 3D Archive](https://bridgee.github.io/lmu-interactive-map-model/iggy/). The [Three.js MIT license](code/web/vendor/three/LICENSE) accompanies the bundled library.
