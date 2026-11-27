"use strict";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const meshSide = 23;
const meshEdge = 1.43;
const meshStep = 2 * meshEdge / (meshSide - 1);

function makeSurface() {
  const count = meshSide ** 2;
  const x = new Float32Array(count), y = new Float32Array(count);
  const dx = new Float32Array(count), dy = new Float32Array(count), depth = new Float32Array(count);
  const vx = new Float32Array(count), vy = new Float32Array(count), vz = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    x[i] = i % meshSide * meshStep - meshEdge;
    y[i] = Math.floor(i / meshSide) * meshStep - meshEdge;
  }

  function step(dt, contacts, preset, settings) {
    const spring = preset.spring * settings.elasticity / 100;
    const drag = Math.exp(-preset.damping * dt);
    const waveAmount = preset.wobble * settings.wobble / 100;
    const reach = preset.radius;
    const restSpeed = preset.recovery * settings.recovery / 100;
    let energy = 0;
    for (const touch of contacts) {
      touch.age += dt;
      touch.force = touch.down
        ? 1 - .55 * Math.exp(-touch.age * 9)
        : touch.force * Math.exp(-restSpeed * dt);
      touch.speed *= Math.exp(-8 * dt);
    }
    for (let i = 0; i < count; i++) {
      const left = i % meshSide ? i - 1 : i;
      const right = i % meshSide < meshSide - 1 ? i + 1 : i;
      const top = i >= meshSide ? i - meshSide : i;
      const bottom = i < count - meshSide ? i + meshSide : i;
      let tx = 0, ty = 0, tz = 0;
      for (const touch of contacts) {
        if (touch.force < .003) continue;
        const u = x[i] - touch.x, v = y[i] - touch.y;
        const distance = (u*u + v*v) / (reach*reach);
        const local = 1 / (1 + distance * distance * 1.9);
        const rim = Math.max(0, 1 - Math.abs(distance - 1.12) / 1.15);
        const pressure = touch.force * touch.pressure * preset.soft * settings.softness / 100;
        const influence = pressure * local;
        const bulge = pressure * rim * preset.bulge;
        const driftX = clamp(touch.toX - touch.x, -.95, .95);
        const driftY = clamp(touch.toY - touch.y, -.95, .95);
        const motion = Math.min(.15, touch.speed * .019);
        tx += (driftX * preset.pull * (.56 + .44 * local) + touch.dirX * motion) * influence + u * (bulge * .62 - influence * .14);
        ty += (driftY * preset.pull * (.56 + .44 * local) + touch.dirY * motion) * influence + v * (bulge * .62 - influence * .14);
        tz += -.57 * influence + .84 * bulge;
        if (!touch.down && waveAmount > .005) {
          const wave = Math.sin(touch.release * (17 + preset.wave * 2.4) - Math.sqrt(distance) * 3);
          const water = preset.wave > 5 ? .42 : .13;
          const spread = local + water * Math.max(0, 1 - distance * .12);
          tz += wave * touch.force * waveAmount * spread;
          tx += u * wave * touch.force * waveAmount * spread * .22;
          ty += v * wave * touch.force * waveAmount * spread * .22;
        }
      }
      const link = preset.wave * 7.5;
      vx[i] = (vx[i] + dt * (spring * (clamp(tx,-.9,.9) - dx[i]) + link * (dx[left]+dx[right]+dx[top]+dx[bottom]-4*dx[i]))) * drag;
      vy[i] = (vy[i] + dt * (spring * (clamp(ty,-.9,.9) - dy[i]) + link * (dy[left]+dy[right]+dy[top]+dy[bottom]-4*dy[i]))) * drag;
      vz[i] = (vz[i] + dt * (spring * (clamp(tz,-1,.46) - depth[i]) + link * (depth[left]+depth[right]+depth[top]+depth[bottom]-4*depth[i]))) * drag;
      dx[i] += dt * vx[i];
      dy[i] += dt * vy[i];
      depth[i] += dt * vz[i];
      energy = Math.max(energy, Math.abs(dx[i])+Math.abs(dy[i])+Math.abs(depth[i])+.05*(Math.abs(vx[i])+Math.abs(vy[i])+Math.abs(vz[i])));
    }
    for (const touch of contacts) if (!touch.down) touch.release += dt;
    return energy;
  }

  function sample(u, v) {
    const ax = clamp((u + meshEdge) / meshStep, 0, meshSide - 1.0001);
    const ay = clamp((v + meshEdge) / meshStep, 0, meshSide - 1.0001);
    const ix = Math.floor(ax), iy = Math.floor(ay), i = iy * meshSide + ix;
    const fx = ax - ix, fy = ay - iy;
    const blend = field => (field[i]*(1-fx)+field[i+1]*fx)*(1-fy) +
      (field[i+meshSide]*(1-fx)+field[i+meshSide+1]*fx)*fy;
    return [u+blend(dx), v+blend(dy), blend(depth)];
  }

  function reset() {
    for (const field of [dx,dy,depth,vx,vy,vz]) field.fill(0);
  }
  return {step, sample, reset};
}

