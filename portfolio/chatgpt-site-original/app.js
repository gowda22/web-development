const qs = (selector) => document.querySelector(selector);
const projects = {
  secure: {
    name: "Secure Multimedia Steganography", type: "Web application", img: "steganography.webp",
    desc: "A full-stack project that combines multimedia steganography with encryption.",
    details: ["The web application accepts information to conceal inside a media file.", "AES-GCM protects the message, while SHA-256 supports integrity checks. Encrypted metadata is stored in PostgreSQL.", "The application was deployed on Vercel."],
    tags: ["Python", "PostgreSQL", "AES-GCM", "SHA-256", "Vercel"]
  },
  vision: {
    name: "Facial Expression Detection", type: "Computer vision", img: "vision.webp",
    desc: "A final-year team project that takes a camera frame and predicts a visible facial expression.",
    details: ["OpenCV locates a face and prepares the cropped image for the model.", "A convolutional neural network built with TensorFlow scores the expression classes. The application displays the predicted label.", "My work included the user interface and SQLite record management. Strong sunlight was one condition that made predictions less consistent."],
    tags: ["Python", "TensorFlow", "OpenCV", "CNN", "SQLite"]
  },
  billing: {
    name: "Electricity Bill Generator", type: "Desktop application", img: "billing.webp",
    desc: "A Java and MySQL project that brings billing records into a desktop interface.",
    details: ["A Swing interface provides the controls for entering and viewing billing records.", "A data access layer uses JDBC to connect Java to MySQL.", "Records can be created, retrieved, updated, and deleted from the application."],
    tags: ["Java", "Swing", "JDBC", "MySQL"]
  }
};
const dialog = qs("#project-dialog");
let origin;
function setItems(container, vals, tag) {
  container.replaceChildren(...vals.map(v => Object.assign(document.createElement(tag), {textContent:v})));
}
document.querySelectorAll("[data-open]").forEach(button => button.addEventListener("click", () => {
  const p = projects[button.dataset.open];
  origin = button;
  qs("#detail-type").textContent=p.type;
  qs("#detail-name").textContent=p.name;
  qs("#detail-desc").textContent=p.desc;
  qs("#detail-img").src="assets/"+p.img;
  setItems(qs("#detail-list"),p.details,"li");
  setItems(qs("#detail-tags"),p.tags,"span");
  dialog.showModal();
  dialog.scrollTop=0;
}));
qs("#close-dialog").addEventListener("click",()=>dialog.close());
dialog.addEventListener("click",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
dialog.addEventListener("close",()=>origin?.focus());
const canvas = qs("#model"), poster=qs("#fallback"), motion=qs("#motion");
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
async function frameTerminal(){
  const target=canvas.cloneNode(false);
  canvas.replaceWith(target);
  const ctx=target.getContext("2d");
  if(!ctx)return;
  const sheets=await Promise.all(Array.from({length:6},async(_,index)=>{
    const img=new Image();img.src="assets/terminal-view-"+index+".webp";await img.decode();return img;
  }));
  target.setAttribute("aria-label","Rotate the 3D terminal by dragging or pressing the left and right arrow keys.");
  let angle=0,phase=0,auto=!reduced.matches,drag=null,last=0,raf=0,visible=true;
  function render(now){
    raf=0;
    if(auto && drag===null && last)phase+=Math.min(.055,(now-last)/1000)*.48;
    last=now;
    const pose=angle+(auto?3.3*Math.sin(phase):0);
    const rot=(pose%60+60)%60;
    const dpr=Math.min(devicePixelRatio||1,2);
    const w=Math.max(1,Math.round(target.clientWidth*dpr)),h=Math.max(1,Math.round(target.clientHeight*dpr));
    if(w!==target.width||h!==target.height){target.width=w;target.height=h;}
    ctx.clearRect(0,0,w,h);
    const f=Math.min(w/396,h/344),dw=396*f,dh=344*f;
    function draw(frame,alpha){const idx=frame%60,k=idx%10;ctx.globalAlpha=alpha;ctx.drawImage(sheets[Math.floor(idx/10)],(k%5)*396,Math.floor(k/5)*344,396,344,(w-dw)/2,(h-dh)/2+(auto?Math.sin(phase*.93)*3*dpr:0),dw,dh);}
    draw(Math.floor(rot),1);if(rot%1>.001)draw(Math.ceil(rot),rot%1);ctx.globalAlpha=1;
    if(auto&&visible&&!document.hidden&&drag===null)kick();
  }
  function kick(){if(!raf)raf=requestAnimationFrame(render);}
  function set(on){if(auto&&!on)angle+=3.3*Math.sin(phase);auto=on;phase=0;last=0;motion.textContent=on?"Ⅱ":"▷";motion.setAttribute("aria-label",on?"Pause rotation":"Play rotation");kick();}
  motion.addEventListener("click",()=>set(!auto));reduced.addEventListener("change",()=>set(!reduced.matches));
  target.addEventListener("pointerdown",e=>{drag=e.clientX;target.setPointerCapture(e.pointerId);});
  target.addEventListener("pointermove",e=>{if(drag===null)return;angle-=(e.clientX-drag)*.115;drag=e.clientX;kick();});
  target.addEventListener("lostpointercapture",()=>{drag=null;last=0;kick();});
  target.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();angle+=e.key==="ArrowLeft"?-1:1;kick();}});
  target.hidden=false;poster.hidden=true;motion.hidden=false;qs("#scene-label").textContent="Drag to rotate";
  new ResizeObserver(kick).observe(target);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible){last=0;kick();}}).observe(target);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){last=0;kick();}});
  set(auto);
}

