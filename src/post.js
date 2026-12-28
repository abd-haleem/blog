// The camera and film side: distance haze and the LiDAR scan, bloom, then motion blur, sun shafts, tone and grain.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { U, SKY } from './sky.js'

export function buildPost(renderer, small) {
  const opt = { type: THREE.HalfFloatType }, main = new THREE.WebGLRenderTarget(4, 4, { ...opt, samples: 4 }), air = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false })
  main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)
  const P = { tC: { value: main.texture }, tD: { value: main.depthTexture }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uHaze: { value: 0.001 }, uReveal: { value: 0 }, uPulse: { value: 0 }, uScan: { value: 0 }, uStorm: { value: 0 } }
  const vs = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
  const world = 'uniform sampler2D tD;uniform mat4 uInv;vec3 at(vec2 uv,float z){vec4 p=uInv*vec4(vec3(uv,z)*2.-1.,1.);return p.xyz/p.w;}\n'
  const haze = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, ...P }, vertexShader: vs, fragmentShader: `varying vec2 vUv; uniform sampler2D tC; uniform vec3 uCam,uCar; uniform float uHaze,uReveal,uPulse,uScan,uNight,uStorm,uTime; ${world}${SKY}
    float hsh(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    void main(){ vec3 c=texture2D(tC,vUv).rgb; float z=texture2D(tD,vUv).r; vec3 p=at(vUv,z), v=p-uCam; float d=length(v); vec3 n=v/d; bool sky=z>=.99999;
      if(!sky){ float k=1.-exp(-max(d-12.,0.)*uHaze*(.35+.65*exp(-max(p.y-6.,0.)*.02))); c=mix(c,skyBase(normalize(vec3(n.x,max(n.y,.015),n.z)))*.96,k); }
      vec3 r=p-uCar-vec3(0.,1.5,0.); float e=sky?9999.:length(r), un=smoothstep(uReveal*.86-3.,uReveal+3.,e)*step(uReveal,2500.);
      if((un>.001||uScan>.001)&&e>2.9){ // what the LiDAR sees: beams at fixed angles, so rings on the road and dots on everything else
        float el=asin(clamp(r.y/length(r),-1.,1.)), az=atan(r.z,r.x); vec2 g=vec2(az*76.,el*58.), w=fwidth(g); w.x=min(w.x,.5);
        // heavy rain: beams scatter so the rings tear, returns drop out with distance, and drops answer from empty air
        float R=uStorm, ts=floor(uTime*9.), col=floor(g.x), hit=1., ghost=0.; vec3 ghostTone=vec3(0.);
        if(R>.01){ vec2 g0=g; float gust=sin(az*5.+uTime*2.3)*sin(az*13.-uTime*3.7); g.y+=R*(gust*1.5+(hsh(vec3(col,ts,3.))-.5)*1.7); g.x+=R*(hsh(vec3(floor(g.y),ts,7.))-.5)*1.3;
          hit=step(R*(.3+.5*smoothstep(8.,60.,e)+.3*max(gust,0.)),hsh(vec3(floor(g),ts)))*exp(-e*.014*R);
          vec2 q=g0*vec2(.62,.8), id=floor(q); float n1=hsh(vec3(id,ts+11.)), n2=hsh(vec3(id,ts+29.)); vec2 o=fract(q)-.5-(vec2(n2,hsh(vec3(id,ts+47.)))-.5)*.5; ghost=step(1.-R*.3,n1)*(1.-smoothstep(.1,.24,length(o*vec2(1.,.8))))*smoothstep(1.4,.5,max(w.x,w.y))*smoothstep(-.5,-.2,el); ghostTone=mix(vec3(.75,.9,1.),vec3(1.,.25,.7),step(.55,n2))*(.45+.75*n2); }
        vec2 f=abs(fract(g)-.5); float dot_=(1.-smoothstep(.1,.1+w.y*1.1+.04,f.y))*(1.-smoothstep(.16,.16+w.x*1.1+.04,f.x))*smoothstep(1.3,.5,max(w.x,w.y));
        dot_*=hit; float up=clamp((p.y-uCar.y+2.)/16.,0.,1.); vec3 tone=mix(mix(vec3(.05,.9,1.),vec3(.25,1.,.45),smoothstep(0.,.3,up)),mix(vec3(1.,.78,.1),vec3(1.,.25,.12),smoothstep(.55,1.,up)),smoothstep(.2,.6,up));
        float fade=exp(-e*.006); float edge=smoothstep(uReveal+9.,uReveal,e)*un*(1.-step(2400.,uReveal));
        vec3 seen=vec3(.012,.02,.045)+(sky?vec3(0.):c*.018)+(sky?vec3(0.):tone*dot_*mix(.55,1.5,smoothstep(4.,45.,e))*fade)+ghostTone*ghost; c=mix(c,seen,un); c+=(sky?0.:1.)*edge*vec3(.1,.9,1.)*.5;
        float band=smoothstep(uPulse-22.,uPulse,e)*step(e,uPulse)*(sky?0.:1.); c+=uScan*band*(1.-un)*(tone*dot_*1.5+vec3(.05,.5,.6)*pow(band,9.)*.5)*fade; }
      gl_FragColor=vec4(c,1.); }` }))
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.6, 1)
  const F = { tC: { value: air.texture }, tD: P.tD, uInv: P.uInv, uCar: U.uCar, uSunCol: U.uSunCol, uPrev: { value: new THREE.Matrix4() }, uCarInv: { value: new THREE.Matrix4() }, uSunUv: { value: new THREE.Vector3() }, uBlur: { value: 0 }, uT: { value: 0 }, uAspect: { value: 1 }, uExp: { value: 1 } }
  const film = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: F, defines: small ? {} : { RICH: 1 }, vertexShader: vs, fragmentShader: `varying vec2 vUv; uniform sampler2D tC; uniform mat4 uPrev,uCarInv; uniform vec3 uSunUv,uSunCol; uniform float uBlur,uT,uAspect,uExp; ${world}
    float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 neutral(vec3 c){ float x=min(c.r,min(c.g,c.b)), o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<.76) return c; float d=.24, q=1.-d*d/(p+d-.76); c*=q/p; return mix(c,vec3(q),1.-1./(.15*(p-q)+1.)); }
    void main(){ vec2 uv=vUv; vec3 c=texture2D(tC,uv).rgb;
      #ifdef RICH
      if(uBlur>.001){ vec3 p=at(uv,texture2D(tD,uv).r); vec3 l=(uCarInv*vec4(p,1.)).xyz; if(!(abs(l.x)<1.7&&l.y>-.3&&l.y<4.2&&l.z>-2.7&&l.z<5.6)){ vec4 q=uPrev*vec4(p,1.); vec2 v=(uv-(q.xy/q.w*.5+.5))*uBlur; float m=length(v); v*=min(m,.035)/max(m,1e-5); if(m>.0008){ float j=rnd(uv+uT)-.5; vec3 s=vec3(0.); for(int i=0;i<9;i++) s+=texture2D(tC,uv+v*((float(i)+j)/8.-.5)).rgb; c=s/9.; } } }
      if(uSunUv.z>0.){ vec2 q=uv,st=(uSunUv.xy-uv)/14.*.85; float j=rnd(uv+uT); q+=st*j; float a=0.,w=1.; for(int i=0;i<14;i++){ a+=step(.99999,texture2D(tD,q).r)*w; w*=.9; q+=st; } vec2 o=(uSunUv.xy-uv)*vec2(uAspect,1.); c+=uSunCol*a/7.7*uSunUv.z*exp(-dot(o,o)*2.6)*.2; }
      #endif
      c=neutral(c*uExp); c=pow(max(c,0.),vec3(1.06)); float g=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(g),c,1.1),0.); 
      vec2 e=(vUv-.5)*vec2(1.,.92); c*=1.-dot(e,e)*.42; c=mix(12.92*c,1.055*pow(c,vec3(.41667))-.055,step(.0031308,c)); c+=(rnd(vUv+fract(uT))-.5)*.014;
      gl_FragColor=vec4(c,1.); }` }))
  const vp = new THREE.Matrix4(), prev = new THREE.Matrix4(), v = new THREE.Vector3(); let first = true
  return {
    P, F, bloom, rich: !small,
    size(w, h) { main.setSize(w, h); air.setSize(w, h); bloom.setSize(w / (small ? 2 : 1), h / (small ? 2 : 1)); F.uAspect.value = w / h },
    samples(n) { if (main.samples !== n) { main.samples = n; main.dispose() } },
    warm(scene, cam) { renderer.setRenderTarget(main); const p = renderer.compileAsync(scene, cam); renderer.setRenderTarget(null); return p },
    render(scene, cam, dt, car, useBloom) {
      cam.updateMatrixWorld(); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (first) prev.copy(vp); first = false
      P.uInv.value.copy(vp).invert(); P.uCam.value.setFromMatrixPosition(cam.matrixWorld); F.uPrev.value.copy(prev); prev.copy(vp); car.updateMatrixWorld(); F.uCarInv.value.copy(car.matrixWorld).invert()
      v.copy(U.uSun.value).transformDirection(cam.matrixWorldInverse); const ahead = -v.z; v.copy(U.uSun.value).multiplyScalar(1000).add(P.uCam.value).project(cam); F.uSunUv.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, Math.max(0, Math.min(1, ahead * 2 - 0.6)))
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(air); haze.render(renderer); if (useBloom) bloom.render(renderer, null, air, dt, false); renderer.setRenderTarget(null); film.render(renderer)
    },
  }
}