function mix(hex, other, t) {
  const a = Number.parseInt(hex.slice(1),16), b = Number.parseInt(other.slice(1),16);
  return 'rgb(' + [16,8,0].map(shift => Math.round((a >> shift & 255)*(1-t)+(b >> shift & 255)*t)).join(',') + ')';
}

function trace(ctx, points, project) {
  const nodes = points.map(([x,y]) => project(x,y));
  ctx.moveTo(nodes[0][0],nodes[0][1]);
  for (let i=0; i<nodes.length; i++) {
    const n = nodes.length;
    const a = nodes[(i+n-1)%n], b = nodes[i], c = nodes[(i+1)%n], d = nodes[(i+2)%n];
    ctx.bezierCurveTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,c[0],c[1]);
  }
  ctx.closePath();
}

function outline(ctx, item, project) {
  ctx.beginPath();
  trace(ctx,item.outline,project);
  if (item.hole) trace(ctx,item.hole,project);
}

function hitPaths(shapes) {
  const out = {};
  for (const [key, shape] of Object.entries(shapes)) {
    const path = new Path2D();
    trace(path,shape.outline,(x,y)=>[x,y]);
    if (shape.hole) trace(path,shape.hole,(x,y)=>[x,y]);
    out[key] = path;
  }
  return out;
}

const pigments = {cream:"#fff1d7", rose:"#e577a4", caramel:"#a75548", ink:"#64384e", leaf:"#85b99c",rib:"#ffffff"};
const specks = Array.from({length: 280}, (_, i) => [
  Math.sin(i*71.29)*.98, Math.sin(i*53.51+1.2)*.83, .002+((i*37)%19)/2200,
]);

