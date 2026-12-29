import * as THREE from "three";
function cube(scene,x,y,z,sx,sy,sz,color,emissive=0){
 const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),new THREE.MeshStandardMaterial({color,roughness:.68,metalness:.18,emissive}));
 m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m;
}
function slotSignal(scene,x,y,z){
 cube(scene,x,y+.38,z,.12,.76,.12,0x58717d);
 const light=new THREE.Mesh(new THREE.SphereGeometry(.19,12,10),new THREE.MeshStandardMaterial({color:0x48f1be,emissive:0x176b4d,emissiveIntensity:1.6}));
 light.position.set(x,y+.84,z);light.castShadow=true;scene.add(light);return light;
}
export function buildParkingWorld(scene){
 scene.add(new THREE.HemisphereLight(0x9bdcff,0x172333,2));
 const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(-12,25,15);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);scene.add(sun);
 cube(scene,0,-.35,0,52,.5,50,0x172b3a);cube(scene,-26,2,0,.7,4,50,0x173c50);cube(scene,26,2,-23,.7,4,4,0x173c50);cube(scene,26,2,-2,.7,4,24,0x173c50);cube(scene,26,2,21,.7,4,8,0x173c50);cube(scene,0,2,-25,52,4,.7,0x173c50);
 const neon=new THREE.MeshBasicMaterial({color:0x35dfff});[[0,4.05,-25,52,.06,.06],[0,4.05,25,52,.06,.06],[-26,4.05,0,.06,.06,50],[26,4.05,-23,.06,.06,4],[26,4.05,-2,.06,.06,24],[26,4.05,21,.06,.06,8]].forEach(([x,y,z,sx,sy,sz])=>{let m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),neon);m.position.set(x,y,z);scene.add(m);});
 cube(scene,0,-.05,0,8,.08,48,0x293e4d);
 const lane=new THREE.MeshBasicMaterial({color:0x62dff1});for(let z=-17;z<=17;z+=4){let d=new THREE.Mesh(new THREE.BoxGeometry(.12,.03,1.6),lane);d.position.set(0,.02,z);scene.add(d);}
 const firstLevelGroup=new THREE.Group();firstLevelGroup.name="first-level-parking";scene.add(firstLevelGroup);
 scene.userData.firstLevelGroup=firstLevelGroup;
 const slots=[];
 for(const side of [-1,1])for(let i=0;i<6;i++){
  const z=-14+i*5.3,x=side*9.2;cube(firstLevelGroup,x,-.02,z,7.1,.06,4.5,0x1c3544);
  const edges=[[-3.55,-2.2],[3.55,-2.2],[-3.55,2.2],[3.55,2.2]];
  edges.forEach(([dx,dz])=>cube(firstLevelGroup,x+dx,.04,z+dz,.08,.025,.08,0x49eacb));
  cube(firstLevelGroup,x,.045,z-2.18,7.05,.03,.07,0x43d9f0);
  const id=slots.length+1;const charger=[3,6,9,12].includes(id);
  if(charger){
   const mark=new THREE.Mesh(new THREE.BoxGeometry(1.1,.035,1.1),new THREE.MeshBasicMaterial({color:0x39e8a6}));mark.position.set(x,.09,z);firstLevelGroup.add(mark);
   cube(firstLevelGroup,x+2.55,.8,z-1.25,.35,1.55,.35,0x145c55,0x0a3b31);
   cube(firstLevelGroup,x+2.55,1.45,z-1.25,.52,.24,.52,0x48f1be,0x1b9a72);
   const plug=new THREE.Mesh(new THREE.TorusGeometry(.16,.045,8,18),new THREE.MeshBasicMaterial({color:0x7affc7}));plug.position.set(x+2.55,1.1,z-.98);firstLevelGroup.add(plug);
  }
  slots.push({id,x,z,level:1,floorY:0,occupied:false,player:false,charger,signalLight:slotSignal(firstLevelGroup,x+2.8,.08,z-2.45)});
 }
 const accessibleMark=(x,z,parent=scene)=>{
  const mark=new THREE.Mesh(new THREE.CircleGeometry(.65,24),new THREE.MeshBasicMaterial({color:0x3e9bff}));
  mark.rotation.x=-Math.PI/2;mark.position.set(x,.09,z);parent.add(mark);
  const symbol=new THREE.Mesh(new THREE.BoxGeometry(.12,.025,.75),new THREE.MeshBasicMaterial({color:0xffffff}));
  symbol.position.set(x,.11,z);parent.add(symbol);
 };
 const addMechanicalLift=(id,x,z,level,floorY,upperSlotId,lowerSlotId,parent=scene)=>{
  const mechanicalPosition={x,z};
  cube(parent,x,floorY-.02,z,7.1,.06,4.5,0x1c3544);
  for(const [dx,dz] of [[-3.55,-2.2],[3.55,-2.2],[-3.55,2.2],[3.55,2.2]])cube(parent,x+dx,floorY+.04,z+dz,.08,.025,.08,0xffbd55);
  const liftGroup=new THREE.Group();liftGroup.position.set(x,floorY,z);parent.add(liftGroup);
  cube(liftGroup,0,.08,0,6.6,.16,4.1,0x536d7a);
  for(const px of [-3.35,3.35])for(const pz of [-2,2])cube(parent,x+px,floorY+1.8,z+pz,.16,3.6,.16,0x6cb6cc);
  const liftIndicator=cube(liftGroup,0,.22,-2.12,1.1,.12,.12,0xffbd55,0x754000);
  const lift={id,group:liftGroup,indicator:liftIndicator,baseY:floorY,upperSlotId,lowerSlotId};
  (scene.userData.mechanicalLifts??=[]).push(lift);
  for(const [slotId,mechanicalLevel] of [[upperSlotId,"upper"],[lowerSlotId,"lower"]]){
   slots.push({id:slotId,x,z,level,floorY,occupied:false,player:false,charger:false,mechanical:true,mechanicalLevel,mechanicalGroup:id,signalLight:slotSignal(parent,x+2.8,floorY+.08,z-2.45)});
  }
 };
 addMechanicalLift("ground-lift",-18.2,-14,1,0,13,17,firstLevelGroup);
 for(const [id,x,z] of [[14,18.2,-14],[15,18.2,-8.7],[16,18.2,-3.4]]){
  cube(firstLevelGroup,x,-.02,z,7.1,.06,4.5,0x1c3544);
  for(const [dx,dz] of [[-3.55,-2.2],[3.55,-2.2],[-3.55,2.2],[3.55,2.2]])cube(firstLevelGroup,x+dx,.04,z+dz,.08,.025,.08,0x49eacb);
  cube(firstLevelGroup,x,.045,z-2.18,7.05,.03,.07,0x43d9f0);
  accessibleMark(x,z,firstLevelGroup);
  if(id===16){
   const mark=new THREE.Mesh(new THREE.BoxGeometry(1.1,.035,1.1),new THREE.MeshBasicMaterial({color:0x39e8a6}));mark.position.set(x,.12,z);firstLevelGroup.add(mark);
   cube(firstLevelGroup,x+2.55,.8,z-1.25,.35,1.55,.35,0x145c55,0x0a3b31);
   cube(firstLevelGroup,x+2.55,1.45,z-1.25,.52,.24,.52,0x48f1be,0x1b9a72);
  }
  slots.push({id,x,z,level:1,floorY:0,occupied:false,player:false,charger:false,accessible:true,signalLight:slotSignal(firstLevelGroup,x+2.8,.08,z-2.45)});
  if(id===16)slots[slots.length-1].charger=true;
 }
 // Floors 2-4 share one layout; flight b joins floor b to floor b+1.
 const H=4.7,TOP=4,upper={};scene.userData.upperGroups=upper;
 scene.userData.levelTwoRamp={x:28.8,startZ:14,endZ:-20,height:H,floors:TOP,roadHalfWidth:3.6,railOffset:3.15,railThickness:.18};
 for(let level=2;level<=TOP;level++){
  const y=H*(level-1),group=new THREE.Group();scene.add(group);upper[level]=group;
  cube(group,0,y-.27,0,52,.54,50,0x294352);cube(group,0,y+.04,0,51.2,.035,49.2,0x203846);
  for(const x of [-24,24])for(const z of [-22,22])cube(group,x,y-H/2,z,.5,H,.5,0x456877);
  cube(group,-25.9,y+.6,0,.2,1.1,50,0x173c50,0x0a2a3a);
  for(const z of [-24.9,24.9])cube(group,0,y+.6,z,52,1.1,.2,0x173c50,0x0a2a3a);
  const c=document.createElement("canvas");c.width=512;c.height=128;const g=c.getContext("2d");
  g.fillStyle="#082637";g.fillRect(0,0,512,128);g.fillStyle="#67f3d0";g.font="bold 60px sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText(`LEVEL 0${level}`,256,64);
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(8,2),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true}));
  sign.rotation.x=-Math.PI/2;sign.position.set(0,y+.08,-22.3);group.add(sign);
  const first=level===2?18:level===3?32:46;
  for(let n=0;n<12;n++){
   const z=-14+(n%6)*5.3,x=n<6?-9.2:9.2,charger=n%3===2;
   cube(group,x,y+.02,z,7.1,.06,4.5,0x1c3544);cube(group,x,y+.085,z-2.18,7.05,.03,.07,0x43d9f0);
   if(charger){cube(group,x,y+.13,z,1.1,.035,1.1,0x39e8a6);cube(group,x+2.55,y+.8,z-1.25,.35,1.55,.35,0x145c55,0x0a3b31);}
   slots.push({id:first+n,x,z,level,floorY:y,occupied:false,player:false,charger,signalLight:slotSignal(group,x+2.8,y+.08,z-2.45)});
  }
  addMechanicalLift(`level-${level}-lift`,-18.2,-2,level,y,level===2?30:first+12,level===2?31:first+13,group);
  // Eased ramp from the floor below, with a landing at each end.
  const base=y-H,parent=level===2?scene:upper[level-1],ease=t=>H*t*t*(3-2*t);
  cube(parent,28.8,base-.17,13,8,.34,2,0x344c5c);cube(group,28.8,y-.17,-19,8,.34,2,0x344c5c);
  for(let i=0;i<40;i++){
   const z0=14-34*i/40,z1=14-34*(i+1)/40,y0=ease(i/40),y1=ease((i+1)/40),part=new THREE.Group();
   part.position.set(28.8,base+(y0+y1)/2,(z0+z1)/2);part.rotation.x=Math.atan2(y1-y0,z0-z1);parent.add(part);
   cube(part,0,-.17,0,7.2,.34,.89,0x344c5c);
   if(z0<=12&&z1>=-18)for(const x of [-3.15,3.15])cube(part,x,.54,0,.18,.7,.89,0x3fe7ff,0x14566c);
  }
 }
 // Indoor restrooms are placed along the expanded lot's east edge, clear of the parking bays.
 cube(scene,23,1.65,4,4.2,3.3,6.2,0x214657);
 cube(scene,23,3.35,4,4.35,.18,6.35,0x35dfff,0x105066);
 cube(scene,20.86,1.25,4,.12,2.1,1.35,0x83dff0);
 const restroomCanvas=document.createElement("canvas");restroomCanvas.width=512;restroomCanvas.height=192;
 const restroomContext=restroomCanvas.getContext("2d");restroomContext.fillStyle="#0d5267";restroomContext.fillRect(0,0,512,192);
 restroomContext.fillStyle="#efffff";restroomContext.font="bold 60px sans-serif";restroomContext.textAlign="center";restroomContext.textBaseline="middle";restroomContext.fillText("RESTROOM  廁所",256,96);
 const restroomSign=new THREE.Mesh(new THREE.PlaneGeometry(1.7,.64),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(restroomCanvas)}));
 restroomSign.rotation.y=Math.PI/2;restroomSign.position.set(20.83,2.65,4);scene.add(restroomSign);
 for(const [x,z] of [[22.45,3.1],[23.55,3.1]])cube(scene,x,.95,z,.65,1.45,.12,0x86c8d6);
 // Outdoor approach road and smart-city streetscape beyond the entrance.
 cube(scene,0,-.36,44,40,.45,52,0x172b3a);
 cube(scene,0,-.08,44,18,.08,52,0x202d39);
 cube(scene,-10,-.12,44,2,.12,52,0x657987);cube(scene,10,-.12,44,2,.12,52,0x657987);
 const roadLine=new THREE.MeshBasicMaterial({color:0xd4e6ee});
 for(let z=22;z<69;z+=6){const line=new THREE.Mesh(new THREE.BoxGeometry(.16,.025,2.8),roadLine);line.position.set(0,.015,z);scene.add(line);}
 // Sidewalks, curb lights and landscaping.
 for(const x of [-13,13]){
  cube(scene,x,-.05,44,3,.18,52,0x344b58);
  for(let z=27;z<67;z+=12){
   cube(scene,x,-.05,z,.18,.18,1.2,0x62dff1);
   cube(scene,x,.95,z,.16,1.9,.16,0x42697b);
   cube(scene,x,1.95,z,.72,.12,.72,0x5beaff,0x164d66);
  }
 }
 // Futuristic buildings on both sides of the access road.
 for(const side of [-1,1])for(let i=0;i<3;i++){
  if(side===-1&&i===1)continue;
  const x=side*(22+i*1.5),z=29+i*15,h=7+(i%2)*4;
  cube(scene,x,h/2,z,7,h,10,i%2?0x17364b:0x1b4055,0x061a2a);
  for(let y=1.6;y<h-1;y+=1.8)for(let w=-2;w<=2;w+=2){
   const win=new THREE.Mesh(new THREE.BoxGeometry(.08,.72,.9),new THREE.MeshBasicMaterial({color:(i+w)%2?0x38cce9:0x2b7897}));
   win.position.set(x-side*3.54,y,z+w);scene.add(win);
  }
 }
 // Roadside McDonald's, with a bright storefront and a self-contained golden-arches sign.
 const restaurantX=-18.5,restaurantZ=44;
 cube(scene,restaurantX,2.4,restaurantZ,9,4.8,11,0xf2eee6);
 cube(scene,restaurantX,4.65,restaurantZ,9.2,.35,11.2,0xb51f2b);
 cube(scene,restaurantX+4.56,3.05,restaurantZ,.16,.48,10.8,0xc52732);
 const storefront=new THREE.Mesh(new THREE.BoxGeometry(.12,2.35,6.7),new THREE.MeshStandardMaterial({color:0x123044,metalness:.35,roughness:.2}));
 storefront.position.set(restaurantX+4.57,1.95,restaurantZ);scene.add(storefront);
 cube(scene,restaurantX+4.66,1.25,restaurantZ,.12,2.25,1.2,0x5c2530);
 const signCanvas=document.createElement("canvas");
 signCanvas.width=768;signCanvas.height=192;
 const signContext=signCanvas.getContext("2d");
 signContext.fillStyle="#c8202d";signContext.fillRect(0,0,768,192);
 signContext.strokeStyle="#ffc72c";signContext.lineWidth=19;signContext.lineCap="round";
 signContext.beginPath();signContext.moveTo(58,145);signContext.bezierCurveTo(64,28,140,28,154,145);signContext.bezierCurveTo(169,28,245,28,252,145);signContext.stroke();
 signContext.fillStyle="#fff";signContext.font="bold 53px Arial, sans-serif";signContext.textBaseline="middle";signContext.fillText("McDonald's",290,100);
 const signTexture=new THREE.CanvasTexture(signCanvas);
 const restaurantSign=new THREE.Mesh(new THREE.PlaneGeometry(7.6,1.9),new THREE.MeshBasicMaterial({map:signTexture}));
 restaurantSign.rotation.y=Math.PI/2;
 restaurantSign.position.set(restaurantX+4.7,4.55,restaurantZ);
 scene.add(restaurantSign);
 for(const z of [restaurantZ-2.15,restaurantZ+2.15]){
  const window=new THREE.Mesh(new THREE.BoxGeometry(.1,1.7,1.75),new THREE.MeshStandardMaterial({color:0x4ab4c7,metalness:.2,roughness:.24,emissive:0x103843}));
  window.position.set(restaurantX+4.65,2.05,z);scene.add(window);
 }
 // A glowing arrival sign visible from the outdoor road.
 cube(scene,-7,2.2,24,.22,4.4,.22,0x26738b,0x07384a);cube(scene,-4.2,2.2,24,.22,4.4,.22,0x26738b,0x07384a);
 cube(scene,-5.6,4.25,24,3,.18,.22,0x3fe7ff,0x14566c);
 cube(scene,-5.6,3.25,24,2.7,1.25,.12,0x09283a,0x06384d);
 const signText=new THREE.Mesh(new THREE.BoxGeometry(2.3,.12,.035),new THREE.MeshBasicMaterial({color:0x62f5d0}));signText.position.set(-5.6,3.35,23.91);scene.add(signText);
 // Entrance portal and automatic barrier
 cube(scene,-3,2,18,.3,4,.3,0x2b7893);cube(scene,3,2,18,.3,4,.3,0x2b7893);cube(scene,0,4,18,6.3,.3,.35,0x2b7893);
 cube(scene,0,3.1,17.8,3.7,.7,.16,0x06243a,0x063a58);
 // Barrier base on the right side of the lane; the striped arm rotates upward.
 const gateBase=cube(scene,3.35,.72,15.2,.72,1.44,.72,0x173e53,0x062536);
 const pivot=new THREE.Group();pivot.position.set(3.05,1.35,15.2);scene.add(pivot);
 const arm=new THREE.Group();pivot.add(arm);
 const armCore=new THREE.Mesh(new THREE.BoxGeometry(6.25,.16,.18),new THREE.MeshStandardMaterial({color:0xf4fbff,metalness:.35,roughness:.3}));armCore.position.x=-3.12;armCore.castShadow=true;arm.add(armCore);
 for(let i=0;i<10;i++){
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(.48,.19,.205),new THREE.MeshStandardMaterial({color:i%2===0?0xff526d:0xf5fbff,emissive:i%2===0?0x4a0714:0x17212a,roughness:.35}));
  stripe.position.set(-.35-i*.62,.015,0);arm.add(stripe);
 }
 const tip=new THREE.Mesh(new THREE.SphereGeometry(.13,12,8),new THREE.MeshBasicMaterial({color:0xff526d}));tip.position.set(-6.25,0,0);arm.add(tip);
 // Sensor posts and a cyan detection beam.
 cube(scene,-3.35,.8,12.2,.22,1.6,.22,0x24617a,0x06384b);cube(scene,3.35,.8,12.2,.22,1.6,.22,0x24617a,0x06384b);
 const sensor=new THREE.Mesh(new THREE.BoxGeometry(6.7,.025,.035),new THREE.MeshBasicMaterial({color:0x3ceaff,transparent:true,opacity:.75}));sensor.position.set(0,1.45,12.2);scene.add(sensor);
 scene.userData.autoGate={pivot,arm,base:gateBase,sensor,closedAngle:0,openAngle:-Math.PI/2};
 for(const x of [-24,24])for(const z of [-15,0,15])cube(scene,x,1.1,z,.5,2.2,.5,0x27617a,0x061b2b);
 decorateExterior(scene);
 scene.userData.parkingSlots=slots;
}
function textSign(parent,text,w,h,x,y,z){
 const c=document.createElement("canvas");c.width=1024;c.height=Math.round(1024*h/w);const g=c.getContext("2d");
 g.fillStyle="#071b2c";g.fillRect(0,0,c.width,c.height);g.strokeStyle="#35dfff";g.lineWidth=10;g.strokeRect(5,5,c.width-10,c.height-10);
 g.fillStyle="#ffffff";g.font=`bold ${Math.round(c.height*.6)}px sans-serif`;g.textAlign="center";g.textBaseline="middle";g.fillText(text,c.width/2,c.height/2);
 const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c)}));m.position.set(x,y,z);parent.add(m);
}
function decorateExterior(scene){
 const H=4.7,groups=scene.userData.upperGroups;
 const glow=(p,x,y,z,sx,sy,sz,color)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),new THREE.MeshBasicMaterial({color}));m.position.set(x,y,z);p.add(m);};
 // 每層樓板外緣燈帶、北側與西側的直條飾板、正面樓層牌
 for(const [key,group] of Object.entries(groups)){
  const level=Number(key),y=H*(level-1),color=[0x35dfff,0xd33ea6,0x48f1be][level-2];
  for(const z of [-25.15,25.15])glow(group,0,y-.3,z,52.3,.14,.1,color);
  glow(group,-26.15,y-.3,0,.1,.14,50.3,color);
  for(let x=-22;x<=22;x+=5.5)cube(group,x,y-H/2,-25.2,.35,H,.3,0x2b7893,0x07283a);
  for(let z=-20;z<=20;z+=5)cube(group,-26.2,y-H/2,z,.3,H,.35,0x2b7893,0x07283a);
  textSign(group,`${level}F`,2.6,1,-21,y+.6,25.12);
 }
 textSign(groups[2],"AI FUTURE PARKING　智慧停車場",18,1.6,0,H+.8,25.18);
 // 屋頂大招牌與路燈
 const top=groups[4],roof=H*3;
 for(const x of [-7,7])cube(top,x,roof+2,-24.5,.3,4,.3,0x456877);
 textSign(top,"Ⓟ 智慧停車場",18,3.2,0,roof+5,-24.3);
 for(const x of [-23,23])for(const z of [-22,22]){cube(top,x,roof+1.6,z,.14,3.2,.14,0x42697b);glow(top,x,roof+3.3,z,.7,.18,.7,0xffe6a3);}
 // 戶外：行道樹（避開麥當勞）、花圃與斑馬線
 const tree=(x,z)=>{
  cube(scene,x,.7,z,.3,1.4,.3,0x6b4a2f);
  for(const [r,y] of [[1,1.9],[.7,2.8]]){const leaf=new THREE.Mesh(new THREE.SphereGeometry(r,10,8),new THREE.MeshStandardMaterial({color:0x2fae7a,roughness:.9}));leaf.position.set(x,y,z);leaf.castShadow=true;scene.add(leaf);}
 };
 for(let z=30;z<=66;z+=6){tree(15.6,z);if(z>52)tree(-15.6,z);}
 for(const x of [-20,-14,14,20]){cube(scene,x,.25,26.6,4,.5,1.2,0x4a5d68);cube(scene,x,.65,26.6,3.6,.35,.9,0x2fae7a);}
 for(let x=-7.5;x<=7.5;x+=1.5)glow(scene,x,.02,28,.8,.02,3,0xd4e6ee);
}
