import * as THREE from 'three';

// Berlin bei Nacht. Alle Texturen, Modelle und Effekte entstehen hier im Code.
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const C = x => new THREE.Color(x);
let seed = 825197;
function rand(){ seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
const pick = a => a[Math.floor(rand()*a.length)];
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = x => {x=clamp(x,0,1);return x*x*(3-2*x);};
const TAU = Math.PI*2;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65,1,.12,650);
const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.05;
renderer.outputColorSpace=THREE.SRGBColorSpace;
document.querySelector('#viewport').appendChild(renderer.domElement);
const canvasTex = (w,h,draw) => {
  const c=document.createElement('canvas');c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  return t;
};
function dataTex(data,w,h,linear=true){
  const t=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipMapLinearFilter;
  t.generateMipmaps=true;if(!linear)t.colorSpace=THREE.SRGBColorSpace;
  t.needsUpdate=true;return t;
}

// Equirectangular HDR sky: a cool moon, halo, horizon haze and stars.
function makeSky(){
  const w=1024,h=512, a=new Float32Array(w*h*4);
  const moon=V(-.54,.34,-.77).normalize();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const lat=((y+.5)/h-.5)*Math.PI, lon=((x+.5)/w-.5)*TAU;
    const d=V(Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon));
    const ang=Math.acos(clamp(d.dot(moon),-1,1));
    const haze=Math.exp(-Math.abs(d.y)*13);
    const halo=Math.exp(-ang*ang/0.012);
    const disk=1-smooth((ang-.031)/.004);
    const crater=.78+.12*Math.sin(x*.53+Math.sin(y*.7)*2)+.1*Math.cos(y*.43+x*.28);
    const i=(y*w+x)*4;
    a[i]=.009+.043*haze+.15*halo+disk*crater*7;
    a[i+1]=.018+.055*haze+.28*halo+disk*crater*9;
    a[i+2]=.046+.085*haze+.62*halo+disk*crater*13;
    a[i+3]=1;
  }
  for(let n=0;n<3500;n++){
    const x=Math.floor(rand()*w),y=Math.floor(h*(.5+rand()*.49));
    const i=(y*w+x)*4,b=.25+Math.pow(rand(),5)*4;
    a[i]+=b*.75;a[i+1]+=b*.85;a[i+2]+=b;
  }
  const t=new THREE.DataTexture(a,w,h,THREE.RGBAFormat,THREE.FloatType);
  t.mapping=THREE.EquirectangularReflectionMapping;
  t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;
  scene.background=t;scene.backgroundIntensity=.8;
  const pm=new THREE.PMREMGenerator(renderer);
  scene.environment=pm.fromEquirectangular(t).texture;
  scene.environmentIntensity=.7;pm.dispose();
}
makeSky();
scene.fog=new THREE.FogExp2(0x14243a,.0038);
scene.add(new THREE.HemisphereLight(0x9fbfff,0x39435b,1.1));
const moonLight=new THREE.DirectionalLight(0xa6caff,2.1);
moonLight.castShadow=true;moonLight.shadow.mapSize.set(2048,2048);
Object.assign(moonLight.shadow.camera,{left:-35,right:35,top:35,bottom:-35,near:1,far:130});
moonLight.shadow.camera.updateProjectionMatrix();
moonLight.shadow.bias=-.0004;moonLight.shadow.normalBias=.035;
scene.add(moonLight,moonLight.target);

// Seamless height fields with finite difference normals and wetness masks.
function makeSurface(kind){
  const n=512, heights=new Float32Array(n*n), colors=new Uint8Array(n*n*4);
  const rough=new Uint8Array(n*n*4), normals=new Uint8Array(n*n*4);
  const cols=kind==='road'?12:18, rows=kind==='road'?16:32;
  const hash=(x,y)=>{let z=Math.imul((x+113)|0,374761393)^Math.imul((y+71)|0,668265263);z=Math.imul(z^(z>>>13),1274126177);return ((z^(z>>>16))>>>0)/4294967296;};
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const gy=y/n*rows, row=Math.floor(gy), gx=x/n*cols+(row%2)*.5;
    const col=Math.floor(gx), fx=gx-col, fy=gy-row;
    const grain=hash(x,y);
    const edge=Math.min(fx,1-fx,fy*.8,(1-fy)*.8);
    const bevel=smooth((edge-.018)/.115);
    const cell=hash((col+cols)%cols,row);
    const wave=(Math.sin(TAU*x/n*3+Math.sin(TAU*y/n*2)*1.6)+Math.cos(TAU*y/n*4-TAU*x/n*2))*.25+.5;
    const puddle=kind==='road'?smooth((wave-.56)/.18):0;
    const height=(bevel*(.55+cell*.22)+grain*.045)*(1-puddle*.96);
    heights[y*n+x]=height;
    const i=(y*n+x)*4;
    const value=kind==='road'?mix(32+cell*27+grain*10,24,puddle):mix(62+cell*21+grain*10,45,1-bevel);
    colors[i]=value*.83;colors[i+1]=value*.94;colors[i+2]=value*1.10;colors[i+3]=255;
    const r=kind==='road'?mix(.30+cell*.20,.045,puddle):.78;
    rough[i]=rough[i+1]=rough[i+2]=r*255;rough[i+3]=255;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const at=(xx,yy)=>heights[((yy+n)%n)*n+(xx+n)%n];
    const dx=(at(x-1,y)-at(x+1,y))*3.2,dy=(at(x,y-1)-at(x,y+1))*3.2;
    const l=Math.sqrt(dx*dx+dy*dy+1),i=(y*n+x)*4;
    normals[i]=(dx/l*.5+.5)*255;normals[i+1]=(dy/l*.5+.5)*255;
    normals[i+2]=(1/l*.5+.5)*255;normals[i+3]=255;
  }
  return {map:dataTex(colors,n,n,false),normalMap:dataTex(normals,n,n),roughnessMap:dataTex(rough,n,n)};
}
const roadMaps=makeSurface('road'), brickMaps=makeSurface('brick');
const roadMat=new THREE.MeshStandardMaterial({...roadMaps,roughness:1,metalness:.22,normalScale:new THREE.Vector2(1.5,1.5)});
const road=new THREE.Mesh(new THREE.BufferGeometry(),roadMat);
road.receiveShadow=true;scene.add(road);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1200,1200),new THREE.MeshStandardMaterial({color:0x202833,roughness:.83}));
ground.rotation.x=-Math.PI/2;ground.position.y=-.10;ground.receiveShadow=true;scene.add(ground);

