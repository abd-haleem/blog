// One sky drives everything: the dome you see, the haze over distance, and the light and reflections on every surface.
import * as THREE from 'three'

export const U = {
  uTime: { value: 0 }, uCar: { value: new THREE.Vector3() }, uWet: { value: 0 }, uNight: { value: 0 }, uCover: { value: 0.5 },
  uLow: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
  uSunCol: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) },
}
export const SKY = `uniform vec3 uLow,uMid,uTop,uSunCol,uSun,uGround;
  vec3 skyBase(vec3 d){ float h=max(d.y,0.); vec3 c=mix(uLow,uMid,smoothstep(0.,.24,h)); c=mix(c,uTop,smoothstep(.12,.7,h)); float s=max(dot(d,uSun),0.); return c+uSunCol*(pow(s,5.)*.13+pow(s,32.)*.3); }`
export const NOISE = `float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<OCT;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}\n`

export function buildSky(renderer, scene, small) {
  const mk = env => new THREE.Mesh(new THREE.SphereGeometry(env ? 40 : 1800, 48, 32), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, defines: { OCT: small || env ? 4 : 6, ...(env && { ENV: 1 }) },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.999999; }',
    fragmentShader: `varying vec3 d; uniform float uNight,uTime,uCover; ${NOISE}${SKY}
      void main(){ vec3 n=normalize(d); vec3 c=skyBase(n); float s=max(dot(n,uSun),0.);
        float disc=smoothstep(.99955,.9998,s)*14.+pow(s,900.)*2.5;
        #ifndef ENV
        vec3 g=n*150.; vec3 f=fract(g)-.5; float h=fract(sin(dot(floor(g),vec3(12.98,78.23,37.7)))*43758.5);
        c+=uNight*step(.986,h)*smoothstep(.3,.0,length(f))*smoothstep(.05,.3,n.y)*(1.2+.6*sin(uTime*2.+h*900.));
        #endif
        if(n.y>.005){ vec2 q=n.xz/(n.y+.16)*1.15+vec2(uTime*.006,uTime*.003); float a=fbm(q+fbm(q*.7)*.6), e=fbm(q+uSun.xz*.16+fbm(q*.7)*.6);
          float k=smoothstep(1.-uCover,1.-uCover+.26,a)*smoothstep(.015,.13,n.y); float lit=clamp(.55+(a-e)*3.2,0.,1.);
          vec3 shade=mix(uMid,uLow,.35)*.62, bright=mix(uLow,vec3(1.),.45)*(1.05-.75*uNight)+uSunCol*(.16+pow(s,6.)*.7);
          c=mix(c,mix(shade,bright,lit),k*.92); disc*=1.-k; }
        c+=uSunCol*disc;
        c=mix(c,mix(uLow*.7,uGround*.5,smoothstep(0.,-.35,n.y)),smoothstep(0.,-.04,n.y));
        #ifdef ENV
        c=min(c,vec3(9.));
        #endif
        gl_FragColor=vec4(c,1.); }`,
  }))
  const dome = mk(false); dome.frustumCulled = false; dome.renderOrder = 5; /* last, so clouds are only computed where sky is visible */ scene.add(dome)
  const envScene = new THREE.Scene(); envScene.add(mk(true)); const pm = new THREE.PMREMGenerator(renderer); let rt
  return { dome, relight() { const n = pm.fromScene(envScene, 0, 1, 100); scene.environment = n.texture; rt?.dispose(); rt = n } }
}
