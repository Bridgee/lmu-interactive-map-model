import { campusLightLevels } from './campus-building-lights.js';
import * as THREE from './vendor/three/three.module.min.js';

export const seasons = {
  winter: { date: '2026-12-04' },
  spring: { date: '2026-03-20' },
  summer: { date: '2026-06-21' },
  autumn: { date: '2026-09-22' },
};

export const weatherPresets = {
  clear: { direct: 1, skyMix: 0, ambient: 1 },
  cloudy: { direct: .72, skyMix: .46, ambient: 1.05 },
  overcast: { direct: 0.18, skyMix: 0.86, ambient: 1.13 },
  marine: { direct: 0.10, skyMix: 0.92, ambient: 1.09, marineLayer: 1 },
  rain: { direct: .09, skyMix: .93, ambient: .88, rain: .56 },
  storm: { direct: .04, skyMix: .99, ambient: .63, rain: 1 },
};

const timeZone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'shortOffset' });
const zoneName = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'short' });
const hourMs = 3600000;
const dayMs = hourMs * 24;

export function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text ?? '') || text < '2000-01-01' || text > '2099-12-31') return false;
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === text;
}

function zoneOffset(time) {
  const label = timeZone.formatToParts(time).find(({ type }) => type === 'timeZoneName').value;
  return Number(label.replace('GMT', ''));
}

export function solarClock(date, localHour) {
  const midnight = Date.parse(`${date}T00:00:00Z`);
  const local = midnight + localHour * hourMs;
  const year = new Date(midnight).getUTCFullYear();
  const day = 1 + Math.round((midnight - Date.UTC(year, 0, 1)) / dayMs);
  const yearDays = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / dayMs);
  const before = zoneOffset(midnight);
  const after = zoneOffset(midnight + 20 * hourMs);
  const validOffsets = [...new Set([before, after])].filter((offset) => zoneOffset(local - offset * hourMs) === offset);
  // Use the first occurrence when clocks repeat an hour. If clocks skip the
  // chosen hour, show the corresponding valid time after the change.
  const offsetHours = validOffsets.length ? Math.max(...validOffsets) : after;
  const hour = validOffsets.length ? localHour : localHour + after - before;
  const zone = zoneName.formatToParts(midnight + (hour - offsetHours) * hourMs).find(({ type }) => type === 'timeZoneName').value;
  return { day, yearDays, hour, offsetHours, zone, clockShifted: hour !== localHour };
}

// NOAA fractional-year model. Return a unit vector in the campus east/up/south axes.
export function sunlightDirection([longitude, latitude], day, hour, utcOffset, yearDays = 365) {
  const yearAngle = (2 * Math.PI / yearDays) * (day - 1 + (hour - 12) / 24);
  const sin = Math.sin;
  const cos = Math.cos;
  const correction = 229.18 * (0.000075 + 0.001868 * cos(yearAngle) - 0.032077 * sin(yearAngle)
    - 0.014615 * cos(2 * yearAngle) - 0.040849 * sin(2 * yearAngle));
  const declination = 0.006918 - 0.399912 * cos(yearAngle) + 0.070257 * sin(yearAngle)
    - 0.006758 * cos(2 * yearAngle) + 0.000907 * sin(2 * yearAngle)
    - 0.002697 * cos(3 * yearAngle) + 0.001480 * sin(3 * yearAngle);
  const solarHour = THREE.MathUtils.degToRad((hour * 60 + correction + 4 * longitude - 60 * utcOffset) / 4 - 180);
  const phi = THREE.MathUtils.degToRad(latitude);
  const east = -cos(declination) * sin(solarHour);
  const up = sin(phi) * sin(declination) + cos(phi) * cos(declination) * cos(solarHour);
  const north = cos(phi) * sin(declination) - sin(phi) * cos(declination) * cos(solarHour);
  return new THREE.Vector3(east, up, -north);
}

export function localTimeLabel(hour, zone) {
  const minutes = Math.round(hour * 60);
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'} ${zone}`;
}

