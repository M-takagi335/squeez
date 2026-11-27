"use strict";

const byId = id => document.getElementById(id);
const storageKey = 'squishy-play-v1';
const options = {shape:SHAPES, material:MATERIALS, sound:SOUNDS, color:COLORS, finish:FINISHES, background:BACKGROUNDS};

function validSettings(value) {
  const result = {...DEFAULTS};
  for (const [key, values] of Object.entries(options)) {
    if (Object.hasOwn(values,value?.[key])) result[key] = value[key];
  }
  for (const [key,[,min,max]] of Object.entries(RANGES)) {
    if (Number.isFinite(value?.[key])) result[key] = clamp(Math.round(value[key]),min,max);
  }
  for (const key of ['dark','muted','vibration']) {
    if (typeof value?.[key] === 'boolean') result[key] = value[key];
  }
  return result;
}

function loadData() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    return {
      settings:validSettings(data?.settings),
      favorites:Array.isArray(data?.favorites) ? data.favorites.filter(item => typeof item?.name === 'string')
        .map(item => ({name:item.name.slice(0,32),settings:validSettings(item.settings)})) : [],
    };
  } catch {
    return {settings:{...DEFAULTS},favorites:[]};
  }
}

let {settings,favorites} = loadData();
const canvas = byId('toy');
const ctx = canvas.getContext('2d');
const surface = makeSurface();
const audio = makeSound(() => settings);
const stage = byId('stage');
const shapeHit = hitPaths(SHAPES);
const active = new Map();
let contacts = [];
let size = {width:1,height:1,dpr:1,cx:0,cy:0,radius:1};
let frame = 0, previous = 0, onscreen = true;
let focusMode = false, sheetOpen = false, activeTab = 'look';
const canVibrate = typeof navigator.vibrate === 'function';

function persist() {
  try {
    localStorage.setItem(storageKey,JSON.stringify({settings,favorites}));
    return true;
  } catch {
    return false;
  }
}

function scale() { return size.radius*settings.size/100; }

function fit() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1,2.5);
  canvas.width = Math.max(1,Math.round(rect.width*dpr));
  canvas.height = Math.max(1,Math.round(rect.height*dpr));
  size = {width:rect.width,height:rect.height,dpr,cx:rect.width*.5,cy:rect.height*.49,
    radius:Math.min(rect.width*(focusMode ? .385 : .31),rect.height*(focusMode ? .43 : .365),focusMode ? 355 : 280)};
  requestDraw();
}

function draw() {
  const {width,height,dpr,cx,cy} = size;
  const radius = scale();
  if (radius <= 0) return;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  ctx.setTransform(radius*dpr,0,0,radius*dpr,cx*dpr,cy*dpr);
  paintToy(ctx,SHAPES[settings.shape],COLORS[settings.color][1],FINISHES[settings.finish],surface.sample,contacts,false,MATERIALS[settings.material].radius);
}

function animate(time) {
  frame = 0;
  const dt = previous ? clamp((time-previous)/1000,.001,.033) : 1/60;
  previous = time;
  const material = MATERIALS[settings.material];
  let energy = 0;
  if (contacts.length || animating) {
    if (dt > .017) surface.step(dt*.5,contacts,material,settings);
    energy = surface.step(dt > .017 ? dt*.5 : dt,contacts,material,settings);
  }
  contacts = contacts.filter(contact => contact.down || contact.force > .004);
  for (const touch of active.values()) {
    if (touch.age >= touch.nextSound) {
      const moving = touch.speed > .15;
      audio.play(moving ? 'drag' : 'hold',moving ? clamp(touch.speed*.24,.3,.9) : .26,touch.x);
      touch.nextSound = touch.age + (moving ? .16 : .56);
    }
  }
  animating = Boolean(contacts.length || energy > .0015);
  if (!animating) surface.reset();
  draw();
  if (animating) requestDraw();
  else previous = 0;
}

let animating = false;
function requestDraw() {
  if (!frame && !document.hidden && onscreen) frame = requestAnimationFrame(animate);
}

function contactAt(id, point, pressure = .8) {
  const [x,y] = point;
  const touch = {x,y,toX:x,toY:y,pressure,age:0,force:.48,down:true,speed:0,dirX:0,dirY:0,
    nextSound:.34,release:0,lastMove:performance.now()};
  audio.unlock();
  audio.play('press',clamp(pressure,.4,1),x);
  if (canVibrate && settings.vibration) navigator.vibrate(8);
  if (contacts.length >= 16) {
    const oldestRelease = contacts.findIndex(contact => !contact.down);
    if (oldestRelease >= 0) contacts.splice(oldestRelease,1);
  }
  contacts.push(touch);
  active.set(id,touch);
  requestDraw();
}

function endContact(id, play = true) {
  const touch = active.get(id);
  if (!touch) return;
  touch.down = false;
  active.delete(id);
  if (play) audio.play('release',clamp(Math.hypot(touch.toX-touch.x,touch.toY-touch.y)+touch.force*.43,.25,1),touch.x);
  requestDraw();
}