async function terminal(){
  const gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:"low-power"});
  if(!gl)return frameTerminal();
  const response=await fetch("assets/terminal.bin");
  if(!response.ok)throw Error("Model unavailable");
  const bytes=await response.arrayBuffer();
  const program=gl.createProgram();
  function compile(type,src){
    const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);
  }
  compile(gl.VERTEX_SHADER,`
    attribute vec3 position,normal,albedo;attribute float ao;
    uniform vec3 right,up,eye;uniform vec2 scale;uniform float lift;
    varying vec3 col,n;varying float shadow;
    void main(){vec3 p=position/4096.0-vec3(0.,-.26,1.04);
     gl_Position=vec4(dot(p,right)*scale.x,(dot(p,up)+lift)*scale.y,-dot(p,eye)*.135,1.);
     col=albedo;n=normal;shadow=ao;}`);
  compile(gl.FRAGMENT_SHADER,`
    precision mediump float;
    uniform vec3 eye; varying vec3 col,n;varying float shadow;
    void main(){vec3 N=normalize(n);vec3 L=normalize(vec3(-.56,-.65,1.1));
     float diff=max(0.,dot(N,L));float fill=max(0.,dot(N,normalize(vec3(.7,.3,.5))));
     float spec=pow(max(0.,dot(N,normalize(L+eye))),26.);
     vec3 c=col*(.42+.65*diff+.23*fill)*(.55+.45*shadow)*shadow;
     c+=vec3(.065)*spec*shadow;
     gl_FragColor=vec4(pow(c,vec3(.465)),1.0);}`);
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("Model shader failed");
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
  for(const [name,sz,type,normalized,off] of [["position",3,gl.SHORT,false,0],["normal",3,gl.BYTE,true,6],["albedo",3,gl.UNSIGNED_BYTE,true,9],["ao",1,gl.UNSIGNED_BYTE,true,12]]){
    const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,sz,type,normalized,16,off);
  }
  const U=Object.fromEntries(["right","up","eye","scale","lift"].map(k=>[k,gl.getUniformLocation(program,k)]));
  gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
  let yaw=.55,tilt=.35,phase=0,auto=!reduced.matches,active=true,drag=null,raf=0,last=0;
  const vertices=bytes.byteLength/16;
  function render(now){
    raf=0;
    const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
    if(auto && drag===null)phase+=dt*.38;
    const a=yaw+(auto?.20*Math.sin(phase):0),p=tilt;
    const c=Math.cos(a),s=Math.sin(a),ct=Math.cos(p),st=Math.sin(p);
    const dpr=Math.min(devicePixelRatio||1,2);
    const w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(U.right,c,s,0);gl.uniform3f(U.up,-s*st,c*st,ct);gl.uniform3f(U.eye,s*ct,-c*ct,st);
    const unit=Math.min(w/3.9,h/3.06);gl.uniform2f(U.scale,2*unit/w,2*unit/h);
    gl.uniform1f(U.lift,auto?.035*Math.sin(phase*1.18):0);
    gl.drawArrays(gl.TRIANGLES,0,vertices);
    if(auto && active && !document.hidden && drag===null)kick();
  }
  function kick(){if(!raf)raf=requestAnimationFrame(render);}
  function setMotion(on){if(auto && !on)yaw+=.20*Math.sin(phase);auto=on;phase=0;last=0;motion.textContent=on?"Ⅱ":"▷";motion.setAttribute("aria-label",on?"Pause rotation":"Play rotation");kick();}
  motion.addEventListener("click",()=>setMotion(!auto));
  reduced.addEventListener("change",()=>setMotion(!reduced.matches));
  canvas.addEventListener("pointerdown",e=>{drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;yaw-=(e.clientX-drag.x)*.012;tilt=Math.max(.05,Math.min(.85,tilt+(e.clientY-drag.y)*.007));drag.x=e.clientX;drag.y=e.clientY;kick();});
  canvas.addEventListener("lostpointercapture",()=>{drag=null;last=0;kick();});
  canvas.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();yaw+=e.key==="ArrowLeft"?-.14:.14;kick();}});
  const fallback=()=>{canvas.hidden=true;poster.hidden=false;motion.hidden=true;qs("#scene-label").textContent="3D terminal";cancelAnimationFrame(raf);active=false;};
  canvas.addEventListener("webglcontextlost",fallback);
  canvas.hidden=false;poster.hidden=true;motion.hidden=false;qs("#scene-label").textContent="Drag to rotate";
  new ResizeObserver(kick).observe(canvas);
  new IntersectionObserver(([e])=>{active=e.isIntersecting;if(active){last=0;kick();}}).observe(canvas);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){last=0;kick();}});
  setMotion(auto);
}
terminal().catch(()=>{canvas.hidden=true;poster.hidden=false;motion.hidden=true;});
