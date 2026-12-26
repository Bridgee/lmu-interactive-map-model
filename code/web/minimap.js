import { campusRoadScope } from './campus-road-scope.js';
import { isOutdoorSegment } from './campus-routing.js?v=b7a';

const colors = {
  grass: '#dce5ca',
  water: '#a6ced2',
  sport: '#d2ded5',
  parking: '#e3dfd7',
};

export function makeMinimap(canvas, scene, bounds, extent = null) {
  const view = canvas.getContext('2d');
  const campus = campusRoadScope(scene.campus_boundary);
  const base = document.createElement('canvas');
  const background = base.getContext('2d');
  let mode;
  let project;

  function trace(ctx, points) {
    if (points.length === 0) return;
    ctx.moveTo(...project(points[0]));
    for (const point of points.slice(1)) ctx.lineTo(...project(point));
  }

  function renderBase(width, height, pixelRatio, paths, roads, walking) {
    base.width = canvas.width = Math.round(width * pixelRatio);
    base.height = canvas.height = Math.round(height * pixelRatio);
    const { min, max } = bounds;
    const [west, north, east, south] = [min.x, min.z, max.x, max.z];
    const inset = 7 * pixelRatio;
    const scale = Math.min((base.width - inset * 2) / (east - west), (base.height - inset * 2) / (south - north));
    const left = (base.width - (east - west) * scale) / 2;
    const top = (base.height - (south - north) * scale) / 2;
    project = ([x, z]) => [left + (x - west) * scale, top + (z - north) * scale];
    background.fillStyle = '#f1eee6';
    background.fillRect(0, 0, base.width, base.height);
    background.save();
    const [queryWest, queryNorth, queryEast, querySouth] = scene.view_bbox_xz_m;
    const [queryLeft, queryTop] = project([queryWest, queryNorth]);
    background.beginPath();
    if (extent) trace(background, extent);   // the ground the model draws
    else background.rect(queryLeft, queryTop, (queryEast - queryWest) * scale, (querySouth - queryNorth) * scale);
    background.clip();

    for (const feature of scene.land_surfaces ?? []) {
      background.beginPath();
      trace(background, feature.footprint_xz_m);
      background.fillStyle = colors[feature.surface] ?? colors.grass;
      background.fill();
    }

    for (const way of scene.highways) {
      if (!(way.pedestrian_candidate ? paths : roads)) continue;
      background.beginPath();
      const { centerline_xz_m: line, osm_node_ids: ids } = way;
      for (let i = 1; i < line.length; i++) {
        if (!isOutdoorSegment(way, ids[i - 1], ids[i])) continue;
        for (const segment of campus.segments(line[i - 1], line[i])) trace(background, segment);
      }
      background.strokeStyle = way.pedestrian_candidate ? '#769485' : '#c7c2ba';
      background.lineWidth = (way.pedestrian_candidate ? 0.65 : 1) * pixelRatio;
      background.stroke();
    }

    background.restore();

    for (const building of scene.buildings) {
      background.beginPath();
      trace(background, building.footprint_xz_m);
      for (const ring of building.inner_rings_xz_m ?? []) trace(background, ring);
      background.fillStyle = building.target ? '#aa8191' : '#b3b0a8';
      background.fill('evenodd');
    }

    if (walking && scene.campus_boundary?.footprint_xz_m) {
      background.beginPath();
      for (const ring of [scene.campus_boundary.footprint_xz_m, ...(scene.campus_boundary.inner_rings_xz_m ?? [])]) {
        trace(background,ring);
        background.closePath();
      }
      background.strokeStyle='#435f52';
      background.lineWidth=1.1*pixelRatio;
      background.setLineDash([2.7*pixelRatio,2.5*pixelRatio]);
      background.stroke();
      background.setLineDash([]);
    }

  }

  return function update({ focus, heading, target, selected, viewport, route, roads, paths, walking }) {
    const { width, height } = canvas.getBoundingClientRect();
    if (!view || !background || width < 20 || height < 20) return;
    const ratio = Math.min(window.devicePixelRatio, 2);
    const nextMode = `${width},${height},${ratio},${paths},${roads},${walking}`;
    if (nextMode !== mode) {
      mode = nextMode;
      renderBase(width, height, ratio, paths, roads, walking);
    }
    view.drawImage(base, 0, 0);

    if (viewport?.length) {
      const screen = viewport.map(project);
      const inset = 3 * ratio;
      const left = Math.max(inset, Math.min(...screen.map(([x]) => x)));
      const top = Math.max(inset, Math.min(...screen.map(([, y]) => y)));
      const right = Math.min(canvas.width - inset, Math.max(...screen.map(([x]) => x)));
      const bottom = Math.min(canvas.height - inset, Math.max(...screen.map(([, y]) => y)));
      if (right > left && bottom > top) {
        view.lineWidth = 3 * ratio;
        view.strokeStyle = '#fff9ee';
        view.strokeRect(left, top, right - left, bottom - top);
        view.lineWidth = 1.2 * ratio;
        view.strokeStyle = '#0d5965';
        view.strokeRect(left, top, right - left, bottom - top);
      }
    }

    if (route?.length) {
      view.beginPath();
      trace(view, route);
      view.strokeStyle = '#065866';
      view.lineWidth = 2 * ratio;
      view.stroke();
    }

    if (target) {
      view.beginPath();
      trace(view, target.footprint_xz_m);
      view.closePath();
      view.strokeStyle = '#742942';
      view.lineWidth = 1.2 * ratio;
      view.stroke();
    }

    if (selected) {
      const [x, y] = project(selected);
      view.beginPath();
      view.arc(x, y, 5.2 * ratio, 0, 2 * Math.PI);
      view.fillStyle = '#742942';
      view.strokeStyle = '#fff';
      view.lineWidth = 1.6 * ratio;
      view.fill();
      view.stroke();
    }

    const [x, y] = project([focus.x, focus.z]);
    if (x < 0 || x > canvas.width || y < 0 || y > canvas.height) return;
    view.save();
    view.translate(x, y);
    const length = heading ? Math.hypot(heading.x, heading.z) : 0;
    view.lineWidth = 1.35 * ratio;
    view.strokeStyle = '#fff';
    view.fillStyle = '#0d5965';
    if (length > 0.05) {
      view.rotate(Math.atan2(heading.z, heading.x));
      view.beginPath();
      view.moveTo(7 * ratio, 0);
      view.lineTo(-4 * ratio, 4.6 * ratio);
      view.lineTo(-2.7 * ratio, 0);
      view.lineTo(-4 * ratio, -4.6 * ratio);
      view.closePath();
      view.fill();
      view.stroke();
    } else {
      view.beginPath();
      view.arc(0, 0, 3.3 * ratio, 0, Math.PI * 2);
      view.fill();
      view.stroke();
    }
    view.restore();
  };
}
