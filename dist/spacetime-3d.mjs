var Ou=0,Xl=1,Bu=2;var Ar=1,ku=2,ws=3,Ii=0,sn=1,cn=2,Hi=0,qn=1,Ri=2,Yl=3,ql=4,zu=5;var Wi=100,Vu=101,Gu=102,Hu=103,Wu=104,Xu=200,Yu=201,qu=202,Ku=203,Kl=204,$l=205,$u=206,Zu=207,Ju=208,Qu=209,ju=210,th=211,eh=212,nh=213,ih=214,bo=0,Ao=1,wo=2,ds=3,To=4,Eo=5,Co=6,Io=7,Zl=0,sh=1,rh=2,Kn=0,Jl=1,Ql=2,jl=3,tc=4,ec=5,nc=6,ic=7;var sc=300,Xi=301,Ts=302,ca=303,ua=304,Ro=1e3,Vn=1001,Po=1002,He=1003,oh=1004;var wr=1005;var nn=1006,ha=1007;var ci=1008;var un=1009,rc=1010,oc=1011,Es=1012,da=1013,Un=1014,An=1015,Dn=1016,fa=1017,pa=1018,Yi=1020,ac=35902,lc=35899,cc=1021,uc=1022,Nn=1023,ri=1026,ui=1027,ma=1028,ga=1029,Pi=1030,xa=1031;var va=1033,Tr=33776,Er=33777,Cr=33778,Ir=33779,_a=35840,ya=35841,Ma=35842,Sa=35843,ba=36196,Aa=37492,wa=37496,Ta=37488,Ea=37489,Rr=37490,Ca=37491,Ia=37808,Ra=37809,Pa=37810,La=37811,Ua=37812,Da=37813,Na=37814,Fa=37815,Oa=37816,Ba=37817,ka=37818,za=37819,Va=37820,Ga=37821,Ha=36492,Wa=36494,Xa=36495,Ya=36283,qa=36284,Pr=36285,Ka=36286;var Zs=2300,Lo=2301,Mo=2302,Ol=2303,Bl=2400,kl=2401,zl=2402;var ah=3200;var $a=0,lh=1,hi="",mn="srgb",Js="srgb-linear",Qs="linear",Se="srgb";var So=7680;var ch=519,uh=512,hh=513,dh=514,hc=515,fh=516,ph=517,dc=518,fc=519,mh=35044,Ee=35048;var pc="300 es",Mn=2e3,fs=2001;function Fd(i){for(let t=i.length-1;t>=0;--t)if(i[t]>=65535)return!0;return!1}function Od(i){return ArrayBuffer.isView(i)&&!(i instanceof DataView)}function js(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function gh(){let i=js("canvas");return i.style.display="block",i}var nu={},ps=null;function mc(...i){let t="THREE."+i.shift();ps?ps("log",t,...i):console.log(t,...i)}function xh(i){let t=i[0];if(typeof t=="string"&&t.startsWith("TSL:")){let e=i[1];e&&e.isStackTrace?i[0]+=" "+e.getLocation():i[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return i}function Jt(...i){i=xh(i);let t="THREE."+i.shift();if(ps)ps("warn",t,...i);else{let e=i[0];e&&e.isStackTrace?console.warn(e.getError(t)):console.warn(t,...i)}}function te(...i){i=xh(i);let t="THREE."+i.shift();if(ps)ps("error",t,...i);else{let e=i[0];e&&e.isStackTrace?console.error(e.getError(t)):console.error(t,...i)}}function Xs(...i){let t=i.join(" ");t in nu||(nu[t]=!0,Jt(...i))}function vh(i,t,e){return new Promise(function(n,s){function r(){switch(i.clientWaitSync(t,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:s();break;case i.TIMEOUT_EXPIRED:setTimeout(r,e);break;default:n()}}setTimeout(r,e)})}var _h={[bo]:bo,[wo]:Co,[To]:To,[ds]:Eo,[Ao]:Ao,[Co]:wo,[Io]:Io,[Eo]:ds},Hn=class{addEventListener(t,e){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[t]===void 0&&(n[t]=[]),n[t].indexOf(e)===-1&&n[t].push(e)}hasEventListener(t,e){let n=this._listeners;return n===void 0?!1:n[t]!==void 0&&n[t].indexOf(e)!==-1}removeEventListener(t,e){let n=this._listeners;if(n===void 0)return;let s=n[t];if(s!==void 0){let r=s.indexOf(e);r!==-1&&s.splice(r,1)}}dispatchEvent(t){let e=this._listeners;if(e===void 0)return;let n=e[t.type];if(n!==void 0){t.target=this;let s=n.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,t);t.target=null}}},$e=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],iu=1234567,Ys=Math.PI/180,ms=180/Math.PI;function Cs(){let i=Math.random()*4294967295|0,t=Math.random()*4294967295|0,e=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return($e[i&255]+$e[i>>8&255]+$e[i>>16&255]+$e[i>>24&255]+"-"+$e[t&255]+$e[t>>8&255]+"-"+$e[t>>16&15|64]+$e[t>>24&255]+"-"+$e[e&63|128]+$e[e>>8&255]+"-"+$e[e>>16&255]+$e[e>>24&255]+$e[n&255]+$e[n>>8&255]+$e[n>>16&255]+$e[n>>24&255]).toLowerCase()}function le(i,t,e){return Math.max(t,Math.min(e,i))}function gc(i,t){return(i%t+t)%t}function Bd(i,t,e,n,s){return n+(i-t)*(s-n)/(e-t)}function kd(i,t,e){return i!==t?(e-i)/(t-i):0}function qs(i,t,e){return(1-e)*i+e*t}function zd(i,t,e,n){return qs(i,t,1-Math.exp(-e*n))}function Vd(i,t=1){return t-Math.abs(gc(i,t*2)-t)}function Gd(i,t,e){return i<=t?0:i>=e?1:(i=(i-t)/(e-t),i*i*(3-2*i))}function Hd(i,t,e){return i<=t?0:i>=e?1:(i=(i-t)/(e-t),i*i*i*(i*(i*6-15)+10))}function Wd(i,t){return i+Math.floor(Math.random()*(t-i+1))}function Xd(i,t){return i+Math.random()*(t-i)}function Yd(i){return i*(.5-Math.random())}function qd(i){i!==void 0&&(iu=i);let t=iu+=1831565813;return t=Math.imul(t^t>>>15,t|1),t^=t+Math.imul(t^t>>>7,t|61),((t^t>>>14)>>>0)/4294967296}function Kd(i){return i*Ys}function $d(i){return i*ms}function Zd(i){return i>0&&Number.isInteger(i)&&2**Math.round(Math.log2(i))===i}function Jd(i){return Math.pow(2,Math.ceil(Math.log(i)/Math.LN2))}function xc(i){return Math.pow(2,Math.floor(Math.log(i)/Math.LN2))}function Qd(i,t,e,n,s){let r=Math.cos,o=Math.sin,a=r(e/2),l=o(e/2),c=r((t+n)/2),u=o((t+n)/2),h=r((t-n)/2),d=o((t-n)/2),f=r((n-t)/2),m=o((n-t)/2);switch(s){case"XYX":i.set(a*u,l*h,l*d,a*c);break;case"YZY":i.set(l*d,a*u,l*h,a*c);break;case"ZXZ":i.set(l*h,l*d,a*u,a*c);break;case"XZX":i.set(a*u,l*m,l*f,a*c);break;case"YXY":i.set(l*f,a*u,l*m,a*c);break;case"ZYZ":i.set(l*m,l*f,a*u,a*c);break;default:Jt("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function vc(i){switch(i.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function yh(i,t){if(t.constructor===Float32Array)return i;let e=vc(t);if(e===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.max(i/e,-1)}function Mh(i,t){if(t.constructor===Float32Array)return i;let e=vc(t);if(e===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.round(i*e)}var Fn={DEG2RAD:Ys,RAD2DEG:ms,generateUUID:Cs,clamp:le,euclideanModulo:gc,mapLinear:Bd,inverseLerp:kd,lerp:qs,damp:zd,pingpong:Vd,smoothstep:Gd,smootherstep:Hd,randInt:Wd,randFloat:Xd,randFloatSpread:Yd,seededRandom:qd,degToRad:Kd,radToDeg:$d,isPowerOfTwo:Zd,ceilPowerOfTwo:Jd,floorPowerOfTwo:xc,setQuaternionFromProperEuler:Qd,normalize:Mh,denormalize:yh},Yt=class{static{this.prototype.isVector2=!0}constructor(t=0,e=0){this.x=t,this.y=e}get width(){return this.x}set width(t){this.x=t}get height(){return this.y}set height(t){this.y=t}set(t,e){return this.x=t,this.y=e,this}setScalar(t){return this.x=t,this.y=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;default:throw new Error("THREE.Vector2: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y)}copy(t){return this.x=t.x,this.y=t.y,this}add(t){return this.x+=t.x,this.y+=t.y,this}addScalar(t){return this.x+=t,this.y+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this}subScalar(t){return this.x-=t,this.y-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this}multiply(t){return this.x*=t.x,this.y*=t.y,this}multiplyScalar(t){return this.x*=t,this.y*=t,this}divide(t){return this.x/=t.x,this.y/=t.y,this}divideScalar(t){return this.multiplyScalar(1/t)}applyMatrix3(t){let e=this.x,n=this.y,s=t.elements;return this.x=s[0]*e+s[3]*n+s[6],this.y=s[1]*e+s[4]*n+s[7],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this}clamp(t,e){return this.x=le(this.x,t.x,e.x),this.y=le(this.y,t.y,e.y),this}clampScalar(t,e){return this.x=le(this.x,t,e),this.y=le(this.y,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(le(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(t){return this.x*t.x+this.y*t.y}cross(t){return this.x*t.y-this.y*t.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let n=this.dot(t)/e;return Math.acos(le(n,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,n=this.y-t.y;return e*e+n*n}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this}equals(t){return t.x===this.x&&t.y===this.y}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this}rotateAround(t,e){let n=Math.cos(e),s=Math.sin(e),r=this.x-t.x,o=this.y-t.y;return this.x=r*n-o*s+t.x,this.y=r*s+o*n+t.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},Ue=class{constructor(t=0,e=0,n=0,s=1){this.isQuaternion=!0,this._x=t,this._y=e,this._z=n,this._w=s}static slerpFlat(t,e,n,s,r,o,a){let l=n[s+0],c=n[s+1],u=n[s+2],h=n[s+3],d=r[o+0],f=r[o+1],m=r[o+2],v=r[o+3];if(h!==v||l!==d||c!==f||u!==m){let g=l*d+c*f+u*m+h*v;g<0&&(d=-d,f=-f,m=-m,v=-v,g=-g);let p=1-a;if(g<.9995){let y=Math.acos(g),M=Math.sin(y);p=Math.sin(p*y)/M,a=Math.sin(a*y)/M,l=l*p+d*a,c=c*p+f*a,u=u*p+m*a,h=h*p+v*a}else{l=l*p+d*a,c=c*p+f*a,u=u*p+m*a,h=h*p+v*a;let y=1/Math.sqrt(l*l+c*c+u*u+h*h);l*=y,c*=y,u*=y,h*=y}}t[e]=l,t[e+1]=c,t[e+2]=u,t[e+3]=h}static multiplyQuaternionsFlat(t,e,n,s,r,o){let a=n[s],l=n[s+1],c=n[s+2],u=n[s+3],h=r[o],d=r[o+1],f=r[o+2],m=r[o+3];return t[e]=a*m+u*h+l*f-c*d,t[e+1]=l*m+u*d+c*h-a*f,t[e+2]=c*m+u*f+a*d-l*h,t[e+3]=u*m-a*h-l*d-c*f,t}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get w(){return this._w}set w(t){this._w=t,this._onChangeCallback()}set(t,e,n,s){return this._x=t,this._y=e,this._z=n,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(t){return this._x=t.x,this._y=t.y,this._z=t.z,this._w=t.w,this._onChangeCallback(),this}setFromEuler(t,e=!0){let n=t._x,s=t._y,r=t._z,o=t._order,a=Math.cos,l=Math.sin,c=a(n/2),u=a(s/2),h=a(r/2),d=l(n/2),f=l(s/2),m=l(r/2);switch(o){case"XYZ":this._x=d*u*h+c*f*m,this._y=c*f*h-d*u*m,this._z=c*u*m+d*f*h,this._w=c*u*h-d*f*m;break;case"YXZ":this._x=d*u*h+c*f*m,this._y=c*f*h-d*u*m,this._z=c*u*m-d*f*h,this._w=c*u*h+d*f*m;break;case"ZXY":this._x=d*u*h-c*f*m,this._y=c*f*h+d*u*m,this._z=c*u*m+d*f*h,this._w=c*u*h-d*f*m;break;case"ZYX":this._x=d*u*h-c*f*m,this._y=c*f*h+d*u*m,this._z=c*u*m-d*f*h,this._w=c*u*h+d*f*m;break;case"YZX":this._x=d*u*h+c*f*m,this._y=c*f*h+d*u*m,this._z=c*u*m-d*f*h,this._w=c*u*h-d*f*m;break;case"XZY":this._x=d*u*h-c*f*m,this._y=c*f*h-d*u*m,this._z=c*u*m+d*f*h,this._w=c*u*h+d*f*m;break;default:Jt("Quaternion: .setFromEuler() encountered an unknown order: "+o)}return e===!0&&this._onChangeCallback(),this}setFromAxisAngle(t,e){let n=e/2,s=Math.sin(n);return this._x=t.x*s,this._y=t.y*s,this._z=t.z*s,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(t){let e=t.elements,n=e[0],s=e[4],r=e[8],o=e[1],a=e[5],l=e[9],c=e[2],u=e[6],h=e[10],d=n+a+h;if(d>0){let f=.5/Math.sqrt(d+1);this._w=.25/f,this._x=(u-l)*f,this._y=(r-c)*f,this._z=(o-s)*f}else if(n>a&&n>h){let f=2*Math.sqrt(1+n-a-h);this._w=(u-l)/f,this._x=.25*f,this._y=(s+o)/f,this._z=(r+c)/f}else if(a>h){let f=2*Math.sqrt(1+a-n-h);this._w=(r-c)/f,this._x=(s+o)/f,this._y=.25*f,this._z=(l+u)/f}else{let f=2*Math.sqrt(1+h-n-a);this._w=(o-s)/f,this._x=(r+c)/f,this._y=(l+u)/f,this._z=.25*f}return this._onChangeCallback(),this}setFromUnitVectors(t,e){let n=t.dot(e)+1;return n<1e-8?(n=0,Math.abs(t.x)>Math.abs(t.z)?(this._x=-t.y,this._y=t.x,this._z=0,this._w=n):(this._x=0,this._y=-t.z,this._z=t.y,this._w=n)):(this._x=t.y*e.z-t.z*e.y,this._y=t.z*e.x-t.x*e.z,this._z=t.x*e.y-t.y*e.x,this._w=n),this.normalize()}angleTo(t){return 2*Math.acos(Math.abs(le(this.dot(t),-1,1)))}rotateTowards(t,e){let n=this.angleTo(t);if(n===0)return this;let s=Math.min(1,e/n);return this.slerp(t,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(t){return this._x*t._x+this._y*t._y+this._z*t._z+this._w*t._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let t=this.length();return t===0?(this._x=0,this._y=0,this._z=0,this._w=1):(t=1/t,this._x=this._x*t,this._y=this._y*t,this._z=this._z*t,this._w=this._w*t),this._onChangeCallback(),this}multiply(t){return this.multiplyQuaternions(this,t)}premultiply(t){return this.multiplyQuaternions(t,this)}multiplyQuaternions(t,e){let n=t._x,s=t._y,r=t._z,o=t._w,a=e._x,l=e._y,c=e._z,u=e._w;return this._x=n*u+o*a+s*c-r*l,this._y=s*u+o*l+r*a-n*c,this._z=r*u+o*c+n*l-s*a,this._w=o*u-n*a-s*l-r*c,this._onChangeCallback(),this}slerp(t,e){let n=t._x,s=t._y,r=t._z,o=t._w,a=this.dot(t);a<0&&(n=-n,s=-s,r=-r,o=-o,a=-a);let l=1-e;if(a<.9995){let c=Math.acos(a),u=Math.sin(c);l=Math.sin(l*c)/u,e=Math.sin(e*c)/u,this._x=this._x*l+n*e,this._y=this._y*l+s*e,this._z=this._z*l+r*e,this._w=this._w*l+o*e,this._onChangeCallback()}else this._x=this._x*l+n*e,this._y=this._y*l+s*e,this._z=this._z*l+r*e,this._w=this._w*l+o*e,this.normalize();return this}slerpQuaternions(t,e,n){return this.copy(t).slerp(e,n)}random(){let t=2*Math.PI*Math.random(),e=2*Math.PI*Math.random(),n=Math.random(),s=Math.sqrt(1-n),r=Math.sqrt(n);return this.set(s*Math.sin(t),s*Math.cos(t),r*Math.sin(e),r*Math.cos(e))}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._w===this._w}fromArray(t,e=0){return this._x=t[e],this._y=t[e+1],this._z=t[e+2],this._w=t[e+3],this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._w,t}fromBufferAttribute(t,e){return this._x=t.getX(e),this._y=t.getY(e),this._z=t.getZ(e),this._w=t.getW(e),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},F=class{static{this.prototype.isVector3=!0}constructor(t=0,e=0,n=0){this.x=t,this.y=e,this.z=n}set(t,e,n){return n===void 0&&(n=this.z),this.x=t,this.y=e,this.z=n,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;default:throw new Error("THREE.Vector3: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this}multiplyVectors(t,e){return this.x=t.x*e.x,this.y=t.y*e.y,this.z=t.z*e.z,this}applyEuler(t){return this.applyQuaternion(su.setFromEuler(t))}applyAxisAngle(t,e){return this.applyQuaternion(su.setFromAxisAngle(t,e))}applyMatrix3(t){let e=this.x,n=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[3]*n+r[6]*s,this.y=r[1]*e+r[4]*n+r[7]*s,this.z=r[2]*e+r[5]*n+r[8]*s,this}applyNormalMatrix(t){return this.applyMatrix3(t).normalize()}applyMatrix4(t){let e=this.x,n=this.y,s=this.z,r=t.elements,o=1/(r[3]*e+r[7]*n+r[11]*s+r[15]);return this.x=(r[0]*e+r[4]*n+r[8]*s+r[12])*o,this.y=(r[1]*e+r[5]*n+r[9]*s+r[13])*o,this.z=(r[2]*e+r[6]*n+r[10]*s+r[14])*o,this}applyQuaternion(t){let e=this.x,n=this.y,s=this.z,r=t.x,o=t.y,a=t.z,l=t.w,c=2*(o*s-a*n),u=2*(a*e-r*s),h=2*(r*n-o*e);return this.x=e+l*c+o*h-a*u,this.y=n+l*u+a*c-r*h,this.z=s+l*h+r*u-o*c,this}project(t){return this.applyMatrix4(t.matrixWorldInverse).applyMatrix4(t.projectionMatrix)}unproject(t){return this.applyMatrix4(t.projectionMatrixInverse).applyMatrix4(t.matrixWorld)}transformDirection(t){let e=this.x,n=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[4]*n+r[8]*s,this.y=r[1]*e+r[5]*n+r[9]*s,this.z=r[2]*e+r[6]*n+r[10]*s,this.normalize()}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this}divideScalar(t){return this.multiplyScalar(1/t)}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this}clamp(t,e){return this.x=le(this.x,t.x,e.x),this.y=le(this.y,t.y,e.y),this.z=le(this.z,t.z,e.z),this}clampScalar(t,e){return this.x=le(this.x,t,e),this.y=le(this.y,t,e),this.z=le(this.z,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(le(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this.z=t.z+(e.z-t.z)*n,this}cross(t){return this.crossVectors(this,t)}crossVectors(t,e){let n=t.x,s=t.y,r=t.z,o=e.x,a=e.y,l=e.z;return this.x=s*l-r*a,this.y=r*o-n*l,this.z=n*a-s*o,this}projectOnVector(t){let e=t.lengthSq();if(e===0)return this.set(0,0,0);let n=t.dot(this)/e;return this.copy(t).multiplyScalar(n)}projectOnPlane(t){return fl.copy(this).projectOnVector(t),this.sub(fl)}reflect(t){return this.sub(fl.copy(t).multiplyScalar(2*this.dot(t)))}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let n=this.dot(t)/e;return Math.acos(le(n,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,n=this.y-t.y,s=this.z-t.z;return e*e+n*n+s*s}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)+Math.abs(this.z-t.z)}setFromSpherical(t){return this.setFromSphericalCoords(t.radius,t.phi,t.theta)}setFromSphericalCoords(t,e,n){let s=Math.sin(e)*t;return this.x=s*Math.sin(n),this.y=Math.cos(e)*t,this.z=s*Math.cos(n),this}setFromCylindrical(t){return this.setFromCylindricalCoords(t.radius,t.theta,t.y)}setFromCylindricalCoords(t,e,n){return this.x=t*Math.sin(e),this.y=n,this.z=t*Math.cos(e),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this}setFromMatrixScale(t){let e=this.setFromMatrixColumn(t,0).length(),n=this.setFromMatrixColumn(t,1).length(),s=this.setFromMatrixColumn(t,2).length();return this.x=e,this.y=n,this.z=s,this}setFromMatrixColumn(t,e){return this.fromArray(t.elements,e*4)}setFromMatrix3Column(t,e){return this.fromArray(t.elements,e*3)}setFromEuler(t){return this.x=t._x,this.y=t._y,this.z=t._z,this}setFromColor(t){return this.x=t.r,this.y=t.g,this.z=t.b,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let t=Math.random()*Math.PI*2,e=Math.random()*2-1,n=Math.sqrt(1-e*e);return this.x=n*Math.cos(t),this.y=e,this.z=n*Math.sin(t),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},fl=new F,su=new Ue,ee=class{static{this.prototype.isMatrix3=!0}constructor(t,e,n,s,r,o,a,l,c){this.elements=[1,0,0,0,1,0,0,0,1],t!==void 0&&this.set(t,e,n,s,r,o,a,l,c)}set(t,e,n,s,r,o,a,l,c){let u=this.elements;return u[0]=t,u[1]=s,u[2]=a,u[3]=e,u[4]=r,u[5]=l,u[6]=n,u[7]=o,u[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(t){let e=this.elements,n=t.elements;return e[0]=n[0],e[1]=n[1],e[2]=n[2],e[3]=n[3],e[4]=n[4],e[5]=n[5],e[6]=n[6],e[7]=n[7],e[8]=n[8],this}extractBasis(t,e,n){return t.setFromMatrix3Column(this,0),e.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(t){let e=t.elements;return this.set(e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]),this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let n=t.elements,s=e.elements,r=this.elements,o=n[0],a=n[3],l=n[6],c=n[1],u=n[4],h=n[7],d=n[2],f=n[5],m=n[8],v=s[0],g=s[3],p=s[6],y=s[1],M=s[4],_=s[7],A=s[2],b=s[5],x=s[8];return r[0]=o*v+a*y+l*A,r[3]=o*g+a*M+l*b,r[6]=o*p+a*_+l*x,r[1]=c*v+u*y+h*A,r[4]=c*g+u*M+h*b,r[7]=c*p+u*_+h*x,r[2]=d*v+f*y+m*A,r[5]=d*g+f*M+m*b,r[8]=d*p+f*_+m*x,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[3]*=t,e[6]*=t,e[1]*=t,e[4]*=t,e[7]*=t,e[2]*=t,e[5]*=t,e[8]*=t,this}determinant(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],u=t[8];return e*o*u-e*a*c-n*r*u+n*a*l+s*r*c-s*o*l}invert(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],u=t[8],h=u*o-a*c,d=a*l-u*r,f=c*r-o*l,m=e*h+n*d+s*f;if(m===0)return this.set(0,0,0,0,0,0,0,0,0);let v=1/m;return t[0]=h*v,t[1]=(s*c-u*n)*v,t[2]=(a*n-s*o)*v,t[3]=d*v,t[4]=(u*e-s*l)*v,t[5]=(s*r-a*e)*v,t[6]=f*v,t[7]=(n*l-c*e)*v,t[8]=(o*e-n*r)*v,this}transpose(){let t,e=this.elements;return t=e[1],e[1]=e[3],e[3]=t,t=e[2],e[2]=e[6],e[6]=t,t=e[5],e[5]=e[7],e[7]=t,this}getNormalMatrix(t){return this.setFromMatrix4(t).invert().transpose()}transposeIntoArray(t){let e=this.elements;return t[0]=e[0],t[1]=e[3],t[2]=e[6],t[3]=e[1],t[4]=e[4],t[5]=e[7],t[6]=e[2],t[7]=e[5],t[8]=e[8],this}setUvTransform(t,e,n,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(n*l,n*c,-n*(l*o+c*a)+o+t,-s*c,s*l,-s*(-c*o+l*a)+a+e,0,0,1),this}scale(t,e){return Xs("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(pl.makeScale(t,e)),this}rotate(t){return Xs("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(pl.makeRotation(-t)),this}translate(t,e){return Xs("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(pl.makeTranslation(t,e)),this}makeTranslation(t,e){return t.isVector2?this.set(1,0,t.x,0,1,t.y,0,0,1):this.set(1,0,t,0,1,e,0,0,1),this}makeRotation(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,-n,0,n,e,0,0,0,1),this}makeScale(t,e){return this.set(t,0,0,0,e,0,0,0,1),this}equals(t){let e=this.elements,n=t.elements;for(let s=0;s<9;s++)if(e[s]!==n[s])return!1;return!0}fromArray(t,e=0){for(let n=0;n<9;n++)this.elements[n]=t[n+e];return this}toArray(t=[],e=0){let n=this.elements;return t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2],t[e+3]=n[3],t[e+4]=n[4],t[e+5]=n[5],t[e+6]=n[6],t[e+7]=n[7],t[e+8]=n[8],t}clone(){return new this.constructor().fromArray(this.elements)}},pl=new ee,ru=new ee().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),ou=new ee().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function jd(){let i={enabled:!0,workingColorSpace:Js,spaces:{},convert:function(s,r,o){return this.enabled===!1||r===o||!r||!o||(this.spaces[r].transfer===Se&&(s.r=si(s.r),s.g=si(s.g),s.b=si(s.b)),this.spaces[r].primaries!==this.spaces[o].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===Se&&(s.r=hs(s.r),s.g=hs(s.g),s.b=hs(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===hi?Qs:this.spaces[s].transfer},getToneMappingMode:function(s){return this.spaces[s].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,o){return s.copy(this.spaces[o].fromXYZ).multiply(this.spaces[r].toXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace}},t=[.64,.33,.3,.6,.15,.06],e=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[Js]:{primaries:t,whitePoint:n,transfer:Qs,toXYZ:ru,fromXYZ:ou,luminanceCoefficients:e,workingColorSpaceConfig:{unpackColorSpace:mn},outputColorSpaceConfig:{drawingBufferColorSpace:mn}},[mn]:{primaries:t,whitePoint:n,transfer:Se,toXYZ:ru,fromXYZ:ou,luminanceCoefficients:e,outputColorSpaceConfig:{drawingBufferColorSpace:mn}}}),i}var he=jd();function si(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function hs(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}var Ji,Uo=class{static getDataURL(t,e="image/png"){if(/^data:/i.test(t.src)||typeof HTMLCanvasElement>"u")return t.src;let n;if(t instanceof HTMLCanvasElement)n=t;else{Ji===void 0&&(Ji=js("canvas")),Ji.width=t.width,Ji.height=t.height;let s=Ji.getContext("2d");t instanceof ImageData?s.putImageData(t,0,0):s.drawImage(t,0,0,t.width,t.height),n=Ji}return n.toDataURL(e)}static sRGBToLinear(t){if(typeof HTMLImageElement<"u"&&t instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&t instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&t instanceof ImageBitmap){let e=js("canvas");e.width=t.width,e.height=t.height;let n=e.getContext("2d");n.drawImage(t,0,0,t.width,t.height);let s=n.getImageData(0,0,t.width,t.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=si(r[o]/255)*255;return n.putImageData(s,0,0),e}else if(t.data){let e=t.data.slice(0);for(let n=0;n<e.length;n++)e instanceof Uint8Array||e instanceof Uint8ClampedArray?e[n]=Math.floor(si(e[n]/255)*255):e[n]=si(e[n]);return{data:e,width:t.width,height:t.height}}else return Jt("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),t}},tf=0,gs=class{constructor(t=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:tf++}),this.uuid=Cs(),this.data=t,this.dataReady=!0,this.version=0}getSize(t){let e=this.data;return typeof HTMLVideoElement<"u"&&e instanceof HTMLVideoElement?t.set(e.videoWidth,e.videoHeight,0):typeof VideoFrame<"u"&&e instanceof VideoFrame?t.set(e.displayWidth,e.displayHeight,0):e!==null?t.set(e.width||0,e.height||0,e.depth||0):t.set(0,0,0),t}set needsUpdate(t){t===!0&&this.version++}toJSON(t){let e=t===void 0||typeof t=="string";if(!e&&t.images[this.uuid]!==void 0)return t.images[this.uuid];let n={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(ml(s[o].image)):r.push(ml(s[o]))}else r=ml(s);n.url=r}return e||(t.images[this.uuid]=n),n}};function ml(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?Uo.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:(Jt("Texture: Unable to serialize Texture."),{})}var ef=0,gl=new F,on=class i extends Hn{constructor(t=i.DEFAULT_IMAGE,e=i.DEFAULT_MAPPING,n=Vn,s=Vn,r=nn,o=ci,a=Nn,l=un,c=i.DEFAULT_ANISOTROPY,u=hi){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:ef++}),this.uuid=Cs(),this.name="",this.source=new gs(t),this.mipmaps=[],this.mapping=e,this.channel=0,this.wrapS=n,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new Yt(0,0),this.repeat=new Yt(1,1),this.center=new Yt(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ee,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(t&&t.depth&&t.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(gl).x}get height(){return this.source.getSize(gl).y}get depth(){return this.source.getSize(gl).z}get image(){return this.source.data}set image(t){this.source.data=t}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(t){return this.name=t.name,this.source=t.source,this.mipmaps=t.mipmaps.slice(0),this.mapping=t.mapping,this.channel=t.channel,this.wrapS=t.wrapS,this.wrapT=t.wrapT,this.magFilter=t.magFilter,this.minFilter=t.minFilter,this.anisotropy=t.anisotropy,this.format=t.format,this.internalFormat=t.internalFormat,this.type=t.type,this.normalized=t.normalized,this.offset.copy(t.offset),this.repeat.copy(t.repeat),this.center.copy(t.center),this.rotation=t.rotation,this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrix.copy(t.matrix),this.generateMipmaps=t.generateMipmaps,this.mipmapsAutoUpdate=t.mipmapsAutoUpdate,this.premultiplyAlpha=t.premultiplyAlpha,this.flipY=t.flipY,this.unpackAlignment=t.unpackAlignment,this.colorSpace=t.colorSpace,this.renderTarget=t.renderTarget,this.isRenderTargetTexture=t.isRenderTargetTexture,this.isPMREMTexture=t.isPMREMTexture,this.isArrayTexture=t.isArrayTexture,this.userData=JSON.parse(JSON.stringify(t.userData)),this.needsUpdate=!0,this}setValues(t){for(let e in t){let n=t[e];if(n===void 0){Jt(`Texture.setValues(): parameter '${e}' has value of undefined.`);continue}let s=this[e];if(s===void 0){Jt(`Texture.setValues(): property '${e}' does not exist.`);continue}s&&n&&s.isVector2&&n.isVector2||s&&n&&s.isVector3&&n.isVector3||s&&n&&s.isMatrix3&&n.isMatrix3?s.copy(n):this[e]=n}}toJSON(t){let e=t===void 0||typeof t=="string";if(!e&&t.textures[this.uuid]!==void 0)return t.textures[this.uuid];let n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(t).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),e||(t.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(t){if(this.mapping!==sc)return t;if(t.applyMatrix3(this.matrix),t.x<0||t.x>1)switch(this.wrapS){case Ro:t.x=t.x-Math.floor(t.x);break;case Vn:t.x=t.x<0?0:1;break;case Po:Math.abs(Math.floor(t.x)%2)===1?t.x=Math.ceil(t.x)-t.x:t.x=t.x-Math.floor(t.x);break}if(t.y<0||t.y>1)switch(this.wrapT){case Ro:t.y=t.y-Math.floor(t.y);break;case Vn:t.y=t.y<0?0:1;break;case Po:Math.abs(Math.floor(t.y)%2)===1?t.y=Math.ceil(t.y)-t.y:t.y=t.y-Math.floor(t.y);break}return this.flipY&&(t.y=1-t.y),t}set needsUpdate(t){t===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(t){t===!0&&this.pmremVersion++}};on.DEFAULT_IMAGE=null;on.DEFAULT_MAPPING=sc;on.DEFAULT_ANISOTROPY=1;var Ce=class{static{this.prototype.isVector4=!0}constructor(t=0,e=0,n=0,s=1){this.x=t,this.y=e,this.z=n,this.w=s}get width(){return this.z}set width(t){this.z=t}get height(){return this.w}set height(t){this.w=t}set(t,e,n,s){return this.x=t,this.y=e,this.z=n,this.w=s,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this.w=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setW(t){return this.w=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;case 3:this.w=e;break;default:throw new Error("THREE.Vector4: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this.w=t.w!==void 0?t.w:1,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this.w+=t.w,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this.w+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this.w=t.w+e.w,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this.w+=t.w*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this.w-=t.w,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this.w-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this.w=t.w-e.w,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this.w*=t.w,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this.w*=t,this}applyMatrix4(t){let e=this.x,n=this.y,s=this.z,r=this.w,o=t.elements;return this.x=o[0]*e+o[4]*n+o[8]*s+o[12]*r,this.y=o[1]*e+o[5]*n+o[9]*s+o[13]*r,this.z=o[2]*e+o[6]*n+o[10]*s+o[14]*r,this.w=o[3]*e+o[7]*n+o[11]*s+o[15]*r,this}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this.w/=t.w,this}divideScalar(t){return this.multiplyScalar(1/t)}setAxisAngleFromQuaternion(t){this.w=2*Math.acos(t.w);let e=Math.sqrt(1-t.w*t.w);return e<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=t.x/e,this.y=t.y/e,this.z=t.z/e),this}setAxisAngleFromRotationMatrix(t){let e,n,s,r,l=t.elements,c=l[0],u=l[4],h=l[8],d=l[1],f=l[5],m=l[9],v=l[2],g=l[6],p=l[10];if(Math.abs(u-d)<.01&&Math.abs(h-v)<.01&&Math.abs(m-g)<.01){if(Math.abs(u+d)<.1&&Math.abs(h+v)<.1&&Math.abs(m+g)<.1&&Math.abs(c+f+p-3)<.1)return this.set(1,0,0,0),this;e=Math.PI;let M=(c+1)/2,_=(f+1)/2,A=(p+1)/2,b=(u+d)/4,x=(h+v)/4,S=(m+g)/4;return M>_&&M>A?M<.01?(n=0,s=.707106781,r=.707106781):(n=Math.sqrt(M),s=b/n,r=x/n):_>A?_<.01?(n=.707106781,s=0,r=.707106781):(s=Math.sqrt(_),n=b/s,r=S/s):A<.01?(n=.707106781,s=.707106781,r=0):(r=Math.sqrt(A),n=x/r,s=S/r),this.set(n,s,r,e),this}let y=Math.sqrt((g-m)*(g-m)+(h-v)*(h-v)+(d-u)*(d-u));return Math.abs(y)<.001&&(y=1),this.x=(g-m)/y,this.y=(h-v)/y,this.z=(d-u)/y,this.w=Math.acos((c+f+p-1)/2),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this.w=e[15],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this.w=Math.min(this.w,t.w),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this.w=Math.max(this.w,t.w),this}clamp(t,e){return this.x=le(this.x,t.x,e.x),this.y=le(this.y,t.y,e.y),this.z=le(this.z,t.z,e.z),this.w=le(this.w,t.w,e.w),this}clampScalar(t,e){return this.x=le(this.x,t,e),this.y=le(this.y,t,e),this.z=le(this.z,t,e),this.w=le(this.w,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(le(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z+this.w*t.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this.w+=(t.w-this.w)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this.z=t.z+(e.z-t.z)*n,this.w=t.w+(e.w-t.w)*n,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z&&t.w===this.w}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this.w=t[e+3],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t[e+3]=this.w,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this.w=t.getW(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Do=class extends Hn{constructor(t=1,e=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:nn,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=t,this.height=e,this.depth=n.depth,this.scissor=new Ce(0,0,t,e),this.scissorTest=!1,this.viewport=new Ce(0,0,t,e),this.textures=[];let s=n.count;for(let r=0;r<s;r++)this.textures[r]=new on({width:t,height:e,depth:n.depth}),this.textures[r].isRenderTargetTexture=!0,this.textures[r].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(t={}){let e={minFilter:nn,generateMipmaps:!1,flipY:!1,internalFormat:null};t.mapping!==void 0&&(e.mapping=t.mapping),t.wrapS!==void 0&&(e.wrapS=t.wrapS),t.wrapT!==void 0&&(e.wrapT=t.wrapT),t.wrapR!==void 0&&(e.wrapR=t.wrapR),t.magFilter!==void 0&&(e.magFilter=t.magFilter),t.minFilter!==void 0&&(e.minFilter=t.minFilter),t.format!==void 0&&(e.format=t.format),t.type!==void 0&&(e.type=t.type),t.anisotropy!==void 0&&(e.anisotropy=t.anisotropy),t.colorSpace!==void 0&&(e.colorSpace=t.colorSpace),t.flipY!==void 0&&(e.flipY=t.flipY),t.generateMipmaps!==void 0&&(e.generateMipmaps=t.generateMipmaps),t.mipmapsAutoUpdate!==void 0&&(e.mipmapsAutoUpdate=t.mipmapsAutoUpdate),t.internalFormat!==void 0&&(e.internalFormat=t.internalFormat);for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(e)}get texture(){return this.textures[0]}set texture(t){this.textures[0]=t}set depthTexture(t){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),t!==null&&t.renderTarget===null&&(t.renderTarget=this),this._depthTexture=t}get depthTexture(){return this._depthTexture}setSize(t,e,n=1){if(this.width!==t||this.height!==e||this.depth!==n){this.width=t,this.height=e,this.depth=n;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=t,this.textures[s].image.height=e,this.textures[s].image.depth=n,this.textures[s].isData3DTexture!==!0&&(this.textures[s].isArrayTexture=this.textures[s].image.depth>1);this.dispose()}this.viewport.set(0,0,t,e),this.scissor.set(0,0,t,e)}clone(){return new this.constructor().copy(this)}copy(t){this.width=t.width,this.height=t.height,this.depth=t.depth,this.scissor.copy(t.scissor),this.scissorTest=t.scissorTest,this.viewport.copy(t.viewport),this.textures.length=0;for(let e=0,n=t.textures.length;e<n;e++){this.textures[e]=t.textures[e].clone(),this.textures[e].isRenderTargetTexture=!0,this.textures[e].renderTarget=this;let s=Object.assign({},t.textures[e].image);this.textures[e].source=new gs(s)}if(this.depthBuffer=t.depthBuffer,this.stencilBuffer=t.stencilBuffer,this.resolveColorBuffer=t.resolveColorBuffer,this.resolveDepthBuffer=t.resolveDepthBuffer,this.resolveStencilBuffer=t.resolveStencilBuffer,this.storeMultisampledColorBuffer=t.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=t.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=t.storeMultisampledStencilBuffer,t.depthTexture!==null)if(t.depthTexture.renderTarget===t){let e=t.depthTexture.clone();e.renderTarget=null,this.depthTexture=e}else this.depthTexture=t.depthTexture;else this.depthTexture=null;return this.samples=t.samples,this.multiview=t.multiview,this.useArrayDepthTexture=t.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},gn=class extends Do{constructor(t=1,e=1,n={}){super(t,e,n),this.isWebGLRenderTarget=!0}},tr=class extends on{constructor(t=null,e=1,n=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:t,width:e,height:n,depth:s},this.magFilter=He,this.minFilter=He,this.wrapR=Vn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(t){return super.copy(t),this.wrapR=t.wrapR,this}addLayerUpdate(t){this.layerUpdates.add(t)}clearLayerUpdates(){this.layerUpdates.clear()}};var No=class extends on{constructor(t=null,e=1,n=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:t,width:e,height:n,depth:s},this.magFilter=He,this.minFilter=He,this.wrapR=Vn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(t){return super.copy(t),this.wrapR=t.wrapR,this}};var me=class i{static{this.prototype.isMatrix4=!0}constructor(t,e,n,s,r,o,a,l,c,u,h,d,f,m,v,g){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],t!==void 0&&this.set(t,e,n,s,r,o,a,l,c,u,h,d,f,m,v,g)}set(t,e,n,s,r,o,a,l,c,u,h,d,f,m,v,g){let p=this.elements;return p[0]=t,p[4]=e,p[8]=n,p[12]=s,p[1]=r,p[5]=o,p[9]=a,p[13]=l,p[2]=c,p[6]=u,p[10]=h,p[14]=d,p[3]=f,p[7]=m,p[11]=v,p[15]=g,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new i().fromArray(this.elements)}copy(t){let e=this.elements,n=t.elements;return e[0]=n[0],e[1]=n[1],e[2]=n[2],e[3]=n[3],e[4]=n[4],e[5]=n[5],e[6]=n[6],e[7]=n[7],e[8]=n[8],e[9]=n[9],e[10]=n[10],e[11]=n[11],e[12]=n[12],e[13]=n[13],e[14]=n[14],e[15]=n[15],this}copyPosition(t){let e=this.elements,n=t.elements;return e[12]=n[12],e[13]=n[13],e[14]=n[14],this}setFromMatrix3(t){let e=t.elements;return this.set(e[0],e[3],e[6],0,e[1],e[4],e[7],0,e[2],e[5],e[8],0,0,0,0,1),this}extractBasis(t,e,n){return this.determinantAffine()===0?(t.set(1,0,0),e.set(0,1,0),n.set(0,0,1),this):(t.setFromMatrixColumn(this,0),e.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(t,e,n){return this.set(t.x,e.x,n.x,0,t.y,e.y,n.y,0,t.z,e.z,n.z,0,0,0,0,1),this}extractRotation(t){if(t.determinantAffine()===0)return this.identity();let e=this.elements,n=t.elements,s=1/Qi.setFromMatrixColumn(t,0).length(),r=1/Qi.setFromMatrixColumn(t,1).length(),o=1/Qi.setFromMatrixColumn(t,2).length();return e[0]=n[0]*s,e[1]=n[1]*s,e[2]=n[2]*s,e[3]=0,e[4]=n[4]*r,e[5]=n[5]*r,e[6]=n[6]*r,e[7]=0,e[8]=n[8]*o,e[9]=n[9]*o,e[10]=n[10]*o,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromEuler(t){let e=this.elements,n=t.x,s=t.y,r=t.z,o=Math.cos(n),a=Math.sin(n),l=Math.cos(s),c=Math.sin(s),u=Math.cos(r),h=Math.sin(r);if(t.order==="XYZ"){let d=o*u,f=o*h,m=a*u,v=a*h;e[0]=l*u,e[4]=-l*h,e[8]=c,e[1]=f+m*c,e[5]=d-v*c,e[9]=-a*l,e[2]=v-d*c,e[6]=m+f*c,e[10]=o*l}else if(t.order==="YXZ"){let d=l*u,f=l*h,m=c*u,v=c*h;e[0]=d+v*a,e[4]=m*a-f,e[8]=o*c,e[1]=o*h,e[5]=o*u,e[9]=-a,e[2]=f*a-m,e[6]=v+d*a,e[10]=o*l}else if(t.order==="ZXY"){let d=l*u,f=l*h,m=c*u,v=c*h;e[0]=d-v*a,e[4]=-o*h,e[8]=m+f*a,e[1]=f+m*a,e[5]=o*u,e[9]=v-d*a,e[2]=-o*c,e[6]=a,e[10]=o*l}else if(t.order==="ZYX"){let d=o*u,f=o*h,m=a*u,v=a*h;e[0]=l*u,e[4]=m*c-f,e[8]=d*c+v,e[1]=l*h,e[5]=v*c+d,e[9]=f*c-m,e[2]=-c,e[6]=a*l,e[10]=o*l}else if(t.order==="YZX"){let d=o*l,f=o*c,m=a*l,v=a*c;e[0]=l*u,e[4]=v-d*h,e[8]=m*h+f,e[1]=h,e[5]=o*u,e[9]=-a*u,e[2]=-c*u,e[6]=f*h+m,e[10]=d-v*h}else if(t.order==="XZY"){let d=o*l,f=o*c,m=a*l,v=a*c;e[0]=l*u,e[4]=-h,e[8]=c*u,e[1]=d*h+v,e[5]=o*u,e[9]=f*h-m,e[2]=m*h-f,e[6]=a*u,e[10]=v*h+d}return e[3]=0,e[7]=0,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromQuaternion(t){return this.compose(nf,t,sf)}lookAt(t,e,n){let s=this.elements;return fn.subVectors(t,e),fn.lengthSq()===0&&(fn.z=1),fn.normalize(),vi.crossVectors(n,fn),vi.lengthSq()===0&&(Math.abs(n.z)===1?fn.x+=1e-4:fn.z+=1e-4,fn.normalize(),vi.crossVectors(n,fn)),vi.normalize(),$r.crossVectors(fn,vi),s[0]=vi.x,s[4]=$r.x,s[8]=fn.x,s[1]=vi.y,s[5]=$r.y,s[9]=fn.y,s[2]=vi.z,s[6]=$r.z,s[10]=fn.z,this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let n=t.elements,s=e.elements,r=this.elements,o=n[0],a=n[4],l=n[8],c=n[12],u=n[1],h=n[5],d=n[9],f=n[13],m=n[2],v=n[6],g=n[10],p=n[14],y=n[3],M=n[7],_=n[11],A=n[15],b=s[0],x=s[4],S=s[8],E=s[12],R=s[1],C=s[5],P=s[9],G=s[13],L=s[2],N=s[6],I=s[10],O=s[14],W=s[3],B=s[7],z=s[11],H=s[15];return r[0]=o*b+a*R+l*L+c*W,r[4]=o*x+a*C+l*N+c*B,r[8]=o*S+a*P+l*I+c*z,r[12]=o*E+a*G+l*O+c*H,r[1]=u*b+h*R+d*L+f*W,r[5]=u*x+h*C+d*N+f*B,r[9]=u*S+h*P+d*I+f*z,r[13]=u*E+h*G+d*O+f*H,r[2]=m*b+v*R+g*L+p*W,r[6]=m*x+v*C+g*N+p*B,r[10]=m*S+v*P+g*I+p*z,r[14]=m*E+v*G+g*O+p*H,r[3]=y*b+M*R+_*L+A*W,r[7]=y*x+M*C+_*N+A*B,r[11]=y*S+M*P+_*I+A*z,r[15]=y*E+M*G+_*O+A*H,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[4]*=t,e[8]*=t,e[12]*=t,e[1]*=t,e[5]*=t,e[9]*=t,e[13]*=t,e[2]*=t,e[6]*=t,e[10]*=t,e[14]*=t,e[3]*=t,e[7]*=t,e[11]*=t,e[15]*=t,this}determinant(){let t=this.elements,e=t[0],n=t[4],s=t[8],r=t[12],o=t[1],a=t[5],l=t[9],c=t[13],u=t[2],h=t[6],d=t[10],f=t[14],m=t[3],v=t[7],g=t[11],p=t[15],y=l*f-c*d,M=a*f-c*h,_=a*d-l*h,A=o*f-c*u,b=o*d-l*u,x=o*h-a*u;return e*(v*y-g*M+p*_)-n*(m*y-g*A+p*b)+s*(m*M-v*A+p*x)-r*(m*_-v*b+g*x)}determinantAffine(){let t=this.elements,e=t[0],n=t[4],s=t[8],r=t[1],o=t[5],a=t[9],l=t[2],c=t[6],u=t[10];return e*(o*u-a*c)-n*(r*u-a*l)+s*(r*c-o*l)}transpose(){let t=this.elements,e;return e=t[1],t[1]=t[4],t[4]=e,e=t[2],t[2]=t[8],t[8]=e,e=t[6],t[6]=t[9],t[9]=e,e=t[3],t[3]=t[12],t[12]=e,e=t[7],t[7]=t[13],t[13]=e,e=t[11],t[11]=t[14],t[14]=e,this}setPosition(t,e,n){let s=this.elements;return t.isVector3?(s[12]=t.x,s[13]=t.y,s[14]=t.z):(s[12]=t,s[13]=e,s[14]=n),this}invert(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],u=t[8],h=t[9],d=t[10],f=t[11],m=t[12],v=t[13],g=t[14],p=t[15],y=e*a-n*o,M=e*l-s*o,_=e*c-r*o,A=n*l-s*a,b=n*c-r*a,x=s*c-r*l,S=u*v-h*m,E=u*g-d*m,R=u*p-f*m,C=h*g-d*v,P=h*p-f*v,G=d*p-f*g,L=y*G-M*P+_*C+A*R-b*E+x*S;if(L===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let N=1/L;return t[0]=(a*G-l*P+c*C)*N,t[1]=(s*P-n*G-r*C)*N,t[2]=(v*x-g*b+p*A)*N,t[3]=(d*b-h*x-f*A)*N,t[4]=(l*R-o*G-c*E)*N,t[5]=(e*G-s*R+r*E)*N,t[6]=(g*_-m*x-p*M)*N,t[7]=(u*x-d*_+f*M)*N,t[8]=(o*P-a*R+c*S)*N,t[9]=(n*R-e*P-r*S)*N,t[10]=(m*b-v*_+p*y)*N,t[11]=(h*_-u*b-f*y)*N,t[12]=(a*E-o*C-l*S)*N,t[13]=(e*C-n*E+s*S)*N,t[14]=(v*M-m*A-g*y)*N,t[15]=(u*A-h*M+d*y)*N,this}scale(t){let e=this.elements,n=t.x,s=t.y,r=t.z;return e[0]*=n,e[4]*=s,e[8]*=r,e[1]*=n,e[5]*=s,e[9]*=r,e[2]*=n,e[6]*=s,e[10]*=r,e[3]*=n,e[7]*=s,e[11]*=r,this}getMaxScaleOnAxis(){let t=this.elements,e=t[0]*t[0]+t[1]*t[1]+t[2]*t[2],n=t[4]*t[4]+t[5]*t[5]+t[6]*t[6],s=t[8]*t[8]+t[9]*t[9]+t[10]*t[10];return Math.sqrt(Math.max(e,n,s))}makeTranslation(t,e,n){return t.isVector3?this.set(1,0,0,t.x,0,1,0,t.y,0,0,1,t.z,0,0,0,1):this.set(1,0,0,t,0,1,0,e,0,0,1,n,0,0,0,1),this}makeRotationX(t){let e=Math.cos(t),n=Math.sin(t);return this.set(1,0,0,0,0,e,-n,0,0,n,e,0,0,0,0,1),this}makeRotationY(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,0,n,0,0,1,0,0,-n,0,e,0,0,0,0,1),this}makeRotationZ(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,-n,0,0,n,e,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(t,e){let n=Math.cos(e),s=Math.sin(e),r=1-n,o=t.x,a=t.y,l=t.z,c=r*o,u=r*a;return this.set(c*o+n,c*a-s*l,c*l+s*a,0,c*a+s*l,u*a+n,u*l-s*o,0,c*l-s*a,u*l+s*o,r*l*l+n,0,0,0,0,1),this}makeScale(t,e,n){return this.set(t,0,0,0,0,e,0,0,0,0,n,0,0,0,0,1),this}makeShear(t,e,n,s,r,o){return this.set(1,n,r,0,t,1,o,0,e,s,1,0,0,0,0,1),this}compose(t,e,n){let s=this.elements,r=e._x,o=e._y,a=e._z,l=e._w,c=r+r,u=o+o,h=a+a,d=r*c,f=r*u,m=r*h,v=o*u,g=o*h,p=a*h,y=l*c,M=l*u,_=l*h,A=n.x,b=n.y,x=n.z;return s[0]=(1-(v+p))*A,s[1]=(f+_)*A,s[2]=(m-M)*A,s[3]=0,s[4]=(f-_)*b,s[5]=(1-(d+p))*b,s[6]=(g+y)*b,s[7]=0,s[8]=(m+M)*x,s[9]=(g-y)*x,s[10]=(1-(d+v))*x,s[11]=0,s[12]=t.x,s[13]=t.y,s[14]=t.z,s[15]=1,this}decompose(t,e,n){let s=this.elements;t.x=s[12],t.y=s[13],t.z=s[14];let r=this.determinantAffine();if(r===0)return n.set(1,1,1),e.identity(),this;let o=Qi.set(s[0],s[1],s[2]).length(),a=Qi.set(s[4],s[5],s[6]).length(),l=Qi.set(s[8],s[9],s[10]).length();r<0&&(o=-o),En.copy(this);let c=1/o,u=1/a,h=1/l;return En.elements[0]*=c,En.elements[1]*=c,En.elements[2]*=c,En.elements[4]*=u,En.elements[5]*=u,En.elements[6]*=u,En.elements[8]*=h,En.elements[9]*=h,En.elements[10]*=h,e.setFromRotationMatrix(En),n.x=o,n.y=a,n.z=l,this}makePerspective(t,e,n,s,r,o,a=Mn,l=!1){let c=this.elements,u=2*r/(e-t),h=2*r/(n-s),d=(e+t)/(e-t),f=(n+s)/(n-s),m,v;if(l)m=r/(o-r),v=o*r/(o-r);else if(a===Mn)m=-(o+r)/(o-r),v=-2*o*r/(o-r);else if(a===fs)m=-o/(o-r),v=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return c[0]=u,c[4]=0,c[8]=d,c[12]=0,c[1]=0,c[5]=h,c[9]=f,c[13]=0,c[2]=0,c[6]=0,c[10]=m,c[14]=v,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(t,e,n,s,r,o,a=Mn,l=!1){let c=this.elements,u=2/(e-t),h=2/(n-s),d=-(e+t)/(e-t),f=-(n+s)/(n-s),m,v;if(l)m=1/(o-r),v=o/(o-r);else if(a===Mn)m=-2/(o-r),v=-(o+r)/(o-r);else if(a===fs)m=-1/(o-r),v=-r/(o-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return c[0]=u,c[4]=0,c[8]=0,c[12]=d,c[1]=0,c[5]=h,c[9]=0,c[13]=f,c[2]=0,c[6]=0,c[10]=m,c[14]=v,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(t){let e=this.elements,n=t.elements;for(let s=0;s<16;s++)if(e[s]!==n[s])return!1;return!0}fromArray(t,e=0){for(let n=0;n<16;n++)this.elements[n]=t[n+e];return this}toArray(t=[],e=0){let n=this.elements;return t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2],t[e+3]=n[3],t[e+4]=n[4],t[e+5]=n[5],t[e+6]=n[6],t[e+7]=n[7],t[e+8]=n[8],t[e+9]=n[9],t[e+10]=n[10],t[e+11]=n[11],t[e+12]=n[12],t[e+13]=n[13],t[e+14]=n[14],t[e+15]=n[15],t}},Qi=new F,En=new me,nf=new F(0,0,0),sf=new F(1,1,1),vi=new F,$r=new F,fn=new F,au=new me,lu=new Ue,oi=class i{constructor(t=0,e=0,n=0,s=i.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=e,this._z=n,this._order=s}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get order(){return this._order}set order(t){this._order=t,this._onChangeCallback()}set(t,e,n,s=this._order){return this._x=t,this._y=e,this._z=n,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(t){return this._x=t._x,this._y=t._y,this._z=t._z,this._order=t._order,this._onChangeCallback(),this}setFromRotationMatrix(t,e=this._order,n=!0){let s=t.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],u=s[9],h=s[2],d=s[6],f=s[10];switch(e){case"XYZ":this._y=Math.asin(le(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-u,f),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(d,c),this._z=0);break;case"YXZ":this._x=Math.asin(-le(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(a,f),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-h,r),this._z=0);break;case"ZXY":this._x=Math.asin(le(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-h,f),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-le(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(d,f),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(le(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-u,c),this._y=Math.atan2(-h,r)):(this._x=0,this._y=Math.atan2(a,f));break;case"XZY":this._z=Math.asin(-le(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(d,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-u,f),this._y=0);break;default:Jt("Euler: .setFromRotationMatrix() encountered an unknown order: "+e)}return this._order=e,n===!0&&this._onChangeCallback(),this}setFromQuaternion(t,e,n){return au.makeRotationFromQuaternion(t),this.setFromRotationMatrix(au,e,n)}setFromVector3(t,e=this._order){return this.set(t.x,t.y,t.z,e)}reorder(t){return lu.setFromEuler(this),this.setFromQuaternion(lu,t)}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._order===this._order}fromArray(t){return this._x=t[0],this._y=t[1],this._z=t[2],t[3]!==void 0&&(this._order=t[3]),this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._order,t}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};oi.DEFAULT_ORDER="XYZ";var er=class{constructor(){this.mask=1}set(t){this.mask=(1<<t|0)>>>0}enable(t){this.mask|=1<<t|0}enableAll(){this.mask=-1}toggle(t){this.mask^=1<<t|0}disable(t){this.mask&=~(1<<t|0)}disableAll(){this.mask=0}test(t){return(this.mask&t.mask)!==0}isEnabled(t){return(this.mask&(1<<t|0))!==0}},rf=0,cu=new F,ji=new Ue,jn=new me,Zr=new F,Bs=new F,of=new F,af=new Ue,uu=new F(1,0,0),hu=new F(0,1,0),du=new F(0,0,1),fu={type:"added"},lf={type:"removed"},ts={type:"childadded",child:null},xl={type:"childremoved",child:null},We=class i extends Hn{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:rf++}),this.uuid=Cs(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=i.DEFAULT_UP.clone();let t=new F,e=new oi,n=new Ue,s=new F(1,1,1);function r(){n.setFromEuler(e,!1)}function o(){e.setFromQuaternion(n,void 0,!1)}e._onChange(r),n._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:e},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new me},normalMatrix:{value:new ee}}),this.matrix=new me,this.matrixWorld=new me,this.matrixAutoUpdate=i.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=i.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new er,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(t){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(t),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(t){return this.quaternion.premultiply(t),this}setRotationFromAxisAngle(t,e){this.quaternion.setFromAxisAngle(t,e)}setRotationFromEuler(t){this.quaternion.setFromEuler(t,!0)}setRotationFromMatrix(t){this.quaternion.setFromRotationMatrix(t)}setRotationFromQuaternion(t){this.quaternion.copy(t)}rotateOnAxis(t,e){return ji.setFromAxisAngle(t,e),this.quaternion.multiply(ji),this}rotateOnWorldAxis(t,e){return ji.setFromAxisAngle(t,e),this.quaternion.premultiply(ji),this}rotateX(t){return this.rotateOnAxis(uu,t)}rotateY(t){return this.rotateOnAxis(hu,t)}rotateZ(t){return this.rotateOnAxis(du,t)}translateOnAxis(t,e){return cu.copy(t).applyQuaternion(this.quaternion),this.position.add(cu.multiplyScalar(e)),this}translateX(t){return this.translateOnAxis(uu,t)}translateY(t){return this.translateOnAxis(hu,t)}translateZ(t){return this.translateOnAxis(du,t)}localToWorld(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(this.matrixWorld)}worldToLocal(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(jn.copy(this.matrixWorld).invert())}lookAt(t,e,n){t.isVector3?Zr.copy(t):Zr.set(t,e,n);let s=this.parent;this.updateWorldMatrix(!0,!1),Bs.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?jn.lookAt(Bs,Zr,this.up):jn.lookAt(Zr,Bs,this.up),this.quaternion.setFromRotationMatrix(jn),s&&(jn.extractRotation(s.matrixWorld),ji.setFromRotationMatrix(jn),this.quaternion.premultiply(ji.invert()))}add(t){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}return t===this?(te("Object3D.add: object can't be added as a child of itself.",t),this):(t&&t.isObject3D?(t.removeFromParent(),t.parent=this,this.children.push(t),t.dispatchEvent(fu),ts.child=t,this.dispatchEvent(ts),ts.child=null):te("Object3D.add: object not an instance of THREE.Object3D.",t),this)}remove(t){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}let e=this.children.indexOf(t);return e!==-1&&(t.parent=null,this.children.splice(e,1),t.dispatchEvent(lf),xl.child=t,this.dispatchEvent(xl),xl.child=null),this}removeFromParent(){let t=this.parent;return t!==null&&t.remove(this),this}clear(){return this.remove(...this.children)}attach(t){return this.updateWorldMatrix(!0,!1),jn.copy(this.matrixWorld).invert(),t.parent!==null&&(t.parent.updateWorldMatrix(!0,!1),jn.multiply(t.parent.matrixWorld)),t.applyMatrix4(jn),t.removeFromParent(),t.parent=this,this.children.push(t),t.updateWorldMatrix(!1,!0),t.dispatchEvent(fu),ts.child=t,this.dispatchEvent(ts),ts.child=null,this}getObjectById(t){return this.getObjectByProperty("id",t)}getObjectByName(t){return this.getObjectByProperty("name",t)}getObjectByProperty(t,e){if(this[t]===e)return this;for(let n=0,s=this.children.length;n<s;n++){let o=this.children[n].getObjectByProperty(t,e);if(o!==void 0)return o}}getObjectsByProperty(t,e,n=[]){this[t]===e&&n.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(t,e,n);return n}getWorldPosition(t){return this.updateWorldMatrix(!0,!1),t.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Bs,t,of),t}getWorldScale(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Bs,af,t),t}getWorldDirection(t){this.updateWorldMatrix(!0,!1);let e=this.matrixWorld.elements;return t.set(e[8],e[9],e[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(t){t(this);let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].traverse(t)}traverseVisible(t){if(this.visible===!1)return;t(this);let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].traverseVisible(t)}traverseAncestors(t){let e=this.parent;e!==null&&(t(e),e.traverseAncestors(t))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let t=this.pivot;if(t!==null){let e=t.x,n=t.y,s=t.z,r=this.matrix.elements;r[12]+=e-r[0]*e-r[4]*n-r[8]*s,r[13]+=n-r[1]*e-r[5]*n-r[9]*s,r[14]+=s-r[2]*e-r[6]*n-r[10]*s}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(t){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||t)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,t=!0);let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].updateMatrixWorld(t)}updateWorldMatrix(t,e,n=!1){let s=this.parent;if(t===!0&&s!==null&&s.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),e===!0){let r=this.children;for(let o=0,a=r.length;o<a;o++)r[o].updateWorldMatrix(!1,!0,n)}}toJSON(t){let e=t===void 0||typeof t=="string",n={};e&&(t={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,s.name=this.name,s.castShadow=this.castShadow,s.receiveShadow=this.receiveShadow,s.visible=this.visible,s.frustumCulled=this.frustumCulled,s.renderOrder=this.renderOrder,s.static=this.static,s.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.pivot!==null&&(s.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(s.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(s.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(a=>({...a,boundingBox:a.boundingBox?a.boundingBox.toJSON():void 0,boundingSphere:a.boundingSphere?a.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(a=>({...a})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(t),s.indirectTexture=this._indirectTexture.toJSON(t),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(t)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(t)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(t).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(t).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(t.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,u=l.length;c<u;c++){let h=l[c];r(t.shapes,h)}else r(t.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(t.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(t.materials,this.material[l]));s.material=a}else s.material=r(t.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(t).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(t.animations,l))}}if(e){let a=o(t.geometries),l=o(t.materials),c=o(t.textures),u=o(t.images),h=o(t.shapes),d=o(t.skeletons),f=o(t.animations),m=o(t.nodes);a.length>0&&(n.geometries=a),l.length>0&&(n.materials=l),c.length>0&&(n.textures=c),u.length>0&&(n.images=u),h.length>0&&(n.shapes=h),d.length>0&&(n.skeletons=d),f.length>0&&(n.animations=f),m.length>0&&(n.nodes=m)}return n.object=s,n;function o(a){let l=[];for(let c in a){let u=a[c];delete u.metadata,l.push(u)}return l}}clone(t){return new this.constructor().copy(this,t)}copy(t,e=!0){if(this.name=t.name,this.up.copy(t.up),this.position.copy(t.position),this.rotation.order=t.rotation.order,this.quaternion.copy(t.quaternion),this.scale.copy(t.scale),this.pivot=t.pivot!==null?t.pivot.clone():null,this.matrix.copy(t.matrix),this.matrixWorld.copy(t.matrixWorld),this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrixWorldAutoUpdate=t.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=t.matrixWorldNeedsUpdate,this.layers.mask=t.layers.mask,this.visible=t.visible,this.castShadow=t.castShadow,this.receiveShadow=t.receiveShadow,this.frustumCulled=t.frustumCulled,this.renderOrder=t.renderOrder,this.static=t.static,this.animations=t.animations.slice(),this.userData=JSON.parse(JSON.stringify(t.userData)),e===!0)for(let n=0;n<t.children.length;n++){let s=t.children[n];this.add(s.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}};We.DEFAULT_UP=new F(0,1,0);We.DEFAULT_MATRIX_AUTO_UPDATE=!0;We.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var Gn=class extends We{constructor(){super(),this.isGroup=!0,this.type="Group"}},cf={type:"move"},xs=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Gn,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Gn,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new F,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new F),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Gn,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new F,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new F,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(t){return this._targetRay!==null&&this._targetRay.dispatchEvent(t),this._grip!==null&&this._grip.dispatchEvent(t),this._hand!==null&&this._hand.dispatchEvent(t),this}connect(t){if(t&&t.hand){let e=this._hand;if(e)for(let n of t.hand.values())this._getHandJoint(e,n)}return this.dispatchEvent({type:"connected",data:t}),this}disconnect(t){return this.dispatchEvent({type:"disconnected",data:t}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(t,e,n){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(t&&e.session.visibilityState!=="visible-blurred"){if(c&&t.hand){o=!0;for(let v of t.hand.values()){let g=e.getJointPose(v,n),p=this._getHandJoint(c,v);g!==null&&(p.matrix.fromArray(g.transform.matrix),p.matrix.decompose(p.position,p.quaternion,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=g.radius),p.visible=g!==null}let u=c.joints["index-finger-tip"],h=c.joints["thumb-tip"],d=u.position.distanceTo(h.position),f=.02,m=.005;c.inputState.pinching&&d>f+m?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:t.handedness,target:this})):!c.inputState.pinching&&d<=f-m&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:t.handedness,target:this}))}else l!==null&&t.gripSpace&&(r=e.getPose(t.gripSpace,n),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.quaternion,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1,l.eventsEnabled&&l.dispatchEvent({type:"gripUpdated",data:t,target:this})));a!==null&&(s=e.getPose(t.targetRaySpace,n),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.quaternion,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(cf)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(t,e){if(t.joints[e.jointName]===void 0){let n=new Gn;n.matrixAutoUpdate=!1,n.visible=!1,t.joints[e.jointName]=n,t.add(n)}return t.joints[e.jointName]}},Sh={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},_i={h:0,s:0,l:0},Jr={h:0,s:0,l:0};function vl(i,t,e){return e<0&&(e+=1),e>1&&(e-=1),e<1/6?i+(t-i)*6*e:e<1/2?t:e<2/3?i+(t-i)*6*(2/3-e):i}var yt=class{constructor(t,e,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(t,e,n)}set(t,e,n){if(e===void 0&&n===void 0){let s=t;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(t,e,n);return this}setScalar(t){return this.r=t,this.g=t,this.b=t,this}setHex(t,e=mn){return t=Math.floor(t),this.r=(t>>16&255)/255,this.g=(t>>8&255)/255,this.b=(t&255)/255,he.colorSpaceToWorking(this,e),this}setRGB(t,e,n,s=he.workingColorSpace){return this.r=t,this.g=e,this.b=n,he.colorSpaceToWorking(this,s),this}setHSL(t,e,n,s=he.workingColorSpace){if(t=gc(t,1),e=le(e,0,1),n=le(n,0,1),e===0)this.r=this.g=this.b=n;else{let r=n<=.5?n*(1+e):n+e-n*e,o=2*n-r;this.r=vl(o,r,t+1/3),this.g=vl(o,r,t),this.b=vl(o,r,t-1/3)}return he.colorSpaceToWorking(this,s),this}setStyle(t,e=mn){function n(r){r!==void 0&&parseFloat(r)<1&&Jt("Color: Alpha component of "+t+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(t)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(a))return n(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,e);if(r=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(a))return n(r[4]),this.setRGB(Math.min(100,parseFloat(r[1]))/100,Math.min(100,parseFloat(r[2]))/100,Math.min(100,parseFloat(r[3]))/100,e);break;case"hsl":case"hsla":if(r=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(a))return n(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,e);break;default:Jt("Color: Unknown color model "+t)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(t)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,e);if(o===6)return this.setHex(parseInt(r,16),e);Jt("Color: Invalid hex color "+t)}else if(t&&t.length>0)return this.setColorName(t,e);return this}setColorName(t,e=mn){let n=Sh[t.toLowerCase()];return n!==void 0?this.setHex(n,e):Jt("Color: Unknown color "+t),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(t){return this.r=t.r,this.g=t.g,this.b=t.b,this}copySRGBToLinear(t){return this.r=si(t.r),this.g=si(t.g),this.b=si(t.b),this}copyLinearToSRGB(t){return this.r=hs(t.r),this.g=hs(t.g),this.b=hs(t.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(t=mn){return he.workingToColorSpace(Ze.copy(this),t),Math.round(le(Ze.r*255,0,255))*65536+Math.round(le(Ze.g*255,0,255))*256+Math.round(le(Ze.b*255,0,255))}getHexString(t=mn){return("000000"+this.getHex(t).toString(16)).slice(-6)}getHSL(t,e=he.workingColorSpace){he.workingToColorSpace(Ze.copy(this),e);let n=Ze.r,s=Ze.g,r=Ze.b,o=Math.max(n,s,r),a=Math.min(n,s,r),l,c,u=(a+o)/2;if(a===o)l=0,c=0;else{let h=o-a;switch(c=u<=.5?h/(o+a):h/(2-o-a),o){case n:l=(s-r)/h+(s<r?6:0);break;case s:l=(r-n)/h+2;break;case r:l=(n-s)/h+4;break}l/=6}return t.h=l,t.s=c,t.l=u,t}getRGB(t,e=he.workingColorSpace){return he.workingToColorSpace(Ze.copy(this),e),t.r=Ze.r,t.g=Ze.g,t.b=Ze.b,t}getStyle(t=mn){he.workingToColorSpace(Ze.copy(this),t);let e=Ze.r,n=Ze.g,s=Ze.b;return t!==mn?`color(${t} ${e.toFixed(3)} ${n.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(e*255)},${Math.round(n*255)},${Math.round(s*255)})`}offsetHSL(t,e,n){return this.getHSL(_i),this.setHSL(_i.h+t,_i.s+e,_i.l+n)}add(t){return this.r+=t.r,this.g+=t.g,this.b+=t.b,this}addColors(t,e){return this.r=t.r+e.r,this.g=t.g+e.g,this.b=t.b+e.b,this}addScalar(t){return this.r+=t,this.g+=t,this.b+=t,this}sub(t){return this.r=Math.max(0,this.r-t.r),this.g=Math.max(0,this.g-t.g),this.b=Math.max(0,this.b-t.b),this}multiply(t){return this.r*=t.r,this.g*=t.g,this.b*=t.b,this}multiplyScalar(t){return this.r*=t,this.g*=t,this.b*=t,this}lerp(t,e){return this.r+=(t.r-this.r)*e,this.g+=(t.g-this.g)*e,this.b+=(t.b-this.b)*e,this}lerpColors(t,e,n){return this.r=t.r+(e.r-t.r)*n,this.g=t.g+(e.g-t.g)*n,this.b=t.b+(e.b-t.b)*n,this}lerpHSL(t,e){this.getHSL(_i),t.getHSL(Jr);let n=qs(_i.h,Jr.h,e),s=qs(_i.s,Jr.s,e),r=qs(_i.l,Jr.l,e);return this.setHSL(n,s,r),this}setFromVector3(t){return this.r=t.x,this.g=t.y,this.b=t.z,this}applyMatrix3(t){let e=this.r,n=this.g,s=this.b,r=t.elements;return this.r=r[0]*e+r[3]*n+r[6]*s,this.g=r[1]*e+r[4]*n+r[7]*s,this.b=r[2]*e+r[5]*n+r[8]*s,this}equals(t){return t.r===this.r&&t.g===this.g&&t.b===this.b}fromArray(t,e=0){return this.r=t[e],this.g=t[e+1],this.b=t[e+2],this}toArray(t=[],e=0){return t[e]=this.r,t[e+1]=this.g,t[e+2]=this.b,t}fromBufferAttribute(t,e){return this.r=t.getX(e),this.g=t.getY(e),this.b=t.getZ(e),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Ze=new yt;yt.NAMES=Sh;var nr=class i{constructor(t,e=25e-5){this.isFogExp2=!0,this.name="",this.color=new yt(t),this.density=e}clone(){return new i(this.color,this.density)}toJSON(){return{type:"FogExp2",name:this.name,color:this.color.getHex(),density:this.density}}};var ir=class extends We{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new oi,this.environmentIntensity=1,this.environmentRotation=new oi,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(t,e){return super.copy(t,e),this.background=t.background!==null?t.background.clone():null,this.environment=t.environment!==null?t.environment.clone():null,this.fog=t.fog!==null?t.fog.clone():null,this.backgroundBlurriness=t.backgroundBlurriness,this.backgroundIntensity=t.backgroundIntensity,this.backgroundRotation.copy(t.backgroundRotation),this.environmentIntensity=t.environmentIntensity,this.environmentRotation.copy(t.environmentRotation),this.overrideMaterial=t.overrideMaterial!==null?t.overrideMaterial.clone():null,this.matrixAutoUpdate=t.matrixAutoUpdate,this}toJSON(t){let e=super.toJSON(t);return this.fog!==null&&(e.object.fog=this.fog.toJSON()),e.object.backgroundBlurriness=this.backgroundBlurriness,e.object.backgroundIntensity=this.backgroundIntensity,e.object.backgroundRotation=this.backgroundRotation.toArray(),e.object.environmentIntensity=this.environmentIntensity,e.object.environmentRotation=this.environmentRotation.toArray(),e}},Cn=new F,ti=new F,_l=new F,ei=new F,es=new F,ns=new F,pu=new F,yl=new F,Ml=new F,Sl=new F,bl=new Ce,Al=new Ce,wl=new Ce,bi=class i{constructor(t=new F,e=new F,n=new F){this.a=t,this.b=e,this.c=n}static getNormal(t,e,n,s){s.subVectors(n,e),Cn.subVectors(t,e),s.cross(Cn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(t,e,n,s,r){Cn.subVectors(s,e),ti.subVectors(n,e),_l.subVectors(t,e);let o=Cn.dot(Cn),a=Cn.dot(ti),l=Cn.dot(_l),c=ti.dot(ti),u=ti.dot(_l),h=o*c-a*a;if(h===0)return r.set(0,0,0),null;let d=1/h,f=(c*l-a*u)*d,m=(o*u-a*l)*d;return r.set(1-f-m,m,f)}static containsPoint(t,e,n,s){return this.getBarycoord(t,e,n,s,ei)===null?!1:ei.x>=0&&ei.y>=0&&ei.x+ei.y<=1}static getInterpolation(t,e,n,s,r,o,a,l){return this.getBarycoord(t,e,n,s,ei)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,ei.x),l.addScaledVector(o,ei.y),l.addScaledVector(a,ei.z),l)}static getInterpolatedAttribute(t,e,n,s,r,o){return bl.setScalar(0),Al.setScalar(0),wl.setScalar(0),bl.fromBufferAttribute(t,e),Al.fromBufferAttribute(t,n),wl.fromBufferAttribute(t,s),o.setScalar(0),o.addScaledVector(bl,r.x),o.addScaledVector(Al,r.y),o.addScaledVector(wl,r.z),o}static isFrontFacing(t,e,n,s){return Cn.subVectors(n,e),ti.subVectors(t,e),Cn.cross(ti).dot(s)<0}set(t,e,n){return this.a.copy(t),this.b.copy(e),this.c.copy(n),this}setFromPointsAndIndices(t,e,n,s){return this.a.copy(t[e]),this.b.copy(t[n]),this.c.copy(t[s]),this}setFromAttributeAndIndices(t,e,n,s){return this.a.fromBufferAttribute(t,e),this.b.fromBufferAttribute(t,n),this.c.fromBufferAttribute(t,s),this}clone(){return new this.constructor().copy(this)}copy(t){return this.a.copy(t.a),this.b.copy(t.b),this.c.copy(t.c),this}getArea(){return Cn.subVectors(this.c,this.b),ti.subVectors(this.a,this.b),Cn.cross(ti).length()*.5}getMidpoint(t){return t.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(t){return i.getNormal(this.a,this.b,this.c,t)}getPlane(t){return t.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,e){return i.getBarycoord(t,this.a,this.b,this.c,e)}getInterpolation(t,e,n,s,r){return i.getInterpolation(t,this.a,this.b,this.c,e,n,s,r)}containsPoint(t){return i.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return i.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(t){return t.intersectsTriangle(this)}closestPointToPoint(t,e){let n=this.a,s=this.b,r=this.c,o,a;es.subVectors(s,n),ns.subVectors(r,n),yl.subVectors(t,n);let l=es.dot(yl),c=ns.dot(yl);if(l<=0&&c<=0)return e.copy(n);Ml.subVectors(t,s);let u=es.dot(Ml),h=ns.dot(Ml);if(u>=0&&h<=u)return e.copy(s);let d=l*h-u*c;if(d<=0&&l>=0&&u<=0&&l-u>0)return o=l/(l-u),e.copy(n).addScaledVector(es,o);Sl.subVectors(t,r);let f=es.dot(Sl),m=ns.dot(Sl);if(m>=0&&f<=m)return e.copy(r);let v=f*c-l*m;if(v<=0&&c>=0&&m<=0)return a=c/(c-m),e.copy(n).addScaledVector(ns,a);let g=u*m-f*h;if(g<=0&&h-u>=0&&f-m>=0)return pu.subVectors(r,s),a=(h-u)/(h-u+(f-m)),e.copy(s).addScaledVector(pu,a);let p=1/(g+v+d);return o=v*p,a=d*p,e.copy(n).addScaledVector(es,o).addScaledVector(ns,a)}equals(t){return t.a.equals(this.a)&&t.b.equals(this.b)&&t.c.equals(this.c)}},Wn=class{constructor(t=new F(1/0,1/0,1/0),e=new F(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=t,this.max=e}set(t,e){return this.min.copy(t),this.max.copy(e),this}setFromArray(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e+=3)this.expandByPoint(In.fromArray(t,e));return this}setFromBufferAttribute(t){this.makeEmpty();for(let e=0,n=t.count;e<n;e++)this.expandByPoint(In.fromBufferAttribute(t,e));return this}setFromPoints(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e++)this.expandByPoint(t[e]);return this}setFromCenterAndSize(t,e){let n=In.copy(e).multiplyScalar(.5);return this.min.copy(t).sub(n),this.max.copy(t).add(n),this}setFromObject(t,e=!1){return this.makeEmpty(),this.expandByObject(t,e)}clone(){return new this.constructor().copy(this)}copy(t){return this.min.copy(t.min),this.max.copy(t.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(t){return this.isEmpty()?t.set(0,0,0):t.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(t){return this.isEmpty()?t.set(0,0,0):t.subVectors(this.max,this.min)}expandByPoint(t){return this.min.min(t),this.max.max(t),this}expandByVector(t){return this.min.sub(t),this.max.add(t),this}expandByScalar(t){return this.min.addScalar(-t),this.max.addScalar(t),this}expandByObject(t,e=!1){t.updateWorldMatrix(!1,!1);let n=t.geometry;if(n!==void 0){let r=n.getAttribute("position");if(e===!0&&r!==void 0&&t.isInstancedMesh!==!0&&t.isBatchedMesh!==!0)for(let o=0,a=r.count;o<a;o++)t.isMesh===!0?t.getVertexPosition(o,In):In.fromBufferAttribute(r,o),In.applyMatrix4(t.matrixWorld),this.expandByPoint(In);else t.boundingBox!==void 0?(t.boundingBox===null&&t.computeBoundingBox(),Qr.copy(t.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),Qr.copy(n.boundingBox)),Qr.applyMatrix4(t.matrixWorld),this.union(Qr)}let s=t.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],e);return this}containsPoint(t){return t.x>=this.min.x&&t.x<=this.max.x&&t.y>=this.min.y&&t.y<=this.max.y&&t.z>=this.min.z&&t.z<=this.max.z}containsBox(t){return this.min.x<=t.min.x&&t.max.x<=this.max.x&&this.min.y<=t.min.y&&t.max.y<=this.max.y&&this.min.z<=t.min.z&&t.max.z<=this.max.z}getParameter(t,e){return e.set((t.x-this.min.x)/(this.max.x-this.min.x),(t.y-this.min.y)/(this.max.y-this.min.y),(t.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(t){return t.max.x>=this.min.x&&t.min.x<=this.max.x&&t.max.y>=this.min.y&&t.min.y<=this.max.y&&t.max.z>=this.min.z&&t.min.z<=this.max.z}intersectsSphere(t){return this.clampPoint(t.center,In),In.distanceToSquared(t.center)<=t.radius*t.radius}intersectsPlane(t){let e,n;return t.normal.x>0?(e=t.normal.x*this.min.x,n=t.normal.x*this.max.x):(e=t.normal.x*this.max.x,n=t.normal.x*this.min.x),t.normal.y>0?(e+=t.normal.y*this.min.y,n+=t.normal.y*this.max.y):(e+=t.normal.y*this.max.y,n+=t.normal.y*this.min.y),t.normal.z>0?(e+=t.normal.z*this.min.z,n+=t.normal.z*this.max.z):(e+=t.normal.z*this.max.z,n+=t.normal.z*this.min.z),e<=-t.constant&&n>=-t.constant}intersectsTriangle(t){if(this.isEmpty())return!1;this.getCenter(ks),jr.subVectors(this.max,ks),is.subVectors(t.a,ks),ss.subVectors(t.b,ks),rs.subVectors(t.c,ks),yi.subVectors(ss,is),Mi.subVectors(rs,ss),Oi.subVectors(is,rs);let e=[0,-yi.z,yi.y,0,-Mi.z,Mi.y,0,-Oi.z,Oi.y,yi.z,0,-yi.x,Mi.z,0,-Mi.x,Oi.z,0,-Oi.x,-yi.y,yi.x,0,-Mi.y,Mi.x,0,-Oi.y,Oi.x,0];return!Tl(e,is,ss,rs,jr)||(e=[1,0,0,0,1,0,0,0,1],!Tl(e,is,ss,rs,jr))?!1:(to.crossVectors(yi,Mi),e=[to.x,to.y,to.z],Tl(e,is,ss,rs,jr))}clampPoint(t,e){return e.copy(t).clamp(this.min,this.max)}distanceToPoint(t){return this.clampPoint(t,In).distanceTo(t)}getBoundingSphere(t){return this.isEmpty()?t.makeEmpty():(this.getCenter(t.center),t.radius=this.getSize(In).length()*.5),t}intersect(t){return this.min.max(t.min),this.max.min(t.max),this.isEmpty()&&this.makeEmpty(),this}union(t){return this.min.min(t.min),this.max.max(t.max),this}applyMatrix4(t){return this.isEmpty()?this:(ni[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(t),ni[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(t),ni[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(t),ni[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(t),ni[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(t),ni[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(t),ni[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(t),ni[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(t),this.setFromPoints(ni),this)}translate(t){return this.min.add(t),this.max.add(t),this}equals(t){return t.min.equals(this.min)&&t.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(t){return this.min.fromArray(t.min),this.max.fromArray(t.max),this}},ni=[new F,new F,new F,new F,new F,new F,new F,new F],In=new F,Qr=new Wn,is=new F,ss=new F,rs=new F,yi=new F,Mi=new F,Oi=new F,ks=new F,jr=new F,to=new F,Bi=new F;function Tl(i,t,e,n,s){for(let r=0,o=i.length-3;r<=o;r+=3){Bi.fromArray(i,r);let a=s.x*Math.abs(Bi.x)+s.y*Math.abs(Bi.y)+s.z*Math.abs(Bi.z),l=t.dot(Bi),c=e.dot(Bi),u=n.dot(Bi);if(Math.max(-Math.max(l,c,u),Math.min(l,c,u))>a)return!1}return!0}var Ne=new F,eo=new Yt,uf=0,re=class extends Hn{constructor(t,e,n=!1){if(super(),Array.isArray(t))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:uf++}),this.name="",this.array=t,this.itemSize=e,this.count=t!==void 0?t.length/e:0,this.normalized=n,this.usage=mh,this.updateRanges=[],this.gpuType=An,this.version=0,this._normalizationScale=t!==void 0?vc(t):void 0}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.name=t.name,this.array=new t.array.constructor(t.array),this.itemSize=t.itemSize,this.count=t.count,this.normalized=t.normalized,this.usage=t.usage,this.gpuType=t.gpuType,this._normalizationScale=t._normalizationScale,this}copyAt(t,e,n){t*=this.itemSize,n*=e.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[t+s]=e.array[n+s];return this}copyArray(t){return this.array.set(t),this}applyMatrix3(t){if(this.itemSize===2)for(let e=0,n=this.count;e<n;e++)eo.fromBufferAttribute(this,e),eo.applyMatrix3(t),this.setXY(e,eo.x,eo.y);else if(this.itemSize===3)for(let e=0,n=this.count;e<n;e++)Ne.fromBufferAttribute(this,e),Ne.applyMatrix3(t),this.setXYZ(e,Ne.x,Ne.y,Ne.z);return this}applyMatrix4(t){for(let e=0,n=this.count;e<n;e++)Ne.fromBufferAttribute(this,e),Ne.applyMatrix4(t),this.setXYZ(e,Ne.x,Ne.y,Ne.z);return this}applyNormalMatrix(t){for(let e=0,n=this.count;e<n;e++)Ne.fromBufferAttribute(this,e),Ne.applyNormalMatrix(t),this.setXYZ(e,Ne.x,Ne.y,Ne.z);return this}transformDirection(t){for(let e=0,n=this.count;e<n;e++)Ne.fromBufferAttribute(this,e),Ne.transformDirection(t),this.setXYZ(e,Ne.x,Ne.y,Ne.z);return this}set(t,e=0){return this.array.set(t,e),this}getComponent(t,e){let n=this.array[t*this.itemSize+e];return this.normalized&&(n=this._denormalize(n)),n}setComponent(t,e,n){return this.normalized&&(n=this._normalize(n)),this.array[t*this.itemSize+e]=n,this}getX(t){let e=this.array[t*this.itemSize];return this.normalized&&(e=this._denormalize(e)),e}setX(t,e){return this.normalized&&(e=this._normalize(e)),this.array[t*this.itemSize]=e,this}getY(t){let e=this.array[t*this.itemSize+1];return this.normalized&&(e=this._denormalize(e)),e}setY(t,e){return this.normalized&&(e=this._normalize(e)),this.array[t*this.itemSize+1]=e,this}getZ(t){let e=this.array[t*this.itemSize+2];return this.normalized&&(e=this._denormalize(e)),e}setZ(t,e){return this.normalized&&(e=this._normalize(e)),this.array[t*this.itemSize+2]=e,this}getW(t){let e=this.array[t*this.itemSize+3];return this.normalized&&(e=this._denormalize(e)),e}setW(t,e){return this.normalized&&(e=this._normalize(e)),this.array[t*this.itemSize+3]=e,this}setXY(t,e,n){return t*=this.itemSize,this.normalized&&(e=this._normalize(e),n=this._normalize(n)),this.array[t+0]=e,this.array[t+1]=n,this}setXYZ(t,e,n,s){return t*=this.itemSize,this.normalized&&(e=this._normalize(e),n=this._normalize(n),s=this._normalize(s)),this.array[t+0]=e,this.array[t+1]=n,this.array[t+2]=s,this}setXYZW(t,e,n,s,r){return t*=this.itemSize,this.normalized&&(e=this._normalize(e),n=this._normalize(n),s=this._normalize(s),r=this._normalize(r)),this.array[t+0]=e,this.array[t+1]=n,this.array[t+2]=s,this.array[t+3]=r,this}onUpload(t){return this.onUploadCallback=t,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let t={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return t.name=this.name,t.usage=this.usage,t.gpuType=this.gpuType,t}dispose(){this.dispatchEvent({type:"dispose"})}_denormalize(t){let e=this._normalizationScale;return e!==void 0?Math.max(t/e,-1):yh(t,this.array)}_normalize(t){let e=this._normalizationScale;return e!==void 0?Math.round(t*e):Mh(t,this.array)}};var sr=class extends re{constructor(t,e,n){super(new Uint16Array(t),e,n)}};var rr=class extends re{constructor(t,e,n){super(new Uint32Array(t),e,n)}};var ge=class extends re{constructor(t,e,n){super(new Float32Array(t),e,n)}},hf=new Wn,zs=new F,El=new F,Xn=class{constructor(t=new F,e=-1){this.isSphere=!0,this.center=t,this.radius=e}set(t,e){return this.center.copy(t),this.radius=e,this}setFromPoints(t,e){let n=this.center;e!==void 0?n.copy(e):hf.setFromPoints(t).getCenter(n);let s=0;for(let r=0,o=t.length;r<o;r++)s=Math.max(s,n.distanceToSquared(t[r]));return this.radius=Math.sqrt(s),this}copy(t){return this.center.copy(t.center),this.radius=t.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(t){return t.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(t){return t.distanceTo(this.center)-this.radius}intersectsSphere(t){let e=this.radius+t.radius;return t.center.distanceToSquared(this.center)<=e*e}intersectsBox(t){return t.intersectsSphere(this)}intersectsPlane(t){return Math.abs(t.distanceToPoint(this.center))<=this.radius}clampPoint(t,e){let n=this.center.distanceToSquared(t);return e.copy(t),n>this.radius*this.radius&&(e.sub(this.center).normalize(),e.multiplyScalar(this.radius).add(this.center)),e}getBoundingBox(t){return this.isEmpty()?(t.makeEmpty(),t):(t.set(this.center,this.center),t.expandByScalar(this.radius),t)}applyMatrix4(t){return this.center.applyMatrix4(t),this.radius=this.radius*t.getMaxScaleOnAxis(),this}translate(t){return this.center.add(t),this}expandByPoint(t){if(this.isEmpty())return this.center.copy(t),this.radius=0,this;zs.subVectors(t,this.center);let e=zs.lengthSq();if(e>this.radius*this.radius){let n=Math.sqrt(e),s=(n-this.radius)*.5;this.center.addScaledVector(zs,s/n),this.radius+=s}return this}union(t){return t.isEmpty()?this:this.isEmpty()?(this.copy(t),this):(this.center.equals(t.center)===!0?this.radius=Math.max(this.radius,t.radius):(El.subVectors(t.center,this.center).setLength(t.radius),this.expandByPoint(zs.copy(t.center).add(El)),this.expandByPoint(zs.copy(t.center).sub(El))),this)}equals(t){return t.center.equals(this.center)&&t.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(t){return this.radius=t.radius,this.center.fromArray(t.center),this}},df=0,yn=new me,Cl=new We,os=new F,pn=new Wn,Vs=new Wn,Ge=new F,ye=class i extends Hn{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:df++}),this.uuid=Cs(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(t){return Array.isArray(t)?this.index=new(Fd(t)?rr:sr)(t,1):this.index=t,this}setIndirect(t,e=0){return this.indirect=t,this.indirectOffset=e,this}getIndirect(){return this.indirect}getAttribute(t){return this.attributes[t]}setAttribute(t,e){return this.attributes[t]=e,this}deleteAttribute(t){return delete this.attributes[t],this}hasAttribute(t){return this.attributes[t]!==void 0}addGroup(t,e,n=0){this.groups.push({start:t,count:e,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(t,e){this.drawRange.start=t,this.drawRange.count=e}applyMatrix4(t){let e=this.attributes.position;e!==void 0&&(e.applyMatrix4(t),e.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let r=new ee().getNormalMatrix(t);n.applyNormalMatrix(r),n.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(t),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(t){return yn.makeRotationFromQuaternion(t),this.applyMatrix4(yn),this}rotateX(t){return yn.makeRotationX(t),this.applyMatrix4(yn),this}rotateY(t){return yn.makeRotationY(t),this.applyMatrix4(yn),this}rotateZ(t){return yn.makeRotationZ(t),this.applyMatrix4(yn),this}translate(t,e,n){return yn.makeTranslation(t,e,n),this.applyMatrix4(yn),this}scale(t,e,n){return yn.makeScale(t,e,n),this.applyMatrix4(yn),this}lookAt(t){return Cl.lookAt(t),Cl.updateMatrix(),this.applyMatrix4(Cl.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(os).negate(),this.translate(os.x,os.y,os.z),this}setFromPoints(t){let e=this.getAttribute("position");if(e===void 0){let n=[];for(let s=0,r=t.length;s<r;s++){let o=t[s];n.push(o.x,o.y,o.z||0)}this.setAttribute("position",new ge(n,3))}else{let n=Math.min(t.length,e.count);for(let s=0;s<n;s++){let r=t[s];e.setXYZ(s,r.x,r.y,r.z||0)}t.length>e.count&&Jt("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),e.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Wn);let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){te("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new F(-1/0,-1/0,-1/0),new F(1/0,1/0,1/0));return}if(t!==void 0){if(this.boundingBox.setFromBufferAttribute(t),e)for(let n=0,s=e.length;n<s;n++){let r=e[n];pn.setFromBufferAttribute(r),this.morphTargetsRelative?(Ge.addVectors(this.boundingBox.min,pn.min),this.boundingBox.expandByPoint(Ge),Ge.addVectors(this.boundingBox.max,pn.max),this.boundingBox.expandByPoint(Ge)):(this.boundingBox.expandByPoint(pn.min),this.boundingBox.expandByPoint(pn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&te('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Xn);let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){te("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new F,1/0);return}if(t){let n=this.boundingSphere.center;if(pn.setFromBufferAttribute(t),e)for(let r=0,o=e.length;r<o;r++){let a=e[r];Vs.setFromBufferAttribute(a),this.morphTargetsRelative?(Ge.addVectors(pn.min,Vs.min),pn.expandByPoint(Ge),Ge.addVectors(pn.max,Vs.max),pn.expandByPoint(Ge)):(pn.expandByPoint(Vs.min),pn.expandByPoint(Vs.max))}pn.getCenter(n);let s=0;for(let r=0,o=t.count;r<o;r++)Ge.fromBufferAttribute(t,r),s=Math.max(s,n.distanceToSquared(Ge));if(e)for(let r=0,o=e.length;r<o;r++){let a=e[r],l=this.morphTargetsRelative;for(let c=0,u=a.count;c<u;c++)Ge.fromBufferAttribute(a,c),l&&(os.fromBufferAttribute(t,c),Ge.add(os)),s=Math.max(s,n.distanceToSquared(Ge))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&te('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let t=this.index,e=this.attributes;if(t===null||e.position===void 0||e.normal===void 0||e.uv===void 0){te("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let n=e.position,s=e.normal,r=e.uv,o=this.getAttribute("tangent");(o===void 0||o.count!==n.count)&&(o=new re(new Float32Array(4*n.count),4),this.setAttribute("tangent",o));let a=[],l=[],c=new Uint8Array(n.count);for(let E=0;E<n.count;E++)a[E]=new F,l[E]=new F;let u=new F,h=new F,d=new F,f=new Yt,m=new Yt,v=new Yt,g=new F,p=new F;function y(E,R,C){c[E]=c[R]=c[C]=1,u.fromBufferAttribute(n,E),h.fromBufferAttribute(n,R),d.fromBufferAttribute(n,C),f.fromBufferAttribute(r,E),m.fromBufferAttribute(r,R),v.fromBufferAttribute(r,C),h.sub(u),d.sub(u),m.sub(f),v.sub(f);let P=1/(m.x*v.y-v.x*m.y);isFinite(P)&&(g.copy(h).multiplyScalar(v.y).addScaledVector(d,-m.y).multiplyScalar(P),p.copy(d).multiplyScalar(m.x).addScaledVector(h,-v.x).multiplyScalar(P),a[E].add(g),a[R].add(g),a[C].add(g),l[E].add(p),l[R].add(p),l[C].add(p))}let M=this.groups;M.length===0&&(M=[{start:0,count:t.count}]);for(let E=0,R=M.length;E<R;++E){let C=M[E],P=C.start,G=C.count;for(let L=P,N=P+G;L<N;L+=3)y(t.getX(L+0),t.getX(L+1),t.getX(L+2))}let _=new F,A=new F,b=new F,x=new F;function S(E){b.fromBufferAttribute(s,E),x.copy(b);let R=a[E];_.copy(R),_.sub(b.multiplyScalar(b.dot(R))).normalize(),A.crossVectors(x,R);let P=A.dot(l[E])<0?-1:1;o.setXYZW(E,_.x,_.y,_.z,P)}for(let E=0,R=n.count;E<R;++E)c[E]&&S(E);this._transformed=!0}computeVertexNormals(){let t=this.index,e=this.getAttribute("position");if(e!==void 0){let n=this.getAttribute("normal");if(n===void 0||n.count!==e.count)n=new re(new Float32Array(e.count*3),3),this.setAttribute("normal",n);else for(let d=0,f=n.count;d<f;d++)n.setXYZ(d,0,0,0);let s=new F,r=new F,o=new F,a=new F,l=new F,c=new F,u=new F,h=new F;if(t)for(let d=0,f=t.count;d<f;d+=3){let m=t.getX(d+0),v=t.getX(d+1),g=t.getX(d+2);s.fromBufferAttribute(e,m),r.fromBufferAttribute(e,v),o.fromBufferAttribute(e,g),u.subVectors(o,r),h.subVectors(s,r),u.cross(h),a.fromBufferAttribute(n,m),l.fromBufferAttribute(n,v),c.fromBufferAttribute(n,g),a.add(u),l.add(u),c.add(u),n.setXYZ(m,a.x,a.y,a.z),n.setXYZ(v,l.x,l.y,l.z),n.setXYZ(g,c.x,c.y,c.z)}else for(let d=0,f=e.count;d<f;d+=3)s.fromBufferAttribute(e,d+0),r.fromBufferAttribute(e,d+1),o.fromBufferAttribute(e,d+2),u.subVectors(o,r),h.subVectors(s,r),u.cross(h),n.setXYZ(d+0,u.x,u.y,u.z),n.setXYZ(d+1,u.x,u.y,u.z),n.setXYZ(d+2,u.x,u.y,u.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let t=this.attributes.normal;for(let e=0,n=t.count;e<n;e++)Ge.fromBufferAttribute(t,e),Ge.normalize(),t.setXYZ(e,Ge.x,Ge.y,Ge.z)}toNonIndexed(){function t(a,l){let c=a.array,u=a.itemSize,h=a.normalized,d=new c.constructor(l.length*u),f=0,m=0;for(let v=0,g=l.length;v<g;v++){a.isInterleavedBufferAttribute?f=l[v]*a.data.stride+a.offset:f=l[v]*u;for(let p=0;p<u;p++)d[m++]=c[f++]}return new re(d,u,h)}if(this.index===null)return Jt("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let e=new i,n=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=t(l,n);e.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let u=0,h=c.length;u<h;u++){let d=c[u],f=t(d,n);l.push(f)}e.morphAttributes[a]=l}e.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];e.addGroup(c.start,c.count,c.materialIndex)}return e}toJSON(){let t={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(t.uuid=this.uuid,t.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,t.name=this.name,Object.keys(this.userData).length>0&&(t.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(t[c]=l[c]);return t}t.data={attributes:{}};let e=this.index;e!==null&&(t.data.index={type:e.array.constructor.name,array:Array.prototype.slice.call(e.array)});let n=this.attributes;for(let l in n){let c=n[l];t.data.attributes[l]=c.toJSON(t.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],u=[];for(let h=0,d=c.length;h<d;h++){let f=c[h];u.push(f.toJSON(t.data))}u.length>0&&(s[l]=u,r=!0)}r&&(t.data.morphAttributes=s,t.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(t.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(t.data.boundingSphere=a.toJSON()),t}clone(){return new this.constructor().copy(this)}copy(t){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let e={};this.name=t.name;let n=t.index;n!==null&&this.setIndex(n.clone());let s=t.attributes;for(let c in s){let u=s[c];this.setAttribute(c,u.clone(e))}let r=t.morphAttributes;for(let c in r){let u=[],h=r[c];for(let d=0,f=h.length;d<f;d++)u.push(h[d].clone(e));this.morphAttributes[c]=u}this.morphTargetsRelative=t.morphTargetsRelative;let o=t.groups;for(let c=0,u=o.length;c<u;c++){let h=o[c];this.addGroup(h.start,h.count,h.materialIndex)}let a=t.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=t.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=t.drawRange.start,this.drawRange.count=t.drawRange.count,this.userData=t.userData,this._transformed=t._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}};var Il=new F,ff=new F,pf=new ee,Rn=class{constructor(t=new F(1,0,0),e=0){this.isPlane=!0,this.normal=t,this.constant=e}set(t,e){return this.normal.copy(t),this.constant=e,this}setComponents(t,e,n,s){return this.normal.set(t,e,n),this.constant=s,this}setFromNormalAndCoplanarPoint(t,e){return this.normal.copy(t),this.constant=-e.dot(this.normal),this}setFromCoplanarPoints(t,e,n){let s=Il.subVectors(n,e).cross(ff.subVectors(t,e)).normalize();return this.setFromNormalAndCoplanarPoint(s,t),this}copy(t){return this.normal.copy(t.normal),this.constant=t.constant,this}normalize(){let t=1/this.normal.length();return this.normal.multiplyScalar(t),this.constant*=t,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(t){return this.normal.dot(t)+this.constant}distanceToSphere(t){return this.distanceToPoint(t.center)-t.radius}projectPoint(t,e){return e.copy(t).addScaledVector(this.normal,-this.distanceToPoint(t))}intersectLine(t,e,n=!0){let s=t.delta(Il),r=this.normal.dot(s);if(r===0)return this.distanceToPoint(t.start)===0?e.copy(t.start):null;let o=-(t.start.dot(this.normal)+this.constant)/r;return n===!0&&(o<0||o>1)?null:e.copy(t.start).addScaledVector(s,o)}intersectsLine(t){let e=this.distanceToPoint(t.start),n=this.distanceToPoint(t.end);return e<0&&n>0||n<0&&e>0}intersectsBox(t){return t.intersectsPlane(this)}intersectsSphere(t){return t.intersectsPlane(this)}coplanarPoint(t){return t.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(t,e){let n=e||pf.getNormalMatrix(t),s=this.coplanarPoint(Il).applyMatrix4(t),r=this.normal.applyMatrix3(n).normalize();return this.constant=-s.dot(r),this}translate(t){return this.constant-=t.dot(this.normal),this}equals(t){return t.normal.equals(this.normal)&&t.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(t){return this.normal.fromArray(t.normal),this.constant=t.constant,this}},mf=0,Yn=class extends Hn{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:mf++}),this.uuid=Cs(),this.name="",this.type="Material",this.blending=qn,this.side=Ii,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Kl,this.blendDst=$l,this.blendEquation=Wi,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new yt(0,0,0),this.blendAlpha=0,this.depthFunc=ds,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=ch,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=So,this.stencilZFail=So,this.stencilZPass=So,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(t){this._alphaTest>0!=t>0&&this.version++,this._alphaTest=t}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(t){if(t!==void 0)for(let e in t){let n=t[e];if(n===void 0){Jt(`Material: parameter '${e}' has value of undefined.`);continue}let s=this[e];if(s===void 0){Jt(`Material: '${e}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(n):s&&s.isVector2&&n&&n.isVector2||s&&s.isEuler&&n&&n.isEuler||s&&s.isVector3&&n&&n.isVector3?s.copy(n):this[e]=n}}toJSON(t){let e=t===void 0||typeof t=="string";e&&(t={textures:{},images:{}});let n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(n.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(n.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(t).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(t).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(t).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(t).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(t).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(t).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(n.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(n.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(n.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(t).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(t).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(t).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(t).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(t).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(t).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(t).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(t).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(t).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(t).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(t).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(t).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(t).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(t).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(t).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(t).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(t).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(t).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(t).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(t).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(t).uuid),this.attenuationDistance!==void 0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(n.clippingPlanes=this.clippingPlanes.map(r=>r.toJSON())),this.rotation!==void 0&&(n.rotation=this.rotation),this.depthPacking!==void 0&&(n.depthPacking=this.depthPacking),this.linewidth!==void 0&&(n.linewidth=this.linewidth),this.linecap!==void 0&&(n.linecap=this.linecap),this.linejoin!==void 0&&(n.linejoin=this.linejoin),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.wireframe!==void 0&&(n.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(n.flatShading=this.flatShading),this.fog!==void 0&&(n.fog=this.fog),Object.keys(this.userData).length>0&&(n.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(e){let r=s(t.textures),o=s(t.images);r.length>0&&(n.textures=r),o.length>0&&(n.images=o)}return n}fromJSON(t,e){if(t.uuid!==void 0&&(this.uuid=t.uuid),t.name!==void 0&&(this.name=t.name),t.color!==void 0&&this.color!==void 0&&this.color.setHex(t.color),t.roughness!==void 0&&(this.roughness=t.roughness),t.metalness!==void 0&&(this.metalness=t.metalness),t.sheen!==void 0&&(this.sheen=t.sheen),t.sheenColor!==void 0&&(this.sheenColor=new yt().setHex(t.sheenColor)),t.sheenRoughness!==void 0&&(this.sheenRoughness=t.sheenRoughness),t.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(t.emissive),t.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(t.specular),t.specularIntensity!==void 0&&(this.specularIntensity=t.specularIntensity),t.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(t.specularColor),t.shininess!==void 0&&(this.shininess=t.shininess),t.clearcoat!==void 0&&(this.clearcoat=t.clearcoat),t.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=t.clearcoatRoughness),t.diffuseRoughness!==void 0&&(this.diffuseRoughness=t.diffuseRoughness),t.dispersion!==void 0&&(this.dispersion=t.dispersion),t.retroreflectivity!==void 0&&(this.retroreflectivity=t.retroreflectivity),t.iridescence!==void 0&&(this.iridescence=t.iridescence),t.iridescenceIOR!==void 0&&(this.iridescenceIOR=t.iridescenceIOR),t.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=t.iridescenceThicknessMinimum),t.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=t.iridescenceThicknessMaximum),t.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=t.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=t.iridescenceThicknessRange[1]),t.transmission!==void 0&&(this.transmission=t.transmission),t.thickness!==void 0&&(this.thickness=t.thickness),t.attenuationDistance!==void 0&&(this.attenuationDistance=t.attenuationDistance),t.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(t.attenuationColor),t.anisotropy!==void 0&&(this.anisotropy=t.anisotropy),t.anisotropyRotation!==void 0&&(this.anisotropyRotation=t.anisotropyRotation),t.fog!==void 0&&(this.fog=t.fog),t.flatShading!==void 0&&(this.flatShading=t.flatShading),t.blending!==void 0&&(this.blending=t.blending),t.combine!==void 0&&(this.combine=t.combine),t.side!==void 0&&(this.side=t.side),t.shadowSide!==void 0&&(this.shadowSide=t.shadowSide),t.opacity!==void 0&&(this.opacity=t.opacity),t.transparent!==void 0&&(this.transparent=t.transparent),t.alphaTest!==void 0&&(this.alphaTest=t.alphaTest),t.alphaHash!==void 0&&(this.alphaHash=t.alphaHash),t.depthFunc!==void 0&&(this.depthFunc=t.depthFunc),t.depthTest!==void 0&&(this.depthTest=t.depthTest),t.depthWrite!==void 0&&(this.depthWrite=t.depthWrite),t.colorWrite!==void 0&&(this.colorWrite=t.colorWrite),t.clippingPlanes!==void 0&&(this.clippingPlanes=t.clippingPlanes.map(n=>new Rn().fromJSON(n))),t.clipIntersection!==void 0&&(this.clipIntersection=t.clipIntersection),t.clipShadows!==void 0&&(this.clipShadows=t.clipShadows),t.depthPacking!==void 0&&(this.depthPacking=t.depthPacking),t.blendSrc!==void 0&&(this.blendSrc=t.blendSrc),t.blendDst!==void 0&&(this.blendDst=t.blendDst),t.blendEquation!==void 0&&(this.blendEquation=t.blendEquation),t.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=t.blendSrcAlpha),t.blendDstAlpha!==void 0&&(this.blendDstAlpha=t.blendDstAlpha),t.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=t.blendEquationAlpha),t.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(t.blendColor),t.blendAlpha!==void 0&&(this.blendAlpha=t.blendAlpha),t.stencilWriteMask!==void 0&&(this.stencilWriteMask=t.stencilWriteMask),t.stencilFunc!==void 0&&(this.stencilFunc=t.stencilFunc),t.stencilRef!==void 0&&(this.stencilRef=t.stencilRef),t.stencilFuncMask!==void 0&&(this.stencilFuncMask=t.stencilFuncMask),t.stencilFail!==void 0&&(this.stencilFail=t.stencilFail),t.stencilZFail!==void 0&&(this.stencilZFail=t.stencilZFail),t.stencilZPass!==void 0&&(this.stencilZPass=t.stencilZPass),t.stencilWrite!==void 0&&(this.stencilWrite=t.stencilWrite),t.wireframe!==void 0&&(this.wireframe=t.wireframe),t.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=t.wireframeLinewidth),t.wireframeLinecap!==void 0&&(this.wireframeLinecap=t.wireframeLinecap),t.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=t.wireframeLinejoin),t.rotation!==void 0&&(this.rotation=t.rotation),t.linewidth!==void 0&&(this.linewidth=t.linewidth),t.linecap!==void 0&&(this.linecap=t.linecap),t.linejoin!==void 0&&(this.linejoin=t.linejoin),t.dashSize!==void 0&&(this.dashSize=t.dashSize),t.gapSize!==void 0&&(this.gapSize=t.gapSize),t.scale!==void 0&&(this.scale=t.scale),t.polygonOffset!==void 0&&(this.polygonOffset=t.polygonOffset),t.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=t.polygonOffsetFactor),t.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=t.polygonOffsetUnits),t.dithering!==void 0&&(this.dithering=t.dithering),t.alphaToCoverage!==void 0&&(this.alphaToCoverage=t.alphaToCoverage),t.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=t.premultipliedAlpha),t.forceSinglePass!==void 0&&(this.forceSinglePass=t.forceSinglePass),t.allowOverride!==void 0&&(this.allowOverride=t.allowOverride),t.visible!==void 0&&(this.visible=t.visible),t.toneMapped!==void 0&&(this.toneMapped=t.toneMapped),t.userData!==void 0&&(this.userData=t.userData),t.vertexColors!==void 0&&(typeof t.vertexColors=="number"?this.vertexColors=t.vertexColors>0:this.vertexColors=t.vertexColors),t.size!==void 0&&(this.size=t.size),t.sizeAttenuation!==void 0&&(this.sizeAttenuation=t.sizeAttenuation),t.map!==void 0&&(this.map=e[t.map]||null),t.matcap!==void 0&&(this.matcap=e[t.matcap]||null),t.alphaMap!==void 0&&(this.alphaMap=e[t.alphaMap]||null),t.bumpMap!==void 0&&(this.bumpMap=e[t.bumpMap]||null),t.bumpScale!==void 0&&(this.bumpScale=t.bumpScale),t.normalMap!==void 0&&(this.normalMap=e[t.normalMap]||null),t.normalMapType!==void 0&&(this.normalMapType=t.normalMapType),t.normalScale!==void 0){let n=t.normalScale;Array.isArray(n)===!1&&(n=[n,n]),this.normalScale=new Yt().fromArray(n)}return t.displacementMap!==void 0&&(this.displacementMap=e[t.displacementMap]||null),t.displacementScale!==void 0&&(this.displacementScale=t.displacementScale),t.displacementBias!==void 0&&(this.displacementBias=t.displacementBias),t.roughnessMap!==void 0&&(this.roughnessMap=e[t.roughnessMap]||null),t.metalnessMap!==void 0&&(this.metalnessMap=e[t.metalnessMap]||null),t.emissiveMap!==void 0&&(this.emissiveMap=e[t.emissiveMap]||null),t.emissiveIntensity!==void 0&&(this.emissiveIntensity=t.emissiveIntensity),t.specularMap!==void 0&&(this.specularMap=e[t.specularMap]||null),t.specularIntensityMap!==void 0&&(this.specularIntensityMap=e[t.specularIntensityMap]||null),t.specularColorMap!==void 0&&(this.specularColorMap=e[t.specularColorMap]||null),t.envMap!==void 0&&(this.envMap=e[t.envMap]||null),t.envMapRotation!==void 0&&this.envMapRotation.fromArray(t.envMapRotation),t.envMapIntensity!==void 0&&(this.envMapIntensity=t.envMapIntensity),t.reflectivity!==void 0&&(this.reflectivity=t.reflectivity),t.refractionRatio!==void 0&&(this.refractionRatio=t.refractionRatio),t.lightMap!==void 0&&(this.lightMap=e[t.lightMap]||null),t.lightMapIntensity!==void 0&&(this.lightMapIntensity=t.lightMapIntensity),t.aoMap!==void 0&&(this.aoMap=e[t.aoMap]||null),t.aoMapIntensity!==void 0&&(this.aoMapIntensity=t.aoMapIntensity),t.gradientMap!==void 0&&(this.gradientMap=e[t.gradientMap]||null),t.clearcoatMap!==void 0&&(this.clearcoatMap=e[t.clearcoatMap]||null),t.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=e[t.clearcoatRoughnessMap]||null),t.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=e[t.clearcoatNormalMap]||null),t.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new Yt().fromArray(t.clearcoatNormalScale)),t.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=e[t.diffuseRoughnessMap]||null),t.iridescenceMap!==void 0&&(this.iridescenceMap=e[t.iridescenceMap]||null),t.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=e[t.iridescenceThicknessMap]||null),t.transmissionMap!==void 0&&(this.transmissionMap=e[t.transmissionMap]||null),t.thicknessMap!==void 0&&(this.thicknessMap=e[t.thicknessMap]||null),t.anisotropyMap!==void 0&&(this.anisotropyMap=e[t.anisotropyMap]||null),t.sheenColorMap!==void 0&&(this.sheenColorMap=e[t.sheenColorMap]||null),t.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=e[t.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(t){this.name=t.name,this.blending=t.blending,this.side=t.side,this.vertexColors=t.vertexColors,this.opacity=t.opacity,this.transparent=t.transparent,this.blendSrc=t.blendSrc,this.blendDst=t.blendDst,this.blendEquation=t.blendEquation,this.blendSrcAlpha=t.blendSrcAlpha,this.blendDstAlpha=t.blendDstAlpha,this.blendEquationAlpha=t.blendEquationAlpha,this.blendColor.copy(t.blendColor),this.blendAlpha=t.blendAlpha,this.depthFunc=t.depthFunc,this.depthTest=t.depthTest,this.depthWrite=t.depthWrite,this.stencilWriteMask=t.stencilWriteMask,this.stencilFunc=t.stencilFunc,this.stencilRef=t.stencilRef,this.stencilFuncMask=t.stencilFuncMask,this.stencilFail=t.stencilFail,this.stencilZFail=t.stencilZFail,this.stencilZPass=t.stencilZPass,this.stencilWrite=t.stencilWrite;let e=t.clippingPlanes,n=null;if(e!==null){let s=e.length;n=new Array(s);for(let r=0;r!==s;++r)n[r]=e[r].clone()}return this.clippingPlanes=n,this.clipIntersection=t.clipIntersection,this.clipShadows=t.clipShadows,this.shadowSide=t.shadowSide,this.colorWrite=t.colorWrite,this.precision=t.precision,this.polygonOffset=t.polygonOffset,this.polygonOffsetFactor=t.polygonOffsetFactor,this.polygonOffsetUnits=t.polygonOffsetUnits,this.dithering=t.dithering,this.alphaTest=t.alphaTest,this.alphaHash=t.alphaHash,this.alphaToCoverage=t.alphaToCoverage,this.premultipliedAlpha=t.premultipliedAlpha,this.forceSinglePass=t.forceSinglePass,this.allowOverride=t.allowOverride,this.visible=t.visible,this.toneMapped=t.toneMapped,this.userData=JSON.parse(JSON.stringify(t.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(t){t===!0&&this.version++}};var ii=new F,Rl=new F,no=new F,io=new F,vs=class{constructor(t=new F,e=new F(0,0,-1)){this.origin=t,this.direction=e}set(t,e){return this.origin.copy(t),this.direction.copy(e),this}copy(t){return this.origin.copy(t.origin),this.direction.copy(t.direction),this}at(t,e){return e.copy(this.origin).addScaledVector(this.direction,t)}lookAt(t){return this.direction.copy(t).sub(this.origin).normalize(),this}recast(t){return this.origin.copy(this.at(t,ii)),this}closestPointToPoint(t,e){e.subVectors(t,this.origin);let n=e.dot(this.direction);return n<0?e.copy(this.origin):e.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(t){return Math.sqrt(this.distanceSqToPoint(t))}distanceSqToPoint(t){let e=ii.subVectors(t,this.origin).dot(this.direction);return e<0?this.origin.distanceToSquared(t):(ii.copy(this.origin).addScaledVector(this.direction,e),ii.distanceToSquared(t))}distanceSqToSegment(t,e,n,s){Rl.copy(t).add(e).multiplyScalar(.5),no.copy(e).sub(t).normalize(),io.copy(this.origin).sub(Rl);let r=t.distanceTo(e)*.5,o=-this.direction.dot(no),a=io.dot(this.direction),l=-io.dot(no),c=io.lengthSq(),u=Math.abs(1-o*o),h,d,f,m;if(u>0)if(h=o*l-a,d=o*a-l,m=r*u,h>=0)if(d>=-m)if(d<=m){let v=1/u;h*=v,d*=v,f=h*(h+o*d+2*a)+d*(o*h+d+2*l)+c}else d=r,h=Math.max(0,-(o*d+a)),f=-h*h+d*(d+2*l)+c;else d=-r,h=Math.max(0,-(o*d+a)),f=-h*h+d*(d+2*l)+c;else d<=-m?(h=Math.max(0,-(-o*r+a)),d=h>0?-r:Math.min(Math.max(-r,-l),r),f=-h*h+d*(d+2*l)+c):d<=m?(h=0,d=Math.min(Math.max(-r,-l),r),f=d*(d+2*l)+c):(h=Math.max(0,-(o*r+a)),d=h>0?r:Math.min(Math.max(-r,-l),r),f=-h*h+d*(d+2*l)+c);else d=o>0?-r:r,h=Math.max(0,-(o*d+a)),f=-h*h+d*(d+2*l)+c;return n&&n.copy(this.origin).addScaledVector(this.direction,h),s&&s.copy(Rl).addScaledVector(no,d),f}intersectSphere(t,e){if(t.radius<0)return null;ii.subVectors(t.center,this.origin);let n=ii.dot(this.direction),s=ii.dot(ii)-n*n,r=t.radius*t.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=n-o,l=n+o;return l<0?null:a<0?this.at(l,e):this.at(a,e)}intersectsSphere(t){return t.radius<0?!1:this.distanceSqToPoint(t.center)<=t.radius*t.radius}distanceToPlane(t){let e=t.normal.dot(this.direction);if(e===0)return t.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(t.normal)+t.constant)/e;return n>=0?n:null}intersectPlane(t,e){let n=this.distanceToPlane(t);return n===null?null:this.at(n,e)}intersectsPlane(t){let e=t.distanceToPoint(this.origin);return e===0||t.normal.dot(this.direction)*e<0}intersectBox(t,e){let n,s,r,o,a,l,c=1/this.direction.x,u=1/this.direction.y,h=1/this.direction.z,d=this.origin;return c>=0?(n=(t.min.x-d.x)*c,s=(t.max.x-d.x)*c):(n=(t.max.x-d.x)*c,s=(t.min.x-d.x)*c),u>=0?(r=(t.min.y-d.y)*u,o=(t.max.y-d.y)*u):(r=(t.max.y-d.y)*u,o=(t.min.y-d.y)*u),n>o||r>s||((r>n||isNaN(n))&&(n=r),(o<s||isNaN(s))&&(s=o),h>=0?(a=(t.min.z-d.z)*h,l=(t.max.z-d.z)*h):(a=(t.max.z-d.z)*h,l=(t.min.z-d.z)*h),n>l||a>s)||((a>n||n!==n)&&(n=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(n>=0?n:s,e)}intersectsBox(t){return this.intersectBox(t,ii)!==null}intersectTriangle(t,e,n,s,r){let o=this.origin,a=this.direction,l=a.x,c=a.y,u=a.z,h=t.x-o.x,d=t.y-o.y,f=t.z-o.z,m=e.x-o.x,v=e.y-o.y,g=e.z-o.z,p=n.x-o.x,y=n.y-o.y,M=n.z-o.z,_=Math.abs(l),A=Math.abs(c),b=Math.abs(u),x,S,E,R,C,P,G,L,N,I,O,W;if(_>=A&&_>=b?(E=l,P=h,N=m,W=p,l>=0?(x=c,S=u,R=d,C=f,G=v,L=g,I=y,O=M):(x=u,S=c,R=f,C=d,G=g,L=v,I=M,O=y)):A>=b?(E=c,P=d,N=v,W=y,c>=0?(x=u,S=l,R=f,C=h,G=g,L=m,I=M,O=p):(x=l,S=u,R=h,C=f,G=m,L=g,I=p,O=M)):(E=u,P=f,N=g,W=M,u>=0?(x=l,S=c,R=h,C=d,G=m,L=v,I=p,O=y):(x=c,S=l,R=d,C=h,G=v,L=m,I=y,O=p)),E===0)return null;let B=x/E,z=S/E,H=1/E,J=R-B*P,rt=C-z*P,k=G-B*N,Y=L-z*N,Z=I-B*W,lt=O-z*W,q=Z*Y-lt*k,K=J*lt-rt*Z,tt=k*rt-Y*J;if(s){if(q<0||K<0||tt<0)return null}else if((q<0||K<0||tt<0)&&(q>0||K>0||tt>0))return null;let et=q+K+tt;if(et===0)return null;let ct=H*(q*P+K*N+tt*W);return(et>0?ct<0:ct>0)?null:this.at(ct/et,r)}applyMatrix4(t){return this.origin.applyMatrix4(t),this.direction.transformDirection(t),this}equals(t){return t.origin.equals(this.origin)&&t.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},Ai=class extends Yn{constructor(t){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new yt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new oi,this.combine=Zl,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.specularMap=t.specularMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.combine=t.combine,this.reflectivity=t.reflectivity,this.refractionRatio=t.refractionRatio,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.fog=t.fog,this}},mu=new me,ki=new vs,so=new Xn,gu=new F,ro=new F,oo=new F,ao=new F,Pl=new F,lo=new F,xu=new F,co=new F,Ye=class extends We{constructor(t=new ye,e=new Ai){super(),this.isMesh=!0,this.type="Mesh",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),t.morphTargetInfluences!==void 0?this.morphTargetInfluences=t.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,t.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}updateMorphTargets(){let e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){let s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(t,e){let n=this.geometry,s=n.attributes.position,r=n.morphAttributes.position,o=n.morphTargetsRelative;e.fromBufferAttribute(s,t);let a=this.morphTargetInfluences;if(r&&a){lo.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let u=a[l],h=r[l];u!==0&&(Pl.fromBufferAttribute(h,t),o?lo.addScaledVector(Pl,u):lo.addScaledVector(Pl.sub(e),u))}e.add(lo)}return e}intersectsFrustum(t){return t.intersectsObject(this)}raycast(t,e){let n=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),so.copy(n.boundingSphere),so.applyMatrix4(r),ki.copy(t.ray).recast(t.near),!(so.containsPoint(ki.origin)===!1&&(ki.intersectSphere(so,gu)===null||ki.origin.distanceToSquared(gu)>(t.far-t.near)**2))&&(mu.copy(r).invert(),ki.copy(t.ray).applyMatrix4(mu),!(n.boundingBox!==null&&ki.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(t,e,ki)))}_computeIntersections(t,e,n){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,u=r.attributes.uv1,h=r.attributes.normal,d=r.groups,f=r.drawRange;if(a!==null)if(Array.isArray(o))for(let m=0,v=d.length;m<v;m++){let g=d[m],p=o[g.materialIndex],y=Math.max(g.start,f.start),M=Math.min(a.count,Math.min(g.start+g.count,f.start+f.count));for(let _=y,A=M;_<A;_+=3){let b=a.getX(_),x=a.getX(_+1),S=a.getX(_+2);s=uo(this,p,t,n,c,u,h,b,x,S),s&&(s.faceIndex=Math.floor(_/3),s.face.materialIndex=g.materialIndex,e.push(s))}}else{let m=Math.max(0,f.start),v=Math.min(a.count,f.start+f.count);for(let g=m,p=v;g<p;g+=3){let y=a.getX(g),M=a.getX(g+1),_=a.getX(g+2);s=uo(this,o,t,n,c,u,h,y,M,_),s&&(s.faceIndex=Math.floor(g/3),e.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let m=0,v=d.length;m<v;m++){let g=d[m],p=o[g.materialIndex],y=Math.max(g.start,f.start),M=Math.min(l.count,Math.min(g.start+g.count,f.start+f.count));for(let _=y,A=M;_<A;_+=3){let b=_,x=_+1,S=_+2;s=uo(this,p,t,n,c,u,h,b,x,S),s&&(s.faceIndex=Math.floor(_/3),s.face.materialIndex=g.materialIndex,e.push(s))}}else{let m=Math.max(0,f.start),v=Math.min(l.count,f.start+f.count);for(let g=m,p=v;g<p;g+=3){let y=g,M=g+1,_=g+2;s=uo(this,o,t,n,c,u,h,y,M,_),s&&(s.faceIndex=Math.floor(g/3),e.push(s))}}}};function gf(i,t,e,n,s,r,o,a){let l;if(t.side===sn?l=n.intersectTriangle(o,r,s,!0,a):l=n.intersectTriangle(s,r,o,t.side===Ii,a),l===null)return null;co.copy(a),co.applyMatrix4(i.matrixWorld);let c=e.ray.origin.distanceTo(co);return c<e.near||c>e.far?null:{distance:c,point:co.clone(),object:i}}function uo(i,t,e,n,s,r,o,a,l,c){i.getVertexPosition(a,ro),i.getVertexPosition(l,oo),i.getVertexPosition(c,ao);let u=gf(i,t,e,n,ro,oo,ao,xu);if(u){let h=new F;bi.getBarycoord(xu,ro,oo,ao,h),s&&(u.uv=bi.getInterpolatedAttribute(s,a,l,c,h,new Yt)),r&&(u.uv1=bi.getInterpolatedAttribute(r,a,l,c,h,new Yt)),o&&(u.normal=bi.getInterpolatedAttribute(o,a,l,c,h,new F),u.normal.dot(n.direction)>0&&u.normal.multiplyScalar(-1));let d={a,b:l,c,normal:new F,materialIndex:0};bi.getNormal(ro,oo,ao,d.normal),u.face=d,u.barycoord=h}return u}var or=class extends on{constructor(t=null,e=1,n=1,s,r,o,a,l,c=He,u=He,h,d){super(null,o,a,l,c,u,s,r,h,d),this.isDataTexture=!0,this.image={data:t,width:e,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var ar=class extends re{constructor(t,e,n,s=1){super(t,e,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=s}copy(t){return super.copy(t),this.meshPerAttribute=t.meshPerAttribute,this}toJSON(){let t=super.toJSON();return t.meshPerAttribute=this.meshPerAttribute,t.isInstancedBufferAttribute=!0,t}},as=new me,vu=new me,ho=[],_u=new Wn,xf=new me,Gs=new Ye,Hs=new Xn,xn=class extends Ye{constructor(t,e,n){super(t,e),this.isInstancedMesh=!0,this.instanceMatrix=new ar(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let s=0;s<n;s++)this.setMatrixAt(s,xf)}computeBoundingBox(){let t=this.geometry,e=this.count;this.boundingBox===null&&(this.boundingBox=new Wn),t.boundingBox===null&&t.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<e;n++)this.getMatrixAt(n,as),_u.copy(t.boundingBox).applyMatrix4(as),this.boundingBox.union(_u)}computeBoundingSphere(){let t=this.geometry,e=this.count;this.boundingSphere===null&&(this.boundingSphere=new Xn),t.boundingSphere===null&&t.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<e;n++)this.getMatrixAt(n,as),Hs.copy(t.boundingSphere).applyMatrix4(as),this.boundingSphere.union(Hs)}copy(t,e){return super.copy(t,e),this.instanceMatrix.copy(t.instanceMatrix),this.morphTexture=t.morphTexture!==null?t.morphTexture.clone():null,this.instanceColor=t.instanceColor!==null?t.instanceColor.clone():null,this.count=t.count,this.boundingBox=t.boundingBox!==null?t.boundingBox.clone():null,this.boundingSphere=t.boundingSphere!==null?t.boundingSphere.clone():null,this}getColorAt(t,e){return this.instanceColor===null?e.setRGB(1,1,1):e.fromArray(this.instanceColor.array,t*3)}getMatrixAt(t,e){return e.fromArray(this.instanceMatrix.array,t*16)}getMorphAt(t,e){let n=e.morphTargetInfluences,s=this.morphTexture.source.data.data,r=n.length+1,o=t*r+1;for(let a=0;a<n.length;a++)n[a]=s[o+a]}raycast(t,e){let n=this.matrixWorld,s=this.count;if(Gs.geometry=this.geometry,Gs.material=this.material,Gs.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),Hs.copy(this.boundingSphere),Hs.applyMatrix4(n),t.ray.intersectsSphere(Hs)!==!1))for(let r=0;r<s;r++){this.getMatrixAt(r,as),vu.multiplyMatrices(n,as),Gs.matrixWorld=vu,Gs.raycast(t,ho);for(let o=0,a=ho.length;o<a;o++){let l=ho[o];l.instanceId=r,l.object=this,e.push(l)}ho.length=0}}setColorAt(t,e){return this.instanceColor===null&&(this.instanceColor=new ar(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),e.toArray(this.instanceColor.array,t*3),this}setMatrixAt(t,e){return e.toArray(this.instanceMatrix.array,t*16),this}setMorphAt(t,e){let n=e.morphTargetInfluences,s=n.length+1;this.morphTexture===null&&(this.morphTexture=new or(new Float32Array(s*this.count),s,this.count,ma,An));let r=this.morphTexture.source.data.data,o=0;for(let c=0;c<n.length;c++)o+=n[c];let a=this.geometry.morphTargetsRelative?1:1-o,l=s*t;return r[l]=a,r.set(n,l+1),this}updateMorphTargets(){}dispose(){super.dispose(),this.instanceMatrix.dispose(),this.instanceColor!==null&&this.instanceColor.dispose(),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null)}},zi=new Xn,vf=new Yt(.5,.5),fo=new F,wi=class{constructor(t=new Rn,e=new Rn,n=new Rn,s=new Rn,r=new Rn,o=new Rn){this.planes=[t,e,n,s,r,o]}set(t,e,n,s,r,o){let a=this.planes;return a[0].copy(t),a[1].copy(e),a[2].copy(n),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(t){let e=this.planes;for(let n=0;n<6;n++)e[n].copy(t.planes[n]);return this}setFromProjectionMatrix(t,e=Mn,n=!1){let s=this.planes,r=t.elements,o=r[0],a=r[1],l=r[2],c=r[3],u=r[4],h=r[5],d=r[6],f=r[7],m=r[8],v=r[9],g=r[10],p=r[11],y=r[12],M=r[13],_=r[14],A=r[15];if(s[0].setComponents(c-o,f-u,p-m,A-y).normalize(),s[1].setComponents(c+o,f+u,p+m,A+y).normalize(),s[2].setComponents(c+a,f+h,p+v,A+M).normalize(),s[3].setComponents(c-a,f-h,p-v,A-M).normalize(),n)s[4].setComponents(l,d,g,_).normalize(),s[5].setComponents(c-l,f-d,p-g,A-_).normalize();else if(s[4].setComponents(c-l,f-d,p-g,A-_).normalize(),e===Mn)s[5].setComponents(c+l,f+d,p+g,A+_).normalize();else if(e===fs)s[5].setComponents(l,d,g,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+e);return this}intersectsObject(t){if(t.boundingSphere!==void 0)t.boundingSphere===null&&t.computeBoundingSphere(),zi.copy(t.boundingSphere).applyMatrix4(t.matrixWorld);else{let e=t.geometry;e.boundingSphere===null&&e.computeBoundingSphere(),zi.copy(e.boundingSphere).applyMatrix4(t.matrixWorld)}return this.intersectsSphere(zi)}intersectsSprite(t){zi.center.set(0,0,0);let e=vf.distanceTo(t.center);return zi.radius=.7071067811865476+e,zi.applyMatrix4(t.matrixWorld),this.intersectsSphere(zi)}intersectsSphere(t){let e=this.planes,n=t.center,s=-t.radius;for(let r=0;r<6;r++)if(e[r].distanceToPoint(n)<s)return!1;return!0}intersectsBox(t){let e=this.planes;for(let n=0;n<6;n++){let s=e[n];if(fo.x=s.normal.x>0?t.max.x:t.min.x,fo.y=s.normal.y>0?t.max.y:t.min.y,fo.z=s.normal.z>0?t.max.z:t.min.z,s.distanceToPoint(fo)<0)return!1}return!0}containsPoint(t){let e=this.planes;for(let n=0;n<6;n++)if(e[n].distanceToPoint(t)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},yu=new me,Fo=class i{constructor(){this.coordinateSystem=Mn,this._frustums=[],this._count=0}setFromArrayCamera(t){let e=t.cameras,n=this._frustums;for(let s=0;s<e.length;s++){let r=e[s];yu.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),n[s]===void 0&&(n[s]=new wi),n[s].setFromProjectionMatrix(yu,r.coordinateSystem,r.reversedDepth)}return this._count=e.length,this}getFrustum(t){return this._frustums[t]}intersectsObject(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsObject(t))return!0;return!1}intersectsSprite(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsSprite(t))return!0;return!1}intersectsSphere(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsSphere(t))return!0;return!1}intersectsBox(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsBox(t))return!0;return!1}containsPoint(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].containsPoint(t))return!0;return!1}copy(t){this.coordinateSystem=t.coordinateSystem;let e=this._frustums,n=t._frustums;for(let s=0;s<t._count;s++)e[s]===void 0&&(e[s]=new wi),e[s].copy(n[s]);return this._count=t._count,this}clone(){return new i().copy(this)}};var an=class extends Yn{constructor(t){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new yt(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.linewidth=t.linewidth,this.linecap=t.linecap,this.linejoin=t.linejoin,this.fog=t.fog,this}},Oo=new F,Bo=new F,Mu=new me,Ws=new vs,po=new Xn,Ll=new F,Su=new F,_s=class extends We{constructor(t=new ye,e=new an){super(),this.isLine=!0,this.type="Line",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),t.morphTargetInfluences!==void 0?this.morphTargetInfluences=t.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,t.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}computeLineDistances(){let t=this.geometry;if(t.index===null){let e=t.attributes.position,n=[0];for(let s=1,r=e.count;s<r;s++)Oo.fromBufferAttribute(e,s-1),Bo.fromBufferAttribute(e,s),n[s]=n[s-1],n[s]+=Oo.distanceTo(Bo);t.setAttribute("lineDistance",new ge(n,1))}else Jt("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(t){return t.intersectsObject(this)}raycast(t,e){let n=this.geometry,s=this.matrixWorld,r=t.params.Line.threshold,o=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),po.copy(n.boundingSphere),po.applyMatrix4(s),po.radius+=r,t.ray.intersectsSphere(po)===!1)return;Mu.copy(s).invert(),Ws.copy(t.ray).applyMatrix4(Mu);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=this.isLineSegments?2:1,u=n.index,d=n.attributes.position;if(u!==null){let f=Math.max(0,o.start),m=Math.min(u.count,o.start+o.count);for(let v=f,g=m-1;v<g;v+=c){let p=u.getX(v),y=u.getX(v+1),M=mo(this,t,Ws,l,p,y,v);M&&e.push(M)}if(this.isLineLoop){let v=u.getX(m-1),g=u.getX(f),p=mo(this,t,Ws,l,v,g,m-1);p&&e.push(p)}}else{let f=Math.max(0,o.start),m=Math.min(d.count,o.start+o.count);for(let v=f,g=m-1;v<g;v+=c){let p=mo(this,t,Ws,l,v,v+1,v);p&&e.push(p)}if(this.isLineLoop){let v=mo(this,t,Ws,l,m-1,f,m-1);v&&e.push(v)}}}updateMorphTargets(){let e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){let s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function mo(i,t,e,n,s,r,o){let a=i.geometry.attributes.position;if(Oo.fromBufferAttribute(a,s),Bo.fromBufferAttribute(a,r),e.distanceSqToSegment(Oo,Bo,Ll,Su)>n)return;Ll.applyMatrix4(i.matrixWorld);let c=t.ray.origin.distanceTo(Ll);if(!(c<t.near||c>t.far))return{distance:c,point:Su.clone().applyMatrix4(i.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:i}}var bu=new F,Au=new F,Sn=class extends _s{constructor(t,e){super(t,e),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let t=this.geometry;if(t.index===null){let e=t.attributes.position,n=[];for(let s=0,r=e.count;s<r;s+=2)bu.fromBufferAttribute(e,s),Au.fromBufferAttribute(e,s+1),n[s]=s===0?0:n[s-1],n[s+1]=n[s]+bu.distanceTo(Au);t.setAttribute("lineDistance",new ge(n,1))}else Jt("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var ys=class extends Yn{constructor(t){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new yt(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.size=t.size,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}},wu=new me,Vl=new vs,go=new Xn,xo=new F,lr=class extends We{constructor(t=new ye,e=new ys){super(),this.isPoints=!0,this.type="Points",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),t.morphTargetInfluences!==void 0?this.morphTargetInfluences=t.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,t.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}intersectsFrustum(t){return t.intersectsObject(this)}raycast(t,e){let n=this.geometry,s=this.matrixWorld,r=t.params.Points.threshold,o=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),go.copy(n.boundingSphere),go.applyMatrix4(s),go.radius+=r,t.ray.intersectsSphere(go)===!1)return;wu.copy(s).invert(),Vl.copy(t.ray).applyMatrix4(wu);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=n.index,h=n.attributes.position;if(c!==null){let d=Math.max(0,o.start),f=Math.min(c.count,o.start+o.count);for(let m=d,v=f;m<v;m++){let g=c.getX(m);xo.fromBufferAttribute(h,g),Tu(xo,g,l,s,t,e,this)}}else{let d=Math.max(0,o.start),f=Math.min(h.count,o.start+o.count);for(let m=d,v=f;m<v;m++)xo.fromBufferAttribute(h,m),Tu(xo,m,l,s,t,e,this)}}updateMorphTargets(){let e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){let s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function Tu(i,t,e,n,s,r,o){let a=Vl.distanceSqToPoint(i);if(a<e){let l=new F;Vl.closestPointToPoint(i,l),l.applyMatrix4(n);let c=s.ray.origin.distanceTo(l);if(c<s.near||c>s.far)return;r.push({distance:c,distanceToRay:Math.sqrt(a),point:l,index:t,face:null,faceIndex:null,barycoord:null,object:o})}}var cr=class extends on{constructor(t=[],e=Xi,n,s,r,o,a,l,c,u){super(t,e,n,s,r,o,a,l,c,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(t){this.image=t}};var ai=class extends on{constructor(t,e,n=Un,s,r,o,a=He,l=He,c,u=ri,h=1){if(u!==ri&&u!==ui)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let d={width:t,height:e,depth:h};super(d,s,r,o,a,l,u,n,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(t){return super.copy(t),this.source=new gs(Object.assign({},t.image)),this.compareFunction=t.compareFunction,this}toJSON(t){let e=super.toJSON(t);return e.compareFunction=this.compareFunction,e}},ur=class extends ai{constructor(t,e=Un,n=Xi,s,r,o=He,a=He,l,c=ri){let u={width:t,height:t,depth:1},h=[u,u,u,u,u,u];super(t,t,e,n,s,r,o,a,l,c),this.image=h,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(t){this.image=t}},hr=class extends on{constructor(t=null){super(),this.sourceTexture=t,this.isExternalTexture=!0}copy(t){return super.copy(t),this.sourceTexture=t.sourceTexture,this}},Ms=class i extends ye{constructor(t=1,e=1,n=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:t,height:e,depth:n,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],u=[],h=[],d=0,f=0;m("z","y","x",-1,-1,n,e,t,o,r,0),m("z","y","x",1,-1,n,e,-t,o,r,1),m("x","z","y",1,1,t,n,e,s,o,2),m("x","z","y",1,-1,t,n,-e,s,o,3),m("x","y","z",1,-1,t,e,n,s,r,4),m("x","y","z",-1,-1,t,e,-n,s,r,5),this.setIndex(l),this.setAttribute("position",new ge(c,3)),this.setAttribute("normal",new ge(u,3)),this.setAttribute("uv",new ge(h,2));function m(v,g,p,y,M,_,A,b,x,S,E){let R=_/x,C=A/S,P=_/2,G=A/2,L=b/2,N=x+1,I=S+1,O=0,W=0,B=new F;for(let z=0;z<I;z++){let H=z*C-G;for(let J=0;J<N;J++){let rt=J*R-P;B[v]=rt*y,B[g]=H*M,B[p]=L,c.push(B.x,B.y,B.z),B[v]=0,B[g]=0,B[p]=b>0?1:-1,u.push(B.x,B.y,B.z),h.push(J/x),h.push(1-z/S),O+=1}}for(let z=0;z<S;z++)for(let H=0;H<x;H++){let J=d+H+N*z,rt=d+H+N*(z+1),k=d+(H+1)+N*(z+1),Y=d+(H+1)+N*z;l.push(J,rt,Y),l.push(rt,k,Y),W+=6}a.addGroup(f,W,E),f+=W,d+=O}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}};var ko=class i extends ye{constructor(t=1,e=1,n=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:t,radiusBottom:e,height:n,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let u=[],h=[],d=[],f=[],m=0,v=[],g=n/2,p=0;y(),o===!1&&(t>0&&M(!0),e>0&&M(!1)),this.setIndex(u),this.setAttribute("position",new ge(h,3)),this.setAttribute("normal",new ge(d,3)),this.setAttribute("uv",new ge(f,2));function y(){let _=new F,A=new F,b=0,x=(e-t)/n;for(let S=0;S<=r;S++){let E=[],R=S/r,C=R*(e-t)+t;for(let P=0;P<=s;P++){let G=P/s,L=G*l+a,N=Math.sin(L),I=Math.cos(L);A.x=C*N,A.y=-R*n+g,A.z=C*I,h.push(A.x,A.y,A.z),_.set(N,x,I).normalize(),d.push(_.x,_.y,_.z),f.push(G,1-R),E.push(m++)}v.push(E)}for(let S=0;S<s;S++)for(let E=0;E<r;E++){let R=v[E][S],C=v[E+1][S],P=v[E+1][S+1],G=v[E][S+1];(t>0||E!==0)&&(u.push(R,C,G),b+=3),(e>0||E!==r-1)&&(u.push(C,P,G),b+=3)}c.addGroup(p,b,0),p+=b}function M(_){let A=m,b=new Yt,x=new F,S=0,E=_===!0?t:e,R=_===!0?1:-1;for(let P=1;P<=s;P++)h.push(0,g*R,0),d.push(0,R,0),f.push(.5,.5),m++;let C=m;for(let P=0;P<=s;P++){let L=P/s*l+a,N=Math.cos(L),I=Math.sin(L);x.x=E*I,x.y=g*R,x.z=E*N,h.push(x.x,x.y,x.z),d.push(0,R,0),b.x=N*.5+.5,b.y=I*.5*R+.5,f.push(b.x,b.y),m++}for(let P=0;P<s;P++){let G=A+P,L=C+P;_===!0?u.push(L,L+1,G):u.push(L+1,L,G),S+=3}c.addGroup(p,S,_===!0?1:2),p+=S}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.radiusTop,t.radiusBottom,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}},dr=class i extends ko{constructor(t=1,e=1,n=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,t,e,n,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:t,height:e,radialSegments:n,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(t){return new i(t.radius,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}},zo=class i extends ye{constructor(t=[],e=[],n=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:t,indices:e,radius:n,detail:s};let r=[],o=[];a(s),c(n),u(),this.setAttribute("position",new ge(r,3)),this.setAttribute("normal",new ge(r.slice(),3)),this.setAttribute("uv",new ge(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(y){let M=new F,_=new F,A=new F;for(let b=0;b<e.length;b+=3)f(e[b+0],M),f(e[b+1],_),f(e[b+2],A),l(M,_,A,y)}function l(y,M,_,A){let b=A+1,x=[];for(let S=0;S<=b;S++){x[S]=[];let E=y.clone().lerp(_,S/b),R=M.clone().lerp(_,S/b),C=b-S;for(let P=0;P<=C;P++)P===0&&S===b?x[S][P]=E:x[S][P]=E.clone().lerp(R,P/C)}for(let S=0;S<b;S++)for(let E=0;E<2*(b-S)-1;E++){let R=Math.floor(E/2);E%2===0?(d(x[S][R+1]),d(x[S+1][R]),d(x[S][R])):(d(x[S][R+1]),d(x[S+1][R+1]),d(x[S+1][R]))}}function c(y){let M=new F;for(let _=0;_<r.length;_+=3)M.x=r[_+0],M.y=r[_+1],M.z=r[_+2],M.normalize().multiplyScalar(y),r[_+0]=M.x,r[_+1]=M.y,r[_+2]=M.z}function u(){let y=new F;for(let M=0;M<r.length;M+=3){y.x=r[M+0],y.y=r[M+1],y.z=r[M+2];let _=g(y)/2/Math.PI+.5,A=p(y)/Math.PI+.5;o.push(_,1-A)}m(),h()}function h(){for(let y=0;y<o.length;y+=6){let M=o[y+0],_=o[y+2],A=o[y+4],b=Math.max(M,_,A),x=Math.min(M,_,A);b>.9&&x<.1&&(M<.2&&(o[y+0]+=1),_<.2&&(o[y+2]+=1),A<.2&&(o[y+4]+=1))}}function d(y){r.push(y.x,y.y,y.z)}function f(y,M){let _=y*3;M.x=t[_+0],M.y=t[_+1],M.z=t[_+2]}function m(){let y=new F,M=new F,_=new F,A=new F,b=new Yt,x=new Yt,S=new Yt;for(let E=0,R=0;E<r.length;E+=9,R+=6){y.set(r[E+0],r[E+1],r[E+2]),M.set(r[E+3],r[E+4],r[E+5]),_.set(r[E+6],r[E+7],r[E+8]),b.set(o[R+0],o[R+1]),x.set(o[R+2],o[R+3]),S.set(o[R+4],o[R+5]),A.copy(y).add(M).add(_).divideScalar(3);let C=g(A);v(b,R+0,y,C),v(x,R+2,M,C),v(S,R+4,_,C)}}function v(y,M,_,A){A<0&&y.x===1&&(o[M]=y.x-1),_.x===0&&_.z===0&&(o[M]=A/2/Math.PI+.5)}function g(y){return Math.atan2(y.z,-y.x)}function p(y){return Math.atan2(-y.y,Math.sqrt(y.x*y.x+y.z*y.z))}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.vertices,t.indices,t.radius,t.detail)}};var bn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){Jt("Curve: .getPoint() not implemented.")}getPointAt(t,e){let n=this.getUtoTmapping(t);return this.getPoint(n,e)}getPoints(t=5){let e=[];for(let n=0;n<=t;n++)e.push(this.getPoint(n/t));return e}getSpacedPoints(t=5){let e=[];for(let n=0;n<=t;n++)e.push(this.getPointAt(n/t));return e}getLength(){let t=this.getLengths();return t[t.length-1]}getLengths(t=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===t+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let e=[],n,s=this.getPoint(0),r=0;e.push(0);for(let o=1;o<=t;o++)n=this.getPoint(o/t),r+=n.distanceTo(s),e.push(r),s=n;return this.cacheArcLengths=e,e}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(t,e=null){let n=this.getLengths(),s=0,r=n.length,o;e?o=e:o=t*n[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=n[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,n[s]===o)return s/(r-1);let u=n[s],d=n[s+1]-u,f=(o-u)/d;return(s+f)/(r-1)}getTangent(t,e){let s=t-1e-4,r=t+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=e||(o.isVector2?new Yt:new F);return l.copy(a).sub(o).normalize(),l}getTangentAt(t,e){let n=this.getUtoTmapping(t);return this.getTangent(n,e)}computeFrenetFrames(t,e=!1){let n=new F,s=[],r=[],o=[],a=new F,l=new me;for(let f=0;f<=t;f++){let m=f/t;s[f]=this.getTangentAt(m,new F)}r[0]=new F,o[0]=new F;let c=Number.MAX_VALUE,u=Math.abs(s[0].x),h=Math.abs(s[0].y),d=Math.abs(s[0].z);u<=c&&(c=u,n.set(1,0,0)),h<=c&&(c=h,n.set(0,1,0)),d<=c&&n.set(0,0,1),a.crossVectors(s[0],n).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let f=1;f<=t;f++){if(r[f]=r[f-1].clone(),o[f]=o[f-1].clone(),a.crossVectors(s[f-1],s[f]),a.length()>Number.EPSILON){a.normalize();let m=Math.acos(le(s[f-1].dot(s[f]),-1,1));r[f].applyMatrix4(l.makeRotationAxis(a,m))}o[f].crossVectors(s[f],r[f])}if(e===!0){let f=Math.acos(le(r[0].dot(r[t]),-1,1));f/=t,s[0].dot(a.crossVectors(r[0],r[t]))>0&&(f=-f);for(let m=1;m<=t;m++)r[m].applyMatrix4(l.makeRotationAxis(s[m],f*m)),o[m].crossVectors(s[m],r[m])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(t){return this.arcLengthDivisions=t.arcLengthDivisions,this.cacheArcLengths=null,this}toJSON(){let t={metadata:{version:4.7,type:"Curve",generator:"Curve.toJSON"}};return t.arcLengthDivisions=this.arcLengthDivisions,t.type=this.type,t}fromJSON(t){return this.arcLengthDivisions=t.arcLengthDivisions,this.cacheArcLengths=null,this}},fr=class extends bn{constructor(t=0,e=0,n=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=t,this.aY=e,this.xRadius=n,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(t,e=new Yt){let n=e,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+t*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let u=Math.cos(this.aRotation),h=Math.sin(this.aRotation),d=l-this.aX,f=c-this.aY;l=d*u-f*h+this.aX,c=d*h+f*u+this.aY}return n.set(l,c)}copy(t){return super.copy(t),this.aX=t.aX,this.aY=t.aY,this.xRadius=t.xRadius,this.yRadius=t.yRadius,this.aStartAngle=t.aStartAngle,this.aEndAngle=t.aEndAngle,this.aClockwise=t.aClockwise,this.aRotation=t.aRotation,this}toJSON(){let t=super.toJSON();return t.aX=this.aX,t.aY=this.aY,t.xRadius=this.xRadius,t.yRadius=this.yRadius,t.aStartAngle=this.aStartAngle,t.aEndAngle=this.aEndAngle,t.aClockwise=this.aClockwise,t.aRotation=this.aRotation,t}fromJSON(t){return super.fromJSON(t),this.aX=t.aX,this.aY=t.aY,this.xRadius=t.xRadius,this.yRadius=t.yRadius,this.aStartAngle=t.aStartAngle,this.aEndAngle=t.aEndAngle,this.aClockwise=t.aClockwise,this.aRotation=t.aRotation,this}},Vo=class extends fr{constructor(t,e,n,s,r,o){super(t,e,n,n,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function _c(){let i=0,t=0,e=0,n=0;function s(r,o,a,l){i=r,t=a,e=-3*r+3*o-2*a-l,n=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,u,h){let d=(o-r)/c-(a-r)/(c+u)+(a-o)/u,f=(a-o)/u-(l-o)/(u+h)+(l-a)/h;d*=u,f*=u,s(o,a,d,f)},calc:function(r){let o=r*r,a=o*r;return i+t*r+e*o+n*a}}}var Eu=new F,Cu=new F,Ul=new _c,Dl=new _c,Nl=new _c,Pn=class extends bn{constructor(t=[],e=!1,n="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=t,this.closed=e,this.curveType=n,this.tension=s}getPoint(t,e=new F){let n=e,s=this.points,r=s.length,o=(r-(this.closed?0:1))*t,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,u;this.closed||a>0?c=s[(a-1)%r]:(Cu.subVectors(s[0],s[1]).add(s[0]),c=Cu);let h=s[a%r],d=s[(a+1)%r];if(this.closed||a+2<r?u=s[(a+2)%r]:(Eu.subVectors(s[r-1],s[r-2]).add(s[r-1]),u=Eu),this.curveType==="centripetal"||this.curveType==="chordal"){let f=this.curveType==="chordal"?.5:.25,m=Math.pow(c.distanceToSquared(h),f),v=Math.pow(h.distanceToSquared(d),f),g=Math.pow(d.distanceToSquared(u),f);v<1e-4&&(v=1),m<1e-4&&(m=v),g<1e-4&&(g=v),Ul.initNonuniformCatmullRom(c.x,h.x,d.x,u.x,m,v,g),Dl.initNonuniformCatmullRom(c.y,h.y,d.y,u.y,m,v,g),Nl.initNonuniformCatmullRom(c.z,h.z,d.z,u.z,m,v,g)}else this.curveType==="catmullrom"&&(Ul.initCatmullRom(c.x,h.x,d.x,u.x,this.tension),Dl.initCatmullRom(c.y,h.y,d.y,u.y,this.tension),Nl.initCatmullRom(c.z,h.z,d.z,u.z,this.tension));return n.set(Ul.calc(l),Dl.calc(l),Nl.calc(l)),n}copy(t){super.copy(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(s.clone())}return this.closed=t.closed,this.curveType=t.curveType,this.tension=t.tension,this}toJSON(){let t=super.toJSON();t.points=[];for(let e=0,n=this.points.length;e<n;e++){let s=this.points[e];t.points.push(s.toArray())}return t.closed=this.closed,t.curveType=this.curveType,t.tension=this.tension,t}fromJSON(t){super.fromJSON(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(new F().fromArray(s))}return this.closed=t.closed,this.curveType=t.curveType,this.tension=t.tension,this}};function Iu(i,t,e,n,s){let r=(n-t)*.5,o=(s-e)*.5,a=i*i,l=i*a;return(2*e-2*n+r+o)*l+(-3*e+3*n-2*r-o)*a+r*i+e}function _f(i,t){let e=1-i;return e*e*t}function yf(i,t){return 2*(1-i)*i*t}function Mf(i,t){return i*i*t}function Ks(i,t,e,n){return _f(i,t)+yf(i,e)+Mf(i,n)}function Sf(i,t){let e=1-i;return e*e*e*t}function bf(i,t){let e=1-i;return 3*e*e*i*t}function Af(i,t){return 3*(1-i)*i*i*t}function wf(i,t){return i*i*i*t}function $s(i,t,e,n,s){return Sf(i,t)+bf(i,e)+Af(i,n)+wf(i,s)}var Go=class extends bn{constructor(t=new Yt,e=new Yt,n=new Yt,s=new Yt){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=t,this.v1=e,this.v2=n,this.v3=s}getPoint(t,e=new Yt){let n=e,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return n.set($s(t,s.x,r.x,o.x,a.x),$s(t,s.y,r.y,o.y,a.y)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this.v3.copy(t.v3),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t.v3=this.v3.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this.v3.fromArray(t.v3),this}},Ho=class extends bn{constructor(t=new F,e=new F,n=new F,s=new F){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=t,this.v1=e,this.v2=n,this.v3=s}getPoint(t,e=new F){let n=e,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return n.set($s(t,s.x,r.x,o.x,a.x),$s(t,s.y,r.y,o.y,a.y),$s(t,s.z,r.z,o.z,a.z)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this.v3.copy(t.v3),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t.v3=this.v3.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this.v3.fromArray(t.v3),this}},Wo=class extends bn{constructor(t=new Yt,e=new Yt){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=t,this.v2=e}getPoint(t,e=new Yt){let n=e;return t===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(t).add(this.v1)),n}getPointAt(t,e){return this.getPoint(t,e)}getTangent(t,e=new Yt){return e.subVectors(this.v2,this.v1).normalize()}getTangentAt(t,e){return this.getTangent(t,e)}copy(t){return super.copy(t),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}},Xo=class extends bn{constructor(t=new F,e=new F){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=t,this.v2=e}getPoint(t,e=new F){let n=e;return t===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(t).add(this.v1)),n}getPointAt(t,e){return this.getPoint(t,e)}getTangent(t,e=new F){return e.subVectors(this.v2,this.v1).normalize()}getTangentAt(t,e){return this.getTangent(t,e)}copy(t){return super.copy(t),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}},Yo=class extends bn{constructor(t=new Yt,e=new Yt,n=new Yt){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=t,this.v1=e,this.v2=n}getPoint(t,e=new Yt){let n=e,s=this.v0,r=this.v1,o=this.v2;return n.set(Ks(t,s.x,r.x,o.x),Ks(t,s.y,r.y,o.y)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}},pr=class extends bn{constructor(t=new F,e=new F,n=new F){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=t,this.v1=e,this.v2=n}getPoint(t,e=new F){let n=e,s=this.v0,r=this.v1,o=this.v2;return n.set(Ks(t,s.x,r.x,o.x),Ks(t,s.y,r.y,o.y),Ks(t,s.z,r.z,o.z)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}},qo=class extends bn{constructor(t=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=t}getPoint(t,e=new Yt){let n=e,s=this.points,r=(s.length-1)*t,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],u=s[o>s.length-2?s.length-1:o+1],h=s[o>s.length-3?s.length-1:o+2];return n.set(Iu(a,l.x,c.x,u.x,h.x),Iu(a,l.y,c.y,u.y,h.y)),n}copy(t){super.copy(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(s.clone())}return this}toJSON(){let t=super.toJSON();t.points=[];for(let e=0,n=this.points.length;e<n;e++){let s=this.points[e];t.points.push(s.toArray())}return t}fromJSON(t){super.fromJSON(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(new Yt().fromArray(s))}return this}},Tf=Object.freeze({__proto__:null,ArcCurve:Vo,CatmullRomCurve3:Pn,CubicBezierCurve:Go,CubicBezierCurve3:Ho,EllipseCurve:fr,LineCurve:Wo,LineCurve3:Xo,QuadraticBezierCurve:Yo,QuadraticBezierCurve3:pr,SplineCurve:qo});var mr=class i extends zo{constructor(t=1,e=0){let n=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(n,s,t,e),this.type="OctahedronGeometry",this.parameters={radius:t,detail:e}}static fromJSON(t){return new i(t.radius,t.detail)}},gr=class i extends ye{constructor(t=1,e=1,n=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:t,height:e,widthSegments:n,heightSegments:s};let r=t/2,o=e/2,a=Math.floor(n),l=Math.floor(s),c=a+1,u=l+1,h=t/a,d=e/l,f=[],m=[],v=[],g=[];for(let p=0;p<u;p++){let y=p*d-o;for(let M=0;M<c;M++){let _=M*h-r;m.push(_,-y,0),v.push(0,0,1),g.push(M/a),g.push(1-p/l)}}for(let p=0;p<l;p++)for(let y=0;y<a;y++){let M=y+c*p,_=y+c*(p+1),A=y+1+c*(p+1),b=y+1+c*p;f.push(M,_,b),f.push(_,A,b)}this.setIndex(f),this.setAttribute("position",new ge(m,3)),this.setAttribute("normal",new ge(v,3)),this.setAttribute("uv",new ge(g,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.width,t.height,t.widthSegments,t.heightSegments)}},xr=class i extends ye{constructor(t=.5,e=1,n=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:t,outerRadius:e,thetaSegments:n,phiSegments:s,thetaStart:r,thetaLength:o},n=Math.max(3,n),s=Math.max(1,s);let a=[],l=[],c=[],u=[],h=t,d=(e-t)/s,f=new F,m=new Yt;for(let v=0;v<=s;v++){for(let g=0;g<=n;g++){let p=r+g/n*o;f.x=h*Math.cos(p),f.y=h*Math.sin(p),l.push(f.x,f.y,f.z),c.push(0,0,1),m.x=(f.x/e+1)/2,m.y=(f.y/e+1)/2,u.push(m.x,m.y)}h+=d}for(let v=0;v<s;v++){let g=v*(n+1);for(let p=0;p<n;p++){let y=p+g,M=y,_=y+n+1,A=y+n+2,b=y+1;a.push(M,_,b),a.push(_,A,b)}}this.setIndex(a),this.setAttribute("position",new ge(l,3)),this.setAttribute("normal",new ge(c,3)),this.setAttribute("uv",new ge(u,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.innerRadius,t.outerRadius,t.thetaSegments,t.phiSegments,t.thetaStart,t.thetaLength)}};var Vi=class i extends ye{constructor(t=1,e=32,n=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:t,widthSegments:e,heightSegments:n,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},e=Math.max(3,Math.floor(e)),n=Math.max(2,Math.floor(n));let l=Math.min(o+a,Math.PI),c=0,u=[],h=new F,d=new F,f=[],m=[],v=[],g=[];for(let p=0;p<=n;p++){let y=[],M=p/n,_=o+M*a,A=t*Math.cos(_),b=Math.sqrt(t*t-A*A),x=0;p===0&&o===0?x=.5/e:p===n&&l===Math.PI&&(x=-.5/e);for(let S=0;S<=e;S++){let E=S/e,R=s+E*r;h.x=-b*Math.cos(R),h.y=A,h.z=b*Math.sin(R),m.push(h.x,h.y,h.z),d.copy(h).normalize(),v.push(d.x,d.y,d.z),g.push(E+x,1-M),y.push(c++)}u.push(y)}for(let p=0;p<n;p++)for(let y=0;y<e;y++){let M=u[p][y+1],_=u[p][y],A=u[p+1][y],b=u[p+1][y+1];(p!==0||o>0)&&f.push(M,_,b),(p!==n-1||l<Math.PI)&&f.push(_,A,b)}this.setIndex(f),this.setAttribute("position",new ge(m,3)),this.setAttribute("normal",new ge(v,3)),this.setAttribute("uv",new ge(g,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}};var Gi=class i extends ye{constructor(t=1,e=.4,n=12,s=48,r=Math.PI*2,o=0,a=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:t,tube:e,radialSegments:n,tubularSegments:s,arc:r,thetaStart:o,thetaLength:a},n=Math.floor(n),s=Math.floor(s);let l=[],c=[],u=[],h=[],d=new F,f=new F,m=new F;for(let v=0;v<=n;v++){let g=o+v/n*a;for(let p=0;p<=s;p++){let y=p/s*r;f.x=(t+e*Math.cos(g))*Math.cos(y),f.y=(t+e*Math.cos(g))*Math.sin(y),f.z=e*Math.sin(g),c.push(f.x,f.y,f.z),d.x=t*Math.cos(y),d.y=t*Math.sin(y),m.subVectors(f,d).normalize(),u.push(m.x,m.y,m.z),h.push(p/s),h.push(v/n)}}for(let v=1;v<=n;v++)for(let g=1;g<=s;g++){let p=(s+1)*v+g-1,y=(s+1)*(v-1)+g-1,M=(s+1)*(v-1)+g,_=(s+1)*v+g;l.push(p,y,_),l.push(y,M,_)}this.setIndex(l),this.setAttribute("position",new ge(c,3)),this.setAttribute("normal",new ge(u,3)),this.setAttribute("uv",new ge(h,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.radius,t.tube,t.radialSegments,t.tubularSegments,t.arc,t.thetaStart,t.thetaLength)}};var li=class i extends ye{constructor(t=new pr(new F(-1,-1,0),new F(-1,1,0),new F(1,1,0)),e=64,n=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:t,tubularSegments:e,radius:n,radialSegments:s,closed:r};let o=t.computeFrenetFrames(e,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new F,l=new F,c=new Yt,u=new F,h=[],d=[],f=[],m=[];v(),this.setIndex(m),this.setAttribute("position",new ge(h,3)),this.setAttribute("normal",new ge(d,3)),this.setAttribute("uv",new ge(f,2));function v(){for(let M=0;M<e;M++)g(M);g(r===!1?e:0),y(),p()}function g(M){u=t.getPointAt(M/e,u);let _=o.normals[M],A=o.binormals[M];for(let b=0;b<=s;b++){let x=b/s*Math.PI*2,S=Math.sin(x),E=-Math.cos(x);l.x=E*_.x+S*A.x,l.y=E*_.y+S*A.y,l.z=E*_.z+S*A.z,l.normalize(),d.push(l.x,l.y,l.z),a.x=u.x+n*l.x,a.y=u.y+n*l.y,a.z=u.z+n*l.z,h.push(a.x,a.y,a.z)}}function p(){for(let M=1;M<=e;M++)for(let _=1;_<=s;_++){let A=(s+1)*(M-1)+(_-1),b=(s+1)*M+(_-1),x=(s+1)*M+_,S=(s+1)*(M-1)+_;m.push(A,b,S),m.push(b,x,S)}}function y(){for(let M=0;M<=e;M++)for(let _=0;_<=s;_++)c.x=M/e,c.y=_/s,f.push(c.x,c.y)}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}toJSON(){let t=super.toJSON();return t.path=this.parameters.path.toJSON(),t}static fromJSON(t){return new i(new Tf[t.path.type]().fromJSON(t.path),t.tubularSegments,t.radius,t.radialSegments,t.closed)}};function qi(i){let t={};for(let e in i){t[e]={};for(let n in i[e]){let s=i[e][n];if(Ru(s))s.isRenderTargetTexture?(Jt("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),t[e][n]=null):t[e][n]=s.clone();else if(Array.isArray(s))if(Ru(s[0])){let r=[];for(let o=0,a=s.length;o<a;o++)r[o]=s[o].clone();t[e][n]=r}else t[e][n]=s.slice();else t[e][n]=s}}return t}function Je(i){let t={};for(let e=0;e<i.length;e++){let n=qi(i[e]);for(let s in n)t[s]=n[s]}return t}function Ru(i){return i&&(i.isColor||i.isMatrix3||i.isMatrix4||i.isVector2||i.isVector3||i.isVector4||i.isTexture||i.isQuaternion)}function Ef(i){let t=[];for(let e=0;e<i.length;e++)t.push(i[e].clone());return t}function yc(i){let t=i.getRenderTarget();return t===null?i.outputColorSpace:t.isXRRenderTarget===!0?t.texture.colorSpace:he.workingColorSpace}var bh={clone:qi,merge:Je},Cf=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,If=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,ln=class extends Yn{constructor(t){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Cf,this.fragmentShader=If,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,t!==void 0&&this.setValues(t)}copy(t){return super.copy(t),this.fragmentShader=t.fragmentShader,this.vertexShader=t.vertexShader,this.uniforms=qi(t.uniforms),this.uniformsGroups=Ef(t.uniformsGroups),this.defines=Object.assign({},t.defines),this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.fog=t.fog,this.lights=t.lights,this.clipping=t.clipping,this.extensions=Object.assign({},t.extensions),this.glslVersion=t.glslVersion,this.defaultAttributeValues=Object.assign({},t.defaultAttributeValues),this.index0AttributeName=t.index0AttributeName,this.uniformsNeedUpdate=t.uniformsNeedUpdate,this}toJSON(t){let e=super.toJSON(t);e.glslVersion=this.glslVersion,e.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?e.uniforms[s]={type:"t",value:o.toJSON(t).uuid}:o&&o.isColor?e.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?e.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?e.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?e.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?e.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?e.uniforms[s]={type:"m4",value:o.toArray()}:e.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(e.defines=this.defines),e.vertexShader=this.vertexShader,e.fragmentShader=this.fragmentShader,e.lights=this.lights,e.clipping=this.clipping;let n={};for(let s in this.extensions)this.extensions[s]===!0&&(n[s]=!0);return Object.keys(n).length>0&&(e.extensions=n),e}fromJSON(t,e){if(super.fromJSON(t,e),t.uniforms!==void 0)for(let n in t.uniforms){let s=t.uniforms[n];switch(this.uniforms[n]={},s.type){case"t":this.uniforms[n].value=e[s.value]||null;break;case"c":this.uniforms[n].value=new yt().setHex(s.value);break;case"v2":this.uniforms[n].value=new Yt().fromArray(s.value);break;case"v3":this.uniforms[n].value=new F().fromArray(s.value);break;case"v4":this.uniforms[n].value=new Ce().fromArray(s.value);break;case"m3":this.uniforms[n].value=new ee().fromArray(s.value);break;case"m4":this.uniforms[n].value=new me().fromArray(s.value);break;default:this.uniforms[n].value=s.value}}if(t.defines!==void 0&&(this.defines=t.defines),t.vertexShader!==void 0&&(this.vertexShader=t.vertexShader),t.fragmentShader!==void 0&&(this.fragmentShader=t.fragmentShader),t.glslVersion!==void 0&&(this.glslVersion=t.glslVersion),t.extensions!==void 0)for(let n in t.extensions)this.extensions[n]=t.extensions[n];return t.lights!==void 0&&(this.lights=t.lights),t.clipping!==void 0&&(this.clipping=t.clipping),this}},Ko=class extends ln{constructor(t){super(t),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Ln=class extends Yn{constructor(t){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new yt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new yt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=$a,this.normalScale=new Yt(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new oi,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.defines={STANDARD:""},this.color.copy(t.color),this.roughness=t.roughness,this.metalness=t.metalness,this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.emissive.copy(t.emissive),this.emissiveMap=t.emissiveMap,this.emissiveIntensity=t.emissiveIntensity,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.roughnessMap=t.roughnessMap,this.metalnessMap=t.metalnessMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.envMapIntensity=t.envMapIntensity,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.flatShading=t.flatShading,this.fog=t.fog,this}};var $o=class extends Yn{constructor(t){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=ah,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(t)}copy(t){return super.copy(t),this.depthPacking=t.depthPacking,this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this}},Zo=class extends Yn{constructor(t){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(t)}copy(t){return super.copy(t),this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this}};var vr=class extends an{constructor(t){super(),this.isLineDashedMaterial=!0,this.type="LineDashedMaterial",this.scale=1,this.dashSize=3,this.gapSize=1,this.setValues(t)}copy(t){return super.copy(t),this.scale=t.scale,this.dashSize=t.dashSize,this.gapSize=t.gapSize,this}};function ls(i,t){return!i||i.constructor===t?i:typeof t.BYTES_PER_ELEMENT=="number"?new t(i):Array.prototype.slice.call(i)}function vo(i){return i!==void 0&&i.inTangents!==void 0&&i.outTangents!==void 0}var Ti=class{constructor(t,e,n,s){this.parameterPositions=t,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new e.constructor(n),this.sampleValues=e,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(t){let e=this.parameterPositions,n=this._cachedIndex,s=e[n],r=e[n-1];n:{t:{let o;e:{i:if(!(t<s)){for(let a=n+2;;){if(s===void 0){if(t<r)break i;return n=e.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===a)break;if(r=s,s=e[++n],t<s)break t}o=e.length;break e}if(!(t>=r)){let a=e[1];t<a&&(n=2,r=a);for(let l=n-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===l)break;if(s=r,r=e[--n-1],t>=r)break t}o=n,n=0;break e}break n}for(;n<o;){let a=n+o>>>1;t<e[a]?o=a:n=a+1}if(s=e[n],r=e[n-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return n=e.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,r,s)}return this.interpolate_(n,r,t,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(t){let e=this.resultBuffer,n=this.sampleValues,s=this.valueSize,r=t*s;for(let o=0;o!==s;++o)e[o]=n[r+o];return e}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},Jo=class extends Ti{constructor(t,e,n,s){super(t,e,n,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Bl,endingEnd:Bl}}intervalChanged_(t,e,n){let s=this.parameterPositions,r=t-2,o=t+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case kl:r=t,a=2*e-n;break;case zl:r=s.length-2,a=e+s[r]-s[r+1];break;default:r=t,a=n}if(l===void 0)switch(this.getSettings_().endingEnd){case kl:o=t,l=2*n-e;break;case zl:o=1,l=n+s[1]-s[0];break;default:o=t-1,l=e}let c=(n-e)*.5,u=this.valueSize;this._weightPrev=c/(e-a),this._weightNext=c/(l-n),this._offsetPrev=r*u,this._offsetNext=o*u}interpolate_(t,e,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=t*a,c=l-a,u=this._offsetPrev,h=this._offsetNext,d=this._weightPrev,f=this._weightNext,m=(n-e)/(s-e),v=m*m,g=v*m,p=-d*g+2*d*v-d*m,y=(1+d)*g+(-1.5-2*d)*v+(-.5+d)*m+1,M=(-1-f)*g+(1.5+f)*v+.5*m,_=f*g-f*v;for(let A=0;A!==a;++A)r[A]=p*o[u+A]+y*o[c+A]+M*o[l+A]+_*o[h+A];return r}},Qo=class extends Ti{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t,e,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=t*a,c=l-a,u=(n-e)/(s-e),h=1-u;for(let d=0;d!==a;++d)r[d]=o[c+d]*h+o[l+d]*u;return r}},jo=class extends Ti{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t){return this.copySampleValue_(t-1)}},ta=class extends Ti{interpolate_(t,e,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=t*a,c=l-a,u=this.inTangents,h=this.outTangents;if(!u||!h){let m=(n-e)/(s-e),v=1-m;for(let g=0;g!==a;++g)r[g]=o[c+g]*v+o[l+g]*m;return r}let d=a*2,f=t-1;for(let m=0;m!==a;++m){let v=o[c+m],g=o[l+m],p=f*d+m*2,y=h[p],M=h[p+1],_=t*d+m*2,A=u[_],b=u[_+1],x=Pf(n,e,y,A,s);r[m]=Ah(x,v,M,b,g)}return r}};function Ah(i,t,e,n,s){let r=1-i;return r*r*r*t+3*r*r*i*e+3*r*i*i*n+i*i*i*s}function Rf(i,t,e,n,s){let r=1-i;return 3*r*r*(e-t)+6*r*i*(n-e)+3*i*i*(s-n)}function Pf(i,t,e,n,s){let r=(i-t)/(s-t);for(let o=0;o<8;o++){let a=Ah(r,t,e,n,s)-i;if(Math.abs(a)<1e-10)break;let l=Rf(r,t,e,n,s);if(Math.abs(l)<1e-10)break;r=Math.max(0,Math.min(1,r-a/l))}return r}var vn=class{constructor(t,e,n,s){if(t===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(e===void 0||e.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+t);this.name=t,this.times=ls(e,this.TimeBufferType),this.values=ls(n,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(t){let e=t.constructor,n;if(e.toJSON!==this.toJSON)n=e.toJSON(t);else{n={name:t.name,times:ls(t.times,Array),values:ls(t.values,Array)};let s=t.getInterpolation();s!==t.DefaultInterpolation&&(n.interpolation=s),vo(t.settings)&&(n.settings={inTangents:ls(t.settings.inTangents,Array),outTangents:ls(t.settings.outTangents,Array)})}return n.type=t.ValueTypeName,n}InterpolantFactoryMethodDiscrete(t){return new jo(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodLinear(t){return new Qo(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodSmooth(t){return new Jo(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodBezier(t){let e=new ta(this.times,this.values,this.getValueSize(),t);return this.settings&&(e.inTangents=this.settings.inTangents,e.outTangents=this.settings.outTangents),e}setInterpolation(t){let e;switch(t){case Zs:e=this.InterpolantFactoryMethodDiscrete;break;case Lo:e=this.InterpolantFactoryMethodLinear;break;case Mo:e=this.InterpolantFactoryMethodSmooth;break;case Ol:e=this.InterpolantFactoryMethodBezier;break}if(e===void 0){let n="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(t!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(n);return Jt("KeyframeTrack:",n),this}return this.createInterpolant=e,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Zs;case this.InterpolantFactoryMethodLinear:return Lo;case this.InterpolantFactoryMethodSmooth:return Mo;case this.InterpolantFactoryMethodBezier:return Ol}}getValueSize(){return this.values.length/this.times.length}shift(t){if(t!==0){let e=this.times;for(let n=0,s=e.length;n!==s;++n)e[n]+=t;vo(this.settings)&&(Pu(this.settings.inTangents,t),Pu(this.settings.outTangents,t))}return this}scale(t){if(t!==1){let e=this.times;for(let n=0,s=e.length;n!==s;++n)e[n]*=t;vo(this.settings)&&(Lu(this.settings.inTangents,t),Lu(this.settings.outTangents,t))}return this}trim(t,e){let n=this.times,s=n.length,r=0,o=s-1;for(;r!==s&&n[r]<t;)++r;for(;o!==-1&&n[o]>e;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=n.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let t=!0,e=this.getValueSize();e-Math.floor(e)!==0&&(te("KeyframeTrack: Invalid value size in track.",this),t=!1);let n=this.times,s=this.values,r=n.length;r===0&&(te("KeyframeTrack: Track is empty.",this),t=!1);let o=null;for(let a=0;a!==r;a++){let l=n[a];if(typeof l=="number"&&isNaN(l)){te("KeyframeTrack: Time is not a valid number.",this,a,l),t=!1;break}if(o!==null&&o>l){te("KeyframeTrack: Out of order keys.",this,a,l,o),t=!1;break}o=l}if(s!==void 0&&Od(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){te("KeyframeTrack: Value is not a valid number.",this,a,c),t=!1;break}}return t}optimize(){let t=this.times.slice(),e=this.values.slice(),n=this.getValueSize(),s=this.getInterpolation()===Mo,r=t.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=t[a],u=t[a+1];if(c!==u&&(a!==1||c!==t[0]))if(s)l=!0;else{let h=a*n,d=h-n,f=h+n;for(let m=0;m!==n;++m){let v=e[h+m];if(v!==e[d+m]||v!==e[f+m]){l=!0;break}}}if(l){if(a!==o){t[o]=t[a];let h=a*n,d=o*n;for(let f=0;f!==n;++f)e[d+f]=e[h+f]}++o}}if(r>0){t[o]=t[r];for(let a=r*n,l=o*n,c=0;c!==n;++c)e[l+c]=e[a+c];++o}return o!==t.length?(this.times=t.slice(0,o),this.values=e.slice(0,o*n)):(this.times=t,this.values=e),this}clone(){let t=this.times.slice(),e=this.values.slice(),n=this.constructor,s=new n(this.name,t,e);return s.createInterpolant=this.createInterpolant,vo(this.settings)&&(s.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),s}};function Pu(i,t){for(let e=0,n=i.length;e!==n;e+=2)i[e]+=t}function Lu(i,t){for(let e=0,n=i.length;e!==n;e+=2)i[e]*=t}vn.prototype.ValueTypeName="";vn.prototype.TimeBufferType=Float32Array;vn.prototype.ValueBufferType=Float32Array;vn.prototype.DefaultInterpolation=Lo;var Ei=class extends vn{constructor(t,e,n){super(t,e,n)}};Ei.prototype.ValueTypeName="bool";Ei.prototype.ValueBufferType=Array;Ei.prototype.DefaultInterpolation=Zs;Ei.prototype.InterpolantFactoryMethodLinear=void 0;Ei.prototype.InterpolantFactoryMethodSmooth=void 0;var ea=class extends vn{constructor(t,e,n,s){super(t,e,n,s)}};ea.prototype.ValueTypeName="color";var na=class extends vn{constructor(t,e,n,s){super(t,e,n,s)}};na.prototype.ValueTypeName="number";var ia=class extends Ti{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t,e,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(n-e)/(s-e),c=t*a;for(let u=c+a;c!==u;c+=4)Ue.slerpFlat(r,0,o,c-a,o,c,l);return r}},_r=class extends vn{constructor(t,e,n,s){super(t,e,n,s)}InterpolantFactoryMethodLinear(t){return new ia(this.times,this.values,this.getValueSize(),t)}};_r.prototype.ValueTypeName="quaternion";_r.prototype.InterpolantFactoryMethodSmooth=void 0;var Ci=class extends vn{constructor(t,e,n){super(t,e,n)}};Ci.prototype.ValueTypeName="string";Ci.prototype.ValueBufferType=Array;Ci.prototype.DefaultInterpolation=Zs;Ci.prototype.InterpolantFactoryMethodLinear=void 0;Ci.prototype.InterpolantFactoryMethodSmooth=void 0;var sa=class extends vn{constructor(t,e,n,s){super(t,e,n,s)}};sa.prototype.ValueTypeName="vector";var ra=class{constructor(t,e,n){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=t,this.onProgress=e,this.onError=n,this._abortController=null,this.itemStart=function(u){a++,r===!1&&s.onStart!==void 0&&s.onStart(u,o,a),r=!0},this.itemEnd=function(u){o++,s.onProgress!==void 0&&s.onProgress(u,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(u){s.onError!==void 0&&s.onError(u)},this.resolveURL=function(u){return u=u.normalize("NFC"),l?l(u):u},this.setURLModifier=function(u){return l=u,this},this.addHandler=function(u,h){return c.push(u,h),this},this.removeHandler=function(u){let h=c.indexOf(u);return h!==-1&&c.splice(h,2),this},this.getHandler=function(u){for(let h=0,d=c.length;h<d;h+=2){let f=c[h],m=c[h+1];if(f.global&&(f.lastIndex=0),f.test(u))return m}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},wh=new ra,oa=class{constructor(t){this.manager=t!==void 0?t:wh,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},this.priority="auto",this.cache="default",typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(t,e){let n=this;return new Promise(function(s,r){n.load(t,s,e,r)})}parse(){}setCrossOrigin(t){return this.crossOrigin=t,this}setWithCredentials(t){return this.withCredentials=t,this}setPath(t){return this.path=t,this}setResourcePath(t){return this.resourcePath=t,this}setRequestHeader(t){return this.requestHeader=t,this}setPriority(t){return this.priority=t,this}setCache(t){return this.cache=t,this}abort(){return this}};oa.DEFAULT_MATERIAL_NAME="__DEFAULT";var Ss=class extends We{static registerNode(t){this.prototype._lightNode=t}constructor(t,e=1){super(),this.isLight=!0,this.type="Light",this.color=new yt(t),this.intensity=e}copy(t,e){return super.copy(t,e),this.color.copy(t.color),this.intensity=t.intensity,this}toJSON(t){let e=super.toJSON(t);return e.object.color=this.color.getHex(),e.object.intensity=this.intensity,e}},yr=class extends Ss{constructor(t,e,n){super(t,n),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(We.DEFAULT_UP),this.updateMatrix(),this.groundColor=new yt(e)}copy(t,e){return super.copy(t,e),this.groundColor.copy(t.groundColor),this}toJSON(t){let e=super.toJSON(t);return e.object.groundColor=this.groundColor.getHex(),e}},Fl=new me,Uu=new F,Du=new F,aa=class{constructor(t){this.camera=t,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Yt(512,512),this.mapType=un,this.map=null,this.mapPass=null,this.matrix=new me,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new wi,this._frameExtents=new Yt(1,1),this._viewportCount=1,this._viewports=[new Ce(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(t){let e=this.camera;Uu.setFromMatrixPosition(t.matrixWorld),e.position.copy(Uu),Du.setFromMatrixPosition(t.target.matrixWorld),e.lookAt(Du),e.updateMatrixWorld(),this._updateMatrix(e,this.matrix,this._frustum)}_updateMatrix(t,e,n,s){Fl.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),n.setFromProjectionMatrix(Fl,t.coordinateSystem,t.reversedDepth);let r=this._frameExtents,o=s?s.z/r.x:1,a=s?s.w/r.y:1,l=s?s.x/r.x:0,c=s?s.y/r.y:0;t.coordinateSystem===fs||t.reversedDepth?e.set(.5*o,0,0,.5*o+l,0,.5*a,0,.5*a+c,0,0,1,0,0,0,0,1):e.set(.5*o,0,0,.5*o+l,0,.5*a,0,.5*a+c,0,0,.5,.5,0,0,0,1),e.multiply(Fl)}getViewport(t){return this._viewports[t]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(t){return this.camera=t.camera.clone(),this.intensity=t.intensity,this.bias=t.bias,this.radius=t.radius,this.autoUpdate=t.autoUpdate,this.needsUpdate=t.needsUpdate,this.normalBias=t.normalBias,this.blurSamples=t.blurSamples,this.mapSize.copy(t.mapSize),this.mapType=t.mapType,this.biasNode=t.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let t={};return t.intensity=this.intensity,t.bias=this.bias,t.normalBias=this.normalBias,t.radius=this.radius,t.blurSamples=this.blurSamples,t.mapSize=this.mapSize.toArray(),t.mapType=this.mapType,t.camera=this.camera.toJSON(!1).object,delete t.camera.matrix,t}},_o=new F,yo=new Ue,zn=new F,Mr=class extends We{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new me,this.projectionMatrix=new me,this.projectionMatrixInverse=new me,this.coordinateSystem=Mn,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(t,e){return super.copy(t,e),this.matrixWorldInverse.copy(t.matrixWorldInverse),this.projectionMatrix.copy(t.projectionMatrix),this.projectionMatrixInverse.copy(t.projectionMatrixInverse),this.coordinateSystem=t.coordinateSystem,this}getWorldDirection(t){return super.getWorldDirection(t).negate()}updateMatrixWorld(t){super.updateMatrixWorld(t),this.matrixWorld.decompose(_o,yo,zn),zn.x===1&&zn.y===1&&zn.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(_o,yo,zn.set(1,1,1)).invert()}updateWorldMatrix(t,e,n=!1){super.updateWorldMatrix(t,e,n),this.matrixWorld.decompose(_o,yo,zn),zn.x===1&&zn.y===1&&zn.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(_o,yo,zn.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},Si=new F,Nu=new Yt,Fu=new Yt,en=class extends Mr{constructor(t=50,e=1,n=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=t,this.zoom=1,this.near=n,this.far=s,this.focus=10,this.aspect=e,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.fov=t.fov,this.zoom=t.zoom,this.near=t.near,this.far=t.far,this.focus=t.focus,this.aspect=t.aspect,this.view=t.view===null?null:Object.assign({},t.view),this.filmGauge=t.filmGauge,this.filmOffset=t.filmOffset,this}setFocalLength(t){let e=.5*this.getFilmHeight()/t;this.fov=ms*2*Math.atan(e),this.updateProjectionMatrix()}getFocalLength(){let t=Math.tan(Ys*.5*this.fov);return .5*this.getFilmHeight()/t}getEffectiveFOV(){return ms*2*Math.atan(Math.tan(Ys*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(t,e,n){Si.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),e.set(Si.x,Si.y).multiplyScalar(-t/Si.z),Si.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(Si.x,Si.y).multiplyScalar(-t/Si.z)}getViewSize(t,e){return this.getViewBounds(t,Nu,Fu),e.subVectors(Fu,Nu)}setViewOffset(t,e,n,s,r,o){this.aspect=t/e,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let t=this.near,e=t*Math.tan(Ys*.5*this.fov)/this.zoom,n=2*e,s=this.aspect*n,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,e-=o.offsetY*n/c,s*=o.width/l,n*=o.height/c}let a=this.filmOffset;a!==0&&(r+=t*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,e,e-n,t,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);return e.object.fov=this.fov,e.object.zoom=this.zoom,e.object.near=this.near,e.object.far=this.far,e.object.focus=this.focus,e.object.aspect=this.aspect,this.view!==null&&(e.object.view=Object.assign({},this.view)),e.object.filmGauge=this.filmGauge,e.object.filmOffset=this.filmOffset,e}};var Sr=class extends Mr{constructor(t=-1,e=1,n=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=t,this.right=e,this.top=n,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.left=t.left,this.right=t.right,this.top=t.top,this.bottom=t.bottom,this.near=t.near,this.far=t.far,this.zoom=t.zoom,this.view=t.view===null?null:Object.assign({},t.view),this}setViewOffset(t,e,n,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let t=(this.right-this.left)/(2*this.zoom),e=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=n-t,o=n+t,a=s+e,l=s-e;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=u*this.view.offsetY,l=a-u*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);return e.object.zoom=this.zoom,e.object.left=this.left,e.object.right=this.right,e.object.top=this.top,e.object.bottom=this.bottom,e.object.near=this.near,e.object.far=this.far,this.view!==null&&(e.object.view=Object.assign({},this.view)),e}},Gl=class extends aa{constructor(){super(new Sr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},bs=class extends Ss{constructor(t,e){super(t,e),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(We.DEFAULT_UP),this.updateMatrix(),this.target=new We,this.shadow=new Gl}dispose(){super.dispose(),this.shadow.dispose()}copy(t){return super.copy(t),this.target=t.target.clone(),this.shadow=t.shadow.clone(),this}toJSON(t){let e=super.toJSON(t);return e.object.shadow=this.shadow.toJSON(),e.object.target=this.target.uuid,e}},br=class extends Ss{constructor(t,e){super(t,e),this.isAmbientLight=!0,this.type="AmbientLight"}};var cs=-90,us=1,As=class extends We{constructor(t,e,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new en(cs,us,t,e);s.layers=this.layers,this.add(s);let r=new en(cs,us,t,e);r.layers=this.layers,this.add(r);let o=new en(cs,us,t,e);o.layers=this.layers,this.add(o);let a=new en(cs,us,t,e);a.layers=this.layers,this.add(a);let l=new en(cs,us,t,e);l.layers=this.layers,this.add(l);let c=new en(cs,us,t,e);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let t=this.coordinateSystem,e=this.children.concat(),[n,s,r,o,a,l]=e;for(let c of e)this.remove(c);if(t===Mn)n.up.set(0,1,0),n.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(t===fs)n.up.set(0,-1,0),n.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+t);for(let c of e)this.add(c),c.updateMatrixWorld()}update(t,e){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:s}=this;this.coordinateSystem!==t.coordinateSystem&&(this.coordinateSystem=t.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,u]=this.children,h=t.getRenderTarget(),d=t.getActiveCubeFace(),f=t.getActiveMipmapLevel(),m=t.xr.enabled;t.xr.enabled=!1;let v=n.texture.mipmapsAutoUpdate;n.texture.mipmapsAutoUpdate=!1;let g=!1;t.isWebGLRenderer===!0?g=t.state.buffers.depth.getReversed():g=t.reversedDepthBuffer,t.setRenderTarget(n,0,s),g&&t.autoClear===!1&&t.clearDepth(),t.render(e,r),t.setRenderTarget(n,1,s),g&&t.autoClear===!1&&t.clearDepth(),t.render(e,o),t.setRenderTarget(n,2,s),g&&t.autoClear===!1&&t.clearDepth(),t.render(e,a),t.setRenderTarget(n,3,s),g&&t.autoClear===!1&&t.clearDepth(),t.render(e,l),t.setRenderTarget(n,4,s),g&&t.autoClear===!1&&t.clearDepth(),t.render(e,c),n.texture.mipmapsAutoUpdate=v,t.setRenderTarget(n,5,s),g&&t.autoClear===!1&&t.clearDepth(),t.render(e,u),t.setRenderTarget(h,d,f),t.xr.enabled=m,n.texture.needsPMREMUpdate=!0}},la=class extends en{constructor(t=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=t,this.perCameraFrustumCulled=!1}};var Mc="\\[\\]\\.:\\/",Lf=new RegExp("["+Mc+"]","g"),Sc="[^"+Mc+"]",Uf="[^"+Mc.replace("\\.","")+"]",Df=/((?:WC+[\/:])*)/.source.replace("WC",Sc),Nf=/(WCOD+)?/.source.replace("WCOD",Uf),Ff=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Sc),Of=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Sc),Bf=new RegExp("^"+Df+Nf+Ff+Of+"$"),kf=["material","materials","bones","map"],Hl=class{constructor(t,e,n){let s=n||Te.parseTrackName(e);this._targetGroup=t,this._bindings=t.subscribe_(e,s)}getValue(t,e){this.bind();let n=this._targetGroup.nCachedObjects_,s=this._bindings[n];s!==void 0&&s.getValue(t,e)}setValue(t,e){let n=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=n.length;s!==r;++s)n[s].setValue(t,e)}bind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,n=t.length;e!==n;++e)t[e].bind()}unbind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,n=t.length;e!==n;++e)t[e].unbind()}},Te=class i{constructor(t,e,n){this.path=e,this.parsedPath=n||i.parseTrackName(e),this.node=i.findNode(t,this.parsedPath.nodeName),this.rootNode=t,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(t,e,n){return t&&t.isAnimationObjectGroup?new i.Composite(t,e,n):new i(t,e,n)}static sanitizeNodeName(t){return t.replace(/\s/g,"_").replace(Lf,"")}static parseTrackName(t){let e=Bf.exec(t);if(e===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+t);let n={nodeName:e[2],objectName:e[3],objectIndex:e[4],propertyName:e[5],propertyIndex:e[6]},s=n.nodeName&&n.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=n.nodeName.substring(s+1);kf.indexOf(r)!==-1&&(n.nodeName=n.nodeName.substring(0,s),n.objectName=r)}if(n.propertyName===null||n.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+t);return n}static findNode(t,e){if(e===void 0||e===""||e==="."||e===-1||e===t.name||e===t.uuid)return t;if(t.skeleton){let n=t.skeleton.getBoneByName(e);if(n!==void 0)return n}if(t.children){let n=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===e||a.uuid===e)return a;let l=n(a.children);if(l)return l}return null},s=n(t.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(t,e){t[e]=this.targetObject[this.propertyName]}_getValue_array(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)t[e++]=n[s]}_getValue_arrayElement(t,e){t[e]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(t,e){this.resolvedProperty.toArray(t,e)}_setValue_direct(t,e){this.targetObject[this.propertyName]=t[e]}_setValue_direct_setNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++]}_setValue_array_setNeedsUpdate(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(t,e){this.resolvedProperty[this.propertyIndex]=t[e]}_setValue_arrayElement_setNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(t,e){this.resolvedProperty.fromArray(t,e)}_setValue_fromArray_setNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(t,e){this.bind(),this.getValue(t,e)}_setValue_unbound(t,e){this.bind(),this.setValue(t,e)}bind(){let t=this.node,e=this.parsedPath,n=e.objectName,s=e.propertyName,r=e.propertyIndex;if(t||(t=i.findNode(this.rootNode,e.nodeName),this.node=t),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!t){Jt("PropertyBinding: No target node found for track: "+this.path+".");return}if(n){let c=e.objectIndex;switch(n){case"materials":if(!t.material){te("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.materials){te("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}t=t.material.materials;break;case"bones":if(!t.skeleton){te("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}t=t.skeleton.bones;for(let u=0;u<t.length;u++)if(t[u].name===c){c=u;break}break;case"map":if("map"in t){t=t.map;break}if(!t.material){te("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.map){te("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}t=t.material.map;break;default:if(t[n]===void 0){te("PropertyBinding: Can not bind to objectName of node undefined.",this);return}t=t[n]}if(c!==void 0){if(t[c]===void 0){te("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,t);return}t=t[c]}}let o=t[s];if(o===void 0){let c=e.nodeName;te("PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",t);return}let a=this.Versioning.None;this.targetObject=t,t.isMaterial===!0?a=this.Versioning.NeedsUpdate:t.isObject3D===!0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!t.geometry){te("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!t.geometry.morphAttributes){te("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}t.morphTargetDictionary[r]!==void 0&&(r=t.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Te.Composite=Hl;Te.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Te.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Te.prototype.GetterByBindingType=[Te.prototype._getValue_direct,Te.prototype._getValue_array,Te.prototype._getValue_arrayElement,Te.prototype._getValue_toArray];Te.prototype.SetterByBindingTypeAndVersioning=[[Te.prototype._setValue_direct,Te.prototype._setValue_direct_setNeedsUpdate,Te.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Te.prototype._setValue_array,Te.prototype._setValue_array_setNeedsUpdate,Te.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Te.prototype._setValue_arrayElement,Te.prototype._setValue_arrayElement_setNeedsUpdate,Te.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Te.prototype._setValue_fromArray,Te.prototype._setValue_fromArray_setNeedsUpdate,Te.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var fv=new Float32Array(1);var Wl=class{static{this.prototype.isMatrix2=!0}constructor(t,e,n,s){this.elements=[1,0,0,1],t!==void 0&&this.set(t,e,n,s)}identity(){return this.set(1,0,0,1),this}fromArray(t,e=0){for(let n=0;n<4;n++)this.elements[n]=t[n+e];return this}set(t,e,n,s){let r=this.elements;return r[0]=t,r[2]=e,r[1]=n,r[3]=s,this}};function bc(i,t,e,n){let s=zf(n);switch(e){case cc:return i*t;case ma:return i*t/s.components*s.byteLength;case ga:return i*t/s.components*s.byteLength;case Pi:return i*t*2/s.components*s.byteLength;case xa:return i*t*2/s.components*s.byteLength;case uc:return i*t*3/s.components*s.byteLength;case Nn:return i*t*4/s.components*s.byteLength;case va:return i*t*4/s.components*s.byteLength;case Tr:case Er:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*8;case Cr:case Ir:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case ya:case Sa:return Math.max(i,16)*Math.max(t,8)/4;case _a:case Ma:return Math.max(i,8)*Math.max(t,8)/2;case ba:case Aa:case Ta:case Ea:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*8;case wa:case Rr:case Ca:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case Ia:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case Ra:return Math.floor((i+4)/5)*Math.floor((t+3)/4)*16;case Pa:return Math.floor((i+4)/5)*Math.floor((t+4)/5)*16;case La:return Math.floor((i+5)/6)*Math.floor((t+4)/5)*16;case Ua:return Math.floor((i+5)/6)*Math.floor((t+5)/6)*16;case Da:return Math.floor((i+7)/8)*Math.floor((t+4)/5)*16;case Na:return Math.floor((i+7)/8)*Math.floor((t+5)/6)*16;case Fa:return Math.floor((i+7)/8)*Math.floor((t+7)/8)*16;case Oa:return Math.floor((i+9)/10)*Math.floor((t+4)/5)*16;case Ba:return Math.floor((i+9)/10)*Math.floor((t+5)/6)*16;case ka:return Math.floor((i+9)/10)*Math.floor((t+7)/8)*16;case za:return Math.floor((i+9)/10)*Math.floor((t+9)/10)*16;case Va:return Math.floor((i+11)/12)*Math.floor((t+9)/10)*16;case Ga:return Math.floor((i+11)/12)*Math.floor((t+11)/12)*16;case Ha:case Wa:case Xa:return Math.ceil(i/4)*Math.ceil(t/4)*16;case Ya:case qa:return Math.ceil(i/4)*Math.ceil(t/4)*8;case Pr:case Ka:return Math.ceil(i/4)*Math.ceil(t/4)*16}throw new Error(`Unable to determine texture byte length for ${e} format.`)}function zf(i){switch(i){case un:case rc:return{byteLength:1,components:1};case Es:case oc:case Dn:return{byteLength:2,components:1};case fa:case pa:return{byteLength:2,components:4};case Un:case da:case An:return{byteLength:4,components:1};case ac:case lc:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"187"}}));typeof window<"u"&&(window.__THREE__?Jt("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="187");function qh(){let i=null,t=!1,e=null,n=null;function s(r,o){n=i.requestAnimationFrame(s),e(r,o)}return{start:function(){t!==!0&&e!==null&&i!==null&&(n=i.requestAnimationFrame(s),t=!0)},stop:function(){i!==null&&i.cancelAnimationFrame(n),t=!1},setAnimationLoop:function(r){e=r},setContext:function(r){i=r}}}function Gf(i){let t=new WeakMap;function e(a,l){let c=a.array,u=a.usage,h=c.byteLength,d=i.createBuffer();i.bindBuffer(l,d),i.bufferData(l,c,u),a.onUploadCallback();let f;if(c instanceof Float32Array)f=i.FLOAT;else if(typeof Float16Array<"u"&&c instanceof Float16Array)f=i.HALF_FLOAT;else if(c instanceof Uint16Array)a.isFloat16BufferAttribute?f=i.HALF_FLOAT:f=i.UNSIGNED_SHORT;else if(c instanceof Int16Array)f=i.SHORT;else if(c instanceof Uint32Array)f=i.UNSIGNED_INT;else if(c instanceof Int32Array)f=i.INT;else if(c instanceof Int8Array)f=i.BYTE;else if(c instanceof Uint8Array)f=i.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)f=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:d,type:f,bytesPerElement:c.BYTES_PER_ELEMENT,version:a.version,size:h}}function n(a,l,c){let u=l.array,h=l.updateRanges;if(i.bindBuffer(c,a),h.length===0)i.bufferSubData(c,0,u);else{h.sort((f,m)=>f.start-m.start);let d=0;for(let f=1;f<h.length;f++){let m=h[d],v=h[f];v.start<=m.start+m.count+1?m.count=Math.max(m.count,v.start+v.count-m.start):(++d,h[d]=v)}h.length=d+1;for(let f=0,m=h.length;f<m;f++){let v=h[f];i.bufferSubData(c,v.start*u.BYTES_PER_ELEMENT,u,v.start,v.count)}l.clearUpdateRanges()}l.onUploadCallback()}function s(a){return a.isInterleavedBufferAttribute&&(a=a.data),t.get(a)}function r(a){a.isInterleavedBufferAttribute&&(a=a.data);let l=t.get(a);l&&(i.deleteBuffer(l.buffer),t.delete(a))}function o(a,l){if(a.isInterleavedBufferAttribute&&(a=a.data),a.isGLBufferAttribute){let u=t.get(a);(!u||u.version<a.version)&&t.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}let c=t.get(a);if(c===void 0)t.set(a,e(a,l));else if(c.version<a.version){if(c.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(c.buffer,a,l),c.version=a.version}}return{get:s,remove:r,update:o}}var Hf=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Wf=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,Xf=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,Yf=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,qf=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,Kf=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,$f=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,Zf=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Jf=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,Qf=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,jf=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,tp=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,ep=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,np=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,ip=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,sp=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,rp=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,op=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,ap=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,lp=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,cp=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,up=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,hp=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,dp=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,fp=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,pp=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,mp=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,gp=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,xp=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,vp="gl_FragColor = linearToOutputTexel( gl_FragColor );",_p=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,yp=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,Mp=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,Sp=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,bp=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Ap=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,wp=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Tp=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Ep=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Cp=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Ip=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,Rp=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Pp=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Lp=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Up=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,Dp=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,Np=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Fp=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Op=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Bp=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,kp=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,zp=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuse = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness ) * ( 1.0 - totalScatteringDielectric );
	#else
		vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	#endif
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,Vp=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,Gp=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,Hp=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Wp=`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5;
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,Xp=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Yp=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,qp=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Kp=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,$p=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Zp=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Jp=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,Qp=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,jp=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,tm=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,em=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,nm=`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,im=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,sm=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,rm=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,om=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,am=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,lm=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,cm=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,um=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,hm=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,dm=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,fm=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,pm=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,mm=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,gm=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,xm=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,vm=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,_m=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,ym=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,Mm=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Sm=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,bm=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,Am=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,wm=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,Tm=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,Em=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,Cm=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Im=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,Rm=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,Pm=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,Lm=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,Um=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Dm=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Nm=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,Fm=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,Om=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,Bm=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,km=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,zm=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,Vm=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,Gm=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,Hm=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Wm=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Xm=`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Ym=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,qm=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Km=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,$m=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,Zm=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,Jm=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,Qm=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,jm=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,tg=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,eg=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,ng=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,ig=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,sg=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,rg=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,og=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,ag=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,lg=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,cg=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,ug=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,hg=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,dg=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,fg=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,pg=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,mg=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,gg=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,xg=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,vg=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,_g=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,yg=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Mg=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,oe={alphahash_fragment:Hf,alphahash_pars_fragment:Wf,alphamap_fragment:Xf,alphamap_pars_fragment:Yf,alphatest_fragment:qf,alphatest_pars_fragment:Kf,aomap_fragment:$f,aomap_pars_fragment:Zf,batching_pars_vertex:Jf,batching_vertex:Qf,begin_vertex:jf,beginnormal_vertex:tp,bsdfs:ep,iridescence_fragment:np,bumpmap_pars_fragment:ip,clipping_planes_fragment:sp,clipping_planes_pars_fragment:rp,clipping_planes_pars_vertex:op,clipping_planes_vertex:ap,color_fragment:lp,color_pars_fragment:cp,color_pars_vertex:up,color_vertex:hp,common:dp,defaultnormal_vertex:fp,displacementmap_pars_vertex:pp,displacementmap_vertex:mp,emissivemap_fragment:gp,emissivemap_pars_fragment:xp,colorspace_fragment:vp,colorspace_pars_fragment:_p,envmap_fragment:yp,envmap_common_pars_fragment:Mp,envmap_pars_fragment:Sp,envmap_pars_vertex:bp,envmap_physical_pars_fragment:Dp,envmap_vertex:Ap,fog_vertex:wp,fog_pars_vertex:Tp,fog_fragment:Ep,fog_pars_fragment:Cp,gradientmap_pars_fragment:Ip,lightmap_pars_fragment:Rp,lights_lambert_fragment:Pp,lights_lambert_pars_fragment:Lp,lights_pars_begin:Up,lights_toon_fragment:Np,lights_toon_pars_fragment:Fp,lights_phong_fragment:Op,lights_phong_pars_fragment:Bp,lights_physical_fragment:kp,lights_physical_pars_fragment:zp,lights_fragment_begin:Vp,lights_fragment_maps:Gp,lights_fragment_end:Hp,lightprobes_pars_fragment:Wp,logdepthbuf_fragment:Xp,logdepthbuf_pars_fragment:Yp,logdepthbuf_pars_vertex:qp,logdepthbuf_vertex:Kp,map_fragment:$p,map_pars_fragment:Zp,map_particle_fragment:Jp,map_particle_pars_fragment:Qp,metalnessmap_fragment:jp,metalnessmap_pars_fragment:tm,morphinstance_vertex:em,morphcolor_vertex:nm,morphnormal_vertex:im,morphtarget_pars_vertex:sm,morphtarget_vertex:rm,normal_fragment_begin:om,normal_fragment_maps:am,normal_pars_fragment:lm,normal_pars_vertex:cm,normal_vertex:um,normalmap_pars_fragment:hm,clearcoat_normal_fragment_begin:dm,clearcoat_normal_fragment_maps:fm,clearcoat_pars_fragment:pm,iridescence_pars_fragment:mm,opaque_fragment:gm,packing:xm,premultiplied_alpha_fragment:vm,project_vertex:_m,dithering_fragment:ym,dithering_pars_fragment:Mm,roughnessmap_fragment:Sm,roughnessmap_pars_fragment:bm,shadowmap_pars_fragment:Am,shadowmap_pars_vertex:wm,shadowmap_vertex:Tm,shadowmask_pars_fragment:Em,skinbase_vertex:Cm,skinning_pars_vertex:Im,skinning_vertex:Rm,skinnormal_vertex:Pm,specularmap_fragment:Lm,specularmap_pars_fragment:Um,tonemapping_fragment:Dm,tonemapping_pars_fragment:Nm,transmission_fragment:Fm,transmission_pars_fragment:Om,uv_pars_fragment:Bm,uv_pars_vertex:km,uv_vertex:zm,worldpos_vertex:Vm,background_vert:Gm,background_frag:Hm,backgroundCube_vert:Wm,backgroundCube_frag:Xm,cube_vert:Ym,cube_frag:qm,depth_vert:Km,depth_frag:$m,distance_vert:Zm,distance_frag:Jm,equirect_vert:Qm,equirect_frag:jm,linedashed_vert:tg,linedashed_frag:eg,meshbasic_vert:ng,meshbasic_frag:ig,meshlambert_vert:sg,meshlambert_frag:rg,meshmatcap_vert:og,meshmatcap_frag:ag,meshnormal_vert:lg,meshnormal_frag:cg,meshphong_vert:ug,meshphong_frag:hg,meshphysical_vert:dg,meshphysical_frag:fg,meshtoon_vert:pg,meshtoon_frag:mg,points_vert:gg,points_frag:xg,shadow_vert:vg,shadow_frag:_g,sprite_vert:yg,sprite_frag:Mg},Nt={common:{diffuse:{value:new yt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ee},alphaMap:{value:null},alphaMapTransform:{value:new ee},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ee}},envmap:{envMap:{value:null},envMapRotation:{value:new ee},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ee}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ee}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ee},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ee},normalScale:{value:new Yt(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ee},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ee}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ee}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ee}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new yt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new yt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ee},alphaTest:{value:0},uvTransform:{value:new ee}},sprite:{diffuse:{value:new yt(16777215)},opacity:{value:1},center:{value:new Yt(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ee},alphaMap:{value:null},alphaMapTransform:{value:new ee},alphaTest:{value:0}}},Zn={basic:{uniforms:Je([Nt.common,Nt.specularmap,Nt.envmap,Nt.aomap,Nt.lightmap,Nt.fog]),vertexShader:oe.meshbasic_vert,fragmentShader:oe.meshbasic_frag},lambert:{uniforms:Je([Nt.common,Nt.specularmap,Nt.envmap,Nt.aomap,Nt.lightmap,Nt.emissivemap,Nt.bumpmap,Nt.normalmap,Nt.displacementmap,Nt.fog,Nt.lights,{emissive:{value:new yt(0)},envMapIntensity:{value:1}}]),vertexShader:oe.meshlambert_vert,fragmentShader:oe.meshlambert_frag},phong:{uniforms:Je([Nt.common,Nt.specularmap,Nt.envmap,Nt.aomap,Nt.lightmap,Nt.emissivemap,Nt.bumpmap,Nt.normalmap,Nt.displacementmap,Nt.fog,Nt.lights,{emissive:{value:new yt(0)},specular:{value:new yt(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:oe.meshphong_vert,fragmentShader:oe.meshphong_frag},standard:{uniforms:Je([Nt.common,Nt.envmap,Nt.aomap,Nt.lightmap,Nt.emissivemap,Nt.bumpmap,Nt.normalmap,Nt.displacementmap,Nt.roughnessmap,Nt.metalnessmap,Nt.fog,Nt.lights,{emissive:{value:new yt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:oe.meshphysical_vert,fragmentShader:oe.meshphysical_frag},toon:{uniforms:Je([Nt.common,Nt.aomap,Nt.lightmap,Nt.emissivemap,Nt.bumpmap,Nt.normalmap,Nt.displacementmap,Nt.gradientmap,Nt.fog,Nt.lights,{emissive:{value:new yt(0)}}]),vertexShader:oe.meshtoon_vert,fragmentShader:oe.meshtoon_frag},matcap:{uniforms:Je([Nt.common,Nt.bumpmap,Nt.normalmap,Nt.displacementmap,Nt.fog,{matcap:{value:null}}]),vertexShader:oe.meshmatcap_vert,fragmentShader:oe.meshmatcap_frag},points:{uniforms:Je([Nt.points,Nt.fog]),vertexShader:oe.points_vert,fragmentShader:oe.points_frag},dashed:{uniforms:Je([Nt.common,Nt.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:oe.linedashed_vert,fragmentShader:oe.linedashed_frag},depth:{uniforms:Je([Nt.common,Nt.displacementmap]),vertexShader:oe.depth_vert,fragmentShader:oe.depth_frag},normal:{uniforms:Je([Nt.common,Nt.bumpmap,Nt.normalmap,Nt.displacementmap,{opacity:{value:1}}]),vertexShader:oe.meshnormal_vert,fragmentShader:oe.meshnormal_frag},sprite:{uniforms:Je([Nt.sprite,Nt.fog]),vertexShader:oe.sprite_vert,fragmentShader:oe.sprite_frag},background:{uniforms:{uvTransform:{value:new ee},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:oe.background_vert,fragmentShader:oe.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new ee}},vertexShader:oe.backgroundCube_vert,fragmentShader:oe.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:oe.cube_vert,fragmentShader:oe.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:oe.equirect_vert,fragmentShader:oe.equirect_frag},distance:{uniforms:Je([Nt.common,Nt.displacementmap,{referencePosition:{value:new F},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:oe.distance_vert,fragmentShader:oe.distance_frag},shadow:{uniforms:Je([Nt.lights,Nt.fog,{color:{value:new yt(0)},opacity:{value:1}}]),vertexShader:oe.shadow_vert,fragmentShader:oe.shadow_frag}};Zn.physical={uniforms:Je([Zn.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ee},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ee},clearcoatNormalScale:{value:new Yt(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ee},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new ee},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ee},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ee},sheen:{value:0},sheenColor:{value:new yt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ee},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ee},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ee},transmissionSamplerSize:{value:new Yt},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ee},attenuationDistance:{value:0},attenuationColor:{value:new yt(0)},specularColor:{value:new yt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ee},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ee},anisotropyVector:{value:new Yt},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ee}}]),vertexShader:oe.meshphysical_vert,fragmentShader:oe.meshphysical_frag};var Za={r:0,b:0,g:0},Sg=new me,Kh=new ee;Kh.set(-1,0,0,0,1,0,0,0,1);function bg(i,t,e,n,s,r){let o=new yt(0),a=s===!0?0:1,l,c,u=null,h=0,d=null;function f(y){let M=y.isScene===!0?y.background:null;if(M&&M.isTexture){let _=y.backgroundBlurriness>0;M=t.get(M,_)}return M}function m(y){let M=!1,_=f(y);_===null?g(o,a):_&&_.isColor&&(g(_,1),M=!0);let A=i.xr.getEnvironmentBlendMode();A==="additive"?e.buffers.color.setClear(0,0,0,1,r):A==="alpha-blend"&&e.buffers.color.setClear(0,0,0,0,r),(i.autoClear||M)&&(e.buffers.depth.setTest(!0),e.buffers.depth.setMask(!0),e.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function v(y,M){let _=f(M);_&&_.isCubeTexture?(c===void 0&&(c=new Ye(new Ms(1,1,1),new ln({name:"BackgroundCubeMaterial",uniforms:qi(Zn.backgroundCube.uniforms),vertexShader:Zn.backgroundCube.vertexShader,fragmentShader:Zn.backgroundCube.fragmentShader,side:sn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(A,b,x){this.matrixWorld.copyPosition(x.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),n.update(c)),c.material.uniforms.envMap.value=_,c.material.uniforms.backgroundBlurriness.value=M.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(Sg.makeRotationFromEuler(M.backgroundRotation)).transpose(),_.isRenderTargetTexture===!1&&c.material.uniforms.backgroundRotation.value.premultiply(Kh),c.material.toneMapped=he.getTransfer(_.colorSpace)!==Se,(u!==_||h!==_.version||d!==i.toneMapping)&&(c.material.needsUpdate=!0,u=_,h=_.version,d=i.toneMapping),c.layers.enableAll(),y.unshift(c,c.geometry,c.material,0,0,null)):_&&_.isTexture&&(l===void 0&&(l=new Ye(new gr(2,2),new ln({name:"BackgroundMaterial",uniforms:qi(Zn.background.uniforms),vertexShader:Zn.background.vertexShader,fragmentShader:Zn.background.fragmentShader,side:Ii,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),Object.defineProperty(l.material,"map",{get:function(){return this.uniforms.t2D.value}}),n.update(l)),l.material.uniforms.t2D.value=_,l.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,l.material.toneMapped=he.getTransfer(_.colorSpace)!==Se,_.matrixAutoUpdate===!0&&_.updateMatrix(),l.material.uniforms.uvTransform.value.copy(_.matrix),(u!==_||h!==_.version||d!==i.toneMapping)&&(l.material.needsUpdate=!0,u=_,h=_.version,d=i.toneMapping),l.layers.enableAll(),y.unshift(l,l.geometry,l.material,0,0,null))}function g(y,M){y.getRGB(Za,yc(i)),e.buffers.color.setClear(Za.r,Za.g,Za.b,M,r)}function p(){c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0)}return{getClearColor:function(){return o},setClearColor:function(y,M=1){o.set(y),a=M,g(o,a)},getClearAlpha:function(){return a},setClearAlpha:function(y){a=y,g(o,a)},render:m,addToRenderList:v,dispose:p}}function Ag(i,t){let e=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},s=d(null),r=s,o=!1;function a(C,P,G,L,N){let I=!1,O=h(C,L,G,P);r!==O&&(r=O,c(r.object)),I=f(C,L,G,N),I&&m(C,L,G,N),N!==null&&t.update(N,i.ELEMENT_ARRAY_BUFFER),(I||o)&&(o=!1,_(C,P,G,L),N!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,t.get(N).buffer))}function l(){return i.createVertexArray()}function c(C){return i.bindVertexArray(C)}function u(C){return i.deleteVertexArray(C)}function h(C,P,G,L){let N=L.wireframe===!0,I=n[P.id];I===void 0&&(I={},n[P.id]=I);let O=C.isInstancedMesh===!0?C.id:0,W=I[O];W===void 0&&(W={},I[O]=W);let B=W[G.id];B===void 0&&(B={},W[G.id]=B);let z=B[N];return z===void 0&&(z=d(l()),B[N]=z),z}function d(C){let P=[],G=[],L=[];for(let N=0;N<e;N++)P[N]=0,G[N]=0,L[N]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:P,enabledAttributes:G,attributeDivisors:L,object:C,attributes:{},index:null}}function f(C,P,G,L){let N=r.attributes,I=P.attributes,O=0,W=G.getAttributes();for(let B in W)if(W[B].location>=0){let H=N[B],J=I[B];if(J===void 0&&(B==="instanceMatrix"&&C.instanceMatrix&&(J=C.instanceMatrix),B==="instanceColor"&&C.instanceColor&&(J=C.instanceColor)),H===void 0||H.attribute!==J||J&&H.data!==J.data)return!0;O++}return r.attributesNum!==O||r.index!==L}function m(C,P,G,L){let N={},I=P.attributes,O=0,W=G.getAttributes();for(let B in W)if(W[B].location>=0){let H=I[B];H===void 0&&(B==="instanceMatrix"&&C.instanceMatrix&&(H=C.instanceMatrix),B==="instanceColor"&&C.instanceColor&&(H=C.instanceColor));let J={};J.attribute=H,H&&H.data&&(J.data=H.data),N[B]=J,O++}r.attributes=N,r.attributesNum=O,r.index=L}function v(){let C=r.newAttributes;for(let P=0,G=C.length;P<G;P++)C[P]=0}function g(C){p(C,0)}function p(C,P){let G=r.newAttributes,L=r.enabledAttributes,N=r.attributeDivisors;G[C]=1,L[C]===0&&(i.enableVertexAttribArray(C),L[C]=1),N[C]!==P&&(i.vertexAttribDivisor(C,P),N[C]=P)}function y(){let C=r.newAttributes,P=r.enabledAttributes;for(let G=0,L=P.length;G<L;G++)P[G]!==C[G]&&(i.disableVertexAttribArray(G),P[G]=0)}function M(C,P,G,L,N,I,O){O===!0?i.vertexAttribIPointer(C,P,G,N,I):i.vertexAttribPointer(C,P,G,L,N,I)}function _(C,P,G,L){v();let N=L.attributes,I=G.getAttributes(),O=P.defaultAttributeValues;for(let W in I){let B=I[W];if(B.location>=0){let z=N[W];if(z===void 0&&(W==="instanceMatrix"&&C.instanceMatrix&&(z=C.instanceMatrix),W==="instanceColor"&&C.instanceColor&&(z=C.instanceColor)),z!==void 0){let H=z.normalized,J=z.itemSize,rt=t.get(z);if(rt===void 0)continue;let k=rt.buffer,Y=rt.type,Z=rt.bytesPerElement,lt=Y===i.INT||Y===i.UNSIGNED_INT||z.gpuType===da;if(z.isInterleavedBufferAttribute){let q=z.data,K=q.isInterleavedBuffer===!0?q.stride:q.itemSize,tt=z.offset;if(q.isInstancedInterleavedBuffer||q.isInstancedBufferAttribute){for(let et=0;et<B.locationSize;et++)p(B.location+et,q.meshPerAttribute);C.isInstancedMesh!==!0&&L._maxInstanceCount===void 0&&(L._maxInstanceCount=q.meshPerAttribute*q.count)}else for(let et=0;et<B.locationSize;et++)g(B.location+et);i.bindBuffer(i.ARRAY_BUFFER,k);for(let et=0;et<B.locationSize;et++)M(B.location+et,J/B.locationSize,Y,H,K*Z,(tt+J/B.locationSize*et)*Z,lt)}else{if(z.isInstancedBufferAttribute){for(let q=0;q<B.locationSize;q++)p(B.location+q,z.meshPerAttribute);C.isInstancedMesh!==!0&&L._maxInstanceCount===void 0&&(L._maxInstanceCount=z.meshPerAttribute*z.count)}else for(let q=0;q<B.locationSize;q++)g(B.location+q);i.bindBuffer(i.ARRAY_BUFFER,k);for(let q=0;q<B.locationSize;q++)M(B.location+q,J/B.locationSize,Y,H,J*Z,J/B.locationSize*q*Z,lt)}}else if(O!==void 0){let H=O[W];if(H!==void 0)switch(H.length){case 2:i.vertexAttrib2fv(B.location,H);break;case 3:i.vertexAttrib3fv(B.location,H);break;case 4:i.vertexAttrib4fv(B.location,H);break;default:i.vertexAttrib1fv(B.location,H)}}}}y()}function A(){E();for(let C in n){let P=n[C];for(let G in P){let L=P[G];for(let N in L){let I=L[N];for(let O in I)u(I[O].object),delete I[O];delete L[N]}}delete n[C]}}function b(C){if(n[C.id]===void 0)return;let P=n[C.id];for(let G in P){let L=P[G];for(let N in L){let I=L[N];for(let O in I)u(I[O].object),delete I[O];delete L[N]}}delete n[C.id]}function x(C){for(let P in n){let G=n[P];for(let L in G){let N=G[L];if(N[C.id]===void 0)continue;let I=N[C.id];for(let O in I)u(I[O].object),delete I[O];delete N[C.id]}}}function S(C){for(let P in n){let G=n[P],L=C.isInstancedMesh===!0?C.id:0,N=G[L];if(N!==void 0){for(let I in N){let O=N[I];for(let W in O)u(O[W].object),delete O[W];delete N[I]}delete G[L],Object.keys(G).length===0&&delete n[P]}}}function E(){R(),o=!0,r!==s&&(r=s,c(r.object))}function R(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:a,reset:E,resetDefaultState:R,dispose:A,releaseStatesOfGeometry:b,releaseStatesOfObject:S,releaseStatesOfProgram:x,initAttributes:v,enableAttribute:g,disableUnusedAttributes:y}}function wg(i,t,e){let n;function s(l){n=l}function r(l,c){i.drawArrays(n,l,c),e.update(c,n,1)}function o(l,c,u){u!==0&&(i.drawArraysInstanced(n,l,c,u),e.update(c,n,u))}function a(l,c,u){if(u===0)return;t.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,l,0,c,0,u);let d=0;for(let f=0;f<u;f++)d+=c[f];e.update(d,n,1)}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=a}function Tg(i,t,e,n){let s;function r(){if(s!==void 0)return s;if(t.has("EXT_texture_filter_anisotropic")===!0){let x=t.get("EXT_texture_filter_anisotropic");s=i.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(x){return!(x!==Nn&&n.convert(x)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(x){let S=x===Dn&&(t.has("EXT_color_buffer_half_float")||t.has("EXT_color_buffer_float"));return!(x!==un&&x!==An&&!S&&n.convert(x)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE))}function l(x){if(x==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";x="mediump"}return x==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=e.precision!==void 0?e.precision:"highp",u=l(c);u!==c&&(Jt("WebGLRenderer:",c,"not supported, using",u,"instead."),c=u);let h=e.reversedDepthBuffer===!0&&t.has("EXT_clip_control"),d=e.logarithmicDepthBuffer===!0&&h===!1;e.reversedDepthBuffer===!0&&h===!1&&Jt("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer."),e.logarithmicDepthBuffer===!0&&h===!0&&Jt("WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.");let f=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),m=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),v=i.getParameter(i.MAX_TEXTURE_SIZE),g=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),p=i.getParameter(i.MAX_VERTEX_ATTRIBS),y=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),M=i.getParameter(i.MAX_VARYING_VECTORS),_=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),A=i.getParameter(i.MAX_SAMPLES),b=i.getParameter(i.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:l,textureFormatReadable:o,textureTypeReadable:a,precision:c,logarithmicDepthBuffer:d,reversedDepthBuffer:h,maxTextures:f,maxVertexTextures:m,maxTextureSize:v,maxCubemapSize:g,maxAttributes:p,maxVertexUniforms:y,maxVaryings:M,maxFragmentUniforms:_,maxSamples:A,samples:b}}function Eg(i){let t=this,e=null,n=0,s=!1,r=!1,o=new Rn,a=new ee,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(h,d){let f=h.length!==0||d||n!==0||s;return s=d,n=h.length,f},this.beginShadows=function(){r=!0,u(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(h,d){e=u(h,d,0)},this.setState=function(h,d,f){let m=h.clippingPlanes,v=h.clipIntersection,g=h.clipShadows,p=i.get(h);if(!s||m===null||m.length===0||r&&!g)r?u(null):c();else{let y=r?0:n,M=y*4,_=p.clippingState||null;l.value=_,_=u(m,d,M,f);for(let A=0;A!==M;++A)_[A]=e[A];p.clippingState=_,this.numIntersection=v?this.numPlanes:0,this.numPlanes+=y}};function c(){l.value!==e&&(l.value=e,l.needsUpdate=n>0),t.numPlanes=n,t.numIntersection=0}function u(h,d,f,m){let v=h!==null?h.length:0,g=null;if(v!==0){if(g=l.value,m!==!0||g===null){let p=f+v*4,y=d.matrixWorldInverse;a.getNormalMatrix(y),(g===null||g.length<p)&&(g=new Float32Array(p));for(let M=0,_=f;M!==v;++M,_+=4)o.copy(h[M]).applyMatrix4(y,a),o.normal.toArray(g,_),g[_+3]=o.constant}l.value=g,l.needsUpdate=!0}return t.numPlanes=v,t.numIntersection=0,g}}var Dr=class extends gn{constructor(t=1,e={}){super(t,t,e),this.isWebGLCubeRenderTarget=!0;let n={width:t,height:t,depth:1},s=[n,n,n,n,n,n];this.texture=new cr(s),this._setTextureOptions(e),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(t,e){this.texture.type=e.type,this.texture.colorSpace=e.colorSpace,this.texture.generateMipmaps=e.generateMipmaps,this.texture.minFilter=e.minFilter,this.texture.magFilter=e.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new Ms(5,5,5),r=new ln({name:"CubemapFromEquirect",uniforms:qi(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:sn,blending:Hi});r.uniforms.tEquirect.value=e;let o=new Ye(s,r),a=e.minFilter;return e.minFilter===ci&&(e.minFilter=nn),new As(1,10,this).update(t,o),e.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(t,e=!0,n=!0,s=!0){let r=t.getRenderTarget();for(let o=0;o<6;o++)t.setRenderTarget(this,o),t.clear(e,n,s);t.setRenderTarget(r)}},Th=256,Cg=3,Ig=20,$h=256,Zh=16,Rg=3,Pg=new F,Lg=new yt,Qa=class i{constructor(t){this._renderer=t,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new As(1,10,null),this._boxMesh=new Ye(new Ms(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(t,e=0,n=.1,s=100,r={}){let{size:o=256,position:a=Pg}=r,l=this._renderer;this._setSize(o);let c=this._allocateTarget(),u=this._getSourceTarget(!0);e>0&&(u.texture.mipmapsAutoUpdate=!1);let h=l.autoClear,d=l.autoClearColor,f=l.autoClearDepth,m=l.autoClearStencil,v=t.background;l.autoClear=!0,l.autoClearColor=!0,l.autoClearDepth=!0,l.autoClearStencil=!0,v===null&&(t.background=l.getClearColor(Lg));let g=new As(n,s,u);return g.position.copy(a),g.update(l,t),l.autoClear=h,l.autoClearColor=d,l.autoClearDepth=f,l.autoClearStencil=m,t.background=v,e>0&&(u.texture.mipmapsAutoUpdate=!0,this._blur(c,e)),this._applyPMREM(c),c}fromEquirectangular(t,e=null){return this._fromTexture(t,e)}fromCubemap(t,e=null){return this._fromTexture(t,e)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Ih(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Ch(),this._compileMaterial(this._equirectMaterial))}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._boxMesh.geometry.dispose()}static lodToRoughness(t,e){return e>0?1-Math.sqrt(1-t/e):0}_setSize(t){this._cubeSize=Math.max(Th,xc(t))}_fromTexture(t,e){t.mapping===Xi||t.mapping===Ts?this._setSize(t.image.length===0?Th:t.image[0].width||t.image[0].image.width):this._setSize(t.image.width/4);let n=e||this._allocateTarget();return this._textureToCubemap(t),this._applyPMREM(n),n}_allocateTarget(){let t=this._cubeSize,e=Eh(t,!1,!1),n=Math.log2(t)-Cg;for(let s=0;s<=n;s++)e.texture.mipmaps.push({width:t>>s,height:t>>s});return e.texture.name="PMREM",e.texture.isPMREMTexture=!0,e}_getSourceTarget(t=!1){let e=this._cubeSize,n=this._sourceTarget;return(n===null||n.width!==e||t&&n.depthBuffer===!1)&&(n!==null&&n.dispose(),this._sourceTarget=Eh(e,!0,t)),this._sourceTarget}_compileMaterial(t){this._boxMesh.material=t,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(t,e,n){let s=this._boxMesh,r=this._cubeCamera;s.material=n,r.renderTarget=t,r.activeMipmapLevel=e;let o=t.width>>e;t.viewport.set(0,0,o,o),r.update(this._renderer,s),t.viewport.set(0,0,t.width,t.height)}_textureToCubemap(t){let e;t.mapping===Xi||t.mapping===Ts?(this._cubemapMaterial===null&&(this._cubemapMaterial=Ih()),e=this._cubemapMaterial,e.uniforms.flipEnvMap.value=t.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=Ch()),e=this._equirectMaterial),e.uniforms.envMap.value=t,this._renderCube(this._getSourceTarget(),0,e)}_applyPMREM(t){this._ggxMaterial===null&&(this._ggxMaterial=Ug(),this._integrationMaterial=Dg());let e=this._cubeSize,n=t.texture.mipmaps.length-1,s=this._ggxMaterial.uniforms;s.envMap.value=this._sourceTarget.texture;let r=this._integrationMaterial.uniforms;r.envMap.value=this._sourceTarget.texture,r.sourceLod.value=Math.log2(e/Zh);for(let o=0;o<=n;o++){let a=i.lodToRoughness(o,n);if(o>n-Rg)r.roughness.value=a,this._renderCube(t,o,this._integrationMaterial);else{let l=a>0?Math.log2(e)+.5*Math.log2(6/($h*Math.pow(a,4)))+.5:0;s.roughness.value=a,s.lodBias.value=l,this._renderCube(t,o,this._ggxMaterial)}}}_blur(t,e){this._blurMaterial===null&&(this._blurMaterial=Ng());let n=this._blurMaterial,s=n.uniforms,r=this._sourceTarget;s.sigma.value=Math.min(e,Math.PI)/Math.SQRT2,s.envMap.value=r.texture,this._renderCube(t,0,n),s.envMap.value=t.texture,this._renderCube(r,0,n)}};function Eh(i,t,e){return new Dr(i,{minFilter:ci,generateMipmaps:t,type:Dn,colorSpace:Js,depthBuffer:e})}function Nr(i,t,e){return new ln({name:i,uniforms:t,vertexShader:oe.cube_vert,fragmentShader:e,side:sn,blending:Hi,depthTest:!1,depthWrite:!1})}function Ug(){return Nr("PMREMGGXConvolution",{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${$h}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Dg(){return Nr("PMREMGGXIntegration",{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:Zh}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Ng(){return Nr("PMREMSphericalGaussianBlur",{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${Ig}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function Ch(){return Nr("PMREMEquirectangularToCubemap",{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function Ih(){return Nr("PMREMCubemapToCubemap",{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function Fg(i){let t=new WeakMap,e=new WeakMap,n=null;function s(d,f=!1){return d==null?null:f?o(d):r(d)}function r(d){if(d&&d.isTexture){let f=d.mapping;if(f===ca||f===ua)if(t.has(d)){let m=t.get(d).texture;return a(m,d.mapping)}else{let m=d.image;if(m&&m.height>0){let v=new Dr(m.height);return v.fromEquirectangularTexture(i,d),t.set(d,v),d.addEventListener("dispose",c),a(v.texture,d.mapping)}else return null}}return d}function o(d){if(d&&d.isTexture&&d.isPMREMTexture!==!0){let f=d.mapping,m=f===ca||f===ua,v=f===Xi||f===Ts;if(m||v){let g=e.get(d),p=g!==void 0?g.texture.pmremVersion:0;if(d.isRenderTargetTexture&&d.pmremVersion!==p)return n===null&&(n=new Qa(i)),g=m?n.fromEquirectangular(d,g):n.fromCubemap(d,g),g.texture.pmremVersion=d.pmremVersion,e.set(d,g),g.texture;if(g!==void 0)return g.texture;{let y=d.image;return m&&y&&y.height>0||v&&y&&l(y)?(n===null&&(n=new Qa(i)),g=m?n.fromEquirectangular(d):n.fromCubemap(d),g.texture.pmremVersion=d.pmremVersion,e.set(d,g),d.addEventListener("dispose",u),g.texture):null}}}return d}function a(d,f){return f===ca?d.mapping=Xi:f===ua&&(d.mapping=Ts),d}function l(d){let f=0,m=6;for(let v=0;v<m;v++)d[v]!==void 0&&f++;return f===m}function c(d){let f=d.target;f.removeEventListener("dispose",c);let m=t.get(f);m!==void 0&&(t.delete(f),m.dispose())}function u(d){let f=d.target;f.removeEventListener("dispose",u);let m=e.get(f);m!==void 0&&(e.delete(f),m.dispose())}function h(){t=new WeakMap,e=new WeakMap,n!==null&&(n.dispose(),n=null)}return{get:s,dispose:h}}function Og(i){let t={};function e(n){if(t[n]!==void 0)return t[n];let s=i.getExtension(n);return t[n]=s,s}return{has:function(n){return e(n)!==null},init:function(){e("EXT_color_buffer_float"),e("WEBGL_clip_cull_distance"),e("OES_texture_float_linear"),e("EXT_color_buffer_half_float"),e("WEBGL_multisampled_render_to_texture"),e("WEBGL_render_shared_exponent")},get:function(n){let s=e(n);return s===null&&Xs("WebGLRenderer: "+n+" extension not supported."),s}}}function Bg(i,t,e,n){let s={},r=new WeakMap,o=new FinalizationRegistry(m=>delete s[m]);function a(m){l(m.target)}function l(m){m.index!==null&&t.remove(m.index);for(let g in m.attributes)t.remove(m.attributes[g]);m.removeEventListener("dispose",a),delete s[m.id],o.unregister(m);let v=r.get(m);v&&(t.remove(v),r.delete(m)),n.releaseStatesOfGeometry(m),m.isInstancedBufferGeometry===!0&&delete m._maxInstanceCount,e.memory.geometries--}function c(m,v){return s[v.id]!==void 0||(v.addEventListener("dispose",a),s[v.id]=new WeakRef(v),o.register(v,v.id,v),e.memory.geometries++),v}function u(m){let v=m.attributes;for(let g in v)t.update(v[g],i.ARRAY_BUFFER)}function h(m){let v=m.index,g=m.attributes.position,p=0;if(g===void 0)return;let y=v!==null?v.array.length:g.array.length/3-1,M=g.count>=65535?rr:sr,_=new M(Math.ceil(y/3)*6,1),A=_.array;if(v!==null){let x=v.array;p=v.version;for(let S=0,E=0;S<y;S+=3){let R=x[S+0],C=x[S+1],P=x[S+2];A[E++]=R,A[E++]=C,A[E++]=C,A[E++]=P,A[E++]=P,A[E++]=R}}else{p=g.version;for(let x=0,S=0;x<y;x+=3){let E=x+0,R=x+1,C=x+2;A[S++]=E,A[S++]=R,A[S++]=R,A[S++]=C,A[S++]=C,A[S++]=E}}_.version=p;let b=r.get(m);b&&t.remove(b),r.set(m,_)}function d(m){let v=r.get(m);if(v){let g=m.index;g!==null&&v.version<g.version&&h(m)}else h(m);return r.get(m)}function f(){for(let m in s){let v=s[m].deref();v!==void 0&&l(v)}}return{get:c,update:u,getWireframeAttribute:d,dispose:f}}function kg(i,t,e){let n;function s(h){n=h}let r,o;function a(h){r=h.type,o=h.bytesPerElement}function l(h,d){i.drawElements(n,d,r,h*o),e.update(d,n,1)}function c(h,d,f){f!==0&&(i.drawElementsInstanced(n,d,r,h*o,f),e.update(d,n,f))}function u(h,d,f){if(f===0)return;t.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,d,0,r,h,0,f);let v=0;for(let g=0;g<f;g++)v+=d[g];e.update(v,n,1)}this.setMode=s,this.setIndex=a,this.render=l,this.renderInstances=c,this.renderMultiDraw=u}function zg(i){let t={geometries:0,textures:0},e={frame:0,calls:0,triangles:0,points:0,lines:0};function n(r,o,a){switch(e.calls++,o){case i.TRIANGLES:e.triangles+=a*(r/3);break;case i.LINES:e.lines+=a*(r/2);break;case i.LINE_STRIP:e.lines+=a*(r-1);break;case i.LINE_LOOP:e.lines+=a*r;break;case i.POINTS:e.points+=a*r;break;default:te("WebGLInfo: Unknown draw mode:",o);break}}function s(){e.calls=0,e.triangles=0,e.points=0,e.lines=0}return{memory:t,render:e,programs:null,autoReset:!0,reset:s,update:n}}function Vg(i,t,e){let n=new WeakMap,s=new Ce;function r(o,a,l){let c=o.morphTargetInfluences,u=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,h=u!==void 0?u.length:0,d=n.get(a);if(d===void 0||d.count!==h){let E=function(){x.dispose(),n.delete(a),a.removeEventListener("dispose",E)};d!==void 0&&d.texture.dispose();let f=a.morphAttributes.position!==void 0,m=a.morphAttributes.normal!==void 0,v=a.morphAttributes.color!==void 0,g=a.morphAttributes.position||[],p=a.morphAttributes.normal||[],y=a.morphAttributes.color||[],M=0;f===!0&&(M=1),m===!0&&(M=2),v===!0&&(M=3);let _=a.attributes.position.count*M,A=1;_>t.maxTextureSize&&(A=Math.ceil(_/t.maxTextureSize),_=t.maxTextureSize);let b=new Float32Array(_*A*4*h),x=new tr(b,_,A,h);x.type=An,x.needsUpdate=!0;let S=M*4;for(let R=0;R<h;R++){let C=g[R],P=p[R],G=y[R],L=_*A*4*R;for(let N=0;N<C.count;N++){let I=N*S;f===!0&&(s.fromBufferAttribute(C,N),b[L+I+0]=s.x,b[L+I+1]=s.y,b[L+I+2]=s.z,b[L+I+3]=0),m===!0&&(s.fromBufferAttribute(P,N),b[L+I+4]=s.x,b[L+I+5]=s.y,b[L+I+6]=s.z,b[L+I+7]=0),v===!0&&(s.fromBufferAttribute(G,N),b[L+I+8]=s.x,b[L+I+9]=s.y,b[L+I+10]=s.z,b[L+I+11]=G.itemSize===4?s.w:1)}}d={count:h,texture:x,size:new Yt(_,A)},n.set(a,d),a.addEventListener("dispose",E)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)l.getUniforms().setValue(i,"morphTexture",o.morphTexture,e);else{let f=0;for(let v=0;v<c.length;v++)f+=c[v];let m=a.morphTargetsRelative?1:1-f;l.getUniforms().setValue(i,"morphTargetBaseInfluence",m),l.getUniforms().setValue(i,"morphTargetInfluences",c)}l.getUniforms().setValue(i,"morphTargetsTexture",d.texture,e),l.getUniforms().setValue(i,"morphTargetsTextureSize",d.size)}return{update:r}}function Gg(i,t,e,n,s){let r=new WeakMap;function o(c){let u=s.render.frame,h=c.geometry,d=t.get(c,h);if(r.get(d)!==u&&(t.update(d),r.set(d,u)),c.isInstancedMesh&&(c.hasEventListener("dispose",l)===!1&&c.addEventListener("dispose",l),r.get(c)!==u&&(e.update(c.instanceMatrix,i.ARRAY_BUFFER),c.instanceColor!==null&&e.update(c.instanceColor,i.ARRAY_BUFFER),r.set(c,u))),c.isSkinnedMesh){let f=c.skeleton;r.get(f)!==u&&(f.update(),r.set(f,u))}return d}function a(){r=new WeakMap}function l(c){let u=c.target;u.removeEventListener("dispose",l),n.releaseStatesOfObject(u),e.remove(u.instanceMatrix),u.instanceColor!==null&&e.remove(u.instanceColor)}return{update:o,dispose:a}}var Hg={[Jl]:"LINEAR_TONE_MAPPING",[Ql]:"REINHARD_TONE_MAPPING",[jl]:"CINEON_TONE_MAPPING",[tc]:"ACES_FILMIC_TONE_MAPPING",[nc]:"AGX_TONE_MAPPING",[ic]:"NEUTRAL_TONE_MAPPING",[ec]:"CUSTOM_TONE_MAPPING"};function Wg(i,t,e,n,s,r){let o=new gn(t,e,{type:i,depthBuffer:s,stencilBuffer:r,samples:n?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),a=null,l=null,c=null,u=new ye;u.setAttribute("position",new ge([-1,3,0,-1,-1,0,3,-1,0],3)),u.setAttribute("uv",new ge([0,2,0,0,2,0],2));let h=new Ko({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),d=new Ye(u,h),f=new Sr(-1,1,1,-1,0,1),m=null,v=null,g=!1,p,y=null,M=[],_=!1;this.setSize=function(A,b){o.setSize(A,b),a!==null&&a.setSize(A,b),l!==null&&l.setSize(A,b);for(let x=0;x<M.length;x++){let S=M[x];S.setSize&&S.setSize(A,b)}},this.setEffects=function(A){M=A,_=M.length>0&&M[0].isRenderPass===!0;let b=o.width,x=o.height;M.length>0&&a===null&&(a=new gn(b,x,{type:Dn,depthBuffer:!1,stencilBuffer:!1}),l=new gn(b,x,{type:Dn,depthBuffer:!1,stencilBuffer:!1}));let S=s===!0&&M.some(E=>E.needsDepthTexture===!0);S!==(o.depthTexture!==null)&&(S===!0&&c===null&&(c=new ai(b,x),r===!0&&(c.format=ui,c.type=Yi)),o.dispose(),o.depthTexture=S?c:null,o.resolveDepthBuffer=S,o.storeMultisampledDepthBuffer=S);for(let E=0;E<M.length;E++){let R=M[E];R.setSize&&R.setSize(b,x),S&&R.needsDepthTexture===!0&&R.setDepthTexture&&R.setDepthTexture(c)}},this.begin=function(A,b){if(g||A.toneMapping===Kn&&M.length===0)return!1;if(y=b,b!==null){let x=b.width,S=b.height;(o.width!==x||o.height!==S)&&this.setSize(x,S)}return _===!1&&A.setRenderTarget(o),p=A.toneMapping,A.toneMapping=Kn,!0},this.hasRenderPass=function(){return _},this.end=function(A,b){A.toneMapping=p,g=!0;let x=o,S=a;for(let E=0;E<M.length;E++){let R=M[E];R.enabled!==!1&&(R.render(A,S,x,b),R.needsSwap!==!1&&(x=S,S=S===a?l:a))}if(m!==A.outputColorSpace||v!==A.toneMapping){m=A.outputColorSpace,v=A.toneMapping,h.defines={},he.getTransfer(m)===Se&&(h.defines.SRGB_TRANSFER="");let E=Hg[v];E&&(h.defines[E]=""),h.needsUpdate=!0}h.uniforms.tDiffuse.value=x.texture,A.setRenderTarget(y),A.render(d,f),y=null,g=!1},this.isCompositing=function(){return g},this.dispose=function(){o.dispose(),a!==null&&a.dispose(),l!==null&&l.dispose(),u.dispose(),h.dispose()}}var Jh=new on,Qh=new ai(1,1),jh=new ur(1),td=new tr,ed=new No,nd=new cr,Rh=[],Ph=[],Lh=new Float32Array(16),Uh=new Float32Array(9),Dh=new Float32Array(4);function Rs(i,t,e){let n=i[0];if(n<=0||n>0)return i;let s=t*e,r=Rh[s];if(r===void 0&&(r=new Float32Array(s),Rh[s]=r),t!==0){n.toArray(r,0);for(let o=1,a=0;o!==t;++o)a+=e,i[o].toArray(r,a)}return r}function Oe(i,t){if(i.length!==t.length)return!1;for(let e=0,n=i.length;e<n;e++)if(i[e]!==t[e])return!1;return!0}function Be(i,t){for(let e=0,n=t.length;e<n;e++)i[e]=t[e]}function tl(i,t){let e=Ph[t];e===void 0&&(e=new Int32Array(t),Ph[t]=e);for(let n=0;n!==t;++n)e[n]=i.allocateTextureUnit();return e}function Xg(i,t){let e=this.cache;e[0]!==t&&(i.uniform1f(this.addr,t),e[0]=t)}function Yg(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2f(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(Oe(e,t))return;i.uniform2fv(this.addr,t),Be(e,t)}}function qg(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3f(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else if(t.r!==void 0)(e[0]!==t.r||e[1]!==t.g||e[2]!==t.b)&&(i.uniform3f(this.addr,t.r,t.g,t.b),e[0]=t.r,e[1]=t.g,e[2]=t.b);else{if(Oe(e,t))return;i.uniform3fv(this.addr,t),Be(e,t)}}function Kg(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4f(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(Oe(e,t))return;i.uniform4fv(this.addr,t),Be(e,t)}}function $g(i,t){let e=this.cache,n=t.elements;if(n===void 0){if(Oe(e,t))return;i.uniformMatrix2fv(this.addr,!1,t),Be(e,t)}else{if(Oe(e,n))return;Dh.set(n),i.uniformMatrix2fv(this.addr,!1,Dh),Be(e,n)}}function Zg(i,t){let e=this.cache,n=t.elements;if(n===void 0){if(Oe(e,t))return;i.uniformMatrix3fv(this.addr,!1,t),Be(e,t)}else{if(Oe(e,n))return;Uh.set(n),i.uniformMatrix3fv(this.addr,!1,Uh),Be(e,n)}}function Jg(i,t){let e=this.cache,n=t.elements;if(n===void 0){if(Oe(e,t))return;i.uniformMatrix4fv(this.addr,!1,t),Be(e,t)}else{if(Oe(e,n))return;Lh.set(n),i.uniformMatrix4fv(this.addr,!1,Lh),Be(e,n)}}function Qg(i,t){let e=this.cache;e[0]!==t&&(i.uniform1i(this.addr,t),e[0]=t)}function jg(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2i(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(Oe(e,t))return;i.uniform2iv(this.addr,t),Be(e,t)}}function t0(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3i(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(Oe(e,t))return;i.uniform3iv(this.addr,t),Be(e,t)}}function e0(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4i(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(Oe(e,t))return;i.uniform4iv(this.addr,t),Be(e,t)}}function n0(i,t){let e=this.cache;e[0]!==t&&(i.uniform1ui(this.addr,t),e[0]=t)}function i0(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2ui(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(Oe(e,t))return;i.uniform2uiv(this.addr,t),Be(e,t)}}function s0(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3ui(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(Oe(e,t))return;i.uniform3uiv(this.addr,t),Be(e,t)}}function r0(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4ui(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(Oe(e,t))return;i.uniform4uiv(this.addr,t),Be(e,t)}}function el(i){return i.version===0&&(i.compareFunction=fc,i.needsUpdate=!0),i}function o0(i,t,e){let n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_2D_SHADOW?r=el(Qh):r=Jh,e.setTexture2D(t||r,s)}function a0(i,t,e){let n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),e.setTexture3D(t||ed,s)}function l0(i,t,e){let n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_CUBE_SHADOW?r=el(jh):r=nd,e.setTextureCube(t||r,s)}function c0(i,t,e){let n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),e.setTexture2DArray(t||td,s)}function u0(i){switch(i){case 5126:return Xg;case 35664:return Yg;case 35665:return qg;case 35666:return Kg;case 35674:return $g;case 35675:return Zg;case 35676:return Jg;case 5124:case 35670:return Qg;case 35667:case 35671:return jg;case 35668:case 35672:return t0;case 35669:case 35673:return e0;case 5125:return n0;case 36294:return i0;case 36295:return s0;case 36296:return r0;case 35678:case 36198:case 36298:case 36306:case 35682:return o0;case 35679:case 36299:case 36307:return a0;case 35680:case 36300:case 36308:case 36293:return l0;case 36289:case 36303:case 36311:case 36292:return c0}}function h0(i,t){i.uniform1fv(this.addr,t)}function d0(i,t){let e=Rs(t,this.size,2);i.uniform2fv(this.addr,e)}function f0(i,t){let e=Rs(t,this.size,3);i.uniform3fv(this.addr,e)}function p0(i,t){let e=Rs(t,this.size,4);i.uniform4fv(this.addr,e)}function m0(i,t){let e=Rs(t,this.size,4);i.uniformMatrix2fv(this.addr,!1,e)}function g0(i,t){let e=Rs(t,this.size,9);i.uniformMatrix3fv(this.addr,!1,e)}function x0(i,t){let e=Rs(t,this.size,16);i.uniformMatrix4fv(this.addr,!1,e)}function v0(i,t){i.uniform1iv(this.addr,t)}function _0(i,t){i.uniform2iv(this.addr,t)}function y0(i,t){i.uniform3iv(this.addr,t)}function M0(i,t){i.uniform4iv(this.addr,t)}function S0(i,t){i.uniform1uiv(this.addr,t)}function b0(i,t){i.uniform2uiv(this.addr,t)}function A0(i,t){i.uniform3uiv(this.addr,t)}function w0(i,t){i.uniform4uiv(this.addr,t)}function T0(i,t,e){let n=this.cache,s=t.length,r=tl(e,s);Oe(n,r)||(i.uniform1iv(this.addr,r),Be(n,r));let o;this.type===i.SAMPLER_2D_SHADOW?o=el(Qh):o=Jh;for(let a=0;a!==s;++a)e.setTexture2D(t[a]||o,r[a])}function E0(i,t,e){let n=this.cache,s=t.length,r=tl(e,s);Oe(n,r)||(i.uniform1iv(this.addr,r),Be(n,r));for(let o=0;o!==s;++o)e.setTexture3D(t[o]||ed,r[o])}function C0(i,t,e){let n=this.cache,s=t.length,r=tl(e,s);Oe(n,r)||(i.uniform1iv(this.addr,r),Be(n,r));let o;this.type===i.SAMPLER_CUBE_SHADOW?o=el(jh):o=nd;for(let a=0;a!==s;++a)e.setTextureCube(t[a]||o,r[a])}function I0(i,t,e){let n=this.cache,s=t.length,r=tl(e,s);Oe(n,r)||(i.uniform1iv(this.addr,r),Be(n,r));for(let o=0;o!==s;++o)e.setTexture2DArray(t[o]||td,r[o])}function R0(i){switch(i){case 5126:return h0;case 35664:return d0;case 35665:return f0;case 35666:return p0;case 35674:return m0;case 35675:return g0;case 35676:return x0;case 5124:case 35670:return v0;case 35667:case 35671:return _0;case 35668:case 35672:return y0;case 35669:case 35673:return M0;case 5125:return S0;case 36294:return b0;case 36295:return A0;case 36296:return w0;case 35678:case 36198:case 36298:case 36306:case 35682:return T0;case 35679:case 36299:case 36307:return E0;case 35680:case 36300:case 36308:case 36293:return C0;case 36289:case 36303:case 36311:case 36292:return I0}}var Tc=class{constructor(t,e,n){this.id=t,this.addr=n,this.cache=[],this.type=e.type,this.setValue=u0(e.type)}},Ec=class{constructor(t,e,n){this.id=t,this.addr=n,this.cache=[],this.type=e.type,this.size=e.size,this.setValue=R0(e.type)}},Cc=class{constructor(t){this.id=t,this.seq=[],this.map={}}setValue(t,e,n){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(t,e[a.id],n)}}},Ac=/(\w+)(\])?(\[|\.)?/g;function Nh(i,t){i.seq.push(t),i.map[t.id]=t}function P0(i,t,e){let n=i.name,s=n.length;for(Ac.lastIndex=0;;){let r=Ac.exec(n),o=Ac.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){Nh(e,c===void 0?new Tc(a,i,t):new Ec(a,i,t));break}else{let h=e.map[a];h===void 0&&(h=new Cc(a),Nh(e,h)),e=h}}}var Is=class{constructor(t,e){this.seq=[],this.map={};let n=t.getProgramParameter(e,t.ACTIVE_UNIFORMS);for(let o=0;o<n;++o){let a=t.getActiveUniform(e,o),l=t.getUniformLocation(e,a.name);P0(a,l,this)}let s=[],r=[];for(let o of this.seq)o.type===t.SAMPLER_2D_SHADOW||o.type===t.SAMPLER_CUBE_SHADOW||o.type===t.SAMPLER_2D_ARRAY_SHADOW?s.push(o):r.push(o);s.length>0&&(this.seq=s.concat(r))}setValue(t,e,n,s){let r=this.map[e];r!==void 0&&r.setValue(t,n,s)}setOptional(t,e,n){let s=e[n];s!==void 0&&this.setValue(t,n,s)}static upload(t,e,n,s){for(let r=0,o=e.length;r!==o;++r){let a=e[r],l=n[a.id];l.needsUpdate!==!1&&a.setValue(t,l.value,s)}}static seqWithValue(t,e){let n=[];for(let s=0,r=t.length;s!==r;++s){let o=t[s];o.id in e&&n.push(o)}return n}};function Fh(i,t,e){let n=i.createShader(t);return i.shaderSource(n,e),i.compileShader(n),n}var L0=37297,U0=0;function D0(i,t){let e=i.split(`
`),n=[],s=Math.max(t-6,0),r=Math.min(t+6,e.length);for(let o=s;o<r;o++){let a=o+1;n.push(`${a===t?">":" "} ${a}: ${e[o]}`)}return n.join(`
`)}var Oh=new ee;function N0(i){he._getMatrix(Oh,he.workingColorSpace,i);let t=`mat3( ${Oh.elements.map(e=>e.toFixed(4))} )`;switch(he.getTransfer(i)){case Qs:return[t,"LinearTransferOETF"];case Se:return[t,"sRGBTransferOETF"];default:return Jt("WebGLProgram: Unsupported color space: ",i),[t,"LinearTransferOETF"]}}function Bh(i,t,e){let n=i.getShaderParameter(t,i.COMPILE_STATUS),r=(i.getShaderInfoLog(t)||"").trim();if(n&&r==="")return"";let o=/ERROR: 0:(\d+)/.exec(r);if(o){let a=parseInt(o[1]);return e.toUpperCase()+`

`+r+`

`+D0(i.getShaderSource(t),a)}else return r}function F0(i,t){let e=N0(t);return[`vec4 ${i}( vec4 value ) {`,`	return ${e[1]}( vec4( ${e[0]} * value.rgb, value.a ) );`,"}"].join(`
`)}var O0={[Jl]:"Linear",[Ql]:"Reinhard",[jl]:"Cineon",[tc]:"ACESFilmic",[nc]:"AgX",[ic]:"Neutral",[ec]:"Custom"};function B0(i,t){let e=O0[t];return e===void 0?(Jt("WebGLProgram: Unsupported toneMapping:",t),"vec3 "+i+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+i+"( vec3 color ) { return "+e+"ToneMapping( color ); }"}var Ja=new F;function k0(){he.getLuminanceCoefficients(Ja);let i=Ja.x.toFixed(4),t=Ja.y.toFixed(4),e=Ja.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${t}, ${e} );`,"	return dot( weights, rgb );","}"].join(`
`)}function z0(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(Ur).join(`
`)}function V0(i){let t=[];for(let e in i){let n=i[e];n!==!1&&t.push("#define "+e+" "+n)}return t.join(`
`)}function G0(i,t){let e={},n=i.getProgramParameter(t,i.ACTIVE_ATTRIBUTES);for(let s=0;s<n;s++){let r=i.getActiveAttrib(t,s),o=r.name,a=1;r.type===i.FLOAT_MAT2&&(a=2),r.type===i.FLOAT_MAT3&&(a=3),r.type===i.FLOAT_MAT4&&(a=4),e[o]={type:r.type,location:i.getAttribLocation(t,o),locationSize:a}}return e}function Ur(i){return i!==""}function kh(i,t){let e=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return i.replace(/NUM_SUN_LIGHTS/g,t.numSunLights).replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,e).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,t.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,t.numLightProbeGrids)}function zh(i,t){return i.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var H0=/^[ \t]*#include +<([\w\d./]+)>/gm;function Ic(i){return i.replace(H0,W0)}function W0(i,t){let e=oe[t];if(e===void 0)throw new Error("THREE.WebGLProgram: Can not resolve #include <"+t+">");return Ic(e)}var X0=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Vh(i){return i.replace(X0,Y0)}function Y0(i,t,e,n){let s="";for(let r=parseInt(t);r<parseInt(e);r++)s+=n.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Gh(i){let t=`precision ${i.precision} float;
	precision ${i.precision} int;
	precision ${i.precision} sampler2D;
	precision ${i.precision} samplerCube;
	precision ${i.precision} sampler3D;
	precision ${i.precision} sampler2DArray;
	precision ${i.precision} sampler2DShadow;
	precision ${i.precision} samplerCubeShadow;
	precision ${i.precision} sampler2DArrayShadow;
	precision ${i.precision} isampler2D;
	precision ${i.precision} isampler3D;
	precision ${i.precision} isamplerCube;
	precision ${i.precision} isampler2DArray;
	precision ${i.precision} usampler2D;
	precision ${i.precision} usampler3D;
	precision ${i.precision} usamplerCube;
	precision ${i.precision} usampler2DArray;
	`;return i.precision==="highp"?t+=`
#define HIGH_PRECISION`:i.precision==="mediump"?t+=`
#define MEDIUM_PRECISION`:i.precision==="lowp"&&(t+=`
#define LOW_PRECISION`),t}var q0={[Ar]:"SHADOWMAP_TYPE_PCF",[ws]:"SHADOWMAP_TYPE_VSM"};function K0(i){return q0[i.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var $0={[Ts]:"ENVMAP_MODE_REFRACTION"};function Z0(i){return i.envMap===!1?"ENVMAP_MODE_REFLECTION":$0[i.envMapMode]||"ENVMAP_MODE_REFLECTION"}var J0={[Zl]:"ENVMAP_BLENDING_MULTIPLY",[sh]:"ENVMAP_BLENDING_MIX",[rh]:"ENVMAP_BLENDING_ADD"};function Q0(i){return i.envMap===!1?"ENVMAP_BLENDING_NONE":J0[i.combine]||"ENVMAP_BLENDING_NONE"}function j0(i,t,e,n){let s=i.getContext(),r=e.defines,o=e.vertexShader,a=e.fragmentShader,l=K0(e),c=e.envMapPMREM===!0?"ENVMAP_TYPE_PMREM":"ENVMAP_TYPE_CUBE",u=Z0(e),h=Q0(e),d=z0(e),f=V0(r),m=s.createProgram(),v,g,p=e.glslVersion?"#version "+e.glslVersion+`
`:"";e.isRawShaderMaterial?(v=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f].filter(Ur).join(`
`),v.length>0&&(v+=`
`),g=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f].filter(Ur).join(`
`),g.length>0&&(g+=`
`)):(v=[Gh(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f,e.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",e.batching?"#define USE_BATCHING":"",e.batchingColor?"#define USE_BATCHING_COLOR":"",e.instancing?"#define USE_INSTANCING":"",e.instancingColor?"#define USE_INSTANCING_COLOR":"",e.instancingMorph?"#define USE_INSTANCING_MORPH":"",e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.map?"#define USE_MAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+u:"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.displacementMap?"#define USE_DISPLACEMENTMAP":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.mapUv?"#define MAP_UV "+e.mapUv:"",e.alphaMapUv?"#define ALPHAMAP_UV "+e.alphaMapUv:"",e.lightMapUv?"#define LIGHTMAP_UV "+e.lightMapUv:"",e.aoMapUv?"#define AOMAP_UV "+e.aoMapUv:"",e.emissiveMapUv?"#define EMISSIVEMAP_UV "+e.emissiveMapUv:"",e.bumpMapUv?"#define BUMPMAP_UV "+e.bumpMapUv:"",e.normalMapUv?"#define NORMALMAP_UV "+e.normalMapUv:"",e.displacementMapUv?"#define DISPLACEMENTMAP_UV "+e.displacementMapUv:"",e.metalnessMapUv?"#define METALNESSMAP_UV "+e.metalnessMapUv:"",e.roughnessMapUv?"#define ROUGHNESSMAP_UV "+e.roughnessMapUv:"",e.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+e.anisotropyMapUv:"",e.clearcoatMapUv?"#define CLEARCOATMAP_UV "+e.clearcoatMapUv:"",e.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+e.clearcoatNormalMapUv:"",e.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+e.clearcoatRoughnessMapUv:"",e.diffuseRoughnessMapUv?"#define DIFFUSE_ROUGHNESSMAP_UV "+e.diffuseRoughnessMapUv:"",e.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+e.iridescenceMapUv:"",e.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+e.iridescenceThicknessMapUv:"",e.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+e.sheenColorMapUv:"",e.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+e.sheenRoughnessMapUv:"",e.specularMapUv?"#define SPECULARMAP_UV "+e.specularMapUv:"",e.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+e.specularColorMapUv:"",e.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+e.specularIntensityMapUv:"",e.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+e.transmissionMapUv:"",e.thicknessMapUv?"#define THICKNESSMAP_UV "+e.thicknessMapUv:"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexNormals?"#define HAS_NORMAL":"",e.vertexColors?"#define USE_COLOR":"",e.vertexAlphas?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.flatShading?"#define FLAT_SHADED":"",e.skinning?"#define USE_SKINNING":"",e.morphTargets?"#define USE_MORPHTARGETS":"",e.morphNormals&&e.flatShading===!1?"#define USE_MORPHNORMALS":"",e.morphColors?"#define USE_MORPHCOLORS":"",e.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+e.morphTextureStride:"",e.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+e.morphTargetsCount:"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+l:"",e.sizeAttenuation?"#define USE_SIZEATTENUATION":"",e.numLightProbes>0?"#define USE_LIGHT_PROBES":"",e.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",e.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Ur).join(`
`),g=[Gh(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f,e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",e.map?"#define USE_MAP":"",e.matcap?"#define USE_MATCAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+c:"",e.envMap?"#define "+u:"",e.envMap?"#define "+h:"",e.envMapPMREM?"#define ENVMAP_MAX_LOD "+e.envMapMaxLod+".0":"",e.envMapPMREM?"#define ENVMAP_SIZE "+e.envMapSize+".0":"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoat?"#define USE_CLEARCOAT":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.diffuseRoughness?"#define USE_DIFFUSE_ROUGHNESS":"",e.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",e.dispersion?"#define USE_DISPERSION":"",e.retroreflection?"#define USE_RETROREFLECTION":"",e.iridescence?"#define USE_IRIDESCENCE":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaTest?"#define USE_ALPHATEST":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.sheen?"#define USE_SHEEN":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexColors||e.instancingColor?"#define USE_COLOR":"",e.vertexAlphas||e.batchingColor?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.gradientMap?"#define USE_GRADIENTMAP":"",e.flatShading?"#define FLAT_SHADED":"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+l:"",e.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",e.numLightProbes>0?"#define USE_LIGHT_PROBES":"",e.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",e.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",e.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",e.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",e.toneMapping!==Kn?"#define TONE_MAPPING":"",e.toneMapping!==Kn?oe.tonemapping_pars_fragment:"",e.toneMapping!==Kn?B0("toneMapping",e.toneMapping):"",e.dithering?"#define DITHERING":"",e.opaque?"#define OPAQUE":"",oe.colorspace_pars_fragment,F0("linearToOutputTexel",e.outputColorSpace),k0(),e.useDepthPacking?"#define DEPTH_PACKING "+e.depthPacking:"",`
`].filter(Ur).join(`
`)),o=Ic(o),o=kh(o,e),o=zh(o,e),a=Ic(a),a=kh(a,e),a=zh(a,e),o=Vh(o),a=Vh(a),e.isRawShaderMaterial!==!0&&(p=`#version 300 es
`,v=[d,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+v,g=["#define varying in",e.glslVersion===pc?"":"layout(location = 0) out highp vec4 pc_fragColor;",e.glslVersion===pc?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+g);let y=p+v+o,M=p+g+a,_=Fh(s,s.VERTEX_SHADER,y),A=Fh(s,s.FRAGMENT_SHADER,M);s.attachShader(m,_),s.attachShader(m,A),e.index0AttributeName!==void 0?s.bindAttribLocation(m,0,e.index0AttributeName):e.hasPositionAttribute===!0&&s.bindAttribLocation(m,0,"position"),s.linkProgram(m);function b(R){if(i.debug.checkShaderErrors){let C=s.getProgramInfoLog(m)||"",P=s.getShaderInfoLog(_)||"",G=s.getShaderInfoLog(A)||"",L=C.trim(),N=P.trim(),I=G.trim(),O=!0,W=!0;if(s.getProgramParameter(m,s.LINK_STATUS)===!1)if(O=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(s,m,_,A);else{let B=Bh(s,_,"vertex"),z=Bh(s,A,"fragment");te("WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(m,s.VALIDATE_STATUS)+`

Material Name: `+R.name+`
Material Type: `+R.type+`

Program Info Log: `+L+`
`+B+`
`+z)}else L!==""?Jt("WebGLProgram: Program Info Log:",L):(N===""||I==="")&&(W=!1);W&&(R.diagnostics={runnable:O,programLog:L,vertexShader:{log:N,prefix:v},fragmentShader:{log:I,prefix:g}})}s.deleteShader(_),s.deleteShader(A),x=new Is(s,m),S=G0(s,m)}let x;this.getUniforms=function(){return x===void 0&&b(this),x};let S;this.getAttributes=function(){return S===void 0&&b(this),S};let E=e.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return E===!1&&(E=s.getProgramParameter(m,L0)),E},this.destroy=function(){n.releaseStatesOfProgram(this),s.deleteProgram(m),this.program=void 0},this.type=e.shaderType,this.name=e.shaderName,this.id=U0++,this.cacheKey=t,this.usedTimes=1,this.program=m,this.vertexShader=_,this.fragmentShader=A,this}var tx=0,Rc=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(t,e,n){let s=this._getShaderCacheForMaterial(t);return s.has(e)===!1&&(s.add(e),e.usedTimes++),s.has(n)===!1&&(s.add(n),n.usedTimes++),this}remove(t){let e=this.materialCache.get(t);for(let n of e)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(t),this}getVertexShaderStage(t){return this._getShaderStage(t.vertexShader)}getFragmentShaderStage(t){return this._getShaderStage(t.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(t){let e=this.materialCache,n=e.get(t);return n===void 0&&(n=new Set,e.set(t,n)),n}_getShaderStage(t){let e=this.shaderCache,n=e.get(t);return n===void 0&&(n=new Pc(t),e.set(t,n)),n}},Pc=class{constructor(t){this.id=tx++,this.code=t,this.usedTimes=0}};function ex(i){return i===Pi||i===Rr||i===Pr}function nx(i,t,e,n,s,r){let o=new er,a=new Rc,l=new Set,c=[],u=new Map,h=n.logarithmicDepthBuffer,d={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function f(x){return l.add(x),x===0?"uv":`uv${x}`}function m(x,S,E,R,C,P){let G=R.fog,L=C.geometry,N=x.isMeshStandardMaterial||x.isMeshLambertMaterial||x.isMeshPhongMaterial?R.environment:null,I=x.isMeshStandardMaterial||x.isMeshLambertMaterial&&!x.envMap||x.isMeshPhongMaterial&&!x.envMap,O=t.get(x.envMap||N,I),W=d[x.type],B=n.precision;x.precision!==null&&(B=n.getMaxPrecision(x.precision),B!==x.precision&&Jt("WebGLProgram.getParameters:",x.precision,"not supported, using",B,"instead."));let z=L.morphAttributes.position||L.morphAttributes.normal||L.morphAttributes.color,H=z!==void 0?z.length:0,J=0;L.morphAttributes.position!==void 0&&(J=1),L.morphAttributes.normal!==void 0&&(J=2),L.morphAttributes.color!==void 0&&(J=3);let rt,k,Y,Z;if(W){let Dt=Zn[W];rt=Dt.vertexShader,k=Dt.fragmentShader}else{rt=x.vertexShader,k=x.fragmentShader;let Dt=a.getVertexShaderStage(x),be=a.getFragmentShaderStage(x);a.update(x,Dt,be),Y=Dt.id,Z=be.id}let lt=i.getRenderTarget(),q=i.state.buffers.depth.getReversed(),K=C.isInstancedMesh===!0,tt=C.isBatchedMesh===!0,et=!!x.map,ct=!!x.matcap,it=!!O,mt=it&&O.isPMREMTexture===!0,gt=!!x.aoMap,st=!!x.lightMap,vt=!!x.bumpMap&&x.wireframe===!1,xt=!!x.normalMap,wt=!!x.displacementMap,Ot=!!x.emissiveMap,Bt=!!x.metalnessMap,Vt=!!x.roughnessMap,Tt=x.anisotropy>0,D=x.clearcoat>0,jt=x.diffuseRoughness>0,Gt=x.dispersion>0,Qt=x.retroreflectivity>0,Mt=x.iridescence>0,Me=x.sheen>0,kt=x.transmission>0,Zt=Tt&&!!x.anisotropyMap,U=D&&!!x.clearcoatMap,w=D&&!!x.clearcoatNormalMap,$=D&&!!x.clearcoatRoughnessMap,_t=jt&&!!x.diffuseRoughnessMap,ft=Mt&&!!x.iridescenceMap,At=Mt&&!!x.iridescenceThicknessMap,Pt=Me&&!!x.sheenColorMap,ut=Me&&!!x.sheenRoughnessMap,ht=!!x.specularMap,Ct=!!x.specularColorMap,V=!!x.specularIntensityMap,dt=kt&&!!x.transmissionMap,ot=kt&&!!x.thicknessMap,It=!!x.gradientMap,bt=!!x.alphaMap,Et=x.alphaTest>0,Kt=!!x.alphaHash,se=!!x.extensions,St=Kn;x.toneMapped&&(lt===null||lt.isXRRenderTarget===!0)&&(St=i.toneMapping);let $t=mt?O.isCompressedCubeTexture?O.image[0].mipmaps:O.mipmaps:null,ie={shaderID:W,shaderType:x.type,shaderName:x.name,vertexShader:rt,fragmentShader:k,defines:x.defines,customVertexShaderID:Y,customFragmentShaderID:Z,isRawShaderMaterial:x.isRawShaderMaterial===!0,glslVersion:x.glslVersion,precision:B,batching:tt,batchingColor:tt&&C._colorsTexture!==null,instancing:K,instancingColor:K&&C.instanceColor!==null,instancingMorph:K&&C.morphTexture!==null,outputColorSpace:lt===null?i.outputColorSpace:lt.isXRRenderTarget===!0?lt.texture.colorSpace:he.workingColorSpace,alphaToCoverage:!!x.alphaToCoverage,map:et,matcap:ct,envMap:it,envMapMode:it&&O.mapping,envMapPMREM:mt,envMapMaxLod:mt?$t.length-1:null,envMapSize:mt?$t[0].width:null,aoMap:gt,lightMap:st,bumpMap:vt,normalMap:xt,displacementMap:wt,emissiveMap:Ot,normalMapObjectSpace:xt&&x.normalMapType===lh,normalMapTangentSpace:xt&&x.normalMapType===$a,packedNormalMap:xt&&x.normalMapType===$a&&ex(x.normalMap.format),metalnessMap:Bt,roughnessMap:Vt,anisotropy:Tt,anisotropyMap:Zt,clearcoat:D,clearcoatMap:U,clearcoatNormalMap:w,clearcoatRoughnessMap:$,diffuseRoughness:jt,diffuseRoughnessMap:_t,dispersion:Gt,retroreflection:Qt,iridescence:Mt,iridescenceMap:ft,iridescenceThicknessMap:At,sheen:Me,sheenColorMap:Pt,sheenRoughnessMap:ut,specularMap:ht,specularColorMap:Ct,specularIntensityMap:V,transmission:kt,transmissionMap:dt,thicknessMap:ot,gradientMap:It,opaque:x.transparent===!1&&x.blending===qn&&x.alphaToCoverage===!1,alphaMap:bt,alphaTest:Et,alphaHash:Kt,combine:x.combine,mapUv:et&&f(x.map.channel),aoMapUv:gt&&f(x.aoMap.channel),lightMapUv:st&&f(x.lightMap.channel),bumpMapUv:vt&&f(x.bumpMap.channel),normalMapUv:xt&&f(x.normalMap.channel),displacementMapUv:wt&&f(x.displacementMap.channel),emissiveMapUv:Ot&&f(x.emissiveMap.channel),metalnessMapUv:Bt&&f(x.metalnessMap.channel),roughnessMapUv:Vt&&f(x.roughnessMap.channel),anisotropyMapUv:Zt&&f(x.anisotropyMap.channel),clearcoatMapUv:U&&f(x.clearcoatMap.channel),clearcoatNormalMapUv:w&&f(x.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:$&&f(x.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:_t&&f(x.diffuseRoughnessMap.channel),iridescenceMapUv:ft&&f(x.iridescenceMap.channel),iridescenceThicknessMapUv:At&&f(x.iridescenceThicknessMap.channel),sheenColorMapUv:Pt&&f(x.sheenColorMap.channel),sheenRoughnessMapUv:ut&&f(x.sheenRoughnessMap.channel),specularMapUv:ht&&f(x.specularMap.channel),specularColorMapUv:Ct&&f(x.specularColorMap.channel),specularIntensityMapUv:V&&f(x.specularIntensityMap.channel),transmissionMapUv:dt&&f(x.transmissionMap.channel),thicknessMapUv:ot&&f(x.thicknessMap.channel),alphaMapUv:bt&&f(x.alphaMap.channel),vertexTangents:!!L.attributes.tangent&&(xt||Tt),vertexNormals:!!L.attributes.normal,vertexColors:x.vertexColors,vertexAlphas:x.vertexColors===!0&&!!L.attributes.color&&L.attributes.color.itemSize===4,pointsUvs:C.isPoints===!0&&!!L.attributes.uv&&(et||bt),fog:!!G,useFog:x.fog===!0,fogExp2:!!G&&G.isFogExp2,flatShading:x.wireframe===!1&&(x.flatShading===!0||L.attributes.normal===void 0&&xt===!1&&(x.isMeshLambertMaterial||x.isMeshPhongMaterial||x.isMeshStandardMaterial||x.isMeshPhysicalMaterial)),sizeAttenuation:x.sizeAttenuation===!0,logarithmicDepthBuffer:h,reversedDepthBuffer:q,skinning:C.isSkinnedMesh===!0,hasPositionAttribute:L.attributes.position!==void 0,morphTargets:L.morphAttributes.position!==void 0,morphNormals:L.morphAttributes.normal!==void 0,morphColors:L.morphAttributes.color!==void 0,morphTargetsCount:H,morphTextureStride:J,numSunLights:S.sun.length,numDirLights:S.directional.length,numPointLights:S.point.length,numSpotLights:S.spot.length,numSpotLightMaps:S.spotLightMap.length,numRectAreaLights:S.rectArea.length,numHemiLights:S.hemi.length,numSunLightShadows:S.sunShadowMap.length,numDirLightShadows:S.directionalShadowMap.length,numPointLightShadows:S.pointShadowMap.length,numSpotLightShadows:S.spotShadowMap.length,numSpotLightShadowsWithMaps:S.numSpotLightShadowsWithMaps,numLightProbes:S.numLightProbes,numLightProbeGrids:P.filter(Dt=>Dt.texture!==null).length,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:x.dithering,shadowMapEnabled:i.shadowMap.enabled&&E.length>0,shadowMapType:i.shadowMap.type,toneMapping:St,decodeVideoTexture:et&&x.map.isVideoTexture===!0&&he.getTransfer(x.map.colorSpace)===Se,decodeVideoTextureEmissive:Ot&&x.emissiveMap.isVideoTexture===!0&&he.getTransfer(x.emissiveMap.colorSpace)===Se,premultipliedAlpha:x.premultipliedAlpha,doubleSided:x.side===cn,flipSided:x.side===sn,useDepthPacking:x.depthPacking>=0,depthPacking:x.depthPacking||0,index0AttributeName:x.index0AttributeName,extensionClipCullDistance:se&&x.extensions.clipCullDistance===!0&&e.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(se&&x.extensions.multiDraw===!0||tt)&&e.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:e.has("KHR_parallel_shader_compile"),customProgramCacheKey:x.customProgramCacheKey()};return ie.vertexUv1s=l.has(1),ie.vertexUv2s=l.has(2),ie.vertexUv3s=l.has(3),l.clear(),ie}function v(x){let S=[];if(x.shaderID?S.push(x.shaderID):(S.push(x.customVertexShaderID),S.push(x.customFragmentShaderID)),x.defines!==void 0)for(let E in x.defines)S.push(E),S.push(x.defines[E]);return x.isRawShaderMaterial===!1&&(g(S,x),p(S,x),S.push(i.outputColorSpace)),S.push(x.customProgramCacheKey),S.join()}function g(x,S){x.push(S.precision),x.push(S.outputColorSpace),x.push(S.envMapMode),x.push(S.envMapPMREM),x.push(S.envMapMaxLod),x.push(S.envMapSize),x.push(S.mapUv),x.push(S.alphaMapUv),x.push(S.lightMapUv),x.push(S.aoMapUv),x.push(S.bumpMapUv),x.push(S.normalMapUv),x.push(S.displacementMapUv),x.push(S.emissiveMapUv),x.push(S.metalnessMapUv),x.push(S.roughnessMapUv),x.push(S.anisotropyMapUv),x.push(S.clearcoatMapUv),x.push(S.clearcoatNormalMapUv),x.push(S.clearcoatRoughnessMapUv),x.push(S.diffuseRoughnessMapUv),x.push(S.iridescenceMapUv),x.push(S.iridescenceThicknessMapUv),x.push(S.sheenColorMapUv),x.push(S.sheenRoughnessMapUv),x.push(S.specularMapUv),x.push(S.specularColorMapUv),x.push(S.specularIntensityMapUv),x.push(S.transmissionMapUv),x.push(S.thicknessMapUv),x.push(S.combine),x.push(S.fogExp2),x.push(S.sizeAttenuation),x.push(S.morphTargetsCount),x.push(S.numSunLights),x.push(S.numDirLights),x.push(S.numPointLights),x.push(S.numSpotLights),x.push(S.numSpotLightMaps),x.push(S.numHemiLights),x.push(S.numRectAreaLights),x.push(S.numSunLightShadows),x.push(S.numDirLightShadows),x.push(S.numPointLightShadows),x.push(S.numSpotLightShadows),x.push(S.numSpotLightShadowsWithMaps),x.push(S.numLightProbes),x.push(S.numLightProbeGrids),x.push(S.shadowMapType),x.push(S.toneMapping),x.push(S.numClippingPlanes),x.push(S.numClipIntersection),x.push(S.depthPacking)}function p(x,S){o.disableAll(),S.instancing&&o.enable(0),S.instancingColor&&o.enable(1),S.instancingMorph&&o.enable(2),S.matcap&&o.enable(3),S.envMap&&o.enable(4),S.normalMapObjectSpace&&o.enable(5),S.normalMapTangentSpace&&o.enable(6),S.clearcoat&&o.enable(7),S.iridescence&&o.enable(8),S.alphaTest&&o.enable(9),S.vertexColors&&o.enable(10),S.vertexAlphas&&o.enable(11),S.vertexUv1s&&o.enable(12),S.vertexUv2s&&o.enable(13),S.vertexUv3s&&o.enable(14),S.vertexTangents&&o.enable(15),S.anisotropy&&o.enable(16),S.alphaHash&&o.enable(17),S.batching&&o.enable(18),S.dispersion&&o.enable(19),S.retroreflection&&o.enable(24),S.diffuseRoughness&&o.enable(25),S.batchingColor&&o.enable(20),S.gradientMap&&o.enable(21),S.packedNormalMap&&o.enable(22),S.vertexNormals&&o.enable(23),x.push(o.mask),o.disableAll(),S.fog&&o.enable(0),S.useFog&&o.enable(1),S.flatShading&&o.enable(2),S.logarithmicDepthBuffer&&o.enable(3),S.reversedDepthBuffer&&o.enable(4),S.skinning&&o.enable(5),S.morphTargets&&o.enable(6),S.morphNormals&&o.enable(7),S.morphColors&&o.enable(8),S.premultipliedAlpha&&o.enable(9),S.shadowMapEnabled&&o.enable(10),S.doubleSided&&o.enable(11),S.flipSided&&o.enable(12),S.useDepthPacking&&o.enable(13),S.dithering&&o.enable(14),S.transmission&&o.enable(15),S.sheen&&o.enable(16),S.opaque&&o.enable(17),S.pointsUvs&&o.enable(18),S.decodeVideoTexture&&o.enable(19),S.decodeVideoTextureEmissive&&o.enable(20),S.alphaToCoverage&&o.enable(21),S.numLightProbeGrids>0&&o.enable(22),S.hasPositionAttribute&&o.enable(23),x.push(o.mask)}function y(x){let S=d[x.type],E;if(S){let R=Zn[S];E=bh.clone(R.uniforms)}else E=x.uniforms;return E}function M(x,S){let E=u.get(S);return E!==void 0?++E.usedTimes:(E=new j0(i,S,x,s),c.push(E),u.set(S,E)),E}function _(x){if(--x.usedTimes===0){let S=c.indexOf(x);c[S]=c[c.length-1],c.pop(),u.delete(x.cacheKey),x.destroy()}}function A(x){a.remove(x)}function b(){a.dispose()}return{getParameters:m,getProgramCacheKey:v,getUniforms:y,acquireProgram:M,releaseProgram:_,releaseShaderCache:A,programs:c,dispose:b}}function ix(){let i=new WeakMap;function t(o){return i.has(o)}function e(o){let a=i.get(o);return a===void 0&&(a={},i.set(o,a)),a}function n(o){i.delete(o)}function s(o,a,l){i.get(o)[a]=l}function r(){i=new WeakMap}return{has:t,get:e,remove:n,update:s,dispose:r}}function sx(i,t){return i.groupOrder!==t.groupOrder?i.groupOrder-t.groupOrder:i.renderOrder!==t.renderOrder?i.renderOrder-t.renderOrder:i.material.id!==t.material.id?i.material.id-t.material.id:i.materialVariant!==t.materialVariant?i.materialVariant-t.materialVariant:i.z!==t.z?i.z-t.z:i.id-t.id}function Hh(i,t){return i.groupOrder!==t.groupOrder?i.groupOrder-t.groupOrder:i.renderOrder!==t.renderOrder?i.renderOrder-t.renderOrder:i.z!==t.z?t.z-i.z:i.id-t.id}function Wh(){let i=[],t=0,e=[],n=[],s=[];function r(){t=0,e.length=0,n.length=0,s.length=0}function o(d){let f=0;return d.isInstancedMesh&&(f+=2),d.isSkinnedMesh&&(f+=1),f}function a(d,f,m,v,g,p){let y=i[t];return y===void 0?(y={id:d.id,object:d,geometry:f,material:m,materialVariant:o(d),groupOrder:v,renderOrder:d.renderOrder,z:g,group:p},i[t]=y):(y.id=d.id,y.object=d,y.geometry=f,y.material=m,y.materialVariant=o(d),y.groupOrder=v,y.renderOrder=d.renderOrder,y.z=g,y.group=p),t++,y}function l(d,f,m,v,g,p,y){y.reversedDepth===!0&&(g=-g);let M=a(d,f,m,v,g,p);m.transmission>0?n.push(M):m.transparent===!0?s.push(M):e.push(M)}function c(d,f,m,v,g,p){let y=a(d,f,m,v,g,p);m.transmission>0?n.unshift(y):m.transparent===!0?s.unshift(y):e.unshift(y)}function u(d,f){e.length>1&&e.sort(d||sx),n.length>1&&n.sort(f||Hh),s.length>1&&s.sort(f||Hh)}function h(){for(let d=t,f=i.length;d<f;d++){let m=i[d];if(m.id===null)break;m.id=null,m.object=null,m.geometry=null,m.material=null,m.group=null}}return{opaque:e,transmissive:n,transparent:s,init:r,push:l,unshift:c,finish:h,sort:u}}function rx(){let i=new WeakMap;function t(n,s){let r=i.get(n),o;return r===void 0?(o=new Wh,i.set(n,[o])):s>=r.length?(o=new Wh,r.push(o)):o=r[s],o}function e(){i=new WeakMap}return{get:t,dispose:e}}function ox(){let i={};return{get:function(t){if(i[t.id]!==void 0)return i[t.id];let e;switch(t.type){case"SunLight":case"DirectionalLight":e={direction:new F,color:new yt};break;case"SpotLight":e={position:new F,direction:new F,color:new yt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":e={position:new F,color:new yt,distance:0,decay:0};break;case"HemisphereLight":e={direction:new F,skyColor:new yt,groundColor:new yt};break;case"RectAreaLight":e={color:new yt,position:new F,halfWidth:new F,halfHeight:new F};break}return i[t.id]=e,e}}}function ax(){let i={};return{get:function(t){if(i[t.id]!==void 0)return i[t.id];let e;switch(t.type){case"SunLight":case"DirectionalLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Yt};break;case"SpotLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Yt};break;case"PointLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Yt,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[t.id]=e,e}}}var lx=0;function cx(i,t){return(t.castShadow?2:0)-(i.castShadow?2:0)+(t.map?1:0)-(i.map?1:0)}function ux(i){let t=new ox,e=ax(),n={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)n.probe.push(new F);let s=new F,r=new me,o=new me;function a(c){let u=0,h=0,d=0;for(let P=0;P<9;P++)n.probe[P].set(0,0,0);let f=0,m=0,v=0,g=0,p=0,y=0,M=0,_=0,A=0,b=0,x=0,S=0,E=0,R=0;c.sort(cx);for(let P=0,G=c.length;P<G;P++){let L=c[P],N=L.color,I=L.intensity,O=L.distance,W=null;if(L.shadow&&L.shadow.map&&(L.shadow.map.texture.format===Pi?W=L.shadow.map.texture:W=L.shadow.map.depthTexture||L.shadow.map.texture),L.isAmbientLight)u+=N.r*I,h+=N.g*I,d+=N.b*I;else if(L.isLightProbe){for(let B=0;B<9;B++)n.probe[B].addScaledVector(L.sh.coefficients[B],I);R++}else if(L.isSunLight){let B=t.get(L);if(B.color.copy(L.color).multiplyScalar(L.intensity),L.castShadow){let z=L.shadow,H=e.get(L);H.shadowIntensity=z.intensity,H.shadowBias=z.bias,H.shadowNormalBias=z.normalBias,H.shadowRadius=z.radius,H.shadowMapSize.copy(z.mapSize).multiply(z.getFrameExtents()),n.sunShadow[m]=H,n.sunShadowMap[m]=W;let J=z.getViewportCount();for(let rt=0;rt<J;rt++)n.sunShadowMatrix[v+rt]=z.getMatrix(rt),n.sunShadowCascade[v+rt]=z._cascadeData[rt];v+=J,m++}n.sun[f]=B,f++}else if(L.isDirectionalLight){let B=t.get(L);if(B.color.copy(L.color).multiplyScalar(L.intensity),L.castShadow){let z=L.shadow,H=e.get(L);H.shadowIntensity=z.intensity,H.shadowBias=z.bias,H.shadowNormalBias=z.normalBias,H.shadowRadius=z.radius,H.shadowMapSize=z.mapSize,n.directionalShadow[g]=H,n.directionalShadowMap[g]=W,n.directionalShadowMatrix[g]=L.shadow.matrix,A++}n.directional[g]=B,g++}else if(L.isSpotLight){let B=t.get(L);B.position.setFromMatrixPosition(L.matrixWorld),B.color.copy(N).multiplyScalar(I),B.distance=O,B.coneCos=Math.cos(L.angle),B.penumbraCos=Math.cos(L.angle*(1-L.penumbra)),B.decay=L.decay,n.spot[y]=B;let z=L.shadow;if(L.map&&(n.spotLightMap[S]=L.map,S++,z.updateMatrices(L),L.castShadow&&E++),n.spotLightMatrix[y]=z.matrix,L.castShadow){let H=e.get(L);H.shadowIntensity=z.intensity,H.shadowBias=z.bias,H.shadowNormalBias=z.normalBias,H.shadowRadius=z.radius,H.shadowMapSize=z.mapSize,n.spotShadow[y]=H,n.spotShadowMap[y]=W,x++}y++}else if(L.isRectAreaLight){let B=t.get(L);B.color.copy(N).multiplyScalar(I),B.halfWidth.set(L.width*.5,0,0),B.halfHeight.set(0,L.height*.5,0),n.rectArea[M]=B,M++}else if(L.isPointLight){let B=t.get(L);if(B.color.copy(L.color).multiplyScalar(L.intensity),B.distance=L.distance,B.decay=L.decay,L.castShadow){let z=L.shadow,H=e.get(L);H.shadowIntensity=z.intensity,H.shadowBias=z.bias,H.shadowNormalBias=z.normalBias,H.shadowRadius=z.radius,H.shadowMapSize=z.mapSize,H.shadowCameraNear=z.camera.near,H.shadowCameraFar=z.camera.far,n.pointShadow[p]=H,n.pointShadowMap[p]=W,n.pointShadowMatrix[p]=L.shadow.matrix,b++}n.point[p]=B,p++}else if(L.isHemisphereLight){let B=t.get(L);B.skyColor.copy(L.color).multiplyScalar(I),B.groundColor.copy(L.groundColor).multiplyScalar(I),n.hemi[_]=B,_++}}M>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=Nt.LTC_FLOAT_1,n.rectAreaLTC2=Nt.LTC_FLOAT_2):(n.rectAreaLTC1=Nt.LTC_HALF_1,n.rectAreaLTC2=Nt.LTC_HALF_2)),n.ambient[0]=u,n.ambient[1]=h,n.ambient[2]=d;let C=n.hash;(C.sunLength!==f||C.directionalLength!==g||C.pointLength!==p||C.spotLength!==y||C.rectAreaLength!==M||C.hemiLength!==_||C.numSunShadows!==m||C.numDirectionalShadows!==A||C.numPointShadows!==b||C.numSpotShadows!==x||C.numSpotMaps!==S||C.numLightProbes!==R)&&(n.sun.length=f,n.directional.length=g,n.spot.length=y,n.rectArea.length=M,n.point.length=p,n.hemi.length=_,n.sunShadow.length=m,n.sunShadowMap.length=m,n.sunShadowMatrix.length=v,n.sunShadowCascade.length=v,n.directionalShadow.length=A,n.directionalShadowMap.length=A,n.directionalShadowMatrix.length=A,n.pointShadow.length=b,n.pointShadowMap.length=b,n.pointShadowMatrix.length=b,n.spotShadow.length=x,n.spotShadowMap.length=x,n.spotLightMatrix.length=x+S-E,n.spotLightMap.length=S,n.numSpotLightShadowsWithMaps=E,n.numLightProbes=R,C.sunLength=f,C.directionalLength=g,C.pointLength=p,C.spotLength=y,C.rectAreaLength=M,C.hemiLength=_,C.numSunShadows=m,C.numDirectionalShadows=A,C.numPointShadows=b,C.numSpotShadows=x,C.numSpotMaps=S,C.numLightProbes=R,n.version=lx++)}function l(c,u){let h=0,d=0,f=0,m=0,v=0,g=0,p=u.matrixWorldInverse;for(let y=0,M=c.length;y<M;y++){let _=c[y];if(_.isSunLight){let A=n.sun[h];A.direction.setFromMatrixPosition(_.matrixWorld),A.direction.transformDirection(p),h++}else if(_.isDirectionalLight){let A=n.directional[d];A.direction.setFromMatrixPosition(_.matrixWorld),s.setFromMatrixPosition(_.target.matrixWorld),A.direction.sub(s),A.direction.transformDirection(p),d++}else if(_.isSpotLight){let A=n.spot[m];A.position.setFromMatrixPosition(_.matrixWorld),A.position.applyMatrix4(p),A.direction.setFromMatrixPosition(_.matrixWorld),s.setFromMatrixPosition(_.target.matrixWorld),A.direction.sub(s),A.direction.transformDirection(p),m++}else if(_.isRectAreaLight){let A=n.rectArea[v];A.position.setFromMatrixPosition(_.matrixWorld),A.position.applyMatrix4(p),o.identity(),r.copy(_.matrixWorld),r.premultiply(p),o.extractRotation(r),A.halfWidth.set(_.width*.5,0,0),A.halfHeight.set(0,_.height*.5,0),A.halfWidth.applyMatrix4(o),A.halfHeight.applyMatrix4(o),v++}else if(_.isPointLight){let A=n.point[f];A.position.setFromMatrixPosition(_.matrixWorld),A.position.applyMatrix4(p),f++}else if(_.isHemisphereLight){let A=n.hemi[g];A.direction.setFromMatrixPosition(_.matrixWorld),A.direction.transformDirection(p),g++}}}return{setup:a,setupView:l,state:n}}function Xh(i){let t=new ux(i),e=[],n=[],s=[];function r(h){u.camera=h,e.length=0,n.length=0,s.length=0}function o(h){h.isLightProbeGrid?s.push(h):e.push(h)}function a(h){n.push(h)}function l(){t.setup(e),s.sort((h,d)=>h.priority-d.priority||h.id-d.id)}function c(h){t.setupView(e,h)}let u={lightsArray:e,shadowsArray:n,lightProbeGridArray:s,camera:null,lights:t,transmissionRenderTarget:{},textureUnits:0};return{init:r,state:u,setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function hx(i){let t=new WeakMap;function e(s,r=0){let o=t.get(s),a;return o===void 0?(a=new Xh(i),t.set(s,[a])):r>=o.length?(a=new Xh(i),o.push(a)):a=o[r],a}function n(){t=new WeakMap}return{get:e,dispose:n}}var dx=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,fx=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,px=[new F(1,0,0),new F(-1,0,0),new F(0,1,0),new F(0,-1,0),new F(0,0,1),new F(0,0,-1)],mx=[new F(0,-1,0),new F(0,-1,0),new F(0,0,1),new F(0,0,-1),new F(0,-1,0),new F(0,-1,0)],Yh=new me,Lr=new F,wc=new F;function gx(i,t,e){let n=new wi,s=new Yt,r=new Yt,o=new Ce,a=new $o,l=new Zo,c={},u=e.maxTextureSize,h={[Ii]:sn,[sn]:Ii,[cn]:cn},d=new ln({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Yt},radius:{value:4}},vertexShader:dx,fragmentShader:fx}),f=d.clone();f.defines.HORIZONTAL_PASS=1;let m=new ye;m.setAttribute("position",new re(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let v=new Ye(m,d),g=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Ar;let p=this.type;this.render=function(b,x,S){if(g.enabled===!1||g.autoUpdate===!1&&g.needsUpdate===!1||b.length===0)return;this.type===ku&&(Jt("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=Ar);let E=i.getRenderTarget(),R=i.getActiveCubeFace(),C=i.getActiveMipmapLevel(),P=i.state;P.setBlending(Hi),P.buffers.depth.getReversed()===!0?P.buffers.color.setClear(0,0,0,0):P.buffers.color.setClear(1,1,1,1),P.buffers.depth.setTest(!0),P.setScissorTest(!1);let G=p!==this.type;G&&x.traverse(function(L){L.material&&(Array.isArray(L.material)?L.material.forEach(N=>N.needsUpdate=!0):L.material.needsUpdate=!0)});for(let L=0,N=b.length;L<N;L++){let I=b[L],O=I.shadow;if(O===void 0){Jt("WebGLShadowMap:",I,"has no shadow.");continue}if(O.autoUpdate===!1&&O.needsUpdate===!1)continue;s.copy(O.mapSize);let W=O.getFrameExtents();s.multiply(W),r.copy(O.mapSize),(s.x>u||s.y>u)&&(s.x>u&&(r.x=Math.floor(u/W.x),s.x=r.x*W.x,O.mapSize.x=r.x),s.y>u&&(r.y=Math.floor(u/W.y),s.y=r.y*W.y,O.mapSize.y=r.y));let B=i.state.buffers.depth.getReversed();if(O.camera._reversedDepth=B,O.map===null||G===!0){if(O.map!==null&&(O.map.depthTexture!==null&&(O.map.depthTexture.dispose(),O.map.depthTexture=null),O.map.dispose()),this.type===ws){if(I.isPointLight){Jt("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}O.map=new gn(s.x,s.y,{format:Pi,type:Dn,minFilter:nn,magFilter:nn,generateMipmaps:!1}),O.map.texture.name=I.name+".shadowMap",O.map.depthTexture=new ai(s.x,s.y,An),O.map.depthTexture.name=I.name+".shadowMapDepth",O.map.depthTexture.format=ri,O.map.depthTexture.compareFunction=null,O.map.depthTexture.minFilter=He,O.map.depthTexture.magFilter=He}else I.isPointLight?(O.map=new Dr(s.x),O.map.depthTexture=new ur(s.x,Un)):(O.map=new gn(s.x,s.y),O.map.depthTexture=new ai(s.x,s.y,Un)),O.map.depthTexture.name=I.name+".shadowMap",O.map.depthTexture.format=ri,this.type===Ar?(O.map.depthTexture.compareFunction=B?dc:hc,O.map.depthTexture.minFilter=nn,O.map.depthTexture.magFilter=nn):(O.map.depthTexture.compareFunction=null,O.map.depthTexture.minFilter=He,O.map.depthTexture.magFilter=He);O.camera.updateProjectionMatrix()}O.map.isWebGLCubeRenderTarget!==!0&&(O.map.width!==s.x||O.map.height!==s.y)&&O.map.setSize(s.x,s.y);let z=O.map.isWebGLCubeRenderTarget?6:O.getViewportCount();I.isPointLight!==!0&&O.updateMatrices(I,S);let H=(O.camera.layers.mask&4294967294)!==0?O.camera.layers:S.layers;for(let J=0;J<z;J++){let rt=O.getCamera(J);if(I.isPointLight){let k=O.camera,Y=O.matrix,Z=I.distance||k.far;Z!==k.far&&(k.far=Z,k.updateProjectionMatrix()),Lr.setFromMatrixPosition(I.matrixWorld),k.position.copy(Lr),wc.copy(k.position),wc.add(px[J]),k.up.copy(mx[J]),k.lookAt(wc),k.updateMatrixWorld(),Y.makeTranslation(-Lr.x,-Lr.y,-Lr.z),Yh.multiplyMatrices(k.projectionMatrix,k.matrixWorldInverse),O._frustum.setFromProjectionMatrix(Yh,k.coordinateSystem,k.reversedDepth)}if(O.map.isWebGLCubeRenderTarget)i.setRenderTarget(O.map,J),i.clear();else{J===0&&(i.setRenderTarget(O.map),i.clear());let k=O.getViewport(J);o.set(r.x*k.x,r.y*k.y,r.x*k.z,r.y*k.w),P.viewport(o)}n=O.getFrustum(J),_(x,S,rt,I,H,this.type)}O.isPointLightShadow!==!0&&this.type===ws&&y(O,S),O.needsUpdate=!1}p=this.type,g.needsUpdate=!1,i.setRenderTarget(E,R,C)};function y(b,x){let S=t.update(v);d.defines.VSM_SAMPLES!==b.blurSamples&&(d.defines.VSM_SAMPLES=b.blurSamples,f.defines.VSM_SAMPLES=b.blurSamples,d.needsUpdate=!0,f.needsUpdate=!0),b.mapPass===null?b.mapPass=new gn(s.x,s.y,{format:Pi,type:Dn}):(b.mapPass.width!==b.map.width||b.mapPass.height!==b.map.height)&&b.mapPass.setSize(b.map.width,b.map.height),d.uniforms.shadow_pass.value=b.map.depthTexture,d.uniforms.resolution.value.set(b.map.width,b.map.height),d.uniforms.radius.value=b.radius,i.setRenderTarget(b.mapPass),i.clear(),i.renderBufferDirect(x,null,S,d,v,null),f.uniforms.shadow_pass.value=b.mapPass.texture,f.uniforms.resolution.value.set(b.map.width,b.map.height),f.uniforms.radius.value=b.radius,i.setRenderTarget(b.map),i.clear(),i.renderBufferDirect(x,null,S,f,v,null)}function M(b,x,S,E){let R=null,C=S.isPointLight===!0?b.customDistanceMaterial:b.customDepthMaterial;if(C!==void 0)R=C;else if(R=S.isPointLight===!0?l:a,i.localClippingEnabled&&x.clipShadows===!0&&Array.isArray(x.clippingPlanes)&&x.clippingPlanes.length!==0||x.displacementMap&&x.displacementScale!==0||x.alphaMap&&x.alphaTest>0||x.map&&x.alphaTest>0||x.alphaToCoverage===!0){let P=R.uuid,G=x.uuid,L=c[P];L===void 0&&(L={},c[P]=L);let N=L[G];N===void 0&&(N=R.clone(),L[G]=N,x.addEventListener("dispose",A)),R=N}if(R.visible=x.visible,R.wireframe=x.wireframe,E===ws?R.side=x.shadowSide!==null?x.shadowSide:x.side:R.side=x.shadowSide!==null?x.shadowSide:h[x.side],R.alphaMap=x.alphaMap,R.alphaTest=x.alphaToCoverage===!0?.5:x.alphaTest,R.map=x.map,R.clipShadows=x.clipShadows,R.clippingPlanes=x.clippingPlanes,R.clipIntersection=x.clipIntersection,R.displacementMap=x.displacementMap,R.displacementScale=x.displacementScale,R.displacementBias=x.displacementBias,R.wireframeLinewidth=x.wireframeLinewidth,R.linewidth=x.linewidth,S.isPointLight===!0&&R.isMeshDistanceMaterial===!0){let P=i.properties.get(R);P.light=S}return R}function _(b,x,S,E,R,C){if(b.visible===!1)return;if(b.layers.test(R)&&(b.isMesh||b.isLine||b.isPoints)&&(b.castShadow||b.receiveShadow&&C===ws)&&(!b.frustumCulled||b.intersectsFrustum(n))){b.modelViewMatrix.multiplyMatrices(S.matrixWorldInverse,b.matrixWorld);let L=t.update(b),N=b.material;if(Array.isArray(N)){let I=L.groups;for(let O=0,W=I.length;O<W;O++){let B=I[O],z=N[B.materialIndex];if(z&&z.visible){let H=M(b,z,E,C);b.onBeforeShadow(i,b,x,S,L,H,B),i.renderBufferDirect(S,null,L,H,b,B),b.onAfterShadow(i,b,x,S,L,H,B)}}}else if(N.visible){let I=M(b,N,E,C);b.onBeforeShadow(i,b,x,S,L,I,null),i.renderBufferDirect(S,null,L,I,b,null),b.onAfterShadow(i,b,x,S,L,I,null)}}let G=b.children;for(let L=0,N=G.length;L<N;L++)_(G[L],x,S,E,R,C)}function A(b){b.target.removeEventListener("dispose",A);for(let S in c){let E=c[S],R=b.target.uuid;R in E&&(E[R].dispose(),delete E[R])}}}function xx(i,t){function e(){let V=!1,dt=new Ce,ot=null,It=new Ce(0,0,0,0);return{setMask:function(bt){ot!==bt&&!V&&(i.colorMask(bt,bt,bt,bt),ot=bt)},setLocked:function(bt){V=bt},setClear:function(bt,Et,Kt,se,St){St===!0&&(bt*=se,Et*=se,Kt*=se),dt.set(bt,Et,Kt,se),It.equals(dt)===!1&&(i.clearColor(bt,Et,Kt,se),It.copy(dt))},reset:function(){V=!1,ot=null,It.set(-1,0,0,0)}}}function n(){let V=!1,dt=!1,ot=null,It=null,bt=null;return{setReversed:function(Et){if(dt!==Et){let Kt=t.get("EXT_clip_control");Et?Kt.clipControlEXT(Kt.LOWER_LEFT_EXT,Kt.ZERO_TO_ONE_EXT):Kt.clipControlEXT(Kt.LOWER_LEFT_EXT,Kt.NEGATIVE_ONE_TO_ONE_EXT),dt=Et;let se=bt;bt=null,this.setClear(se)}},getReversed:function(){return dt},setTest:function(Et){Et?q(i.DEPTH_TEST):K(i.DEPTH_TEST)},setMask:function(Et){ot!==Et&&!V&&(i.depthMask(Et),ot=Et)},setFunc:function(Et){if(dt&&(Et=_h[Et]),It!==Et){switch(Et){case bo:i.depthFunc(i.NEVER);break;case Ao:i.depthFunc(i.ALWAYS);break;case wo:i.depthFunc(i.LESS);break;case ds:i.depthFunc(i.LEQUAL);break;case To:i.depthFunc(i.EQUAL);break;case Eo:i.depthFunc(i.GEQUAL);break;case Co:i.depthFunc(i.GREATER);break;case Io:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}It=Et}},setLocked:function(Et){V=Et},setClear:function(Et){bt!==Et&&(bt=Et,dt&&(Et=1-Et),i.clearDepth(Et))},reset:function(){V=!1,ot=null,It=null,bt=null,dt=!1}}}function s(){let V=!1,dt=null,ot=null,It=null,bt=null,Et=null,Kt=null,se=null,St=null;return{setTest:function($t){V||($t?q(i.STENCIL_TEST):K(i.STENCIL_TEST))},setMask:function($t){dt!==$t&&!V&&(i.stencilMask($t),dt=$t)},setFunc:function($t,ie,Dt){(ot!==$t||It!==ie||bt!==Dt)&&(i.stencilFunc($t,ie,Dt),ot=$t,It=ie,bt=Dt)},setOp:function($t,ie,Dt){(Et!==$t||Kt!==ie||se!==Dt)&&(i.stencilOp($t,ie,Dt),Et=$t,Kt=ie,se=Dt)},setLocked:function($t){V=$t},setClear:function($t){St!==$t&&(i.clearStencil($t),St=$t)},reset:function(){V=!1,dt=null,ot=null,It=null,bt=null,Et=null,Kt=null,se=null,St=null}}}let r=new e,o=new n,a=new s,l={},c=new WeakMap,u={},h={},d={},f=new WeakMap,m=[],v=null,g=!1,p=null,y=null,M=null,_=null,A=null,b=null,x=null,S=new yt(0,0,0),E=0,R=!1,C=null,P=null,G=null,L=null,N=null,I=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS),O=!1,W=0,B=i.getParameter(i.VERSION);B.indexOf("WebGL")!==-1?(W=parseFloat(/^WebGL (\d)/.exec(B)[1]),O=W>=1):B.indexOf("OpenGL ES")!==-1&&(W=parseFloat(/^OpenGL ES (\d)/.exec(B)[1]),O=W>=2);let z=null,H={},J=i.getParameter(i.SCISSOR_BOX),rt=i.getParameter(i.VIEWPORT),k=new Ce().fromArray(J),Y=new Ce().fromArray(rt);function Z(V,dt,ot,It){let bt=new Uint8Array(4),Et=i.createTexture();i.bindTexture(V,Et),i.texParameteri(V,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(V,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let Kt=0;Kt<ot;Kt++)V===i.TEXTURE_3D||V===i.TEXTURE_2D_ARRAY?i.texImage3D(dt,0,i.RGBA,1,1,It,0,i.RGBA,i.UNSIGNED_BYTE,bt):i.texImage2D(dt+Kt,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,bt);return Et}let lt={};lt[i.TEXTURE_2D]=Z(i.TEXTURE_2D,i.TEXTURE_2D,1),lt[i.TEXTURE_CUBE_MAP]=Z(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),lt[i.TEXTURE_2D_ARRAY]=Z(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),lt[i.TEXTURE_3D]=Z(i.TEXTURE_3D,i.TEXTURE_3D,1,1),r.setClear(0,0,0,1),o.setClear(1),a.setClear(0),q(i.DEPTH_TEST),o.setFunc(ds),vt(!1),xt(Xl),q(i.CULL_FACE),gt(Hi);function q(V){u[V]!==!0&&(i.enable(V),u[V]=!0)}function K(V){u[V]!==!1&&(i.disable(V),u[V]=!1)}function tt(V,dt){return d[V]!==dt?(i.bindFramebuffer(V,dt),d[V]=dt,V===i.DRAW_FRAMEBUFFER&&(d[i.FRAMEBUFFER]=dt),V===i.FRAMEBUFFER&&(d[i.DRAW_FRAMEBUFFER]=dt),!0):!1}function et(V,dt){let ot=m,It=!1;if(V){ot=f.get(dt),ot===void 0&&(ot=[],f.set(dt,ot));let bt=V.textures;if(ot.length!==bt.length||ot[0]!==i.COLOR_ATTACHMENT0){for(let Et=0,Kt=bt.length;Et<Kt;Et++)ot[Et]=i.COLOR_ATTACHMENT0+Et;ot.length=bt.length,It=!0}}else ot[0]!==i.BACK&&(ot[0]=i.BACK,It=!0);It&&i.drawBuffers(ot)}function ct(V){return v!==V?(i.useProgram(V),v=V,!0):!1}let it={[Wi]:i.FUNC_ADD,[Vu]:i.FUNC_SUBTRACT,[Gu]:i.FUNC_REVERSE_SUBTRACT};it[Hu]=i.MIN,it[Wu]=i.MAX;let mt={[Xu]:i.ZERO,[Yu]:i.ONE,[qu]:i.SRC_COLOR,[Kl]:i.SRC_ALPHA,[ju]:i.SRC_ALPHA_SATURATE,[Ju]:i.DST_COLOR,[$u]:i.DST_ALPHA,[Ku]:i.ONE_MINUS_SRC_COLOR,[$l]:i.ONE_MINUS_SRC_ALPHA,[Qu]:i.ONE_MINUS_DST_COLOR,[Zu]:i.ONE_MINUS_DST_ALPHA,[th]:i.CONSTANT_COLOR,[eh]:i.ONE_MINUS_CONSTANT_COLOR,[nh]:i.CONSTANT_ALPHA,[ih]:i.ONE_MINUS_CONSTANT_ALPHA};function gt(V,dt,ot,It,bt,Et,Kt,se,St,$t){if(V===Hi){g===!0&&(K(i.BLEND),g=!1);return}if(g===!1&&(q(i.BLEND),g=!0),V!==zu){if(V!==p||$t!==R){if((y!==Wi||A!==Wi)&&(i.blendEquation(i.FUNC_ADD),y=Wi,A=Wi),$t)switch(V){case qn:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case Ri:i.blendFunc(i.ONE,i.ONE);break;case Yl:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case ql:i.blendFuncSeparate(i.DST_COLOR,i.ONE_MINUS_SRC_ALPHA,i.ZERO,i.ONE);break;default:te("WebGLState: Invalid blending: ",V);break}else switch(V){case qn:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case Ri:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE,i.ONE,i.ONE);break;case Yl:te("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case ql:te("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:te("WebGLState: Invalid blending: ",V);break}M=null,_=null,b=null,x=null,S.set(0,0,0),E=0,p=V,R=$t}return}bt=bt||dt,Et=Et||ot,Kt=Kt||It,(dt!==y||bt!==A)&&(i.blendEquationSeparate(it[dt],it[bt]),y=dt,A=bt),(ot!==M||It!==_||Et!==b||Kt!==x)&&(i.blendFuncSeparate(mt[ot],mt[It],mt[Et],mt[Kt]),M=ot,_=It,b=Et,x=Kt),(se.equals(S)===!1||St!==E)&&(i.blendColor(se.r,se.g,se.b,St),S.copy(se),E=St),p=V,R=!1}function st(V,dt){V.side===cn?K(i.CULL_FACE):q(i.CULL_FACE);let ot=V.side===sn;dt&&(ot=!ot),vt(ot),V.blending===qn&&V.transparent===!1?gt(Hi):gt(V.blending,V.blendEquation,V.blendSrc,V.blendDst,V.blendEquationAlpha,V.blendSrcAlpha,V.blendDstAlpha,V.blendColor,V.blendAlpha,V.premultipliedAlpha),o.setFunc(V.depthFunc),o.setTest(V.depthTest),o.setMask(V.depthWrite),r.setMask(V.colorWrite);let It=V.stencilWrite;a.setTest(It),It&&(a.setMask(V.stencilWriteMask),a.setFunc(V.stencilFunc,V.stencilRef,V.stencilFuncMask),a.setOp(V.stencilFail,V.stencilZFail,V.stencilZPass)),Ot(V.polygonOffset,V.polygonOffsetFactor,V.polygonOffsetUnits),V.alphaToCoverage===!0?q(i.SAMPLE_ALPHA_TO_COVERAGE):K(i.SAMPLE_ALPHA_TO_COVERAGE)}function vt(V){C!==V&&(V?i.frontFace(i.CW):i.frontFace(i.CCW),C=V)}function xt(V){V!==Ou?(q(i.CULL_FACE),V!==P&&(V===Xl?i.cullFace(i.BACK):V===Bu?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):K(i.CULL_FACE),P=V}function wt(V){V!==G&&(O&&i.lineWidth(V),G=V)}function Ot(V,dt,ot){V?(q(i.POLYGON_OFFSET_FILL),(L!==dt||N!==ot)&&(L=dt,N=ot,o.getReversed()&&(dt=-dt,ot=-ot),i.polygonOffset(dt,ot))):K(i.POLYGON_OFFSET_FILL)}function Bt(V){V?q(i.SCISSOR_TEST):K(i.SCISSOR_TEST)}function Vt(V){V===void 0&&(V=i.TEXTURE0+I-1),z!==V&&(i.activeTexture(V),z=V)}function Tt(V,dt,ot){ot===void 0&&(z===null?ot=i.TEXTURE0+I-1:ot=z);let It=H[ot];It===void 0&&(It={type:void 0,texture:void 0},H[ot]=It),(It.type!==V||It.texture!==dt)&&(z!==ot&&(i.activeTexture(ot),z=ot),i.bindTexture(V,dt||lt[V]),It.type=V,It.texture=dt)}function D(){let V=H[z];V!==void 0&&V.type!==void 0&&(i.bindTexture(V.type,null),V.type=void 0,V.texture=void 0)}function jt(){try{i.compressedTexImage2D(...arguments)}catch(V){te("WebGLState:",V)}}function Gt(){try{i.compressedTexImage3D(...arguments)}catch(V){te("WebGLState:",V)}}function Qt(){try{i.texSubImage2D(...arguments)}catch(V){te("WebGLState:",V)}}function Mt(){try{i.texSubImage3D(...arguments)}catch(V){te("WebGLState:",V)}}function Me(){try{i.compressedTexSubImage2D(...arguments)}catch(V){te("WebGLState:",V)}}function kt(){try{i.compressedTexSubImage3D(...arguments)}catch(V){te("WebGLState:",V)}}function Zt(){try{i.texStorage2D(...arguments)}catch(V){te("WebGLState:",V)}}function U(){try{i.texStorage3D(...arguments)}catch(V){te("WebGLState:",V)}}function w(){try{i.texImage2D(...arguments)}catch(V){te("WebGLState:",V)}}function $(){try{i.texImage3D(...arguments)}catch(V){te("WebGLState:",V)}}function _t(V){return h[V]!==void 0?h[V]:i.getParameter(V)}function ft(V,dt){h[V]!==dt&&(i.pixelStorei(V,dt),h[V]=dt)}function At(V){k.equals(V)===!1&&(i.scissor(V.x,V.y,V.z,V.w),k.copy(V))}function Pt(V){Y.equals(V)===!1&&(i.viewport(V.x,V.y,V.z,V.w),Y.copy(V))}function ut(V,dt){let ot=c.get(dt);ot===void 0&&(ot=new WeakMap,c.set(dt,ot));let It=ot.get(V);It===void 0&&(It=i.getUniformBlockIndex(dt,V.name),i.uniformBlockBinding(dt,It,It),ot.set(V,It))}function ht(V,dt,ot){let bt=c.get(dt).get(V);l[bt]!==ot&&(i.bindBufferBase(i.UNIFORM_BUFFER,bt,ot),l[bt]=ot)}function Ct(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),o.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),i.pixelStorei(i.PACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,!1),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,i.BROWSER_DEFAULT_WEBGL),i.pixelStorei(i.PACK_ROW_LENGTH,0),i.pixelStorei(i.PACK_SKIP_PIXELS,0),i.pixelStorei(i.PACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_ROW_LENGTH,0),i.pixelStorei(i.UNPACK_IMAGE_HEIGHT,0),i.pixelStorei(i.UNPACK_SKIP_PIXELS,0),i.pixelStorei(i.UNPACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_SKIP_IMAGES,0),u={},h={},z=null,H={},d={},l={},f=new WeakMap,m=[],v=null,g=!1,p=null,y=null,M=null,_=null,A=null,b=null,x=null,S=new yt(0,0,0),E=0,R=!1,C=null,P=null,G=null,L=null,N=null,k.set(0,0,i.canvas.width,i.canvas.height),Y.set(0,0,i.canvas.width,i.canvas.height),r.reset(),o.reset(),a.reset()}return{buffers:{color:r,depth:o,stencil:a},enable:q,disable:K,bindFramebuffer:tt,drawBuffers:et,useProgram:ct,setBlending:gt,setMaterial:st,setFlipSided:vt,setCullFace:xt,setLineWidth:wt,setPolygonOffset:Ot,setScissorTest:Bt,activeTexture:Vt,bindTexture:Tt,unbindTexture:D,compressedTexImage2D:jt,compressedTexImage3D:Gt,texImage2D:w,texImage3D:$,pixelStorei:ft,getParameter:_t,updateUBOMapping:ut,uniformBlockBinding:ht,texStorage2D:Zt,texStorage3D:U,texSubImage2D:Qt,texSubImage3D:Mt,compressedTexSubImage2D:Me,compressedTexSubImage3D:kt,scissor:At,viewport:Pt,reset:Ct}}function vx(i,t,e,n,s,r,o){let a=t.has("WEBGL_multisampled_render_to_texture")?t.get("WEBGL_multisampled_render_to_texture"):null,l=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new Yt,u=new WeakMap,h=new Set,d,f=new WeakMap,m=new Set,v=new FinalizationRegistry(U=>m.delete(U)),g=!1;try{g=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function p(U,w){return g?new OffscreenCanvas(U,w):js("canvas")}function y(U,w,$){let _t=1,ft=Zt(U);if((ft.width>$||ft.height>$)&&(_t=$/Math.max(ft.width,ft.height)),_t<1)if(typeof HTMLImageElement<"u"&&U instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&U instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&U instanceof ImageBitmap||typeof VideoFrame<"u"&&U instanceof VideoFrame){let At=Math.floor(_t*ft.width),Pt=Math.floor(_t*ft.height);d===void 0&&(d=p(At,Pt));let ut=w?p(At,Pt):d;return ut.width=At,ut.height=Pt,ut.getContext("2d").drawImage(U,0,0,At,Pt),Jt("WebGLRenderer: Texture has been resized from ("+ft.width+"x"+ft.height+") to ("+At+"x"+Pt+")."),ut}else return"data"in U&&Jt("WebGLRenderer: Image in DataTexture is too big ("+ft.width+"x"+ft.height+")."),U;return U}function M(U){return U.generateMipmaps}function _(U){i.generateMipmap(U)}function A(U){return U.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:U.isWebGL3DRenderTarget?i.TEXTURE_3D:U.isWebGLArrayRenderTarget||U.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function b(U,w,$,_t,ft,At=!1){if(U!==null){if(i[U]!==void 0)return i[U];Jt("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+U+"'")}let Pt;_t&&(Pt=t.get("EXT_texture_norm16"),Pt||Jt("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let ut=w;if(w===i.RED&&($===i.FLOAT&&(ut=i.R32F),$===i.HALF_FLOAT&&(ut=i.R16F),$===i.UNSIGNED_BYTE&&(ut=i.R8),$===i.UNSIGNED_SHORT&&Pt&&(ut=Pt.R16_EXT),$===i.SHORT&&Pt&&(ut=Pt.R16_SNORM_EXT)),w===i.RED_INTEGER&&($===i.UNSIGNED_BYTE&&(ut=i.R8UI),$===i.UNSIGNED_SHORT&&(ut=i.R16UI),$===i.UNSIGNED_INT&&(ut=i.R32UI),$===i.BYTE&&(ut=i.R8I),$===i.SHORT&&(ut=i.R16I),$===i.INT&&(ut=i.R32I)),w===i.RG&&($===i.FLOAT&&(ut=i.RG32F),$===i.HALF_FLOAT&&(ut=i.RG16F),$===i.UNSIGNED_BYTE&&(ut=i.RG8),$===i.UNSIGNED_SHORT&&Pt&&(ut=Pt.RG16_EXT),$===i.SHORT&&Pt&&(ut=Pt.RG16_SNORM_EXT)),w===i.RG_INTEGER&&($===i.UNSIGNED_BYTE&&(ut=i.RG8UI),$===i.UNSIGNED_SHORT&&(ut=i.RG16UI),$===i.UNSIGNED_INT&&(ut=i.RG32UI),$===i.BYTE&&(ut=i.RG8I),$===i.SHORT&&(ut=i.RG16I),$===i.INT&&(ut=i.RG32I)),w===i.RGB_INTEGER&&($===i.UNSIGNED_BYTE&&(ut=i.RGB8UI),$===i.UNSIGNED_SHORT&&(ut=i.RGB16UI),$===i.UNSIGNED_INT&&(ut=i.RGB32UI),$===i.BYTE&&(ut=i.RGB8I),$===i.SHORT&&(ut=i.RGB16I),$===i.INT&&(ut=i.RGB32I)),w===i.RGBA_INTEGER&&($===i.UNSIGNED_BYTE&&(ut=i.RGBA8UI),$===i.UNSIGNED_SHORT&&(ut=i.RGBA16UI),$===i.UNSIGNED_INT&&(ut=i.RGBA32UI),$===i.BYTE&&(ut=i.RGBA8I),$===i.SHORT&&(ut=i.RGBA16I),$===i.INT&&(ut=i.RGBA32I)),w===i.RGB&&($===i.UNSIGNED_SHORT&&Pt&&(ut=Pt.RGB16_EXT),$===i.SHORT&&Pt&&(ut=Pt.RGB16_SNORM_EXT),$===i.UNSIGNED_INT_5_9_9_9_REV&&(ut=i.RGB9_E5),$===i.UNSIGNED_INT_10F_11F_11F_REV&&(ut=i.R11F_G11F_B10F)),w===i.RGBA){let ht=At?Qs:he.getTransfer(ft);$===i.FLOAT&&(ut=i.RGBA32F),$===i.HALF_FLOAT&&(ut=i.RGBA16F),$===i.UNSIGNED_BYTE&&(ut=ht===Se?i.SRGB8_ALPHA8:i.RGBA8),$===i.UNSIGNED_SHORT&&Pt&&(ut=Pt.RGBA16_EXT),$===i.SHORT&&Pt&&(ut=Pt.RGBA16_SNORM_EXT),$===i.UNSIGNED_SHORT_4_4_4_4&&(ut=i.RGBA4),$===i.UNSIGNED_SHORT_5_5_5_1&&(ut=i.RGB5_A1)}return(ut===i.R16F||ut===i.R32F||ut===i.RG16F||ut===i.RG32F||ut===i.RGBA16F||ut===i.RGBA32F)&&t.get("EXT_color_buffer_float"),ut}function x(U,w){let $;return U?w===null||w===Un||w===Yi?$=i.DEPTH24_STENCIL8:w===An?$=i.DEPTH32F_STENCIL8:w===Es&&($=i.DEPTH24_STENCIL8,Jt("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):w===null||w===Un||w===Yi?$=i.DEPTH_COMPONENT24:w===An?$=i.DEPTH_COMPONENT32F:w===Es&&($=i.DEPTH_COMPONENT16),$}function S(U,w){return M(U)===!0||U.isFramebufferTexture&&U.minFilter!==He&&U.minFilter!==nn?Math.log2(Math.max(w.width,w.height))+1:U.mipmaps.length>0?U.mipmaps.length:U.isCompressedTexture&&Array.isArray(U.image)?w.mipmaps.length:1}function E(U){let w=new WeakRef(U);n.get(U).__ref=w,m.add(w),v.register(U,w,w)}function R(U){let w=n.get(U).__ref;w!==void 0&&(m.delete(w),v.unregister(w))}function C(U){G(U.target)}function P(U){L(U.target)}function G(U){U.removeEventListener("dispose",C),R(U),I(U),U.isVideoTexture&&u.delete(U),U.isHTMLTexture&&h.delete(U)}function L(U){U.removeEventListener("dispose",P),R(U),W(U)}function N(){for(let U of m){let w=U.deref();w!==void 0&&(w.isRenderTarget===!0?L(w):G(w))}m.clear(),h.clear()}function I(U){let w=n.get(U);if(w.__webglInit===void 0)return;let $=U.source,_t=f.get($);if(_t){let ft=_t[w.__cacheKey];ft.usedTimes--,ft.usedTimes===0&&O(U),Object.keys(_t).length===0&&f.delete($)}n.remove(U)}function O(U){let w=n.get(U);i.deleteTexture(w.__webglTexture);let $=U.source,_t=f.get($);delete _t[w.__cacheKey],o.memory.textures--}function W(U){let w=n.get(U);w.__depthDisposeCallback&&w.__depthDisposeCallback();let $=U.depthTexture;if($&&$.renderTarget===U&&G($),U.isWebGLCubeRenderTarget)for(let ft=0;ft<6;ft++){if(Array.isArray(w.__webglFramebuffer[ft]))for(let At=0;At<w.__webglFramebuffer[ft].length;At++)i.deleteFramebuffer(w.__webglFramebuffer[ft][At]);else i.deleteFramebuffer(w.__webglFramebuffer[ft]);w.__webglDepthbuffer&&i.deleteRenderbuffer(w.__webglDepthbuffer[ft])}else{if(Array.isArray(w.__webglFramebuffer))for(let ft=0;ft<w.__webglFramebuffer.length;ft++)i.deleteFramebuffer(w.__webglFramebuffer[ft]);else i.deleteFramebuffer(w.__webglFramebuffer);if(w.__webglDepthbuffer&&i.deleteRenderbuffer(w.__webglDepthbuffer),w.__webglMultisampledFramebuffer&&i.deleteFramebuffer(w.__webglMultisampledFramebuffer),w.__webglColorRenderbuffer)for(let ft=0;ft<w.__webglColorRenderbuffer.length;ft++)w.__webglColorRenderbuffer[ft]&&i.deleteRenderbuffer(w.__webglColorRenderbuffer[ft]);w.__webglDepthRenderbuffer&&i.deleteRenderbuffer(w.__webglDepthRenderbuffer)}let _t=U.textures;for(let ft=0,At=_t.length;ft<At;ft++){let Pt=n.get(_t[ft]);Pt.__webglTexture&&(i.deleteTexture(Pt.__webglTexture),o.memory.textures--),n.remove(_t[ft])}n.remove(U)}let B=0;function z(){B=0}function H(){return B}function J(U){B=U}function rt(){let U=B;return U>=s.maxTextures&&Jt("WebGLTextures: Trying to use "+(U+1)+" texture units while this GPU supports only "+s.maxTextures),B+=1,U}function k(U){let w=[];return w.push(U.wrapS),w.push(U.wrapT),w.push(U.wrapR||0),w.push(U.magFilter),w.push(U.minFilter),w.push(U.anisotropy),w.push(U.internalFormat),w.push(U.format),w.push(U.type),w.push(U.generateMipmaps),w.push(U.mipmapsAutoUpdate),w.push(U.premultiplyAlpha),w.push(U.flipY),w.push(U.unpackAlignment),w.push(U.colorSpace),w.join()}function Y(U,w){let $=n.get(U);if(U.isVideoTexture&&Me(U),U.isRenderTargetTexture===!1&&U.isExternalTexture!==!0&&U.version>0&&$.__version!==U.version){let _t=U.image;if(_t===null)Jt("WebGLRenderer: Texture marked for update but no image data found.");else if(_t.complete===!1)Jt("WebGLRenderer: Texture marked for update but image is incomplete");else{st($,U,w);return}}else U.isExternalTexture&&($.__webglTexture=U.sourceTexture?U.sourceTexture:null);e.bindTexture(i.TEXTURE_2D,$.__webglTexture,i.TEXTURE0+w)}function Z(U,w){let $=n.get(U);if(U.isRenderTargetTexture===!1&&U.version>0&&$.__version!==U.version){st($,U,w);return}else U.isExternalTexture&&($.__webglTexture=U.sourceTexture?U.sourceTexture:null);e.bindTexture(i.TEXTURE_2D_ARRAY,$.__webglTexture,i.TEXTURE0+w)}function lt(U,w){let $=n.get(U);if(U.isRenderTargetTexture===!1&&U.version>0&&$.__version!==U.version){st($,U,w);return}e.bindTexture(i.TEXTURE_3D,$.__webglTexture,i.TEXTURE0+w)}function q(U,w){let $=n.get(U);if(U.version>0&&$.__version!==U.version){vt($,U,w);return}e.bindTexture(i.TEXTURE_CUBE_MAP,$.__webglTexture,i.TEXTURE0+w)}let K={[Ro]:i.REPEAT,[Vn]:i.CLAMP_TO_EDGE,[Po]:i.MIRRORED_REPEAT},tt={[He]:i.NEAREST,[oh]:i.NEAREST_MIPMAP_NEAREST,[wr]:i.NEAREST_MIPMAP_LINEAR,[nn]:i.LINEAR,[ha]:i.LINEAR_MIPMAP_NEAREST,[ci]:i.LINEAR_MIPMAP_LINEAR},et={[uh]:i.NEVER,[fc]:i.ALWAYS,[hh]:i.LESS,[hc]:i.LEQUAL,[dh]:i.EQUAL,[dc]:i.GEQUAL,[fh]:i.GREATER,[ph]:i.NOTEQUAL};function ct(U,w){if(w.type===An&&t.has("OES_texture_float_linear")===!1&&(w.magFilter===nn||w.magFilter===ha||w.magFilter===wr||w.magFilter===ci||w.minFilter===nn||w.minFilter===ha||w.minFilter===wr||w.minFilter===ci)&&Jt("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),i.texParameteri(U,i.TEXTURE_WRAP_S,K[w.wrapS]),i.texParameteri(U,i.TEXTURE_WRAP_T,K[w.wrapT]),(U===i.TEXTURE_3D||U===i.TEXTURE_2D_ARRAY)&&i.texParameteri(U,i.TEXTURE_WRAP_R,K[w.wrapR]),i.texParameteri(U,i.TEXTURE_MAG_FILTER,tt[w.magFilter]),i.texParameteri(U,i.TEXTURE_MIN_FILTER,tt[w.minFilter]),w.compareFunction&&(i.texParameteri(U,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(U,i.TEXTURE_COMPARE_FUNC,et[w.compareFunction])),t.has("EXT_texture_filter_anisotropic")===!0){if(w.magFilter===He||w.minFilter!==wr&&w.minFilter!==ci||w.type===An&&t.has("OES_texture_float_linear")===!1)return;if(w.anisotropy>1||n.get(w).__currentAnisotropy){let $=t.get("EXT_texture_filter_anisotropic");i.texParameterf(U,$.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(w.anisotropy,s.getMaxAnisotropy())),n.get(w).__currentAnisotropy=w.anisotropy}}}function it(U,w){let $=!1;U.__webglInit===void 0&&(U.__webglInit=!0,w.addEventListener("dispose",C),E(w));let _t=w.source,ft=f.get(_t);ft===void 0&&(ft={},f.set(_t,ft));let At=k(w);if(At!==U.__cacheKey){ft[At]===void 0&&(ft[At]={texture:i.createTexture(),usedTimes:0},o.memory.textures++,$=!0),ft[At].usedTimes++;let Pt=ft[U.__cacheKey];Pt!==void 0&&(ft[U.__cacheKey].usedTimes--,Pt.usedTimes===0&&O(w)),U.__cacheKey=At,U.__webglTexture=ft[At].texture}return $}function mt(U,w,$){return Math.floor(Math.floor(U/$)/w)}function gt(U,w,$,_t){let At=U.updateRanges;if(At.length===0)e.texSubImage2D(i.TEXTURE_2D,0,0,0,w.width,w.height,$,_t,w.data);else{At.sort((V,dt)=>V.start-dt.start);let Pt=0;for(let V=1;V<At.length;V++){let dt=At[Pt],ot=At[V],It=dt.start+dt.count,bt=mt(ot.start,w.width,4),Et=mt(dt.start,w.width,4);ot.start<=It+1&&bt===Et&&mt(ot.start+ot.count-1,w.width,4)===bt?dt.count=Math.max(dt.count,ot.start+ot.count-dt.start):(++Pt,At[Pt]=ot)}At.length=Pt+1;let ut=e.getParameter(i.UNPACK_ROW_LENGTH),ht=e.getParameter(i.UNPACK_SKIP_PIXELS),Ct=e.getParameter(i.UNPACK_SKIP_ROWS);e.pixelStorei(i.UNPACK_ROW_LENGTH,w.width);for(let V=0,dt=At.length;V<dt;V++){let ot=At[V],It=Math.floor(ot.start/4),bt=Math.ceil(ot.count/4),Et=It%w.width,Kt=Math.floor(It/w.width),se=bt,St=1;e.pixelStorei(i.UNPACK_SKIP_PIXELS,Et),e.pixelStorei(i.UNPACK_SKIP_ROWS,Kt),e.texSubImage2D(i.TEXTURE_2D,0,Et,Kt,se,St,$,_t,w.data)}U.clearUpdateRanges(),e.pixelStorei(i.UNPACK_ROW_LENGTH,ut),e.pixelStorei(i.UNPACK_SKIP_PIXELS,ht),e.pixelStorei(i.UNPACK_SKIP_ROWS,Ct)}}function st(U,w,$){let _t=i.TEXTURE_2D;(w.isDataArrayTexture||w.isCompressedArrayTexture)&&(_t=i.TEXTURE_2D_ARRAY),w.isData3DTexture&&(_t=i.TEXTURE_3D);let ft=it(U,w),At=w.source;e.bindTexture(_t,U.__webglTexture,i.TEXTURE0+$);let Pt=n.get(At);if(At.version!==Pt.__version||ft===!0){if(e.activeTexture(i.TEXTURE0+$),(typeof ImageBitmap<"u"&&w.image instanceof ImageBitmap)===!1){let St=he.getPrimaries(he.workingColorSpace),$t=w.colorSpace===hi?null:he.getPrimaries(w.colorSpace),ie=w.colorSpace===hi||St===$t?i.NONE:i.BROWSER_DEFAULT_WEBGL;e.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,w.flipY),e.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,w.premultiplyAlpha),e.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,ie)}e.pixelStorei(i.UNPACK_ALIGNMENT,w.unpackAlignment);let ht=y(w.image,!1,s.maxTextureSize);ht=kt(w,ht);let Ct=r.convert(w.format,w.colorSpace),V=r.convert(w.type),dt=b(w.internalFormat,Ct,V,w.normalized,w.colorSpace,w.isVideoTexture);ct(_t,w);let ot,It=w.mipmaps,bt=w.isVideoTexture!==!0,Et=Pt.__version===void 0||ft===!0,Kt=At.dataReady,se=S(w,ht);if(w.isDepthTexture)dt=x(w.format===ui,w.type),Et&&(bt?e.texStorage2D(i.TEXTURE_2D,1,dt,ht.width,ht.height):e.texImage2D(i.TEXTURE_2D,0,dt,ht.width,ht.height,0,Ct,V,null));else if(w.isDataTexture)if(It.length>0){bt&&Et&&e.texStorage2D(i.TEXTURE_2D,se,dt,It[0].width,It[0].height);for(let St=0,$t=It.length;St<$t;St++)ot=It[St],bt?Kt&&e.texSubImage2D(i.TEXTURE_2D,St,0,0,ot.width,ot.height,Ct,V,ot.data):e.texImage2D(i.TEXTURE_2D,St,dt,ot.width,ot.height,0,Ct,V,ot.data);w.generateMipmaps=!1}else bt?(Et&&e.texStorage2D(i.TEXTURE_2D,se,dt,ht.width,ht.height),Kt&&gt(w,ht,Ct,V)):e.texImage2D(i.TEXTURE_2D,0,dt,ht.width,ht.height,0,Ct,V,ht.data);else if(w.isCompressedTexture)if(w.isCompressedArrayTexture){bt&&Et&&e.texStorage3D(i.TEXTURE_2D_ARRAY,se,dt,It[0].width,It[0].height,ht.depth);for(let St=0,$t=It.length;St<$t;St++)if(ot=It[St],w.format!==Nn)if(Ct!==null)if(bt){if(Kt)if(w.layerUpdates.size>0){let ie=bc(ot.width,ot.height,w.format,w.type);for(let Dt of w.layerUpdates){let be=ot.data.subarray(Dt*ie/ot.data.BYTES_PER_ELEMENT,(Dt+1)*ie/ot.data.BYTES_PER_ELEMENT);e.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,St,0,0,Dt,ot.width,ot.height,1,Ct,be)}}else e.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,St,0,0,0,ot.width,ot.height,ht.depth,Ct,ot.data)}else e.compressedTexImage3D(i.TEXTURE_2D_ARRAY,St,dt,ot.width,ot.height,ht.depth,0,ot.data,0,0);else Jt("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else bt?Kt&&e.texSubImage3D(i.TEXTURE_2D_ARRAY,St,0,0,0,ot.width,ot.height,ht.depth,Ct,V,ot.data):e.texImage3D(i.TEXTURE_2D_ARRAY,St,dt,ot.width,ot.height,ht.depth,0,Ct,V,ot.data);w.layerUpdates.size>0&&w.clearLayerUpdates()}else{bt&&Et&&e.texStorage2D(i.TEXTURE_2D,se,dt,It[0].width,It[0].height);for(let St=0,$t=It.length;St<$t;St++)ot=It[St],w.format!==Nn?Ct!==null?bt?Kt&&e.compressedTexSubImage2D(i.TEXTURE_2D,St,0,0,ot.width,ot.height,Ct,ot.data):e.compressedTexImage2D(i.TEXTURE_2D,St,dt,ot.width,ot.height,0,ot.data):Jt("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):bt?Kt&&e.texSubImage2D(i.TEXTURE_2D,St,0,0,ot.width,ot.height,Ct,V,ot.data):e.texImage2D(i.TEXTURE_2D,St,dt,ot.width,ot.height,0,Ct,V,ot.data)}else if(w.isDataArrayTexture)if(bt){if(Et&&e.texStorage3D(i.TEXTURE_2D_ARRAY,se,dt,ht.width,ht.height,ht.depth),Kt)if(w.layerUpdates.size>0){let St=bc(ht.width,ht.height,w.format,w.type);for(let $t of w.layerUpdates){let ie=ht.data.subarray($t*St/ht.data.BYTES_PER_ELEMENT,($t+1)*St/ht.data.BYTES_PER_ELEMENT);e.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,$t,ht.width,ht.height,1,Ct,V,ie)}w.clearLayerUpdates()}else e.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,ht.width,ht.height,ht.depth,Ct,V,ht.data)}else e.texImage3D(i.TEXTURE_2D_ARRAY,0,dt,ht.width,ht.height,ht.depth,0,Ct,V,ht.data);else if(w.isData3DTexture)bt?(Et&&e.texStorage3D(i.TEXTURE_3D,se,dt,ht.width,ht.height,ht.depth),Kt&&e.texSubImage3D(i.TEXTURE_3D,0,0,0,0,ht.width,ht.height,ht.depth,Ct,V,ht.data)):e.texImage3D(i.TEXTURE_3D,0,dt,ht.width,ht.height,ht.depth,0,Ct,V,ht.data);else if(w.isFramebufferTexture){if(Et)if(bt)e.texStorage2D(i.TEXTURE_2D,se,dt,ht.width,ht.height);else{let St=ht.width,$t=ht.height;for(let ie=0;ie<se;ie++)e.texImage2D(i.TEXTURE_2D,ie,dt,St,$t,0,Ct,V,null),St>>=1,$t>>=1}}else if(w.isHTMLTexture){if("texElementImage2D"in i){let St=i.canvas;if(St.hasAttribute("layoutsubtree")||St.setAttribute("layoutsubtree","true"),ht.parentNode!==St){St.appendChild(ht),h.add(w),St.onpaint=$t=>{let ie=$t.changedElements;for(let Dt of h)ie.includes(Dt.image)&&(Dt.needsUpdate=!0)},St.requestPaint();return}if(i.texElementImage2D.length===3)i.texElementImage2D(i.TEXTURE_2D,i.RGBA8,ht);else{let ie=i.RGBA,Dt=i.RGBA,be=i.UNSIGNED_BYTE;i.texElementImage2D(i.TEXTURE_2D,0,ie,Dt,be,ht)}i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}}else if(It.length>0){if(bt&&Et){let St=Zt(It[0]);e.texStorage2D(i.TEXTURE_2D,se,dt,St.width,St.height)}for(let St=0,$t=It.length;St<$t;St++)ot=It[St],bt?Kt&&e.texSubImage2D(i.TEXTURE_2D,St,0,0,Ct,V,ot):e.texImage2D(i.TEXTURE_2D,St,dt,Ct,V,ot);w.generateMipmaps=!1}else if(bt){if(Et){let St=Zt(ht);e.texStorage2D(i.TEXTURE_2D,se,dt,St.width,St.height)}Kt&&e.texSubImage2D(i.TEXTURE_2D,0,0,0,Ct,V,ht)}else e.texImage2D(i.TEXTURE_2D,0,dt,Ct,V,ht);M(w)&&w.mipmapsAutoUpdate===!0&&_(_t),Pt.__version=At.version,w.onUpdate&&w.onUpdate(w)}U.__version=w.version}function vt(U,w,$){if(w.image.length!==6)return;let _t=it(U,w),ft=w.source;e.bindTexture(i.TEXTURE_CUBE_MAP,U.__webglTexture,i.TEXTURE0+$);let At=n.get(ft);if(ft.version!==At.__version||_t===!0){e.activeTexture(i.TEXTURE0+$);let Pt=he.getPrimaries(he.workingColorSpace),ut=w.colorSpace===hi?null:he.getPrimaries(w.colorSpace),ht=w.colorSpace===hi||Pt===ut?i.NONE:i.BROWSER_DEFAULT_WEBGL;e.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,w.flipY),e.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,w.premultiplyAlpha),e.pixelStorei(i.UNPACK_ALIGNMENT,w.unpackAlignment),e.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,ht);let Ct=w.isCompressedTexture||w.image[0].isCompressedTexture,V=w.image[0]&&w.image[0].isDataTexture,dt=[];for(let Dt=0;Dt<6;Dt++)!Ct&&!V?dt[Dt]=y(w.image[Dt],!0,s.maxCubemapSize):dt[Dt]=V?w.image[Dt].image:w.image[Dt],dt[Dt]=kt(w,dt[Dt]);let ot=dt[0],It=r.convert(w.format,w.colorSpace),bt=r.convert(w.type),Et=b(w.internalFormat,It,bt,w.normalized,w.colorSpace),Kt=w.isVideoTexture!==!0,se=At.__version===void 0||_t===!0,St=ft.dataReady,$t=S(w,ot);ct(i.TEXTURE_CUBE_MAP,w);let ie;if(w.isDepthTexture){if(Et=x(w.format===ui,w.type),se)if(Kt)e.texStorage2D(i.TEXTURE_CUBE_MAP,1,Et,ot.width,ot.height);else for(let Dt=0;Dt<6;Dt++)e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,0,Et,ot.width,ot.height,0,It,bt,null)}else if(Ct){Kt&&se&&e.texStorage2D(i.TEXTURE_CUBE_MAP,$t,Et,ot.width,ot.height);for(let Dt=0;Dt<6;Dt++){ie=dt[Dt].mipmaps;for(let be=0;be<ie.length;be++){let ze=ie[be];w.format!==Nn?It!==null?Kt?St&&e.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,be,0,0,ze.width,ze.height,It,ze.data):e.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,be,Et,ze.width,ze.height,0,ze.data):Jt("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Kt?St&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,be,0,0,ze.width,ze.height,It,bt,ze.data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,be,Et,ze.width,ze.height,0,It,bt,ze.data)}}}else{if(ie=w.mipmaps,Kt&&se){ie.length>0&&$t++;let Dt=Zt(dt[0]);e.texStorage2D(i.TEXTURE_CUBE_MAP,$t,Et,Dt.width,Dt.height)}for(let Dt=0;Dt<6;Dt++)if(V){Kt?St&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,0,0,0,dt[Dt].width,dt[Dt].height,It,bt,dt[Dt].data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,0,Et,dt[Dt].width,dt[Dt].height,0,It,bt,dt[Dt].data);for(let be=0;be<ie.length;be++){let gi=ie[be].image[Dt].image;Kt?St&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,be+1,0,0,gi.width,gi.height,It,bt,gi.data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,be+1,Et,gi.width,gi.height,0,It,bt,gi.data)}}else{Kt?St&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,0,0,0,It,bt,dt[Dt]):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,0,Et,It,bt,dt[Dt]);for(let be=0;be<ie.length;be++){let ze=ie[be];Kt?St&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,be+1,0,0,It,bt,ze.image[Dt]):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Dt,be+1,Et,It,bt,ze.image[Dt])}}}M(w)&&w.mipmapsAutoUpdate===!0&&_(i.TEXTURE_CUBE_MAP),At.__version=ft.version,w.onUpdate&&w.onUpdate(w)}U.__version=w.version}function xt(U,w,$,_t,ft,At){let Pt=r.convert($.format,$.colorSpace),ut=r.convert($.type),ht=b($.internalFormat,Pt,ut,$.normalized,$.colorSpace),Ct=n.get(w),V=n.get($);if(V.__renderTarget=w,!Ct.__hasExternalTextures){let dt=Math.max(1,w.width>>At),ot=Math.max(1,w.height>>At);ft===i.TEXTURE_3D||ft===i.TEXTURE_2D_ARRAY?e.texImage3D(ft,At,ht,dt,ot,w.depth,0,Pt,ut,null):e.texImage2D(ft,At,ht,dt,ot,0,Pt,ut,null)}e.bindFramebuffer(i.FRAMEBUFFER,U),Mt(w)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,_t,ft,V.__webglTexture,0,Qt(w)):(ft===i.TEXTURE_2D||ft>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&ft<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,_t,ft,V.__webglTexture,At),e.bindFramebuffer(i.FRAMEBUFFER,null)}function wt(U,w,$){if(i.bindRenderbuffer(i.RENDERBUFFER,U),w.depthBuffer){let _t=w.depthTexture,ft=_t&&_t.isDepthTexture?_t.type:null,At=x(w.stencilBuffer,ft),Pt=w.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;Mt(w)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,Qt(w),At,w.width,w.height):$?i.renderbufferStorageMultisample(i.RENDERBUFFER,Qt(w),At,w.width,w.height):i.renderbufferStorage(i.RENDERBUFFER,At,w.width,w.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,Pt,i.RENDERBUFFER,U)}else{let _t=w.textures;for(let ft=0;ft<_t.length;ft++){let At=_t[ft],Pt=r.convert(At.format,At.colorSpace),ut=r.convert(At.type),ht=b(At.internalFormat,Pt,ut,At.normalized,At.colorSpace);Mt(w)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,Qt(w),ht,w.width,w.height):$?i.renderbufferStorageMultisample(i.RENDERBUFFER,Qt(w),ht,w.width,w.height):i.renderbufferStorage(i.RENDERBUFFER,ht,w.width,w.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function Ot(U,w,$){let _t=w.isWebGLCubeRenderTarget===!0;if(e.bindFramebuffer(i.FRAMEBUFFER,U),!(w.depthTexture&&w.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let ft=n.get(w.depthTexture);ft.__renderTarget=w;let At=_t?w.depthTexture.image[0]:w.depthTexture.image;(!ft.__webglTexture||At.width!==w.width||At.height!==w.height)&&(At.width=w.width,At.height=w.height,w.depthTexture.needsUpdate=!0),_t?q(w.depthTexture,0):Y(w.depthTexture,0);let Pt=ft.__webglTexture,ut=Qt(w),ht=_t?i.TEXTURE_CUBE_MAP_POSITIVE_X+$:i.TEXTURE_2D,Ct=w.depthTexture.format===ui?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;if(w.depthTexture.format===ri)Mt(w)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,Ct,ht,Pt,0,ut):i.framebufferTexture2D(i.FRAMEBUFFER,Ct,ht,Pt,0);else if(w.depthTexture.format===ui)Mt(w)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,Ct,ht,Pt,0,ut):i.framebufferTexture2D(i.FRAMEBUFFER,Ct,ht,Pt,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function Bt(U){let w=n.get(U),$=U.isWebGLCubeRenderTarget===!0;if(w.__boundDepthTexture!==U.depthTexture){let _t=U.depthTexture;if(w.__depthDisposeCallback&&w.__depthDisposeCallback(),_t){let ft=()=>{delete w.__boundDepthTexture,delete w.__depthDisposeCallback,_t.removeEventListener("dispose",ft)};_t.addEventListener("dispose",ft),w.__depthDisposeCallback=ft}w.__boundDepthTexture=_t}if(U.depthTexture&&!w.__autoAllocateDepthBuffer)if($)for(let _t=0;_t<6;_t++)Ot(w.__webglFramebuffer[_t],U,_t);else U.texture.mipmaps.length>0?Ot(w.__webglFramebuffer[0],U,0):Ot(w.__webglFramebuffer,U,0);else if($){w.__webglDepthbuffer=[];for(let _t=0;_t<6;_t++)if(e.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer[_t]),w.__webglDepthbuffer[_t]===void 0)w.__webglDepthbuffer[_t]=i.createRenderbuffer(),wt(w.__webglDepthbuffer[_t],U,!1);else{let ft=U.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,At=w.__webglDepthbuffer[_t];i.bindRenderbuffer(i.RENDERBUFFER,At),i.framebufferRenderbuffer(i.FRAMEBUFFER,ft,i.RENDERBUFFER,At)}}else if(U.texture.mipmaps.length>0?e.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer[0]):e.bindFramebuffer(i.FRAMEBUFFER,w.__webglFramebuffer),w.__webglDepthbuffer===void 0)w.__webglDepthbuffer=i.createRenderbuffer(),wt(w.__webglDepthbuffer,U,!1);else{let ft=U.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,At=w.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,At),i.framebufferRenderbuffer(i.FRAMEBUFFER,ft,i.RENDERBUFFER,At)}e.bindFramebuffer(i.FRAMEBUFFER,null)}function Vt(U,w,$){let _t=n.get(U);w!==void 0&&xt(_t.__webglFramebuffer,U,U.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),$!==void 0&&Bt(U)}function Tt(U){let w=U.texture,$=n.get(U),_t=n.get(w);U.addEventListener("dispose",P),E(U);let ft=U.textures,At=U.isWebGLCubeRenderTarget===!0,Pt=ft.length>1;if(Pt||(_t.__webglTexture===void 0&&(_t.__webglTexture=i.createTexture()),_t.__version=w.version,o.memory.textures++),At){$.__webglFramebuffer=[];for(let ut=0;ut<6;ut++)if(w.mipmaps.length>0){$.__webglFramebuffer[ut]=[];for(let ht=0;ht<w.mipmaps.length;ht++)$.__webglFramebuffer[ut][ht]=i.createFramebuffer()}else $.__webglFramebuffer[ut]=i.createFramebuffer()}else{if(w.mipmaps.length>0){$.__webglFramebuffer=[];for(let ut=0;ut<w.mipmaps.length;ut++)$.__webglFramebuffer[ut]=i.createFramebuffer()}else $.__webglFramebuffer=i.createFramebuffer();if(Pt)for(let ut=0,ht=ft.length;ut<ht;ut++){let Ct=n.get(ft[ut]);Ct.__webglTexture===void 0&&(Ct.__webglTexture=i.createTexture(),o.memory.textures++)}if(U.samples>0&&Mt(U)===!1){$.__webglMultisampledFramebuffer=i.createFramebuffer(),$.__webglColorRenderbuffer=[],e.bindFramebuffer(i.FRAMEBUFFER,$.__webglMultisampledFramebuffer);for(let ut=0;ut<ft.length;ut++){let ht=ft[ut];$.__webglColorRenderbuffer[ut]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,$.__webglColorRenderbuffer[ut]);let Ct=r.convert(ht.format,ht.colorSpace),V=r.convert(ht.type),dt=b(ht.internalFormat,Ct,V,ht.normalized,ht.colorSpace,U.isXRRenderTarget===!0),ot=Qt(U);i.renderbufferStorageMultisample(i.RENDERBUFFER,ot,dt,U.width,U.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+ut,i.RENDERBUFFER,$.__webglColorRenderbuffer[ut])}i.bindRenderbuffer(i.RENDERBUFFER,null),U.depthBuffer&&($.__webglDepthRenderbuffer=i.createRenderbuffer(),wt($.__webglDepthRenderbuffer,U,!0)),e.bindFramebuffer(i.FRAMEBUFFER,null)}}if(At){e.bindTexture(i.TEXTURE_CUBE_MAP,_t.__webglTexture),ct(i.TEXTURE_CUBE_MAP,w);for(let ut=0;ut<6;ut++)if(w.mipmaps.length>0)for(let ht=0;ht<w.mipmaps.length;ht++)xt($.__webglFramebuffer[ut][ht],U,w,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+ut,ht);else xt($.__webglFramebuffer[ut],U,w,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+ut,0);M(w)?_(i.TEXTURE_CUBE_MAP):w.mipmaps.length>0&&i.texParameteri(i.TEXTURE_CUBE_MAP,i.TEXTURE_MAX_LEVEL,w.mipmaps.length-1),e.unbindTexture()}else if(Pt){for(let ut=0,ht=ft.length;ut<ht;ut++){let Ct=ft[ut],V=n.get(Ct),dt=i.TEXTURE_2D;(U.isWebGL3DRenderTarget||U.isWebGLArrayRenderTarget)&&(dt=U.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),e.bindTexture(dt,V.__webglTexture),ct(dt,Ct),xt($.__webglFramebuffer,U,Ct,i.COLOR_ATTACHMENT0+ut,dt,0),M(Ct)&&_(dt)}e.unbindTexture()}else{let ut=i.TEXTURE_2D;if((U.isWebGL3DRenderTarget||U.isWebGLArrayRenderTarget)&&(ut=U.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),e.bindTexture(ut,_t.__webglTexture),ct(ut,w),w.mipmaps.length>0)for(let ht=0;ht<w.mipmaps.length;ht++)xt($.__webglFramebuffer[ht],U,w,i.COLOR_ATTACHMENT0,ut,ht);else xt($.__webglFramebuffer,U,w,i.COLOR_ATTACHMENT0,ut,0);M(w)?_(ut):w.mipmaps.length>0&&i.texParameteri(ut,i.TEXTURE_MAX_LEVEL,w.mipmaps.length-1),e.unbindTexture()}U.depthBuffer&&Bt(U)}function D(U){let w=U.textures;for(let $=0,_t=w.length;$<_t;$++){let ft=w[$];if(M(ft)&&ft.mipmapsAutoUpdate===!0){let At=A(U),Pt=n.get(ft).__webglTexture;e.bindTexture(At,Pt),_(At),e.unbindTexture()}}}let jt=[];function Gt(U){if(U.samples>0){if(Mt(U)===!1){let w=U.textures,$=U.width,_t=U.height,ft=i.COLOR_BUFFER_BIT,At=U.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,Pt=n.get(U),ut=w.length>1;if(ut)for(let Ct=0;Ct<w.length;Ct++)e.bindFramebuffer(i.FRAMEBUFFER,Pt.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+Ct,i.RENDERBUFFER,null),e.bindFramebuffer(i.FRAMEBUFFER,Pt.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+Ct,i.TEXTURE_2D,null,0);e.bindFramebuffer(i.READ_FRAMEBUFFER,Pt.__webglMultisampledFramebuffer),U.texture.mipmaps.length>0?e.bindFramebuffer(i.DRAW_FRAMEBUFFER,Pt.__webglFramebuffer[0]):e.bindFramebuffer(i.DRAW_FRAMEBUFFER,Pt.__webglFramebuffer);for(let Ct=0;Ct<w.length;Ct++){if(U.resolveDepthBuffer&&(U.depthBuffer&&(ft|=i.DEPTH_BUFFER_BIT),U.stencilBuffer&&U.resolveStencilBuffer&&(ft|=i.STENCIL_BUFFER_BIT)),ut){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,Pt.__webglColorRenderbuffer[Ct]);let V=n.get(w[Ct]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,V,0)}i.blitFramebuffer(0,0,$,_t,0,0,$,_t,ft,i.NEAREST),l===!0&&(jt.length=0,jt.push(i.COLOR_ATTACHMENT0+Ct),U.depthBuffer&&U.storeMultisampledDepthBuffer===!1&&jt.push(At),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,jt))}if(e.bindFramebuffer(i.READ_FRAMEBUFFER,null),e.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),ut)for(let Ct=0;Ct<w.length;Ct++){e.bindFramebuffer(i.FRAMEBUFFER,Pt.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+Ct,i.RENDERBUFFER,Pt.__webglColorRenderbuffer[Ct]);let V=n.get(w[Ct]).__webglTexture;e.bindFramebuffer(i.FRAMEBUFFER,Pt.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+Ct,i.TEXTURE_2D,V,0)}e.bindFramebuffer(i.DRAW_FRAMEBUFFER,Pt.__webglMultisampledFramebuffer)}else if(U.depthBuffer&&U.storeMultisampledDepthBuffer===!1&&l){let w=U.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[w])}}}function Qt(U){return Math.min(s.maxSamples,U.samples)}function Mt(U){let w=n.get(U);return U.samples>0&&t.has("WEBGL_multisampled_render_to_texture")===!0&&w.__useRenderToTexture!==!1}function Me(U){let w=o.render.frame;u.get(U)!==w&&(u.set(U,w),U.update())}function kt(U,w){let $=U.colorSpace,_t=U.format,ft=U.type;return U.isCompressedTexture===!0||U.isVideoTexture===!0||$!==Js&&$!==hi&&(he.getTransfer($)===Se?(_t!==Nn||ft!==un)&&Jt("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):te("WebGLTextures: Unsupported texture color space:",$)),w}function Zt(U){return typeof HTMLImageElement<"u"&&U instanceof HTMLImageElement?(c.width=U.naturalWidth||U.width,c.height=U.naturalHeight||U.height):typeof VideoFrame<"u"&&U instanceof VideoFrame?(c.width=U.displayWidth,c.height=U.displayHeight):(c.width=U.width,c.height=U.height),c}this.allocateTextureUnit=rt,this.resetTextureUnits=z,this.getTextureUnits=H,this.setTextureUnits=J,this.setTexture2D=Y,this.setTexture2DArray=Z,this.setTexture3D=lt,this.setTextureCube=q,this.rebindTextures=Vt,this.setupRenderTarget=Tt,this.updateRenderTargetMipmap=D,this.updateMultisampleRenderTarget=Gt,this.setupDepthRenderbuffer=Bt,this.setupFrameBufferTexture=xt,this.useMultisampledRTT=Mt,this.dispose=N}function _x(i,t){function e(n,s=hi){let r,o=he.getTransfer(s);if(n===un)return i.UNSIGNED_BYTE;if(n===fa)return i.UNSIGNED_SHORT_4_4_4_4;if(n===pa)return i.UNSIGNED_SHORT_5_5_5_1;if(n===ac)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===lc)return i.UNSIGNED_INT_10F_11F_11F_REV;if(n===rc)return i.BYTE;if(n===oc)return i.SHORT;if(n===Es)return i.UNSIGNED_SHORT;if(n===da)return i.INT;if(n===Un)return i.UNSIGNED_INT;if(n===An)return i.FLOAT;if(n===Dn)return i.HALF_FLOAT;if(n===cc)return i.ALPHA;if(n===uc)return i.RGB;if(n===Nn)return i.RGBA;if(n===ri)return i.DEPTH_COMPONENT;if(n===ui)return i.DEPTH_STENCIL;if(n===ma)return i.RED;if(n===ga)return i.RED_INTEGER;if(n===Pi)return i.RG;if(n===xa)return i.RG_INTEGER;if(n===va)return i.RGBA_INTEGER;if(n===Tr||n===Er||n===Cr||n===Ir)if(o===Se)if(r=t.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(n===Tr)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===Er)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===Cr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===Ir)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=t.get("WEBGL_compressed_texture_s3tc"),r!==null){if(n===Tr)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===Er)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===Cr)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===Ir)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===_a||n===ya||n===Ma||n===Sa)if(r=t.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(n===_a)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===ya)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===Ma)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===Sa)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===ba||n===Aa||n===wa||n===Ta||n===Ea||n===Rr||n===Ca)if(r=t.get("WEBGL_compressed_texture_etc"),r!==null){if(n===ba||n===Aa)return o===Se?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(n===wa)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC;if(n===Ta)return r.COMPRESSED_R11_EAC;if(n===Ea)return r.COMPRESSED_SIGNED_R11_EAC;if(n===Rr)return r.COMPRESSED_RG11_EAC;if(n===Ca)return r.COMPRESSED_SIGNED_RG11_EAC}else return null;if(n===Ia||n===Ra||n===Pa||n===La||n===Ua||n===Da||n===Na||n===Fa||n===Oa||n===Ba||n===ka||n===za||n===Va||n===Ga)if(r=t.get("WEBGL_compressed_texture_astc"),r!==null){if(n===Ia)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===Ra)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===Pa)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===La)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===Ua)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===Da)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===Na)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===Fa)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===Oa)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===Ba)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===ka)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===za)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===Va)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===Ga)return o===Se?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===Ha||n===Wa||n===Xa)if(r=t.get("EXT_texture_compression_bptc"),r!==null){if(n===Ha)return o===Se?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===Wa)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===Xa)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===Ya||n===qa||n===Pr||n===Ka)if(r=t.get("EXT_texture_compression_rgtc"),r!==null){if(n===Ya)return r.COMPRESSED_RED_RGTC1_EXT;if(n===qa)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===Pr)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===Ka)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===Yi?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:e}}var yx=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,Mx=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,Lc=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(t,e){if(this.texture===null){let n=new hr(t.texture);(t.depthNear!==e.depthNear||t.depthFar!==e.depthFar)&&(this.depthNear=t.depthNear,this.depthFar=t.depthFar),this.texture=n}}getMesh(t){if(this.texture!==null&&this.mesh===null){let e=t.cameras[0].viewport,n=new ln({vertexShader:yx,fragmentShader:Mx,uniforms:{depthColor:{value:this.texture},depthWidth:{value:e.z},depthHeight:{value:e.w}}});this.mesh=new Ye(new gr(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},Uc=class extends Hn{constructor(t,e){super();let n=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,u=null,h=null,d=null,f=null,m=null,v=typeof XRWebGLBinding<"u",g=new Lc,p={},y=e.getContextAttributes(),M=null,_=null,A=[],b=[],x=new Yt,S=null,E=null,R=new en;R.viewport=new Ce;let C=new en;C.viewport=new Ce;let P=[R,C],G=new la,L=null,N=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(k){let Y=A[k];return Y===void 0&&(Y=new xs,A[k]=Y),Y.getTargetRaySpace()},this.getControllerGrip=function(k){let Y=A[k];return Y===void 0&&(Y=new xs,A[k]=Y),Y.getGripSpace()},this.getHand=function(k){let Y=A[k];return Y===void 0&&(Y=new xs,A[k]=Y),Y.getHandSpace()};function I(k){let Y=b.indexOf(k.inputSource);if(Y===-1)return;let Z=A[Y];Z!==void 0&&(Z.update(k.inputSource,k.frame,c||o),Z.dispatchEvent({type:k.type,data:k.inputSource}))}function O(){s.removeEventListener("select",I),s.removeEventListener("selectstart",I),s.removeEventListener("selectend",I),s.removeEventListener("squeeze",I),s.removeEventListener("squeezestart",I),s.removeEventListener("squeezeend",I),s.removeEventListener("end",O),s.removeEventListener("inputsourceschange",W);for(let k=0;k<A.length;k++){let Y=b[k];Y!==null&&(b[k]=null,A[k].disconnect(Y))}L=null,N=null,g.reset();for(let k in p)delete p[k];if(t.setRenderTarget(M),f=null,d=null,h=null,s=null,_=null,rt.stop(),n.isPresenting=!1,t.setPixelRatio(S),t.setSize(x.width,x.height,!1),E!==null){let k=E.camera;k.fov=E.fov,k.zoom=E.zoom,k.updateProjectionMatrix(),E=null}n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(k){r=k,n.isPresenting===!0&&Jt("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(k){a=k,n.isPresenting===!0&&Jt("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(k){c=k},this.getBaseLayer=function(){return d!==null?d:f},this.getBinding=function(){return h===null&&v&&(h=new XRWebGLBinding(s,e)),h},this.getFrame=function(){return m},this.getSession=function(){return s},this.setSession=async function(k){if(s=k,s!==null){if(M=t.getRenderTarget(),s.addEventListener("select",I),s.addEventListener("selectstart",I),s.addEventListener("selectend",I),s.addEventListener("squeeze",I),s.addEventListener("squeezestart",I),s.addEventListener("squeezeend",I),s.addEventListener("end",O),s.addEventListener("inputsourceschange",W),y.xrCompatible!==!0&&await e.makeXRCompatible(),S=t.getPixelRatio(),t.getSize(x),v&&"createProjectionLayer"in XRWebGLBinding.prototype){let Z=null,lt=null,q=null;y.depth&&(q=y.stencil?e.DEPTH24_STENCIL8:e.DEPTH_COMPONENT24,Z=y.stencil?ui:ri,lt=y.stencil?Yi:Un);let K={colorFormat:e.RGBA8,depthFormat:q,scaleFactor:r};h=this.getBinding(),d=h.createProjectionLayer(K),s.updateRenderState({layers:[d]}),t.setPixelRatio(1),t.setSize(d.textureWidth,d.textureHeight,!1),_=new gn(d.textureWidth,d.textureHeight,{format:Nn,type:un,depthTexture:new ai(d.textureWidth,d.textureHeight,lt,void 0,void 0,void 0,void 0,void 0,void 0,Z),stencilBuffer:y.stencil,colorSpace:t.outputColorSpace,samples:y.antialias?4:0,resolveDepthBuffer:d.ignoreDepthValues===!1,resolveStencilBuffer:d.ignoreDepthValues===!1,storeMultisampledDepthBuffer:d.ignoreDepthValues===!1,storeMultisampledStencilBuffer:d.ignoreDepthValues===!1})}else{let Z={antialias:y.antialias,alpha:!0,depth:y.depth,stencil:y.stencil,framebufferScaleFactor:r};f=new XRWebGLLayer(s,e,Z),s.updateRenderState({baseLayer:f}),t.setPixelRatio(1),t.setSize(f.framebufferWidth,f.framebufferHeight,!1),_=new gn(f.framebufferWidth,f.framebufferHeight,{format:Nn,type:un,colorSpace:t.outputColorSpace,stencilBuffer:y.stencil,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1,storeMultisampledDepthBuffer:f.ignoreDepthValues===!1,storeMultisampledStencilBuffer:f.ignoreDepthValues===!1})}_.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),rt.setContext(s),rt.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return g.getDepthTexture()};function W(k){for(let Y=0;Y<k.removed.length;Y++){let Z=k.removed[Y],lt=b.indexOf(Z);lt>=0&&(b[lt]=null,A[lt].disconnect(Z))}for(let Y=0;Y<k.added.length;Y++){let Z=k.added[Y],lt=b.indexOf(Z);if(lt===-1){for(let K=0;K<A.length;K++)if(K>=b.length){b.push(Z),lt=K;break}else if(b[K]===null){b[K]=Z,lt=K;break}if(lt===-1)break}let q=A[lt];q&&q.connect(Z)}}function B(k,Y){Y===null?k.matrixWorld.copy(k.matrix):k.matrixWorld.multiplyMatrices(Y.matrixWorld,k.matrix),k.matrixWorldInverse.copy(k.matrixWorld).invert()}this.updateCamera=function(k){if(s===null)return;let Y=k.near,Z=k.far;g.texture!==null&&(g.depthNear>0&&(Y=g.depthNear),g.depthFar>0&&(Z=g.depthFar)),G.near=C.near=R.near=Y,G.far=C.far=R.far=Z,(L!==G.near||N!==G.far)&&(s.updateRenderState({depthNear:G.near,depthFar:G.far}),L=G.near,N=G.far),G.layers.mask=k.layers.mask|6,R.layers.mask=G.layers.mask&-5,C.layers.mask=G.layers.mask&-3;let lt=k.parent,q=G.cameras;B(G,lt);for(let K=0;K<q.length;K++)B(q[K],lt);G.projectionMatrix.copy(R.projectionMatrix),G.projectionMatrixInverse.copy(R.projectionMatrixInverse),E===null&&k.isPerspectiveCamera&&(E={camera:k,fov:k.fov,zoom:k.zoom}),z(k,G,lt)};function z(k,Y,Z){Z===null?k.matrix.copy(Y.matrixWorld):(k.matrix.copy(Z.matrixWorld),k.matrix.invert(),k.matrix.multiply(Y.matrixWorld)),k.matrix.decompose(k.position,k.quaternion,k.scale),k.updateMatrixWorld(!0),k.projectionMatrix.copy(Y.projectionMatrix),k.projectionMatrixInverse.copy(Y.projectionMatrixInverse),k.isPerspectiveCamera&&(k.fov=ms*2*Math.atan(1/k.projectionMatrix.elements[5]),k.zoom=1)}this.getCamera=function(){return G},this.getFoveation=function(){if(!(d===null&&f===null))return l},this.setFoveation=function(k){l=k,d!==null&&(d.fixedFoveation=k),f!==null&&f.fixedFoveation!==void 0&&(f.fixedFoveation=k)},this.hasDepthSensing=function(){return g.texture!==null},this.getDepthSensingMesh=function(){return g.getMesh(G)},this.getCameraTexture=function(k){return p[k]};let H=null;function J(k,Y){if(u=Y.getViewerPose(c||o),m=Y,u!==null){let Z=u.views;f!==null&&(t.setRenderTargetFramebuffer(_,f.framebuffer),t.setRenderTarget(_));let lt=!1;Z.length!==G.cameras.length&&(G.cameras.length=0,lt=!0);for(let et=0;et<Z.length;et++){let ct=Z[et],it=null;if(f!==null)it=f.getViewport(ct);else{let gt=h.getViewSubImage(d,ct);it=gt.viewport,et===0&&(t.setRenderTargetTextures(_,gt.colorTexture,gt.depthStencilTexture),t.setRenderTarget(_))}let mt=P[et];mt===void 0&&(mt=new en,mt.layers.enable(et),mt.viewport=new Ce,P[et]=mt),mt.matrix.fromArray(ct.transform.matrix),mt.matrix.decompose(mt.position,mt.quaternion,mt.scale),mt.projectionMatrix.fromArray(ct.projectionMatrix),mt.projectionMatrixInverse.copy(mt.projectionMatrix).invert(),mt.viewport.set(it.x,it.y,it.width,it.height),et===0&&(G.matrix.copy(mt.matrix),G.matrix.decompose(G.position,G.quaternion,G.scale)),lt===!0&&G.cameras.push(mt)}let q=s.enabledFeatures;if(q&&q.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&v){h=n.getBinding();let et=h.getDepthInformation(Z[0]);et&&et.isValid&&et.texture&&g.init(et,s.renderState)}if(q&&q.includes("camera-access")&&v){t.state.unbindTexture(),h=n.getBinding();for(let et=0;et<Z.length;et++){let ct=Z[et].camera;if(ct){let it=p[ct];it||(it=new hr,p[ct]=it);let mt=h.getCameraImage(ct);it.sourceTexture=mt}}}}for(let Z=0;Z<A.length;Z++){let lt=b[Z],q=A[Z];lt!==null&&q!==void 0&&q.update(lt,Y,c||o)}H&&H(k,Y),Y.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:Y}),m=null}let rt=new qh;rt.setAnimationLoop(J),this.setAnimationLoop=function(k){H=k},this.dispose=function(){}}},Sx=new me,id=new ee;id.set(-1,0,0,0,1,0,0,0,1);function bx(i,t){function e(g,p){g.matrixAutoUpdate===!0&&g.updateMatrix(),p.value.copy(g.matrix)}function n(g,p){p.color.getRGB(g.fogColor.value,yc(i)),p.isFog?(g.fogNear.value=p.near,g.fogFar.value=p.far):p.isFogExp2&&(g.fogDensity.value=p.density)}function s(g,p,y,M,_){p.isNodeMaterial?p.uniformsNeedUpdate=!1:p.isMeshBasicMaterial?r(g,p):p.isMeshLambertMaterial?(r(g,p),p.envMap&&(g.envMapIntensity.value=p.envMapIntensity)):p.isMeshToonMaterial?(r(g,p),h(g,p)):p.isMeshPhongMaterial?(r(g,p),u(g,p),p.envMap&&(g.envMapIntensity.value=p.envMapIntensity)):p.isMeshStandardMaterial?(r(g,p),d(g,p),p.isMeshPhysicalMaterial&&f(g,p,_)):p.isMeshMatcapMaterial?(r(g,p),m(g,p)):p.isMeshDepthMaterial?r(g,p):p.isMeshDistanceMaterial?(r(g,p),v(g,p)):p.isMeshNormalMaterial?r(g,p):p.isLineBasicMaterial?(o(g,p),p.isLineDashedMaterial&&a(g,p)):p.isPointsMaterial?l(g,p,y,M):p.isSpriteMaterial?c(g,p):p.isShadowMaterial?(g.color.value.copy(p.color),g.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function r(g,p){g.opacity.value=p.opacity,p.color&&g.diffuse.value.copy(p.color),p.emissive&&g.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(g.map.value=p.map,e(p.map,g.mapTransform)),p.alphaMap&&(g.alphaMap.value=p.alphaMap,e(p.alphaMap,g.alphaMapTransform)),p.bumpMap&&(g.bumpMap.value=p.bumpMap,e(p.bumpMap,g.bumpMapTransform),g.bumpScale.value=p.bumpScale,p.side===sn&&(g.bumpScale.value*=-1)),p.normalMap&&(g.normalMap.value=p.normalMap,e(p.normalMap,g.normalMapTransform),g.normalScale.value.copy(p.normalScale),p.side===sn&&g.normalScale.value.negate()),p.displacementMap&&(g.displacementMap.value=p.displacementMap,e(p.displacementMap,g.displacementMapTransform),g.displacementScale.value=p.displacementScale,g.displacementBias.value=p.displacementBias),p.emissiveMap&&(g.emissiveMap.value=p.emissiveMap,e(p.emissiveMap,g.emissiveMapTransform)),p.specularMap&&(g.specularMap.value=p.specularMap,e(p.specularMap,g.specularMapTransform)),p.alphaTest>0&&(g.alphaTest.value=p.alphaTest);let y=t.get(p),M=y.envMap,_=y.envMapRotation;M&&(g.envMap.value=M,g.envMapRotation.value.setFromMatrix4(Sx.makeRotationFromEuler(_)).transpose(),M.isCubeTexture&&M.isRenderTargetTexture===!1&&g.envMapRotation.value.premultiply(id),g.reflectivity.value=p.reflectivity,g.ior.value=p.ior,g.refractionRatio.value=p.refractionRatio),p.lightMap&&(g.lightMap.value=p.lightMap,g.lightMapIntensity.value=p.lightMapIntensity,e(p.lightMap,g.lightMapTransform)),p.aoMap&&(g.aoMap.value=p.aoMap,g.aoMapIntensity.value=p.aoMapIntensity,e(p.aoMap,g.aoMapTransform))}function o(g,p){g.diffuse.value.copy(p.color),g.opacity.value=p.opacity,p.map&&(g.map.value=p.map,e(p.map,g.mapTransform))}function a(g,p){g.dashSize.value=p.dashSize,g.totalSize.value=p.dashSize+p.gapSize,g.scale.value=p.scale}function l(g,p,y,M){g.diffuse.value.copy(p.color),g.opacity.value=p.opacity,g.size.value=p.size*y,g.scale.value=M*.5,p.map&&(g.map.value=p.map,e(p.map,g.uvTransform)),p.alphaMap&&(g.alphaMap.value=p.alphaMap,e(p.alphaMap,g.alphaMapTransform)),p.alphaTest>0&&(g.alphaTest.value=p.alphaTest)}function c(g,p){g.diffuse.value.copy(p.color),g.opacity.value=p.opacity,g.rotation.value=p.rotation,p.map&&(g.map.value=p.map,e(p.map,g.mapTransform)),p.alphaMap&&(g.alphaMap.value=p.alphaMap,e(p.alphaMap,g.alphaMapTransform)),p.alphaTest>0&&(g.alphaTest.value=p.alphaTest)}function u(g,p){g.specular.value.copy(p.specular),g.shininess.value=Math.max(p.shininess,1e-4)}function h(g,p){p.gradientMap&&(g.gradientMap.value=p.gradientMap)}function d(g,p){g.metalness.value=p.metalness,p.metalnessMap&&(g.metalnessMap.value=p.metalnessMap,e(p.metalnessMap,g.metalnessMapTransform)),g.roughness.value=p.roughness,p.roughnessMap&&(g.roughnessMap.value=p.roughnessMap,e(p.roughnessMap,g.roughnessMapTransform)),p.envMap&&(g.envMapIntensity.value=p.envMapIntensity)}function f(g,p,y){g.ior.value=p.ior,p.diffuseRoughness>0&&(g.diffuseRoughness.value=p.diffuseRoughness,p.diffuseRoughnessMap&&(g.diffuseRoughnessMap.value=p.diffuseRoughnessMap,e(p.diffuseRoughnessMap,g.diffuseRoughnessMapTransform))),p.sheen>0&&(g.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),g.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(g.sheenColorMap.value=p.sheenColorMap,e(p.sheenColorMap,g.sheenColorMapTransform)),p.sheenRoughnessMap&&(g.sheenRoughnessMap.value=p.sheenRoughnessMap,e(p.sheenRoughnessMap,g.sheenRoughnessMapTransform))),p.clearcoat>0&&(g.clearcoat.value=p.clearcoat,g.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(g.clearcoatMap.value=p.clearcoatMap,e(p.clearcoatMap,g.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(g.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,e(p.clearcoatRoughnessMap,g.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(g.clearcoatNormalMap.value=p.clearcoatNormalMap,e(p.clearcoatNormalMap,g.clearcoatNormalMapTransform),g.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===sn&&g.clearcoatNormalScale.value.negate())),p.dispersion>0&&(g.dispersion.value=p.dispersion),p.retroreflectivity>0&&(g.retroreflectivity.value=p.retroreflectivity),p.iridescence>0&&(g.iridescence.value=p.iridescence,g.iridescenceIOR.value=p.iridescenceIOR,g.iridescenceThicknessMinimum.value=p.iridescenceThicknessMinimum,g.iridescenceThicknessMaximum.value=p.iridescenceThicknessMaximum,p.iridescenceMap&&(g.iridescenceMap.value=p.iridescenceMap,e(p.iridescenceMap,g.iridescenceMapTransform)),p.iridescenceThicknessMap&&(g.iridescenceThicknessMap.value=p.iridescenceThicknessMap,e(p.iridescenceThicknessMap,g.iridescenceThicknessMapTransform))),p.transmission>0&&(g.transmission.value=p.transmission,g.transmissionSamplerMap.value=y.texture,g.transmissionSamplerSize.value.set(y.width,y.height),p.transmissionMap&&(g.transmissionMap.value=p.transmissionMap,e(p.transmissionMap,g.transmissionMapTransform)),g.thickness.value=p.thickness,p.thicknessMap&&(g.thicknessMap.value=p.thicknessMap,e(p.thicknessMap,g.thicknessMapTransform)),g.attenuationDistance.value=p.attenuationDistance,g.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(g.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(g.anisotropyMap.value=p.anisotropyMap,e(p.anisotropyMap,g.anisotropyMapTransform))),g.specularIntensity.value=p.specularIntensity,g.specularColor.value.copy(p.specularColor),p.specularColorMap&&(g.specularColorMap.value=p.specularColorMap,e(p.specularColorMap,g.specularColorMapTransform)),p.specularIntensityMap&&(g.specularIntensityMap.value=p.specularIntensityMap,e(p.specularIntensityMap,g.specularIntensityMapTransform))}function m(g,p){p.matcap&&(g.matcap.value=p.matcap)}function v(g,p){let y=t.get(p).light;g.referencePosition.value.setFromMatrixPosition(y.matrixWorld),g.nearDistance.value=y.shadow.camera.near,g.farDistance.value=y.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:s}}function Ax(i,t,e,n){let s={},r={};function o(y,M){let _=M.program;n.uniformBlockBinding(y,_,s[y.id])}function a(y,M){let _=s[y.id];_===void 0&&(m(y),_=l(y),s[y.id]=_,y.addEventListener("dispose",g));let A=M.program;n.updateUBOMapping(y,A);let b=t.render.frame;r[y.id]!==b&&(c(y),r[y.id]=b)}function l(y){let M=i.createBuffer(),_=y.__size,A=y.usage;return i.bindBuffer(i.UNIFORM_BUFFER,M),i.bufferData(i.UNIFORM_BUFFER,_,A),i.bindBuffer(i.UNIFORM_BUFFER,null),M}function c(y){let M=s[y.id],_=y.uniforms,A=y.__cache;i.bindBuffer(i.UNIFORM_BUFFER,M);for(let b=0,x=_.length;b<x;b++){let S=_[b];if(Array.isArray(S))for(let E=0,R=S.length;E<R;E++)u(S[E],b,E,A);else u(S,b,0,A)}i.bindBuffer(i.UNIFORM_BUFFER,null)}function u(y,M,_,A){if(d(y,M,_,A)===!0){let b=y.__offset,x=y.value;if(Array.isArray(x)){let S=0;for(let E=0;E<x.length;E++){let R=x[E],C=v(R,!0);h(R,y.__data,S),S+=C.storage/Float32Array.BYTES_PER_ELEMENT}}else h(x,y.__data,0);i.bufferSubData(i.UNIFORM_BUFFER,b,y.__data)}}function h(y,M,_){typeof y=="number"||typeof y=="boolean"?M[_]=y:y.isMatrix3?(M[_]=y.elements[0],M[_+1]=y.elements[1],M[_+2]=y.elements[2],M[_+3]=0,M[_+4]=y.elements[3],M[_+5]=y.elements[4],M[_+6]=y.elements[5],M[_+7]=0,M[_+8]=y.elements[6],M[_+9]=y.elements[7],M[_+10]=y.elements[8],M[_+11]=0):ArrayBuffer.isView(y)?M.set(y.subarray(0,M.length-_),_):y.toArray(M,_)}function d(y,M,_,A){let b=y.value,x=M+"_"+_;if(Array.isArray(b)){A[x]===void 0&&(A[x]=[]);let S=A[x],E=!1;for(let R=0;R<b.length;R++)f(b[R],S,R)===!0&&(E=!0);return E}return f(b,A,x)}function f(y,M,_){if(M[_]===void 0)return typeof y=="number"||typeof y=="boolean"?M[_]=y:ArrayBuffer.isView(y)?M[_]=y.slice():M[_]=y.clone(),!0;{let A=M[_];if(typeof y=="number"||typeof y=="boolean"){if(A!==y)return M[_]=y,!0}else{if(ArrayBuffer.isView(y))return!0;if(A.equals(y)===!1)return A.copy(y),!0}}return!1}function m(y){let M=y.uniforms,_=0,A=16;for(let x=0,S=M.length;x<S;x++){let E=Array.isArray(M[x])?M[x]:[M[x]];for(let R=0,C=E.length;R<C;R++){let P=E[R],G=Array.isArray(P.value)?P.value:[P.value],L=Array.isArray(M[x])||Array.isArray(P.value),N=_;for(let O=0,W=G.length;O<W;O++){let B=G[O],z=v(B,L),H=_%A,J=H%z.boundary,rt=H+J;_+=J,rt!==0&&A-rt<z.storage&&(_+=A-rt),O===0&&(N=_),_+=z.storage}let I=P.type==="int"?Int32Array:P.type==="uint"?Uint32Array:Float32Array;P.__data=new I((_-N)/Float32Array.BYTES_PER_ELEMENT),P.__offset=N}}let b=_%A;return b>0&&(_+=A-b),y.__size=_,y.__cache={},this}function v(y,M){let _={boundary:0,storage:0};return typeof y=="number"||typeof y=="boolean"?(_.boundary=4,_.storage=4):y.isVector2?(_.boundary=8,_.storage=8):y.isVector3||y.isColor?(_.boundary=16,_.storage=12):y.isVector4?(_.boundary=16,_.storage=16):y.isMatrix3?(_.boundary=16,_.storage=48):y.isMatrix4?(_.boundary=16,_.storage=64):y.isTexture?Jt("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(y)?(_.boundary=16,_.storage=y.byteLength):Jt("WebGLRenderer: Unsupported uniform value type.",y),M===!0&&(_.boundary=16,_.storage=Math.ceil(_.storage/16)*16),_}function g(y){let M=y.target;M.removeEventListener("dispose",g),i.deleteBuffer(s[M.id]),delete s[M.id],delete r[M.id]}function p(){for(let y in s)i.deleteBuffer(s[y]);s={},r={}}return{bind:o,update:a,dispose:p}}var wx=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),$n=null;function Tx(){return $n===null&&($n=new or(wx,16,16,Pi,Dn),$n.name="DFG_LUT",$n.minFilter=nn,$n.magFilter=nn,$n.wrapS=Vn,$n.wrapT=Vn,$n.generateMipmaps=!1,$n.needsUpdate=!0),$n}var ja=class{constructor(t={}){let{canvas:e=gh(),context:n=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:h=!1,reversedDepthBuffer:d=!1,outputBufferType:f=un}=t;this.isWebGLRenderer=!0;let m;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");m=n.getContextAttributes().alpha}else m=o;let v=f,g=new Set([va,xa,ga]),p=new Set([un,Un,Es,Yi,fa,pa]),y=new Uint32Array(4),M=new Int32Array(4),_={textures:[],min:[],max:[],resolution:[]},A=null,b=null,x=[],S=[],E=null;this.domElement=e,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Kn,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let R=this,C=!1,P=null,G=null,L=null,N=null;this._outputColorSpace=mn;let I=0,O=0,W=null,B=-1,z=null,H=new Ce,J=new Ce,rt=null,k=new yt(0),Y=0,Z=e.width,lt=e.height,q=1,K=null,tt=null,et=new Ce(0,0,Z,lt),ct=new Ce(0,0,Z,lt),it=!1,mt=new wi,gt=new Fo,st=!1,vt=!1,xt=new me,wt=new F,Ot=new Ce,Bt={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},Vt=!1;function Tt(){return W===null?q:1}let D=n;function jt(T,X){return e.getContext(T,X)}let Gt,Qt,Mt,Me,kt,Zt,U,w,$,_t,ft,At,Pt,ut,ht,Ct,V,dt,ot,It,bt,Et,Kt;try{let T={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:u,failIfMajorPerformanceCaveat:h};if("setAttribute"in e&&e.setAttribute("data-engine",`three.js r${"187"}`),e.addEventListener("webglcontextlost",$t,!1),e.addEventListener("webglcontextrestored",ie,!1),e.addEventListener("webglcontextcreationerror",Dt,!1),D===null){let X="webgl2";if(D=jt(X,T),D===null)throw jt(X)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}se()}catch(T){throw e.removeEventListener("webglcontextlost",$t,!1),e.removeEventListener("webglcontextrestored",ie,!1),e.removeEventListener("webglcontextcreationerror",Dt,!1),te("WebGLRenderer: "+T.message),T}function se(){Gt=new Og(D),Gt.init(),bt=new _x(D,Gt),Qt=new Tg(D,Gt,t,bt),Mt=new xx(D,Gt),Qt.reversedDepthBuffer&&d&&Mt.buffers.depth.setReversed(!0),G=D.createFramebuffer(),L=D.createFramebuffer(),N=D.createFramebuffer(),Me=new zg(D),kt=new ix,Zt=new vx(D,Gt,Mt,kt,Qt,bt,Me),U=new Fg(R),w=new Gf(D),Et=new Ag(D,w),$=new Bg(D,w,Me,Et),_t=new Gg(D,$,w,Et,Me),dt=new Vg(D,Qt,Zt),ht=new Eg(kt),ft=new nx(R,U,Gt,Qt,Et,ht),At=new bx(R,kt),Pt=new rx,ut=new hx(Gt),V=new bg(R,U,Mt,_t,m,l),Ct=new gx(R,_t,Qt),Kt=new Ax(D,Me,Qt,Mt),ot=new wg(D,Gt,Me),It=new kg(D,Gt,Me),Me.programs=ft.programs,R.capabilities=Qt,R.extensions=Gt,R.properties=kt,R.renderLists=Pt,R.shadowMap=Ct,R.state=Mt,R.info=Me}v!==un&&(E=new Wg(v,e.width,e.height,a,s,r));let St=new Uc(R,D);this.xr=St,this.getContext=function(){return D},this.getContextAttributes=function(){return D.getContextAttributes()},this.forceContextLoss=function(){let T=Gt.get("WEBGL_lose_context");T&&T.loseContext()},this.forceContextRestore=function(){let T=Gt.get("WEBGL_lose_context");T&&T.restoreContext()},this.getPixelRatio=function(){return q},this.setPixelRatio=function(T){T!==void 0&&(q=T,this.setSize(Z,lt,!1))},this.getSize=function(T){return T.set(Z,lt)},this.setSize=function(T,X,nt=!0){if(St.isPresenting){Jt("WebGLRenderer: Can't change size while VR device is presenting.");return}Z=T,lt=X,e.width=Math.floor(T*q),e.height=Math.floor(X*q),nt===!0&&(e.style.width=T+"px",e.style.height=X+"px"),E!==null&&E.setSize(e.width,e.height),this.setViewport(0,0,T,X)},this.getDrawingBufferSize=function(T){return T.set(Z*q,lt*q).floor()},this.setDrawingBufferSize=function(T,X,nt){Z=T,lt=X,q=nt,e.width=Math.floor(T*nt),e.height=Math.floor(X*nt),this.setViewport(0,0,T,X)},this.setEffects=function(T){if(v===un){te("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(T){for(let X=0;X<T.length;X++)if(T[X].isOutputPass===!0){Jt("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}E.setEffects(T||[])},this.getCurrentViewport=function(T){return T.copy(H)},this.getViewport=function(T){return T.copy(et)},this.setViewport=function(T,X,nt,Q){T.isVector4?et.set(T.x,T.y,T.z,T.w):et.set(T,X,nt,Q),Mt.viewport(H.copy(et).multiplyScalar(Tt()).round())},this.getScissor=function(T){return T.copy(ct)},this.setScissor=function(T,X,nt,Q){T.isVector4?ct.set(T.x,T.y,T.z,T.w):ct.set(T,X,nt,Q),Mt.scissor(J.copy(ct).multiplyScalar(Tt()).round())},this.getScissorTest=function(){return it},this.setScissorTest=function(T){Mt.setScissorTest(it=T)},this.setOpaqueSort=function(T){K=T},this.setTransparentSort=function(T){tt=T},this.getClearColor=function(T){return T.copy(V.getClearColor())},this.setClearColor=function(){V.setClearColor(...arguments)},this.getClearAlpha=function(){return V.getClearAlpha()},this.setClearAlpha=function(){V.setClearAlpha(...arguments)},this.clear=function(T=!0,X=!0,nt=!0){let Q=0;if(T){let j=!1;if(W!==null){let Lt=W.texture.format;j=g.has(Lt)}if(j){let Lt=W.texture.type,zt=p.has(Lt),Rt=V.getClearColor(),Ft=V.getClearAlpha(),qt=Rt.r,ne=Rt.g,ce=Rt.b;zt?(y[0]=qt,y[1]=ne,y[2]=ce,y[3]=Ft,D.clearBufferuiv(D.COLOR,0,y)):(M[0]=qt,M[1]=ne,M[2]=ce,M[3]=Ft,D.clearBufferiv(D.COLOR,0,M))}else Q|=D.COLOR_BUFFER_BIT}X&&(Q|=D.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),nt&&(Q|=D.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),Q!==0&&D.clear(Q)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(T){T.setRenderer(this),P=T},this.dispose=function(){e.removeEventListener("webglcontextlost",$t,!1),e.removeEventListener("webglcontextrestored",ie,!1),e.removeEventListener("webglcontextcreationerror",Dt,!1),V.dispose(),Pt.dispose(),ut.dispose(),Zt.dispose(),kt.dispose(),U.dispose(),_t.dispose(),$.dispose(),Et.dispose(),Kt.dispose(),ft.dispose(),St.dispose(),St.removeEventListener("sessionstart",Yc),St.removeEventListener("sessionend",qc),Di.stop()};function $t(T){T.preventDefault(),mc("WebGLRenderer: Context Lost."),C=!0}function ie(){mc("WebGLRenderer: Context Restored."),C=!1;let T=Me.autoReset,X=Ct.enabled,nt=Ct.autoUpdate,Q=Ct.needsUpdate,j=Ct.type;se(),Me.autoReset=T,Ct.enabled=X,Ct.autoUpdate=nt,Ct.needsUpdate=Q,Ct.type=j}function Dt(T){te("WebGLRenderer: A WebGL context could not be created. Reason: ",T.statusMessage)}function be(T){let X=T.target;X.removeEventListener("dispose",be),ze(X)}function ze(T){gi(T),kt.remove(T)}function gi(T){let X=kt.get(T).programs;X!==void 0&&(X.forEach(function(nt){ft.releaseProgram(nt)}),T.isShaderMaterial&&ft.releaseShaderCache(T))}this.renderBufferDirect=function(T,X,nt,Q,j,Lt){X===null&&(X=Bt);let zt=j.isMesh&&j.matrixWorld.determinantAffine()<0,Rt=Ud(T,X,nt,Q,j);Mt.setMaterial(Q,zt);let Ft=nt.index,qt=1;if(Q.wireframe===!0){if(Ft=$.getWireframeAttribute(nt),Ft===void 0)return;qt=2}let ne=nt.drawRange,ce=nt.attributes.position,Ht=ne.start*qt,ue=(ne.start+ne.count)*qt;Lt!==null&&(Ht=Math.max(Ht,Lt.start*qt),ue=Math.min(ue,(Lt.start+Lt.count)*qt)),Ft!==null?(Ht=Math.max(Ht,0),ue=Math.min(ue,Ft.count)):ce!=null&&(Ht=Math.max(Ht,0),ue=Math.min(ue,ce.count));let De=ue-Ht;if(De<0||De===1/0)return;Et.setup(j,Q,Rt,nt,Ft);let we,Ae=ot;if(Ft!==null&&(we=w.get(Ft),Ae=It,Ae.setIndex(we)),j.isMesh)Q.wireframe===!0?(Mt.setLineWidth(Q.wireframeLinewidth*Tt()),Ae.setMode(D.LINES)):Ae.setMode(D.TRIANGLES);else if(j.isLine){let qe=Q.linewidth;qe===void 0&&(qe=1),Mt.setLineWidth(qe*Tt()),j.isLineSegments?Ae.setMode(D.LINES):j.isLineLoop?Ae.setMode(D.LINE_LOOP):Ae.setMode(D.LINE_STRIP)}else j.isPoints?Ae.setMode(D.POINTS):j.isSprite&&Ae.setMode(D.TRIANGLES);if(j.isBatchedMesh)if(Gt.get("WEBGL_multi_draw"))Ae.renderMultiDraw(j._multiDrawStarts,j._multiDrawCounts,j._multiDrawCount);else{let qe=j._multiDrawStarts,Wt=j._multiDrawCounts,tn=j._multiDrawCount,_e=Ft?w.get(Ft).bytesPerElement:1,Ni=kt.get(Q).currentProgram.getUniforms();for(let Ke=0;Ke<tn;Ke++)Ni.setValue(D,"_gl_DrawID",Ke),Ae.render(qe[Ke]/_e,Wt[Ke])}else if(j.isInstancedMesh)Ae.renderInstances(Ht,De,j.count);else if(nt.isInstancedBufferGeometry){let qe=nt._maxInstanceCount!==void 0?nt._maxInstanceCount:1/0,Wt=Math.min(nt.instanceCount,qe);Ae.renderInstances(Ht,De,Wt)}else Ae.render(Ht,De)};function Xc(T,X,nt,Q){P!==null&&T.isNodeMaterial&&P.setObject(Q,T),st===!0&&ht.setState(T,nt,!1),T.transparent===!0&&T.side===cn&&T.forceSinglePass===!1?(T.side=sn,T.needsUpdate=!0,Os(T,X,Q),T.side=Ii,T.needsUpdate=!0,Os(T,X,Q),T.side=cn):Os(T,X,Q)}this.compile=function(T,X,nt=null){nt===null&&(nt=T),P!==null&&P.renderStart(T,X,nt),b=ut.get(nt),b.init(X),S.push(b),nt.traverseVisible(function(j){j.isLight&&j.layers.test(X.layers)&&(b.pushLight(j),j.castShadow&&b.pushShadow(j))}),T!==nt&&T.traverseVisible(function(j){j.isLight&&j.layers.test(X.layers)&&(b.pushLight(j),j.castShadow&&b.pushShadow(j))}),b.setupLights(),P!==null&&P.updateLights(b.state.lightsArray),vt=this.localClippingEnabled,st=ht.init(this.clippingPlanes,vt),st===!0&&ht.setGlobalState(this.clippingPlanes,X),P!==null&&Ct.render(b.state.shadowsArray,nt,X);let Q=new Set;return T.traverse(function(j){if(!(j.isMesh||j.isPoints||j.isLine||j.isSprite))return;let Lt=j.material;if(Lt)if(Array.isArray(Lt))for(let zt=0;zt<Lt.length;zt++){let Rt=Lt[zt];Xc(Rt,nt,X,j),Q.add(Rt)}else Xc(Lt,nt,X,j),Q.add(Lt)}),b=S.pop(),P!==null&&P.renderEnd(),Q},this.compileAsync=function(T,X,nt=null){let Q=this.compile(T,X,nt);return new Promise(j=>{function Lt(){if(Q.forEach(function(zt){let Ft=kt.get(zt).currentProgram;(Ft===void 0||Ft.isReady())&&Q.delete(zt)}),Q.size===0){j(T);return}setTimeout(Lt,10)}Gt.get("KHR_parallel_shader_compile")!==null?Lt():setTimeout(Lt,10)})};let hl=null;function Pd(T){hl&&hl(T)}function Yc(){Di.stop()}function qc(){Di.start()}let Di=new qh;Di.setAnimationLoop(Pd),typeof self<"u"&&Di.setContext(self),this.setAnimationLoop=function(T){hl=T,St.setAnimationLoop(T),T===null?Di.stop():Di.start()},St.addEventListener("sessionstart",Yc),St.addEventListener("sessionend",qc),this.render=function(T,X){if(X!==void 0&&X.isCamera!==!0){te("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(C===!0)return;P!==null&&P.renderStart(T,X);let nt=St.enabled===!0&&St.isPresenting===!0,Q=E!==null&&(W===null||nt)&&E.begin(R,W);if(T.matrixWorldAutoUpdate===!0&&T.updateMatrixWorld(),X.parent===null&&X.matrixWorldAutoUpdate===!0&&X.updateMatrixWorld(),St.enabled===!0&&St.isPresenting===!0&&(E===null||E.isCompositing()===!1)&&(St.cameraAutoUpdate===!0&&St.updateCamera(X),X=St.getCamera()),T.isScene===!0&&T.onBeforeRender(R,T,X,W),b=ut.get(T,S.length),b.init(X),b.state.textureUnits=Zt.getTextureUnits(),S.push(b),xt.multiplyMatrices(X.projectionMatrix,X.matrixWorldInverse),X.isArrayCamera?gt.setFromArrayCamera(X):mt.setFromProjectionMatrix(xt,Mn,X.reversedDepth),vt=this.localClippingEnabled,st=ht.init(this.clippingPlanes,vt),A=Pt.get(T,x.length),A.init(),x.push(A),this.info.render.frame++,St.enabled===!0&&St.isPresenting===!0){let zt=R.xr.getDepthSensingMesh();zt!==null&&dl(zt,X,-1/0,R.sortObjects)}dl(T,X,0,R.sortObjects),A.finish(),P!==null&&P.updateLights(b.state.lightsArray),R.sortObjects===!0&&A.sort(K,tt),Vt=St.enabled===!1||St.isPresenting===!1||St.hasDepthSensing()===!1,Vt&&V.addToRenderList(A,T),this.info.autoReset===!0&&this.info.reset(),st===!0&&ht.beginShadows();let j=b.state.shadowsArray;if(Ct.render(j,T,X),st===!0&&ht.endShadows(),(Q&&E.hasRenderPass())===!1){let zt=A.opaque,Rt=A.transmissive;if(b.setupLights(),X.isArrayCamera){let Ft=X.cameras;if(Rt.length>0)for(let qt=0,ne=Ft.length;qt<ne;qt++){let ce=Ft[qt];$c(zt,Rt,T,ce)}Vt&&V.render(T);for(let qt=0,ne=Ft.length;qt<ne;qt++){let ce=Ft[qt];Kc(A,T,ce,ce.viewport)}}else Rt.length>0&&$c(zt,Rt,T,X),Vt&&V.render(T),Kc(A,T,X)}W!==null&&O===0&&(Zt.updateMultisampleRenderTarget(W),Zt.updateRenderTargetMipmap(W)),Q&&E.end(R),T.isScene===!0&&T.onAfterRender(R,T,X),Et.resetDefaultState(),B=-1,z=null,S.pop(),S.length>0?(b=S[S.length-1],Zt.setTextureUnits(b.state.textureUnits),st===!0&&ht.setGlobalState(R.clippingPlanes,b.state.camera)):b=null,x.pop(),x.length>0?A=x[x.length-1]:A=null,P!==null&&P.renderEnd()};function dl(T,X,nt,Q){if(T.visible===!1)return;if(T.layers.test(X.layers)){if(T.isGroup)nt=T.renderOrder;else if(T.isLOD)T.autoUpdate===!0&&T.update(X);else if(T.isLight)b.pushLight(T),T.castShadow&&b.pushShadow(T);else if(T.isSprite){let zt=X.isArrayCamera?gt:mt;if(!T.frustumCulled||T.intersectsFrustum(zt)){Q&&Ot.setFromMatrixPosition(T.matrixWorld).applyMatrix4(xt);let Rt=_t.update(T),Ft=T.material;Ft.visible&&A.push(T,Rt,Ft,nt,Ot.z,null,X)}}else if(T.isMesh||T.isLine||T.isPoints){let zt=X.isArrayCamera?gt:mt;if(!T.frustumCulled||T.intersectsFrustum(zt)){let Rt=_t.update(T),Ft=T.material;if(Q&&(T.boundingSphere!==void 0?(T.boundingSphere===null&&T.computeBoundingSphere(),Ot.copy(T.boundingSphere.center)):(Rt.boundingSphere===null&&Rt.computeBoundingSphere(),Ot.copy(Rt.boundingSphere.center)),Ot.applyMatrix4(T.matrixWorld).applyMatrix4(xt)),Array.isArray(Ft)){let qt=Rt.groups;for(let ne=0,ce=qt.length;ne<ce;ne++){let Ht=qt[ne],ue=Ft[Ht.materialIndex];ue&&ue.visible&&A.push(T,Rt,ue,nt,Ot.z,Ht,X)}}else Ft.visible&&A.push(T,Rt,Ft,nt,Ot.z,null,X)}}}let Lt=T.children;for(let zt=0,Rt=Lt.length;zt<Rt;zt++)dl(Lt[zt],X,nt,Q)}function Kc(T,X,nt,Q){let{opaque:j,transmissive:Lt,transparent:zt}=T;b.setupLightsView(nt),st===!0&&ht.setGlobalState(R.clippingPlanes,nt),Q&&Mt.viewport(H.copy(Q)),j.length>0&&qr(j,X,nt),Lt.length>0&&qr(Lt,X,nt),zt.length>0&&qr(zt,X,nt),Mt.buffers.depth.setTest(!0),Mt.buffers.depth.setMask(!0),Mt.buffers.color.setMask(!0),Mt.setPolygonOffset(!1)}function $c(T,X,nt,Q){if((nt.isScene===!0?nt.overrideMaterial:null)!==null)return;if(b.state.transmissionRenderTarget[Q.id]===void 0){let Ht=Gt.has("EXT_color_buffer_half_float")||Gt.has("EXT_color_buffer_float");b.state.transmissionRenderTarget[Q.id]=new gn(1,1,{generateMipmaps:!0,type:Ht?Dn:un,minFilter:ci,samples:Math.max(4,Qt.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:he.workingColorSpace})}let Lt=b.state.transmissionRenderTarget[Q.id],zt=Q.viewport||H;Lt.setSize(zt.z*R.transmissionResolutionScale,zt.w*R.transmissionResolutionScale);let Rt=R.getRenderTarget(),Ft=R.getActiveCubeFace(),qt=R.getActiveMipmapLevel();R.setRenderTarget(Lt),R.getClearColor(k),Y=R.getClearAlpha(),Y<1&&R.setClearColor(16777215,.5),R.clear(),Vt&&V.render(nt);let ne=R.toneMapping;R.toneMapping=Kn;let ce=Q.viewport;if(Q.viewport!==void 0&&(Q.viewport=void 0),b.setupLightsView(Q),st===!0&&ht.setGlobalState(R.clippingPlanes,Q),qr(T,nt,Q),Zt.updateMultisampleRenderTarget(Lt),Zt.updateRenderTargetMipmap(Lt),Gt.has("WEBGL_multisampled_render_to_texture")===!1){let Ht=!1;for(let ue=0,De=X.length;ue<De;ue++){let we=X[ue],{object:Ae,geometry:qe,material:Wt,group:tn}=we;if(Wt.side===cn&&Ae.layers.test(Q.layers)){let _e=Wt.side;Wt.side=sn,Wt.needsUpdate=!0,Zc(Ae,nt,Q,qe,Wt,tn),Wt.side=_e,Wt.needsUpdate=!0,Ht=!0}}Ht===!0&&(Zt.updateMultisampleRenderTarget(Lt),Zt.updateRenderTargetMipmap(Lt))}R.setRenderTarget(Rt,Ft,qt),R.setClearColor(k,Y),ce!==void 0&&(Q.viewport=ce),R.toneMapping=ne}function qr(T,X,nt){let Q=X.isScene===!0?X.overrideMaterial:null;for(let j=0,Lt=T.length;j<Lt;j++){let zt=T[j],{object:Rt,geometry:Ft,group:qt}=zt,ne=zt.material;ne.allowOverride===!0&&Q!==null&&(ne=Q),Rt.layers.test(nt.layers)&&Zc(Rt,X,nt,Ft,ne,qt)}}function Zc(T,X,nt,Q,j,Lt){P!==null&&j.isNodeMaterial&&P.setObject(T,j),T.onBeforeRender(R,X,nt,Q,j,Lt),T.modelViewMatrix.multiplyMatrices(nt.matrixWorldInverse,T.matrixWorld),T.normalMatrix.getNormalMatrix(T.modelViewMatrix),j.onBeforeRender(R,X,nt,Q,T,Lt),j.transparent===!0&&j.side===cn&&j.forceSinglePass===!1?(j.side=sn,j.needsUpdate=!0,R.renderBufferDirect(nt,X,Q,j,T,Lt),j.side=Ii,j.needsUpdate=!0,R.renderBufferDirect(nt,X,Q,j,T,Lt),j.side=cn):R.renderBufferDirect(nt,X,Q,j,T,Lt),T.onAfterRender(R,X,nt,Q,j,Lt)}function Jc(T){let X=0;for(let nt of T)nt.texture!==null&&X++;return X}function Os(T,X,nt){X.isScene!==!0&&(X=Bt);let Q=kt.get(T),j=b.state.lights,Lt=b.state.shadowsArray,zt=j.state.version,Rt=ft.getParameters(T,j.state,Lt,X,nt,b.state.lightProbeGridArray),Ft=ft.getProgramCacheKey(Rt),qt=Q.programs;Q.environment=T.isMeshStandardMaterial||T.isMeshLambertMaterial||T.isMeshPhongMaterial?X.environment:null,Q.fog=X.fog;let ne=T.isMeshStandardMaterial||T.isMeshLambertMaterial&&!T.envMap||T.isMeshPhongMaterial&&!T.envMap;Q.envMap=U.get(T.envMap||Q.environment,ne),Q.envMapRotation=Q.environment!==null&&T.envMap===null?X.environmentRotation:T.envMapRotation,qt===void 0&&(T.addEventListener("dispose",be),qt=new Map,Q.programs=qt,Q.programVariants=new Map);let ce=qt.get(Ft);if(ce!==void 0){if(Q.currentProgram===ce&&Q.lightsStateVersion===zt)return jc(T,Rt),ce}else Rt.uniforms=ft.getUniforms(T),P!==null&&T.isNodeMaterial&&P.build(T,nt,Rt),T.onBeforeCompile(Rt,R),ce=ft.acquireProgram(Rt,Ft),qt.set(Ft,ce),Q.uniforms=Rt.uniforms;let Ht=Q.uniforms;return(!T.isShaderMaterial&&!T.isRawShaderMaterial||T.clipping===!0)&&(Ht.clippingPlanes=ht.uniform),jc(T,Rt),Q.needsLights=Nd(T),Q.lightsStateVersion=zt,Q.needsLights&&(Ht.ambientLightColor.value=j.state.ambient,Ht.lightProbe.value=j.state.probe,Ht.sunLights.value=j.state.sun,Ht.sunLightShadows.value=j.state.sunShadow,Ht.directionalLights.value=j.state.directional,Ht.directionalLightShadows.value=j.state.directionalShadow,Ht.spotLights.value=j.state.spot,Ht.spotLightShadows.value=j.state.spotShadow,Ht.rectAreaLights.value=j.state.rectArea,Ht.ltc_1.value=j.state.rectAreaLTC1,Ht.ltc_2.value=j.state.rectAreaLTC2,Ht.pointLights.value=j.state.point,Ht.pointLightShadows.value=j.state.pointShadow,Ht.hemisphereLights.value=j.state.hemi,Ht.sunShadowMatrix.value=j.state.sunShadowMatrix,Ht.sunShadowCascade.value=j.state.sunShadowCascade,Ht.directionalShadowMatrix.value=j.state.directionalShadowMatrix,Ht.spotLightMatrix.value=j.state.spotLightMatrix,Ht.spotLightMap.value=j.state.spotLightMap,Ht.pointShadowMatrix.value=j.state.pointShadowMatrix),Q.numLightProbeGrids=Jc(b.state.lightProbeGridArray),Q.currentProgram=ce,Q.uniformsList=null,ce}function Ld(T,X,nt,Q,j){let Lt=kt.get(T),zt=Lt.currentProgram.id+","+Q+","+j,Rt=Lt.programVariants.get(zt);return Rt===void 0?(Rt=Os(T,X,nt),Lt.programVariants.set(zt,Rt)):(Lt.currentProgram=Rt,Lt.uniformsList=null,Lt.outputColorSpace=Q,Lt.toneMapping=j),Rt}function Qc(T){if(T.uniformsList===null){let X=T.currentProgram.getUniforms();T.uniformsList=Is.seqWithValue(X.seq,T.uniforms)}return T.uniformsList}function jc(T,X){let nt=kt.get(T);nt.outputColorSpace=X.outputColorSpace,nt.batching=X.batching,nt.batchingColor=X.batchingColor,nt.instancing=X.instancing,nt.instancingColor=X.instancingColor,nt.instancingMorph=X.instancingMorph,nt.skinning=X.skinning,nt.morphTargets=X.morphTargets,nt.morphNormals=X.morphNormals,nt.morphColors=X.morphColors,nt.morphTargetsCount=X.morphTargetsCount,nt.numClippingPlanes=X.numClippingPlanes,nt.numIntersection=X.numClipIntersection,nt.vertexAlphas=X.vertexAlphas,nt.vertexTangents=X.vertexTangents,nt.toneMapping=X.toneMapping}function Ud(T,X,nt,Q,j){X.isScene!==!0&&(X=Bt),Zt.resetTextureUnits();let Lt=X.fog,zt=Q.isMeshStandardMaterial||Q.isMeshLambertMaterial||Q.isMeshPhongMaterial?X.environment:null,Rt=W===null?R.outputColorSpace:W.isXRRenderTarget===!0?W.texture.colorSpace:he.workingColorSpace,Ft=Q.isMeshStandardMaterial||Q.isMeshLambertMaterial&&!Q.envMap||Q.isMeshPhongMaterial&&!Q.envMap,qt=U.get(Q.envMap||zt,Ft),ne=Q.vertexColors===!0&&!!nt.attributes.color&&nt.attributes.color.itemSize===4,ce=!!nt.attributes.tangent&&(!!Q.normalMap||Q.anisotropy>0),Ht=!!nt.morphAttributes.position,ue=!!nt.morphAttributes.normal,De=!!nt.morphAttributes.color,we=Kn;Q.toneMapped&&(W===null||W.isXRRenderTarget===!0)&&(we=R.toneMapping);let Ae=nt.morphAttributes.position||nt.morphAttributes.normal||nt.morphAttributes.color,qe=Ae!==void 0?Ae.length:0,Wt=kt.get(Q),tn=b.state.lights;if(st===!0&&(vt===!0||T!==z)){let Re=T===z&&Q.id===B;ht.setState(Q,T,Re)}let _e=!1,Ni=!1;Q.version===Wt.__version?Wt.needsLights&&Wt.lightsStateVersion!==tn.state.version||j.isBatchedMesh&&Wt.batching===!1||!j.isBatchedMesh&&Wt.batching===!0||j.isBatchedMesh&&Wt.batchingColor===!0&&j._colorsTexture===null||j.isBatchedMesh&&Wt.batchingColor===!1&&j._colorsTexture!==null||j.isInstancedMesh&&Wt.instancing===!1||!j.isInstancedMesh&&Wt.instancing===!0||j.isSkinnedMesh&&Wt.skinning===!1||!j.isSkinnedMesh&&Wt.skinning===!0||j.isInstancedMesh&&Wt.instancingColor===!0&&j.instanceColor===null||j.isInstancedMesh&&Wt.instancingColor===!1&&j.instanceColor!==null||j.isInstancedMesh&&Wt.instancingMorph===!0&&j.morphTexture===null||j.isInstancedMesh&&Wt.instancingMorph===!1&&j.morphTexture!==null||Wt.envMap!==qt||Q.fog===!0&&Wt.fog!==Lt||Wt.numClippingPlanes!==void 0&&(Wt.numClippingPlanes!==ht.numPlanes||Wt.numIntersection!==ht.numIntersection)||Wt.vertexAlphas!==ne||Wt.vertexTangents!==ce||Wt.morphTargets!==Ht||Wt.morphNormals!==ue||Wt.morphColors!==De||Wt.morphTargetsCount!==qe||Wt.numLightProbeGrids!==Jc(b.state.lightProbeGridArray)?_e=!0:(Wt.outputColorSpace!==Rt||Wt.toneMapping!==we)&&(Ni=!0):(_e=!0,Wt.__version=Q.version);let Ke=Wt.currentProgram;(_e===!0||Ni===!0)&&(Ke=Ni===!0?Ld(Q,X,j,Rt,we):Os(Q,X,j),P&&Q.isNodeMaterial&&P.onUpdateProgram(Q,Ke,Wt));let Kr=!1,xi=!1,Fi=!1,pe=Ke.getUniforms(),Xe=Wt.uniforms;if(Mt.useProgram(Ke.program)&&(Kr=!0,xi=!0,Fi=!0),Q.id!==B&&(B=Q.id,xi=!0),Kr||z!==T){Mt.buffers.depth.getReversed()&&T.reversedDepth!==!0&&(T._reversedDepth=!0,T.updateProjectionMatrix()),pe.setValue(D,"projectionMatrix",T.projectionMatrix),pe.setValue(D,"viewMatrix",T.matrixWorldInverse);let Ve=pe.map.cameraPosition;Ve!==void 0&&Ve.setValue(D,wt.setFromMatrixPosition(T.matrixWorld)),Qt.logarithmicDepthBuffer&&pe.setValue(D,"logDepthBufFC",2/(Math.log(T.far+1)/Math.LN2)),(Q.isMeshPhongMaterial||Q.isMeshToonMaterial||Q.isMeshLambertMaterial||Q.isMeshBasicMaterial||Q.isMeshStandardMaterial||Q.isShaderMaterial)&&pe.setValue(D,"isOrthographic",T.isOrthographicCamera===!0),z!==T&&(z=T,xi=!0,Fi=!0)}if(Wt.needsLights&&(tn.state.sunShadowMap.length>0&&pe.setValue(D,"sunShadowMap",tn.state.sunShadowMap,Zt),tn.state.directionalShadowMap.length>0&&pe.setValue(D,"directionalShadowMap",tn.state.directionalShadowMap,Zt),tn.state.spotShadowMap.length>0&&pe.setValue(D,"spotShadowMap",tn.state.spotShadowMap,Zt),tn.state.pointShadowMap.length>0&&pe.setValue(D,"pointShadowMap",tn.state.pointShadowMap,Zt)),j.isSkinnedMesh){pe.setOptional(D,j,"bindMatrix"),pe.setOptional(D,j,"bindMatrixInverse");let Re=j.skeleton;Re&&(Re.boneTexture===null&&Re.computeBoneTexture(),pe.setValue(D,"boneTexture",Re.boneTexture,Zt))}j.isBatchedMesh&&(pe.setOptional(D,j,"batchingTexture"),pe.setValue(D,"batchingTexture",j._matricesTexture,Zt),pe.setOptional(D,j,"batchingIdTexture"),pe.setValue(D,"batchingIdTexture",j._indirectTexture,Zt),pe.setOptional(D,j,"batchingColorTexture"),j._colorsTexture!==null&&pe.setValue(D,"batchingColorTexture",j._colorsTexture,Zt));let Tn=nt.morphAttributes;if((Tn.position!==void 0||Tn.normal!==void 0||Tn.color!==void 0)&&dt.update(j,nt,Ke),(xi||Wt.receiveShadow!==j.receiveShadow)&&(Wt.receiveShadow=j.receiveShadow,pe.setValue(D,"receiveShadow",j.receiveShadow)),(Q.isMeshStandardMaterial||Q.isMeshLambertMaterial||Q.isMeshPhongMaterial)&&Q.envMap===null&&X.environment!==null&&(Xe.envMapIntensity.value=X.environmentIntensity),Xe.dfgLUT!==void 0&&(Xe.dfgLUT.value=Tx()),xi){if(pe.setValue(D,"toneMappingExposure",R.toneMappingExposure),Wt.needsLights&&Dd(Xe,Fi),Lt&&Q.fog===!0&&At.refreshFogUniforms(Xe,Lt),At.refreshMaterialUniforms(Xe,Q,q,lt,b.state.transmissionRenderTarget[T.id]),Wt.needsLights&&Wt.numLightProbeGrids>0){let Re=_,Ve=0;for(let Qn of b.state.lightProbeGridArray)Qn.texture!==null&&(Re.textures[Ve]=Qn.texture,Re.min[Ve]=Qn.boundingBox.min,Re.max[Ve]=Qn.boundingBox.max,Re.resolution[Ve]=Qn.resolution,Ve++);for(let Qn in Re)Re[Qn].length=Ve;Xe.probesSH.value=Re.textures,Xe.probesMin.value=Re.min,Xe.probesMax.value=Re.max,Xe.probesResolution.value=Re.resolution}Is.upload(D,Qc(Wt),Xe,Zt)}if(Q.isShaderMaterial&&Q.uniformsNeedUpdate===!0&&(Is.upload(D,Qc(Wt),Xe,Zt),Q.uniformsNeedUpdate=!1),Q.isSpriteMaterial&&pe.setValue(D,"center",j.center),pe.setValue(D,"modelViewMatrix",j.modelViewMatrix),pe.setValue(D,"normalMatrix",j.normalMatrix),pe.setValue(D,"modelMatrix",j.matrixWorld),Q.uniformsGroups!==void 0){let Re=Q.uniformsGroups;for(let Ve=0,Qn=Re.length;Ve<Qn;Ve++){let eu=Re[Ve];Kt.update(eu,Ke),Kt.bind(eu,Ke)}}return Ke}function Dd(T,X){T.ambientLightColor.needsUpdate=X,T.lightProbe.needsUpdate=X,T.sunLights.needsUpdate=X,T.sunLightShadows.needsUpdate=X,T.directionalLights.needsUpdate=X,T.directionalLightShadows.needsUpdate=X,T.pointLights.needsUpdate=X,T.pointLightShadows.needsUpdate=X,T.spotLights.needsUpdate=X,T.spotLightShadows.needsUpdate=X,T.rectAreaLights.needsUpdate=X,T.hemisphereLights.needsUpdate=X}function Nd(T){return T.isMeshLambertMaterial||T.isMeshToonMaterial||T.isMeshPhongMaterial||T.isMeshStandardMaterial||T.isShadowMaterial||T.isShaderMaterial&&T.lights===!0}this.getActiveCubeFace=function(){return I},this.getActiveMipmapLevel=function(){return O},this.getRenderTarget=function(){return W},this.setRenderTargetTextures=function(T,X,nt){let Q=kt.get(T);Q.__autoAllocateDepthBuffer=T.resolveDepthBuffer===!1,Q.__autoAllocateDepthBuffer===!1&&(Q.__useRenderToTexture=!1),kt.get(T.texture).__webglTexture=X,kt.get(T.depthTexture).__webglTexture=Q.__autoAllocateDepthBuffer?void 0:nt,Q.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(T,X){let nt=kt.get(T);nt.__webglFramebuffer=X,nt.__useDefaultFramebuffer=X===void 0},this.setRenderTarget=function(T,X=0,nt=0){W=T,I=X,O=nt;let Q=null,j=!1,Lt=!1;if(T){let Rt=kt.get(T);if(Rt.__useDefaultFramebuffer!==void 0){Mt.bindFramebuffer(D.FRAMEBUFFER,Rt.__webglFramebuffer),H.copy(T.viewport),J.copy(T.scissor),rt=T.scissorTest,Mt.viewport(H),Mt.scissor(J),Mt.setScissorTest(rt),B=-1;return}else if(Rt.__webglFramebuffer===void 0)Zt.setupRenderTarget(T);else if(Rt.__hasExternalTextures)Zt.rebindTextures(T,kt.get(T.texture).__webglTexture,kt.get(T.depthTexture).__webglTexture);else if(T.depthBuffer){let ne=T.depthTexture;if(Rt.__boundDepthTexture!==ne){if(ne!==null&&kt.has(ne)&&(T.width!==ne.image.width||T.height!==ne.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");Zt.setupDepthRenderbuffer(T)}}let Ft=T.texture;(Ft.isData3DTexture||Ft.isDataArrayTexture||Ft.isCompressedArrayTexture)&&(Lt=!0);let qt=kt.get(T).__webglFramebuffer;T.isWebGLCubeRenderTarget?(Array.isArray(qt[X])?Q=qt[X][nt]:Q=qt[X],j=!0):T.samples>0&&Zt.useMultisampledRTT(T)===!1?Q=kt.get(T).__webglMultisampledFramebuffer:Array.isArray(qt)?Q=qt[nt]:Q=qt,H.copy(T.viewport),J.copy(T.scissor),rt=T.scissorTest}else H.copy(et).multiplyScalar(q).floor(),J.copy(ct).multiplyScalar(q).floor(),rt=it;if(nt!==0&&(Q=G),Mt.bindFramebuffer(D.FRAMEBUFFER,Q)&&Mt.drawBuffers(T,Q),Mt.viewport(H),Mt.scissor(J),Mt.setScissorTest(rt),j){let Rt=kt.get(T.texture);D.framebufferTexture2D(D.FRAMEBUFFER,D.COLOR_ATTACHMENT0,D.TEXTURE_CUBE_MAP_POSITIVE_X+X,Rt.__webglTexture,nt)}else if(Lt){let Rt=X;for(let Ft=0;Ft<T.textures.length;Ft++){let qt=kt.get(T.textures[Ft]);D.framebufferTextureLayer(D.FRAMEBUFFER,D.COLOR_ATTACHMENT0+Ft,qt.__webglTexture,nt,Rt)}}else if(T!==null&&nt!==0){let Rt=kt.get(T.texture);D.framebufferTexture2D(D.FRAMEBUFFER,D.COLOR_ATTACHMENT0,D.TEXTURE_2D,Rt.__webglTexture,nt)}B=-1};function tu(T){let X=kt.get(T);return(X.__readFormat!==T.format||X.__readType!==T.type)&&(X.__readFormat=T.format,X.__readType=T.type,X.__formatReadable=Qt.textureFormatReadable(T.format),X.__typeReadable=Qt.textureTypeReadable(T.type)),X}this.readRenderTargetPixels=function(T,X,nt,Q,j,Lt,zt,Rt=0){if(!(T&&T.isWebGLRenderTarget)){te("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ft=kt.get(T).__webglFramebuffer;if(T.isWebGLCubeRenderTarget&&zt!==void 0&&(Ft=Ft[zt],Array.isArray(Ft)&&(Ft=Ft[0])),Ft){Mt.bindFramebuffer(D.FRAMEBUFFER,Ft);try{let qt=T.textures[Rt],ne=qt.format,ce=qt.type;T.textures.length>1&&D.readBuffer(D.COLOR_ATTACHMENT0+Rt);let Ht=tu(qt);if(Ht.__formatReadable===!1){te("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(Ht.__typeReadable===!1){te("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}X>=0&&X<=T.width-Q&&nt>=0&&nt<=T.height-j&&D.readPixels(X,nt,Q,j,bt.convert(ne),bt.convert(ce),Lt)}finally{let qt=W!==null?kt.get(W).__webglFramebuffer:null;Mt.bindFramebuffer(D.FRAMEBUFFER,qt)}}},this.readRenderTargetPixelsAsync=async function(T,X,nt,Q,j,Lt,zt,Rt=0){if(!(T&&T.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Ft=kt.get(T).__webglFramebuffer;if(T.isWebGLCubeRenderTarget&&zt!==void 0&&(Ft=Ft[zt],Array.isArray(Ft)&&(Ft=Ft[0])),Ft)if(X>=0&&X<=T.width-Q&&nt>=0&&nt<=T.height-j){Mt.bindFramebuffer(D.FRAMEBUFFER,Ft);let qt=T.textures[Rt],ne=qt.format,ce=qt.type;T.textures.length>1&&D.readBuffer(D.COLOR_ATTACHMENT0+Rt);let Ht=tu(qt);if(Ht.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(Ht.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let ue=D.createBuffer();D.bindBuffer(D.PIXEL_PACK_BUFFER,ue),D.bufferData(D.PIXEL_PACK_BUFFER,Lt.byteLength,D.STREAM_READ),D.readPixels(X,nt,Q,j,bt.convert(ne),bt.convert(ce),0),D.bindBuffer(D.PIXEL_PACK_BUFFER,null);let De=W!==null?kt.get(W).__webglFramebuffer:null;Mt.bindFramebuffer(D.FRAMEBUFFER,De);let we=D.fenceSync(D.SYNC_GPU_COMMANDS_COMPLETE,0);return D.flush(),await vh(D,we,4),D.bindBuffer(D.PIXEL_PACK_BUFFER,ue),D.getBufferSubData(D.PIXEL_PACK_BUFFER,0,Lt),D.bindBuffer(D.PIXEL_PACK_BUFFER,null),D.deleteBuffer(ue),D.deleteSync(we),Lt}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(T,X=null,nt=0){let Q=Math.pow(2,-nt),j=Math.floor(T.image.width*Q),Lt=Math.floor(T.image.height*Q),zt=X!==null?X.x:0,Rt=X!==null?X.y:0;Zt.setTexture2D(T,0),D.copyTexSubImage2D(D.TEXTURE_2D,nt,0,0,zt,Rt,j,Lt),Mt.unbindTexture()},this.copyTextureToTexture=function(T,X,nt=null,Q=null,j=0,Lt=0){let zt,Rt,Ft,qt,ne,ce,Ht,ue,De,we=T.isCompressedTexture?T.mipmaps[Lt]:T.image;if(nt!==null)zt=nt.max.x-nt.min.x,Rt=nt.max.y-nt.min.y,Ft=nt.isBox3?nt.max.z-nt.min.z:1,qt=nt.min.x,ne=nt.min.y,ce=nt.isBox3?nt.min.z:0;else{let pe=Math.pow(2,-j);zt=Math.floor(we.width*pe),Rt=Math.floor(we.height*pe),T.isDataArrayTexture?Ft=we.depth:T.isData3DTexture?Ft=Math.floor(we.depth*pe):Ft=1,qt=0,ne=0,ce=0}Q!==null?(Ht=Q.x,ue=Q.y,De=Q.z):(Ht=0,ue=0,De=0);let Ae=bt.convert(X.format),qe=bt.convert(X.type),Wt;X.isData3DTexture?(Zt.setTexture3D(X,0),Wt=D.TEXTURE_3D):X.isDataArrayTexture||X.isCompressedArrayTexture?(Zt.setTexture2DArray(X,0),Wt=D.TEXTURE_2D_ARRAY):(Zt.setTexture2D(X,0),Wt=D.TEXTURE_2D),Mt.activeTexture(D.TEXTURE0),Mt.pixelStorei(D.UNPACK_FLIP_Y_WEBGL,X.flipY),Mt.pixelStorei(D.UNPACK_PREMULTIPLY_ALPHA_WEBGL,X.premultiplyAlpha),Mt.pixelStorei(D.UNPACK_ALIGNMENT,X.unpackAlignment);let tn=Mt.getParameter(D.UNPACK_ROW_LENGTH),_e=Mt.getParameter(D.UNPACK_IMAGE_HEIGHT),Ni=Mt.getParameter(D.UNPACK_SKIP_PIXELS),Ke=Mt.getParameter(D.UNPACK_SKIP_ROWS),Kr=Mt.getParameter(D.UNPACK_SKIP_IMAGES);Mt.pixelStorei(D.UNPACK_ROW_LENGTH,we.width),Mt.pixelStorei(D.UNPACK_IMAGE_HEIGHT,we.height),Mt.pixelStorei(D.UNPACK_SKIP_PIXELS,qt),Mt.pixelStorei(D.UNPACK_SKIP_ROWS,ne),Mt.pixelStorei(D.UNPACK_SKIP_IMAGES,ce);let xi=T.isDataArrayTexture||T.isData3DTexture,Fi=X.isDataArrayTexture||X.isData3DTexture;if(T.isDepthTexture){let pe=kt.get(T),Xe=kt.get(X),Tn=kt.get(pe.__renderTarget),Re=kt.get(Xe.__renderTarget);Mt.bindFramebuffer(D.READ_FRAMEBUFFER,Tn.__webglFramebuffer),Mt.bindFramebuffer(D.DRAW_FRAMEBUFFER,Re.__webglFramebuffer);for(let Ve=0;Ve<Ft;Ve++)xi&&(D.framebufferTextureLayer(D.READ_FRAMEBUFFER,D.COLOR_ATTACHMENT0,kt.get(T).__webglTexture,j,ce+Ve),D.framebufferTextureLayer(D.DRAW_FRAMEBUFFER,D.COLOR_ATTACHMENT0,kt.get(X).__webglTexture,Lt,De+Ve)),D.blitFramebuffer(qt,ne,qt+zt,ne+Rt,Ht,ue,Ht+zt,ue+Rt,D.DEPTH_BUFFER_BIT,D.NEAREST);Mt.bindFramebuffer(D.READ_FRAMEBUFFER,null),Mt.bindFramebuffer(D.DRAW_FRAMEBUFFER,null)}else if(j!==0||T.isRenderTargetTexture||kt.has(T)){let pe=kt.get(T),Xe=kt.get(X);Mt.bindFramebuffer(D.READ_FRAMEBUFFER,L),Mt.bindFramebuffer(D.DRAW_FRAMEBUFFER,N);for(let Tn=0;Tn<Ft;Tn++)xi?D.framebufferTextureLayer(D.READ_FRAMEBUFFER,D.COLOR_ATTACHMENT0,pe.__webglTexture,j,ce+Tn):D.framebufferTexture2D(D.READ_FRAMEBUFFER,D.COLOR_ATTACHMENT0,D.TEXTURE_2D,pe.__webglTexture,j),Fi?D.framebufferTextureLayer(D.DRAW_FRAMEBUFFER,D.COLOR_ATTACHMENT0,Xe.__webglTexture,Lt,De+Tn):D.framebufferTexture2D(D.DRAW_FRAMEBUFFER,D.COLOR_ATTACHMENT0,D.TEXTURE_2D,Xe.__webglTexture,Lt),j!==0?D.blitFramebuffer(qt,ne,qt+zt,ne+Rt,Ht,ue,Ht+zt,ue+Rt,D.COLOR_BUFFER_BIT,D.NEAREST):Fi?D.copyTexSubImage3D(Wt,Lt,Ht,ue,De+Tn,qt,ne,zt,Rt):D.copyTexSubImage2D(Wt,Lt,Ht,ue,qt,ne,zt,Rt);Mt.bindFramebuffer(D.READ_FRAMEBUFFER,null),Mt.bindFramebuffer(D.DRAW_FRAMEBUFFER,null)}else Fi?T.isDataTexture||T.isData3DTexture?D.texSubImage3D(Wt,Lt,Ht,ue,De,zt,Rt,Ft,Ae,qe,we.data):X.isCompressedArrayTexture?D.compressedTexSubImage3D(Wt,Lt,Ht,ue,De,zt,Rt,Ft,Ae,we.data):D.texSubImage3D(Wt,Lt,Ht,ue,De,zt,Rt,Ft,Ae,qe,we):T.isDataTexture?D.texSubImage2D(D.TEXTURE_2D,Lt,Ht,ue,zt,Rt,Ae,qe,we.data):T.isCompressedTexture?D.compressedTexSubImage2D(D.TEXTURE_2D,Lt,Ht,ue,we.width,we.height,Ae,we.data):D.texSubImage2D(D.TEXTURE_2D,Lt,Ht,ue,zt,Rt,Ae,qe,we);Mt.pixelStorei(D.UNPACK_ROW_LENGTH,tn),Mt.pixelStorei(D.UNPACK_IMAGE_HEIGHT,_e),Mt.pixelStorei(D.UNPACK_SKIP_PIXELS,Ni),Mt.pixelStorei(D.UNPACK_SKIP_ROWS,Ke),Mt.pixelStorei(D.UNPACK_SKIP_IMAGES,Kr),Lt===0&&X.generateMipmaps===!0&&X.mipmapsAutoUpdate===!0&&D.generateMipmap(Wt),Mt.unbindTexture()},this.initRenderTarget=function(T){kt.get(T).__webglFramebuffer===void 0&&Zt.setupRenderTarget(T)},this.initTexture=function(T){T.isCubeTexture?Zt.setTextureCube(T,0):T.isData3DTexture?Zt.setTexture3D(T,0):T.isDataArrayTexture||T.isCompressedArrayTexture?Zt.setTexture2DArray(T,0):Zt.setTexture2D(T,0),Mt.unbindTexture()},this.resetState=function(){I=0,O=0,W=null,Mt.reset(),Et.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Mn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(t){this._outputColorSpace=t;let e=this.getContext();e.drawingBufferColorSpace=he._getDrawingBufferColorSpace(t),e.unpackColorSpace=he._getUnpackColorSpace()}};var rd="#38bdf8",od="#0284c7",ad="#f59e0b",ld="#d97706",cd="#64748b",ud="#94a3b8",hd="#fb923c",dd="#2dd4bf",nl="#fde68a",il="#a5f3fc",fi=1.55;var PM=Math.PI*2;function Ps(i){let t=Math.max(0,Math.min(1,i));return t*t*(3-2*t)}function Ki(i){let t=2166136261;for(let e=0;e<i.length;e++)t^=i.charCodeAt(e),t=Math.imul(t,16777619);return(t>>>0)%1000003/1000003}function xe(i,t){let e=Math.max(0,Math.min(1,i));if(t&&t.spinePoints.length>=2){let n=t.spinePoints,s=n[0],r=n[n.length-1];if(e<=s.u)return{x:s.x,y:s.y,z:s.z};if(e>=r.u)return{x:r.x,y:r.y,z:r.z};let o=0,a=n.length-1;for(;a-o>1;){let d=o+a>>>1;n[d].u<=e?o=d:a=d}let l=n[o],c=n[a],u=Math.max(1e-6,c.u-l.u),h=(e-l.u)/u;return{x:l.x+(c.x-l.x)*h,y:l.y+(c.y-l.y)*h,z:l.z+(c.z-l.z)*h}}return{x:-4.4+e*8.8+Math.sin(e*Math.PI*1.35)*.26,y:-1.55+e*3.55+Math.cos(e*Math.PI*1.15)*.15,z:2.75-e*5.85+Math.sin(e*Math.PI*1.9)*.2}}function _n(i,t){let e=Math.max(0,Math.min(1,i));if(t&&t.spinePoints.length>=2){let n=t.spinePoints;if(e<=n[0].u)return n[0].radius;if(e>=n[n.length-1].u)return n[n.length-1].radius;let s=0,r=n.length-1;for(;r-s>1;){let c=s+r>>>1;n[c].u<=e?s=c:r=c}let o=n[s],a=n[r],l=(e-o.u)/Math.max(1e-6,a.u-o.u);return o.radius+(a.radius-o.radius)*l}return fi}function rn(i,t){let n=!!(t&&t.spinePoints.length>=2),s=n?t.spinePoints[0].u:0,r=n?t.spinePoints[t.spinePoints.length-1].u:1,o=Math.max(s,Math.min(r,i)),a=xe(Math.max(s,o-.004),t),l=xe(Math.min(r,o+.004),t),c=l.x-a.x,u=l.y-a.y,h=l.z-a.z,d=Math.hypot(c,u,h)||1;c/=d,u/=d,h/=d;let f=h,m=0,v=-c,g=Math.hypot(f,m,v)||1;f/=g,m/=g,v/=g;let p=u*v-h*m,y=h*f-c*v,M=c*m-u*f;return{t:{x:c,y:u,z:h},n:{x:f,y:m,z:v},b:{x:p,y,z:M}}}function Qe(i,t,e,n){let s=xe(i,n),r=rn(i,n),o=_n(i,n)*e,a=Math.cos(t),l=Math.sin(t);return{x:s.x+(r.n.x*a+r.b.x*l)*o,y:s.y+(r.n.y*a+r.b.y*l)*o,z:s.z+(r.n.z*a+r.b.z*l)*o}}function hn(i,t,e){let n=Math.abs(i-t),s=Math.max(.002,e*.92);return .12+.88*Math.exp(-.5*Math.pow(n/s,2))}function Nc(i,t){if(!i.stages.length)return 0;let e=0;for(let n=0;n<i.stages.length;n++)i.stages[n].u<=t+.012&&(e=n);return e}var Ex=.025,sd=new WeakMap;function Or(i){let t=i.portalLinks?.length??0,e=sd.get(i);if(e&&e.evLen===i.events.length&&e.cLen===i.conduits.length&&e.pLen===t)return e;let n=new Map,s=new Set,r=new Set;for(let l of i.portalLinks||[])l.eventId&&r.add(l.eventId);for(let l of i.events)n.set(l.id,l),(l.isCrossWorld||r.has(l.id))&&s.add(l.id);let o=new Map;for(let l of i.conduits)o.set(l.id,l);let a={evLen:i.events.length,cLen:i.conduits.length,pLen:t,eventById:n,conduitById:o,crossEventIds:s};return sd.set(i,a),a}function di(i){return!!(i&&(i.kind==="ghost"||i.kind==="trial"))}function Cx(i,t,e){let n=Or(i).conduitById.get(t);if(n)return n;let s=i.conduits.filter(o=>!di(o)&&o.worldKey===t);return s.length?s.find(o=>e>=o.startU-1e-6&&e<=o.endU+1e-6)??s[0]:null}function Dc(i,t){return t?i.conduits.find(e=>!di(e)&&e.worldKey===t&&!!e.forkFrom&&(e.linkKind==="split"||e.id===`${t}_split`))??null:null}function Fc(i,t){return t?i.conduits.find(e=>!di(e)&&e.worldKey===t&&!!e.mergeTo)??null:null}function Fr(i,t,e){if(!i.isCrossWorld)return!1;let n=e.portalLinks;if(!n?.length)return i.conduitId===t.id;for(let s of n)if(!(s.fromConduitId!==t.id&&s.toConduitId!==t.id)&&(s.eventId&&s.eventId===i.id||s.omenU!==void 0&&i.id.startsWith("w_conv__omen_")&&Math.abs(i.u-s.omenU)<=.02||!s.eventId&&Math.abs(s.atU-i.u)<=.005))return!0;return!1}function Ix(i,t){return i.isCrossWorld?!0:Or(t).crossEventIds.has(i.id)}function fd(i,t,e){let n=Or(i);if(t){let s=n.conduitById.get(t);if(di(s))return s.id}if(e&&e!=="all"&&e!=="cross"){let s=n.conduitById.get(e);if(s)return s.id;let r=i.conduits.find(o=>!di(o)&&o.worldKey===e);if(r)return r.id}return t}function On(i,t,e){if(!i.conduits.length)return null;let n=Or(i),s=n.conduitById.get("main")??i.conduits[0];if(i.conduits.length<=1||!e)return s;let r=Cx(i,e,t);if(!r)return s;if(r.forkFrom&&r.mergeTo){let o=Math.min(r.forkFrom.atU,r.mergeTo.atU),a=Math.max(r.forkFrom.atU,r.mergeTo.atU);return t>=o-1e-6&&t<=a+1e-6?r:n.conduitById.get(r.forkFrom.conduitId)??n.conduitById.get(r.mergeTo.conduitId)??s}if(r.mergeTo){if(t<r.mergeTo.atU)return r;let o=Dc(i,r.worldKey);return o?.forkFrom&&t>o.forkFrom.atU?o:n.conduitById.get(r.mergeTo.conduitId)??s}if(r.forkFrom){let o=di(r);if(o?t>=r.forkFrom.atU-1e-6:t>r.forkFrom.atU)return r;if(!o){let a=Fc(i,r.worldKey);if(a?.mergeTo&&t<a.mergeTo.atU)return a}return n.conduitById.get(r.forkFrom.conduitId)??s}if(r.id!=="main"){let o=Dc(i,r.worldKey);if(o?.forkFrom&&t>o.forkFrom.atU)return o}return r}function Ls(i,t,e,n,s){if(t.conduits.length<=1)return!0;if(s==="cross")return Ix(i,t);let r=fd(t,n,s),o=On(t,e,r);if(!o)return!0;if(di(o))return i.conduitId===o.id;if(o.id==="main")return i.conduitId==="main"?!0:Fr(i,o,t);if(o.mergeTo&&e<o.mergeTo.atU){if(i.conduitId===o.id||i.conduitId===o.mergeTo.conduitId&&i.u>=o.mergeTo.atU)return!0;let a=Dc(t,o.worldKey);return a&&i.conduitId===a.id?!0:Fr(i,o,t)}if(o.forkFrom){if(i.conduitId===o.id)return!0;let a=Fc(t,o.worldKey);if(a?.mergeTo){if(i.conduitId===a.id||i.conduitId===o.forkFrom.conduitId&&i.u>=a.mergeTo.atU&&i.u<=o.forkFrom.atU)return!0}else if(i.conduitId===o.forkFrom.conduitId&&i.u<=o.forkFrom.atU)return!0;return Fr(i,o,t)}return i.conduitId===o.id?!0:Fr(i,o,t)}function sl(i,t,e,n,s){if(t.conduits.length<=1)return!0;if(!i.stages.length)return!1;let r=Or(t);if(s==="cross")return i.worldKey==="cross"?!0:i.stages.some(m=>r.crossEventIds.has(m.eventId));let o=fd(t,n,s),a=On(t,e,o);if(!a)return!0;if(di(a))return i.stages.some(m=>m.conduitId===a.id);let l=i.stages.filter(m=>!di(r.conduitById.get(m.conduitId)));if(!l.length)return!1;let c=Fc(t,i.worldKey),u=e+Ex;a.mergeTo&&e<a.mergeTo.atU&&(u=Math.min(u,a.mergeTo.atU-1e-6)),c?.mergeTo&&e<c.mergeTo.atU&&a.id!==c.id&&(u=Math.min(u,c.mergeTo.atU-1e-6));let h=null;for(let m=0;m<l.length&&l[m].u<=u;m++)h=l[m];let d=m=>{let v=r.eventById.get(m.eventId);return!!(v&&Fr(v,a,t))};if(h){if(h.conduitId===a.id)return!0;let m=r.conduitById.get(h.conduitId);return m?.mergeTo&&m.mergeTo.conduitId===a.id&&e>=m.mergeTo.atU||a.forkFrom&&e>a.forkFrom.atU&&i.worldKey===a.worldKey&&h.conduitId===a.forkFrom.conduitId&&h.u<=a.forkFrom.atU?!0:d(h)}let f=l[0];return c?.mergeTo&&e<c.mergeTo.atU&&a.id!==c.id?!1:f.conduitId===a.id?!0:d(f)}function rl(i,t,e,n){let s=null,r=1/0;for(let o of i.events){if(!Ls(o,i,t,e,n))continue;let a=Math.abs(o.u-t);a<r&&(r=a,s=o)}return s}function Br(i,t){let e=Math.max(0,Math.min(1,t));if(!i.events.length)return Math.round(i.minTick+(i.maxTick-i.minTick)*e);let n=i.events;if(e<=n[0].u)return n[0].tick;if(e>=n[n.length-1].u)return n[n.length-1].tick;let s=0,r=n.length-1;for(;r-s>1;){let u=s+r>>>1;n[u].u<=e?s=u:r=u}let o=n[s],a=n[r],l=Math.max(1e-6,a.u-o.u),c=(e-o.u)/l;return Math.round(o.tick+(a.tick-o.tick)*c)}function kr(i){return i<=20?1:Math.min(26,1+Math.pow(i-20,.72)*.11)}var LM=3.5*fi;var Us=-.52,Ds=.25,Oc=1,pd=11.2,Rx=.36,zr=20,md=4.2,Px=1.85,Bc=-1.42,kc=1.42;function gd(i,t){let e=(t-i)%(Math.PI*2);return e>Math.PI&&(e-=Math.PI*2),e<-Math.PI&&(e+=Math.PI*2),e}var ol=class{camera;dom;cb;yaw=Us;pitch=Ds;zoom=Oc;targetYaw=Us;targetPitch=Ds;targetZoom=Oc;target=new F;desiredTarget=new F;panOffset=new F;desiredPanOffset=new F;tmpRight=new F;tmpUp=new F;tmpForward=new F;manualAxial=!1;autoAxisAlign=!0;followSlice=!0;axialBlend=0;wasAxial=!1;preAxialYaw=Us;preAxialPitch=Ds;exitedAxialByDrag=!1;conduitLengthScale=1;dragMode="none";activePointerId=null;downX=0;downY=0;lastX=0;lastY=0;dragDist=0;activeTouches=new Map;lastPinchDist=0;lastPinchCenter={x:0,y:0};lastReportedZoom=-1;lastReportedAxial=null;lastReportedMode="";destroyed=!1;onPointerDownBound;onPointerMoveBound;onPointerUpBound;onPointerLeaveBound;onWheelBound;onContextMenuBound;constructor(t,e,n){this.camera=t,this.dom=e,this.cb=n,this.onPointerDownBound=s=>this.handlePointerDown(s),this.onPointerMoveBound=s=>this.handlePointerMove(s),this.onPointerUpBound=s=>this.handlePointerUp(s),this.onPointerLeaveBound=()=>this.handlePointerLeave(),this.onWheelBound=s=>this.handleWheel(s),this.onContextMenuBound=s=>{s.preventDefault()},e.addEventListener("pointerdown",this.onPointerDownBound),e.addEventListener("pointermove",this.onPointerMoveBound),e.addEventListener("pointerup",this.onPointerUpBound),e.addEventListener("pointercancel",this.onPointerUpBound),e.addEventListener("pointerleave",this.onPointerLeaveBound),e.addEventListener("wheel",this.onWheelBound,{passive:!1}),e.addEventListener("contextmenu",this.onContextMenuBound)}setOptions(t){typeof t.autoAxisAlign=="boolean"&&(this.autoAxisAlign=t.autoAxisAlign),typeof t.followSlice=="boolean"&&(this.followSlice=t.followSlice)}setConduitLengthScale(t){this.conduitLengthScale=Math.max(1,Number.isFinite(t)?t:1),this.targetZoom=Fn.clamp(this.targetZoom,this.minZoom(),zr),this.zoom=Fn.clamp(this.zoom,this.minZoom(),zr)}minZoom(){return Math.max(.014,Rx/this.conduitLengthScale)}cruiseZoom(){return this.conduitLengthScale>1.5?1.15:Oc}getSnapshot(){return{yaw:this.targetYaw,pitch:this.targetPitch,zoom:this.targetZoom,panX:this.desiredPanOffset.x,panY:this.desiredPanOffset.y,panZ:this.desiredPanOffset.z}}clampUForConduit(t,e){let n=Math.max(0,Math.min(1,Number.isFinite(t)?t:.5));if(!e||e.spinePoints.length<2)return n;let s=e.spinePoints[0].u,r=e.spinePoints[e.spinePoints.length-1].u;return!Number.isFinite(s)||!Number.isFinite(r)||r-s<=1e-5?s:Math.max(s,Math.min(r,n))}frameUForConduit(t,e){let n=this.clampUForConduit(t,e);if(!e||e.spinePoints.length<2)return n;let s=e.spinePoints[0].u,r=e.spinePoints[e.spinePoints.length-1].u,o=r-s;if(o<=.008)return(s+r)*.5;let a=Math.min(.002,o*.1);return Math.max(s+a,Math.min(r-a,n))}targetForSlice(t,e,n=new F){let s=this.clampUForConduit(t,e),r=xe(s,e);return n.set(r.x,r.y,r.z)}restoreSnapshot(t,e,n){this.manualAxial=!1,this.targetYaw=Number.isFinite(t.yaw)?t.yaw:Us,this.targetPitch=Fn.clamp(Number.isFinite(t.pitch)?t.pitch:Ds,Bc,kc),this.targetZoom=Fn.clamp(Number.isFinite(t.zoom)?t.zoom:this.cruiseZoom(),this.minZoom(),zr),this.desiredPanOffset.set(Number.isFinite(t.panX)?t.panX:0,Number.isFinite(t.panY)?t.panY:0,Number.isFinite(t.panZ)?t.panZ:0),this.targetForSlice(e,n,this.desiredTarget),this.yaw=this.targetYaw,this.pitch=this.targetPitch,this.zoom=this.targetZoom,this.preAxialYaw=this.targetYaw,this.preAxialPitch=this.targetPitch,this.panOffset.copy(this.desiredPanOffset),this.target.copy(this.desiredTarget),this.wasAxial=this.isAxialActive(),this.axialBlend=this.wasAxial?1:0,this.applyCameraPose()}isAxialActive(){return this.manualAxial||this.autoAxisAlign&&this.targetZoom>=md}getZoom(){return this.zoom}getAxialBlend(){return this.axialBlend}toggleAxialView(){return this.manualAxial=!this.manualAxial,this.manualAxial?(this.desiredPanOffset.set(0,0,0),this.targetZoom<2.8&&(this.targetZoom=3)):(this.targetYaw=this.preAxialYaw,this.targetPitch=this.preAxialPitch,this.targetZoom>=md&&(this.targetZoom=1.6)),this.exitedAxialByDrag=!1,this.cb.onUserInteract?.(),this.manualAxial}resetCamera(t,e,n=!1){this.manualAxial=!1,this.wasAxial=!1,this.exitedAxialByDrag=!1,this.targetYaw=Us,this.targetPitch=Ds,this.preAxialYaw=Us,this.preAxialPitch=Ds,this.targetZoom=this.cruiseZoom(),this.desiredPanOffset.set(0,0,0),this.targetForSlice(t,e,this.desiredTarget),n&&(this.yaw=this.targetYaw,this.pitch=this.targetPitch,this.zoom=this.targetZoom,this.axialBlend=0,this.panOffset.set(0,0,0),this.target.copy(this.desiredTarget),this.applyCameraPose()),this.cb.onUserInteract?.()}focusSlice(t,e,n=!1){this.targetForSlice(t,e,this.desiredTarget),n&&(this.target.copy(this.desiredTarget),this.applyCameraPose())}focusConduit(t,e,n=!1){this.desiredPanOffset.set(0,0,0),this.targetForSlice(t,e,this.desiredTarget),n&&(this.panOffset.set(0,0,0),this.target.copy(this.desiredTarget),this.applyCameraPose())}update(t,e,n){let s=Math.min(.05,Math.max(.001,t)),r=1-Math.exp(-9.5*s);(this.followSlice||this.manualAxial)&&this.targetForSlice(e,n,this.desiredTarget);let o=this.isAxialActive(),a=o?1:0;if(!o&&this.wasAxial&&(this.exitedAxialByDrag||(this.targetYaw=this.preAxialYaw,this.targetPitch=this.preAxialPitch),this.exitedAxialByDrag=!1),o||(this.preAxialYaw=this.targetYaw,this.preAxialPitch=this.targetPitch),this.wasAxial=o,o){let b=rn(this.frameUForConduit(e,n),n),x=Math.hypot(b.t.x,b.t.y,b.t.z);if(x>1e-4){let S=-b.t.x/x,E=-b.t.y/x,R=-b.t.z/x,C=Math.atan2(S,R),P=Fn.clamp(Math.asin(Fn.clamp(E,-.98,.98)),Bc,kc);this.targetYaw+=gd(this.targetYaw,C)*Math.min(1,r*1.15),this.targetPitch+=(P-this.targetPitch)*Math.min(1,r*1.15)}}let l=this.yaw,c=this.pitch,u=this.zoom,h=this.axialBlend,d=this.target.x,f=this.target.y,m=this.target.z,v=this.panOffset.x,g=this.panOffset.y,p=this.panOffset.z;this.yaw+=gd(this.yaw,this.targetYaw)*r,this.pitch+=(this.targetPitch-this.pitch)*r,this.zoom+=(this.targetZoom-this.zoom)*r,this.axialBlend+=(a-this.axialBlend)*r,Math.abs(a-this.axialBlend)<.002&&(this.axialBlend=a),this.panOffset.lerp(this.desiredPanOffset,r),this.target.lerp(this.desiredTarget,r),this.applyCameraPose();let y=this.zoom<.2?Math.round(this.zoom*1e3)/1e3:Math.round(this.zoom*100)/100,M=this.zoom<.2?.004:.03,_=o?this.manualAxial?"\u8F74\u5411\u5E73\u89C6 \xB7 \u5DF2\u7AEF\u5E73":"\u81EA\u52A8\u7AEF\u5E73 \xB7 \u622A\u9762\u5E73\u89C6":this.followSlice?"\u81EA\u7531\u659C\u89C6 \xB7 \u8DDF\u968F\u5207\u7247":"\u81EA\u7531\u8F68\u9053";return(Math.abs(y-this.lastReportedZoom)>=M||this.lastReportedAxial!==o||this.lastReportedMode!==_)&&(this.lastReportedZoom=y,this.lastReportedAxial=o,this.lastReportedMode=_,this.cb.onStatus?.(y,_,o)),Math.abs(this.yaw-l)>1e-4||Math.abs(this.pitch-c)>1e-4||Math.abs(this.zoom-u)>1e-4||Math.abs(this.axialBlend-h)>1e-4||Math.abs(this.target.x-d)>1e-4||Math.abs(this.target.y-f)>1e-4||Math.abs(this.target.z-m)>1e-4||Math.abs(this.panOffset.x-v)>1e-4||Math.abs(this.panOffset.y-g)>1e-4||Math.abs(this.panOffset.z-p)>1e-4}applyCameraPose(){let t=pd/Math.max(this.minZoom(),this.zoom),e=Math.cos(this.pitch),n=Math.sin(this.pitch),s=Math.sin(this.yaw),r=Math.cos(this.yaw),o=this.target.x+this.panOffset.x,a=this.target.y+this.panOffset.y,l=this.target.z+this.panOffset.z;this.camera.position.set(o+t*e*s,a+t*n,l+t*e*r),this.camera.lookAt(o,a,l)}handlePointerDown(t){if(!this.destroyed){if(t.pointerType==="touch"&&(this.activeTouches.set(t.pointerId,{x:t.clientX,y:t.clientY}),this.activeTouches.size===2)){let e=[...this.activeTouches.values()];this.lastPinchDist=Math.hypot(e[1].x-e[0].x,e[1].y-e[0].y),this.lastPinchCenter={x:(e[0].x+e[1].x)*.5,y:(e[0].y+e[1].y)*.5},this.dragMode="pan",this.dragDist=99;return}this.activePointerId=t.pointerId,this.downX=t.clientX,this.downY=t.clientY,this.lastX=t.clientX,this.lastY=t.clientY,this.dragDist=0,this.dragMode=t.button===2||t.button===1||t.shiftKey?"pan":"orbit";try{this.dom.setPointerCapture(t.pointerId)}catch{}this.cb.onUserInteract?.()}}handlePointerMove(t){if(this.destroyed)return;if(t.pointerType==="touch"&&this.activeTouches.has(t.pointerId)&&(this.activeTouches.set(t.pointerId,{x:t.clientX,y:t.clientY}),this.activeTouches.size===2)){let s=[...this.activeTouches.values()],r=Math.hypot(s[1].x-s[0].x,s[1].y-s[0].y),o=(s[0].x+s[1].x)*.5,a=(s[0].y+s[1].y)*.5;if(this.lastPinchDist>8){let l=r/this.lastPinchDist;this.targetZoom=Fn.clamp(this.targetZoom*l,this.minZoom(),zr)}this.applyPanDelta(o-this.lastPinchCenter.x,a-this.lastPinchCenter.y),this.lastPinchDist=r,this.lastPinchCenter={x:o,y:a},this.cb.onUserInteract?.();return}if(this.dragMode==="none"||this.activePointerId!==t.pointerId){this.cb.onPointerMove?.(t.clientX,t.clientY,!1);return}let e=t.clientX-this.lastX,n=t.clientY-this.lastY;this.lastX=t.clientX,this.lastY=t.clientY,this.dragDist+=Math.hypot(e,n),this.dragMode==="orbit"?(this.dragDist>10&&this.manualAxial&&(this.manualAxial=!1,this.exitedAxialByDrag=!0),this.targetYaw-=e*.0072,this.targetPitch=Fn.clamp(this.targetPitch+n*.0062,Bc,kc)):this.dragMode==="pan"&&this.applyPanDelta(e,n),this.cb.onUserInteract?.(),this.cb.onPointerMove?.(t.clientX,t.clientY,!0)}applyPanDelta(t,e){let n=pd/Math.max(this.minZoom(),this.zoom)*.0016;this.camera.getWorldDirection(this.tmpForward),this.tmpRight.crossVectors(this.tmpForward,this.camera.up).normalize(),this.tmpUp.crossVectors(this.tmpRight,this.tmpForward).normalize(),this.desiredPanOffset.addScaledVector(this.tmpRight,-t*n),this.desiredPanOffset.addScaledVector(this.tmpUp,e*n),this.desiredPanOffset.clampLength(0,6.5*this.conduitLengthScale)}handlePointerUp(t){if(this.destroyed)return;t.pointerType==="touch"&&this.activeTouches.delete(t.pointerId);let e=this.activePointerId===t.pointerId,n=e&&this.dragDist<6&&t.button===0;if(e){this.dragMode="none",this.activePointerId=null;try{this.dom.releasePointerCapture(t.pointerId)}catch{}}n&&this.cb.onClick?.(t.clientX,t.clientY)}handlePointerLeave(){this.dragMode==="none"&&this.cb.onPointerLeave?.()}handleWheel(t){if(this.destroyed)return;t.preventDefault();let e=Math.exp(-t.deltaY*.00135);this.targetZoom=Fn.clamp(this.targetZoom*e,this.minZoom(),zr),this.manualAxial&&this.targetZoom<Px&&(this.manualAxial=!1),this.cb.onUserInteract?.()}destroy(){this.destroyed=!0,this.dom.removeEventListener("pointerdown",this.onPointerDownBound),this.dom.removeEventListener("pointermove",this.onPointerMoveBound),this.dom.removeEventListener("pointerup",this.onPointerUpBound),this.dom.removeEventListener("pointercancel",this.onPointerUpBound),this.dom.removeEventListener("pointerleave",this.onPointerLeaveBound),this.dom.removeEventListener("wheel",this.onWheelBound),this.dom.removeEventListener("contextmenu",this.onContextMenuBound),this.activeTouches.clear()}};var Lx=new yt("#fef08a"),Ux=new yt("#fde68a"),Dx=new yt("#fef9c3"),xd=new yt("#e0f2fe"),pi=new yt("#ffffff"),Nx=new yt(hd),Fx=new yt(nl),Ox=new yt(dd),Bx=new yt(il),kx=new yt("#38bdf8"),zx=new yt("#0284c7"),Vx=new yt("#fbbf24"),Gx=new yt("#d97706"),Hx=new yt("#d97706"),Wx=new yt("#0891b2"),Xx=new yt("#9333ea"),Yx=new yt("#0284c7"),qx=new yt("#fffbeb"),Kx=.42,vd=.45,zc=24,_d=.42,Jn=1.15,yd=8,$i=32,$x=.22,Vc=1,Vr=new yt("#64748b"),Gr=new yt("#94a3b8"),al=new yt("#fbbf24"),ll=new yt("#d97706"),cl=new yt("#fef08a"),Hr=28,Md=3,Gc=[.22,.42,.62,.82],Ns=18,Hc=32,Zx=.22,Sd=.22,bd=.28,Ad=["#fb7185","#fb923c","#c084fc","#f472b6","#a78bfa"],Ut=new me,at=new F,de=new F,Li=new F,Ie=new F,ve=new F,Ui=new F,ae=new Ue,Xt=new F,mi=new F(0,1,0),pt=new yt,Jx=new yt,fe=new yt,Fs=new F,Pe=new F,je=new F,ke=new F,Qx=new Ue().setFromAxisAngle(new F(0,0,1),Math.PI*.25),jx=`
uniform float uStartU;
uniform float uEndU;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying float vU;
varying float vWorldU;
void main() {
  vU = uv.x;
  vWorldU = mix(uStartU, uEndU, uv.x);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,tv=`
uniform vec3 uBaseColor;
uniform vec3 uRimColor;
uniform float uBaseAlpha;
uniform float uRimAlpha;
uniform float uSliceU;
uniform float uTime;
uniform float uOpacityScale;
uniform float uClipMinU;
uniform float uClipMaxU;
uniform float uDimBeforeU;
uniform float uDimAfterU;
uniform float uDimFactor;
uniform float uSliceGlowScale;
uniform vec2 uFogRanges[8];
uniform int uFogCount;
uniform vec3 uFogColor;
uniform float uFogBlind;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying float vU;
varying float vWorldU;
void main() {
  float worldU = vWorldU;
  if (worldU < uClipMinU || worldU > uClipMaxU) discard;
  float segDim = 1.0;
  if (uDimBeforeU > 0.0 && worldU < uDimBeforeU) {
    float t = smoothstep(uDimBeforeU - 0.025, uDimBeforeU, worldU);
    segDim = mix(uDimFactor, 1.0, t);
  }
  if (uDimAfterU < 1.0 && worldU > uDimAfterU) {
    float t = smoothstep(uDimAfterU, uDimAfterU + 0.025, worldU);
    segDim = min(segDim, mix(1.0, uDimFactor, t));
  }
  float fogMask = 0.0;
  if (uFogBlind > 0.01 && uFogCount > 0) {
    for (int i = 0; i < 8; i++) {
      if (i >= uFogCount) break;
      vec2 rng = uFogRanges[i];
      float edgeIn = smoothstep(rng.x - 0.008, rng.x + 0.008, worldU);
      float edgeOut = 1.0 - smoothstep(rng.y - 0.008, rng.y + 0.008, worldU);
      fogMask = max(fogMask, edgeIn * edgeOut);
    }
    fogMask *= uFogBlind;
  }
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 2.35);
  float sliceDist = abs(worldU - uSliceU);
  float sliceGlow = exp(-sliceDist * sliceDist * 55.0) * 0.24 * uSliceGlowScale * mix(1.0, 0.42, fogMask);
  float shimmer = 0.04 * sin(worldU * 42.0 - uTime * 1.4);
  float endCap = smoothstep(0.0, 0.04, vU) * smoothstep(1.0, 0.96, vU);
  float capBoost = (1.0 - endCap) * 0.28;
  vec3 col = mix(uBaseColor, uRimColor, clamp(fresnel * 0.85 + sliceGlow + capBoost, 0.0, 1.0));
  float fogAlphaMul = 1.0;
  if (fogMask > 0.001) {
    col = mix(col, uFogColor, fogMask * 0.78);
    float dashWave = 0.56 + 0.44 * smoothstep(-0.15, 0.25, sin(worldU * 150.0));
    fogAlphaMul = mix(1.0, 0.62 * dashWave, fogMask);
  }
  float alpha = clamp(uBaseAlpha + fresnel * uRimAlpha + sliceGlow * 0.55 + capBoost * 0.35 + shimmer, 0.02, 0.62) * uOpacityScale * segDim * fogAlphaMul;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`,ev=`
attribute vec3 aColor;
attribute float aSlot;
attribute float aWorldU;
attribute vec3 aCollapseDelta;
attribute float aIsTrial;
uniform float uSlotAlpha[32];
uniform float uSlotDash[32];
uniform float uLoopExpand;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying vec3 vColor;
varying float vUvX;
varying float vWorldU;
varying float vSlotAlpha;
varying float vSlotDash;
void main() {
  float slotAlpha = 0.0;
  float slotDash = 0.0;
  int targetSlot = int(aSlot + 0.5);
  for (int i = 0; i < 32; i++) {
    if (i == targetSlot) {
      slotAlpha = uSlotAlpha[i];
      slotDash = uSlotDash[i];
    }
  }
  vSlotAlpha = slotAlpha;
  vSlotDash = slotDash;
  vColor = aColor;
  vUvX = uv.x;
  vWorldU = aWorldU;
  if (slotAlpha <= 0.004) {
    vNormalW = vec3(0.0, 1.0, 0.0);
    vViewDirW = vec3(0.0, 0.0, 1.0);
    gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec3 pos = position;
  if (aIsTrial > 0.5) {
    pos -= aCollapseDelta * (1.0 - uLoopExpand);
  }
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,nv=`
uniform float uTime;
uniform float uBaseAlpha;
uniform float uRimAlpha;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying vec3 vColor;
varying float vUvX;
varying float vWorldU;
varying float vSlotAlpha;
varying float vSlotDash;
void main() {
  if (vSlotAlpha <= 0.004) discard;
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 2.05);
  float endCap = smoothstep(0.0, 0.05, vUvX) * smoothstep(1.0, 0.95, vUvX);
  float capBoost = (1.0 - endCap) * 0.28;
  float shimmer = 0.045 * sin(vUvX * 36.0 - uTime * 2.2);
  float dashMul = 1.0;
  if (vSlotDash > 0.01) {
    float dashPat = 0.36 + 0.64 * smoothstep(-0.12, 0.22, sin(vUvX * 92.0 - uTime * 0.7));
    dashMul = mix(1.0, dashPat, clamp(vSlotDash, 0.0, 1.0));
  }
  vec3 rimCol = mix(vColor, vec3(1.0), 0.34);
  vec3 col = mix(vColor * 0.76, rimCol, clamp(fresnel * 0.88 + capBoost, 0.0, 1.0));
  float alpha = clamp((uBaseAlpha + fresnel * uRimAlpha + capBoost * 0.24 + shimmer) * dashMul, 0.02, 0.74) * vSlotAlpha;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`,iv=`
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vUv = uv;
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #else
    vColor = vec3(1.0);
  #endif
  vec4 mvCenter = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 s = vec3(
    length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2])),
    length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2])),
    1.0
  );
  vec4 mvPos = mvCenter + vec4(position.x * s.x, position.y * s.y, 0.0, 0.0);
  gl_Position = projectionMatrix * mvPos;
}
`,sv=`
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  float r = length(d);
  if (r > 1.0) discard;
  float core = exp(-r * r * 8.5) * 0.78;
  float halo = pow(max(0.0, 1.0 - r), 2.8) * 0.36;
  float crossRay = (exp(-abs(d.y) * 16.0) * exp(-abs(d.x) * 3.4) + exp(-abs(d.x) * 16.0) * exp(-abs(d.y) * 3.4)) * 0.34;
  float intensity = core + halo + crossRay;
  vec3 col = vColor * (0.78 + core * 0.36);
  gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.72));
}
`;function kn(i,t){let e=new yt;try{e.set(i||t)}catch{e.set(t)}return e}function wd(i,t,e){let n=t==="daylight";if(e)return{base:new yt(n?"#0369a1":"#1d4ed8"),rim:new yt(n?"#0284c7":"#38bdf8"),rib:new yt(n?"#0284c7":"#38bdf8"),chevron:new yt(n?"#0284c7":"#7dd3fc")};let s=kn(i,"#38bdf8"),r={h:0,s:0,l:0};if(s.getHSL(r),n){let c=new yt().setHSL(r.h,Math.min(.88,Math.max(.45,r.s)),Math.min(.42,Math.max(.28,r.l*.72)));return{base:new yt().setHSL(r.h,Math.min(.82,Math.max(.38,r.s*.9)),Math.min(.32,Math.max(.2,r.l*.55))),rim:c,rib:c.clone(),chevron:c.clone()}}let o=new yt().setHSL(r.h,Math.min(.95,Math.max(.55,r.s)),Math.min(.68,Math.max(.5,r.l))),a=new yt().setHSL(r.h,Math.min(.88,Math.max(.45,r.s*.88)),Math.min(.28,Math.max(.16,r.l*.42))),l=new yt().setHSL(r.h,Math.min(.95,Math.max(.55,r.s)),Math.min(.78,Math.max(.6,r.l*1.12)));return{base:a,rim:o,rib:o.clone(),chevron:l}}function rv(i,t,e){let n=e==="daylight";return t?new yt(n?ud:cd):i==="HARD"?new yt(n?ld:ad):new yt(n?od:rd)}function Td(i,t){return t?.56:.68+Math.max(0,Math.min(1,i/100))*1.24}function Fe(i,t){let e=Math.max(0,Math.min(1,Number.isFinite(i)?i:.5));if(!t||t.spinePoints.length<2)return e;let n=t.spinePoints[0].u,s=t.spinePoints[t.spinePoints.length-1].u;return!Number.isFinite(n)||!Number.isFinite(s)||s-n<=1e-5?n:Math.max(n,Math.min(s,e))}function Bn(i,t){let e=Fe(i,t);if(!t||t.spinePoints.length<2)return e;let n=t.spinePoints[0].u,s=t.spinePoints[t.spinePoints.length-1].u,r=s-n;if(r<=.008)return(n+s)*.5;let o=Math.min(.002,r*.1);return Math.max(n+o,Math.min(s-o,e))}function Wr(i,t){if(t.focusedConduitId){let n=i.conduits.find(s=>s.id===t.focusedConduitId);if(n&&(n.kind==="ghost"||n.kind==="trial"))return n.id}let e=t.worldFilter;if(e&&e!=="all"&&e!=="cross"){let n=i.conduits.find(s=>s.id===e||s.worldKey===e);if(n)return n.id}return t.focusedConduitId}function Zi(i){return i==="ghost"||i==="trial"}function Ed(i,t){for(let e=0;e<t.length;e++)if(i>=t[e].fromU&&i<=t[e].toU)return!0;return!1}function ov(i=.24,t=.046,e=.046){let n=[],s=[],r=[],o=(l,c,u,h)=>{let d=Math.cos(h),f=Math.sin(h),m=(p,y,M)=>[p*d-y*f,p*f+y*d,M],v=(p,y,M)=>[p*d-y*f,p*f+y*d,M],g=[{n:[0,0,1],verts:[[-l,-c,u],[l,-c,u],[l,c,u],[-l,c,u]]},{n:[0,0,-1],verts:[[l,-c,-u],[-l,-c,-u],[-l,c,-u],[l,c,-u]]},{n:[0,1,0],verts:[[-l,c,u],[l,c,u],[l,c,-u],[-l,c,-u]]},{n:[0,-1,0],verts:[[-l,-c,-u],[l,-c,-u],[l,-c,u],[-l,-c,u]]},{n:[1,0,0],verts:[[l,-c,u],[l,-c,-u],[l,c,-u],[l,c,u]]},{n:[-1,0,0],verts:[[-l,-c,-u],[-l,-c,u],[-l,c,u],[-l,c,-u]]}];for(let p of g){let y=n.length/3,M=v(p.n[0],p.n[1],p.n[2]);for(let _ of p.verts){let A=m(_[0],_[1],_[2]);n.push(A[0],A[1],A[2]),s.push(M[0],M[1],M[2])}r.push(y,y+1,y+2,y,y+2,y+3)}};o(i,t,e,Math.PI*.25),o(i,t,e,-Math.PI*.25);let a=new ye;return a.setAttribute("position",new re(new Float32Array(n),3)),a.setAttribute("normal",new re(new Float32Array(s),3)),a.setIndex(r),a}function dn(i,t,e){let n=Math.max(0,Math.min(1,t)),s=Math.sin(n*Math.PI);return e.set(i.p0.x+(i.p1.x-i.p0.x)*n+i.upVec.x*s*i.archHeight+i.sideVec.x*s*i.sideOffset,i.p0.y+(i.p1.y-i.p0.y)*n+i.upVec.y*s*i.archHeight+i.sideVec.y*s*i.sideOffset,i.p0.z+(i.p1.z-i.p0.z)*n+i.upVec.z*s*i.archHeight+i.sideVec.z*s*i.sideOffset)}function Wc(i,t,e){return e.set(i.tipParentPos.x+(i.tipExpandedPos.x-i.tipParentPos.x)*t,i.tipParentPos.y+(i.tipExpandedPos.y-i.tipParentPos.y)*t,i.tipParentPos.z+(i.tipExpandedPos.z-i.tipParentPos.z)*t)}function Xr(i,t,e,n){let s=Math.max(0,Math.min(1,t)),r=Math.sin(s*Math.PI),o=i.tipParentPos.x+(i.tipExpandedPos.x-i.tipParentPos.x)*e,a=i.tipParentPos.y+(i.tipExpandedPos.y-i.tipParentPos.y)*e,l=i.tipParentPos.z+(i.tipExpandedPos.z-i.tipParentPos.z)*e,c=i.dropHeight*(.45+.55*e),u=i.sideBow*(.45+.55*e);return n.set(o+(i.anchorPos.x-o)*s+i.dropVec.x*r*c+i.sideVec.x*r*u,a+(i.anchorPos.y-a)*s+i.dropVec.y*r*c+i.sideVec.y*r*u,l+(i.anchorPos.z-l)*s+i.dropVec.z*r*c+i.sideVec.z*r*u)}var Yr=class{root=new Gn;model;theme;disposables=[];conduitMeshes=new Map;conduitMats=new Map;conduitEntries=[];ribLines=null;ribBasePos=new Float32Array(0);ribVertU=new Float32Array(0);ribPosAttr=null;ribColAttr=null;ribMaterial=null;starMaterial=null;chevronGeo=null;chevronPosAttr=null;chevronColAttr=null;chevronMat=null;totalChevronCount=14;portalRingMetas=[];portalRingMesh=null;portalRingMat=null;portalLineMetas=[];portalLines=null;portalLineBasePos=new Float32Array(0);portalLineBaseCol=new Float32Array(0);portalLinePosAttr=null;portalLineColAttr=null;portalLineMat=null;rippleArcMetas=[];rippleSourceEventIds=new Set;rippleRingMesh=null;rippleRingMat=null;rippleBeamLines=null;rippleBeamBasePos=new Float32Array(0);rippleBeamVertT=new Float32Array(0);rippleBeamPosAttr=null;rippleBeamColAttr=null;rippleBeamMat=null;lastRippleTimeSec=Jn;conduitVisMap=new Map;conduitClipMinMap=new Map;conduitClipMaxMap=new Map;conduitDimBeforeMap=new Map;conduitDimAfterMap=new Map;conduitDimFactorMap=new Map;sliceGroup=new Gn;sliceRingMat=null;sliceDiscMat=null;eventPos=new Float32Array(0);eventInActiveMask=new Uint8Array(0);eventRenderedMask=new Uint8Array(0);entityInActiveMask=new Uint8Array(0);eventCoreMesh=null;eventCoreMat=null;eventFlareMesh=null;eventFlareMat=null;personMetas=[];personMesh=null;personMat=null;orgMetas=[];orgMesh=null;orgMat=null;causalMetas=[];causalLines=null;causalPosAttr=null;causalColAttr=null;causalArrowMesh=null;causalArrowMat=null;hasTemporalVisuals=!1;saveAnchorRingsInPortalMesh=!1;auxTubeMetas=[];auxRibMetas=[];transitCorridorMetas=[];trialStubMetas=[];saveAnchorMetas=[];fogSegmentConduitMap=new Map;temporalAuxTubeMesh=null;temporalAuxTubeMat=null;auxSlotAlphas=new Float32Array($i);auxSlotDashes=new Float32Array($i);temporalArcLines=null;temporalArcBasePos=new Float32Array(0);temporalArcPosAttr=null;temporalArcColAttr=null;temporalArcMat=null;temporalOrbMesh=null;temporalOrbMat=null;temporalOrbCount=0;temporalOrbBaseIdx=0;temporalOrbScaleMul=1;temporalMarkerMesh=null;temporalMarkerMat=null;loopExpandCurrent=Vc;loopExpandTarget=Vc;loopExpandInitialized=!1;lastTemporalFlowSec=-1;lastRibLoopExpand=-1;hoverTarget=null;partMetas=[];partLines=null;partPosAttr=null;partColAttr=null;flareAllowed=new Set;spotlightPersonKeep=new Set;spotlightOrgKeep=new Set;renderedPersonIdx=new Set;renderedOrgIdx=new Set;lengthScale=1;lastAxialBlend=0;lastDimBg=new yt("#0f1d36");lastStateSnapshot=null;visibleEventCount=0;clippedOutEventCount=0;traceLine=null;traceMat=null;activeStageHalo=null;activeStageHaloMat=null;lastSelectedTraceEntity=null;constructor(t,e){this.model=t,this.theme=e,this.buildAll()}isMultiWorldScene(){return!!(this.model.isMultiWorld&&this.model.conduits.length>1)}hasMultipleConduits(){return this.isMultiWorldScene()||this.model.conduits.length>1}detectTemporalData(){return!!(this.model.hasTemporalBranches||this.model.conduits.some(t=>Zi(t.kind))||this.model.transitCorridors&&this.model.transitCorridors.length>0||this.model.trialStubs&&this.model.trialStubs.length>0||this.model.fogSegments&&this.model.fogSegments.length>0||this.model.saveAnchors&&this.model.saveAnchors.length>0)}getConduitMesh(t){return this.conduitMeshes.get(t)}getConduitMaterial(t){return this.conduitMats.get(t)}getEventWorldPosition(t,e){let n=t*3;return e.set(this.eventPos[n]||0,this.eventPos[n+1]||0,this.eventPos[n+2]||0)}getEntityStageWorldPosition(t,e,n){for(let s of this.personMetas)if(s.entityId===t&&s.stageIdx===e)return n.set(s.x,s.y,s.z),!0;for(let s of this.orgMetas)if(s.entityId===t&&s.stageIdx===e)return n.set(s.x,s.y,s.z),!0;return!1}getCounts(){return{eventCount:this.model.events.length,entityInstanceCount:this.personMetas.length+this.orgMetas.length,edgeCount:this.causalMetas.length,axialBlend:Math.round(this.lastAxialBlend*1e3)/1e3,visibleEventCount:this.visibleEventCount,clippedOutEventCount:this.clippedOutEventCount,renderedPersonCount:this.renderedPersonIdx.size,renderedOrgCount:this.renderedOrgIdx.size}}track(t){return this.disposables.push(t),t}primaryConduit(){return this.model.conduits[0]??null}conduitByIdExact(t){return this.model.conduits.find(e=>e.id===t)??null}conduitById(t){return this.conduitByIdExact(t)??this.primaryConduit()}buildAll(){this.lengthScale=kr(this.model.events.length),this.hasTemporalVisuals=this.detectTemporalData(),this.buildStarfield(),this.buildConduitsAndRibs(),this.buildFlowChevrons(),this.buildPortalsAndLinks(),this.buildTemporalArcsOrbsMarkers(),this.buildSliceLens(),this.buildEventsAndEntities(),this.buildEdges(),this.buildRipples(),this.buildSelectedTrace(),this.applyTheme(this.theme)}setHoverTarget(t){this.hoverTarget=t}buildStarfield(){let t=this.lengthScale,e=Math.max(1,t*.72),n=t>5?520:320,s=new Float32Array(n*3);for(let a=0;a<n;a++){let l=Ki(`starA:${a}`)*Math.PI*2,c=(Ki(`starB:${a}`)-.5)*Math.PI,u=(13+Ki(`starR:${a}`)*26)*e;s[a*3]=Math.cos(c)*Math.cos(l)*u,s[a*3+1]=Math.sin(c)*u*.75,s[a*3+2]=Math.cos(c)*Math.sin(l)*u}let r=this.track(new ye);r.setAttribute("position",new re(s,3)),this.starMaterial=this.track(new ys({size:Math.min(.42,.065*Math.pow(t,.45)),transparent:!0,opacity:.42,depthWrite:!1,color:new yt("#93c5fd")}));let o=new lr(r,this.starMaterial);o.frustumCulled=!1,this.root.add(o)}buildConduitsAndRibs(){let t=this.isMultiWorldScene(),e=[],n=[],s=[],r=this.lengthScale,o=Math.sqrt(r),a=Math.min(320,Math.max(72,Math.round(72*o))),l=Math.min(220,Math.max(48,Math.round(48*o))),c=Math.min(64,Math.max(15,Math.round(15*o))),u=Math.min(260,Math.max(60,Math.round(60*o)));if(this.conduitMeshes.clear(),this.conduitMats.clear(),this.conduitEntries=[],this.auxTubeMetas=[],this.auxRibMetas=[],this.transitCorridorMetas=[],this.trialStubMetas=[],this.saveAnchorMetas=[],this.fogSegmentConduitMap.clear(),this.model.fogSegments?.length)for(let m of this.model.fogSegments)this.fogSegmentConduitMap.set(m.id,m);let h=(m,v,g,p,y,M,_,A,b)=>{e.push(m,v,g,p,y,M),n.push(b.r,b.g,b.b,b.r,b.g,b.b),s.push(_,A)},d=this.model.fogSegments||[],f=this.theme==="daylight"?Gr:Vr;for(let m of this.model.conduits){if(Zi(m.kind))continue;let v=m.spinePoints.map(H=>new F(H.x,H.y,H.z));if(v.length<2)continue;let g=m.spinePoints[0].u,p=m.spinePoints[m.spinePoints.length-1].u,y=Math.max(.02,p-g),M=Math.max(.25,Math.min(1,y)),_=Math.max(24,Math.round(a*M)),A=Math.max(18,Math.round(l*M)),b=Math.max(4,Math.round(c*M)),x=Math.max(20,Math.round(u*M)),S=new Pn(v),E=m.spinePoints.reduce((H,J)=>H+J.radius,0)/m.spinePoints.length,R=this.track(new li(S,_,E,28,!1)),C=R.getAttribute("position"),P=R.getAttribute("uv");for(let H=0;H<C.count;H++){let J=Math.max(0,Math.min(1,P.getX(H))),rt=g+J*y;S.getPointAt(J,at);let Y=_n(rt,m)/Math.max(.1,E),Z=C.getX(H)-at.x,lt=C.getY(H)-at.y,q=C.getZ(H)-at.z;C.setXYZ(H,at.x+Z*Y,at.y+lt*Y,at.z+q*Y)}C.needsUpdate=!0,R.computeVertexNormals();let G=[];for(let H of d){if(G.length>=yd)break;if(H.totalEvents>0&&H.revealedCount>=H.totalEvents||!(H.conduitId===m.id||!H.conduitId&&m.id==="main"||!!H.worldKey&&m.worldKey===H.worldKey&&H.toU>=g&&H.fromU<=p))continue;let rt=Math.max(g,Math.min(H.fromU,H.toU)),k=Math.min(p,Math.max(H.fromU,H.toU));k-rt>.002&&G.push({fromU:rt,toU:k})}let L=Array.from({length:yd},(H,J)=>J<G.length?new Yt(G[J].fromU,G[J].toU):new Yt(-1,-1)),N=wd(m.colorHex,this.theme,!t),I=this.track(new ln({vertexShader:jx,fragmentShader:tv,transparent:!0,depthWrite:!1,side:cn,uniforms:{uBaseColor:{value:N.base.clone()},uRimColor:{value:N.rim.clone()},uBaseAlpha:{value:t?.042:.045},uRimAlpha:{value:t?.24:.25},uSliceU:{value:.5},uTime:{value:0},uOpacityScale:{value:1},uStartU:{value:g},uEndU:{value:p},uClipMinU:{value:-1},uClipMaxU:{value:2},uDimBeforeU:{value:-1},uDimAfterU:{value:2},uDimFactor:{value:1},uSliceGlowScale:{value:1},uFogRanges:{value:L},uFogCount:{value:G.length},uFogColor:{value:f.clone()},uFogBlind:{value:0}}})),O=new Ye(R,I);O.renderOrder=1,this.root.add(O),this.conduitMeshes.set(m.id,O),this.conduitMats.set(m.id,I),this.conduitVisMap.set(m.id,1),this.conduitClipMinMap.set(m.id,-1),this.conduitClipMaxMap.set(m.id,2),this.conduitDimBeforeMap.set(m.id,-1),this.conduitDimAfterMap.set(m.id,2),this.conduitDimFactorMap.set(m.id,1);let W=e.length/3;for(let H=0;H<8;H++){let J=H/8*Math.PI*2;for(let rt=0;rt<A;rt++){let k=g+rt/A*y,Y=g+(rt+1)/A*y,Z=Qe(k,J,1.004,m),lt=Qe(Y,J,1.004,m);h(Z.x,Z.y,Z.z,lt.x,lt.y,lt.z,k,Y,N.rib)}}let B=36;for(let H=0;H<b;H++){let J=b<=1?g:g+H/(b-1)*y;for(let rt=0;rt<B;rt++){let k=rt/B*Math.PI*2,Y=(rt+1)/B*Math.PI*2,Z=Qe(J,k,1.008,m),lt=Qe(J,Y,1.008,m);h(Z.x,Z.y,Z.z,lt.x,lt.y,lt.z,J,J,N.rib)}}for(let H=0;H<x;H++){let J=g+H/x*y,rt=g+(H+1)/x*y,k=xe(J,m),Y=xe(rt,m);h(k.x,k.y,k.z,Y.x,Y.y,Y.z,J,rt,N.rib)}let z=e.length/3-W;this.conduitEntries.push({conduit:m,mesh:O,mat:I,uStart:g,uEnd:p,ribVertStart:W,ribVertCount:z,chevronStart:0,chevronCount:0,rimColor:N.rim,ribColor:N.rib,chevronColor:N.chevron,fogRanges:G})}if(this.hasTemporalVisuals&&this.buildTemporalAuxTubesAndRibs(e,n,s),e.length){this.ribBasePos=new Float32Array(e),this.ribVertU=new Float32Array(s);let m=this.track(new ye);this.ribPosAttr=new re(new Float32Array(e),3),(t||this.hasTemporalVisuals)&&this.ribPosAttr.setUsage(Ee),m.setAttribute("position",this.ribPosAttr),this.ribColAttr=new re(new Float32Array(n),3),(t||this.hasTemporalVisuals)&&this.ribColAttr.setUsage(Ee),m.setAttribute("color",this.ribColAttr),this.ribMaterial=this.track(new an({color:16777215,vertexColors:!0,transparent:!0,opacity:.16,depthWrite:!1})),this.ribLines=new Sn(m,this.ribMaterial),this.ribLines.frustumCulled=!1,this.ribLines.renderOrder=2,this.root.add(this.ribLines)}}buildTemporalAuxTubesAndRibs(t,e,n){let s=[],r=[],o=[],a=[],l=[],c=[],u=[],h=[],d=[],f=(M,_,A,b,x,S,E)=>{let R=M.getAttribute("position"),C=M.getAttribute("normal"),P=M.getAttribute("uv"),G=M.getIndex(),L=s.length/3,N=x-b;for(let I=0;I<R.count;I++){let O=R.getX(I),W=R.getY(I),B=R.getZ(I),z=Math.max(0,Math.min(1,P.getX(I))),H=P.getY(I),J=b+z*N;if(s.push(O,W,B),r.push(C.getX(I),C.getY(I),C.getZ(I)),o.push(z,H),a.push(A.r,A.g,A.b),l.push(_),c.push(J),S&&E){let[rt,k,Y]=E(O,W,B,z,J);u.push(rt,k,Y)}else u.push(0,0,0);h.push(S?1:0)}if(G)for(let I=0;I<G.count;I++)d.push(G.getX(I)+L);else for(let I=0;I<R.count;I++)d.push(L+I)},m=(M,_,A,b,x,S,E,R,C,P,G=0,L=0,N=0,I=0,O=0,W=0)=>{t.push(M,_,A,b,x,S),e.push(C.r,C.g,C.b,C.r,C.g,C.b),n.push(E,R),P&&P.push(G,L,N,I,O,W)},v=()=>Math.min($i-1,this.auxTubeMetas.length);for(let M of this.model.conduits){if(M.kind!=="ghost"||M.spinePoints.length<2)continue;if(this.auxTubeMetas.length>=$i)break;let _=M.spinePoints.map(k=>new F(k.x,k.y,k.z)),A=M.spinePoints[0].u,b=M.spinePoints[M.spinePoints.length-1].u,x=Math.max(.015,b-A),S=M.subKind==="excursion",E=kn(M.colorHex,S?"#22d3ee":"#c4b5fd"),R=v(),C=Math.max(20,Math.min(72,Math.round(44*Math.max(.35,x)))),P=new Pn(_),G=Math.max(.24,M.spinePoints.reduce((k,Y)=>k+Y.radius,0)/M.spinePoints.length),L=new li(P,C,G,18,!1),N=L.getAttribute("position"),I=L.getAttribute("uv");for(let k=0;k<N.count;k++){let Y=Math.max(0,Math.min(1,I.getX(k))),Z=A+Y*x;P.getPointAt(Y,at);let q=Math.max(.24,_n(Z,M))/Math.max(.1,G);N.setXYZ(k,at.x+(N.getX(k)-at.x)*q,at.y+(N.getY(k)-at.y)*q,at.z+(N.getZ(k)-at.z)*q)}N.needsUpdate=!0,L.computeVertexNormals(),f(L,R,E,A,b,!1),L.dispose();let O=t.length/3,W=Math.max(12,Math.round(28*Math.max(.35,x)));for(let k=0;k<4;k++){let Y=k/4*Math.PI*2;for(let Z=0;Z<W;Z++){let lt=A+Z/W*x,q=A+(Z+1)/W*x,K=Qe(lt,Y,1.01,M),tt=Qe(q,Y,1.01,M);m(K.x,K.y,K.z,tt.x,tt.y,tt.z,lt,q,E)}}let B=Math.max(4,Math.round(9*Math.max(.35,x))),z=20;for(let k=0;k<B;k++){let Y=B<=1?A:A+k/(B-1)*x;for(let Z=0;Z<z;Z++){let lt=Z/z*Math.PI*2,q=(Z+1)/z*Math.PI*2,K=Qe(Y,lt,1.012,M),tt=Qe(Y,q,1.012,M);m(K.x,K.y,K.z,tt.x,tt.y,tt.z,Y,Y,E)}}let H=t.length/3-O;H>0&&this.auxRibMetas.push({slot:R,vertStart:O,vertCount:H,isTrial:!1,color:E.clone()});let J=[],rt=10;for(let k=1;k<rt;k++){let Y=A+k/rt*x,Z=xe(Y,M);J.push({u:Y,x:Z.x,y:Z.y,z:Z.z,dx:0,dy:0,dz:0})}this.auxTubeMetas.push({slot:R,category:S?"excursion":"rewind_ghost",id:M.id,conduitId:M.id,parentConduitId:M.forkFrom?.conduitId??M.mergeTo?.conduitId??"main",worldKey:M.parentWorldKey??M.worldKey,label:M.label||(S?"\u8FC7\u5F80\u6E38\u5386\u652F\u7BA1":"\u65E7\u7EBF\u6B8B\u5F71\u7BA1"),startU:A,endU:b,defaultDash:S?.25:1,baseColor:E,isTrial:!1,pickSamples:J})}let g=this.model.transitCorridors||[];for(let M=0;M<g.length;M++){let _=g[M],A=this.conduitById(_.fromConduitId),b=this.conduitById(_.toConduitId);if(!A||!b)continue;let x=Fe(_.fromU,A),S=Fe(_.toU,b),E=xe(x,A),R=xe(S,b),C=new F(E.x,E.y,E.z),P=new F(R.x,R.y,R.z),G=(x+S)*.5,L=rn(Bn(G,A),A),N=new F(L.b.x,L.b.y,L.b.z);N.y<0&&N.negate(),N.lengthSq()<1e-4&&N.set(0,1,0),N.normalize();let I=new F(L.n.x,L.n.y,L.n.z);if(I.lengthSq()<1e-4&&I.set(1,0,0),I.normalize(),_.kind==="rewind"&&!Zi(b.kind)){let Y=_n(S,b)*.92;P.addScaledVector(N,Y)}let O=Math.max(_n(x,A),_n(S,b),fi),W=C.distanceTo(P),B=Math.max(O*1.95,Math.min(O*3.35,W*.34))+M%3*.38,z=M===0?0:(M%2===1?1:-1)*Math.ceil(M/2)*.42,H=_.kind==="future_jump"?"#fbbf24":_.kind==="excursion"?"#22d3ee":"#c084fc",J=kn(_.colorHex,H),rt=(_.travelerColors&&_.travelerColors.length>0?_.travelerColors:[_.colorHex||H]).slice(0,8).map(Y=>kn(Y,H)),k={corridor:_,parentConduitId:A.id,p0:C,p1:P,upVec:N,sideVec:I,archHeight:B,sideOffset:z,color:J,auxSlot:-1,arcVertStart:-1,arcVertCount:0,orbStart:-1,orbCount:0,travelerColors:rt};if(_.isTeam&&this.auxTubeMetas.length<$i){let Y=v();k.auxSlot=Y;let Z=[],lt=20;for(let xt=0;xt<=lt;xt++)Z.push(dn(k,xt/lt,new F));let q=new Pn(Z),K=.4,tt=new li(q,32,K,14,!1);f(tt,Y,J,0,1,!1),tt.dispose();let et=t.length/3,ct=7,it=16,mt=new F,gt=new F,st=new F;for(let xt=1;xt<=ct;xt++){let wt=xt/(ct+1);dn(k,wt,at),dn(k,Math.max(0,wt-.01),de),dn(k,Math.min(1,wt+.01),Li),mt.subVectors(Li,de),mt.lengthSq()<1e-6?mt.set(1,0,0):mt.normalize(),gt.crossVectors(mt,mi),gt.lengthSq()<1e-4&&gt.crossVectors(mt,I),gt.normalize(),st.crossVectors(gt,mt).normalize();for(let Ot=0;Ot<it;Ot++){let Bt=Ot/it*Math.PI*2,Vt=(Ot+1)/it*Math.PI*2,Tt=Math.cos(Bt)*K*1.02,D=Math.sin(Bt)*K*1.02,jt=Math.cos(Vt)*K*1.02,Gt=Math.sin(Vt)*K*1.02;m(at.x+gt.x*Tt+st.x*D,at.y+gt.y*Tt+st.y*D,at.z+gt.z*Tt+st.z*D,at.x+gt.x*jt+st.x*Gt,at.y+gt.y*jt+st.y*Gt,at.z+gt.z*jt+st.z*Gt,wt,wt,J)}}let vt=t.length/3-et;vt>0&&this.auxRibMetas.push({slot:Y,vertStart:et,vertCount:vt,isTrial:!1,color:J.clone()}),this.auxTubeMetas.push({slot:Y,category:"team_corridor",id:_.id,parentConduitId:A.id,worldKey:_.worldKey,label:_.label||"\u56E2\u961F\u8DC3\u8FC1\u5149\u5ECA",startU:Math.min(x,S),endU:Math.max(x,S),defaultDash:0,baseColor:J,isTrial:!1,pickSamples:[]})}this.transitCorridorMetas.push(k)}let p=this.model.trialStubs||[],y=new Set;for(let M=0;M<p.length&&!(this.auxTubeMetas.length>=$i);M++){let _=p[M],A=this.conduitById(_.parentConduitId);if(!A)continue;let b=this.conduitByIdExact(_.conduitId);b&&y.add(b.id);let x=Fe(_.anchorU,A),S=Fe(_.endU,A),E=S>x+.012?S:Math.min(A.spinePoints[A.spinePoints.length-1]?.u??1,x+.04),R=Math.max(.015,E-x),C=kn(_.colorHex,Ad[M%Ad.length]),P=Math.min(.38,Math.max(.32,.32+Math.min(.06,M*.014))),G=v(),L=[],N=[];if(b&&b.spinePoints.length>=2)for(let wt of b.spinePoints)L.push(new F(wt.x,wt.y,wt.z)),N.push(wt.u);else{let Ot=2.05+M*.72,Bt=(M%2===0?1:-1)*(.45+Math.floor(M/2)*.25);for(let Vt=0;Vt<=14;Vt++){let Tt=Vt/14,D=x+Tt*R,jt=xe(D,A),Gt=rn(Bn(D,A),A),Qt=Math.sin(Math.min(1,Tt*1.25)*Math.PI*.5),Mt=Gt.b.y>=0?1:-1;L.push(new F(jt.x+(Gt.n.x*Bt-Gt.b.x*Mt*Ot)*Qt,jt.y+(Gt.n.y*Bt-Gt.b.y*Mt*Ot)*Qt,jt.z+(Gt.n.z*Bt-Gt.b.z*Mt*Ot)*Qt)),N.push(D)}}if(L.length<2||L[0].distanceToSquared(L[L.length-1])<1e-6){let wt=L[L.length-1]??new F;L.push(wt.clone().add(new F(.4,-1.2,.2)))}let I=new Pn(L),O=N[0]??x,W=N[N.length-1]??E,B=new li(I,22,P,14,!1);f(B,G,C,O,W,!0,(wt,Ot,Bt,Vt,Tt)=>{I.getPointAt(Vt,at);let D=xe(Fe(Tt,A),A),jt=wt-at.x,Gt=Ot-at.y,Qt=Bt-at.z,Mt=D.x+jt*.3,Me=D.y+Gt*.3,kt=D.z+Qt*.3;return[wt-Mt,Ot-Me,Bt-kt]}),B.dispose();let z=t.length/3,H=[],J=new F,rt=new F,k=new F,Y=(wt,Ot)=>{I.getPointAt(wt,Ot),I.getPointAt(Math.max(0,wt-.02),de),I.getPointAt(Math.min(1,wt+.02),Li),J.subVectors(Li,de),J.lengthSq()<1e-6?J.set(1,0,0):J.normalize(),rt.crossVectors(J,mi),rt.lengthSq()<1e-4?rt.set(1,0,0):rt.normalize(),k.crossVectors(rt,J).normalize()},Z=4,lt=14;for(let wt=1;wt<=Z;wt++){let Ot=wt/Z,Bt=O+Ot*(W-O),Vt=xe(Fe(Bt,A),A);Y(Ot,at);for(let Tt=0;Tt<lt;Tt++){let D=Tt/lt*Math.PI*2,jt=(Tt+1)/lt*Math.PI*2,Gt=(rt.x*Math.cos(D)+k.x*Math.sin(D))*P*1.02,Qt=(rt.y*Math.cos(D)+k.y*Math.sin(D))*P*1.02,Mt=(rt.z*Math.cos(D)+k.z*Math.sin(D))*P*1.02,Me=(rt.x*Math.cos(jt)+k.x*Math.sin(jt))*P*1.02,kt=(rt.y*Math.cos(jt)+k.y*Math.sin(jt))*P*1.02,Zt=(rt.z*Math.cos(jt)+k.z*Math.sin(jt))*P*1.02,U=at.x+Gt,w=at.y+Qt,$=at.z+Mt,_t=at.x+Me,ft=at.y+kt,At=at.z+Zt;m(U,w,$,_t,ft,At,Bt,Bt,C,H,U-(Vt.x+Gt*.3),w-(Vt.y+Qt*.3),$-(Vt.z+Mt*.3),_t-(Vt.x+Me*.3),ft-(Vt.y+kt*.3),At-(Vt.z+Zt*.3))}}let q=t.length/3-z;q>0&&this.auxRibMetas.push({slot:G,vertStart:z,vertCount:q,isTrial:!0,color:C.clone(),collapseDeltas:new Float32Array(H)});let K=xe(x,A),tt=new F(K.x,K.y,K.z),et=I.getPointAt(1,new F),ct=xe(Fe(W,A),A),it=new F(ct.x,ct.y,ct.z);Y(1,at),Ut.makeBasis(rt,k,J);let mt=new Ue().setFromRotationMatrix(Ut),gt=new F().subVectors(et,it);if(gt.lengthSq()<1e-4){let wt=rn(Bn(W,A),A);gt.set(-wt.b.x,-wt.b.y,-wt.b.z)}gt.lengthSq()<1e-4&&gt.set(0,-1,0),gt.normalize();let st=new F().subVectors(tt,et),vt=new F().crossVectors(st,gt);vt.lengthSq()<1e-4?vt.set(0,0,1):vt.normalize();let xt=[];for(let wt=1;wt<=5;wt++){let Ot=wt/6,Bt=O+Ot*(W-O),Vt=I.getPointAt(Ot,new F),Tt=xe(Fe(Bt,A),A);xt.push({u:Bt,x:Vt.x,y:Vt.y,z:Vt.z,dx:Vt.x-Tt.x,dy:Vt.y-Tt.y,dz:Vt.z-Tt.z})}this.auxTubeMetas.push({slot:G,category:"trial_stub",id:_.id,conduitId:_.conduitId,parentConduitId:A.id,worldKey:_.worldKey,label:_.label||`\u7B2C ${_.attemptNo} \u5468\u76EE`,startU:O,endU:W,defaultDash:.9,baseColor:C,isTrial:!0,trialStub:_,pickSamples:xt}),this.trialStubMetas.push({stub:_,idx:M,parentConduitId:A.id,auxSlot:G,color:C,anchorPos:tt,tipExpandedPos:et,tipParentPos:it,tipQuat:mt,dropVec:gt,sideVec:vt,dropHeight:1.05+Math.min(1.6,M*.24),sideBow:(M%2===0?1:-1)*.34,snapVertStart:-1,snapVertCount:0,orbStart:-1,orbCount:0,markerIdx:-1})}for(let M of this.model.conduits){if(M.kind!=="trial"||y.has(M.id)||M.spinePoints.length<2)continue;if(this.auxTubeMetas.length>=$i)break;let _=M.spinePoints.map(C=>new F(C.x,C.y,C.z)),A=M.spinePoints[0].u,b=M.spinePoints[M.spinePoints.length-1].u,x=kn(M.colorHex,"#fb7185"),S=v(),E=new Pn(_),R=new li(E,20,.34,14,!1);f(R,S,x,A,b,!1),R.dispose(),this.auxTubeMetas.push({slot:S,category:"trial_stub",id:M.id,conduitId:M.id,parentConduitId:M.forkFrom?.conduitId??"main",worldKey:M.parentWorldKey??M.worldKey,label:M.label||"\u8BD5\u9519\u77ED\u7BA1",startU:A,endU:b,defaultDash:.9,baseColor:x,isTrial:!1,pickSamples:[]})}if(s.length>0){let M=this.track(new ye);M.setAttribute("position",new re(new Float32Array(s),3)),M.setAttribute("normal",new re(new Float32Array(r),3)),M.setAttribute("uv",new re(new Float32Array(o),2)),M.setAttribute("aColor",new re(new Float32Array(a),3)),M.setAttribute("aSlot",new re(new Float32Array(l),1)),M.setAttribute("aWorldU",new re(new Float32Array(c),1)),M.setAttribute("aCollapseDelta",new re(new Float32Array(u),3)),M.setAttribute("aIsTrial",new re(new Float32Array(h),1)),M.setIndex(d),this.auxSlotAlphas.fill(0),this.auxSlotDashes.fill(0);let _=this.theme==="daylight";this.temporalAuxTubeMat=this.track(new ln({vertexShader:ev,fragmentShader:nv,transparent:!0,depthWrite:!1,side:cn,uniforms:{uSlotAlpha:{value:this.auxSlotAlphas},uSlotDash:{value:this.auxSlotDashes},uLoopExpand:{value:this.loopExpandCurrent},uTime:{value:0},uBaseAlpha:{value:_?.11:.08},uRimAlpha:{value:_?.48:.44}}})),this.temporalAuxTubeMesh=new Ye(M,this.temporalAuxTubeMat),this.temporalAuxTubeMesh.frustumCulled=!1,this.temporalAuxTubeMesh.renderOrder=2,this.root.add(this.temporalAuxTubeMesh)}}buildFlowChevrons(){let t=Math.min(72,Math.max(14,Math.round(14*Math.sqrt(this.lengthScale)))),e=0;for(let o=0;o<this.conduitEntries.length;o++){let a=this.conduitEntries[o],l=Math.max(.1,a.uEnd-a.uStart),c=o===0?t:Math.max(5,Math.round(t*.55*Math.min(1,l)));a.chevronStart=e,a.chevronCount=c,e+=c}this.totalChevronCount=Math.max(1,e);let n=new Float32Array(this.totalChevronCount*4*3),s=new Float32Array(this.totalChevronCount*4*3);this.chevronGeo=this.track(new ye),this.chevronPosAttr=new re(n,3),this.chevronPosAttr.setUsage(Ee),this.chevronGeo.setAttribute("position",this.chevronPosAttr),this.chevronColAttr=new re(s,3),this.chevronColAttr.setUsage(Ee),this.chevronGeo.setAttribute("color",this.chevronColAttr),this.chevronMat=this.track(new an({color:16777215,vertexColors:!0,transparent:!0,opacity:.44,depthWrite:!1}));let r=new Sn(this.chevronGeo,this.chevronMat);r.frustumCulled=!1,r.renderOrder=3,this.root.add(r),this.updateFlow(0)}buildPortalsAndLinks(){let t=this.model.portalLinks||[];if(this.portalRingMetas=[],this.portalLineMetas=[],!t.length)return;let e=[],n=[],s=(o,a,l,c,u,h)=>{let d=Fe(o.atU,a),f=xe(d,a),m=rn(Bn(d,a),a),v=_n(d,a)*c;Pe.set(m.n.x,m.n.y,m.n.z),je.set(m.b.x,m.b.y,m.b.z),ke.set(m.t.x,m.t.y,m.t.z),Ut.makeBasis(Pe,je,ke);let g=new Ue().setFromRotationMatrix(Ut);this.portalRingMetas.push({linkId:o.id,kind:o.kind,conduitId:a.id,otherConduitId:l,u:d,x:f.x,y:f.y,z:f.z,quat:g,radius:v,thicknessScale:u,baseColor:h})},r=(o,a,l,c,u)=>{let h=1-c,d=h*h,f=2*h*c,m=c*c;return u.set(o.x*d+a.x*f+l.x*m,o.y*d+a.y*f+l.y*m,o.z*d+a.z*f+l.z*m)};for(let o of t){let a=this.conduitByIdExact(o.fromConduitId),l=this.conduitByIdExact(o.toConduitId),c=kn(o.colorHex,"#38bdf8");if(o.kind==="full_merge"){let u=l??this.primaryConduit();if(u){let h=c.clone().lerp(Dx,.48);s(o,u,o.fromConduitId,1.12,1.85,h)}continue}if(o.kind==="split"){let u=a??this.primaryConduit();if(u){let h=c.clone().lerp(xd,.28);s(o,u,o.toConduitId,1.09,1.55,h)}continue}if(o.kind==="bridge_portal"&&(a&&s(o,a,o.toConduitId,1.07,1.35,c.clone()),l&&l.id!==a?.id&&s(o,l,o.fromConduitId,1.07,1.35,c.clone())),(o.kind==="bridge_portal"||o.kind==="high_tier_leak")&&a&&l&&a.id!==l.id){let u=Fe(o.atU,a),h=Fe(o.atU,l),d=xe(u,a),f=xe(h,l),m=new F(d.x,d.y,d.z),v=new F(f.x,f.y,f.z);Ie.subVectors(v,m);let g=Ie.length();if(g<.05)continue;if(Ie.multiplyScalar(1/g),ve.copy(mi).addScaledVector(Ie,-mi.dot(Ie)),ve.lengthSq()<1e-4){let x=rn(Bn(u,a),a);ve.set(x.b.x,x.b.y,x.b.z),ve.addScaledVector(Ie,-ve.dot(Ie))}ve.lengthSq()<1e-4&&ve.set(0,0,1),ve.normalize(),Ui.crossVectors(Ie,ve).normalize();let p=new F().addVectors(m,v).multiplyScalar(.5),y=e.length/3,M=kn(a.colorHex,"#38bdf8"),_=kn(l.colorHex,"#38bdf8"),A=c.clone().lerp(pi,.36);if(o.kind==="bridge_portal"){let x=1.8*fi,S=p.clone().addScaledVector(ve,x),E=28,R=[{side:.085,lift:.05,brightness:1},{side:-.085,lift:-.03,brightness:.78}];for(let C of R)for(let P=0;P<E;P++){let G=P/E,L=(P+1)/E;r(m,S,v,G,at),r(m,S,v,L,de);let N=Math.sin(G*Math.PI),I=Math.sin(L*Math.PI);at.addScaledVector(Ui,C.side*(.45+.55*N)).addScaledVector(ve,C.lift*N),de.addScaledVector(Ui,C.side*(.45+.55*I)).addScaledVector(ve,C.lift*I),e.push(at.x,at.y,at.z,de.x,de.y,de.z),pt.copy(M).lerp(_,G).lerp(A,N*.72).multiplyScalar(C.brightness),fe.copy(M).lerp(_,L).lerp(A,I*.72).multiplyScalar(C.brightness),n.push(pt.r,pt.g,pt.b,fe.r,fe.g,fe.b)}}else{let x=.72*fi,S=p.clone().addScaledVector(ve,x),E=16,R=c.clone().lerp(xd,.25).multiplyScalar(.84);for(let C=0;C<E;C++){let P=(C+.12)/E,G=(C+.64)/E;r(m,S,v,P,at),r(m,S,v,G,de),e.push(at.x,at.y,at.z,de.x,de.y,de.z),n.push(R.r,R.g,R.b,R.r,R.g,R.b)}}let b=e.length/3-y;b>0&&this.portalLineMetas.push({linkId:o.id,kind:o.kind,fromConduitId:a.id,toConduitId:l.id,atU:o.atU,vertStart:y,vertCount:b})}}if(this.saveAnchorRingsInPortalMesh=!1,this.portalRingMetas.length>0&&this.model.saveAnchors?.length){let o=this.theme==="daylight"?ll:al;for(let a of this.model.saveAnchors){let l=this.conduitById(a.conduitId);if(!l)continue;let c=Fe(a.u,l),u=xe(c,l),h=rn(Bn(c,l),l),d=_n(c,l)*1.1;Pe.set(h.n.x,h.n.y,h.n.z),je.set(h.b.x,h.b.y,h.b.z),ke.set(h.t.x,h.t.y,h.t.z),Ut.makeBasis(Pe,je,ke);let f=new Ue().setFromRotationMatrix(Ut);this.portalRingMetas.push({linkId:`save_anchor:${a.id}`,kind:"save_anchor",conduitId:l.id,otherConduitId:l.id,u:c,x:u.x,y:u.y,z:u.z,quat:f,radius:d,thicknessScale:1.55,baseColor:o.clone().lerp(cl,.35)})}this.saveAnchorRingsInPortalMesh=!0}if(this.portalRingMetas.length>0){let o=this.track(new Gi(1,.044,12,48));this.portalRingMat=this.track(new Ln({color:16777215,roughness:.2,metalness:.34,emissive:new yt("#334155"),emissiveIntensity:.56,transparent:!0,opacity:.9,depthWrite:!1})),this.portalRingMesh=new xn(o,this.portalRingMat,this.portalRingMetas.length),this.portalRingMesh.instanceMatrix.setUsage(Ee),this.portalRingMesh.frustumCulled=!1,this.portalRingMesh.renderOrder=5,this.root.add(this.portalRingMesh)}if(e.length>0){this.portalLineBasePos=new Float32Array(e),this.portalLineBaseCol=new Float32Array(n);let o=this.track(new ye);this.portalLinePosAttr=new re(new Float32Array(e),3),this.portalLinePosAttr.setUsage(Ee),o.setAttribute("position",this.portalLinePosAttr),this.portalLineColAttr=new re(new Float32Array(n),3),this.portalLineColAttr.setUsage(Ee),o.setAttribute("color",this.portalLineColAttr),this.portalLineMat=this.track(new an({color:16777215,vertexColors:!0,transparent:!0,opacity:.86,depthWrite:!1})),this.portalLines=new Sn(o,this.portalLineMat),this.portalLines.frustumCulled=!1,this.portalLines.renderOrder=5,this.root.add(this.portalLines)}}buildTemporalArcsOrbsMarkers(){if(!this.hasTemporalVisuals)return;let t=this.theme==="daylight",e=[],n=[],s=this.model.saveAnchors||[],r=0;for(let l of this.trialStubMetas)l.markerIdx=r++;for(let l of s){let c=this.conduitById(l.conduitId);if(!c)continue;let u=Fe(l.u,c),h=xe(u,c),d=rn(Bn(u,c),c),f=_n(u,c);Pe.set(d.n.x,d.n.y,d.n.z),je.set(d.b.x,d.b.y,d.b.z),ke.set(d.t.x,d.t.y,d.t.z),Ut.makeBasis(Pe,je,ke);let m=new Ue().setFromRotationMatrix(Ut),v=r;r+=2;let g=-1,p=0;if(!this.saveAnchorRingsInPortalMesh){g=e.length/3;let y=(t?ll:al).clone().lerp(cl,.28);for(let M of[1.07,1.12])for(let _=0;_<Hc;_++){let A=_/Hc*Math.PI*2,b=(_+1)/Hc*Math.PI*2,x=Qe(u,A,M,c),S=Qe(u,b,M,c);e.push(x.x,x.y,x.z,S.x,S.y,S.z),n.push(y.r,y.g,y.b,y.r,y.g,y.b)}p=e.length/3-g}this.saveAnchorMetas.push({anchor:l,parentConduitId:c.id,pos:new F(h.x,h.y,h.z),quat:m,tubeRadius:f,markerStartIdx:v,ringVertStart:g,ringVertCount:p})}let o=(l,c,u)=>{let h=new F,d=new F;for(let f of Gc){if(dn(l,f,at),dn(l,Math.max(0,f-.015),de),dn(l,Math.min(1,f+.015),Li),h.subVectors(Li,de),h.lengthSq()<1e-6)continue;h.normalize(),d.crossVectors(h,l.upVec),d.lengthSq()<1e-4&&d.crossVectors(h,l.sideVec),d.normalize();let m=at.x+h.x*(c*.55),v=at.y+h.y*(c*.55),g=at.z+h.z*(c*.55),p=at.x-h.x*(c*.75),y=at.y-h.y*(c*.75),M=at.z-h.z*(c*.75);for(let _ of[d,l.upVec])for(let A of[-1,1]){let b=p+_.x*u*A,x=y+_.y*u*A,S=M+_.z*u*A;e.push(m,v,g,b,x,S),n.push(l.color.r,l.color.g,l.color.b,l.color.r,l.color.g,l.color.b)}}};for(let l of this.transitCorridorMetas){if(l.arcVertStart=e.length/3,l.corridor.isTeam)o(l,.56,.34);else{let c=[[0,0],[.044,.022],[-.044,-.022]];for(let u=0;u<Md;u++){let[h,d]=c[u];for(let f=0;f<Hr;f++){let m=(f+.04)/Hr,v=(f+.82)/Hr;dn(l,m,at),dn(l,v,de),at.addScaledVector(l.upVec,h).addScaledVector(l.sideVec,d),de.addScaledVector(l.upVec,h).addScaledVector(l.sideVec,d),e.push(at.x,at.y,at.z,de.x,de.y,de.z),n.push(l.color.r,l.color.g,l.color.b,l.color.r,l.color.g,l.color.b)}}o(l,.44,.25)}l.arcVertCount=e.length/3-l.arcVertStart}for(let l of this.trialStubMetas){l.snapVertStart=e.length/3;for(let c=0;c<Ns;c++){let u=(c+.1)/Ns,h=(c+.62)/Ns;Xr(l,u,this.loopExpandCurrent,at),Xr(l,h,this.loopExpandCurrent,de),e.push(at.x,at.y,at.z,de.x,de.y,de.z),n.push(l.color.r,l.color.g,l.color.b,l.color.r,l.color.g,l.color.b)}l.snapVertCount=e.length/3-l.snapVertStart}if(e.length>0){this.temporalArcBasePos=new Float32Array(e);let l=this.track(new ye);this.temporalArcPosAttr=new re(new Float32Array(e),3),this.temporalArcPosAttr.setUsage(Ee),l.setAttribute("position",this.temporalArcPosAttr),this.temporalArcColAttr=new re(new Float32Array(n),3),this.temporalArcColAttr.setUsage(Ee),l.setAttribute("color",this.temporalArcColAttr),this.temporalArcMat=this.track(new an({color:16777215,vertexColors:!0,transparent:!0,opacity:t?.98:.96,depthWrite:!1})),this.temporalArcLines=new Sn(l,this.temporalArcMat),this.temporalArcLines.frustumCulled=!1,this.temporalArcLines.renderOrder=6,this.root.add(this.temporalArcLines)}let a=0;for(let l of this.transitCorridorMetas)l.orbStart=a,l.orbCount=l.corridor.isTeam?l.travelerColors.length:5,a+=l.orbCount;for(let l of this.trialStubMetas)l.orbStart=a,l.orbCount=2,a+=l.orbCount;if(this.temporalOrbCount=a,this.temporalOrbBaseIdx=0,this.temporalOrbScaleMul=1,a>0&&this.model.events.length===0){let l=this.track(new Vi(.088,12,10));this.temporalOrbMat=this.track(new Ln({color:16777215,roughness:.18,metalness:.08,emissive:new yt("#334155"),emissiveIntensity:t?.24:.62})),this.temporalOrbMesh=new xn(l,this.temporalOrbMat,a),this.temporalOrbMesh.instanceMatrix.setUsage(Ee),this.temporalOrbMesh.frustumCulled=!1,this.temporalOrbMesh.renderOrder=8,at.set(0,0,0),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),pt.setRGB(1,1,1);for(let c=0;c<a;c++)this.temporalOrbMesh.setMatrixAt(c,Ut),this.temporalOrbMesh.setColorAt(c,pt);this.temporalOrbMesh.instanceMatrix.needsUpdate=!0,this.temporalOrbMesh.instanceColor&&(this.temporalOrbMesh.instanceColor.needsUpdate=!0),this.root.add(this.temporalOrbMesh)}if(r>0){let l=this.track(ov(.24,.046,.046));this.temporalMarkerMat=this.track(new Ln({color:16777215,roughness:.22,metalness:.24,flatShading:!0,emissive:new yt("#334155"),emissiveIntensity:t?.2:.52})),this.temporalMarkerMesh=new xn(l,this.temporalMarkerMat,r),this.temporalMarkerMesh.instanceMatrix.setUsage(Ee),this.temporalMarkerMesh.frustumCulled=!1,this.temporalMarkerMesh.renderOrder=8,at.set(0,0,0),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),pt.setRGB(1,1,1);for(let c=0;c<r;c++)this.temporalMarkerMesh.setMatrixAt(c,Ut),this.temporalMarkerMesh.setColorAt(c,pt);this.temporalMarkerMesh.instanceMatrix.needsUpdate=!0,this.temporalMarkerMesh.instanceColor&&(this.temporalMarkerMesh.instanceColor.needsUpdate=!0),this.root.add(this.temporalMarkerMesh)}}buildSliceLens(){let t=this.track(new xr(.02,1,48));this.sliceDiscMat=this.track(new Ai({color:new yt("#38bdf8"),transparent:!0,opacity:.085,side:cn,forceSinglePass:!0,depthWrite:!1}));let e=new Ye(t,this.sliceDiscMat);e.renderOrder=4,this.sliceGroup.add(e);let n=56,s=[],r=(l,c)=>{for(let u=0;u<n;u++){let h=u/n*Math.PI*2,d=(u+1)/n*Math.PI*2;s.push(Math.cos(h)*l,Math.sin(h)*l,c,Math.cos(d)*l,Math.sin(d)*l,c)}};r(1.06,0),r(1.01,-.09),r(1.01,.09);let o=this.track(new ye);o.setAttribute("position",new re(new Float32Array(s),3)),this.sliceRingMat=this.track(new an({color:new yt("#38bdf8"),transparent:!0,opacity:.85,depthWrite:!1}));let a=new Sn(o,this.sliceRingMat);a.renderOrder=5,this.sliceGroup.add(a),this.root.add(this.sliceGroup)}buildEventsAndEntities(){let t=this.model.events,e=t.length;this.eventPos=new Float32Array(e*3),this.eventInActiveMask=new Uint8Array(e),this.eventRenderedMask=new Uint8Array(e),this.eventInActiveMask.fill(1),this.eventRenderedMask.fill(1),this.entityInActiveMask=new Uint8Array(this.model.entities.length),this.entityInActiveMask.fill(1);let n=new Map;for(let s=0;s<e;s++){let r=t[s];n.set(r.id,s);let o=this.conduitById(r.conduitId),a=Qe(r.u,r.angle,r.rad,o);this.eventPos[s*3]=a.x,this.eventPos[s*3+1]=a.y,this.eventPos[s*3+2]=a.z}if(e>0){let s=this.track(new Vi(.068,16,12));if(this.eventCoreMat=this.track(new Ln({color:16777215,roughness:.22,metalness:.08,emissive:new yt("#1a2438"),emissiveIntensity:.26})),this.eventCoreMesh=new xn(s,this.eventCoreMat,e+this.temporalOrbCount),this.eventCoreMesh.instanceMatrix.setUsage(Ee),this.eventCoreMesh.frustumCulled=!1,this.eventCoreMesh.renderOrder=7,this.temporalOrbCount>0){this.temporalOrbMesh=this.eventCoreMesh,this.temporalOrbBaseIdx=e,this.temporalOrbScaleMul=.088/.068,at.set(0,0,0),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),pt.setRGB(1,1,1);for(let o=0;o<this.temporalOrbCount;o++)this.eventCoreMesh.setMatrixAt(e+o,Ut),this.eventCoreMesh.setColorAt(e+o,pt);this.eventCoreMesh.instanceMatrix.needsUpdate=!0,this.eventCoreMesh.instanceColor&&(this.eventCoreMesh.instanceColor.needsUpdate=!0)}this.root.add(this.eventCoreMesh);let r=this.track(new ye);r.setAttribute("position",new re(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,-.5,0,.5,.5,0,-.5,.5,0]),3)),r.setAttribute("uv",new re(new Float32Array([0,0,1,0,1,1,0,0,1,1,0,1]),2)),this.eventFlareMat=this.track(new ln({vertexShader:iv,fragmentShader:sv,transparent:!0,depthWrite:!1,blending:Ri})),this.eventFlareMesh=new xn(r,this.eventFlareMat,e),this.eventFlareMesh.instanceMatrix.setUsage(Ee),this.eventFlareMesh.frustumCulled=!1,this.eventFlareMesh.renderOrder=8,this.root.add(this.eventFlareMesh)}this.personMetas=[],this.orgMetas=[],this.partMetas=[];for(let s=0;s<this.model.entities.length;s++){let r=this.model.entities[s],o=new yt(r.colorHex);for(let a=0;a<r.stages.length;a++){let l=r.stages[a],c=this.conduitById(l.conduitId),u=Qe(l.u,l.angle,l.rad,c),h=n.get(l.eventId),d=h!==void 0?h:-1;r.kind==="organization"?this.orgMetas.push({entityId:r.entityId,entityIdx:s,stageIdx:a,eventId:l.eventId,eventIdx:d,conduitId:l.conduitId,u:l.u,tick:l.tick,x:u.x,y:u.y,z:u.z,scaleWeight:l.scaleWeight??26,dissolved:!!l.dissolved,color:o,name:r.name,when:l.when}):this.personMetas.push({entityId:r.entityId,entityIdx:s,stageIdx:a,eventId:l.eventId,eventIdx:d,conduitId:l.conduitId,u:l.u,tick:l.tick,x:u.x,y:u.y,z:u.z,color:o,name:r.name,when:l.when}),h!==void 0&&this.partMetas.push({eventIdx:h,entityId:r.entityId,u:l.u,ax:this.eventPos[h*3],ay:this.eventPos[h*3+1],az:this.eventPos[h*3+2],bx:u.x,by:u.y,bz:u.z,color:o})}}if(this.personMetas.length>0){let s=this.track(new Vi(.058,16,12));this.personMat=this.track(new Ln({color:16777215,roughness:.34,metalness:.12,emissive:new yt("#3b1806"),emissiveIntensity:.22})),this.personMesh=new xn(s,this.personMat,this.personMetas.length),this.personMesh.instanceMatrix.setUsage(Ee),this.personMesh.frustumCulled=!1,this.personMesh.renderOrder=6,this.root.add(this.personMesh)}if(this.orgMetas.length>0){let s=this.track(new mr(.082,0));this.orgMat=this.track(new Ln({color:16777215,roughness:.22,metalness:.28,flatShading:!0,emissive:new yt("#052e2b"),emissiveIntensity:.26})),this.orgMesh=new xn(s,this.orgMat,this.orgMetas.length),this.orgMesh.instanceMatrix.setUsage(Ee),this.orgMesh.frustumCulled=!1,this.orgMesh.renderOrder=6,this.root.add(this.orgMesh)}}buildEdges(){let t=new Map;for(let e=0;e<this.model.events.length;e++)t.set(this.model.events[e].id,e);this.causalMetas=[];for(let e of this.model.causalEdges){let n=t.get(e.from),s=t.get(e.to);n===void 0||s===void 0||this.causalMetas.push({fromIdx:n,toIdx:s,ax:this.eventPos[n*3],ay:this.eventPos[n*3+1],az:this.eventPos[n*3+2],bx:this.eventPos[s*3],by:this.eventPos[s*3+1],bz:this.eventPos[s*3+2],kind:e.kind,midU:(this.model.events[n].u+this.model.events[s].u)*.5,crossConduit:!!e.crossConduit})}if(this.causalMetas.length>0){let e=new Float32Array(this.causalMetas.length*6),n=new Float32Array(this.causalMetas.length*6);for(let a=0;a<this.causalMetas.length;a++){let l=this.causalMetas[a],c=a*6;e[c]=l.ax,e[c+1]=l.ay,e[c+2]=l.az,e[c+3]=l.bx,e[c+4]=l.by,e[c+5]=l.bz}let s=this.track(new ye);this.causalPosAttr=new re(e,3),this.causalPosAttr.setUsage(Ee),s.setAttribute("position",this.causalPosAttr),this.causalColAttr=new re(n,3),this.causalColAttr.setUsage(Ee),s.setAttribute("color",this.causalColAttr);let r=this.track(new an({vertexColors:!0,transparent:!0,opacity:.72,depthWrite:!1}));this.causalLines=new Sn(s,r),this.causalLines.frustumCulled=!1,this.causalLines.renderOrder=4,this.root.add(this.causalLines);let o=this.track(new dr(.03,.098,10));this.causalArrowMat=this.track(new Ln({color:16777215,roughness:.3,metalness:.2,flatShading:!0})),this.causalArrowMesh=new xn(o,this.causalArrowMat,this.causalMetas.length),this.causalArrowMesh.instanceMatrix.setUsage(Ee),this.causalArrowMesh.frustumCulled=!1,this.causalArrowMesh.renderOrder=5,this.root.add(this.causalArrowMesh)}if(this.partMetas.length>0){let e=new Float32Array(this.partMetas.length*6),n=new Float32Array(this.partMetas.length*6);for(let o=0;o<this.partMetas.length;o++){let a=this.partMetas[o],l=o*6;e[l]=a.ax,e[l+1]=a.ay,e[l+2]=a.az,e[l+3]=a.bx,e[l+4]=a.by,e[l+5]=a.bz}let s=this.track(new ye);this.partPosAttr=new re(e,3),this.partPosAttr.setUsage(Ee),s.setAttribute("position",this.partPosAttr),this.partColAttr=new re(n,3),this.partColAttr.setUsage(Ee),s.setAttribute("color",this.partColAttr);let r=this.track(new an({vertexColors:!0,transparent:!0,opacity:.42,depthWrite:!1}));this.partLines=new Sn(s,r),this.partLines.frustumCulled=!1,this.partLines.renderOrder=4,this.root.add(this.partLines)}}buildRipples(){this.rippleArcMetas=[],this.rippleSourceEventIds.clear(),this.rippleRingMesh=null,this.rippleRingMat=null,this.rippleBeamLines=null,this.rippleBeamPosAttr=null,this.rippleBeamColAttr=null,this.rippleBeamMat=null,this.rippleBeamBasePos=new Float32Array(0),this.rippleBeamVertT=new Float32Array(0);let t=this.model.rippleArcs;if(!this.isMultiWorldScene()||!t||t.length===0)return;let e=new Map;for(let v=0;v<this.model.events.length;v++)e.set(this.model.events[v].id,v);let n=(v,g,p,y,M)=>{let _=1-y,A=_*_,b=2*_*y,x=y*y;return M.set(v.x*A+g.x*b+p.x*x,v.y*A+g.y*b+p.y*x,v.z*A+g.z*b+p.z*x)},s=v=>{let g=v.linkKind==="high_tier_leak"?"#c084fc":v.radius==="global"?"#facc15":v.radius==="regional"?"#22d3ee":"#38bdf8",p=kn(v.colorHex,g),y=v.linkKind==="high_tier_leak"?Xx.clone():v.radius==="global"?Hx.clone():v.radius==="regional"?Wx.clone():Yx.clone();return{dark:p,light:y}},r=new Map,o=new Map,a=[];for(let v of t){let g=this.conduitByIdExact(v.fromConduitId)??this.primaryConduit(),p=this.conduitByIdExact(v.toConduitId)??this.primaryConduit();if(!g||!p)continue;let y=`${v.sourceEventId}|${g.id}`,M=`${p.id}|${Math.round(Fe(v.arrivalU,p)*1e3)}`;r.set(y,(r.get(y)||0)+1),o.set(M,(o.get(M)||0)+1),a.push({arc:v,fromC:g,toC:p,srcKey:y,dstKey:M})}if(!a.length)return;let l=new Map,c=new Map,u=[],h=[];for(let v of a){let{arc:g,fromC:p,toC:y,srcKey:M,dstKey:_}=v,A=e.get(g.sourceEventId)??-1,b=Fe(g.sourceU,p),x=Fe(g.arrivalU,y),S=p.id===y.id,E=Math.max(.05,p.endU-p.startU),R=Math.min(.06,Math.max(.024,E*.032)),C=x;S&&Math.abs(C-b)<R&&(C=b+R<=p.endU-.004?b+R:Math.max(p.startU+.004,b-R));let P,G,L;if(A>=0)P=this.eventPos[A*3],G=this.eventPos[A*3+1],L=this.eventPos[A*3+2];else{let xt=xe(b,p);P=xt.x,G=xt.y,L=xt.z}let N=rn(Bn(b,p),p);Pe.set(N.n.x,N.n.y,N.n.z),je.set(N.b.x,N.b.y,N.b.z),ke.set(N.t.x,N.t.y,N.t.z),Ut.makeBasis(Pe,je,ke);let I=new Ue().setFromAxisAngle(Pe,_d),O=new Ue().setFromRotationMatrix(Ut).premultiply(I),W=_n(b,p),B=xe(C,y),z=rn(Bn(C,y),y);Pe.set(z.n.x,z.n.y,z.n.z),je.set(z.b.x,z.b.y,z.b.z),ke.set(z.t.x,z.t.y,z.t.z),Ut.makeBasis(Pe,je,ke);let H=new Ue().setFromAxisAngle(Pe,-_d),J=new Ue().setFromRotationMatrix(Ut).premultiply(H),rt=_n(C,y),k=Ki(`ripLift:${g.id}`),Y=Ki(`ripSide:${g.id}`),Z=new F(P,G,L),lt=new F(B.x,B.y,B.z);if(S){let xt=(Y-.5)*1.45,wt=Math.cos(xt),Ot=Math.sin(xt);ve.set(z.b.x*wt+z.n.x*Ot,z.b.y*wt+z.n.y*Ot,z.b.z*wt+z.n.z*Ot),ve.lengthSq()<1e-4?ve.set(0,1,0):ve.normalize(),lt=new F(B.x+ve.x*rt*.46,B.y+ve.y*rt*.46,B.z+ve.z*rt*.46),Ie.subVectors(lt,Z);let Bt=Ie.length();Bt>=1e-4?(Ie.multiplyScalar(1/Bt),Ui.crossVectors(Ie,ve).normalize()):Ui.set(N.n.x,N.n.y,N.n.z).normalize()}else{Ie.subVectors(lt,Z);let xt=Ie.length();xt>=1e-4?(Ie.multiplyScalar(1/xt),ve.copy(mi).addScaledVector(Ie,-mi.dot(Ie)),ve.lengthSq()<1e-4&&(ve.set(N.b.x,N.b.y,N.b.z),ve.addScaledVector(Ie,-ve.dot(Ie))),ve.lengthSq()<1e-4&&ve.set(0,0,1),ve.normalize(),Ui.crossVectors(Ie,ve).normalize()):(ve.set(N.b.x,N.b.y,N.b.z).normalize(),Ui.set(N.n.x,N.n.y,N.n.z).normalize())}let q=Z.distanceTo(lt),K=S?W*(1.26+k*.28):g.linkKind==="high_tier_leak"?fi*(1.18+(k-.5)*.24):Math.max(fi*2.05,Math.min(fi*3.1,q*.26))+(k-.5)*.42,tt=S?(Y-.5)*W*.28:(Y-.5)*.52,et=new F().addVectors(Z,lt).multiplyScalar(.5).addScaledVector(ve,K).addScaledVector(Ui,tt),ct=u.length/3,it=g.linkKind==="high_tier_leak"||!!g.isPreview;for(let xt=0;xt<zc;xt++){if(it&&xt%2===1)continue;let wt=xt/zc,Ot=(xt+1)/zc;n(Z,et,lt,wt,at),n(Z,et,lt,Ot,de),u.push(at.x,at.y,at.z,de.x,de.y,de.z),h.push(wt,Ot)}let mt=u.length/3-ct,gt=l.get(M)||0;l.set(M,gt+1);let st=c.get(_)||0;c.set(_,st+1);let vt=s(g);this.rippleSourceEventIds.add(g.sourceEventId),this.rippleArcMetas.push({id:g.id,sourceEventId:g.sourceEventId,sourceEventIdx:A,fromConduitId:p.id,toConduitId:y.id,sourceU:b,arrivalU:C,radius:g.radius,linkKind:g.linkKind,srcX:P,srcY:G,srcZ:L,srcQuat:O,srcTubeRadius:W,dstX:lt.x,dstY:lt.y,dstZ:lt.z,dstQuat:J,dstTubeRadius:rt,baseColorDark:vt.dark,baseColorLight:vt.light,beamPhaseOffset:gt===0?0:(Ki(`ripPh:${g.id}`)-.5)*.12,sameSourceCount:r.get(M)||1,sameSourceRank:gt,sameTargetCount:o.get(_)||1,sameTargetRank:st,beamVertStart:ct,beamVertCount:mt,isPreview:!!g.isPreview,isSameConduit:S})}if(!this.rippleArcMetas.length)return;let d=this.track(new Gi(1,.015,8,48)),f=this.theme==="daylight";this.rippleRingMat=this.track(new Ai({color:16777215,transparent:!0,opacity:f?.66:.68,depthWrite:!1,blending:f?qn:Ri}));let m=this.rippleArcMetas.length*4;this.rippleRingMesh=new xn(d,this.rippleRingMat,m),this.rippleRingMesh.instanceMatrix.setUsage(Ee),this.rippleRingMesh.frustumCulled=!1,this.rippleRingMesh.renderOrder=8,at.set(0,0,0),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),pt.setRGB(0,0,0);for(let v=0;v<m;v++)this.rippleRingMesh.setMatrixAt(v,Ut),this.rippleRingMesh.setColorAt(v,pt);if(this.rippleRingMesh.instanceMatrix.needsUpdate=!0,this.rippleRingMesh.instanceColor&&(this.rippleRingMesh.instanceColor.needsUpdate=!0),this.root.add(this.rippleRingMesh),u.length>0){this.rippleBeamBasePos=new Float32Array(u),this.rippleBeamVertT=new Float32Array(h);let v=this.track(new ye);this.rippleBeamPosAttr=new re(new Float32Array(u),3),this.rippleBeamPosAttr.setUsage(Ee),v.setAttribute("position",this.rippleBeamPosAttr),this.rippleBeamColAttr=new re(new Float32Array(u.length),3),this.rippleBeamColAttr.setUsage(Ee),v.setAttribute("color",this.rippleBeamColAttr),this.rippleBeamMat=this.track(new an({color:16777215,vertexColors:!0,transparent:!0,opacity:f?.88:.86,depthWrite:!1})),this.rippleBeamLines=new Sn(v,this.rippleBeamMat),this.rippleBeamLines.frustumCulled=!1,this.rippleBeamLines.renderOrder=6,this.root.add(this.rippleBeamLines)}}buildSelectedTrace(){let t=this.track(new ye);this.traceMat=this.track(new vr({color:new yt("#fbbf24"),dashSize:.14,gapSize:.08,transparent:!0,opacity:.92,depthWrite:!1})),this.traceLine=new _s(t,this.traceMat),this.traceLine.visible=!1,this.traceLine.frustumCulled=!1,this.traceLine.renderOrder=9,this.root.add(this.traceLine);let e=this.track(new Gi(.15,.018,12,32));this.activeStageHaloMat=this.track(new Ai({color:new yt("#fbbf24"),transparent:!0,opacity:.9,depthWrite:!1})),this.activeStageHalo=new Ye(e,this.activeStageHaloMat),this.activeStageHalo.visible=!1,this.activeStageHalo.renderOrder=10,this.root.add(this.activeStageHalo)}applyTheme(t){this.theme=t;let e=t==="daylight",n=this.isMultiWorldScene();this.lastDimBg.set(e?"#cbd5e1":"#0f1d36");let s=e?Gr:Vr;for(let r of this.conduitEntries){let o=wd(r.conduit.colorHex,t,!n);r.rimColor.copy(o.rim),r.ribColor.copy(o.rib),r.chevronColor.copy(o.chevron),r.mat.uniforms.uBaseColor.value.copy(o.base),r.mat.uniforms.uRimColor.value.copy(o.rim),r.mat.uniforms.uBaseAlpha.value=e?n?.055:.06:n?.042:.045,r.mat.uniforms.uRimAlpha.value=e?n?.27:.28:n?.24:.25,r.mat.uniforms.uFogColor&&r.mat.uniforms.uFogColor.value.copy(s)}if(this.ribMaterial&&(this.ribMaterial.opacity=e?.22:.16),this.ribColAttr&&!n&&!this.hasTemporalVisuals){let r=new yt(e?"#0284c7":"#38bdf8"),o=this.ribColAttr.array;for(let a=0;a<o.length;a+=3)o[a]=r.r,o[a+1]=r.g,o[a+2]=r.b;this.ribColAttr.needsUpdate=!0}this.starMaterial&&(this.starMaterial.color.set(e?"#64748b":"#93c5fd"),this.starMaterial.opacity=e?.28:.44),this.chevronMat&&(this.chevronMat.opacity=e?.56:.44),this.portalRingMat&&(this.portalRingMat.emissive.set(e?"#1e293b":"#334155"),this.portalRingMat.emissiveIntensity=e?.22:.56,this.portalRingMat.opacity=e?.92:.9),this.portalLineMat&&(this.portalLineMat.opacity=e?.9:.86),this.rippleRingMat&&(this.rippleRingMat.blending=e?qn:Ri,this.rippleRingMat.opacity=e?.66:.68,this.rippleRingMat.needsUpdate=!0),this.rippleBeamMat&&(this.rippleBeamMat.opacity=e?.88:.86),this.sliceRingMat&&this.sliceRingMat.color.set(e?"#0284c7":"#38bdf8"),this.sliceDiscMat&&(this.sliceDiscMat.color.set(e?"#0284c7":"#38bdf8"),this.sliceDiscMat.opacity=e?.11:.085),this.eventFlareMat&&(this.eventFlareMat.blending=e?qn:Ri,this.eventFlareMat.needsUpdate=!0),this.eventCoreMat&&(this.eventCoreMat.emissive.set(e?"#1e293b":"#1a2438"),this.eventCoreMat.emissiveIntensity=e?.12:.26),this.personMat&&(this.personMat.emissiveIntensity=e?.08:.22),this.orgMat&&(this.orgMat.emissiveIntensity=e?.1:.26),this.temporalAuxTubeMat&&(this.temporalAuxTubeMat.uniforms.uBaseAlpha.value=e?.11:.08,this.temporalAuxTubeMat.uniforms.uRimAlpha.value=e?.48:.44),this.temporalArcMat&&(this.temporalArcMat.opacity=e?.98:.96),this.temporalOrbMat&&(this.temporalOrbMat.emissiveIntensity=e?.24:.62),this.temporalMarkerMat&&(this.temporalMarkerMat.emissiveIntensity=e?.2:.52),this.lastStateSnapshot&&(this.refreshRibsVisual(),this.updateRipples(this.lastRippleTimeSec,this.lastAxialBlend),this.hasTemporalVisuals&&this.updateTemporalFlow(this.lastTemporalFlowSec>=0?this.lastTemporalFlowSec:Jn,this.lastAxialBlend,this.lastStateSnapshot,!0))}refreshRibsVisual(){if(!this.ribPosAttr||!this.ribColAttr||!this.ribBasePos.length||!this.isMultiWorldScene()&&!this.hasTemporalVisuals)return;let e=this.ribPosAttr.array,n=this.ribColAttr.array,s=this.ribBasePos,r=this.ribVertU,o=this.lastDimBg,a=!this.lastStateSnapshot?.spoilers,l=this.theme==="daylight"?Gr:Vr,c=!1;for(let u of this.conduitEntries){let h=u.conduit.id,d=this.conduitVisMap.get(h)??1,f=this.conduitClipMinMap.get(h)??-1,m=this.conduitClipMaxMap.get(h)??2,v=this.conduitDimBeforeMap.get(h)??-1,g=this.conduitDimAfterMap.get(h)??2,p=this.conduitDimFactorMap.get(h)??1,y=u.ribVertStart,M=y+u.ribVertCount,_=a&&u.fogRanges.length>0;if(d<=.008){e.fill(0,y*3,M*3),n.fill(0,y*3,M*3);continue}for(let A=y;A<M;A+=2){let b=r[A],x=r[A+1],S=A*3,E=(A+1)*3;if(b<f||x<f||b>m||x>m){e[S]=0,e[S+1]=0,e[S+2]=0,e[E]=0,e[E+1]=0,e[E+2]=0,n[S]=0,n[S+1]=0,n[S+2]=0,n[E]=0,n[E+1]=0,n[E+2]=0;continue}c=!0,e[S]=s[S],e[S+1]=s[S+1],e[S+2]=s[S+2],e[E]=s[E],e[E+1]=s[E+1],e[E+2]=s[E+2];let R=(b+x)*.5,C=d;if(v>0&&R<v&&(C*=p),g<1&&R>g&&(C*=p),_&&Ed(R,u.fogRanges)){let P=(A>>1&1)===1?.34:.62;pt.copy(o).lerp(l,Math.min(1,C*P))}else pt.copy(o).lerp(u.ribColor,Math.min(1,C));n[S]=pt.r,n[S+1]=pt.g,n[S+2]=pt.b,n[E]=pt.r,n[E+1]=pt.g,n[E+2]=pt.b}}if(this.auxRibMetas.length>0){let u=1-this.loopExpandCurrent;for(let h of this.auxRibMetas){let d=this.auxSlotAlphas[h.slot]??0,f=this.auxSlotDashes[h.slot]??0,m=h.vertStart,v=m+h.vertCount;if(d<=.01){e.fill(0,m*3,v*3),n.fill(0,m*3,v*3);continue}c=!0;let g=h.isTrial?h.collapseDeltas:void 0;for(let p=m;p<v;p+=2){let y=p*3,M=(p+1)*3;if(g){let A=(p-m)*3,b=A+3;e[y]=s[y]-g[A]*u,e[y+1]=s[y+1]-g[A+1]*u,e[y+2]=s[y+2]-g[A+2]*u,e[M]=s[M]-g[b]*u,e[M+1]=s[M+1]-g[b+1]*u,e[M+2]=s[M+2]-g[b+2]*u}else e[y]=s[y],e[y+1]=s[y+1],e[y+2]=s[y+2],e[M]=s[M],e[M+1]=s[M+1],e[M+2]=s[M+2];let _=f>.5&&(p-m>>1&1)===1?.36:1;pt.copy(o).lerp(h.color,Math.min(1,d*_)),n[y]=pt.r,n[y+1]=pt.g,n[y+2]=pt.b,n[M]=pt.r,n[M+1]=pt.g,n[M+2]=pt.b}}}this.lastRibLoopExpand=this.loopExpandCurrent,this.ribPosAttr.needsUpdate=!0,this.ribColAttr.needsUpdate=!0,this.ribLines&&(this.ribLines.visible=c)}updateFlow(t,e=this.lastAxialBlend,n=t){if(!this.chevronPosAttr||!this.chevronColAttr)return;let r=this.isMultiWorldScene()||this.hasTemporalVisuals,o=!this.lastStateSnapshot?.spoilers,a=this.theme==="daylight"?Gr:Vr;if(this.chevronMat){let m=this.theme==="daylight"?.56:.44;this.chevronMat.opacity=m*Math.max(.04,1-Math.max(0,Math.min(1,e))*.92)}let l=this.chevronPosAttr.array,c=this.chevronColAttr.array,u=.028/Math.max(1,Math.pow(this.lengthScale,.72)),h=.13,d=.15,f=this.lastDimBg;for(let m of this.conduitEntries){let v=m.conduit,g=v.id,p=r?this.conduitVisMap.get(g)??1:1,y=r?this.conduitClipMinMap.get(g)??-1:-1,M=r?this.conduitClipMaxMap.get(g)??2:2,_=r?this.conduitDimBeforeMap.get(g)??-1:-1,A=r?this.conduitDimAfterMap.get(g)??2:2,b=r?this.conduitDimFactorMap.get(g)??1:1,x=Math.max(.02,m.uEnd-m.uStart),S=m.chevronColor,E=o&&m.fogRanges.length>0;for(let R=0;R<m.chevronCount;R++){let P=(m.chevronStart+R)*12;if(p<=.008){l.fill(0,P,P+12),c.fill(0,P,P+12);continue}let G=(R/m.chevronCount+t*u)%1,L=m.uStart+G*x;if(L<y||L>M){l.fill(0,P,P+12),c.fill(0,P,P+12);continue}let N=xe(L,v),I=rn(Bn(L,v),v),O=N.x+I.t.x*d*.5,W=N.y+I.t.y*d*.5,B=N.z+I.t.z*d*.5,z=N.x-I.t.x*d*.5-I.n.x*h,H=N.y-I.t.y*d*.5-I.n.y*h,J=N.z-I.t.z*d*.5-I.n.z*h,rt=N.x-I.t.x*d*.5+I.n.x*h,k=N.y-I.t.y*d*.5+I.n.y*h,Y=N.z-I.t.z*d*.5+I.n.z*h;l[P]=z,l[P+1]=H,l[P+2]=J,l[P+3]=O,l[P+4]=W,l[P+5]=B,l[P+6]=rt,l[P+7]=k,l[P+8]=Y,l[P+9]=O,l[P+10]=W,l[P+11]=B;let Z=p;_>0&&L<_&&(Z*=b),A<1&&L>A&&(Z*=b),E&&Ed(L,m.fogRanges)?pt.copy(f).lerp(a,Math.min(1,Z*.58)):r&&Z<.999?pt.copy(f).lerp(S,Math.min(1,Z)):pt.copy(S),c[P]=pt.r,c[P+1]=pt.g,c[P+2]=pt.b,c[P+3]=pt.r,c[P+4]=pt.g,c[P+5]=pt.b,c[P+6]=pt.r,c[P+7]=pt.g,c[P+8]=pt.b,c[P+9]=pt.r,c[P+10]=pt.g,c[P+11]=pt.b}}this.chevronPosAttr.needsUpdate=!0,this.chevronColAttr.needsUpdate=!0;for(let m of this.conduitEntries)m.mat.uniforms.uTime.value=t;this.activeStageHalo&&this.activeStageHalo.visible&&(this.activeStageHalo.rotation.z=t*1.1),this.rippleArcMetas.length>0&&this.updateRipples(n,e)}updateRipples(t,e=this.lastAxialBlend){if(this.lastRippleTimeSec=t,!this.rippleArcMetas.length)return;let n=this.lastStateSnapshot;if(!n)return;let s=Math.max(0,Math.min(1,Number.isFinite(e)?e:0)),r=Wr(this.model,n),a=(On(this.model,n.sliceU,r)??this.conduitById(r??n.focusedConduitId))?.id??this.primaryConduit()?.id??"main",l=n.windowHalfSpan*1.15,c=n.worldFilter==="cross",u=s>.35,h=s<=.15?1:s>.35?0:1-Ps((s-.15)/.2);this.updateRipplesVisual(n,a,l,c,u,h,this.lastDimBg,t)}hasActiveRipples(t){if(!this.rippleArcMetas.length)return!1;let e=t??this.lastStateSnapshot;return e?e.showRipples!==!1:!0}isTrialStubsExpanded(t){let e=t??this.lastStateSnapshot;return e?.trialStubsExpanded!==void 0?e.trialStubsExpanded:e?.selectedTrialStubId?!0:this.trialStubMetas.length<=3}hasActiveTemporalAnims(t){if(!this.hasTemporalVisuals)return!1;if(Math.abs(this.loopExpandCurrent-this.loopExpandTarget)>.002)return!0;if(this.lastAxialBlend>.35)return!1;if(this.transitCorridorMetas.length>0)return!0;if(this.trialStubMetas.length>0){let e=t??this.lastStateSnapshot??void 0;if(this.isTrialStubsExpanded(e)||e?.selectedTrialStubId)return!0}return!1}updateTemporalFlow(t,e=this.lastAxialBlend,n,s=!1){if(!this.hasTemporalVisuals)return;let r=n??this.lastStateSnapshot;if(!r)return;if(s||!this.loopExpandInitialized||this.lastTemporalFlowSec<0)this.loopExpandCurrent=this.loopExpandTarget,this.loopExpandInitialized=!0;else{let A=Math.min(.05,Math.max(.001,t-this.lastTemporalFlowSec)),b=1-Math.exp(-11*A);this.loopExpandCurrent+=(this.loopExpandTarget-this.loopExpandCurrent)*b,Math.abs(this.loopExpandTarget-this.loopExpandCurrent)<.0015&&(this.loopExpandCurrent=this.loopExpandTarget)}this.lastTemporalFlowSec=t,this.temporalAuxTubeMat&&(this.temporalAuxTubeMat.uniforms.uTime.value=t,this.temporalAuxTubeMat.uniforms.uLoopExpand.value=this.loopExpandCurrent),Math.abs(this.loopExpandCurrent-this.lastRibLoopExpand)>5e-4&&this.auxRibMetas.length>0&&this.refreshRibsVisual();let o=this.isMultiWorldScene(),a=r.canvasTheme==="daylight",l=this.lastDimBg,c=Math.max(0,Math.min(1,Number.isFinite(e)?e:0)),u=c>.35,h=o?c<=.15?1:c>.35?0:1-Ps((c-.15)/.2):1,d=Wr(this.model,r),f=On(this.model,r.sliceU,d)??this.conduitById(d??r.focusedConduitId),m=f?.id??this.primaryConduit()?.id??"main",v=f?.parentWorldKey??f?.worldKey,g=this.isTrialStubsExpanded(r),p=r.selectedTrialStubId??null,y=r.windowHalfSpan*1.15,M=Math.max(y*1.65,.1),_=(A,b)=>!!(!o||A===m||f?.forkFrom?.conduitId===A||f?.mergeTo?.conduitId===A||v&&b&&v===b);if(this.temporalArcLines&&this.temporalArcPosAttr&&this.temporalArcColAttr){let A=this.temporalArcPosAttr.array,b=this.temporalArcColAttr.array,x=this.temporalArcBasePos,S=0;for(let E of this.saveAnchorMetas){if(E.ringVertStart<0||E.ringVertCount<=0)continue;let R=E.ringVertStart*3,C=(E.ringVertStart+E.ringVertCount)*3,P=_(E.parentConduitId,E.anchor.worldKey);if(!(!u||P&&Math.abs(E.anchor.u-r.sliceU)<=M)){A.fill(0,R,C),b.fill(0,R,C);continue}S++;let L=this.hoverTarget?.kind==="loop_anchor"&&this.hoverTarget.id===E.anchor.id,N=a?ll:al,I=.86+.14*Math.sin(t*2.2);pt.copy(N).lerp(cl,L?.55:.28*I);for(let O=R;O<C;O+=3)A[O]=x[O],A[O+1]=x[O+1],A[O+2]=x[O+2],b[O]=pt.r,b[O+1]=pt.g,b[O+2]=pt.b}for(let E of this.transitCorridorMetas){if(E.arcVertStart<0||E.arcVertCount<=0)continue;let R=E.arcVertStart*3,C=(E.arcVertStart+E.arcVertCount)*3,P=_(E.parentConduitId,E.corridor.worldKey),G=u?0:P?1:.34*h;if(G<=.02){A.fill(0,R,C),b.fill(0,R,C);continue}S++;let L=(t*Sd%1+1)%1,N=E.arcVertStart;if(!E.corridor.isTeam)for(let I=0;I<Md;I++){let O=I===0?1:.86;for(let W=0;W<Hr;W++){let B=N*3,z=B+3;N+=2,A[B]=x[B],A[B+1]=x[B+1],A[B+2]=x[B+2],A[z]=x[z],A[z+1]=x[z+1],A[z+2]=x[z+2];let H=(W+.43)/Hr,J=Math.abs(H-L),rt=Math.min(J,1-J),k=Math.exp(-rt*rt*26);pt.copy(E.color),a?pt.lerp(pi,k*.22):pt.lerp(pi,.3+k*.56),fe.copy(l).lerp(pt,Math.min(1,(.86+k*.14)*O*G)),b[B]=fe.r,b[B+1]=fe.g,b[B+2]=fe.b,b[z]=fe.r,b[z+1]=fe.g,b[z+2]=fe.b}}for(let I=0;I<Gc.length&&N<E.arcVertStart+E.arcVertCount;I++){let O=Gc[I],W=Math.abs(O-L),B=Math.min(W,1-W),z=Math.exp(-B*B*22);pt.copy(E.color),a?pt.lerp(pi,z*.28):pt.lerp(pi,.5+z*.45),fe.copy(l).lerp(pt,Math.min(1,(.94+z*.06)*G));for(let H=0;H<4&&N<E.arcVertStart+E.arcVertCount;H++){let J=N*3,rt=J+3;N+=2,A[J]=x[J],A[J+1]=x[J+1],A[J+2]=x[J+2],A[rt]=x[rt],A[rt+1]=x[rt+1],A[rt+2]=x[rt+2],b[J]=fe.r,b[J+1]=fe.g,b[J+2]=fe.b,b[rt]=fe.r,b[rt+1]=fe.g,b[rt+2]=fe.b}}}for(let E of this.trialStubMetas){if(E.snapVertStart<0||E.snapVertCount<=0)continue;let R=E.snapVertStart*3,C=(E.snapVertStart+E.snapVertCount)*3,P=p===E.stub.id,G=_(E.parentConduitId,E.stub.worldKey),I=(!u&&(g||P)?P?1:p?.16:.64:0)*(G?1:.26*h);if(I<=.02){A.fill(0,R,C),b.fill(0,R,C);continue}S++;let O=((t*bd+E.idx*.19)%1+1)%1;for(let W=0;W<Ns;W++){let B=(W+.1)/Ns,z=(W+.62)/Ns;Xr(E,B,this.loopExpandCurrent,at),Xr(E,z,this.loopExpandCurrent,de);let J=(E.snapVertStart+W*2)*3,rt=J+3;A[J]=at.x,A[J+1]=at.y,A[J+2]=at.z,A[rt]=de.x,A[rt+1]=de.y,A[rt+2]=de.z;let k=(B+z)*.5,Y=Math.abs(k-O),Z=Math.min(Y,1-Y),lt=Math.exp(-Z*Z*28);pt.copy(E.color),P&&!a&&pt.lerp(pi,lt*.55),fe.copy(l).lerp(pt,Math.min(1,(.58+lt*.42)*I)),b[J]=fe.r,b[J+1]=fe.g,b[J+2]=fe.b,b[rt]=fe.r,b[rt+1]=fe.g,b[rt+2]=fe.b}}this.temporalArcLines.visible=S>0,this.temporalArcPosAttr.needsUpdate=!0,this.temporalArcColAttr.needsUpdate=!0}if(this.temporalOrbMesh&&this.temporalOrbCount>0){let A=0,b=this.temporalOrbBaseIdx,x=this.temporalOrbScaleMul;ae.identity();for(let S of this.transitCorridorMetas){if(S.orbStart<0||S.orbCount<=0)continue;let E=_(S.parentConduitId,S.corridor.worldKey),R=u?0:E?1:.3*h;if(R<=.02){at.set(0,0,0),Xt.set(0,0,0),Ut.compose(at,ae,Xt);for(let C=0;C<S.orbCount;C++)this.temporalOrbMesh.setMatrixAt(b+S.orbStart+C,Ut);continue}if(S.corridor.isTeam){let C=S.orbCount;for(let P=0;P<C;P++){let G=(t*Zx+P*.11)%.86,L=(G<0?G+.86:G)+.07;dn(S,L,at),dn(S,Math.max(0,L-.01),de),dn(S,Math.min(1,L+.01),Li),ke.subVectors(Li,de),ke.lengthSq()<1e-6?ke.set(1,0,0):ke.normalize(),Pe.crossVectors(ke,mi),Pe.lengthSq()<1e-4&&Pe.crossVectors(ke,S.sideVec),Pe.normalize(),je.crossVectors(Pe,ke).normalize();let N=.4+P*(Math.PI*2/Math.max(1,C)),I=C>1?.145:0,O=Math.cos(N)*I,W=Math.sin(N)*I;at.x+=Pe.x*O+je.x*W,at.y+=Pe.y*O+je.y*W,at.z+=Pe.z*O+je.z*W;let B=1.2*x*(.72+.28*R);Xt.set(B,B,B),Ut.compose(at,ae,Xt),this.temporalOrbMesh.setMatrixAt(b+S.orbStart+P,Ut);let z=S.travelerColors[P]??S.color;pt.copy(l).lerp(z,Math.min(1,R)),this.temporalOrbMesh.setColorAt(b+S.orbStart+P,pt),A++}}else for(let C=0;C<S.orbCount;C++){let P=(C/S.orbCount+t*Sd)%1,G=P<0?P+1:P;dn(S,G,at);let L=.78+.28*Math.sin(G*Math.PI),I=1.22*(C===0?1.18:1)*x*L*(.76+.24*R);Xt.set(I,I,I),Ut.compose(at,ae,Xt),this.temporalOrbMesh.setMatrixAt(b+S.orbStart+C,Ut),pt.copy(S.color).lerp(pi,a?.28:.54),fe.copy(l).lerp(pt,Math.min(1,R)),this.temporalOrbMesh.setColorAt(b+S.orbStart+C,fe),A++}}for(let S of this.trialStubMetas){if(S.orbStart<0||S.orbCount<=0)continue;let E=p===S.stub.id,R=_(S.parentConduitId,S.stub.worldKey),P=!u&&(g||E)?R?1:.28*h:0;if(P<=.02){at.set(0,0,0),Xt.set(0,0,0),Ut.compose(at,ae,Xt);for(let N=0;N<S.orbCount;N++)this.temporalOrbMesh.setMatrixAt(b+S.orbStart+N,Ut);continue}let G=E?.94:p?.4:.64,L=E?1:p?.28:.84;for(let N=0;N<S.orbCount;N++){let I=(N/S.orbCount+t*bd+S.idx*.19)%1,O=I<0?I+1:I;Xr(S,O,this.loopExpandCurrent,at);let W=G*x*(.76+.24*Math.sin(O*Math.PI))*P;Xt.set(W,W,W),Ut.compose(at,ae,Xt),this.temporalOrbMesh.setMatrixAt(b+S.orbStart+N,Ut),pt.copy(S.color),E&&pt.lerp(pi,.3),fe.copy(l).lerp(pt,Math.min(1,L*P)),this.temporalOrbMesh.setColorAt(b+S.orbStart+N,fe),A++}}this.temporalOrbMesh!==this.eventCoreMesh&&(this.temporalOrbMesh.visible=A>0),this.temporalOrbMesh.instanceMatrix.needsUpdate=!0,this.temporalOrbMesh.instanceColor&&(this.temporalOrbMesh.instanceColor.needsUpdate=!0)}if(this.temporalMarkerMesh){let A=0;for(let x of this.trialStubMetas){if(x.markerIdx<0)continue;let S=p===x.stub.id,E=this.hoverTarget?.kind==="trial_stub"&&this.hoverTarget.id===x.stub.id,R=_(x.parentConduitId,x.stub.worldKey),C=u?0:R?1:.3*h;if(C<=.02){at.set(0,0,0),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),this.temporalMarkerMesh.setMatrixAt(x.markerIdx,Ut);continue}Wc(x,this.loopExpandCurrent,at);let G=(S?1.42:E?1.24:p?.72:g?1.06:.78)*(.72+.28*C);Xt.set(G,G,G),Ut.compose(at,x.tipQuat,Xt),this.temporalMarkerMesh.setMatrixAt(x.markerIdx,Ut);let L=S||E?1:p?.32:g?.96:.64;pt.copy(x.color),(S||E)&&pt.lerp(pi,.32),fe.copy(l).lerp(pt,Math.min(1,L*C)),this.temporalMarkerMesh.setColorAt(x.markerIdx,fe),A++}let b=a?ll:al;for(let x of this.saveAnchorMetas){if(x.markerStartIdx<0)continue;let S=this.hoverTarget?.kind==="loop_anchor"&&this.hoverTarget.id===x.anchor.id,E=_(x.parentConduitId,x.anchor.worldKey),C=!u||E&&Math.abs(x.anchor.u-r.sliceU)<=M?E?1:.35*h:0;if(C<=.02){at.set(0,0,0),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),this.temporalMarkerMesh.setMatrixAt(x.markerStartIdx,Ut),this.temporalMarkerMesh.setMatrixAt(x.markerStartIdx+1,Ut);continue}let P=(S?1.24:.96)*(.74+.26*C);Xt.set(P,P,P*.85),pt.copy(b).lerp(cl,S?.5:.28),fe.copy(l).lerp(pt,Math.min(1,C)),Ut.compose(x.pos,x.quat,Xt),this.temporalMarkerMesh.setMatrixAt(x.markerStartIdx,Ut),this.temporalMarkerMesh.setColorAt(x.markerStartIdx,fe),ae.copy(x.quat).multiply(Qx),Ut.compose(x.pos,ae,Xt),this.temporalMarkerMesh.setMatrixAt(x.markerStartIdx+1,Ut),this.temporalMarkerMesh.setColorAt(x.markerStartIdx+1,fe),A+=2}this.temporalMarkerMesh.visible=A>0,this.temporalMarkerMesh.instanceMatrix.needsUpdate=!0,this.temporalMarkerMesh.instanceColor&&(this.temporalMarkerMesh.instanceColor.needsUpdate=!0)}}applyVisualState(t,e=this.lastAxialBlend,n=this.lastRippleTimeSec){this.lastRippleTimeSec=n;let s=this.isMultiWorldScene(),r=this.hasMultipleConduits(),o=Wr(this.model,t),a=On(this.model,t.sliceU,o)??this.conduitById(o??t.focusedConduitId),l=t.canvasTheme==="daylight",c=Jx.set(l?"#cbd5e1":"#0f1d36");this.lastDimBg.copy(c),this.lastStateSnapshot={...t};let u=Math.max(0,Math.min(1,Number.isFinite(e)?e:0)),h=t.windowHalfSpan*1.15,d=u>.001?Math.max(0,1-u*1.35):1,f=d<=.001,m=t.worldFilter,v=s&&m==="cross",g=r&&u>.35,p=r?u<=.15?1:u>.35?0:1-Ps((u-.15)/.2):1;this.lastAxialBlend=u,this.visibleEventCount=0,this.clippedOutEventCount=0,this.renderedPersonIdx.clear(),this.renderedOrgIdx.clear();let y=Fe(t.sliceU,a),M=xe(y,a),_=rn(Bn(y,a),a),A=_n(y,a);if(this.sliceGroup.position.set(M.x,M.y,M.z),Pe.set(_.n.x,_.n.y,_.n.z),je.set(_.b.x,_.b.y,_.b.z),ke.set(_.t.x,_.t.y,_.t.z),Ut.makeBasis(Pe,je,ke),this.sliceGroup.quaternion.setFromRotationMatrix(Ut),this.sliceGroup.scale.set(A,A,1),this.sliceRingMat&&this.sliceDiscMat)if(a&&Zi(a.kind)){let q=kn(a.colorHex,a.subKind==="excursion"?"#22d3ee":"#c084fc");this.sliceRingMat.color.copy(q),this.sliceDiscMat.color.copy(q)}else{let q=s&&a?this.conduitEntries.find(K=>K.conduit.id===a.id):null;q?(this.sliceRingMat.color.copy(q.rimColor),this.sliceDiscMat.color.copy(q.rimColor)):(this.sliceRingMat.color.set(l?"#0284c7":"#38bdf8"),this.sliceDiscMat.color.set(l?"#0284c7":"#38bdf8"))}let b=a?.id??this.primaryConduit()?.id??"main",x=t.spoilers?0:1,S=t.selectedTrialStubId?this.trialStubMetas.find(q=>q.stub.id===t.selectedTrialStubId)??null:null;for(let q of this.conduitEntries){let K=q.conduit,tt=q.mat;if(tt.uniforms.uSliceU.value=t.sliceU,tt.uniforms.uFogBlind&&(tt.uniforms.uFogBlind.value=q.fogRanges.length>0?x:0),!r){let D=S&&S.parentConduitId===K.id&&u<=.35?.45:1;tt.uniforms.uOpacityScale.value=D,tt.uniforms.uClipMinU.value=-1,tt.uniforms.uClipMaxU.value=2,tt.uniforms.uDimBeforeU.value=-1,tt.uniforms.uDimAfterU.value=2,tt.uniforms.uDimFactor.value=1,tt.uniforms.uSliceGlowScale.value=D<.9?.5:1,q.mesh.visible=!0,this.conduitVisMap.set(K.id,D),this.conduitClipMinMap.set(K.id,-1),this.conduitClipMaxMap.set(K.id,2),this.conduitDimBeforeMap.set(K.id,-1),this.conduitDimAfterMap.set(K.id,2),this.conduitDimFactorMap.set(K.id,1);continue}let et=K.id===b,ct=!!(a&&Zi(a.kind)),it=!!(ct&&a&&(a.forkFrom?.conduitId===K.id||a.mergeTo?.conduitId===K.id)),mt=!!(!ct&&a?.mergeTo&&K.id===a.mergeTo.conduitId),gt=!!(!ct&&a?.forkFrom&&K.id===a.forkFrom.conduitId),st=!!(!et&&!ct&&a?.worldKey&&K.worldKey===a.worldKey&&(K.forkFrom||K.mergeTo)),vt=1,xt=-1,wt=2,Ot=-1,Bt=2,Vt=1,Tt=et?1:.16;if(v)g?vt=et?.85:0:vt=et?.42:.28*p,Tt=et?.55:.15;else if(et)vt=S&&S.parentConduitId===K.id&&!g?.45:1,Tt=vt<.9?.45:1;else if(it&&a)if(a.subKind==="excursion")vt=g?0:.52*p;else if(a.forkFrom){let D=a.forkFrom.atU;g?t.sliceU-h*1.6<=D?(vt=1,wt=D+.004):vt=0:(vt=1,Bt=D,Vt=.38*p)}else vt=g?0:.38*p;else if(mt&&a?.mergeTo){let D=a.mergeTo.atU;g?t.sliceU+h*1.6>=D?(vt=1,xt=D-.004):vt=0:(vt=1,Ot=D,Vt=.28*p,p<.05&&(xt=D-.004))}else if(gt&&a?.forkFrom){let D=a.forkFrom.atU,jt=a.worldKey?this.model.conduits.find(Gt=>Gt.worldKey===a.worldKey&&!!Gt.mergeTo):void 0;g?t.sliceU-h*1.6<=D?(vt=1,wt=D+.004,jt?.mergeTo&&(xt=jt.mergeTo.atU-.004)):vt=0:(vt=1,Bt=D,jt?.mergeTo&&(Ot=jt.mergeTo.atU),Vt=.28*p,p<.05&&(wt=D+.004))}else st?vt=g?0:p:vt=.28*p;tt.uniforms.uOpacityScale.value=vt,tt.uniforms.uClipMinU.value=xt,tt.uniforms.uClipMaxU.value=wt,tt.uniforms.uDimBeforeU.value=Ot,tt.uniforms.uDimAfterU.value=Bt,tt.uniforms.uDimFactor.value=Vt,tt.uniforms.uSliceGlowScale.value=Tt,q.mesh.visible=vt>.008,this.conduitVisMap.set(K.id,vt),this.conduitClipMinMap.set(K.id,xt),this.conduitClipMaxMap.set(K.id,wt),this.conduitDimBeforeMap.set(K.id,Ot),this.conduitDimAfterMap.set(K.id,Bt),this.conduitDimFactorMap.set(K.id,Vt)}if(this.hasTemporalVisuals){let q=this.isTrialStubsExpanded(t);this.loopExpandTarget=q?Vc:$x,this.loopExpandInitialized||(this.loopExpandCurrent=this.loopExpandTarget,this.loopExpandInitialized=!0);let K=a?.parentWorldKey??a?.worldKey,tt=t.selectedTrialStubId??null;this.auxSlotAlphas.fill(0),this.auxSlotDashes.fill(0);let et=!1;for(let ct of this.auxTubeMetas){let mt=!s||ct.parentConduitId===b||ct.conduitId===b||a?.forkFrom?.conduitId===ct.parentConduitId||a?.mergeTo?.conduitId===ct.parentConduitId||!!(K&&ct.worldKey&&K===ct.worldKey)?1:.26*p,gt=0,st=ct.defaultDash;if(ct.category==="rewind_ghost"||ct.category==="excursion"){let vt=ct.conduitId===b,xt=this.hoverTarget?.kind==="conduit"&&this.hoverTarget.id===ct.conduitId;if(g)gt=vt?1:0,st=vt?0:ct.defaultDash;else if(vt)gt=1,st=0;else{let wt=ct.category==="excursion"?.72:.65;gt=Math.min(1,(wt+(xt?.18:0))*mt),st=ct.defaultDash}}else if(ct.category==="team_corridor")gt=g?0:.88*mt,st=0;else{let vt=tt===ct.id,xt=this.hoverTarget?.kind==="trial_stub"&&this.hoverTarget.id===ct.id;g?gt=0:vt?(gt=1,st=0):tt?(gt=(xt?.45:.24)*mt,st=1):(gt=Math.min(1,((q?.88:.42)+(xt?.14:0))*mt),st=xt?.25:.9)}this.auxSlotAlphas[ct.slot]=gt,this.auxSlotDashes[ct.slot]=st,gt>.008&&(et=!0)}this.temporalAuxTubeMesh&&(this.temporalAuxTubeMesh.visible=et),this.temporalAuxTubeMat&&(this.temporalAuxTubeMat.uniforms.uLoopExpand.value=this.loopExpandCurrent)}this.refreshRibsVisual(),this.updatePortalsVisual(t,a,b,h,v,g,p,c);let E=t.selectedEntityId,R=E?new Set:null,C=null;for(let q=0;q<this.model.entities.length;q++){let K=this.model.entities[q];if(this.entityInActiveMask[q]=!r||sl(K,this.model,t.sliceU,o,m)?1:0,E&&K.entityId===E){C=K;for(let tt of K.stages)R.add(tt.eventId)}}let P=this.model.events,G=P.length,L=G>120?Math.max(.42,Math.min(1,Math.sqrt(160/G))):1,N=this.personMetas.length+this.orgMetas.length>150,I=Math.max(h,t.windowHalfSpan*1.45);for(let q=0;q<G;q++)this.eventInActiveMask[q]=!r||Ls(P[q],this.model,t.sliceU,o,m)?1:0;this.flareAllowed.clear();let O=u>.15?h:Math.max(.012,t.windowHalfSpan*1.45),W=-1,B=1/0,z=-1,H=1/0,J=-1,rt=1/0;for(let q=0;q<G;q++){if(r&&this.eventInActiveMask[q]===0)continue;let K=P[q],tt=Math.abs(K.u-t.sliceU);t.selectedEventId&&K.id===t.selectedEventId&&(u<=.15||tt<=h)&&this.flareAllowed.add(q),!(tt>O)&&(tt<B?(J=z,rt=H,z=W,H=B,W=q,B=tt):tt<H?(J=z,rt=H,z=q,H=tt):tt<rt&&(J=q,rt=tt))}if(W>=0&&this.flareAllowed.add(W),z>=0&&this.flareAllowed.add(z),J>=0&&this.flareAllowed.add(J),this.eventCoreMesh&&this.eventFlareMesh){let q=Math.max(.64,L),K=Math.max(.64,L),tt=this.hasTemporalVisuals?this.isTrialStubsExpanded(t):!1,et=this.trialStubMetas.length>0?new Set(this.trialStubMetas.map(ct=>ct.stub.conduitId)):null;for(let ct=0;ct<G;ct++){let it=P[ct],mt=this.eventInActiveMask[ct]===1,st=Math.abs(it.u-t.sliceU)>h,vt=st?d:1,xt=1,wt=1;if(!!(et&&et.has(it.conduitId))){let _t=!!(t.selectedTrialStubId&&(it.conduitId===t.selectedTrialStubId||it.temporalBranchId===t.selectedTrialStubId));g||!tt&&!_t?(xt=0,wt=0):_t?(xt=1,wt=1):t.selectedTrialStubId?(xt=.2*p,wt=.56*p):(xt=.72*p,wt=.82*p)}else r&&!mt&&(g?(xt=0,wt=0):v?(xt=.1*p,wt=.44*p):(xt=.28*p,wt=.74*p));if(at.set(this.eventPos[ct*3],this.eventPos[ct*3+1],this.eventPos[ct*3+2]),ae.identity(),vt<=.001||wt<=.01){Xt.set(0,0,0),Ut.compose(at,ae,Xt),this.eventCoreMesh.setMatrixAt(ct,Ut),this.eventFlareMesh.setMatrixAt(ct,Ut),this.eventRenderedMask[ct]=0,this.clippedOutEventCount++;continue}this.eventRenderedMask[ct]=1,this.visibleEventCount++;let Bt=hn(it.u,t.sliceU,t.windowHalfSpan),Vt=Math.max(0,(Bt-.12)/.88),Tt=Math.pow(Vt,2.6),D=t.selectedEventId===it.id,jt=R?R.has(it.id):!1,Gt=!!(it.fogSkipped&&!it.fogUnlocked&&!t.spoilers),Qt=(G>120?.12:.16)+Tt*.84;E&&(Qt=jt?Math.max(.75,Qt):Qt*.2),D&&(Qt=1),s&&it.isCrossWorld&&mt&&!Gt&&(Qt=Math.max(v?.96:.78,Qt)),Gt&&(Qt=Math.min(Qt,D?.68:.44)),st&&(Qt*=vt),Qt*=xt;let Mt=it.importance==="global"?1.22:it.importance==="major"?1:.78,Me=s&&it.isCrossWorld&&mt&&!Gt?v?1.28:1.14:1,kt=(D?Mt*(1.28*q):jt?Mt*((.68+Tt*.48)*q):Vt>.25?Mt*((.44+Tt*.72)*q):Mt*((G>120?.36:.46)*L))*vt*wt*Me;Xt.set(kt,kt,kt),Ut.compose(at,ae,Xt),this.eventCoreMesh.setMatrixAt(ct,Ut);let Zt=Gt?l?Gr:Vr:rv(it.lane,it.masked,t.canvasTheme);pt.copy(c).lerp(Zt,Math.min(1,Qt)),it.lane==="HARD"&&!it.masked&&!Gt&&Qt>.55&&pt.lerp(Lx,l?.34:.24),s&&it.isCrossWorld&&!it.masked&&!Gt&&mt&&pt.lerp(Ux,l?.28:.34),this.eventCoreMesh.setColorAt(ct,pt);let w=this.flareAllowed.has(ct)&&mt&&(!Gt||D)?(D?.92:Math.max(.28,Tt))*vt*(Gt?.34:1):0,$=w>.02?(.14+w*.19)*Mt*K*Me:0;Xt.set($,$,$>0?1:0),Ut.compose(at,ae,Xt),this.eventFlareMesh.setMatrixAt(ct,Ut),pt.copy(Zt).multiplyScalar(l?.85:.36+w*.46),this.eventFlareMesh.setColorAt(ct,pt)}this.eventCoreMesh.instanceMatrix.needsUpdate=!0,this.eventCoreMesh.instanceColor&&(this.eventCoreMesh.instanceColor.needsUpdate=!0),this.eventFlareMesh.instanceMatrix.needsUpdate=!0,this.eventFlareMesh.instanceColor&&(this.eventFlareMesh.instanceColor.needsUpdate=!0)}let k=(q,K)=>r?!(this.entityInActiveMask[q]===0||K>=0&&this.eventInActiveMask[K]===0):!0,Y=24,Z=12,lt=.65*.65;if(this.spotlightPersonKeep.clear(),this.spotlightOrgKeep.clear(),!E){let q=f?h:N?I:1/0,K=[];for(let it=0;it<this.personMetas.length;it++){let mt=this.personMetas[it],gt=k(mt.entityIdx,mt.eventIdx);if(r&&!gt&&(g||v))continue;let st=Math.abs(mt.u-t.sliceU);st<=q&&K.push({idx:it,d:st,inActive:gt})}K.sort((it,mt)=>Number(mt.inActive)-Number(it.inActive)||it.d-mt.d||it.idx-mt.idx);let tt=new Map;for(let it=0;it<K.length&&!(N&&this.spotlightPersonKeep.size>=Y);it++){let mt=K[it].idx,gt=this.personMetas[mt],st=tt.get(gt.entityId),vt=!1;if(st)for(let xt=0;xt<st.length;xt++){let wt=gt.x-st[xt].x,Ot=gt.y-st[xt].y,Bt=gt.z-st[xt].z;if(wt*wt+Ot*Ot+Bt*Bt<=lt){vt=!0;break}}vt||(this.spotlightPersonKeep.add(mt),st?st.push({x:gt.x,y:gt.y,z:gt.z}):tt.set(gt.entityId,[{x:gt.x,y:gt.y,z:gt.z}]))}let et=[];for(let it=0;it<this.orgMetas.length;it++){let mt=this.orgMetas[it],gt=k(mt.entityIdx,mt.eventIdx);if(r&&!gt&&(g||v))continue;let st=Math.abs(mt.u-t.sliceU);st<=q&&et.push({idx:it,d:st,inActive:gt})}et.sort((it,mt)=>Number(mt.inActive)-Number(it.inActive)||it.d-mt.d||it.idx-mt.idx);let ct=new Map;for(let it=0;it<et.length&&!(N&&this.spotlightOrgKeep.size>=Z);it++){let mt=et[it].idx,gt=this.orgMetas[mt],st=ct.get(gt.entityId),vt=!1;if(st)for(let xt=0;xt<st.length;xt++){let wt=gt.x-st[xt].x,Ot=gt.y-st[xt].y,Bt=gt.z-st[xt].z;if(wt*wt+Ot*Ot+Bt*Bt<=lt){vt=!0;break}}vt||(this.spotlightOrgKeep.add(mt),st?st.push({x:gt.x,y:gt.y,z:gt.z}):ct.set(gt.entityId,[{x:gt.x,y:gt.y,z:gt.z}]))}}if(this.personMesh){let q=Math.max(.64,L);for(let K=0;K<this.personMetas.length;K++){let tt=this.personMetas[K],et=k(tt.entityIdx,tt.eventIdx),ct=Math.abs(tt.u-t.sliceU),it=E===tt.entityId,mt=this.hoverTarget?.kind==="person"&&this.hoverTarget.id===tt.entityId&&this.hoverTarget.stageIdx===tt.stageIdx,gt=ct>h,st=!it&&gt?d:1,vt=1,xt=1;if(r&&!et&&(g||v&&!it?(vt=0,xt=0):it||(vt=.28*p,xt=.76*p)),(E?N&&!it:!this.spotlightPersonKeep.has(K))||st<=.001||xt<=.01){at.set(tt.x,tt.y,tt.z),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),this.personMesh.setMatrixAt(K,Ut);continue}this.renderedPersonIdx.add(K);let Ot=hn(tt.u,t.sliceU,t.windowHalfSpan),Bt=Math.max(0,(Ot-.12)/.88),Vt=N&&!it?Ps(1-ct/Math.max(1e-5,I)):1,Tt=(E?it?.98:Bt*.14:.2+Math.pow(Bt,1.6)*.8)*st*vt,D=mt?1.24:1,jt=(it?(1.28+Bt*.24)*Math.max(.76,L):E?.36*L:(.52+Bt*.7)*q*Vt)*D*st*xt;at.set(tt.x,tt.y,tt.z),ae.identity(),Xt.set(jt,jt,jt),Ut.compose(at,ae,Xt),this.personMesh.setMatrixAt(K,Ut);let Gt=it||mt?Fx:Nx;pt.copy(c).lerp(Gt,Math.min(1,mt?1:Tt)),this.personMesh.setColorAt(K,pt)}this.personMesh.visible=this.renderedPersonIdx.size>0,this.personMesh.instanceMatrix.needsUpdate=!0,this.personMesh.instanceColor&&(this.personMesh.instanceColor.needsUpdate=!0)}if(this.orgMesh){let q=Math.max(.64,L);for(let K=0;K<this.orgMetas.length;K++){let tt=this.orgMetas[K],et=k(tt.entityIdx,tt.eventIdx),ct=Math.abs(tt.u-t.sliceU),it=E===tt.entityId,mt=this.hoverTarget?.kind==="organization"&&this.hoverTarget.id===tt.entityId&&this.hoverTarget.stageIdx===tt.stageIdx,gt=ct>h,st=!it&&gt?d:1,vt=1,xt=1;if(r&&!et&&(g||v&&!it?(vt=0,xt=0):it||(vt=.28*p,xt=.76*p)),(E?N&&!it:!this.spotlightOrgKeep.has(K))||st<=.001||xt<=.01){at.set(tt.x,tt.y,tt.z),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),this.orgMesh.setMatrixAt(K,Ut);continue}this.renderedOrgIdx.add(K);let Ot=hn(tt.u,t.sliceU,t.windowHalfSpan),Bt=Math.max(0,(Ot-.12)/.88),Vt=N&&!it?Ps(1-ct/Math.max(1e-5,I)):1,Tt=(E?it?.98:Bt*.14:.22+Math.pow(Bt,1.6)*.78)*st*vt,D=Td(tt.scaleWeight,tt.dissolved),jt=mt?1.22:1,Gt=D*(it?1.24*Math.max(.76,L):E?.42*L:(.58+Bt*.62)*q*Vt)*jt*st*xt;if(at.set(tt.x,tt.y,tt.z),ae.setFromAxisAngle(mi,tt.u*4.5),Xt.set(Gt,Gt,Gt),Ut.compose(at,ae,Xt),this.orgMesh.setMatrixAt(K,Ut),tt.dissolved)pt.set(l?"#94a3b8":"#475569"),vt<.999&&pt.lerp(c,1-vt);else{let Qt=it||mt?Bx:Ox;pt.copy(c).lerp(Qt,Math.min(1,mt?1:Tt))}this.orgMesh.setColorAt(K,pt)}this.orgMesh.visible=this.renderedOrgIdx.size>0,this.orgMesh.instanceMatrix.needsUpdate=!0,this.orgMesh.instanceColor&&(this.orgMesh.instanceColor.needsUpdate=!0)}if(this.causalLines&&this.causalPosAttr&&this.causalColAttr&&this.causalArrowMesh){let q=this.causalPosAttr.array,K=this.causalColAttr.array,tt=l?zx:kx,et=l?Gx:Vx,ct=Math.max(.64,L),it=0,mt=0;for(let gt=0;gt<this.causalMetas.length;gt++){let st=this.causalMetas[gt],vt=!r||this.eventInActiveMask[st.fromIdx]===1,xt=!r||this.eventInActiveMask[st.toIdx]===1,wt=Math.abs(P[st.fromIdx].u-t.sliceU),Ot=Math.abs(P[st.toIdx].u-t.sliceU),Vt=wt>h||Ot>h?d:1,Tt=1;r&&(vt&&xt?Tt=1:g?Tt=0:v?Tt=st.crossConduit&&(vt||xt)?.65*p:0:st.crossConduit&&(vt||xt)?Tt=.65*p:Tt=.24*p);let D=gt*6;if(Vt<=.001||Tt<=.01){q[D]=0,q[D+1]=0,q[D+2]=0,q[D+3]=0,q[D+4]=0,q[D+5]=0,K[D]=0,K[D+1]=0,K[D+2]=0,K[D+3]=0,K[D+4]=0,K[D+5]=0,at.set(0,0,0),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt),this.causalArrowMesh.setMatrixAt(gt,Ut);continue}it++,q[D]=st.ax,q[D+1]=st.ay,q[D+2]=st.az,q[D+3]=st.bx,q[D+4]=st.by,q[D+5]=st.bz;let jt=hn(P[st.fromIdx].u,t.sliceU,t.windowHalfSpan),Gt=hn(P[st.toIdx].u,t.sliceU,t.windowHalfSpan),Qt=Math.max(jt,Gt),Mt=Math.max(0,(Qt-.12)/.88),Me=t.selectedEventId===P[st.fromIdx].id||t.selectedEventId===P[st.toIdx].id,kt=Me?1:(G>120?.08:.1)+Math.pow(Mt,1.9)*.85;E&&!Me&&(kt*=.3),kt*=Vt*Tt;let Zt=st.kind==="cause"||st.kind==="triggers"?et:tt;pt.copy(c).lerp(Zt,Math.min(1,kt)),K[D]=pt.r,K[D+1]=pt.g,K[D+2]=pt.b,K[D+3]=pt.r,K[D+4]=pt.g,K[D+5]=pt.b,at.set(st.ax+(st.bx-st.ax)*.62,st.ay+(st.by-st.ay)*.62,st.az+(st.bz-st.az)*.62),Ie.set(st.bx-st.ax,st.by-st.ay,st.bz-st.az);let U=Ie.length(),w=U>.08&&kt>(G>120?.24:.2)?(.5+kt*.6)*ct*Vt*Tt:0;w>.001&&mt++,U>1e-5?(Ie.multiplyScalar(1/U),ae.setFromUnitVectors(mi,Ie)):ae.identity(),Xt.set(w,w,w),Ut.compose(at,ae,Xt),this.causalArrowMesh.setMatrixAt(gt,Ut),this.causalArrowMesh.setColorAt(gt,pt)}this.causalLines.visible=it>0,this.causalArrowMesh.visible=mt>0,this.causalPosAttr.needsUpdate=!0,this.causalColAttr.needsUpdate=!0,this.causalArrowMesh.instanceMatrix.needsUpdate=!0,this.causalArrowMesh.instanceColor&&(this.causalArrowMesh.instanceColor.needsUpdate=!0)}if(this.partLines&&this.partPosAttr&&this.partColAttr){let q=new Set;for(let ct of this.renderedPersonIdx){let it=this.personMetas[ct];q.add(`${it.eventId}|${it.entityId}`)}for(let ct of this.renderedOrgIdx){let it=this.orgMetas[ct];q.add(`${it.eventId}|${it.entityId}`)}let K=this.partPosAttr.array,tt=this.partColAttr.array,et=0;for(let ct=0;ct<this.partMetas.length;ct++){let it=this.partMetas[ct],mt=E===it.entityId,gt=!r||this.eventInActiveMask[it.eventIdx]===1,st=this.eventRenderedMask[it.eventIdx]===1,vt=Math.abs(P[it.eventIdx].u-t.sliceU)>h,xt=Math.abs(it.u-t.sliceU)>h,Ot=vt||xt?d:1,Bt=!r||gt?1:g||v?0:.28*p,Vt=!st||!q.has(`${P[it.eventIdx].id}|${it.entityId}`)||Ot<=.001||Bt<=.01,Tt=ct*6;if(Vt){K[Tt]=0,K[Tt+1]=0,K[Tt+2]=0,K[Tt+3]=0,K[Tt+4]=0,K[Tt+5]=0,tt[Tt]=0,tt[Tt+1]=0,tt[Tt+2]=0,tt[Tt+3]=0,tt[Tt+4]=0,tt[Tt+5]=0;continue}et++,K[Tt]=it.ax,K[Tt+1]=it.ay,K[Tt+2]=it.az,K[Tt+3]=it.bx,K[Tt+4]=it.by,K[Tt+5]=it.bz;let D=hn(it.u,t.sliceU,t.windowHalfSpan),jt=Math.max(0,(D-.12)/.88),Gt=(E?mt?.88:.04:.05+Math.pow(jt,2.2)*.65)*Ot*Bt;pt.copy(c).lerp(it.color,Math.min(1,Gt)),tt[Tt]=pt.r,tt[Tt+1]=pt.g,tt[Tt+2]=pt.b,tt[Tt+3]=pt.r,tt[Tt+4]=pt.g,tt[Tt+5]=pt.b}this.partLines.visible=et>0,this.partPosAttr.needsUpdate=!0,this.partColAttr.needsUpdate=!0}this.updateSelectedTrace(C,t,g),this.rippleArcMetas.length>0&&this.updateRipplesVisual(t,b,h,v,g,p,c,n),this.hasTemporalVisuals&&this.updateTemporalFlow(this.lastTemporalFlowSec>=0?this.lastTemporalFlowSec:n,u,t,!1)}resolveFocalRippleEventId(t){if(t.selectedEventId)return t.selectedEventId;let e=rl(this.model,t.sliceU,t.focusedConduitId,t.worldFilter);if(e&&this.rippleSourceEventIds.has(e.id)&&hn(e.u,t.sliceU,t.windowHalfSpan)>=.42)return e.id;let n=Math.max(t.windowHalfSpan*1.15,.045),s=null,r=1/0;for(let o of this.rippleArcMetas){let a=o.sourceEventIdx;if(a>=0&&this.eventInActiveMask[a]===0)continue;let l=Math.abs(o.sourceU-t.sliceU);l<=n&&l<r&&(r=l,s=o.sourceEventId)}return s??(e&&hn(e.u,t.sliceU,t.windowHalfSpan)>=.42?e.id:null)}updateRipplesVisual(t,e,n,s,r,o,a,l){let c=t.showRipples!==!1,u=t.canvasTheme==="daylight";if(!c){if(this.rippleRingMesh){at.set(0,0,0),ae.identity(),Xt.set(0,0,0),Ut.compose(at,ae,Xt);let f=this.rippleArcMetas.length*4;for(let m=0;m<f;m++)this.rippleRingMesh.setMatrixAt(m,Ut);this.rippleRingMesh.instanceMatrix.needsUpdate=!0,this.rippleRingMesh.visible=!1}this.rippleBeamLines&&(this.rippleBeamLines.visible=!1);return}let h=this.resolveFocalRippleEventId(t),d=Math.max(n*1.65,.1);if(this.rippleRingMesh){let f=0;for(let m=0;m<this.rippleArcMetas.length;m++){let v=this.rippleArcMetas[m],g=m*4,p=h!==null&&v.sourceEventId===h,y=v.fromConduitId===e||v.toConduitId===e,M=v.radius==="global"?1.18:v.radius==="regional"?.96:.74,_=u?v.baseColorLight:v.baseColorDark,b=!r||v.fromConduitId===e&&Math.abs(v.sourceU-t.sliceU)<=d?y?1:s?.85:o:0,x=u&&v.sameSourceRank>0,S=u?1:v.sameSourceCount;for(let L=0;L<3;L++){let N=g+L;if(b<=.01||x){at.set(v.srcX,v.srcY,v.srcZ),Xt.set(0,0,0),Ut.compose(at,v.srcQuat,Xt),this.rippleRingMesh.setMatrixAt(N,Ut),pt.setRGB(0,0,0),this.rippleRingMesh.setColorAt(N,pt);continue}let I=(l*Kx+L/3)%1,O=I<0?I+1:I,W=1-Math.pow(1-O,1.8),B=Math.sin(O*Math.PI)*Math.pow(1-O,.55),z=p?1:s?.42:.28,H=(p?.9:s?.4:.26)*(v.isPreview?.76:1),J=.13*M,rt=Math.min(.66,v.srcTubeRadius*.56)*M,k=(J+(rt-J)*W)*z*(.68+.32*b),Y=(.42+(1-O)*.4)*(p?.95:.64),Z=B*H*b;if(k<=.01||Z<=(u?.06:.015)){at.set(v.srcX,v.srcY,v.srcZ),Xt.set(0,0,0),Ut.compose(at,v.srcQuat,Xt),this.rippleRingMesh.setMatrixAt(N,Ut),pt.setRGB(0,0,0),this.rippleRingMesh.setColorAt(N,pt);continue}f++,at.set(v.srcX,v.srcY,v.srcZ),Xt.set(k,k,Y*(u?Math.min(1,Z*1.4):1)),Ut.compose(at,v.srcQuat,Xt),this.rippleRingMesh.setMatrixAt(N,Ut),u?pt.copy(a).lerp(_,Math.min(1,.32+Z*.95)):pt.copy(_).multiplyScalar(Math.min(.85,Z)/S),this.rippleRingMesh.setColorAt(N,pt)}let E=g+3,C=!r||v.toConduitId===e&&Math.abs(v.arrivalU-t.sliceU)<=d?y?1:s?.85:o:0,P=u&&v.sameTargetRank>0,G=u?1:v.sameTargetCount;if(C<=.01||P)at.set(v.dstX,v.dstY,v.dstZ),Xt.set(0,0,0),Ut.compose(at,v.dstQuat,Xt),this.rippleRingMesh.setMatrixAt(E,Ut),pt.setRGB(0,0,0),this.rippleRingMesh.setColorAt(E,pt);else{let L=(l*vd+v.beamPhaseOffset)%1,N=L<0?L+1:L,I=.44+.56*Math.pow(Math.max(0,Math.sin(N*Math.PI)),1.5),O=p?1:s?.42:.28,W=(p?.88:s?.38:.26)*(v.isPreview?.76:1),B=Math.min(.42,v.dstTubeRadius*.36)*(.72+.28*I)*(v.radius==="global"?1.08:.94)*O,z=(.55+.35*I)*(p?.92:.68),H=I*W*C;B<=.01||H<=.015?(at.set(v.dstX,v.dstY,v.dstZ),Xt.set(0,0,0),Ut.compose(at,v.dstQuat,Xt),this.rippleRingMesh.setMatrixAt(E,Ut),pt.setRGB(0,0,0),this.rippleRingMesh.setColorAt(E,pt)):(f++,at.set(v.dstX,v.dstY,v.dstZ),Xt.set(B,B,z),Ut.compose(at,v.dstQuat,Xt),this.rippleRingMesh.setMatrixAt(E,Ut),u?pt.copy(a).lerp(_,Math.min(1,.35+H*.95)):pt.copy(_).multiplyScalar(Math.min(.86,H)/G),this.rippleRingMesh.setColorAt(E,pt))}}this.rippleRingMesh.visible=f>0,this.rippleRingMesh.instanceMatrix.needsUpdate=!0,this.rippleRingMesh.instanceColor&&(this.rippleRingMesh.instanceColor.needsUpdate=!0)}if(this.rippleBeamLines&&this.rippleBeamPosAttr&&this.rippleBeamColAttr){let f=this.rippleBeamPosAttr.array,m=this.rippleBeamColAttr.array,v=this.rippleBeamBasePos,g=this.rippleBeamVertT,p=0;for(let y of this.rippleArcMetas){let M=y.beamVertStart,_=M+y.beamVertCount,A=M*3,b=_*3,x=h!==null&&y.sourceEventId===h,S=y.fromConduitId===e||y.toConduitId===e,E=y.fromConduitId===e&&y.toConduitId===e,R=1;if(r){let N=Math.abs(y.sourceU-t.sliceU)<=d||Math.abs(y.arrivalU-t.sliceU)<=d;R=E&&N?1:0}else s?R=x?1:.42:x?R=S?1:Math.max(.55,o):R=S?.22:.22*o;if(R<=.01){f.fill(0,A,b),m.fill(0,A,b);continue}let C=R*(y.isPreview?.84:1);p++;let P=u?y.baseColorLight:y.baseColorDark,G=(l*vd+y.beamPhaseOffset)%1,L=G<0?G+1:G;for(let N=M;N<_;N++){let I=N*3;f[I]=v[I],f[I+1]=v[I+1],f[I+2]=v[I+2];let O=g[N],W=Math.abs(O-L),B=Math.min(W,1-W),z=Math.exp(-B*B*42),H=.78+.22*Math.sin(O*Math.PI);if(x)if(pt.copy(P),u)pt.copy(a).lerp(P,Math.min(1,(.72+z*.28)*C));else{pt.lerp(qx,z*.62);let J=(.74+z*.36)*H*C;pt.multiplyScalar(Math.min(1,J))}else{let J=C*(.85+.28*z)*H;pt.copy(a).lerp(P,Math.min(1,J))}m[I]=pt.r,m[I+1]=pt.g,m[I+2]=pt.b}}this.rippleBeamLines.visible=p>0,this.rippleBeamPosAttr.needsUpdate=!0,this.rippleBeamColAttr.needsUpdate=!0}}updatePortalsVisual(t,e,n,s,r,o,a,l){if(this.portalRingMesh&&this.portalRingMetas.length>0){let c=0,u=e?.mergeTo?.conduitId??null,h=e?.forkFrom?.conduitId??null;for(let d=0;d<this.portalRingMetas.length;d++){let f=this.portalRingMetas[d],m=f.conduitId===n||f.otherConduitId===n||u!==null&&f.conduitId===u&&f.kind==="full_merge"||h!==null&&f.conduitId===h&&f.kind==="split"||f.kind==="save_anchor"&&h!==null&&f.conduitId===h,v=1,g=1;if(o){let p=Math.abs(f.u-t.sliceU)<=Math.max(s*1.65,.08);(!(f.conduitId===n||u!==null&&f.conduitId===u&&f.kind==="full_merge"&&f.otherConduitId===n||h!==null&&f.conduitId===h&&f.kind==="split"&&f.otherConduitId===n)||!p)&&(v=0,g=0)}else r?(v=1.08,g=1):m||(v=.9*Math.max(.25,a),g=.36*a);f.kind==="save_anchor"&&v>.01&&this.hoverTarget?.kind==="loop_anchor"&&f.linkId===`save_anchor:${this.hoverTarget.id}`&&(v*=1.08,g=1),at.set(f.x,f.y,f.z),v<=.01?Xt.set(0,0,0):(c++,Xt.set(f.radius*v,f.radius*v,f.thicknessScale*v)),Ut.compose(at,f.quat,Xt),this.portalRingMesh.setMatrixAt(d,Ut),pt.copy(l).lerp(f.baseColor,Math.min(1,g)),this.portalRingMesh.setColorAt(d,pt)}this.portalRingMesh.visible=c>0,this.portalRingMesh.instanceMatrix.needsUpdate=!0,this.portalRingMesh.instanceColor&&(this.portalRingMesh.instanceColor.needsUpdate=!0)}if(this.portalLines&&this.portalLinePosAttr&&this.portalLineColAttr&&this.portalLineMetas.length>0){let c=this.portalLinePosAttr.array,u=this.portalLineColAttr.array,h=this.portalLineBasePos,d=this.portalLineBaseCol,f=0;for(let m of this.portalLineMetas){let v=m.fromConduitId===n||m.toConduitId===n,g=m.vertStart*3,p=(m.vertStart+m.vertCount)*3,y=1;if(o?y=0:r?y=1:v?y=a:y=.34*a,y<=.01){c.fill(0,g,p),u.fill(0,g,p);continue}f++;for(let M=g;M<p;M+=3)c[M]=h[M],c[M+1]=h[M+1],c[M+2]=h[M+2],u[M]=l.r+(d[M]-l.r)*y,u[M+1]=l.g+(d[M+1]-l.g)*y,u[M+2]=l.b+(d[M+2]-l.b)*y}this.portalLines.visible=f>0,this.portalLinePosAttr.needsUpdate=!0,this.portalLineColAttr.needsUpdate=!0}}updateSelectedTrace(t,e,n){if(!this.traceLine||!this.traceMat||!this.activeStageHalo||!this.activeStageHaloMat)return;if(!t||!t.stages.length){this.traceLine.visible=!1,this.activeStageHalo.visible=!1,this.lastSelectedTraceEntity=null;return}if(n&&!sl(t,this.model,e.sliceU,e.focusedConduitId,e.worldFilter)){this.traceLine.visible=!1,this.activeStageHalo.visible=!1;return}if(this.lastSelectedTraceEntity!==t.entityId){this.lastSelectedTraceEntity=t.entityId;let l=t.stages,c=80,h=(l.length<=c?l:Array.from({length:c},(d,f)=>l[Math.round(f/(c-1)*(l.length-1))])).map(d=>{let f=Qe(d.u,d.angle,d.rad,this.conduitById(d.conduitId));return new F(f.x,f.y,f.z)});if(h.length>=2){let f=new Pn(h).getPoints(Math.min(220,Math.max(28,h.length*10))),m=this.traceLine.geometry,v=new ye().setFromPoints(f);this.traceLine.geometry=v,this.traceLine.computeLineDistances(),m.dispose(),this.traceMat.color.set(t.kind==="organization"?il:nl)}}this.traceLine.visible=t.stages.length>=2;let s=Math.max(0,Math.min(t.stages.length-1,e.selectedStageIdx>=0?e.selectedStageIdx:Nc(t,e.sliceU))),r=t.stages[s],o=Qe(r.u,r.angle,r.rad,this.conduitById(r.conduitId));this.activeStageHalo.position.set(o.x,o.y,o.z),this.activeStageHaloMat.color.set(t.kind==="organization"?il:nl);let a=t.kind==="organization"?Td(r.scaleWeight??26,!!r.dissolved)*1.15:1;this.activeStageHalo.scale.set(a,a,a),this.activeStageHalo.visible=!0}pickAt(t,e,n,s,r,o,a=this.lastAxialBlend){let l=null,c=1/0,u=19,h=o.windowHalfSpan*1.15,d=a>.25,f=this.isMultiWorldScene(),m=this.hasMultipleConduits(),v=m&&a>.35,g=Wr(this.model,o),p=(M,_,A,b,x,S=u)=>{if(Fs.set(M,_,A).project(r),Fs.z<-1||Fs.z>1)return;let E=(Fs.x*.5+.5)*n,R=(-Fs.y*.5+.5)*s,C=Math.hypot(E-t,R-e);if(C>S)return;let P=C+Fs.z*3.5+b;P<c&&(c=P,l=x())},y=(M,_)=>{if(!f)return"";if(_){let b=this.model.conduits.find(x=>x.worldKey===_&&!x.forkFrom);if(b)return b.label}return this.conduitByIdExact(M)?.label??""};for(let M=0;M<this.model.events.length;M++){if(this.eventRenderedMask[M]===0)continue;let _=this.model.events[M];if(d&&Math.abs(_.u-o.sliceU)>h)continue;let A=!m||Ls(_,this.model,o.sliceU,g,o.worldFilter);if(v&&!A)continue;let x=(1-hn(_.u,o.sliceU,o.windowHalfSpan))*6+(A?0:2.2);p(this.eventPos[M*3],this.eventPos[M*3+1],this.eventPos[M*3+2],x,()=>{let S=!!(_.fogSkipped&&!_.fogUnlocked&&!o.spoilers),E=f?_.isCrossWorld?"\u8DE8\u754C":y(_.conduitId,_.worldKey):"";return{kind:"event",id:_.id,title:S?"\uFF3B\u8FF7\u96FE\u672A\u6253\u542C \xB7 \u5DF2\u5165\u8D26\uFF3D":_.title,subtitle:E?`${E} \xB7 ${_.when}`:_.when,u:_.u,tick:_.tick,stageIdx:0,eventIdx:M,conduitId:_.conduitId}})}for(let M=0;M<this.personMetas.length;M++){if(!this.renderedPersonIdx.has(M))continue;let _=this.personMetas[M],A=o.selectedEntityId===_.entityId;if(d&&!A&&Math.abs(_.u-o.sliceU)>h)continue;let b=!m||this.entityInActiveMask[_.entityIdx]===1&&(_.eventIdx<0||this.eventInActiveMask[_.eventIdx]===1);if(v&&!b)continue;let x=hn(_.u,o.sliceU,o.windowHalfSpan);if(!A&&x<.2)continue;let S=(A?-2.5:(1-x)*5)+(b?0:2.2);p(_.x,_.y,_.z,S,()=>({kind:"person",id:_.entityId,title:_.name,subtitle:`\u89D2\u8272 \xB7 ${_.when}`,u:_.u,tick:_.tick,stageIdx:_.stageIdx,entityIdx:_.entityIdx,conduitId:_.conduitId}))}for(let M=0;M<this.orgMetas.length;M++){if(!this.renderedOrgIdx.has(M))continue;let _=this.orgMetas[M],A=o.selectedEntityId===_.entityId;if(d&&!A&&Math.abs(_.u-o.sliceU)>h)continue;let b=!m||this.entityInActiveMask[_.entityIdx]===1&&(_.eventIdx<0||this.eventInActiveMask[_.eventIdx]===1);if(v&&!b)continue;let x=hn(_.u,o.sliceU,o.windowHalfSpan);if(!A&&x<.2)continue;let S=(A?-2.5:(1-x)*4.5)+(b?0:2.2);p(_.x,_.y,_.z,S,()=>({kind:"organization",id:_.entityId,title:_.name,subtitle:`\u7EC4\u7EC7 \xB7 \u89C4\u6A21 ${Math.round(_.scaleWeight)} \xB7 ${_.when}`,u:_.u,tick:_.tick,stageIdx:_.stageIdx,entityIdx:_.entityIdx,conduitId:_.conduitId}))}if(this.hasTemporalVisuals&&!v){let M=this.loopExpandCurrent,_=1-M;for(let b of this.trialStubMetas){if((this.auxSlotAlphas[b.auxSlot]??0)<=.02)continue;let x=o.selectedTrialStubId===b.stub.id;Wc(b,M,at);let S=()=>({kind:"trial_stub",id:b.stub.id,title:b.stub.label||`\u7B2C ${b.stub.attemptNo} \u5468\u76EE \xB7 \u8BD5\u9519\u6B8B\u679D`,subtitle:b.stub.cause?b.stub.cause.slice(0,48):"\u6B62\u6B65\u70B9 \u2715 \u2192 \u77AC\u56DE\u5B89\u5168\u951A\u70B9",u:b.stub.endU,tick:b.stub.endTick,stageIdx:0,conduitId:b.stub.conduitId});p(at.x,at.y,at.z,x?-3:-1.5,S,22);let E=this.auxTubeMetas.find(R=>R.slot===b.auxSlot);if(E)for(let R of E.pickSamples)p(R.x-R.dx*_,R.y-R.dy*_,R.z-R.dz*_,1.8,S,18)}let A=this.isTrialStubsExpanded(o);for(let b of this.saveAnchorMetas)p(b.pos.x,b.pos.y,b.pos.z,2.6,()=>({kind:"loop_anchor",id:b.anchor.id,title:`\u2605 ${b.anchor.label||"\u5B89\u5168\u5B58\u6863\u951A\u70B9"}`,subtitle:b.anchor.loopCount>0?`\u5DF2\u8BD5\u9519 ${b.anchor.loopCount} \u6B21 \xB7 \u70B9\u51FB${A?"\u6298\u53E0":"\u5C55\u5F00"}\u8BD5\u9519\u6B8B\u679D`:"\u5B89\u5168\u5B58\u6863\u951A\u70B9",u:b.anchor.u,tick:b.anchor.tick,stageIdx:0,conduitId:b.anchor.conduitId}),22);for(let b of this.auxTubeMetas)if(!(b.category!=="rewind_ghost"&&b.category!=="excursion")&&!(!b.conduitId||(this.auxSlotAlphas[b.slot]??0)<=.04))for(let x of b.pickSamples)p(x.x,x.y,x.z,6.5,()=>({kind:"conduit",id:b.conduitId,title:b.category==="excursion"?`\u{1F300} ${b.label}`:`\u{1F47B} ${b.label}`,subtitle:b.category==="excursion"?"\u8FC7\u5F80\u6E38\u5386\u652F\u7BA1 \xB7 \u70B9\u51FB\u5207\u6362\u805A\u7126":"\u65E7\u7EBF\u6B8B\u5F71\u7BA1 \xB7 \u70B9\u51FB\u5207\u6362\u805A\u7126",u:x.u,tick:Br(this.model,x.u),stageIdx:0,conduitId:b.conduitId}),18)}return l}getSelectedEntityPrimaryPos(t,e){if(!t.selectedEntityId)return null;let n=this.model.entities.find(a=>a.entityId===t.selectedEntityId);if(!n||!n.stages.length||this.isMultiWorldScene()&&this.lastAxialBlend>.35&&!sl(n,this.model,t.sliceU,t.focusedConduitId,t.worldFilter))return null;let s=Math.max(0,Math.min(n.stages.length-1,t.selectedStageIdx>=0?t.selectedStageIdx:Nc(n,t.sliceU))),r=n.stages[s],o=Qe(r.u,r.angle,r.rad,this.conduitById(r.conduitId));return e.set(o.x,o.y,o.z),{name:n.name,colorHex:n.colorHex,when:r.when}}getEndCapPositions(t,e,n){let s=n?On(this.model,n.sliceU,Wr(this.model,n))??this.primaryConduit():this.primaryConduit();if(s&&Zi(s.kind)){let c=s.forkFrom?.conduitId??s.mergeTo?.conduitId??"main",u=this.conduitByIdExact(c);s=u&&!Zi(u.kind)?u:this.primaryConduit()}let r=s?.spinePoints[0]?.u??0,o=s?.spinePoints[s.spinePoints.length-1]?.u??1,a=xe(r,s),l=xe(o,s);t.set(a.x,a.y,a.z),e.set(l.x,l.y,l.z)}getConduitStartCapPosition(t,e){let n=this.conduitByIdExact(t);if(!n||n.spinePoints.length<2)return!1;let s=xe(n.spinePoints[0].u,n);return e.set(s.x,s.y,s.z),!0}getConduitEndCapPosition(t,e){let n=this.conduitByIdExact(t);if(!n||n.spinePoints.length<2)return!1;let s=xe(n.spinePoints[n.spinePoints.length-1].u,n);return e.set(s.x,s.y,s.z),!0}getConduitForkLandingPosition(t,e){let n=this.conduitByIdExact(t);if(!n||!n.forkFrom)return!1;let s=this.conduitByIdExact(n.forkFrom.conduitId)??this.primaryConduit();if(!s||s.spinePoints.length<2)return!1;let r=Fe(n.forkFrom.atU,s),o=xe(r,s);return e.set(o.x,o.y,o.z),!0}getTransitCorridorMidpoint(t,e){let n=this.transitCorridorMetas.find(s=>s.corridor.id===t);return n?(dn(n,.5,e),!0):!1}getTrialStubTipPosition(t,e){let n=this.trialStubMetas.find(s=>s.stub.id===t);return n?(Wc(n,this.loopExpandCurrent,e),!0):!1}getSaveAnchorPosition(t,e){let n=this.saveAnchorMetas.find(s=>s.anchor.id===t);return n?(e.copy(n.pos),!0):!1}getFogSegmentMidpoint(t,e){let n=this.fogSegmentConduitMap.get(t);if(!n)return!1;let s=this.conduitById(n.conduitId);if(!s)return!1;let r=Fe((n.fromU+n.toU)*.5,s),o=xe(r,s);return e.set(o.x,o.y,o.z),!0}dispose(){this.traceLine&&this.traceLine.geometry.dispose();for(let t of this.disposables)try{t.dispose()}catch{}this.disposables.length=0,this.conduitMeshes.clear(),this.conduitMats.clear(),this.conduitEntries.length=0,this.auxTubeMetas.length=0,this.auxRibMetas.length=0,this.transitCorridorMetas.length=0,this.trialStubMetas.length=0,this.saveAnchorMetas.length=0,this.fogSegmentConduitMap.clear(),this.temporalAuxTubeMesh=null,this.temporalAuxTubeMat=null,this.temporalArcLines=null,this.temporalArcBasePos=new Float32Array(0),this.temporalArcPosAttr=null,this.temporalArcColAttr=null,this.temporalArcMat=null,this.temporalOrbMesh=null,this.temporalOrbMat=null,this.temporalMarkerMesh=null,this.temporalMarkerMat=null,this.portalRingMetas.length=0,this.portalLineMetas.length=0,this.rippleArcMetas.length=0,this.rippleSourceEventIds.clear(),this.rippleRingMesh=null,this.rippleRingMat=null,this.rippleBeamLines=null,this.rippleBeamPosAttr=null,this.rippleBeamColAttr=null,this.rippleBeamMat=null,this.rippleBeamBasePos=new Float32Array(0),this.rippleBeamVertT=new Float32Array(0),this.conduitVisMap.clear(),this.conduitClipMinMap.clear(),this.conduitClipMaxMap.clear(),this.conduitDimBeforeMap.clear(),this.conduitDimAfterMap.clear(),this.conduitDimFactorMap.clear(),this.root.clear()}};function Cd(i,t){return t.timeAxisKind==="order"?`\u7B2C ${Math.max(1,Math.round(i)+1)} \u5E55`:`D${Math.floor((Number.isFinite(i)?i:0)/1440)}`}function Id(i,t){let e=Number.isFinite(i)?i:0;if(t.timeAxisKind==="order")return`\u7B2C ${Math.max(1,Math.round(e)+1)} \u5E55`;let n=Math.floor(e/1440),s=t.origin;if(s&&Number.isFinite(s.y)&&Number.isFinite(s.m)&&Number.isFinite(s.d)){let r=new Date(Date.UTC(s.y,s.m-1,s.d)+n*864e5),o=r.getUTCFullYear(),a=String(r.getUTCMonth()+1).padStart(2,"0"),l=String(r.getUTCDate()).padStart(2,"0");return`${o}-${a}-${l}`}return`D${n}`}function av(i,t){if(t.focusedConduitId){let n=i.conduits.find(s=>s.id===t.focusedConduitId);if(n&&(n.kind==="ghost"||n.kind==="trial"))return n.id}let e=t.worldFilter;if(e&&e!=="all"&&e!=="cross"){let n=i.conduits.find(s=>s.id===e||s.worldKey===e);if(n)return n.id}return t.focusedConduitId}function lv(i,t){let e=i.filter(d=>!d.isPreview),n=e.length===0,s=n?i:e,r=[],o=new Set,a=0,l=!0;for(let d of s){let f=(d.targetWorldLabel||"").trim();f&&!o.has(f)&&(o.add(f),r.push(f));let m=d.radius==="global"?2:d.radius==="regional"?1:0;m>a&&(a=m),d.linkKind!=="high_tier_leak"&&(l=!1)}let c=r.length===0?`${s.length} \u754C`:r.length===1?wn(r[0],8):`${wn(r[0],6)}\u7B49 ${r.length} \u754C`,u=a>=2?"\u5168\u5883\u5DE8\u53D8":a===1?"\u533A\u57DF\u9707\u8361":"\u5C40\u90E8\u6CE2\u53CA";if(n)return{text:wn(`\u26A1 \u9884\u8BA1\u8DE8\u754C\u6CE2\u53CA\uFF1A${c}\uFF08\u5267\u900F\u9884\u89C8\uFF09`,30),color:t?"#6d28d9":"#c4b5fd"};let h=l?t?"#7e22ce":"#d8b4fe":a>=2?t?"#b45309":"#fde68a":a===1?t?"#0e7490":"#67e8f9":t?"#0369a1":"#7dd3fc";return{text:wn(`\u26A1 \u8DE8\u754C\u6CE2\u53CA\uFF1A${c} \xB7 ${u}`,26),color:h}}var Le=new F,Rd=new F;function wn(i,t){return i.length>t?`${i.slice(0,t-1)}\u2026`:i}function cv(i,t){for(let e of i)if(!(t.x1<e.x0||t.x0>e.x1||t.y1<e.y0||t.y0>e.y1))return!0;return!1}function uv(i,t,e){if(!t.isMultiWorld||t.conduits.length<=1)return;if(i.isCrossWorld)return{color:e?"#d97706":"#fbbf24",label:"\u8DE8\u754C",isCross:!0};let n;if(i.worldKey&&(n=t.conduits.find(s=>s.worldKey===i.worldKey&&!s.forkFrom)??t.conduits.find(s=>s.worldKey===i.worldKey)),n||(n=t.conduits.find(s=>s.id===i.conduitId)??t.conduits[0]),!!n)return{color:n.colorHex||(e?"#0284c7":"#38bdf8"),label:wn(n.label||n.id,8)}}var ul=class{canvas;ctx;width=1;height=1;lastPlacedBoxes=[];lastPlacedLabels=[];hitRegions=[];constructor(t){this.canvas=document.createElement("canvas"),this.canvas.className="st3d-hud-canvas",this.canvas.setAttribute("aria-hidden","true"),t.appendChild(this.canvas),this.ctx=this.canvas.getContext("2d")}getPlacedBoxes(){return this.lastPlacedBoxes}getPlacedLabels(){return this.lastPlacedLabels}getInteractiveRegions(){return this.hitRegions}pickAt(t,e){for(let s=0;s<this.hitRegions.length;s++){let r=this.hitRegions[s];if(t>=r.box.x0-3&&t<=r.box.x1+3&&e>=r.box.y0-3&&e<=r.box.y1+3)return r}return null}resize(t,e){this.width=Math.max(1,t),this.height=Math.max(1,e);let n=Math.min(2,window.devicePixelRatio||1);this.canvas.width=Math.round(this.width*n),this.canvas.height=Math.round(this.height*n),this.canvas.style.width=`${this.width}px`,this.canvas.style.height=`${this.height}px`,this.ctx&&this.ctx.setTransform(n,0,0,n,0,0)}render(t,e,n,s,r){let o=this.ctx;if(!o)return;let a=this.width,l=this.height;o.clearRect(0,0,a,l),this.lastPlacedBoxes=[],this.lastPlacedLabels=[],this.hitRegions=[];let c=s.canvasTheme==="daylight",u=!!(e.isMultiWorld&&e.conduits.length>1),h=u||e.conduits.length>1,d=av(e,s),f=44,m=l-58,v=14,g=a-14;if(m<=f+20||g<=v+40)return;let p=[],y=(I,O,W,B)=>{if(B.alpha<=.08)return null;let z=`${B.bold?"600":"500"} 11.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`,H='600 9.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',J='500 10px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';o.font=z;let rt=o.measureText(W).width,k=B.worldBadge,Y=0;k&&(o.font=H,Y=o.measureText(k.label).width+10);let Z=B.rippleSummary,lt=Math.max(120,Math.min(280,g-v)),q=Z?.text??"",K=0;if(Z){o.font=J;let Bt=Math.max(80,lt-16);for(K=o.measureText(q).width;K>Bt&&q.length>6;)q=`${q.slice(0,-2)}\u2026`,K=o.measureText(q).width}let tt=k?Math.max(rt+16,Y+18):rt+16,et=Z?Math.min(lt,Math.max(tt,K+16)):tt,ct=Z?k?48:38:k?32:22,it=B.isFocal?12:8,mt=B.isFocal?12:8,gt=B.altOffsetY!==void 0?[B.offsetY??-26,B.altOffsetY]:[B.offsetY??-26],st=0,vt=0,xt=null,wt=null;for(let Bt of gt){let Vt=Math.max(v,Math.min(g-et,I-et*.5)),Tt=Math.max(f,Math.min(m-ct,O+Bt)),D={x0:Vt-it,y0:Tt-mt,x1:Vt+et+it,y1:Tt+ct+mt};if(!cv(p,D)){st=Vt,vt=Tt,xt=D,wt={x0:Vt,y0:Tt,x1:Vt+et,y1:Tt+ct};break}}if(!xt||!wt)return null;p.push(xt),this.lastPlacedBoxes.push(wt),this.lastPlacedLabels.push({text:W,box:wt}),o.save(),o.globalAlpha=B.alpha,o.fillStyle=c?"rgba(255, 255, 255, 0.88)":"rgba(11, 18, 34, 0.84)",o.strokeStyle=B.accent,o.lineWidth=B.clickable?1.35:1,o.beginPath();let Ot=6;if(o.moveTo(st+Ot,vt),o.arcTo(st+et,vt,st+et,vt+ct,Ot),o.arcTo(st+et,vt+ct,st,vt+ct,Ot),o.arcTo(st,vt+ct,st,vt,Ot),o.arcTo(st,vt,st+et,vt,Ot),o.closePath(),o.fill(),o.stroke(),k){let Bt=st+et-7,Vt=vt+8;o.font=H,o.textAlign="right",o.textBaseline="middle",o.fillStyle=k.isCross?c?"#b45309":"#fde68a":c?"#334155":"#cbd5e1";let Tt=o.measureText(k.label).width;o.fillText(k.label,Bt,Vt),o.beginPath(),o.arc(Bt-Tt-5.5,Vt-.3,2.7,0,Math.PI*2),o.fillStyle=k.color,o.fill(),o.font=z,o.fillStyle=c?"#0f172a":"#f1f5f9",o.textAlign="left",o.textBaseline="middle",o.fillText(W,st+8,vt+22)}else o.font=z,o.fillStyle=c?"#0f172a":"#f1f5f9",o.textAlign="left",o.textBaseline="middle",o.fillText(W,st+8,Z?vt+11.5:vt+ct*.5+.5);if(Z){let Bt=k?vt+31:vt+21;o.strokeStyle=c?"rgba(100, 116, 139, 0.24)":"rgba(148, 163, 184, 0.22)",o.lineWidth=.75,o.beginPath(),o.moveTo(st+7,Bt),o.lineTo(st+et-7,Bt),o.stroke(),o.font=J,o.fillStyle=Z.color,o.textAlign="left",o.textBaseline="middle",o.fillText(q,st+8,k?vt+39.5:vt+29.5)}return o.restore(),wt},M=I=>(I.project(t),I.z<-1||I.z>1?null:{x:(I.x*.5+.5)*a,y:(-I.y*.5+.5)*l}),_=n.getSelectedEntityPrimaryPos(s,Le);if(_){let I=M(Le);I&&y(I.x,I.y,`\u2726 ${wn(_.name,14)} \xB7 ${wn(_.when,12)}`,{accent:_.colorHex,alpha:.96,bold:!0,offsetY:-30})}let A=Math.max(0,1-r*1.55);if(s.selectedTrialStubId&&e.trialStubs?.length&&A>.12){let I=e.trialStubs.find(O=>O.id===s.selectedTrialStubId);if(I&&n.getTrialStubTipPosition(I.id,Le)){let O=M(Le);if(O){let W=Cd(I.endTick,e),B=y(O.x,O.y,`#${I.attemptNo} \u9635\u4EA1\u4E8E ${W} \u2715\uFF08\u77AC\u56DE\u951A\u70B9\uFF09`,{accent:I.colorHex||"#fb7185",alpha:Math.min(.98,A*1.15),bold:!0,isFocal:!0,offsetY:-28,altOffsetY:16,clickable:!0});B&&this.hitRegions.push({kind:"trial_stub",id:I.id,title:I.label||`\u7B2C ${I.attemptNo} \u5468\u76EE`,subtitle:I.cause||"\u6B62\u6B65\u70B9 \u2715 \u2192 \u77AC\u56DE\u5B89\u5168\u951A\u70B9",u:I.endU,tick:I.endTick,conduitId:I.conduitId,box:B})}}}if(e.saveAnchors?.length&&A>.14){let I=n.isTrialStubsExpanded(s),O=c?"#d97706":"#fbbf24",W=a<540?1:2,B=0;for(let z of e.saveAnchors){if(B>=W)break;if(!n.getSaveAnchorPosition(z.id,Le))continue;let H=M(Le);if(!H)continue;let J=e.trialStubs?e.trialStubs.filter(k=>k.anchorId===z.id).length:0,rt=Math.max(z.loopCount||0,J,e.saveAnchors.length===1?e.trialStubs?.length??0:0);if(!I&&rt>0){let k=y(H.x,H.y,`\u2605 \u5B89\u5168\u951A\u70B9 \xB7 \xD7${rt} \u6B21\u56DE\u5F52\uFF08\u70B9\u6B64\u5C55\u5F00\uFF09`,{accent:O,alpha:A*.96,bold:!0,offsetY:20,altOffsetY:-30,clickable:!0});k&&(B++,this.hitRegions.push({kind:"loop_anchor",id:z.id,title:`\u2605 ${z.label||"\u5B89\u5168\u5B58\u6863\u951A\u70B9"}`,subtitle:`\u5DF2\u8BD5\u9519 ${rt} \u6B21 \xB7 \u70B9\u51FB\u5C55\u5F00\u8BD5\u9519\u6B8B\u679D`,u:z.u,tick:z.tick,conduitId:z.conduitId,box:k}))}else if(I&&rt>0&&!s.selectedTrialStubId){let k=y(H.x,H.y,`\u2605 \u5B89\u5168\u951A\u70B9 \xB7 \xD7${rt} \u6B21\u56DE\u5F52\uFF08\u70B9\u6B64\u6298\u53E0\uFF09`,{accent:O,alpha:A*.86,offsetY:22,altOffsetY:-30,clickable:!0});k&&(B++,this.hitRegions.push({kind:"loop_anchor",id:z.id,title:`\u2605 ${z.label||"\u5B89\u5168\u5B58\u6863\u951A\u70B9"}`,subtitle:`\u5DF2\u8BD5\u9519 ${rt} \u6B21 \xB7 \u70B9\u51FB\u6298\u53E0\u8BD5\u9519\u6B8B\u679D`,u:z.u,tick:z.tick,conduitId:z.conduitId,box:k}))}else rt===0&&y(H.x,H.y,`\u2605 ${wn(z.label||"\u5B89\u5168\u951A\u70B9",12)}`,{accent:O,alpha:A*.86,offsetY:20,altOffsetY:-28})&&B++}}if(A>.14&&e.hasTemporalBranches){let I=e.conduits.filter(B=>B.kind==="ghost"&&B.subKind!=="excursion"),O=a<540?1:2,W=0;for(let B of I){if(W>=O)break;let z=d===B.id,H=A*(z?.98:.9),J=A*(z?.9:.96),rt=Id(B.endTick,e),k=Id(B.anchorTick,e);if(n.getConduitEndCapPosition(B.id,Le)){let Y=M(Le);Y&&y(Y.x,Y.y,`\u65E7\u7EBF\u51FA\u53D1\u70B9 \xB7 ${rt}\uFF08\u5DF2\u5C01\u5B58\uFF09`,{accent:c?"#7e22ce":"#c084fc",alpha:H,bold:!0,offsetY:-30,altOffsetY:16})}if(n.getConduitForkLandingPosition(B.id,Le)){let Y=M(Le);Y&&y(Y.x,Y.y,`\u2605 \u65B0\u7EBF\u91CD\u542F\u843D\u70B9 \xB7 ${k}`,{accent:c?"#0284c7":"#38bdf8",alpha:J,bold:!0,offsetY:22,altOffsetY:-32})}W++}}let b=s.windowHalfSpan*1.15,x=r>.001?Math.max(0,1-r*1.35):1,S=h&&r>.35,E=[];for(let I=0;I<e.events.length;I++){let O=e.events[I],W=s.selectedEventId===O.id,B=!h||Ls(O,e,s.sliceU,d,s.worldFilter);if(h&&!B&&(S||!W))continue;let z=Math.abs(O.u-s.sliceU)>b;if(z&&x<=.08)continue;let H=hn(O.u,s.sliceU,s.windowHalfSpan);!W&&H<.54||E.push({idx:I,focus:H,selected:W,outFactor:z?x:1,inActive:B})}E.sort((I,O)=>Number(O.selected)-Number(I.selected)||Number(O.inActive)-Number(I.inActive)||O.focus-I.focus);let C=u&&s.showRipples!==!1&&!!e.rippleArcs?.length?new Map:null;if(C&&e.rippleArcs)for(let I of e.rippleArcs){let O=C.get(I.sourceEventId);O||(O=[],C.set(I.sourceEventId,O)),O.push(I)}let P=0,G=a<540?1:3,L=null;for(let I of E){if(P>=G)break;let O=e.events[I.idx];n.getEventWorldPosition(I.idx,Le);let W=M(Le);if(!W)continue;let B=I.selected||P===0;if(!B&&L){let K=Math.abs(W.x-L.x),tt=Math.abs(W.y-L.y);if(K<122&&tt<76)continue}let z=!!(O.fogSkipped&&!O.fogUnlocked&&!s.spoilers),H=z?c?"#64748b":"#94a3b8":O.masked?"#64748b":O.lane==="HARD"?"#f59e0b":"#38bdf8",J=z?"\uFF3B\u8FF7\u96FE\u672A\u6253\u542C \xB7 \u5DF2\u5165\u8D26\uFF3D":O.masked?"\u672A\u6765\u4E8B\u4EF6\u5DF2\u9690\u85CF":wn(O.title,16),rt=I.selected?.96:Math.min(.92,(I.focus-.35)*1.45),k=u?uv(O,e,c):void 0,Y=B&&!O.masked&&!z&&C?C.get(O.id):void 0,Z=Y?.length?lv(Y,c):void 0,lt=Z?k?-56:-44:k?-36:-26,q=y(W.x,W.y,J,{accent:H,alpha:rt*I.outFactor,bold:B,isFocal:B,offsetY:lt,altOffsetY:B?void 0:18,worldBadge:k,rippleSummary:Z});q&&(P++,B&&(L={x:(q.x0+q.x1)*.5,y:(q.y0+q.y1)*.5},Z&&a>=540&&(G=2)))}if(e.transitCorridors?.length&&A>.14){let I=0,O=a<540?1:2;for(let W of e.transitCorridors){if(I>=O)break;if(!n.getTransitCorridorMidpoint(W.id,Le))continue;let B=M(Le);if(!B)continue;let z=Math.max(W.travelerEntityIds?.length||0,W.travelerNames?.length||0,W.travelerColors?.length||0),H;W.kind==="future_jump"?H=W.isTeam&&z>1?`\u524D\u5411\u8DC3\u8FC1\u5149\u5ECA\uFF08${z} \u4EBA\uFF09 \u25B8`:"\u524D\u5411\u8DC3\u8FC1\u5149\u5ECA \u25B8":W.kind==="excursion"?H=W.isTeam&&z>1?`\u{1F300} \u56E2\u961F\u6E38\u5386\u5149\u5ECA\uFF08${z} \u4EBA\uFF09`:"\u{1F300} \u8FC7\u5F80\u6E38\u5386\u5F27":H=W.isTeam&&z>1?`\u25C0 \u56E2\u961F\u8DC3\u8FC1\u5149\u5ECA\uFF08${z} \u4EBA\uFF09`:"\u25C0 \u5355\u4EBA\u9006\u6D41\u5F27";let J=W.colorHex||(W.kind==="future_jump"?"#f59e0b":W.kind==="excursion"?"#06b6d4":"#c084fc");y(B.x,B.y,H,{accent:J,alpha:A*.92,offsetY:-22,altOffsetY:16})&&I++}}if(e.trialStubs?.length&&n.isTrialStubsExpanded(s)&&A>.14){let I=a<540?2:5,O=0;for(let W of e.trialStubs){if(O>=I)break;if(W.id===s.selectedTrialStubId||!n.getTrialStubTipPosition(W.id,Le))continue;let B=M(Le);if(!B)continue;let z=Cd(W.endTick,e),H=y(B.x,B.y,`#${W.attemptNo} ${z} \u2715`,{accent:W.colorHex||"#fb7185",alpha:(s.selectedTrialStubId?.45:.9)*A,offsetY:-18,altOffsetY:14,clickable:!0});H&&(O++,this.hitRegions.push({kind:"trial_stub",id:W.id,title:W.label||`\u7B2C ${W.attemptNo} \u5468\u76EE`,subtitle:W.cause||"\u6B62\u6B65\u70B9 \u2715 \u2192 \u77AC\u56DE\u5B89\u5168\u951A\u70B9",u:W.endU,tick:W.endTick,conduitId:W.conduitId,box:H}))}}if(!s.spoilers&&e.fogSegments?.length&&A>.14){let I=c?"#64748b":"#94a3b8",O=0,W=a<540?1:2;for(let B of e.fogSegments){if(O>=W)break;if(B.totalEvents>0&&B.revealedCount>=B.totalEvents||!n.getFogSegmentMidpoint(B.id,Le))continue;let z=M(Le);if(!z)continue;y(z.x,z.y,"\u7F3A\u5E2D\u6BB5\u5DF2\u5B8C\u6574\u5165\u8D26\uFF08\u76F2\u73A9\u8FF7\u96FE\u4E2D\uFF09",{accent:I,alpha:A*.88,offsetY:22,altOffsetY:-24})&&O++}}let N=Math.max(0,1-r*1.6)*.82;if(N>.12&&e.events.length>0){let I=h?On(e,s.sliceU,d)??e.conduits[0]:e.conduits[0];if(I&&(I.kind==="ghost"||I.kind==="trial")){let z=I.forkFrom?.conduitId??I.mergeTo?.conduitId??"main";I=e.conduits.find(J=>J.id===z&&J.kind!=="ghost"&&J.kind!=="trial")??e.conduits.find(J=>J.kind!=="ghost"&&J.kind!=="trial")??e.conduits[0]}let O=u&&I?.colorHex?I.colorHex:c?"#0284c7":"#38bdf8";n.getEndCapPositions(Le,Rd,s);let W=M(Le);W&&y(W.x,W.y,`\u25CF \u8D77\u70B9 \xB7 ${wn(e.startLabel,14)}`,{accent:O,alpha:N,offsetY:16});let B=M(Rd);if(B&&y(B.x,B.y,`${wn(e.endLabel,14)} \xB7 \u672A\u6765 \u25B6`,{accent:O,alpha:N,offsetY:-28}),u&&a>=480){let z=I?.id??"main";for(let H of e.conduits){if(H.id===z||H.forkFrom||H.kind==="ghost"||H.kind==="trial"||!n.getConduitStartCapPosition(H.id,Le))continue;let J=M(Le);J&&y(J.x,J.y,`\u25CF ${wn(H.label||H.id,10)}`,{accent:H.colorHex||O,alpha:N*.72,offsetY:14})}}}}destroy(){this.canvas.remove()}};var hv=396057,dv=15791868;function JM(){try{let i=document.createElement("canvas"),t=i.getContext("webgl2")||i.getContext("webgl");if(!t)return!1;let e=t.getExtension("WEBGL_lose_context");return e&&e.loseContext(),!0}catch{return!1}}function QM(i,t,e,n){let s=t,r={...e},o=!1,a=!1,l=0,c=0,u=0,h=60,d=performance.now(),f=d,m=!0,v="",g=Math.max(160,i.clientWidth||640),p=Math.max(160,i.clientHeight||420),y=new ja({antialias:!0,alpha:!1,powerPreference:"high-performance",preserveDrawingBuffer:!1});y.setPixelRatio(Math.min(2,window.devicePixelRatio||1)),y.setSize(g,p,!1),y.domElement.className="st3d-gl-canvas",y.domElement.tabIndex=0,y.domElement.setAttribute("role","application"),y.domElement.setAttribute("aria-label","3D \u65F6\u7A7A\u6D41\u7BA1\u89C6\u56FE"),i.appendChild(y.domElement);let M=new ir,_=kr(s.events.length),A=new br(16777215,.34),b=new yr(14216447,1451074,.62),x=new bs(16774628,1.55);x.position.set(18,28,22);let S=new bs(8246268,.85);S.position.set(-22,-10,-18),M.add(A,b,x,S);let E=Y=>{let Z=Y==="daylight",lt=Z?dv:hv;M.background=new yt(lt);let K=(Z?.015:.017)/Math.pow(_,.92);M.fog=new nr(lt,K),A.intensity=Z?.56:.34,b.intensity=Z?.88:.62,b.groundColor.set(Z?9741240:1451074),x.intensity=Z?1.45:1.55,S.intensity=Z?.62:.85};E(r.canvasTheme);let R=new en(42,g/p,.04,Math.max(1200,_*180)),C=new Yr(s,r.canvasTheme),P=0;M.add(C.root),C.applyVisualState(r,0,Jn);let G=new ul(i);G.resize(g,p);let L=()=>{let Y=r.focusedConduitId,Z=Y?s.conduits.find(lt=>lt.id===Y):void 0;if(!Z||Z.kind!=="ghost"&&Z.kind!=="trial"){let lt=r.worldFilter;lt&&lt!=="all"&&lt!=="cross"&&(Y=s.conduits.find(q=>q.id===lt||q.worldKey===lt)?.id??r.focusedConduitId)}return On(s,r.sliceU,Y)??s.conduits.find(lt=>lt.id===Y)??s.conduits[0]??null},N=(Y,Z,lt,q,K)=>{let tt=G.pickAt(Y,Z);return tt?{kind:tt.kind,id:tt.id,title:tt.title,subtitle:tt.subtitle,u:tt.u,tick:tt.tick,stageIdx:0,conduitId:tt.conduitId}:C.pickAt(Y,Z,lt,q,R,r,K)},I=new ol(R,y.domElement,{onUserInteract:()=>{m=!0},onStatus:(Y,Z,lt)=>{n.onCameraStatus?.(Y,Z,lt)},onPointerMove:(Y,Z,lt)=>{if(lt||a||o){v&&(v="",n.onHoverChange?.(null));return}let q=y.domElement.getBoundingClientRect(),K=Y-q.left,tt=Z-q.top,et=N(K,tt,q.width||g,q.height||p,I.getAxialBlend()),ct=et?`${et.kind}:${et.id}:${et.stageIdx}`:"";y.domElement.style.cursor=et?"pointer":"grab",ct!==v?(v=ct,C.setHoverTarget(et?{kind:et.kind,id:et.id,stageIdx:et.stageIdx}:null),P=I.getAxialBlend(),C.applyVisualState(r,P),m=!0,n.onHoverChange?.(et?{kind:et.kind,id:et.id,title:et.title,subtitle:et.subtitle,x:K,y:tt}:null)):et&&n.onHoverChange?.({kind:et.kind,id:et.id,title:et.title,subtitle:et.subtitle,x:K,y:tt})},onPointerLeave:()=>{v&&(v="",C.setHoverTarget(null),P=I.getAxialBlend(),C.applyVisualState(r,P),m=!0,n.onHoverChange?.(null))},onClick:(Y,Z)=>{if(a||o)return;let lt=y.domElement.getBoundingClientRect(),q=Y-lt.left,K=Z-lt.top,tt=I.getAxialBlend(),et=N(q,K,lt.width||g,lt.height||p,tt);if(!et){if(r.selectedEntityId||r.selectedEventId||r.selectedTrialStubId){let ct=!!r.selectedTrialStubId;r={...r,selectedEntityId:null,selectedEventId:null,selectedTrialStubId:null},P=tt,C.applyVisualState(r,tt),m=!0,ct&&n.onSelectTrialStub?.(null),n.onSelectEntity(null,0,r.sliceU,Br(s,r.sliceU))}return}if(et.kind==="loop_anchor"){let ct=!C.isTrialStubsExpanded(r);r={...r,trialStubsExpanded:ct,...ct?{}:{selectedTrialStubId:null}},P=tt,C.applyVisualState(r,tt),m=!0,n.onToggleTrialStubsExpanded?.();return}if(et.kind==="trial_stub"){r={...r,selectedTrialStubId:et.id,trialStubsExpanded:!0},P=tt,C.applyVisualState(r,tt),m=!0,n.onSelectTrialStub?.(et.id);return}if(et.kind==="conduit"){let ct=et.id!==r.focusedConduitId;r={...r,focusedConduitId:et.id,selectedTrialStubId:null},P=tt,C.applyVisualState(r,tt),ct&&I.focusConduit(r.sliceU,L(),!1),m=!0,n.onFocusConduit?.(et.id);return}if(et.kind==="event"){let it=(s.isMultiWorld||s.conduits.length>1)&&!!et.conduitId&&et.conduitId?et.conduitId:r.focusedConduitId,mt=it!==r.focusedConduitId,gt=!!r.selectedTrialStubId;r={...r,sliceU:et.u,selectedEventId:et.id,selectedTrialStubId:null,focusedConduitId:it},P=tt,C.applyVisualState(r,tt),mt&&I.focusConduit(r.sliceU,L(),!1),m=!0,gt&&n.onSelectTrialStub?.(null),n.onSelectEvent(et.id,et.u,et.tick)}else{let it=(s.isMultiWorld||s.conduits.length>1)&&!!et.conduitId&&et.conduitId?et.conduitId:r.focusedConduitId,mt=it!==r.focusedConduitId,gt=!!r.selectedTrialStubId;r={...r,sliceU:et.u,selectedEntityId:et.id,selectedStageIdx:et.stageIdx,selectedTrialStubId:null,focusedConduitId:it},P=tt,C.applyVisualState(r,tt),mt&&I.focusConduit(r.sliceU,L(),!1),m=!0,gt&&n.onSelectTrialStub?.(null),n.onSelectEntity(et.id,et.stageIdx,et.u,et.tick)}}});I.setOptions({autoAxisAlign:r.autoAxisAlign,followSlice:r.followSlice}),I.setConduitLengthScale(_),I.resetCamera(r.sliceU,L(),!0);let O=Y=>{Y.preventDefault(),a=!0,n.onContextLost?.("webglcontextlost")},W=()=>{a=!1,m=!0};y.domElement.addEventListener("webglcontextlost",O,!1),y.domElement.addEventListener("webglcontextrestored",W,!1);let B=()=>{if(o)return;let Y=Math.max(160,i.clientWidth||g),Z=Math.max(160,i.clientHeight||p);Y===g&&Z===p||(g=Y,p=Z,R.aspect=g/p,R.updateProjectionMatrix(),y.setSize(g,p,!1),G.resize(g,p),m=!0)},z=null;typeof ResizeObserver<"u"&&(z=new ResizeObserver(()=>B()),z.observe(i));let H=()=>!!(s.isMultiWorld&&s.conduits.length>1&&s.rippleArcs?.length&&r.showRipples!==!1&&C.hasActiveRipples(r)),J=()=>C.hasActiveTemporalAnims(r),rt=(Y,Z=!1,lt)=>{if(o||a)return;let q=Math.min(.05,Math.max(.001,(Y-d)/1e3));d=Y;let K=(Y-f)/1e3,tt=H(),et=J(),ct=lt!==void 0?lt:Jn+K;if(r.playing){let gt=Math.max(.004,Math.min(.055,.055/Math.pow(_,.78))),st=r.sliceU+q*gt;st>.995&&(st=.015),r.sliceU=st,P=I.getAxialBlend(),C.applyVisualState(r,P,ct);let vt=rl(s,st,r.focusedConduitId,r.worldFilter);n.onSliceChange(st,Br(s,st),vt?.id??null),m=!0}let it=I.update(q,r.sliceU,L()),mt=I.getAxialBlend();if(Math.abs(mt-P)>.002&&(P=mt,C.applyVisualState(r,mt,ct),m=!0),C.updateFlow(K,mt,ct),(et||Z||m||it)&&C.updateTemporalFlow(lt!==void 0?lt:K,mt,r,lt!==void 0),Z||m||it||r.playing||tt||et||c%2===0){let gt=performance.now();y.render(M,R),G.render(R,s,C,r,mt),u=performance.now()-gt,c++,m=!1;let st=1e3/Math.max(1,q*1e3);h=h*.85+Math.min(120,st)*.15}},k=Y=>{o||(rt(Y,!1),l=window.requestAnimationFrame(k))};return rt(performance.now(),!0,Jn),l=window.requestAnimationFrame(k),{updateModel(Y){o||(s=Y,s.conduits.some(Z=>Z.id===r.focusedConduitId)||(r={...r,focusedConduitId:s.conduits[0]?.id??"main"}),r.selectedTrialStubId&&!s.trialStubs?.some(Z=>Z.id===r.selectedTrialStubId)&&(r={...r,selectedTrialStubId:null}),_=kr(s.events.length),R.far=Math.max(1200,_*180),R.updateProjectionMatrix(),E(r.canvasTheme),I.setConduitLengthScale(_),M.remove(C.root),C.dispose(),C=new Yr(s,r.canvasTheme),M.add(C.root),P=I.getAxialBlend(),C.applyVisualState(r,P,Jn),C.updateTemporalFlow(Jn,P,r,!0),I.focusSlice(r.sliceU,L(),!1),m=!0)},updateState(Y){if(o)return;let Z=r.focusedConduitId,lt=r.worldFilter,q=r.sliceU,K=Y.canvasTheme!==void 0&&Y.canvasTheme!==r.canvasTheme;r={...r,...Y,...Y.spoilers!==void 0?{spoilers:Y.spoilers}:{},...Y.trialStubsExpanded!==void 0?{trialStubsExpanded:Y.trialStubsExpanded}:{},...Y.selectedTrialStubId!==void 0?{selectedTrialStubId:Y.selectedTrialStubId}:{}},K&&(E(r.canvasTheme),C.applyTheme(r.canvasTheme)),I.setOptions({autoAxisAlign:r.autoAxisAlign,followSlice:r.followSlice}),P=I.getAxialBlend(),C.applyVisualState(r,P);let tt=r.focusedConduitId!==Z,et=r.worldFilter!==lt;tt||et?I.focusConduit(r.sliceU,L(),!1):Y.sliceU!==void 0&&Math.abs(r.sliceU-q)>1e-5&&r.followSlice&&I.focusSlice(r.sliceU,L(),!1),m=!0},toggleAxialView(){let Y=I.toggleAxialView();return m=!0,Y},resetCamera(){I.resetCamera(r.sliceU,L(),!1),m=!0},focusSliceU(Y,Z=!1){r.sliceU=Math.max(0,Math.min(1,Y)),P=I.getAxialBlend(),C.applyVisualState(r,P),I.focusSlice(r.sliceU,L(),Z),m=!0},getCameraSnapshot(){return I.getSnapshot()},restoreCameraSnapshot(Y){o||(I.restoreSnapshot(Y,r.sliceU,L()),P=I.getAxialBlend(),C.applyVisualState(r,P),m=!0)},resize:B,renderNow(){let Y=I.getAxialBlend();P=Y,C.applyVisualState(r,Y,Jn),rt(performance.now(),!0,Jn)},getStats(){let Y=C.getCounts();return{drawCalls:y.info.render.calls,fps:Math.round(h*10)/10,lastFrameMs:Math.round(u*100)/100,renderCount:c,eventCount:Y.eventCount,entityInstanceCount:Y.entityInstanceCount,edgeCount:Y.edgeCount,webglAvailable:!0,contextLost:a,axialBlend:Y.axialBlend,visibleEventCount:Y.visibleEventCount,clippedOutEventCount:Y.clippedOutEventCount,renderedPersonCount:Y.renderedPersonCount,renderedOrgCount:Y.renderedOrgCount,hudBoxes:G.getPlacedBoxes(),hudLabels:G.getPlacedLabels()}},destroy(){if(!o){o=!0,l&&(window.cancelAnimationFrame(l),l=0),z&&(z.disconnect(),z=null),y.domElement.removeEventListener("webglcontextlost",O,!1),y.domElement.removeEventListener("webglcontextrestored",W,!1),I.destroy(),G.destroy(),M.remove(C.root),C.dispose(),y.dispose();try{y.forceContextLoss()}catch{}y.domElement.remove()}}}}export{JM as isWebGLSupported,QM as mountSpacetime3D};
