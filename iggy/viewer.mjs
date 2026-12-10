import * as THREE from 'three';
import { CanvasRenderer } from './canvas-renderer.mjs?v=14';
import { OrbitControls } from './vendor/controls/OrbitControls.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { eras, historyUrl, launchUrl, athleticsUrl } from './eras.mjs';

const byId = id => document.getElementById(id);
const view = byId('model-view');
const viewer = byId('viewer');
const tablist = byId('era-tabs');
const status = byId('viewer-status');
const photo = byId('era-photo');
const dialog = byId('photo-dialog');
const fullscreen = byId('fullscreen');
const motionSelect = byId('motion');
const motionToggle = byId('motion-toggle');
const angleButtons = [...document.querySelectorAll('[data-angle]')];
const controlButtons = [...angleButtons, byId('zoom-out'), byId('zoom-in'), byId('reset')];
const compact = window.matchMedia('(max-width: 640px)');
let activeIndex = -1;

const photoUrl = era => './references/' + era.photo + '.jpg';
const modelUrl = era => './models/' + era.id + '.glb?v=15';

const tabs = eras.map((era, i) => {
  const button = document.createElement('button');
  button.className = 'era-tab';
  button.type = 'button';
  button.id = 'tab-' + era.id;
  button.setAttribute('role','tab');
  button.setAttribute('aria-controls','era-panel');
  button.setAttribute('aria-selected','false');
  button.tabIndex = -1;
  const img = document.createElement('img');
  img.src = './references/thumb-' + era.photo + '.jpg';
  img.alt = '';
  img.width = 160;
  img.height = 80;
  const date = document.createElement('strong');
  date.textContent = era.year;
  const caption = document.createElement('span');
  caption.textContent = era.short;
  button.append(img,date,caption);
  button.addEventListener('click', () => select(i));
  tablist.append(button);
  return button;
});

tablist.addEventListener('keydown', event => {
  if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  const index = tabs.indexOf(document.activeElement);
  if (index === -1) return;
  event.preventDefault();
  const shift = event.key === 'ArrowRight' ? 1 : -1;
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length-1 : (index+shift+tabs.length)%tabs.length;
  tabs[next].focus();
  select(next);
});

byId('open-reference').addEventListener('click', () => {
  const era = eras[activeIndex];
  byId('dialog-title').textContent = era.year + ' · ' + era.title;
  const large = byId('dialog-photo');
  large.src = photoUrl(era);
  large.alt = photo.alt;
  dialog.showModal();
});
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
if (!document.fullscreenEnabled) fullscreen.hidden = true;
fullscreen.addEventListener('click',async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await viewer.requestFullscreen();
  } catch {
    fullscreen.title = 'Full screen is unavailable in this view';
  }
});
document.addEventListener('fullscreenchange', () => {
  fullscreen.setAttribute('aria-label',document.fullscreenElement ? 'Exit full screen' : 'Enter full screen');
  fullscreen.title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
});

let stage;
try {
  stage = createStage();
} catch (error) {
  console.warn('3D viewer could not start:', error);
  showStatus('3D rendering is unavailable in this browser. You can still view the reference and download the model.');
}

function showStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}
function enableControls(enabled) {
  controlButtons.forEach(button => { button.disabled = !enabled; });
}
function showMotionControl(available, paused) {
  motionToggle.disabled = !available;
  motionToggle.setAttribute('aria-label',paused ? 'Play animation' : 'Pause animation');
  motionToggle.title = paused ? 'Play animation' : 'Pause animation';
  motionToggle.dataset.paused = String(paused);
}
function markAngle(angle) {
  angleButtons.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.angle === angle)));
}
function select(index, updateUrl = true) {
  if (index === activeIndex) return;
  activeIndex = index;
  const era = eras[index];
  motionSelect.querySelector('option[value="Walk"]').textContent = era.photo === 1 ? 'Walk & dribble' : 'Walk';
  motionSelect.querySelector('option[value="Run"]').textContent = era.photo === 1 ? 'Run with ball' : era.photo === 0 ? 'Run · gallop' : 'Run';
  byId('scale-notes').hidden = true;
  byId('metric-ruler').hidden = true;
  tabs.forEach((button,i) => {
    button.tabIndex = i === index ? 0 : -1;
    button.setAttribute('aria-selected',String(i === index));
  });
  byId('era-panel').setAttribute('aria-labelledby',tabs[index].id);
  byId('era-year').textContent = era.year;
  byId('era-title').textContent = era.title;
  byId('era-description').textContent = era.description;
  byId('era-notes').textContent = era.notes;
  byId('photo-type').textContent = era.type;
  const source = byId('era-source');
  source.href = index === eras.length-1 ? launchUrl : historyUrl;
  const extra = byId('extra-source');
  extra.href = athleticsUrl;
  extra.hidden = index !== eras.length-1;
  photo.src = photoUrl(era);
  photo.alt = era.type + ' for ' + era.title;
  photo.style.objectPosition = era.focus;
  const download = byId('download');
  download.href = modelUrl(era);
  download.download = era.id + '.glb';
  if (updateUrl && location.hash !== '#' + era.id) history.replaceState(null,'','#' + era.id);
  enableControls(false);
  motionSelect.disabled = true;
  showMotionControl(false,true);
  markAngle('');
  if (stage) stage.load(era);
}
function showScale(info){
  byId('scale-summary').textContent=info.height.toFixed(2)+' m · '+info.status;
  byId('scale-basis').textContent=info.basis;
  byId('scale-source').href=info.source;
  const list=byId('dimensions');
  list.replaceChildren();
  for(const [key,label] of [['height','Standing height'],['width','Width'],['depth','Front to back'],
    ['shoulderHeight','Shoulder height'],['ballDiameter','Ball diameter']]){
    if(info[key]==null)continue;
    const term=document.createElement('dt'), value=document.createElement('dd');
    term.textContent=label;
    value.textContent=(info[key]*100).toFixed(key==='ballDiameter'?1:0)+' cm';
    list.append(term,value);
  }
  byId('scale-notes').hidden=false;
  byId('metric-ruler').hidden=false;
}
function eraFromHash() {
  const found = eras.findIndex(era => '#' + era.id === location.hash);
  return found === -1 ? eras.length - 1 : found;
}
window.addEventListener('hashchange', () => select(eraFromHash(),false));
const initialMotion = new URLSearchParams(location.search).get('motion');
if([...motionSelect.options].some(option=>option.value===initialMotion))motionSelect.value=initialMotion;
select(eraFromHash(),false);