// A closed city circuit, parameterized by distance.
const curve=new THREE.CatmullRomCurve3([
  V(0,0,145),V(0,0,65),V(0,0,-45),V(0,0,-155),V(30,0,-220),
  V(100,0,-235),V(157,0,-190),V(165,0,-70),V(165,0,65),
  V(150,0,158),V(95,0,205),V(30,0,198)
],true,'catmullrom',.4);
curve.arcLengthDivisions=3000;
const length=curve.getLength();
function frame(s){
  const t=((s/length)%1+1)%1,p=curve.getPointAt(t),f=curve.getTangentAt(t).normalize();
  return {p,f,r:V(-f.z,0,f.x)};
}
function ribbon(lo,hi,y,tile,material){
  const pos=[],uv=[],idx=[],steps=900;
  for(let i=0;i<=steps;i++){
    const s=i/steps*length,{p,r}=frame(s);
    for(const d of [lo,hi]){
      pos.push(p.x+r.x*d,y,p.z+r.z*d);uv.push((d-lo)/tile,s/tile);
    }
    if(i<steps){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(idx);g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  if(material===roadMat){road.geometry.dispose();road.geometry=g;return road;}
  const m=new THREE.Mesh(g,material);m.receiveShadow=true;scene.add(m);return m;
}
ribbon(-8,8,.015,4,roadMat);
const walkMat=new THREE.MeshStandardMaterial({color:0x77777a,roughness:.83,normalMap:brickMaps.normalMap,normalScale:new THREE.Vector2(.55,.55)});
ribbon(-14,-8,.14,3,walkMat);ribbon(8,14,.14,3,walkMat);

// The planar reflection is projected onto the road, distorted by its stone normals.
const reflection=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
const reflectionMatrix=new THREE.Matrix4(), mirrorCamera=new THREE.PerspectiveCamera();
roadMat.onBeforeCompile = shader => {
  shader.uniforms.uReflection={value:reflection.texture};
  shader.uniforms.uReflectMatrix={value:reflectionMatrix};
  shader.vertexShader='uniform mat4 uReflectMatrix; varying vec4 vReflect; varying vec2 vRoadUV;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
    'vReflect=uReflectMatrix*modelMatrix*vec4(position,1.0); vRoadUV=uv;\n#include <project_vertex>');
  shader.fragmentShader='uniform sampler2D uReflection; varying vec4 vReflect; varying vec2 vRoadUV;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
    'vec2 rip=texture2D(normalMap,vRoadUV).xy*2.0-1.0;\n'+
    'float wet=1.0-smoothstep(0.07,0.34,texture2D(roughnessMap,vRoadUV).g);\n'+
    'vec2 refUV=vReflect.xy/vReflect.w + rip*mix(0.014,0.002,wet);\n'+
    'vec3 reflected=texture2D(uReflection,clamp(refUV,0.001,0.999)).rgb;\n'+
    'float fres=pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),3.0);\n'+
    'outgoingLight=mix(outgoingLight,reflected,(0.18+0.52*fres)*mix(0.65,1.0,wet));\n#include <opaque_fragment>');
};

