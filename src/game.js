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
function hash2(x,y){
  let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise2(x,y,period=4096){
  const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
  const h=(a,b)=>hash2(((a%period)+period)%period,b);
  return mix(mix(h(ix,iy),h(ix+1,iy),fx),mix(h(ix,iy+1),h(ix+1,iy+1),fx),fy);
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60,1,.12,650);
const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=.98;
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

// Equirectangular HDR sky with a moon seen through layers of rain cloud.
const moonDirection=V(-.12,.26,-.96).normalize();
function makeSky(){
  const w=1024,h=512, a=new Float32Array(w*h*4),background=new Float32Array(w*h*4);
  const moon=moonDirection;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const lat=((y+.5)/h-.5)*Math.PI, lon=((x+.5)/w-.5)*TAU;
    const d=V(Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon));
    const ang=Math.acos(clamp(d.dot(moon),-1,1));
    const haze=Math.exp(-Math.abs(d.y)*12);
    const halo=Math.exp(-ang*ang/0.009);
    const disk=1-smooth((ang-.024)/.002);
    const u=x/w,v=y/h;
    const warp=noise2(u*8,v*7,8);
    const clouds=noise2(u*16+warp*1.7,v*12,16)*.52+
      noise2(u*32+warp*2,v*24,32)*.27+
      noise2(u*64,v*48,64)*.14+noise2(u*128,v*96,128)*.07;
    const veil=smooth((clouds-.39)/.38)*smooth((d.y+.04)/.20);
    const crater=.57+.28*noise2(x*.21,y*.21)+.15*noise2(x*.83,y*.83);
    const scatter=veil*(.012+.055*halo);
    const i=(y*w+x)*4;
    background[i]=.008+.075*haze+.10*halo+scatter*.72;
    background[i+1]=.016+.074*haze+.19*halo+scatter*.9;
    background[i+2]=.033+.09*haze+.38*halo+scatter*1.35;
    background[i+3]=1;
    a[i]=background[i]+disk*crater*6*(1-veil*.75);
    a[i+1]=background[i+1]+disk*crater*8*(1-veil*.75);
    a[i+2]=background[i+2]+disk*crater*11*(1-veil*.75);
    a[i+3]=1;
  }
  for(let n=0;n<180;n++){
    const x=Math.floor(rand()*w),y=Math.floor(h*(.5+rand()*.49));
    const i=(y*w+x)*4,b=.015+Math.pow(rand(),5)*.16;
    a[i]+=b*.75;a[i+1]+=b*.85;a[i+2]+=b;
  }
  const t=new THREE.DataTexture(a,w,h,THREE.RGBAFormat,THREE.FloatType);
  t.mapping=THREE.EquirectangularReflectionMapping;
  t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;
  const sky=new THREE.DataTexture(background,w,h,THREE.RGBAFormat,THREE.FloatType);
  sky.mapping=THREE.EquirectangularReflectionMapping;sky.magFilter=sky.minFilter=THREE.LinearFilter;sky.needsUpdate=true;
  scene.background=sky;scene.backgroundIntensity=.8;
  const pm=new THREE.PMREMGenerator(renderer);
  scene.environment=pm.fromEquirectangular(t).texture;
  scene.environmentIntensity=.7;pm.dispose();
}
makeSky();
// A high-resolution lunar disc supplements the HDR light probe.
const moonMap=canvasTex(512,512,(ctx,w,h)=>{
  const image=ctx.createImageData(w,h),d=image.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const nx=(x-256)/248,ny=(y-256)/248,r=Math.hypot(nx,ny),i=(y*w+x)*4;
    const terrain=noise2(x/70,y/70)*.5+noise2(x/23,y/23)*.28+noise2(x/7,y/7)*.15+hash2(x,y)*.07;
    const b=(155+terrain*72)*(1-.22*Math.pow(Math.min(r,1),5));
    d[i]=b*.88;d[i+1]=b*.95;d[i+2]=b*1.04;d[i+3]=255*(1-smooth((r-.994)/.006));
  }
  ctx.putImageData(image,0,0);
  for(let k=0;k<85;k++){
    const x=36+hash2(k,61)*440,y=36+hash2(k,62)*440,r=2+Math.pow(hash2(k,63),3)*23;
    if(Math.hypot(x-256,y-256)+r>238)continue;
    const g=ctx.createRadialGradient(x-r*.25,y-r*.3,r*.15,x,y,r);
    g.addColorStop(0,'rgba(58,76,96,.20)');g.addColorStop(.75,'rgba(67,82,100,.13)');
    g.addColorStop(.9,'rgba(230,240,251,.20)');g.addColorStop(1,'rgba(180,200,220,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  }
});
const moonDisc=new THREE.Mesh(new THREE.PlaneGeometry(20,20),new THREE.MeshBasicMaterial({
  map:moonMap,transparent:true,depthWrite:false,fog:false
}));
scene.add(moonDisc);
scene.fog=new THREE.FogExp2(0x14243a,.0038);
scene.add(new THREE.HemisphereLight(0x9fbfff,0x39435b,.88));
const moonLight=new THREE.DirectionalLight(0xa6caff,1.65);
moonLight.castShadow=true;moonLight.shadow.mapSize.set(2048,2048);
Object.assign(moonLight.shadow.camera,{left:-35,right:35,top:35,bottom:-35,near:1,far:130});
moonLight.shadow.camera.updateProjectionMatrix();
moonLight.shadow.bias=-.0004;moonLight.shadow.normalBias=.035;
scene.add(moonLight,moonLight.target);

// Seamless height fields with finite difference normals and wetness masks.
function makeSurface(kind){
  const n=512, heights=new Float32Array(n*n), colors=new Uint8Array(n*n*4);
  const rough=new Uint8Array(n*n*4), normals=new Uint8Array(n*n*4);
  const cols=kind==='road'?19:kind==='paving'?5:18, rows=kind==='road'?25:kind==='paving'?5:32;
  const hash=(x,y)=>{let z=Math.imul((x+113)|0,374761393)^Math.imul((y+71)|0,668265263);z=Math.imul(z^(z>>>13),1274126177);return ((z^(z>>>16))>>>0)/4294967296;};
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n*TAU,v=y/n*TAU;
    const gy=y/n*rows+.055*Math.sin(u*4+Math.sin(v*3)), row=Math.floor(gy);
    const gx=x/n*cols+(kind==='paving'?0:(row%2)*.5)+.07*Math.sin(v*5+u*2);
    const col=Math.floor(gx), fx=gx-col, fy=gy-row;
    const grain=hash(x,y);
    const corner=Math.hypot(Math.max(0,Math.abs(fx-.5)-.34),Math.max(0,Math.abs(fy-.5)-.32));
    const edge=Math.min(fx,1-fx,fy*.85,(1-fy)*.85,.17-corner);
    const bevel=smooth((edge-.014)/.115);
    const cell=hash(((col%cols)+cols)%cols,((row%rows)+rows)%rows);
    const wave=(Math.sin(TAU*x/n*3+Math.sin(TAU*y/n*2)*1.6)+Math.cos(TAU*y/n*4-TAU*x/n*2))*.25+.5;
    const puddle=0;
    const height=(bevel*(.48+cell*.19)+grain*.022)*(1-puddle*.96);
    heights[y*n+x]=height;
    const i=(y*n+x)*4;
    const value=kind==='road'?mix(mix(23,42+cell*19+grain*6,bevel),30,puddle):mix(155+cell*36+grain*12,115,1-bevel);
    colors[i]=value*(kind==='road' ? .91 : 1.02);colors[i+1]=value*(kind==='road' ? .97 : .99);
    colors[i+2]=value*(kind==='road' ? 1.05 : .95);colors[i+3]=255;
    const r=kind==='road'?mix(.38+cell*.17,.065,puddle):.78;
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
const roadMaps=makeSurface('road'), brickMaps=makeSurface('brick'),pavingMaps=makeSurface('paving');
function makePlaster(){
  const n=512,h=new Float32Array(n*n),color=new Uint8Array(n*n*4),norm=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n;
    const mottling=noise2(u*5,v*5,5)*.5+noise2(u*19,v*19,19)*.3+noise2(u*71,v*71,71)*.2;
    const grain=hash2(x,y),i=(y*n+x)*4;
    h[y*n+x]=mottling*.6+grain*.05;
    const b=173+48*mottling+grain*10;
    color[i]=b;color[i+1]=b;color[i+2]=b;color[i+3]=255;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const dx=(h[y*n+(x+n-1)%n]-h[y*n+(x+1)%n])*5;
    const dy=(h[((y+n-1)%n)*n+x]-h[((y+1)%n)*n+x])*5;
    const l=Math.hypot(dx,dy,1),i=(y*n+x)*4;
    norm[i]=(dx/l*.5+.5)*255;norm[i+1]=(dy/l*.5+.5)*255;norm[i+2]=(1/l*.5+.5)*255;norm[i+3]=255;
  }
  return {map:dataTex(color,n,n,false),normalMap:dataTex(norm,n,n)};
}
const plasterMaps=makePlaster();
// A large world-space wetness field avoids repeating puddles every texture tile.
function wetAt(u,v){
  const warp=noise2(u*12,v*12,12);
  const n=noise2(u*24+warp*1.4,v*24+warp,24)*.65+
    noise2(u*55,v*55,55)*.24+noise2(u*113,v*113,113)*.11;
  return smooth((n-.53)/.17);
}
const wetData=new Uint8Array(512*512*4);
for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  const i=(y*512+x)*4,v=wetAt((x+.5)/512,(y+.5)/512)*255;
  wetData[i]=wetData[i+1]=wetData[i+2]=v;wetData[i+3]=255;
}
const wetField=dataTex(wetData,512,512);
const roadMat=new THREE.MeshStandardMaterial({...roadMaps,roughness:1,metalness:.12,normalScale:new THREE.Vector2(1.15,1.15)});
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
const walkMat=new THREE.MeshStandardMaterial({color:0xb1b4b5,map:pavingMaps.map,roughness:.57,
  normalMap:pavingMaps.normalMap,normalScale:new THREE.Vector2(.8,.8)});
