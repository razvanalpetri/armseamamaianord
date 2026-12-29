import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const N = 168;          // o lumină pentru fiecare oră din săptămână
const R = 1.62;         // raza inelului
const FOV = 32, CAM_Z = 11, WALL_Z = -2.2;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// x, y: fracțiuni din jumătatea ecranului; s: scară; aprins: lumini; tel: vizibilitatea telefonului
// m: valorile pentru ecrane înguste
const SCENE = {
  erou:     { x: .5,  y: .1,  s: 1.15, ry: -.42, rx: .06, aprins: N,   tel: 1, txt: '',         m: { x: 0, y: .3, s: .62 } },
  ore:      { x: -.48, y: .08, s: 1.15, ry: .36,  rx: .04, aprins: 20,  tel: 1, txt: '20 h',     m: { x: 0, y: .26, s: .72 } },
  procent:  { x: .48, y: .08, s: 1.15, ry: -.36, rx: .04, aprins: 101, tel: 1, txt: '55–|60%',   m: { x: 0, y: .26, s: .72 } },
  echipa:   { x: -.48, y: .08, s: 1.15, ry: .36,  rx: .04, aprins: N,   tel: 1, txt: '24/7',     m: { x: 0, y: .26, s: .72 } },
  lateral:  { x: 1.02, y: .1, s: 1.5,  ry: -.85, rx: .1,  aprins: N,   tel: 1, txt: '24/7',     m: { x: 1.5, y: .7, s: .8 } },
  departe:  { x: .74, y: .62, s: .8,  ry: -.6,  rx: .3,  aprins: 60,  tel: 0, txt: '24/7',     m: { x: 1.35, y: .8, s: .6 } },
  lateral2: { x: -.8, y: -.7, s: 1.1,  ry: .7,   rx: -.2, aprins: 110, tel: 0, txt: '24/7',    m: { x: -1.5, y: .7, s: .7 } },
  final:    { x: 0,   y: 0,   s: 0,    ry: 0,    rx: 0,   aprins: N,   tel: 0, txt: '24/7',     m: {} },
};

const canvas = document.getElementById('scena');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
catch { canvas.remove(); }          // fără WebGL rămâne fundalul cu falduri din CSS
if (renderer) start();