// Batch static details by geometry and material.
const box=new THREE.BoxGeometry(1,1,1);
const trunkGeo=new THREE.CylinderGeometry(.68,1,1,8);
const crownGeo=new THREE.IcosahedronGeometry(1,1);
const sphereGeo=new THREE.SphereGeometry(1,16,10);
const batches=new Map(), dummy=new THREE.Object3D();
function standard(color,opts={}){return new THREE.MeshStandardMaterial({color,roughness:.72,...opts});}
function batch(geo,mat,p,scale,rotation=null){
  const key=geo.uuid+mat.uuid;
  if(!batches.has(key))batches.set(key,{geo,mat,matrices:[]});
  dummy.position.copy(p);dummy.scale.copy(scale);
  if(rotation?.isQuaternion)dummy.quaternion.copy(rotation);
  else dummy.rotation.set(0,rotation||0,0);
  dummy.updateMatrix();batches.get(key).matrices.push(dummy.matrix.clone());
}
const rotY=a=>new THREE.Quaternion().setFromAxisAngle(V(0,1,0),a);
function localAt(origin,yaw,x,y,z){
  return V(origin.x+Math.cos(yaw)*x+Math.sin(yaw)*z,origin.y+y,
    origin.z-Math.sin(yaw)*x+Math.cos(yaw)*z);
}
const dark=standard(0x222b37), trim=standard(0x9e9b92), metal=standard(0x333f4a,{metalness:.75,roughness:.35});
const glassDark=standard(0x223f55,{metalness:.65,roughness:.17});
const litWindows=[
  standard(0x705037,{emissive:0xffb96b,emissiveIntensity:1.15,roughness:.28}),
  standard(0x534d42,{emissive:0xffde99,emissiveIntensity:.8,roughness:.25}),
  standard(0x334654,{emissive:0x8bc7ff,emissiveIntensity:.55,roughness:.25})
];
const wallMats=[0xa69482,0x988d87,0xa69e91,0x8f7871,0x78838b,0x9b897c].map(
  color=>standard(color,{normalMap:brickMaps.normalMap,normalScale:new THREE.Vector2(.75,.75),roughness:.82})
);
const wood=standard(0x514036), leaves=[0x263e36,0x30473c,0x384d40].map(c=>standard(c));
const standardMarker=standard(0x777675,{roughness:.65});
// Keep the brick relief at a consistent scale on differently sized blocks.
for(const mat of wallMats){
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n#ifdef USE_INSTANCING\n'+
      'vec3 sz=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));\n'+
      'vec2 dim=abs(normal.x)>0.5?sz.zy:(abs(normal.y)>0.5?sz.xz:sz.xy);\n'+
      'vNormalMapUv=uv*dim/3.0;\n#endif');
  };
}
const amber=standard(0xffd18b,{emissive:0xffa642,emissiveIntensity:5});
const signNames=['SPÄTI','CAFÉ MITTE','BÜCHER','KIOSK','BÄCKEREI','BERLIN BAR','APOTHEKE','KINO','MARKT','ATELIER'];
const signs=signNames.map((name,i)=>{
  const tex=canvasTex(512,96,(ctx,w,h)=>{
    ctx.fillStyle=['#243440','#472e29','#263632'][i%3];ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#b99564';ctx.lineWidth=3;ctx.strokeRect(5,5,w-10,h-10);
    ctx.font='bold 49px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#ffd69b';ctx.fillText(name,w/2,h/2+2);
  });
  return standard(0xffffff,{map:tex,emissive:0xffc47f,emissiveMap:tex,emissiveIntensity:.6});
});
const plane=new THREE.PlaneGeometry(1,1);
const aoTex=canvasTex(64,128,(ctx,w,h)=>{
  const g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.45,'rgba(0,0,0,.09)');
  g.addColorStop(1,'rgba(0,0,0,.65)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
});
const aoMat=new THREE.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
const cornerTex=canvasTex(128,8,(ctx,w,h)=>{
  const g=ctx.createLinearGradient(0,0,w,0);
  g.addColorStop(0,'rgba(0,0,0,.38)');g.addColorStop(.11,'rgba(0,0,0,0)');
  g.addColorStop(.89,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.38)');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
});
const cornerMat=new THREE.MeshBasicMaterial({map:cornerTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
function building(p,yaw,w,d,h,mat){
  const q=rotY(yaw);
  const at=(x,y,z)=>localAt(p,yaw,x,y,z);
  const b=(m,x,y,z,a,c,e)=>batch(box,m,at(x,y,z),V(a,c,e),q);
  b(mat,0,h/2,0,w,h,d);
  b(trim,0,h-.12,0,w+.38,.26,d+.38);
  b(dark,0,h+.12,0,w+.12,.22,d+.12);
  b(mat,0,h+.5,-d/2+.12,w,.8,.24);
  b(trim,0,3.25,d/2+.1,w,.2,.3);
  // A soft contact gradient grounds the facade in the pavement.
  batch(plane,aoMat,at(0,.8,d/2+.018),V(w,1.6,1),q);
  batch(plane,cornerMat,at(0,h/2,d/2+.022),V(w,h,1),q);
  const count=Math.max(2,Math.floor(w/2.6)), gap=w/count;
  for(let col=0;col<count;col++){
    const x=-w/2+gap*(col+.5);
    b(metal,x,1.55,d/2+.06,gap-.18,2.65,.14);
    b(rand()<.74?pick(litWindows):glassDark,x,1.55,d/2+.15,gap-.39,2.38,.08);
    b(wood,x,1.55,d/2+.21,.065,2.4,.06);
  }
  const floors=Math.floor((h-3.6)/2.9);
  for(let floor=0;floor<floors;floor++){
    const y=4.95+floor*2.9;
    b(trim,0,y-1.28,d/2+.045,w,.10,.13);
    for(let col=0;col<count;col++){
      const x=-w/2+gap*(col+.5);
      b(dark,x,y,d/2+.045,1.48,2.05,.12);
      b(trim,x,y,d/2+.11,1.36,1.94,.10);
      b(rand()<.58?pick(litWindows):glassDark,x,y+.015,d/2+.18,1.13,1.68,.07);
      b(metal,x,y,d/2+.23,.045,1.7,.045);
      b(trim,x,y-.98,d/2+.25,1.62,.13,.45);
      if(floor>0 && rand()<.28){
        b(trim,x,y-.92,d/2+.48,1.82,.17,1);
        b(metal,x,y-.18,d/2+.94,1.82,.065,.065);
        for(let j=0;j<6;j++)b(metal,x-.82+j*.328,y-.56,d/2+.94,.035,.72,.035);
        b(metal,x-.87,y-.18,d/2+.5,.045,.05,.9);
        b(metal,x+.87,y-.18,d/2+.5,.045,.05,.9);
      }
    }
  }
  const sign=pick(signs);
  b(metal,0,3,d/2+.19,Math.min(w-.3,5.5),.57,.22);
  batch(plane,sign,at(0,3,d/2+.31),V(Math.min(w-.4,5.3),.49,1),q);
}
for(let s=0;s<length;s+=24){
  const {p,r}=frame(s);
  for(const side of [-1,1]){
    // Leave the approach to the gate open.
    if(Math.abs(p.x)<15 && p.z< -105 && p.z> -175)continue;
    const d=7+rand()*4, center=p.clone().addScaledVector(r,side*(14+d/2+1));
    const face=r.clone().multiplyScalar(-side);
    const yaw=Math.atan2(face.x,face.z);
    building(center,yaw,20+rand()*2,d,10+Math.floor(rand()*4)*2.9,pick(wallMats));
  }
}
// Brandenburg Gate: the road passes through the central opening.
const stone=standard(0xb7a48d,{normalMap:brickMaps.normalMap,normalScale:new THREE.Vector2(.35,.35)});
const gateZ=-127;
function gateBox(m,x,y,z,a,b,c){batch(box,m,V(x,y,gateZ+z),V(a,b,c));}
for(const x of [-14,-10,-6.8,6.8,10,14]){
  gateBox(stone,x,.3,0,2.1,.6,5.8);
  batch(trunkGeo,stone,V(x,4.3,gateZ),V(.77,7.5,.77));
  gateBox(stone,x,8.1,0,1.9,.55,5.4);
}
gateBox(stone,0,8.8,0,31,1.05,6.2);
gateBox(trim,0,9.45,0,32,.25,6.6);
gateBox(stone,0,10.1,0,23,1.05,5.4);
gateBox(trim,0,10.7,0,24,.25,5.8);
for(let x=-2.4;x<=2.4;x+=1.2){
  batch(sphereGeo,metal,V(x,11.7,gateZ),V(.42,.72,.9));
  batch(trunkGeo,metal,V(x,11.1,gateZ),V(.2,.8,.2));
}
// Fernsehturm, including the reflective sphere and antenna.
const tower=V(74,0,-280);
batch(trunkGeo,stone,tower.clone().add(V(0,23,0)),V(2.3,46,2.3));
batch(sphereGeo,standard(0x9bafbd,{metalness:.86,roughness:.22}),tower.clone().add(V(0,49,0)),V(5.3,5.3,5.3));
for(let y=46;y<=52;y+=1.25)batch(trunkGeo,glassDark,tower.clone().add(V(0,y,0)),V(4.9, .15,4.9));
batch(trunkGeo,trim,tower.clone().add(V(0,62,0)),V(.65,22,.65));
batch(sphereGeo,amber,tower.clone().add(V(0,73,0)),V(.35,.35,.35));

const lampPositions=[];
for(let s=8;s<length;s+=19){
  const {p,r}=frame(s);
  for(const side of [-1,1]){
    const base=p.clone().addScaledVector(r,side*9.2);
    batch(trunkGeo,metal,base.clone().add(V(0,2.65,0)),V(.095,5.1,.095));
    batch(trunkGeo,metal,base.clone().add(V(0,.38,0)),V(.22,.6,.22));
    const head=base.clone().addScaledVector(r,-side*.65);head.y=5.18;
    const yaw=Math.atan2(r.x,r.z);
    batch(box,metal,head.clone().add(V(0,.1,0)),V(.45,.18,1.15),yaw);
    batch(box,amber,head,V(.36,.07,.95),yaw);
    lampPositions.push(head);
    // Street trees: irregular branches and layered crowns.
    const tree=p.clone().addScaledVector(r,side*12.3);
    batch(trunkGeo,wood,tree.clone().add(V(0,1.6,0)),V(.23,3.2,.23));
    const crown=tree.clone().add(V(0,3.8+rand()*.5,0));
    batch(crownGeo,pick(leaves),crown,V(1.45,1.85,1.45),rand()*TAU);
    for(let k=0;k<3;k++){
      const a=k*TAU/3+rand();
      batch(crownGeo,pick(leaves),crown.clone().add(V(Math.cos(a)*.85,-.25+rand()*.6,Math.sin(a)*.85)),
        V(.9,1.1,.9),rand()*TAU);
    }
  }
}
for(let s=0;s<length;s+=5){
  const {p,f}=frame(s);
  batch(box,standardMarker,p.clone().add(V(0,.032,0)),V(.11,.025,.5),Math.atan2(-f.x,-f.z));
}
for(let s=0;s<length;s+=1.45){
  const {p,f,r}=frame(s),yaw=Math.atan2(-f.x,-f.z);
  for(const side of [-1,1]){
    batch(box,trim,p.clone().addScaledVector(r,side*8.05).add(V(0,.09,0)),V(.22,.19,1.40),yaw);
  }
}

// Rounded, lofted sports car with separate glazing, trim, lamps and wheels.
function roundedBox(w,h,d,r){
  const g=new THREE.BoxGeometry(w,h,d,6,6,6),pos=g.attributes.position,norm=g.attributes.normal;
  const inner=V(w/2-r,h/2-r,d/2-r),v=V(),q=V(),n=V();
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i);
    q.set(clamp(v.x,-inner.x,inner.x),clamp(v.y,-inner.y,inner.y),clamp(v.z,-inner.z,inner.z));
    n.copy(v).sub(q).normalize();v.copy(q).addScaledVector(n,r);
    pos.setXYZ(i,v.x,v.y,v.z);norm.setXYZ(i,n.x,n.y,n.z);
  }
  return g;
}
function bodyGeometry(){
  const sections=[
    [-2.18,.68,.57,.19],[-2.05,.86,.60,.26],[-1.65,.95,.64,.30],
    [-.75,.96,.68,.32],[.35,.95,.69,.33],[1.32,.96,.68,.33],
    [1.92,.89,.64,.28],[2.16,.74,.61,.21]
  ],p=[],idx=[],N=24;
  const pow=(v,e)=>Math.sign(v)*Math.pow(Math.abs(v),e);
  for(const [z,w,y,h] of sections)for(let j=0;j<N;j++){
    const a=j/N*TAU;p.push(w*pow(Math.cos(a),.48),y+h*pow(Math.sin(a),.64),z);
  }
  for(let i=0;i<sections.length-1;i++)for(let j=0;j<N;j++){
    const a=i*N+j,b=i*N+(j+1)%N,c=(i+1)*N+j,d=(i+1)*N+(j+1)%N;
    idx.push(a,b,c,b,d,c);
  }
  for(let j=1;j<N-1;j++){idx.push(0,j+1,j);const a=(sections.length-1)*N;idx.push(a,a+j,a+j+1);}
  const g=new THREE.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.computeVertexNormals();return g;
}
const bodyGeo=bodyGeometry();
const cabinGeo=roundedBox(1.62,.67,1.92,.18);
{
  const a=cabinGeo.attributes.position;
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i),t=clamp((y+.335)/.67,0,1);
    a.setXYZ(i,x*(1-.17*t),y,z*(1-.29*t)+.08*t);
  }
  cabinGeo.computeVertexNormals();
}
const paintColors=[0x116e91,0x832c35,0x51596b,0x9d7540,0x355a50];
const paints=paintColors.map(color=>standard(color,{metalness:.75,roughness:.22,envMapIntensity:1.3}));
const carGlass=standard(0x345367,{metalness:.86,roughness:.10,envMapIntensity:2});
const tireMat=standard(0x12151b,{roughness:.93});
const chrome=standard(0xadb7be,{metalness:.93,roughness:.22});
const redLamp=standard(0xff2b30,{emissive:0xff101b,emissiveIntensity:5});
const whiteLamp=standard(0xd7efff,{emissive:0xb5deff,emissiveIntensity:6});
const wheelGeo=new THREE.CylinderGeometry(1,1,1,24);
const carDetailBox=roundedBox(1,1,1,.14);
const contactTex=canvasTex(128,128,(ctx,w,h)=>{
  const g=ctx.createRadialGradient(w/2,h/2,4,w/2,h/2,w/2);
  g.addColorStop(0,'rgba(0,0,0,.75)');g.addColorStop(.55,'rgba(0,0,0,.53)');g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
});
const contactMat=new THREE.MeshBasicMaterial({map:contactTex,transparent:true,depthWrite:false,opacity:.9});
function carModel(paint){
  const root=new THREE.Group(),wheels=[];
  function part(g,m,p,sc=null){
    const o=new THREE.Mesh(g,m);o.position.copy(p);if(sc)o.scale.copy(sc);
    root.add(o);return o;
  }
  part(bodyGeo,paint,V());
  part(cabinGeo,carGlass,V(0,1.13,.12));
  part(carDetailBox,paint,V(0,1.47,.18),V(1.28,.10,1.23));
  part(carDetailBox,paint,V(0,.96,-1.40),V(1.55,.09,1.02));
  part(carDetailBox,metal,V(0,.49,-2.16),V(1.03,.18,.10));
  part(carDetailBox,metal,V(0,.45,2.13),V(1.32,.13,.11));
  part(carDetailBox,chrome,V(0,.64,2.17),V(.42,.11,.045));
  for(const side of [-1,1]){
    part(carDetailBox,whiteLamp,V(side*.61,.72,-2.13),V(.48,.16,.16));
    part(carDetailBox,redLamp,V(side*.57,.73,2.13),V(.54,.19,.15));
    part(carDetailBox,paint,V(side*.94,1.02,-.53),V(.26,.16,.31));
    part(carDetailBox,chrome,V(side*.95,.88,.51),V(.055,.065,.28));
    part(carDetailBox,metal,V(side*.77,1.17,.27),V(.045,.52,.065));
    for(const z of [-1.36,1.37]){
      const pivot=new THREE.Group();pivot.position.set(side*.91,.39,z);root.add(pivot);wheels.push(pivot);
      const tire=new THREE.Mesh(wheelGeo,tireMat);tire.rotation.z=Math.PI/2;tire.scale.set(.39,.25,.39);pivot.add(tire);
      const rim=new THREE.Mesh(wheelGeo,chrome);rim.rotation.z=Math.PI/2;rim.scale.set(.245,.265,.245);pivot.add(rim);
      const hub=new THREE.Mesh(wheelGeo,metal);hub.rotation.z=Math.PI/2;hub.scale.set(.12,.28,.12);pivot.add(hub);
      for(let k=0;k<5;k++){
        const a=k/5*TAU,sp=new THREE.Mesh(carDetailBox,metal);
        sp.position.set(side*.14,Math.cos(a)*.17,Math.sin(a)*.17);
        sp.rotation.x=a;sp.scale.set(.025,.15,.048);pivot.add(sp);
      }
    }
  }
  const shadow=part(plane,contactMat,V(0,.035,0),V(2.8,5.3,1));shadow.rotation.x=-Math.PI/2;
  root.traverse(o=>{if(o.isMesh && o.material!==contactMat){o.castShadow=true;o.receiveShadow=true;}});
  return {root,wheels};
}
const player=carModel(paints[0]);scene.add(player.root);
// Merge stationary parts of traffic cars by material to keep draw calls low.
function mergeCar(root){
  root.updateMatrixWorld(true);
  const sets=new Map();
  root.traverse(o=>{
    if(!o.isMesh || o.material===contactMat)return;
    let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if(!sets.has(o.material))sets.set(o.material,[]);
    sets.get(o.material).push(g);
  });
  const out=new THREE.Group();
  for(const [mat,geos] of sets){
    const g=new THREE.BufferGeometry();
    for(const name of ['position','normal','uv']){
      if(!geos.every(x=>x.attributes[name]))continue;
      const size=geos[0].attributes[name].itemSize;
      const total=geos.reduce((n,x)=>n+x.attributes[name].array.length,0);
      const arr=new Float32Array(total);let offset=0;
      for(const x of geos){arr.set(x.attributes[name].array,offset);offset+=x.attributes[name].array.length;}
      g.setAttribute(name,new THREE.BufferAttribute(arr,size));
    }
    const m=new THREE.Mesh(g,mat);m.castShadow=true;m.receiveShadow=true;out.add(m);
    geos.forEach(x=>x.dispose());
  }
  const shadow=new THREE.Mesh(plane,contactMat);
  shadow.position.y=.035;shadow.rotation.x=-Math.PI/2;shadow.scale.set(2.8,5.3,1);out.add(shadow);
  return out;
}
const trafficModels=paints.slice(1).map(p=>mergeCar(carModel(p).root));
const traffic=[];
for(let i=0;i<19;i++){
  const root=pick(trafficModels).clone();scene.add(root);
  traffic.push({root,s:45+i*length/19,lane:i%2?3.8:-3.8,speed:7+rand()*8});
}