ribbon(-14,-8,.14,3,walkMat);ribbon(8,14,.14,3,walkMat);

// The planar reflection is projected onto the road, distorted by its stone normals.
const reflection=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
const reflectionMatrix=new THREE.Matrix4(), mirrorCamera=new THREE.PerspectiveCamera();
roadMat.onBeforeCompile = shader => {
  shader.uniforms.uReflection={value:reflection.texture};
  shader.uniforms.uReflectMatrix={value:reflectionMatrix};
  shader.uniforms.uWetField={value:wetField};
  shader.vertexShader='uniform mat4 uReflectMatrix; varying vec4 vReflect; varying vec2 vRoadUV; varying vec2 vWetUV;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
    'vReflect=uReflectMatrix*modelMatrix*vec4(position,1.0); vRoadUV=uv; vWetUV=(modelMatrix*vec4(position,1.0)).xz/160.0;\n#include <project_vertex>');
  shader.fragmentShader='uniform sampler2D uReflection; uniform sampler2D uWetField; varying vec4 vReflect; varying vec2 vRoadUV; varying vec2 vWetUV;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
    '#include <roughnessmap_fragment>\nfloat wet=texture2D(uWetField,vWetUV).r; roughnessFactor=mix(roughnessFactor,0.065,wet);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
    '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,wet*0.97));');
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
    'vec2 rip=texture2D(normalMap,vRoadUV).xy*2.0-1.0;\n'+
    'vec2 refUV=vReflect.xy/vReflect.w + rip*mix(0.004,0.0007,wet);\n'+
    'vec3 reflected=texture2D(uReflection,clamp(refUV,0.001,0.999)).rgb;\n'+
    'float fres=pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),3.0);\n'+
    'outgoingLight=mix(outgoingLight,reflected,(0.15+0.65*fres)*mix(0.65,1.0,wet));\n#include <opaque_fragment>');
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
function roomTexture(type){
  return canvasTex(128,256,(ctx,w,h)=>{
    const bg=ctx.createLinearGradient(0,0,0,h);
    bg.addColorStop(0,type===3?'#273f50':'#a57b4e');
    bg.addColorStop(.45,type===3?'#152a3a':'#e1b97b');
    bg.addColorStop(1,type===3?'#101d29':'#6b4c36');
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    if(type!==3){
      // Room silhouettes, a pendant and pleated curtains behind the glass.
      ctx.fillStyle='#614833';ctx.fillRect(24,202,84,13);ctx.fillRect(30,213,7,43);
      ctx.fillStyle='#f8d99e';ctx.fillRect(62,0,2,48);
      ctx.beginPath();ctx.moveTo(52,48);ctx.lineTo(74,48);ctx.lineTo(82,61);ctx.lineTo(44,61);ctx.fill();
      for(const side of [0,1]){
        ctx.save();if(side){ctx.translate(w,0);ctx.scale(-1,1);}
        ctx.fillStyle='#ae8c64';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(33,0);
        ctx.quadraticCurveTo(13,125,22,256);ctx.lineTo(0,256);ctx.fill();
        for(let i=0;i<7;i++){
          ctx.strokeStyle=i%2?'#886b4d':'#c3a077';ctx.lineWidth=1.5;
          ctx.beginPath();ctx.moveTo(i*4,0);ctx.quadraticCurveTo(i*2,130,i*2.8,256);ctx.stroke();
        }ctx.restore();
      }
      if(type===1)for(let y=8;y<105;y+=9){
        ctx.fillStyle='rgba(78,62,48,.34)';ctx.fillRect(0,y,w,2);
      }
    }else{
      for(let x=0;x<w;x+=15){
        ctx.fillStyle='rgba(9,20,31,.28)';ctx.fillRect(x,80+hash2(x,2)*65,10,150);
      }
    }
    const sheen=ctx.createLinearGradient(0,0,w,h);
    sheen.addColorStop(0,'rgba(160,199,220,.22)');sheen.addColorStop(.45,'rgba(130,177,210,.04)');
    sheen.addColorStop(.48,'rgba(170,211,232,.14)');sheen.addColorStop(1,'rgba(80,130,165,.05)');
    ctx.fillStyle=sheen;ctx.fillRect(0,0,w,h);
  });
}
const roomMaps=[0,1,2,3].map(roomTexture);
const glassDark=standard(0xffffff,{map:roomMaps[3],metalness:.45,roughness:.19});
const litWindows=roomMaps.slice(0,3).map((map,i)=>standard(0xffffff,{
  map,emissive:i===2?0xb7d5ff:0xffdcaa,emissiveMap:map,emissiveIntensity:i===2 ? .55 : .82,
  metalness:.12,roughness:.25
}));
const wallMats=[0xb5a28e,0xa4978e,0xb7aa9b,0xa47866,0x8d9ba1,0xa99280].map(
  (color,i)=>{
    const maps=i===3||i===5?brickMaps:plasterMaps;
    return standard(color,{map:maps.map,normalMap:maps.normalMap,
      normalScale:new THREE.Vector2(.7,.7),roughness:.83});
  }
);
const wood=standard(0x54443a,{map:plasterMaps.map,normalMap:plasterMaps.normalMap});
const foliageMap=canvasTex(256,256,(ctx,w,h)=>{
  ctx.clearRect(0,0,w,h);
  // Small leaves on branching twigs; the alpha silhouette stays visible against the sky.
  for(let twig=0;twig<18;twig++){
    const a=twig/18*TAU,ex=128+Math.cos(a)*(58+rand()*47),ey=126+Math.sin(a)*(55+rand()*46);
    ctx.strokeStyle='#4c4834';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(128,165);
    ctx.quadraticCurveTo(128+(ex-128)*.45,ey+18,ex,ey);ctx.stroke();
    for(let k=0;k<20;k++){
      const t=.3+rand()*.7,x=mix(128,ex,t)+(rand()-.5)*22,y=mix(155,ey,t)+(rand()-.5)*19;
      ctx.save();ctx.translate(x,y);ctx.rotate(a+(rand()-.5)*2.2);
      ctx.fillStyle=['#314c36','#3c573b','#506346','#263e30','#586b4b'][Math.floor(rand()*5)];
      ctx.beginPath();ctx.ellipse(0,0,3+rand()*3,1.5+rand()*1.6,0,0,TAU);ctx.fill();ctx.restore();
    }
  }
});
const foliage=standard(0xd0d7c3,{map:foliageMap,alphaTest:.46,side:THREE.DoubleSide,roughness:.92});
function branch(a,b,radius){
  const dir=b.clone().sub(a),len=dir.length();
  const q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize());
  batch(trunkGeo,wood,a.clone().add(b).multiplyScalar(.5),V(radius,len,radius),q);
}
const standardMarker=standard(0x777675,{roughness:.65});
// Keep the brick relief at a consistent scale on differently sized blocks.
for(const mat of wallMats){
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n#ifdef USE_INSTANCING\n'+
      'vec3 sz=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));\n'+
      'vec2 dim=abs(normal.x)>0.5?sz.zy:(abs(normal.y)>0.5?sz.xz:sz.xy);\n'+
      'vNormalMapUv=uv*dim/3.0; vMapUv=uv*dim/3.0;\n#endif');
  };
}
const amber=standard(0xffd18b,{emissive:0xffa642,emissiveIntensity:3.1});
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
const shops=[0,1,2].map(type=>{
  const map=canvasTex(256,256,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#ebc793');g.addColorStop(.22,'#b58c61');g.addColorStop(1,'#564738');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#f5d8a4';ctx.fillRect(14,8,228,5);
    for(let row=0;row<3;row++){
      const y=75+row*48;
      ctx.fillStyle='#594532';ctx.fillRect(12,y+25,232,5);
      for(let col=0;col<16;col++){
        const x=15+col*14,ht=8+hash2(col+type*19,row+7)*18;
        ctx.fillStyle=['#735640','#a17b51','#85684d','#b79a71','#58615a'][(col+row*3+type)%5];
        ctx.fillRect(x,y+25-ht,8+hash2(col,row)*4,ht);
      }
    }
    ctx.fillStyle='rgba(29,34,39,.55)';ctx.fillRect(0,217,256,39);
    const reflect=ctx.createLinearGradient(0,0,256,256);
    reflect.addColorStop(0,'rgba(160,197,222,.3)');reflect.addColorStop(.38,'rgba(160,197,222,.05)');
    reflect.addColorStop(.41,'rgba(160,197,222,.2)');reflect.addColorStop(1,'rgba(160,197,222,.04)');
    ctx.fillStyle=reflect;ctx.fillRect(0,0,w,h);
  });
  return standard(0xffffff,{map,emissive:0xffdbad,emissiveMap:map,emissiveIntensity:.8,roughness:.23,metalness:.12});
});
const awningCloth=[standard(0x754538),standard(0xb2a68d)];
const pedimentShape=new THREE.Shape();
pedimentShape.moveTo(-.5,0);pedimentShape.lineTo(.5,0);pedimentShape.lineTo(0,1);pedimentShape.closePath();
const pedimentGeo=new THREE.ShapeGeometry(pedimentShape);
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
  b(trim,0,h-.42,d/2+.15,w+.45,.18,.48);
  b(trim,0,h-.68,d/2+.08,w+.20,.10,.30);
  for(let x=-w/2+.6;x<w/2;x+=1.1)b(trim,x,h-.83,d/2+.14,.18,.22,.28);
  for(const x of [-w*.31,w*.29]){
    b(mat,x,h+.65,-d*.16,.75,1.2,.9);
    b(dark,x,h+1.25,-d*.16,.92,.16,1.04);
  }
  b(trim,0,3.25,d/2+.1,w,.2,.3);
  // A soft contact gradient grounds the facade in the pavement.
  batch(plane,aoMat,at(0,.8,d/2+.018),V(w,1.6,1),q);
  batch(plane,cornerMat,at(0,h/2,d/2+.022),V(w,h,1),q);
  const count=Math.max(2,Math.floor(w/2.6)), gap=w/count;
  for(let col=0;col<count;col++){
    const x=-w/2+gap*(col+.5);
    b(metal,x,1.55,d/2+.06,gap-.18,2.65,.14);
    b(rand()<.82?pick(shops):glassDark,x,1.55,d/2+.15,gap-.39,2.38,.08);
    b(wood,x,1.55,d/2+.21,.065,2.4,.06);
    b(metal,x,2.33,d/2+.22,gap-.36,.065,.07);
    b(trim,x,.23,d/2+.18,gap-.15,.14,.28);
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
      b(metal,x,y+.29,d/2+.235,1.14,.045,.045);
      b(trim,x,y-.98,d/2+.25,1.62,.13,.45);
      if(floor===0 && mat!==wallMats[3]){
        b(trim,x,y+1.02,d/2+.18,1.68,.14,.34);
        batch(pedimentGeo,trim,at(x,y+1.08,d/2+.20),V(1.5,.28,1),q);
      }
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
  // Rainwater pipes and a striped canvas awning give the street a layered edge.
  for(const x of [-w/2+.14,w/2-.14]){
    batch(trunkGeo,metal,at(x,h/2,d/2+.22),V(.055,h-.2,.055));
    for(let y=1;y<h;y+=3)b(metal,x,y,d/2+.2,.15,.07,.16);
  }
  if(rand()<.63){
    const tilt=q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(1,0,0),.22));
    for(let i=0;i<14;i++){
      const x=(i-6.5)*.34,m=awningCloth[i%2];
      batch(box,m,at(x,2.72,d/2+.78),V(.34,.055,1.45),tilt);
      b(m,x,2.49,d/2+1.48,.34,.22,.06);
    }
  }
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
const columnGeo=new THREE.CylinderGeometry(.85,1,1,48,1);
for(const x of [-14,-10,-6.8,6.8,10,14]){
  gateBox(stone,x,.3,0,2.1,.6,5.8);
  for(const z of [-1.95,1.95]){
    batch(columnGeo,stone,V(x,4.3,gateZ+z),V(.77,7.5,.77));
    gateBox(stone,x,7.78,z,1.85,.25,1.85);
  }
  gateBox(stone,x,8.1,0,1.9,.55,5.4);
}
gateBox(stone,0,8.8,0,31,1.05,6.2);
gateBox(trim,0,9.45,0,32,.25,6.6);
gateBox(stone,0,10.1,0,23,1.05,5.4);
gateBox(trim,0,10.7,0,24,.25,5.8);
for(let x=-2.4;x<=2.4;x+=1.2){
  batch(sphereGeo,metal,V(x,11.75,gateZ),V(.42,.50,.85));
  batch(sphereGeo,metal,V(x,12.15,gateZ-.65),V(.23,.43,.29));
  for(const dx of [-.23,.23])for(const dz of [-.48,.48])
    batch(trunkGeo,metal,V(x+dx,11.25,gateZ+dz),V(.085,.8,.085));
}
for(let x=-14.5;x<15;x+=.75)gateBox(trim,x,9.22,3.12,.28,.22,.25);

