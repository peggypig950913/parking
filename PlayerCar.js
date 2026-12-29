import * as THREE from "three";
export class PlayerCar{
 constructor(scene,pos,color=0x28bfe0){this.group=new THREE.Group();this.group.position.copy(pos);this.speed=0;this.parked=false;this.parkingLevel=1;this.wheels=[];
  const body=new THREE.Mesh(new THREE.BoxGeometry(2.05,.62,4),new THREE.MeshStandardMaterial({color,metalness:.72,roughness:.25}));body.position.y=.62;body.castShadow=true;this.group.add(body);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.55,.68,1.8),new THREE.MeshStandardMaterial({color:0x102e43,metalness:.5,roughness:.18,transparent:true,opacity:.18}));cabin.position.set(0,1.2,-.2);this.group.add(cabin);
  const glass=new THREE.Mesh(new THREE.BoxGeometry(1.42,.48,.06),new THREE.MeshBasicMaterial({color:0x76eaff,transparent:true,opacity:.22}));glass.position.set(0,1.24,.72);this.group.add(glass);
  const dashboard=new THREE.Mesh(new THREE.BoxGeometry(1.72,.22,.62),new THREE.MeshStandardMaterial({color:0x111f2a,metalness:.45,roughness:.35}));dashboard.position.set(0,.88,1.05);this.group.add(dashboard);
  const display=new THREE.Mesh(new THREE.BoxGeometry(.55,.16,.025),new THREE.MeshStandardMaterial({color:0x38e2df,emissive:0x146e78}));display.position.set(0,1.01,1.1);this.group.add(display);
  const steeringWheel=new THREE.Mesh(new THREE.TorusGeometry(.31,.045,10,28),new THREE.MeshStandardMaterial({color:0x101820,metalness:.55,roughness:.3}));steeringWheel.position.set(0,.84,.48);this.group.add(steeringWheel);this.steeringWheel=steeringWheel;
  for(const x of [-.72,.72]){
   const pillar=new THREE.Mesh(new THREE.BoxGeometry(.09,.72,.11),new THREE.MeshStandardMaterial({color:0x17384b}));pillar.position.set(x,1.2,.65);this.group.add(pillar);
  }
  const roof=new THREE.Mesh(new THREE.BoxGeometry(1.55,.1,1.35),new THREE.MeshStandardMaterial({color:0x17384b,metalness:.35,roughness:.28}));roof.position.set(0,1.58,-.34);this.group.add(roof);
  const seat=new THREE.Mesh(new THREE.BoxGeometry(.82,.85,.58),new THREE.MeshStandardMaterial({color:0x142a37,roughness:.7}));seat.position.set(0,.96,-.95);this.group.add(seat);
  const light=new THREE.Mesh(new THREE.BoxGeometry(1.55,.12,.08),new THREE.MeshBasicMaterial({color:0xc8fbff}));light.position.set(0,.72,2.02);this.group.add(light);
  const wg=new THREE.CylinderGeometry(.38,.38,.22,16),wm=new THREE.MeshStandardMaterial({color:0x071018});for(const x of [-1,1])for(const z of [-1.25,1.25]){const w=new THREE.Mesh(wg,wm);w.rotation.z=Math.PI/2;w.position.set(x,.38,z);this.group.add(w);this.wheels.push(w);}scene.add(this.group);
 }
 update(dt,k){if(this.parked)return;const f=k.w||k.arrowup,r=k.s||k.arrowdown,l=k.a||k.arrowleft,rt=k.d||k.arrowright,b=k[" "];
  if(f)this.speed=Math.min(this.speed+7*dt,8);else if(r)this.speed=Math.max(this.speed-7*dt,-3.5);else this.speed*=Math.pow(.95,dt*60);if(b)this.speed*=Math.pow(.7,dt*60);
  const steer=(l?1:0)-(rt?1:0);if(Math.abs(this.speed)>.12){this.group.rotation.y+=steer*dt*(this.speed>=0?1:-1)*1.45*Math.min(1,Math.abs(this.speed)/2.5);const dir=new THREE.Vector3(Math.sin(this.group.rotation.y),0,Math.cos(this.group.rotation.y));this.group.position.addScaledVector(dir,this.speed*dt);}
  this.steeringWheel.rotation.z=THREE.MathUtils.damp(this.steeringWheel.rotation.z,steer*.42,.12,dt);
  this.group.position.x=THREE.MathUtils.clamp(this.group.position.x,-24,32);this.group.position.z=THREE.MathUtils.clamp(this.group.position.z,-24,62);this.wheels.forEach(w=>w.rotation.x+=this.speed*dt*1.5);
 }
}
