export const DRAGON_GIRL_SKELETON=[
{name:"root",parent:null,x:0,y:0},{name:"pelvis",parent:"root",x:0,y:0},{name:"spine",parent:"pelvis",x:0,y:-34},{name:"neck",parent:"spine",x:0,y:-24},{name:"head",parent:"neck",x:0,y:-20},{name:"ear-left",parent:"head",x:-46,y:12,rotation:-20},{name:"ear-right",parent:"head",x:46,y:12,rotation:20},{name:"horn-left",parent:"head",x:-27,y:-48,rotation:-16},{name:"horn-right",parent:"head",x:27,y:-48,rotation:16},{name:"arm-left",parent:"spine",x:-28,y:-10,rotation:-12},{name:"arm-right",parent:"spine",x:28,y:-10,rotation:12}
];
const identity=()=>({x:0,y:0,rotation:0,scaleX:1,scaleY:1});
export class SkeletonRig{
constructor(definitions=DRAGON_GIRL_SKELETON){this.definitions=definitions.map(x=>({...x}));this.bones=new Map();for(const item of this.definitions){if(!item.name||this.bones.has(item.name))throw Error(`Duplicate or empty bone: ${item.name}`);this.bones.set(item.name,{name:item.name,parent:item.parent??null,local:{...identity(),...item}})}for(const bone of this.bones.values())if(bone.parent&&!this.bones.has(bone.parent))throw Error(`Missing parent bone: ${bone.parent}`);this.validateAcyclic()}
validateAcyclic(){const visited=new Set(),visiting=new Set();const visit=name=>{if(visiting.has(name))throw Error(`Skeleton cycle at bone: ${name}`);if(visited.has(name))return;visiting.add(name);const parent=this.bones.get(name).parent;if(parent)visit(parent);visiting.delete(name);visited.add(name)};for(const name of this.bones.keys())visit(name)}
setLocal(name,transform={}){const bone=this.bones.get(name);if(!bone)return false;for(const key of ["x","y","rotation","scaleX","scaleY"])if(transform[key]!==undefined){if(!Number.isFinite(transform[key]))throw TypeError(`Invalid ${key} for bone ${name}`);bone.local[key]=transform[key]}return true}
getLocal(name){const bone=this.bones.get(name);return bone?{...bone.local}:null}
getWorld(name){const bone=this.bones.get(name);if(!bone)return null;const l=bone.local;if(!bone.parent)return {...l};const p=this.getWorld(bone.parent),a=p.rotation*Math.PI/180,px=l.x*p.scaleX,py=l.y*p.scaleY;return{x:p.x+px*Math.cos(a)-py*Math.sin(a),y:p.y+px*Math.sin(a)+py*Math.cos(a),rotation:p.rotation+l.rotation,scaleX:p.scaleX*l.scaleX,scaleY:p.scaleY*l.scaleY}}
reset(){for(const bone of this.bones.values()){const def=this.definitions.find(x=>x.name===bone.name);bone.local={...identity(),...def}}}
}