// Local light volumes fade at their edges and ends.
const volumeMat=new THREE.ShaderMaterial({
  uniforms:{tint:{value:C(0xffb765)},strength:{value:.065}},
  vertexShader:'varying vec3 n; varying vec3 eye; varying vec2 v; void main(){v=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); n=normalize(normalMatrix*normal); eye=normalize(-mv.xyz); gl_Position=projectionMatrix*mv;}',
  fragmentShader:'uniform vec3 tint; uniform float strength; varying vec3 n; varying vec3 eye; varying vec2 v; void main(){float edge=smoothstep(0.0,0.65,abs(dot(normalize(n),normalize(eye)))); float ends=pow(max(0.0,sin(v.y*3.14159265)),0.7); gl_FragColor=vec4(tint,strength*edge*ends);}',
  transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending
});
const coneGeo=new THREE.CylinderGeometry(.025,1,1,24,1,true);
function volume(mat){return new THREE.Mesh(coneGeo,mat);}
function setCone(obj,from,to,radius){
  const dir=from.clone().sub(to),len=dir.length();
  obj.position.copy(from).add(to).multiplyScalar(.5);
  obj.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());
  obj.scale.set(radius,len,radius);
}
const lampPool=[];
for(let i=0;i<8;i++){
  const light=new THREE.PointLight(0xffba6a,85,20,2);
  scene.add(light);
  const cone=volume(volumeMat);scene.add(cone);lampPool.push({light,cone});
}
const headMat=volumeMat.clone();headMat.uniforms.tint.value=C(0xc1e4ff);headMat.uniforms.strength.value=.035;
const headlights=[];
for(const side of [-1,1]){
  const light=new THREE.SpotLight(0xc1e4ff,270,42,.31,.65,2);
  const target=new THREE.Object3D();scene.add(light,target);light.target=target;
  const cone=volume(headMat);scene.add(cone);headlights.push({side,light,target,cone});
}
// Flush all static batches once.
for(const {geo,mat,matrices} of batches.values()){
  const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);
  matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.castShadow=mat!==aoMat && mat!==cornerMat;mesh.receiveShadow=true;scene.add(mesh);
}