// Berlin U-Bahn entrance, with stairs, railings and a lit U sign.
const transitGreen=standard(0x31584c,{metalness:.45,roughness:.44});
const uTex=canvasTex(128,128,(ctx,w,h)=>{
  ctx.fillStyle='#164b99';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#e4eff6';ctx.lineWidth=5;ctx.strokeRect(4,4,w-8,h-8);
  ctx.fillStyle='#eef6ff';ctx.font='bold 104px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText('U',w/2,h/2+6);
});
const uSign=standard(0xffffff,{map:uTex,emissive:0xb7d9ff,emissiveMap:uTex,emissiveIntensity:.9});
const ux=12,uz=-37;
batch(box,dark,V(ux,.17,uz),V(2.6,.05,6));
for(let i=0;i<10;i++)
  batch(box,trim,V(ux,.18+i*.015,uz+2.6-i*.55),V(2.35,.06,.49));
for(const side of [-1,1]){
  const x=ux+side*1.4;
  batch(box,transitGreen,V(x,1.18,uz),V(.09,.09,6.4));
  for(let z=uz-3;z<=uz+3;z+=.6)
    batch(trunkGeo,transitGreen,V(x,.68,z),V(.035,1,.035));
}
batch(trunkGeo,transitGreen,V(ux+1.55,1.7,uz+2.9),V(.075,3.1,.075));
batch(box,metal,V(ux+1.55,3.1,uz+2.9),V(.88,.88,.14));
batch(plane,uSign,V(ux+1.55,3.1,uz+2.98),V(.78,.78,1));
const streetTex=canvasTex(512,96,(ctx,w,h)=>{
  ctx.fillStyle='#174c81';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#e0ebee';ctx.lineWidth=3;ctx.strokeRect(4,4,w-8,h-8);
  ctx.fillStyle='#eef3f5';ctx.font='bold 43px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText('Unter den Linden',w/2,h/2+2);
});
const streetSign=standard(0xffffff,{map:streetTex,roughness:.45});
batch(trunkGeo,metal,V(-9.1,1.75,-19),V(.048,3.4,.048));
batch(box,metal,V(-9.1,3.25,-19),V(2.3,.49,.09));
batch(plane,streetSign,V(-9.1,3.25,-18.945),V(2.22,.42,1));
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
    batch(trunkGeo,metal,base.clone().add(V(0,2.55,0)),V(.078,5,.078));
    batch(trunkGeo,metal,base.clone().add(V(0,.38,0)),V(.22,.6,.22));
    const head=base.clone().addScaledVector(r,-side*.65);head.y=5.18;
    const yaw=Math.atan2(r.x,r.z);
    const armA=base.clone().add(V(0,4.86,0)),armB=head.clone().add(V(0,.08,0));
    const armDir=armB.clone().sub(armA),armLen=armDir.length();
    batch(trunkGeo,metal,armA.clone().add(armB).multiplyScalar(.5),V(.055,armLen,.055),
      new THREE.Quaternion().setFromUnitVectors(V(0,1,0),armDir.normalize()));
    batch(box,metal,head.clone().add(V(0,.08,0)),V(.31,.14,.76),yaw);
    batch(box,amber,head,V(.22,.045,.57),yaw);
    lampPositions.push(head);
    // Street trees: tapered branches and overlapping leaf sprays.
    const tree=p.clone().addScaledVector(r,side*12.3);
    batch(box,dark,tree.clone().add(V(0,.15,0)),V(1.35,.045,1.35),yaw);
    branch(tree,tree.clone().add(V(.12,3.25,0)),.18);
    for(let k=0;k<6;k++){
      const a=k*TAU/6+rand()*.5;
      const tip=tree.clone().add(V(Math.cos(a)*(1+rand()*.55),3.7+rand()*1.35,Math.sin(a)*(1+rand()*.55)));
      branch(tree.clone().add(V(.08,2.15+k*.16,0)),tip,.07);
      for(let j=0;j<3;j++){
        const q=new THREE.Quaternion().setFromEuler(new THREE.Euler((rand()-.5)*1.4,rand()*TAU,(rand()-.5)*.7));
        batch(plane,foliage,tip.clone().add(V((rand()-.5)*.55,rand()*.55,(rand()-.5)*.55)),V(1.8,1.9,1),q);
      }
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
const cabinGeo=roundedBox(1.62,.67,2.5,.18);
{
  const a=cabinGeo.attributes.position;
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i),t=clamp((y+.335)/.67,0,1);
    a.setXYZ(i,x*(1-.17*t),y,z*(1-.53*t)-.05*t);
  }
  cabinGeo.computeVertexNormals();
}
const paintColors=[0x116e91,0x832c35,0x51596b,0x9d7540,0x355a50];
const paints=paintColors.map(color=>new THREE.MeshPhysicalMaterial({
  color,metalness:.68,roughness:.26,clearcoat:.95,clearcoatRoughness:.14,envMapIntensity:1.5
}));
const glazingTex=canvasTex(256,256,(ctx,w,h)=>{
  const g=ctx.createLinearGradient(0,0,30,h);
  g.addColorStop(0,'#526e80');g.addColorStop(.36,'#304a5d');g.addColorStop(1,'#172b3a');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(let i=0;i<13;i++){
    const x=i*21,top=78+hash2(i,41)*80;
    ctx.fillStyle='rgba(11,24,36,.38)';ctx.fillRect(x,top,19,h-top);
    for(let y=top+8;y<h;y+=13)if(hash2(i,y)>.58){
      ctx.fillStyle='rgba(179,160,120,.20)';ctx.fillRect(x+4,y,3,5);
    }
  }
  const shine=ctx.createLinearGradient(0,0,w,h);
  shine.addColorStop(0,'rgba(179,214,232,.23)');shine.addColorStop(.46,'rgba(159,202,223,.04)');
  shine.addColorStop(.49,'rgba(179,214,232,.14)');shine.addColorStop(1,'rgba(90,130,160,.03)');
  ctx.fillStyle=shine;ctx.fillRect(0,0,w,h);
});
const carGlass=standard(0xffffff,{map:glazingTex,metalness:.54,roughness:.16,envMapIntensity:1.7});
const tireMat=standard(0x12151b,{roughness:.93});
const chrome=standard(0xadb7be,{metalness:.93,roughness:.22});
const redLens=standard(0x48141c,{metalness:.3,roughness:.22});
const redLamp=standard(0xff3037,{emissive:0xff1422,emissiveIntensity:3.2});
const whiteLamp=standard(0xd7efff,{emissive:0xb5deff,emissiveIntensity:4.5});
const wheelGeo=new THREE.CylinderGeometry(1,1,1,24);
const rimRing=new THREE.TorusGeometry(1,.10,8,32);
const archGeo=new THREE.TorusGeometry(1,.047,6,32,Math.PI);
const carDetailBox=roundedBox(1,1,1,.14);
const plateTex=canvasTex(256,64,(ctx,w,h)=>{
  ctx.fillStyle='#d3dce0';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#244e91';ctx.fillRect(0,0,20,h);
  ctx.fillStyle='#20282e';ctx.font='bold 37px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText('B · ND  28',139,34);
});
const plateMat=standard(0xffffff,{map:plateTex,roughness:.45});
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
  function bar(a,b,r,m){
    const dir=b.clone().sub(a),len=dir.length();
    const o=part(trunkGeo,m,a.clone().add(b).multiplyScalar(.5),V(r,len,r));
    o.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());
  }
  part(bodyGeo,paint,V());
  part(cabinGeo,carGlass,V(0,1.13,.14));
  part(carDetailBox,paint,V(0,1.47,.10),V(1.28,.085,1.03));
  part(carDetailBox,paint,V(0,.96,-1.55),V(1.55,.07,.91));
  part(carDetailBox,metal,V(0,.49,-2.16),V(1.03,.18,.10));
  part(carDetailBox,metal,V(0,.43,2.13),V(1.42,.16,.13));
  part(carDetailBox,redLens,V(0,.75,2.14),V(1.57,.16,.12));
  part(carDetailBox,redLamp,V(0,.79,2.205),V(1.40,.028,.045));
  part(carDetailBox,dark,V(0,.59,2.18),V(.55,.16,.065));
  part(plane,plateMat,V(0,.59,2.216),V(.47,.12,1));
  for(const x of [-.5,-.25,0,.25,.5])
    part(carDetailBox,dark,V(x,.36,2.14),V(.055,.11,.16));
  bar(V(-.32,1.01,1.26),V(.26,1.01,1.26),.018,metal);
  for(const side of [-1,1]){
    part(carDetailBox,whiteLamp,V(side*.61,.72,-2.13),V(.48,.11,.16));
    for(let j=0;j<4;j++)
      part(carDetailBox,redLamp,V(side*(.43+j*.095),.71,2.21),V(.065,.035,.035));
    part(carDetailBox,paint,V(side*.94,1.02,-.53),V(.26,.16,.31));
    part(carDetailBox,chrome,V(side*.95,.88,.51),V(.055,.065,.28));
    bar(V(side*.79,.96,-1.08),V(side*.64,1.47,-.46),.035,paint);
    bar(V(side*.79,.96,1.37),V(side*.64,1.47,.65),.045,paint);
    bar(V(side*.79,.96,.27),V(side*.65,1.46,.27),.03,metal);
    bar(V(side*.78,.97,-1.05),V(side*.78,.97,1.33),.025,chrome);
    bar(V(side*.71,1.49,-.42),V(side*.71,1.49,.62),.018,paint);
    part(carDetailBox,metal,V(side*.94,.40,.03),V(.065,.10,1.85));
    for(const z of [-1.36,1.37]){
      const arch=part(archGeo,paint,V(side*.97,.39,z),V(.44,.44,.44));
      arch.rotation.y=Math.PI/2;
      const pivot=new THREE.Group();pivot.position.set(side*.91,.39,z);root.add(pivot);wheels.push(pivot);
      const tire=new THREE.Mesh(wheelGeo,tireMat);tire.rotation.z=Math.PI/2;tire.scale.set(.39,.25,.39);pivot.add(tire);
      const rim=new THREE.Mesh(rimRing,chrome);rim.rotation.y=Math.PI/2;rim.scale.setScalar(.24);
      rim.position.x=side*.135;pivot.add(rim);
      const disc=new THREE.Mesh(wheelGeo,metal);disc.rotation.z=Math.PI/2;disc.scale.set(.205,.255,.205);pivot.add(disc);
      const hub=new THREE.Mesh(wheelGeo,metal);hub.rotation.z=Math.PI/2;hub.scale.set(.12,.28,.12);pivot.add(hub);
      for(let k=0;k<5;k++){
        const a=k/5*TAU,sp=new THREE.Mesh(carDetailBox,chrome);
        sp.position.set(side*.15,Math.cos(a)*.15,Math.sin(a)*.15);
        sp.rotation.x=a;sp.scale.set(.035,.17,.045);pivot.add(sp);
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
for(let i=0;i<10000 && ringPositions.length<1000;i++){
  const s=rand()*length,d=(rand()-.5)*15.5;
  const {p,r}=frame(s);p.addScaledVector(r,d);
  if(wetAt(p.x/160,p.z/160)<.75)continue;
  ringPositions.push(p.add(V(0,.035,0)));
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
  'uniform sampler2D src;uniform sampler2D dep;varying vec2 v;void main(){vec3 c=texture2D(src,v).rgb;float l=max(c.r,max(c.g,c.b));float mask=smoothstep(2.0,3.6,l)*(1.0-step(0.999995,texture2D(dep,v).r));gl_FragColor=vec4(c*mask,1.0);}');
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
  'c+=texture2D(glow,v).rgb*0.35;',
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
const START=145;
let distance=START, lane=0, speed=0, steer=0, lateral=0, state='ready';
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
  distance=START;lane=0;speed=0;steer=0;lateral=0;lap=1;lapTime=0;hits=0;hitTimer=0;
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
  const sideView=clamp((camera.aspect-.55)/1.3,0,1);
  const desired=p.clone().addScaledVector(r,lane*.48+mix(.25,1.55,sideView)).addScaledVector(f,-7.1-speed*.035).add(V(0,2.55+speed*.012,0));
  const look=p.clone().addScaledVector(f,5+speed*.09).addScaledVector(r,lane*.7);
  look.y=1.05;
  if(!camera.userData.ready){camera.position.copy(desired);camera.userData.ready=true;}
  camera.position.lerp(desired,1-Math.exp(-dt*5));
  camera.lookAt(look);camera.updateMatrixWorld();
  moonDisc.position.copy(camera.position).addScaledVector(moonDirection,400);
  moonDisc.quaternion.copy(camera.quaternion);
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
  for(let i=0;i<1;i++){
    blur.uniforms.src.value=bloomA.texture;blur.uniforms.stepUV.value.set(1.6/bloomA.width,0);pass(blur,bloomB);
    blur.uniforms.src.value=bloomB.texture;blur.uniforms.stepUV.value.set(0,1.6/bloomA.height);pass(blur,bloomA);
  }
  finish.uniforms.speed.value=speed/42;finish.uniforms.time.value=clock;
  pass(finish,null);
  if(uiClock>.08){updateHud();uiClock=0;}
}
requestAnimationFrame(animate);