function paintToy(ctx, shape, color, finish, sample, contacts = [], thumbnail = false, dentRadius = .43) {
  const shadow = ctx.createRadialGradient(.03,.75,.1,.03,.75,1.05);
  shadow.addColorStop(0,'rgba(68,35,92,.27)');
  shadow.addColorStop(1,'rgba(68,35,92,0)');
  if (!thumbnail) {
    ctx.save();
    ctx.translate(0,.47);
    ctx.scale(1,.37);
    ctx.fillStyle = shadow;
    ctx.fillRect(-1.55,-.45,3.1,2.4);
    ctx.restore();
  }

  outline(ctx,shape,sample);
  const [lightX,lightY] = sample(-.52,-.94);
  const [shadeX,shadeY] = sample(.32,.92);
  const body = ctx.createLinearGradient(lightX,lightY,shadeX,shadeY);
  body.addColorStop(0,mix(color,'#ffffff',.79));
  body.addColorStop(.36,mix(color,'#ffffff',.31));
  body.addColorStop(.68,color);
  body.addColorStop(1,mix(color,'#5d3b78',.38));
  ctx.globalAlpha = finish.alpha;
  ctx.fillStyle = body;
  ctx.fill('evenodd');
  ctx.globalAlpha = 1;
  const edge = ctx.createLinearGradient(-.35,-.91,.48,.93);
  edge.addColorStop(0,'rgba(255,255,255,' + finish.rim + ')');
  edge.addColorStop(.55,mix(color,'#ffffff',.23));
  edge.addColorStop(1,mix(color,'#583f72',.4));
  ctx.strokeStyle = edge;
  ctx.globalAlpha = .64;
  ctx.lineWidth = .027;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.clip('evenodd');

  if (finish.pearl) {
    const glaze = ctx.createLinearGradient(-.94,.53,.79,-.53);
    glaze.addColorStop(0,'#ffe8a460');
    glaze.addColorStop(.5,'#ffffff00');
    glaze.addColorStop(1,'#c8aeff72');
    ctx.fillStyle = glaze;
    ctx.fillRect(-2,-2,4,4);
  }

  for (const detail of shape.details ?? []) {
    ctx.beginPath();
    trace(ctx,detail.path,sample);
    if (detail.hole) trace(ctx,detail.hole,sample);
    const pigment = detail.tone === 'rib' ? mix(color,'#ffffff',.7) : mix(pigments[detail.tone],color,.20);
    const [topX,topY] = sample(-.23,-.78);
    const [bottomX,bottomY] = sample(.26,.82);
    const fill = ctx.createLinearGradient(topX,topY,bottomX,bottomY);
    fill.addColorStop(0,'#fff7ee');
    fill.addColorStop(.3,pigment);
    fill.addColorStop(1,detail.tone === 'ink' ? '#4e3347' : pigment);
    ctx.globalAlpha = (detail.tone === 'rib' ? .46 : .96) * Math.max(.65, finish.alpha);
    ctx.fillStyle = fill;
    ctx.fill('evenodd');
    ctx.globalAlpha = 1;
  }

  if (shape.sprinkles || finish.grain) {
    const count = finish.grain === 1 ? 280 : 125;
    for (let i=0; i<count; i++) {
      const [x,y,r] = specks[i];
      const [u,v] = sample(x,y);
      ctx.fillStyle = shape.sprinkles && i<26 ? ['#fff7c9','#9cdec8','#c9adfb'][i%3] :
        finish.grain === 2 ? (i%4 ? '#fff9' : '#fff') : (i%2 ? '#6e387b1a' : '#fff5');
      ctx.beginPath();
      ctx.ellipse(u,v,r*(shape.sprinkles && i<26 ? 2.4 : 1),r,.6,0,Math.PI*2);
      ctx.fill();
    }
  }

  // Specular highlights follow the sheet instead of staying fixed to the stage.
  const [lx,ly,lz=0] = sample(-.37,-.43);
  ctx.save();
  ctx.translate(lx,ly); ctx.rotate(-.27); ctx.scale(1,.44);
  const gloss = ctx.createRadialGradient(0,0,.018,0,0,.63);
  gloss.addColorStop(0,'rgba(255,255,255,' + clamp(.8*finish.gloss+lz*.19,0,.96) + ')');
  gloss.addColorStop(.43,'rgba(255,255,255,' + .22*finish.gloss + ')');
  gloss.addColorStop(1,'#ffffff00');
  ctx.fillStyle = gloss;
  ctx.fillRect(-.65,-.65,1.3,1.3);
  ctx.restore();

  if (finish.rim > .6) {
    outline(ctx,shape,sample);
    ctx.lineWidth = .085;
    ctx.globalAlpha = .48;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  for (const contact of contacts) {
    const [u,v,z] = sample(contact.x,contact.y);
    const amount = clamp(Math.abs(z)*1.25 + contact.force*.19,0,.75);
    if (amount < .012) continue;
    const r = dentRadius * 1.15;
    const shade = ctx.createRadialGradient(u-.035,v-.052,.005,u,v,r);
    shade.addColorStop(0,'rgba(76,40,105,' + amount*.57 + ')');
    shade.addColorStop(.49,'rgba(103,59,113,' + amount*.3 + ')');
    shade.addColorStop(.73,'rgba(255,252,249,' + amount*.66 + ')');
    shade.addColorStop(1,'#ffffff00');
    ctx.fillStyle = shade;
    ctx.fillRect(u-r,v-r,r*2,r*2);
  }
  ctx.restore();
}