// Rain rings appear only where the road's wetness field forms puddles.
const ringPositions=[];
for(let i=0;i<1800 && ringPositions.length<220;i++){
  const s=rand()*length,d=(rand()-.5)*15.5;
  const u=(((d+8)/4)%1+1)%1,v=((s/4)%1+1)%1;
  const wave=(Math.sin(TAU*u*3+Math.sin(TAU*v*2)*1.6)+Math.cos(TAU*v*4-TAU*u*2))*.25+.5;
  if(wave<.65)continue;
  const {p,r}=frame(s);ringPositions.push(p.addScaledVector(r,d).add(V(0,.043,0)));
}
const ringGeo=new THREE.RingGeometry(.94,1,32);
const phases=new Float32Array(ringPositions.length);
ringGeo.setAttribute('phase',new THREE.InstancedBufferAttribute(phases,1));
const ringMat=new THREE.ShaderMaterial({
  uniforms:{time:{value:0}},
  vertexShader:'attribute float phase; uniform float time; varying float alpha; void main(){float t=fract(time*0.52+phase); alpha=(1.0-t)*smoothstep(0.0,0.12,t)*0.43; vec3 p=position*(0.035+t*0.48); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.0);}',
  fragmentShader:'varying float alpha; void main(){gl_FragColor=vec4(0.42,0.64,0.82,alpha);}',
  transparent:true,depthWrite:false,side:THREE.DoubleSide
});
const rings=new THREE.InstancedMesh(ringGeo,ringMat,ringPositions.length);
ringPositions.forEach((p,i)=>{
  dummy.position.copy(p);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.setScalar(.65+rand()*.65);
  dummy.updateMatrix();rings.setMatrixAt(i,dummy.matrix);phases[i]=rand();
});
scene.add(rings);

