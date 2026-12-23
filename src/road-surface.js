// Shared by the visible road and its collision surface. Coordinates are meters.
export const roadPoint = (p,offset,down=0) => [p.position_m[0]+Math.cos(p.yaw_rad)*offset,p.position_m[1]+down,p.position_m[2]-Math.sin(p.yaw_rad)*offset];
export function surfaceRibbons(layout) {
  // Keep the hillside inside the minimum bend radius to avoid folded triangles.
  const half=layout.road_width_m/2,shoulder=half+12;
  const ribbons=[{left:-half,right:half,leftY:0,rightY:0,kind:'road'},
    {left:-half-.3,right:-half,leftY:.025,rightY:.025,kind:'edge'},
    {left:half,right:half+.3,leftY:.025,rightY:.025,kind:'edge'}];
  if(layout.track_id==='serra_de_barro')ribbons.push(
    {left:-shoulder,right:-half-.3,leftY:-22,rightY:-.6,kind:'shoulder'},
    {left:half+.3,right:shoulder,leftY:-.6,rightY:-22,kind:'shoulder'});
  return ribbons;
}
export function surfaceTriangles(layout) {
  const triangles=[];
  for(const r of surfaceRibbons(layout))for(let i=0;i<layout.route.samples.length-1;i++){
    const p=layout.route.samples[i],q=layout.route.samples[i+1];
    const a=roadPoint(p,r.left,r.leftY),b=roadPoint(q,r.left,r.leftY),c=roadPoint(p,r.right,r.rightY),d=roadPoint(q,r.right,r.rightY);
    triangles.push({vertices:[a,b,c],kind:r.kind},{vertices:[c,b,d],kind:r.kind});
  }
  return triangles;
}
export class RoadSurface {
  constructor(layout){
    this.triangles=surfaceTriangles(layout).map(({vertices:[a,b,c],kind})=>{
      const den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
      return {a,b,c,kind,den,minX:Math.min(a[0],b[0],c[0]),maxX:Math.max(a[0],b[0],c[0]),minZ:Math.min(a[2],b[2],c[2]),maxZ:Math.max(a[2],b[2],c[2])};
    }).filter(t=>Math.abs(t.den)>1e-10);
  }
  sample(x,z,referenceY=0){
    let best=null;
    for(const t of this.triangles){
      if(x<t.minX-1e-7||x>t.maxX+1e-7||z<t.minZ-1e-7||z>t.maxZ+1e-7)continue;
      const {a,b,c,den}=t;
      const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/den;
      const v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/den,w=1-u-v;
      if(u< -1e-7||v< -1e-7||w< -1e-7)continue;
      const y=u*a[1]+v*b[1]+w*c[1];
      if(!best||Math.abs(y-referenceY)<Math.abs(best.y-referenceY))best={y,kind:t.kind};
    }
    return best;
  }
}