function createStage() {
  const element = document.createElement('canvas');
  const context = element.getContext('webgl2',{alpha:true,antialias:true});
  const renderer = context
    ? new THREE.WebGLRenderer({ canvas:element, context, alpha:true, antialias:true })
    : new CanvasRenderer();
  if (context) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x000000,0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  renderer.domElement.setAttribute('aria-hidden','true');
  view.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33,1,.05,100);
  const control = new OrbitControls(camera,renderer.domElement);
  control.enableDamping = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  control.dampingFactor = .16;
  control.enablePan = true;
  control.panSpeed = .7;
  control.zoomToCursor = true;
  control.cursor.set(0,1.15,0);
  control.maxTargetRadius = 2.0;
  control.minPolarAngle = .18;
  control.maxPolarAngle = 1.72;
  control.rotateSpeed = .72;

  const hemi = new THREE.HemisphereLight(0xfff3e0,0xc4b4ac,1.45);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffead6,2.25);
  key.position.set(-3.5,4.7,4.9);
  key.castShadow = true;
  key.shadow.camera.left = -2.6;
  key.shadow.camera.right = 2.6;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -3.8;
  key.shadow.camera.near = .3;
  key.shadow.camera.far = 12;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.bias = -.00012;
  key.shadow.normalBias = .028;
  key.shadow.intensity = .20;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdbe5ff,.85);
  fill.position.set(4,2,2.3);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xfff3dc,1.45);
  rim.position.set(1,2.8,-3.1);
  scene.add(rim);

  const ground = new THREE.Group();
  scene.add(ground);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const spread = ctx.createRadialGradient(96,96,8,96,96,94);
  spread.addColorStop(0,'rgba(73,41,20,0.35)');
  spread.addColorStop(.39,'rgba(84,52,33,0.22)');
  spread.addColorStop(.72,'rgba(86,60,40,0.06)');
  spread.addColorStop(1,'rgba(86,60,40,0)');
  ctx.fillStyle = spread;
  ctx.fillRect(0,0,192,192);
  const contactTexture = new THREE.CanvasTexture(canvas);
  contactTexture.colorSpace = THREE.SRGBColorSpace;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.9,2.1),new THREE.MeshBasicMaterial({map:contactTexture,transparent:true,depthWrite:false}));
  contact.rotation.x = -Math.PI/2;
  contact.position.y = .003;
  ground.add(contact);

  const cast = new THREE.Mesh(new THREE.PlaneGeometry(13,13),new THREE.ShadowMaterial({opacity:.45,depthWrite:false}));
  cast.rotation.x = -Math.PI/2;
  cast.position.y=.001;
  cast.receiveShadow = true;
  ground.add(cast);

  const loader = new GLTFLoader();
  let current = null;
  let request = 0;
  let activeEra = null;
  let dirty = true;
  let t = 0;
  let homeDistance = 5;
  let mixer = null;
  let clips = [];
  let action = null;
  let mode = 'Archive pose';
  let paused = true;
  let lastMotionFrame = 0;

  function useMotion(name) {
    const clip = clips.find(entry => entry.name === name);
    if (!clip || !mixer) return;
    mixer.stopAllAction();
    mode = name;
    paused = name === 'Archive pose';
    action = mixer.clipAction(clip).reset();
    action.play();
    mixer.update(0);
    if (paused) action.paused = true;
    lastMotionFrame = 0;
    showMotionControl(!paused,paused);
    dirty = true;
  }

  motionSelect.addEventListener('change',() => {
    useMotion(motionSelect.value);
    const url=new URL(location.href);
    if(motionSelect.value==='Archive pose')url.searchParams.delete('motion');
    else url.searchParams.set('motion',motionSelect.value);
    history.replaceState(null,'',url);
  });
  motionToggle.addEventListener('click',() => {
    if (!action || mode === 'Archive pose') return;
    paused = !paused;
    action.paused = paused;
    lastMotionFrame = 0;
    showMotionControl(true,paused);
  });

  function syncSize() {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    const oldAspect = camera.aspect;
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    if (current && Math.abs(oldAspect - camera.aspect)>.12) reset();
    dirty = true;
  }
  new ResizeObserver(syncSize).observe(view);
  syncSize();

  function setView(angle, elevation, distance) {
    const savedDamping = control.enableDamping;
    control.enableDamping = false;
    control.update();
    camera.position.set(
      control.target.x + Math.sin(angle)*Math.cos(elevation)*distance,
      control.target.y + Math.sin(elevation)*distance,
      control.target.z + Math.cos(angle)*Math.cos(elevation)*distance,
    );
    control.update();
    control.enableDamping = savedDamping;
    dirty = true;
  }
  function reset() {
    if (!current) return;
    const isLion = activeEra.photo === 0;
    camera.filmOffset = 0;
    // One metric camera distance at a given viewport size preserves scale across eras.
    const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
    homeDistance=Math.max(1.28,1.48/Math.max(.4,camera.aspect))/tangent*(compact.matches?1.09:1.04);
    control.target.set(0,1.00,0);
    control.minDistance = homeDistance*.43;
    control.maxDistance = homeDistance*1.94;
    const archiveAzimuth=[-.74,-.52,-.65,-.12,.04,.16,-.78,-.12];
    setView(archiveAzimuth[activeEra.photo],isLion?.12:.065,homeDistance);
    markAngle('');
  }
  function applyZoom(multiplier) {
    const v = camera.position.clone().sub(control.target);
    const d = THREE.MathUtils.clamp(v.length()*multiplier,control.minDistance,control.maxDistance);
    camera.position.copy(control.target).add(v.setLength(d));
    control.update();
    dirty = true;
  }
  function adjust(angle,elevation) {
    setView(control.getAzimuthalAngle()+angle,
      Math.PI/2-THREE.MathUtils.clamp(control.getPolarAngle()-elevation,control.minPolarAngle,control.maxPolarAngle),
      camera.position.distanceTo(control.target));
    markAngle('');
  }
  view.addEventListener('keydown',event => {
    if (!current) return;
    const keys = { ArrowLeft:[-.15,0], ArrowRight:[.15,0], ArrowUp:[0,.12], ArrowDown:[0,-.12] };
    if (keys[event.key]) adjust(...keys[event.key]);
    else if (event.key === '+' || event.key === '=') applyZoom(.83);
    else if (event.key === '-' || event.key === '_') applyZoom(1.2);
    else if (event.key === '0') reset();
    else return;
    event.preventDefault();
  });
  renderer.domElement.addEventListener('pointerdown',()=>markAngle(''));
  control.addEventListener('change',()=>{dirty = true;});
  byId('zoom-in').addEventListener('click',()=>applyZoom(.83));
  byId('zoom-out').addEventListener('click',()=>applyZoom(1.2));
  byId('reset').addEventListener('click',reset);
  angleButtons.forEach(button => button.addEventListener('click',() => {
    const angle = button.dataset.angle;
    setView({front:0,side:Math.PI/2,back:Math.PI}[angle],.065,camera.position.distanceTo(control.target));
    markAngle(angle);
  }));
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    showStatus('The graphics context was interrupted. The model will reappear when it recovers.');
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{ dirty=true; if (current) showStatus(''); });

  function release(item) {
    item.traverse(node => {
      if (!node.isMesh) return;
      node.geometry.dispose();
      for (const texture of [node.material.map,node.material.normalMap]) texture?.dispose();
      node.material.dispose();
    });
  }
  const ruler=byId('metric-ruler'), rulerText=byId('ruler-label');
  function updateRuler(){
    const distance=camera.position.distanceTo(control.target);
    const pixelsPerMetre=view.clientHeight/(2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5)));
    const length=pixelsPerMetre>420?.1:pixelsPerMetre>200?.25:pixelsPerMetre>80?.5:1;
    ruler.style.width=(length*pixelsPerMetre).toFixed(1)+'px';
    rulerText.textContent=length===1?'1 m':(length*100)+' cm';
  }
  function tick(timestamp) {
    const delta = Math.min((timestamp-t)/1000,.05);
    t = timestamp;
    control.update(delta);
    if (mixer && !paused && (!lastMotionFrame || timestamp-lastMotionFrame>=(context ? 0 : 32))) {
      mixer.update(lastMotionFrame ? Math.min(.14,(timestamp-lastMotionFrame)/1000) : 0);
      lastMotionFrame = timestamp;
      dirty = true;
    }
    if (dirty) {
      if(current)updateRuler();
      renderer.render(scene,camera,current);
      dirty = false;
    }
  }
  if (context) renderer.setAnimationLoop(tick);
  else {
    const frame = time => { tick(time); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }

  async function load(era) {
    const sequence = ++request;
    activeEra = era;
    showStatus('Loading the 3D model…');
    if (current) {
      mixer?.stopAllAction();
      if (mixer) mixer.uncacheRoot(mixer.getRoot());
      mixer = null;
      action = null;
      scene.remove(current);
      release(current);
      current = null;
    }
    ground.visible = false;
    dirty = true;
    try {
      const {scene: model, animations} = await loader.loadAsync(modelUrl(era));
      if (request !== sequence) { release(model); return; }
      const info=model.getObjectByProperty('name',era.id)?.userData.metricScale;
      if(!info)throw new Error('Metric calibration missing from '+era.id);
      const placement = new THREE.Group();
      placement.add(model);
      showScale(info);
      contact.scale.set(info.width*.67,info.depth*.81,1);
      model.traverse(node=>{
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
        if (node.isSkinnedMesh) node.frustumCulled = false;
      });
      scene.add(placement);
      current = placement;
      ground.visible = true;
      reset();
      enableControls(true);
      clips = animations;
      motionSelect.disabled = !clips.length;
      if (clips.length) {
        mixer = new THREE.AnimationMixer(model);
        if (!clips.some(clip => clip.name === motionSelect.value)) motionSelect.value = clips[0].name;
        useMotion(motionSelect.value);
      }
      showStatus('');
      dirty = true;
    } catch (error) {
      console.warn('Model could not load:', error);
      if (request === sequence) showStatus('Could not load this model. Try another era or reload the page.');
    }
  }

  return {load};
}