// Camera-centered falling streaks; recycled without allocations.
const rainCount=1700, rainData=new Float32Array(rainCount*6), drops=[];
for(let i=0;i<rainCount;i++)drops.push({x:rand()*60,y:rand()*26,z:rand()*60,s:13+rand()*10});
const rainGeo=new THREE.BufferGeometry();
rainGeo.setAttribute('position',new THREE.BufferAttribute(rainData,3).setUsage(THREE.DynamicDrawUsage));
const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({
  color:0x9dbbd8,transparent:true,opacity:.34,depthWrite:false
}));
rain.frustumCulled=false;scene.add(rain);
function updateRain(dt){
  const cx=camera.position.x,cz=camera.position.z;
  const wrap=(n,m)=>((n%m)+m)%m;
  for(let i=0;i<rainCount;i++){
    const d=drops[i];d.y-=d.s*dt;d.x-=dt*2.1;
    const x=cx+wrap(d.x-cx+30,60)-30,z=cz+wrap(d.z-cz+30,60)-30,y=wrap(d.y,26);
    const k=i*6;rainData[k]=x;rainData[k+1]=y;rainData[k+2]=z;
    rainData[k+3]=x+.07;rainData[k+4]=y+.55;rainData[k+5]=z;
  }
  rainGeo.attributes.position.needsUpdate=true;
}

const sprayCount=600, sprayPos=new Float32Array(sprayCount*3), particles=[];
for(let i=0;i<sprayCount;i++)particles.push({p:V(0,-100,0),v:V(),life:0});
const sprayGeo=new THREE.BufferGeometry();
sprayGeo.setAttribute('position',new THREE.BufferAttribute(sprayPos,3).setUsage(THREE.DynamicDrawUsage));
const sprayTex=canvasTex(32,32,(ctx,w,h)=>{
  const g=ctx.createRadialGradient(16,16,0,16,16,16);
  g.addColorStop(0,'rgba(225,239,255,1)');g.addColorStop(1,'rgba(225,239,255,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
});
const spray=new THREE.Points(sprayGeo,new THREE.PointsMaterial({
  map:sprayTex,color:0xa9cde8,size:.14,transparent:true,opacity:.72,depthWrite:false
}));
spray.frustumCulled=false;scene.add(spray);
let sprayCursor=0, sprayCarry=0;
function updateSpray(dt,speed){
  sprayCarry+=dt*speed*19;
  const amount=Math.min(60,Math.floor(sprayCarry));sprayCarry-=amount;
  for(let j=0;j<amount;j++){
    const d=particles[sprayCursor++%sprayCount],side=rand()<.5?-1:1;
    const local=V(side*(.85+rand()*.15),.18,rand()<.5?-1.36:1.37);
    local.applyQuaternion(player.root.quaternion).add(player.root.position);
    d.p.copy(local);d.v.copy(V(side*rand()*2,1+rand()*2.7,2+rand()*5).applyQuaternion(player.root.quaternion));
    d.life=.22+rand()*.42;
  }
  for(let i=0;i<sprayCount;i++){
    const d=particles[i];d.life-=dt;
    if(d.life>0){d.v.y-=9.8*dt;d.p.addScaledVector(d.v,dt);if(d.p.y<.03)d.life=0;}
    sprayPos[i*3]=d.p.x;sprayPos[i*3+1]=d.life>0?d.p.y:-100;sprayPos[i*3+2]=d.p.z;
  }
  sprayGeo.attributes.position.needsUpdate=true;
}

// HDR post processing: only bright scene pixels bloom; sky and geometry stay sharp.
const hdr=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
hdr.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
const bloomA=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
const bloomB=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
const screenScene=new THREE.Scene(),screenCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));screenScene.add(quad);
const screenVS='varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
function postMat(uniforms,fragment,toneMapped=false){
  return new THREE.ShaderMaterial({uniforms,vertexShader:screenVS,fragmentShader:fragment,
    depthTest:false,depthWrite:false,toneMapped});
}
const bright=postMat({src:{value:hdr.texture},dep:{value:hdr.depthTexture}},
  'uniform sampler2D src;uniform sampler2D dep;varying vec2 v;void main(){vec3 c=texture2D(src,v).rgb;float l=max(c.r,max(c.g,c.b));float mask=smoothstep(1.65,3.1,l)*(1.0-step(0.999995,texture2D(dep,v).r));gl_FragColor=vec4(c*mask,1.0);}');
const blur=postMat({src:{value:null},stepUV:{value:new THREE.Vector2()}},
  'uniform sampler2D src;uniform vec2 stepUV;varying vec2 v;void main(){vec3 c=texture2D(src,v).rgb*0.227027; c+=(texture2D(src,v+stepUV*1.384615).rgb+texture2D(src,v-stepUV*1.384615).rgb)*0.316216; c+=(texture2D(src,v+stepUV*3.230769).rgb+texture2D(src,v-stepUV*3.230769).rgb)*0.070270;gl_FragColor=vec4(c,1.0);}');