function pointFrom(event) {
  const rect = canvas.getBoundingClientRect();
  const radius = scale() || 1;
  return [(event.clientX-rect.left-size.cx)/radius,(event.clientY-rect.top-size.cy)/radius];
}

function containsPoint(point) {
  // Invert the deformation approximately to accept touches on a stretched silhouette.
  let [x,y] = point;
  for (let i=0;i<4;i++) {
    const [u,v] = surface.sample(x,y);
    x += (point[0]-u)*.62;
    y += (point[1]-v)*.62;
  }
  ctx.save();
  ctx.resetTransform();
  const inside = ctx.isPointInPath(shapeHit[settings.shape],x,y,'evenodd');
  ctx.restore();
  return inside ? [x,y] : null;
}

canvas.addEventListener('pointerdown',event => {
  if (event.button !== 0 || active.has(event.pointerId)) return;
  const local = containsPoint(pointFrom(event));
  if (!local) return;
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
  const pressure = event.pointerType === 'pen' ? clamp(.4+event.pressure,.46,1.2) : .87;
  contactAt(event.pointerId,local,pressure);
});

canvas.addEventListener('pointermove',event => {
  const touch = active.get(event.pointerId);
  if (!touch) return;
  const [u,v] = pointFrom(event);
  const t = performance.now();
  const x = u-touch.toX, y = v-touch.toY;
  const distance = Math.hypot(x,y);
  if (distance < .002) return;
  touch.toX = u;
  touch.toY = v;
  touch.dirX = x/distance;
  touch.dirY = y/distance;
  touch.speed = clamp(distance*1000/Math.max(t-touch.lastMove,7),0,12);
  touch.lastMove = t;
});
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(event,e => endContact(e.pointerId,event === 'pointerup'));
}
canvas.addEventListener('contextmenu',event => event.preventDefault());
canvas.addEventListener('keydown',event => {
  if (event.code !== 'Space' && event.code !== 'Enter') return;
  event.preventDefault();
  if (!active.has('keyboard')) contactAt('keyboard',settings.shape === 'donut' ? [.57,0] : [0,0]);
});
canvas.addEventListener('keyup',event => {
  if (event.code === 'Space' || event.code === 'Enter') {
    event.preventDefault();
    endContact('keyboard');
  }
});
canvas.addEventListener('blur',() => endContact('keyboard',false));

