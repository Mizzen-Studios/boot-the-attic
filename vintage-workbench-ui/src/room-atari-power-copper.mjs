// Visible component-side copper only, registered to the 850-pixel-wide
// public-domain Evan-Amos CA014171 powerboard photograph.
// Each polygon follows one optically distinct span; endpoints are not net IDs.
export const powerOpticalSpans = [
 [[610,438],[643,438],[695,424],[695,383],[700,383],[700,430],[643,444],[610,444]],
 [[609,445],[644,445],[666,458],[669,488],[675,496],[681,498],[701,484],[704,472],[704,383],[711,383],[710,477],[707,486],[680,502],[673,501],[661,492],[660,461],[643,450],[609,450]],
 [[581,455],[640,455],[640,459],[581,458]],
 [[672,442],[676,442],[676,486],[672,486]],
 [[647,421],[681,421],[681,425],[647,425]],
 [[643,395],[686,395],[687,398],[643,398]],
 // The lower fan leaves the right side of the J201 footprint. Start past
 // the header housing and stop before each observed route loses contrast.
 [[533,525],[575,525],[582,521],[583,522],[576,528],[533,528]],
 [[533,537],[579,537],[589,529],[591,530],[580,539],[533,539]],
 [[533,550],[589,550],[604,537],[605,539],[590,552],[533,552]],
 [[533,585],[553,585],[553,587],[533,587]],
 [[533,590],[551,590],[551,592],[533,592]],

];
const noRaycast=()=>{};

/** Reuse the fitted board datum, not the enclosing RF cage's photo bounds. */
export function addAtariPowerOpticalSpans({THREE,parent,px,pz,top,mat,mesh}){
 const circuit=new THREE.Group();circuit.name='atari-power-observed-front-copper';parent.add(circuit);
 const material=mat('#4f9070',{roughness:.77,metalness:.1});
 for(const [index,poly] of powerOpticalSpans.entries()){
  const shape=new THREE.Shape();
  for(const [i,[x,y]] of poly.entries())shape[i?'lineTo':'moveTo'](px(x),-pz(y));
  shape.closePath();
  const trace=mesh(new THREE.ShapeGeometry(shape),material,0,top+.00032,0,circuit);
  trace.rotateX(-Math.PI/2);trace.name='atari-power-optical-span-'+(index+1);
  trace.castShadow=false;trace.receiveShadow=false;trace.raycast=noRaycast;
  trace.userData.routeArtwork='original-front-photo';
 }
 return circuit;
}