export function makeDaylight({ scene, renderer, origin, bounds, glowMaterials, nightMaterials }) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2;
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.16;
  const center = bounds.getCenter(new THREE.Vector3());
  const span = bounds.getSize(new THREE.Vector3()).length();
  const radius = span * 0.52;
  Object.assign(sun.shadow.camera, {
    left: -radius, right: radius, bottom: -radius, top: radius, near: 1, far: span * 2.2,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.copy(center);
  scene.add(ambient, sun, sun.target);

  const afternoon = new THREE.Color(0xfff6e4);
  const horizon = new THREE.Color(0xffa866);
  const dusk = new THREE.Color(0xc58d7e);
  const blueSky = new THREE.Color(0xd5e6f0);
  const skyNight = new THREE.Color(0x202d48);
  const paper = new THREE.Color(0xefede7);
  const mapNight = new THREE.Color(0x242c3b);
  const groundDay = new THREE.Color(0x968a7b);
  const groundNight = new THREE.Color(0x46516a);
  const ambientDay = new THREE.Color(0xfffcf2);
  const ambientNight = new THREE.Color(0xb0c1f3);
  const sky = new THREE.Color();
  const fog = new THREE.Fog(0xdce7ec, 32, 122);
  const cloudySky = new THREE.Color(0xc6ccd1);
  const cloudyPaper = new THREE.Color(0xdedfdc);
  const background = new THREE.Color();
  const sunDirection = new THREE.Vector3();
  let lastLighting;
  let lastWindow;

  function update(date, localHour, walking, weatherName, sceneryVisible, observation) {
    const { day, yearDays, hour, offsetHours, zone, clockShifted } = solarClock(date, localHour);
    const weather = weatherPresets[weatherName];
    const cloudiness = Number.isFinite(observation?.cover)
      ? THREE.MathUtils.clamp(observation.cover / 100, 0, 1) : weather.skyMix;
    const rain = weather.rain && Number.isFinite(observation?.precipitation)
      ? THREE.MathUtils.clamp(observation.precipitation / 4, .26, 1) : weather.rain;
    const marineLayer = weather.marineLayer ?? 0;
    sunDirection.copy(sunlightDirection(origin, day, hour, offsetHours, yearDays));
    const elevation = THREE.MathUtils.radToDeg(Math.asin(sunDirection.y));
    const azimuth = (THREE.MathUtils.radToDeg(Math.atan2(sunDirection.x, -sunDirection.z)) + 360) % 360;
    const daylight = THREE.MathUtils.smoothstep(elevation, -11, 20);
    const direct = THREE.MathUtils.smoothstep(elevation, 0, 14);
    const sunset = THREE.MathUtils.smoothstep(elevation, -9, -1);
    const brightSky = THREE.MathUtils.smoothstep(elevation, -1, 18);
    ambient.color.copy(ambientNight).lerp(ambientDay, daylight);
    ambient.groundColor.copy(groundNight).lerp(groundDay, daylight);
    ambient.intensity = 0.66 + 1.37 * daylight * weather.ambient;
    sun.color.copy(horizon).lerp(afternoon, THREE.MathUtils.smoothstep(elevation, 4, 32));
    sun.intensity = 2.42 * direct * weather.direct;
    sun.visible = direct > 0;
    sun.position.copy(sun.target.position).addScaledVector(sunDirection, span * 1.08);

    const lights = campusLightLevels(hour, elevation, marineLayer);
    for (const material of glowMaterials) {
      const { nightGlow, glowStrength = .68 } = material.userData;
      material.emissiveIntensity = glowStrength * lights[nightGlow === true ? 'outdoor' : nightGlow];
    }
    for (const material of nightMaterials) {
      const { nightGlow, nightOpacity } = material.userData;
      material.opacity = nightOpacity * lights[typeof nightGlow === 'string' ? nightGlow : 'outdoor'];
    }
    sky.copy(skyNight).lerp(dusk, sunset).lerp(blueSky, brightSky).lerp(cloudySky, cloudiness * daylight);
    background.copy(walking ? sky : mapNight);
    if (!walking) background.lerp(paper, daylight).lerp(cloudyPaper, cloudiness * daylight);
    scene.background = background;
    fog.color.copy(sky);
    fog.near = rain ? 18 : marineLayer ? 25 : sceneryVisible ? 160 : 32;
    fog.far = rain ? (weatherName === 'storm' ? 205 : 480) : marineLayer ? 480 : sceneryVisible ? 1420 : 122;
    scene.fog = walking ? fog : null;

    const lighting = `${date}/${hour}/${weatherName}`;
    if (lighting !== lastLighting && sun.visible) renderer.shadowMap.needsUpdate = true;
    lastLighting = lighting;
    return { label: localTimeLabel(hour, zone), elevation: Math.round(elevation),
      azimuth: Math.round(azimuth) % 360, clockShifted, skyColor: sky, daylightLevel: daylight,
      cloudiness, marineLayer, sunDirection, directWeather: weather.direct, rain, lights };
  }

  function focusShadows(point, visibleSpan) {
    if (!sun.visible) return;
    const size = Math.min(radius, Math.max(88, 2 ** Math.ceil(Math.log2(visibleSpan * 0.69))));
    const grid = size / 3;
    const x = size === radius ? center.x : Math.round(point.x / grid) * grid;
    const z = size === radius ? center.z : Math.round(point.z / grid) * grid;
    const key = `${x}/${z}/${size}`;
    if (key === lastWindow) return;
    lastWindow = key;
    sun.target.position.set(x, center.y, z);
    sun.position.copy(sun.target.position).addScaledVector(sunDirection, span * 1.08);
    Object.assign(sun.shadow.camera, { left: -size, right: size, bottom: -size, top: size });
    sun.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }

  // Side of the shadow map in pixels, 0 draws no shadows
  function setShadows(side) {
    sun.castShadow = side > 0;
    if (side && sun.shadow.mapSize.x !== side) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(side, side);
    }
    lastWindow = null;
    renderer.shadowMap.needsUpdate = true;
  }

  return { update, focusShadows, setShadows };
}