function start() {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(FOV, 1, .1, 60);
  cam.position.z = CAM_Z;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .03).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-4, 6, 7);
  scene.add(key);

  // ---- mătasea din fundal ----
  const wallU = {
    uT: { value: 0 }, uRing: { value: new THREE.Vector3() }, uR: { value: R }, uGlow: { value: 1 },
  };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(44, 18), new THREE.ShaderMaterial({
    uniforms: wallU, toneMapped: false,
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      varying vec2 p; uniform float uT,uR,uGlow; uniform vec3 uRing;
      float fald(vec2 q){
        float x=q.x+.07*sin(q.y*.34+uT*.35+q.x*.5)+.025*sin(q.y*.9-uT*.27+q.x*1.7);
        float w=x*4.6+1.1*sin(x*.93)+.7*sin(x*2.17+1.3);
        return .5*sin(w)+.17*sin(w*2.+.6+q.y*.12)+.05*sin(w*4.3+q.y*.3);
      }
      void main(){
        float e=.012,h=fald(p),dx=(fald(p+vec2(e,0.))-h)/e,dy=(fald(p+vec2(0.,e))-h)/e;
        vec3 n=normalize(vec3(-dx*.36,-dy*.36,1.));
        float dif=dot(n,normalize(vec3(-.55,.35,.8)));
        float spec=pow(max(dot(n,normalize(vec3(-.32,.2,1.))),0.),22.);
        vec3 c=mix(vec3(.865,.84,.853),vec3(.965,.95,.957),smoothstep(-.05,.95,dif));
        c=mix(c,c*.95,smoothstep(.1,-.6,h));
        c+=spec*.055;
        // umbra inelului pe material
        float ds=abs(length(p-uRing.xy-vec2(.55,-.6)*uR/1.62)-uR*1.06);
        c*=1.-.17*exp(-ds*ds*7./(uR*uR/2.6));
        // lumina inelului, prinsă de falduri
        vec2 d=uRing.xy-p; float r=length(d);
        float cat=.55+.75*clamp(dot(n.xy,normalize(d+1e-4))+.25,0.,1.);
        float a=uGlow*cat*.40*exp(-pow(abs(r-uR*.95)/(uR*.95),1.5)*1.5);
        c=mix(c,vec3(1.,.36,.70),clamp(a,0.,.55));
        gl_FragColor=vec4(c,1.);
      }`,
  }));
  wall.position.z = WALL_Z;
  scene.add(wall);

  // ---- ring light ----
  const rig = new THREE.Group(); scene.add(rig);
  const crom = new THREE.MeshPhysicalMaterial({ color: 0xf7e9ef, metalness: 1, roughness: .13, envMapIntensity: 1.25 });
  const portelan = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .28, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .75 });
  const negru = new THREE.MeshPhysicalMaterial({ color: 0x141113, roughness: .2, metalness: .5, clearcoat: 1 });

  // carcasa: profil rotunjit, rotit în jurul axei
  const W = .27, D = .15, c = .11, prof = [];
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]])
    for (let i = 0; i <= 8; i++) {
      const a = (a0 + i * 11.25) * Math.PI / 180;
      prof.push(new THREE.Vector2(R + sx * (W - c) + Math.cos(a) * c, sy * (D - c) + Math.sin(a) * c));
    }
  prof.push(prof[0].clone());
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof.reverse(), 160), portelan);
  body.rotation.x = Math.PI / 2;
  rig.add(body);
  for (const r of [R - W + .02, R + W - .02]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, .036, 16, 180), crom);
    t.position.z = D - .035; rig.add(t);
  }

  // cele 168 de lumini, pe trei rânduri decalate; prima e sus, sensul acelor de ceas
  const dummy = new THREE.Object3D();
  const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.036, 14, 10), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
  const haloPos = new Float32Array(N * 3), haloOn = new Float32Array(N);
  const OFF = new THREE.Color(0xc9c0c5), ON = new THREE.Color(0xff1a9d), SOFT = new THREE.Color(0xff8fcd), col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = Math.PI / 2 - (i / N) * Math.PI * 2, r = R + (i % 3 - 1) * .1;
    dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, D + .012);
    dummy.updateMatrix(); leds.setMatrixAt(i, dummy.matrix); leds.setColorAt(i, OFF);
    haloPos.set([dummy.position.x, dummy.position.y, D + .05], i * 3);
  }
  rig.add(leds);
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
  hg.setAttribute('on', new THREE.BufferAttribute(haloOn, 1));
  const haloU = { uPx: { value: 1 } };
  const halo = new THREE.Points(hg, new THREE.ShaderMaterial({
    uniforms: haloU, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'attribute float on;varying float o;uniform float uPx;void main(){o=on;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=uPx/-m.z;}',
    fragmentShader: 'varying float o;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(1.-d,0.),2.2);gl_FragColor=vec4(mix(vec3(1.,.1,.62),vec3(1.,.93,.97),smoothstep(.25,.0,d)),a*.6*o);}',
  }));
  rig.add(halo);

  // telefonul și suportul lui
  const phone = new THREE.Group(); rig.add(phone);
  const PW = .98, PH = 2.02;
  phone.add(new THREE.Mesh(new RoundedBoxGeometry(PW, PH, .11, 8, .055), crom));
  const shape = (w, h, r) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    const g = new THREE.ShapeGeometry(s, 12), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5);
    return g;
  };
  const bezel = new THREE.Mesh(shape(PW - .03, PH - .03, .05), negru);
  bezel.position.z = .0565; phone.add(bezel);
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 1080;
  const g2 = sc.getContext('2d');
  const tex = new THREE.CanvasTexture(sc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const screen = new THREE.Mesh(shape(PW - .09, PH - .09, .045), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.z = .06; phone.add(screen);
  for (const s of [1, -1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, R - W - PH / 2 + .06, 16), crom);
    arm.position.set(0, s * (PH / 2 + (R - W - PH / 2) / 2), -.03); phone.add(arm);
  }
  const stand = new THREE.Group(); rig.add(stand);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 9, 24), crom);
  pole.position.set(0, -R - W - 4.5, -.02); stand.add(pole);
  const joint = new THREE.Mesh(new THREE.CylinderGeometry(.105, .105, .34, 32), portelan);
  joint.position.set(0, -R - W - .1, -.02); stand.add(joint);

  let drawn = null;
  function drawScreen(txt) {
    drawn = txt;
    const g = g2.createLinearGradient(0, 0, 380, 1080);
    g.addColorStop(0, '#fff4fa'); g.addColorStop(.45, '#ffb3dc'); g.addColorStop(1, '#fe0e98');
    g2.fillStyle = g; g2.fillRect(0, 0, 512, 1080);
    g2.textAlign = 'center'; g2.fillStyle = '#121212';
    if (txt) {
      const rows = txt.split('|');
      g2.font = '400 188px Albert, sans-serif'; g2.textBaseline = 'middle';
      rows.forEach((t, i) => g2.fillText(t, 256, 500 + (i - (rows.length - 1) / 2) * 176, 440));
    } else {                                    // cadrul camerei, înainte de prima cifră
      g2.strokeStyle = '#fff'; g2.lineWidth = 7; g2.lineCap = 'round';
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x = 256 - sx * 150, y = 500 - sy * 210;
        g2.beginPath(); g2.moveTo(x, y + sy * 64); g2.lineTo(x, y); g2.lineTo(x + sx * 64, y); g2.stroke();
      }
      g2.beginPath(); g2.arc(256, 930, 52, 0, 7); g2.stroke();
      g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(256, 930, 37, 0, 7); g2.fill();
    }
    g2.fillStyle = '#121212'; g2.beginPath(); g2.roundRect(196, 34, 120, 32, 16); g2.fill();
    tex.needsUpdate = true;
  }

  // ---- scroll -> scenă ----
  const secs = [...document.querySelectorAll('[data-scena]')];
  let keys = [], small = false, haloK = 1, W0 = 1, H0 = 1, halfW = 1, halfH = 1;
  function measure() {
    W0 = canvas.clientWidth; H0 = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(W0, H0, false);
    cam.aspect = W0 / H0; cam.updateProjectionMatrix();
    halfH = Math.tan(FOV * Math.PI / 360) * CAM_Z; halfW = halfH * cam.aspect;
    haloK = renderer.getPixelRatio() * H0 * .8;
    small = innerWidth <= 860;
    const vh = innerHeight, max = document.documentElement.scrollHeight - vh;
    keys = secs.map(el => {
      const k = SCENE[el.dataset.scena], v = { ...k, ...(small ? k.m : null) };
      const r = el.getBoundingClientRect();
      v.at = clamp(r.top + scrollY + r.height / 2 - vh / 2, 0, max);
      // la final inelul înconjoară textul, oricare ar fi ecranul; centrat pe zona vizibilă
      if (el.dataset.scena === 'final') {
        v.s = Math.min(halfW * .97, halfH * (vh / H0) * (small ? .86 : .78)) / (R + W);
        v.y = 1 - vh / H0;
      }
      return v;
    });
  }
  const PROPS = ['x', 'y', 's', 'ry', 'rx', 'aprins', 'tel'];
  function target() {
    const y = scrollY; let i = 0;
    while (i < keys.length - 2 && y > keys[i + 1].at) i++;
    const a = keys[i], b = keys[i + 1], t = clamp((y - a.at) / Math.max(1, b.at - a.at));
    const e = smooth(.18, .82, t), o = { txt: t < .5 ? a.txt : b.txt };
    for (const p of PROPS) o[p] = mix(a[p], b[p], e);
    // la schimbare telefonul se întoarce o dată complet, ca cifra să se schimbe pe spate
    o.spin = a.txt !== b.txt && a.tel && b.tel ? smooth(.3, .7, t) * Math.PI * 2 : 0;
    // intervalul 55–60% apare în roz deschis
    o.soft = 1 - Math.min(1, Math.abs(y - keys[2].at) / (innerHeight * .6));
    return o;
  }

  let cur = null, mx = 0, my = 0, px = 0, py = 0, last = 0, t0 = 0, time = 0;
  if (!calm) addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }
  }, { passive: true });

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; t0 ||= now;
    if (!calm) time += dt;
    const o = target(), k = calm || !cur ? 1 : 1 - Math.exp(-dt * 7);
    cur ||= { ...o };
    for (const p of [...PROPS, 'spin', 'soft']) cur[p] = mix(cur[p], o[p], k);
    // un spin încheiat e același lucru cu zero: nu derula înapoi
    if (o.spin === 0 && cur.spin > Math.PI) cur.spin -= Math.PI * 2;
    if (o.spin > Math.PI && cur.spin < o.spin - Math.PI) cur.spin += Math.PI * 2;
    px = mix(px, mx, k * .6); py = mix(py, my, k * .6);
    const intro = calm ? 1 : smooth(.2, 1.9, (now - t0) / 1000);

    rig.position.set(cur.x * halfW, cur.y * halfH, 0);
    rig.scale.setScalar(cur.s);
    rig.rotation.set(cur.rx + py * .16 * cur.tel, cur.ry + px * .3, 0);
    phone.visible = cur.tel > .01; phone.scale.setScalar(Math.max(.001, cur.tel)); phone.rotation.y = cur.spin;
    stand.visible = cur.tel > .01; stand.position.y = -(1 - cur.tel) * 5; stand.scale.setScalar(Math.max(.001, cur.tel));
    haloU.uPx.value = haloK * cur.s;
    pole.visible = !small;                     // pe mobil tija ar trece peste text
    if (o.txt !== drawn) drawScreen(o.txt);

    const lit = cur.aprins * intro;
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const v = clamp(lit - i); sum += v; haloOn[i] = v;
      col.copy(ON);
      if (i >= 92) col.lerp(SOFT, cur.soft);
      leds.setColorAt(i, col.lerp(OFF, 1 - v));
      if (i >= 92) haloOn[i] *= 1 - cur.soft * .6;
    }
    leds.instanceColor.needsUpdate = true; hg.attributes.on.needsUpdate = true;

    const q = (CAM_Z - WALL_Z) / CAM_Z;        // proiecția inelului pe perete, văzută din cameră
    wallU.uRing.value.set(rig.position.x * q, rig.position.y * q, 0);
    wallU.uR.value = R * cur.s * q; wallU.uGlow.value = .25 + .75 * sum / N; wallU.uT.value = time;
    renderer.render(scene, cam);
  }

  measure(); drawScreen('');
  document.fonts?.load('400 100px Albert', '20h55–60%24/7').then(() => { drawScreen(drawn); measure(); if (calm) frame(performance.now()); });
  new ResizeObserver(() => { measure(); if (calm) frame(performance.now()); }).observe(document.body);
  addEventListener('resize', () => { measure(); if (calm) frame(performance.now()); });
  if (calm) { addEventListener('scroll', () => requestAnimationFrame(frame), { passive: true }); frame(performance.now()); }
  else renderer.setAnimationLoop(frame);
}
