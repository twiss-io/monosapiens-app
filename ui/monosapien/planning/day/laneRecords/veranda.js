import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {coast} from './coast.js'
import {time,surface,noise} from './surfaces.js'

// The garden is a second view of the actual sanctuary planting. Reuse its
// geometry, wind shaders and textures, never copy or dispose these resources.
export function vista(scene,sanctuary,valley,design){
 const {angle,extent,tree,water,sun,hue}=design
 const planting=new T.Group()
 if(tree){
 const maple=sanctuary.maple.clone(),garden=sanctuary.garden.clone()
 const scale=tree[2]
 garden.position.set(tree[0]+3.63*scale,-.07,tree[1]+20.45*scale)
 garden.scale.setScalar(scale)
 maple.position.set(tree[0],.43*scale-.07,tree[1])
 maple.scale.setScalar(scale);maple.rotation.y=tree[3]
 planting.add(maple,garden)
 planting.rotation.y=-angle
 scene.add(planting)
 const sky=surface(
  'float theta=atan(P.x,-P.z);float axis=theta-('+angle.toFixed(3)+');'+
  'float az=atan(sin(axis),cos(axis));float light='+sun.toFixed(3)+';'+
  'vec3 temp=vec3('+hue.map(v=>v.toFixed(3)).join(',')+');'+
  'float pan='+(.015*tree[3]).toFixed(3)+';'+
  'float height=(P.y-1.65)/23.;'+
  'vec2 uv=vec2(.50+az/4.47+pan,.534+height);'+
  'vec3 air=texture2D(hills,clamp(uv,.001,.999)).rgb;'+
  'float halo=length(vec2(az-light,height-.12));'+
  'float mist=gauss(height*10.)*(.025+.026*fb(P.xy*.22+clock*.023));'+
  'air=pow(air,vec3(1.095))*temp+white*mist;'+
  'air+=vec3(1.,.79,.5)*(fall(halo*14.)*.74+gauss(halo*7.)*.1+3.*(1.-smoothstep(.017,.0195,halo)));'+
  'air=mix(air,vec3(1.6)*temp,smoothstep(.78,1.,uv.y));'+
  'gl_FragColor=vec4(air,1.);',{hills:{value:valley}},{},'uniform sampler2D hills;')
 scene.add(new T.Mesh(new T.CylinderGeometry(23,23,48,144,1,true),sky))
 }else if(hue==='ocean')coast(scene)
 const mirror=new Reflector(new T.CircleGeometry(tree?17.2:6.38,160),{
   textureWidth:853,textureHeight:496,multisample:0,clipBias:.002,
   shader:{uniforms:Reflector.ReflectorShader.uniforms,
    vertexShader:'uniform mat4 textureMatrix; varying vec4 st; varying vec3 point; void main(){point=(modelMatrix*vec4(position,1.)).xyz;st=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform sampler2D tDiffuse;uniform sampler2D grit;uniform float clock;varying vec4 st; varying vec3 point;\n'+
    'float N(vec2 p){return texture2D(grit,p/256.).x;}float G(float n){return exp(-n*n);}void main(){'+
    'vec2 p=point.xz;float r=length(p);vec3 v=normalize(cameraPosition-point);vec2 uv=st.xy/st.w;'+
    'float dust=N(p*184.)-.5;float fiber=N(p*vec2(6.,53.)+N(p*3.))-.5;'+
    'float fres=pow(max(0.,1.-abs(v.y)),3.);vec3 c;'+
    'if(r>6.38){'+
    'vec2 q=vec2('+Math.cos(angle).toFixed(4)+'*p.x + '+Math.sin(angle).toFixed(4)+'*p.y,p.y);'+
    'vec2 wind=vec2(clock*.13,-clock*.09);vec2 d=texture2D(grit,(q*vec2(1.6,3.4)+wind)/256.).yz-.5;'+
    'd+=.23*(texture2D(grit,(q*vec2(5.,11.)-wind)/256.).xy-.5);'+
    'vec3 echo=texture2D(tDiffuse,uv+d*vec2(.008,.021)).rgb;'+
    'c=mix(vec3(.012,.038,.031),min(echo,vec3(3.)),.24+.45*fres);'+
    '}else{'+
    'vec2 b=(.6+abs(dust))*vec2(.0016,.006);vec3 echo=texture2D(tDiffuse,uv).rgb;'+
    'echo+=texture2D(tDiffuse,uv+b).rgb+texture2D(tDiffuse,uv-b).rgb;b.x*=-1.;'+
    'echo+=texture2D(tDiffuse,uv+b).rgb+texture2D(tDiffuse,uv-b).rgb;'+
    'float t=clock*.12;float leaves=.45*N(p*2.1+vec2(.28*sin(t),0.))+.32*N(p*5.2+.12*sin(2.*t))+.23*N(p*11.8);'+
    'float sun=G((p.x*.54-p.y*.29+1.1)*.92)*smoothstep(.30,.69,leaves);'+
    'float slats=.42+.58*smoothstep(-.7,-.4,sin(6.*p.x-3.22*p.y+.11*t));'+
    'float joints=min(abs(fract(p.x/1.67+.55)-.5),abs(fract(p.y/1.34+.47)-.5));'+
    'float cuts=1.-.58*G(joints/(.002+min(.01,.32*fwidth(p.x))));'+
    'vec3 stone=vec3(.097,.087,.078)*'+(water?'1.22':'.67')+'*(.81+.38*fiber+.26*dust+.28*N(p*2.4));'+
    'c=stone*(.70+sun*slats*1.65)+min(echo*.2,vec3(1.15))*(.051+.255*fres+.016*dust);'+
    'c+=vec3(.093,.074,.041)*G((r-6.1)*2.1);c*=cuts;'+
    '}gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
   }
 })
 mirror.material.uniforms.grit={value:noise}
 mirror.material.uniforms.clock=time
 mirror.rotation.x=-Math.PI/2
 scene.add(mirror)
 return {planting,mirror}
}