function clearContacts() {
  for (const id of active.keys()) {
    if (typeof id === 'number' && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  active.clear();
  contacts = [];
  surface.reset();
  animating = false;
}

function pause() {
  cancelAnimationFrame(frame);
  frame = 0;
  previous = 0;
  clearContacts();
  audio.stop();
}
window.addEventListener('blur',pause);
window.addEventListener('focus',requestDraw);
document.addEventListener('visibilitychange',() => document.hidden ? pause() : requestDraw());
new IntersectionObserver(([entry]) => {
  onscreen = entry.isIntersecting;
  if (onscreen) requestDraw();
  else pause();
}).observe(stage);
new ResizeObserver(fit).observe(stage);

const lookButtons = {};
for (const [key,shape] of Object.entries(SHAPES)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'shape';
  button.dataset.shape = key;
  const icon = document.createElement('canvas');
  icon.width = 108; icon.height = 76;
  icon.setAttribute('aria-hidden','true');
  const mini = icon.getContext('2d');
  mini.setTransform(37,0,0,37,54,38);
  paintToy(mini,shape,shape.tint,FINISHES.gloss,(x,y)=>[x,y,0],[],true);
  button.append(icon,document.createTextNode(shape.name));
  button.onclick = () => change('shape',key);
  byId('shapes').append(button);
  lookButtons[key] = button;
}

const swatchButtons = {};
for (const [key,[label,hex]] of Object.entries(COLORS)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'swatch';
  button.title = label;
  button.setAttribute('aria-label',label);
  const dot = document.createElement('i');
  dot.style.backgroundColor = hex;
  button.append(dot);
  button.onclick = () => change('color',key);
  byId('colors').append(button);
  swatchButtons[key] = button;
}

for (const key of ['finish','background','material','sound']) {
  const select = byId(key);
  for (const [value,option] of Object.entries(options[key])) {
    select.add(new Option(option.name ?? option,value));
  }
  select.onchange = () => {
    change(key,select.value);
    if (key === 'sound') {
      audio.unlock();
      audio.play('press',.64);
    }
  };
}

const sliders = {};
for (const [key,[name,min,max]] of Object.entries(RANGES)) {
  const root = document.createElement('label');
  root.className = 'range';
  const row = document.createElement('span');
  const value = document.createElement('output');
  const input = document.createElement('input');
  input.type = 'range'; input.id = key; input.min = min; input.max = max;
  input.setAttribute('aria-label',name);
  row.append(name,value);
  root.append(row,input);
  byId(key === 'size' ? 'size-control' : 'ranges').append(root);
  input.oninput = () => change(key,Number(input.value));
  sliders[key] = {input,value};
}

const tabs = [...document.querySelectorAll('[data-tab]')];
const pages = [...document.querySelectorAll('[data-page]')];
for (const tab of tabs) tab.onclick = () => {
  activeTab = tab.dataset.tab;
  for (const choice of tabs) choice.setAttribute('aria-pressed',String(choice === tab));
  for (const page of pages) page.hidden = page.dataset.page !== activeTab;
};

function display() {
  document.documentElement.dataset.theme = settings.dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = settings.dark ? '#191522' : '#f7f5fb';
  stage.dataset.background = settings.background;
  byId('shape-label').textContent = SHAPES[settings.shape].name;
  byId('material-note').textContent = MATERIALS[settings.material].note;
  byId('theme').textContent = settings.dark ? 'ライト' : 'ダーク';
  byId('theme').setAttribute('aria-pressed',String(settings.dark));
  const muted = settings.muted || settings.sound === 'none';
  byId('mute').textContent = muted ? '音なし' : '音あり';
  byId('mute').setAttribute('aria-pressed',String(muted));
  byId('vibration').checked = settings.vibration;
  for (const [key,button] of Object.entries(lookButtons)) button.setAttribute('aria-pressed',String(key === settings.shape));
  for (const [key,button] of Object.entries(swatchButtons)) button.setAttribute('aria-pressed',String(key === settings.color));
  for (const key of ['finish','background','material','sound']) byId(key).value = settings[key];
  for (const [key,{input,value}] of Object.entries(sliders)) {
    input.value = settings[key];
    value.value = settings[key] + '%';
  }
}

function applySettings(next) {
  const old = settings;
  if (old.shape !== next.shape) clearContacts();
  if (old.sound !== next.sound || next.muted) audio.stop();
  settings = next;
  persist();
  display();
  audio.update();
  requestDraw();
}

function change(key,value) {
  applySettings({...settings,[key]:value});
}

byId('theme').onclick = () => change('dark',!settings.dark);
byId('mute').onclick = () => {
  const silent = settings.muted || settings.sound === 'none';
  applySettings({...settings,muted:!silent,sound: settings.sound === 'none' ? DEFAULTS.sound : settings.sound});
  if (silent) audio.unlock();
};
byId('vibration').disabled = !canVibrate;
byId('vibration-note').hidden = canVibrate;
byId('vibration').onchange = event => change('vibration',event.target.checked);

function setSheet(open, restoreFocus = true) {
  sheetOpen = open;
  byId('settings').classList.toggle('open',open);
  byId('settings-toggle').setAttribute('aria-expanded',String(open));
  if (open) byId('close-settings').focus();
  else if (restoreFocus && byId('settings-toggle').offsetWidth) byId('settings-toggle').focus();
}
byId('settings-toggle').onclick = () => setSheet(!sheetOpen);
byId('close-settings').onclick = () => setSheet(false);
byId('focus').onclick = () => {
  focusMode = !focusMode;
  setSheet(false,false);
  document.body.classList.toggle('focus-mode',focusMode);
  byId('focus').textContent = focusMode ? '集中モードを終了' : '集中モード';
  byId('focus').setAttribute('aria-pressed',String(focusMode));
};
document.addEventListener('keydown',event => {
  if (event.key === 'Escape' && sheetOpen) setSheet(false);
  else if (event.key === 'Escape' && focusMode) byId('focus').click();
});

function showFavorites() {
  const list = byId('favorites');
  list.replaceChildren();
  if (!favorites.length) {
    const item = document.createElement('li');
    item.textContent = '保存した組み合わせはここに表示されます。';
    list.append(item);
  }
  for (const [index,item] of favorites.entries()) {
    const li = document.createElement('li');
    const load = document.createElement('button');
    load.className = 'favorite-load';
    const swatch = document.createElement('i');
    swatch.className = 'favorite-dot';
    swatch.style.backgroundColor = COLORS[item.settings.color][1];
    load.append(swatch,item.name);
    load.onclick = () => {
      const {dark,muted,vibration} = settings;
      applySettings({...item.settings,dark,muted,vibration});
      byId('notice').textContent = item.name + 'を呼び出しました。';
    };
    const del = document.createElement('button');
    del.textContent = '削除';
    del.setAttribute('aria-label',item.name+'を削除');
    del.onclick = () => {
      favorites.splice(index,1);
      byId('notice').textContent = persist() ? '削除しました。' : 'このブラウザでは変更を保持できません。';
      showFavorites();
    };
    li.append(load,del);
    list.append(li);
  }
}

byId('save-form').onsubmit = event => {
  event.preventDefault();
  const input = byId('favorite-name');
  const name = input.value.trim() || SHAPES[settings.shape].name+' × '+MATERIALS[settings.material].name;
  favorites.unshift({name,settings:{...settings}});
  input.value = '';
  byId('notice').textContent = persist() ? '保存しました。' : 'このブラウザでは再読み込み後に保存内容を保持できません。';
  showFavorites();
};

display();
showFavorites();
fit();
