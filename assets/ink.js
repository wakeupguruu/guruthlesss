/* ink bleed: the picture printed in wet ink on paper. dark parts soak outwards along the fibres.
   one small shader does the work, so it keeps up with video. */
(() => {
  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D tex; uniform vec2 res, shift; uniform float spread, amt, fibres, grain, reveal, seed; uniform int look; uniform vec3 inkC, paperC;
float hash(vec2 p){vec3 q=fract(mod(p.xyx,289.)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return .55*noise(p)+.3*noise(p*2.3+19.)+.15*noise(p*5.1+41.);}
float dark(vec3 c){float l=dot(c,vec3(.299,.587,.114));return clamp((1.-l-.5)*1.25+.5,0.,1.);}
void main(){
  float unit=min(res.x,res.y);
  vec2 uv=gl_FragCoord.xy/res, p=gl_FragCoord.xy/unit;
  // fibres: the paper pulls the ink unevenly, so edges feather instead of staying round
  vec2 warp=vec2(fbm(p*46.+seed),fbm(p*46.+7.+seed))-.5 + (vec2(fbm(p*11.+3.),fbm(p*11.+13.))-.5)*1.6;
  float R=spread*unit;
  vec2 at=uv+warp*(R*.9+unit*.004)*fibres/res;
  vec3 here=texture2D(tex,at).rgb, deep=here;
  float own=dark(here), far=own, sum=own, turn=hash(floor(gl_FragCoord.xy*540./unit)+shift)*6.2831;
  for(int i=0;i<32;i++){
    float k=sqrt((float(i)+.5)/32.), a=float(i)*2.39996+turn;
    vec3 c=texture2D(tex,at+vec2(cos(a),sin(a))*k*R/res).rgb;
    float d=dark(c), w=d*(1.-k*k*.55);
    sum+=d; if(w>far){far=w;deep=c;}
  }
  float soft=sum/33.;
  float blot=fbm(p*9.+seed*.3);
  float wet=mix(soft,far,.55)+(blot-.5)*.3*fibres;
  float t=1.-amt, ink;
  if(look==0){                                       // blot: solid ink, darker where it pools at the edge, a thin halo around
    float core=smoothstep(t-.045,t+.045,wet);
    float pool=1.-smoothstep(t+.06,t+.28,wet);
    float halo=smoothstep(t-.24,t,wet)*(.2+.25*fbm(p*70.));
    ink=max(core*(.9+.1*pool-.08*(fbm(p*24.)-.3)*(1.-pool)),halo);
  } else {                                           // wash and colour: thin layers with tide marks
    float body=clamp((soft+(far-soft)*.5-t*.55)*1.7+(blot-.5)*.45*fibres,0.,1.);
    float step5=body*4., edge=1.-smoothstep(0.,.22,fract(step5));
    ink=clamp(mix(body,floor(step5+.5)/4.,.45)+edge*.16*step(.25,body),0.,1.);
  }
  // spreading: ink arrives in patches and grows until the sheet is done
  if(reveal<1.){float n=fbm(p*3.2+2.)*.75+(1.-far)*.25; ink*=smoothstep(n-.04,n+.04,reveal*1.1-.05);}
  float tooth=fbm(p*190.+shift), speck=noise(p*420.+shift*1.7);       // shift moves the grain from frame to frame
  vec3 paper=paperC*(1.-grain*(.13*(tooth-.5)+.07*(fbm(p*5.)-.5)));
  vec3 col=inkC;
  if(look==2){ vec3 c=mix(here,deep,.65); float l=dot(c,vec3(.299,.587,.114)); col=clamp(mix(vec3(l),c,1.45)*.92,0.,1.); }
  float cover=clamp(ink*(1.-grain*.3*smoothstep(.55,1.,speck)),0.,1.);
  gl_FragColor=vec4(mix(paper,col,cover),1.);
}`;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  // a video bigger than 1080p is shrunk on the graphics card before its pixels are read: reading a whole 4K frame back costs ~45ms
  const shrunk = document.createElement('canvas');
  function fitted(src, sw, sh, W, H, zoom) {
    const k = Math.max(W / sw, H / sh) * (zoom || 1);
    if (!(src instanceof HTMLVideoElement) || sw * sh <= 2.5e6 || k >= .75) return [src, sw, sh];
    const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    if (shrunk.width !== w || shrunk.height !== h) { shrunk.width = w; shrunk.height = h; }
    shrunk.getContext('2d').drawImage(src, 0, 0, w, h);
    return [shrunk, w, h];
  }
  function create() {
    const cv = document.createElement('canvas'), pre = document.createElement('canvas');
    const gl = cv.getContext('webgl', { antialias: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    let U = {};
    function setup() {
      const prog = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(prog, s); }
      gl.linkProgram(prog); gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      U = {}; ['res', 'spread', 'amt', 'fibres', 'grain', 'reveal', 'seed', 'shift', 'look', 'inkC', 'paperC'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
    }
    setup();
    cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', setup);
    return {
      // o: { look: 'blot'|'wash'|'colour', ink, paper (hex), spread 0..1, amount 0..1, fibres 0..1, grain 0..1, motion: 'still'|'spread'|'boil', t (seconds), live (grain moves), zoom, pan }
      draw(ctx, W, H, src, sw, sh, o) {
        if (cv.width !== W || cv.height !== H) { cv.width = pre.width = W; cv.height = pre.height = H; }
        // frames are copied in ordinary memory: some graphics drivers hand back broken blocks when a video frame stays on the GPU
        const x = pre.getContext('2d', { willReadFrequently: true }), [pic, pw, ph] = fitted(src, sw, sh, W, H, o.zoom), ar = W / H, s = Math.max(ar / pw, 1 / ph) * (o.zoom || 1), vw = ar / s, vh = 1 / s, p = o.pan || { x: .5, y: .5 };
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(pic, (pw - vw) * p.x, (ph - vh) * p.y, vw, vh, 0, 0, W, H);
        const k = o.motion === 'spread' ? Math.min(1, (o.t || 0) / SPREAD) : 1, grow = 1 - Math.pow(1 - k, 2);
        gl.viewport(0, 0, W, H);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pre);
        gl.uniform2f(U.res, W, H);
        gl.uniform1f(U.spread, (.002 + o.spread * .034) * (.2 + .8 * grow));
        gl.uniform1f(U.amt, o.amount); gl.uniform1f(U.fibres, o.fibres); gl.uniform1f(U.grain, o.grain);
        gl.uniform1f(U.reveal, k);
        gl.uniform1f(U.seed, o.motion === 'boil' ? Math.floor((o.t || 0) * 8) % 8 * 3.7 : 0);
        const n = o.live ? 1 + Math.floor((o.t || 0) * 24) : 0;      // a new grain 24 times a second, like film
        gl.uniform2f(U.shift, n * 37 % 101, n * 59 % 97);
        gl.uniform1i(U.look, { blot: 0, wash: 1, colour: 2 }[o.look]);
        gl.uniform3fv(U.inkC, rgb(o.ink)); gl.uniform3fv(U.paperC, rgb(o.paper));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        ctx.drawImage(cv, 0, 0, W, H);
      }
    };
  }
  const SPREAD = 4;                                    // seconds for the ink to finish spreading
  window.Ink = { create, SPREAD };
})();
