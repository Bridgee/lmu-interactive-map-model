# LMU Campus Digital Twin

[Open the interactive map](https://bridgee.github.io/lmu-interactive-map-model/).

A 3D research prototype for exploring LMU’s Westchester campus. For official maps and campus directions, see [LMU Campus Maps](https://www.lmu.edu/resources/campusmaps/).

This repository hosts the static web release. For a local preview, serve this directory over HTTP and open its root. The viewer requires WebGL 2 for 3D. Its 2D view, search, routing preview, and reference links share the same page.

## Data and credits

- OpenStreetMap-derived data in the published layers credits [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
- Terrain and regional background use credited USGS 3DEP and NAIP imagery, NASA VIIRS Black Marble, Los Angeles County building data, and City of Los Angeles streetlight records as identified in [the sources list](data/sources.csv). Map data and accuracy links to the published layers and source organizations.
- The Chapel models come from the [Iggy the Lion 3D Archive](https://iggy-the-lion-3d-archive.bridgeeeee.chatgpt.site/). The [Three.js MIT license](code/web/vendor/three/LICENSE) accompanies the bundled library.