const finish=postMat({
  src:{value:hdr.texture},glow:{value:bloomA.texture},dep:{value:hdr.depthTexture},
  speed:{value:0},time:{value:0}
},[
  'uniform sampler2D src;uniform sampler2D glow;uniform sampler2D dep;uniform float speed;uniform float time;varying vec2 v;',
  'float viewDepth(float z){return (2.0*0.12*650.0)/(650.0+0.12-(z*2.0-1.0)*(650.0-0.12));}',
  'float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time*17.0)*43758.5453);}',
  'void main(){float z=texture2D(dep,v).r;float d=viewDepth(z);vec3 c=texture2D(src,v).rgb;',
  'vec2 dir=(v-vec2(0.5,0.52))*speed*0.006*smoothstep(8.0,18.0,d)*(1.0-step(0.999995,z));',
  'float total=1.0;for(int i=1;i<=4;i++){float f=float(i)/4.0;vec2 u=clamp(v-dir*f,0.001,0.999);',
  'float dd=viewDepth(texture2D(dep,u).r);float w=1.0-smoothstep(0.6,3.0,abs(dd-d));c+=texture2D(src,u).rgb*w;total+=w;}c/=total;',
  'c+=texture2D(glow,v).rgb*0.48;',
  'float lum=dot(c,vec3(0.2126,0.7152,0.0722));float shadow=1.0-smoothstep(0.04,0.55,lum);',
  'float warm=smoothstep(0.6,3.5,lum)*(1.0-step(0.999995,z));',
  'c*=mix(vec3(1.0),vec3(0.82,0.94,1.13),shadow*0.65);',
  'c*=mix(vec3(1.0),vec3(1.12,1.025,0.88),warm*0.7);',
  'float vig=1.0-0.19*dot(v-0.5,v-0.5);gl_FragColor=vec4(c*vig,1.0);',
  '#include <tonemapping_fragment>',
  '#include <colorspace_fragment>',
  'gl_FragColor.rgb+=(noise(gl_FragCoord.xy)-0.5)*0.018;',
  '}'
].join('\n'),true);
function pass(mat,target){
  quad.material=mat;renderer.setRenderTarget(target);renderer.render(screenScene,screenCamera);
}
const clip=new THREE.Plane(V(0,1,0),-.035);
const bias=new THREE.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1);
function renderReflection(){
  mirrorCamera.position.copy(camera.position);mirrorCamera.position.y*=-1;
  const dir=V(0,0,-1).applyQuaternion(camera.quaternion);
  const target=camera.position.clone().add(dir);target.y*=-1;
  mirrorCamera.up.copy(V(0,1,0).applyQuaternion(camera.quaternion));mirrorCamera.up.y*=-1;
  mirrorCamera.lookAt(target);mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
  mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  mirrorCamera.updateMatrixWorld();
  reflectionMatrix.copy(bias).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
  const hidden=[road,ground,rain,rings,spray];
  hidden.forEach(o=>o.visible=false);
  renderer.clippingPlanes=[clip];renderer.setRenderTarget(reflection);renderer.render(scene,mirrorCamera);
  renderer.clippingPlanes=[];hidden.forEach(o=>o.visible=true);
}
function resize(){
  const w=innerWidth,h=innerHeight;
  renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
  const size=renderer.getDrawingBufferSize(new THREE.Vector2());
  hdr.setSize(size.x,size.y);
  const bw=Math.max(1,Math.floor(size.x/2)),bh=Math.max(1,Math.floor(size.y/2));
  bloomA.setSize(bw,bh);bloomB.setSize(bw,bh);
  reflection.setSize(Math.max(1,Math.floor(size.x*.5)),Math.max(1,Math.floor(size.y*.5)));
}
addEventListener('resize',resize);resize();

// Driving simulation.
let distance=18, lane=0, speed=0, steer=0, lateral=0, state='ready';
let lap=1, lapTime=0, best=Infinity, elapsed=0, hitTimer=0, hits=0;
const keys=new Set(),touch=new Set();
const pressed=(...names)=>names.some(k=>keys.has(k)||touch.has(k));
const startButton=document.querySelector('#start');
const overlay=document.querySelector('#overlay');
function setState(next){
  state=next;overlay.classList.toggle('hidden',state==='running');
  document.querySelector('#eyebrow').textContent=state==='paused'?'FAHRT UNTERBROCHEN':'BERLIN · NACHTKURS';
  document.querySelector('#introTitle').textContent=state==='paused'?'Pause':'Nachtfahrt';
  document.querySelector('#introText').textContent=state==='paused'?'Deine Fahrt wartet auf dich.':'Fahre durch das regennasse Berlin. Bleib auf der Straße und sammle schnelle Runden.';
  startButton.textContent=state==='paused'?'Weiterfahren':'Fahrt starten';
  if(state!=='running'){keys.clear();touch.clear();}
}
startButton.addEventListener('click',()=>setState('running'));
function reset(){
  distance=18;lane=0;speed=0;steer=0;lateral=0;lap=1;lapTime=0;hits=0;hitTimer=0;
  setState('running');
}
addEventListener('keydown',e=>{
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  if(e.repeat && ['Escape','KeyP','KeyR','Enter'].includes(e.code))return;
  if(e.code==='Enter' && state!=='running'){setState('running');return;}
  if(e.code==='Escape'||e.code==='KeyP'){if(state==='running')setState('paused');else if(state==='paused')setState('running');return;}
  if(e.code==='KeyR'){reset();return;}
  keys.add(e.code);
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();touch.clear();if(state==='running')setState('paused');});
document.querySelector('#pause').addEventListener('click',()=>{if(state==='running')setState('paused');else setState('running');});
document.querySelector('#restart').addEventListener('click',reset);
for(const b of document.querySelectorAll('[data-key]')){
  const k=b.dataset.key;
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touch.add(k);});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>touch.delete(k));
}
function placeCar(root,s,d,yawOffset=0){
  const {p,f,r}=frame(s);
  root.position.copy(p).addScaledVector(r,d);
  root.position.y=.055;
  root.rotation.set(0,Math.atan2(-f.x,-f.z)-yawOffset,0);
}
function step(dt){
  if(state!=='running')return;
  const gas=pressed('KeyW','ArrowUp'),brake=pressed('KeyS','ArrowDown'),
    left=pressed('KeyA','ArrowLeft'),right=pressed('KeyD','ArrowRight');
  const target=brake?0:pressed('Space')?2:gas?42:12;
  speed+=clamp(target-speed,-(brake?23:9)*dt,11*dt);
  steer=mix(steer,(right?1:0)-(left?1:0),1-Math.exp(-dt*8));
  lateral=mix(lateral,steer*Math.min(speed*.36,5.3),1-Math.exp(-dt*5));
  lane+=lateral*dt;
  if(Math.abs(lane)>6.7){lane=clamp(lane,-6.7,6.7);lateral=0;speed*=Math.exp(-dt*3);}
  const old=distance;distance+=speed*dt;
  if(distance>=length){distance%=length;lap++;best=Math.min(best,lapTime);lapTime=0;}
  lapTime+=dt;hitTimer=Math.max(0,hitTimer-dt);
  for(const car of traffic){
    car.s=(car.s+car.speed*dt)%length;
    let ds=Math.abs(car.s-distance);ds=Math.min(ds,length-ds);
    if(ds<3.6 && Math.abs(car.lane-lane)<1.65 && hitTimer<=0){
      speed*=.38;hitTimer=1.5;hits++;lane=clamp(lane+(lane>=car.lane?1:-1)*.6,-6.7,6.7);
    }
  }
}
function updateWorld(dt){
  placeCar(player.root,distance,lane,steer*.11);
  for(const wheel of player.wheels)wheel.rotation.x-=speed*dt/.39;
  for(const car of traffic)placeCar(car.root,car.s,car.lane);
  const {p,f,r}=frame(distance);
  const desired=p.clone().addScaledVector(r,lane*.48+1.05).addScaledVector(f,-7.5-speed*.035).add(V(0,3.05+speed*.012,0));
  const look=p.clone().addScaledVector(f,5+speed*.09).addScaledVector(r,lane*.7);
  look.y=1.05;
  if(!camera.userData.ready){camera.position.copy(desired);camera.userData.ready=true;}
  camera.position.lerp(desired,1-Math.exp(-dt*5));
  camera.lookAt(look);camera.updateMatrixWorld();
  moonLight.position.copy(p).add(V(-36,42,-50));moonLight.target.position.copy(p);
  const closest=lampPositions.map(q=>({q,d:q.distanceToSquared(p)})).sort((a,b)=>a.d-b.d);
  lampPool.forEach(({light,cone},i)=>{
    const q=closest[i].q;light.position.copy(q).add(V(0,-.15,0));
    setCone(cone,q.clone().add(V(0,-.1,0)),q.clone().add(V(0,-4.95,0)),2.25);
  });
  for(const {side,light,target,cone} of headlights){
    const a=V(side*.61,.72,-2.17).applyQuaternion(player.root.quaternion).add(player.root.position);
    const b=V(side*.8,.06,-24).applyQuaternion(player.root.quaternion).add(player.root.position);
    light.position.copy(a);target.position.copy(b);setCone(cone,a,b,2.5);
  }
}

const map=document.querySelector('#map'),ctx=map.getContext('2d');
const mapPts=Array.from({length:420},(_,i)=>frame(i/420*length).p);
const xs=mapPts.map(p=>p.x),zs=mapPts.map(p=>p.z);
const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
function drawMap(){
  const w=map.width,h=map.height,scale=Math.min((w-34)/(maxX-minX),(h-30)/(maxZ-minZ));
  const mx=x=>w/2+(x-(minX+maxX)/2)*scale;
  const mz=z=>h/2+(z-(minZ+maxZ)/2)*scale;
  ctx.clearRect(0,0,w,h);
  ctx.strokeStyle='rgba(138,172,200,.10)';ctx.lineWidth=1;
  for(let x=8;x<w;x+=16){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
  for(let y=8;y<h;y+=16){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
  ctx.beginPath();mapPts.forEach((p,i)=>i?ctx.lineTo(mx(p.x),mz(p.z)):ctx.moveTo(mx(p.x),mz(p.z)));
  ctx.closePath();ctx.lineJoin='round';ctx.lineWidth=8;ctx.strokeStyle='#263a4b';ctx.stroke();
  ctx.lineWidth=2;ctx.strokeStyle='#758c9e';ctx.stroke();
  for(const car of traffic){
    const {p,r}=frame(car.s);p.addScaledVector(r,car.lane);
    ctx.fillStyle='#d8a06c';ctx.beginPath();ctx.arc(mx(p.x),mz(p.z),2.2,0,TAU);ctx.fill();
  }
  const {p,f,r}=frame(distance);p.addScaledVector(r,lane);
  ctx.save();ctx.translate(mx(p.x),mz(p.z));ctx.rotate(Math.atan2(f.z,f.x)+Math.PI/2);
  ctx.fillStyle='#8de5ff';ctx.shadowColor='#6cdfff';ctx.shadowBlur=9;
  ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,5);ctx.lineTo(0,2);ctx.lineTo(-5,5);ctx.closePath();ctx.fill();ctx.restore();
}
function timeString(t){
  const m=Math.floor(t/60),s=Math.floor(t%60),c=Math.floor((t%1)*100);
  return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+String(c).padStart(2,'0');
}
function updateHud(){
  document.querySelector('#speed').textContent=String(Math.round(speed*3.6)).padStart(2,'0');
  document.querySelector('#lap').textContent=String(lap).padStart(2,'0');
  document.querySelector('#lapTime').textContent=timeString(lapTime);
  document.querySelector('#best').textContent=Number.isFinite(best)?timeString(best):'--:--.--';
  document.querySelector('#progress').style.width=(distance/length*100)+'%';
  document.querySelector('#gear').textContent=speed<.5?'N':String(Math.min(6,1+Math.floor(speed/8)));
  drawMap();
}
let last=performance.now(),clock=0,uiClock=0;
function animate(now){
  requestAnimationFrame(animate);
  const dt=Math.min(.05,Math.max(.001,(now-last)/1000));last=now;clock+=dt;uiClock+=dt;
  step(dt);updateWorld(dt);updateRain(dt);updateSpray(dt,speed);
  ringMat.uniforms.time.value=clock;
  renderer.shadowMap.needsUpdate=true;
  renderReflection();
  renderer.setRenderTarget(hdr);renderer.render(scene,camera);
  pass(bright,bloomA);
  for(let i=0;i<2;i++){
    blur.uniforms.src.value=bloomA.texture;blur.uniforms.stepUV.value.set(1.6/bloomA.width,0);pass(blur,bloomB);
    blur.uniforms.src.value=bloomB.texture;blur.uniforms.stepUV.value.set(0,1.6/bloomA.height);pass(blur,bloomA);
  }
  finish.uniforms.speed.value=speed/42;finish.uniforms.time.value=clock;
  pass(finish,null);
  if(uiClock>.08){updateHud();uiClock=0;}
}
requestAnimationFrame(animate);
