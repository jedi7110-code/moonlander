import {FLOORS as sharedFloors,LADDER_X,STATIONS as sharedStations} from '../../../js/obs/layout.js?v=15';

export const DECK={OPERATIONS:0,HABITATION:1,LIFE_SUPPORT:2};
export const FLOORS=sharedFloors.map((floor,index)=>({...floor,name:`LEVEL ${index+1}`}));
export const CABIN_FLOOR_Y=FLOORS.map(floor=>(870-floor.y)*.016);
const cabinFloor=floor=>floor===0?DECK.HABITATION:floor===1?DECK.OPERATIONS:floor;

export const GYM={id:'gym',floor:2,x:840,need:'exercise',dur:16000};
export const PLANT={id:'plant',floor:2,x:385,need:null,dur:9000};
const GROOMING={id:'grooming',floor:DECK.HABITATION,x:700-1.88/.022,need:null,dur:58000};
export const ASHTRAY={x:-11.89,y:1.13,z:-.99,standZ:-.50,standOffsetX:.14};
const SMOKING={id:'smoking',floor:DECK.HABITATION,x:700+(ASHTRAY.x+ASHTRAY.standOffsetX)/.022,need:null,dur:38200};
export const MEDICAL={id:'medical',floor:DECK.OPERATIONS,x:912,need:null,dur:14000};
export const CABIN_AISLE={crewZ:.78,catZ:2.20,deckBack:-1.81,deckFront:2.55,crossingClearance:48};
// The ladder stands in a shaft behind the rear wall, with a doorway to it on each deck
// (studies/ladder-bay/build, cabin-ladder-bay.js). wellEdge: where the floor ends, level with the inside of the
// shaft's front wall. From there to the rungs (depth) it is .91 m, room for a climber's back, and
// every offset of the climb is measured from the same place, so the three move together.
export const ACCESS_LADDER=Object.freeze({depth:-2.616,rearPanelZ:-2.976,wellEdge:-1.706,offset:-2.646,droidClimbZ:-2.306});
// Where one stands to get on: before the doorway on the upper two decks, inside it on the lowest, whose floor goes on to the rungs.
export const ladderApproachDepth=(floor,droid=false)=>floor===2?(droid?ACCESS_LADDER.droidClimbZ:ACCESS_LADDER.depth+.75):ACCESS_LADDER.depth+1.31;
// The way from the aisle line to that place and back: it leaves the aisle `outer` metres beside the
// ladder and comes in ever more steeply, nearly straight through the doorway. Whoever only walks past stays in the aisle.
export const LADDER_WAY=Object.freeze({outer:1.84,power:2.3,straight:1.84/3.04}); // outer: short of the grooming place (1.88); straight: its share of the aisle against this line's length
export const HYDRO_TRAY={depth:.40,z:-.40,cupZ:-.28,standZ:.10};
// open: the wall passages between the decks are in use (closed and not shown for now: Lucy
// changes decks by the stair towers only).
export const CAT_PORT={open:false,x:744,walkZ:CABIN_AISLE.catZ,turnInset:.65,insideZ:-2.8,wallZ:-1.48,width:.50,height:.66,doorSeconds:.7};
// Lucy is not drawn (nor picked) behind this: the wall while its passages are in use, otherwise nothing in her reach,
// for she sleeps in the berth, which lies behind the wall's face.
export const catCutZ=()=>CAT_PORT.open?CAT_PORT.wallZ:-3.4;
// Lucy asleep on Milo in his berth, rolled up on his legs: how far towards its foot from his station (px), how far in,
// how high over the deck and which way round, so that one sees her face; and where she stands when she has got down (lucy-descent.js).
export const CAT_BERTH=Object.freeze({x:15,z:-2.11,y:.852,yaw:-1.65,land:-1.146});
export const CAT_SCALE=.8;
// In the corner between the galley's right side (x -8.52) and the grow rack's front posts
// (z -.49), off the crew aisle. It leaves the narrow gap beside the galley open (the mouse's
// way out, mouse-route.js). Lucy eats standing on its right, the droid fills it from the front right.
const CAT_BOWL_X=700-8.20/.022;
export const CAT_BOWL={floor:2,x:CAT_BOWL_X,depth:-.20,approachX:CAT_BOWL_X+18*CAT_SCALE,foodHeight:.14,foodColor:0x7e5532};
// Stand beyond the lower-hinged loading flap's forward sweep.
export const WASTE_INCINERATOR={floor:2,x:-12.10,z:-.39,width:.80,height:.96,depth:.86,approachZ:1.02,depositAt:1.7,insertDuration:3.1,burnDuration:3};
export const LOUNGE_SEAT={depth:.06,top:.48,centerDepth:-.10,cushionDepth:.60};
export const LOUNGE_TABLE={x:8.25,z:1.03,width:1.51,depth:.80};
// Directly in front of the pad on the seat side, close to the seated body.
export const LOUNGE_ASHTRAY={x:-.07,y:.80,z:-.29,scale:.60,wellY:.0054};
// Enter from the open left end, then sidestep between the cushion and table.
export const LOUNGE_ACCESS={sideX:-1.45,gapZ:.43};
export const CAT_SOFA={floor:DECK.HABITATION,floorX:1005,seatX:1035,approachZ:.89};
// The middle pilot's seat: Milo sits down here to order supplies, half turned to the room (characters.js).
export const CONSOLE_SEAT=Object.freeze({x:-8.57,z:.78,yaw:Math.PI*.90,top:.60});
// Control surface of the three desks: a hand's breadth under his elbows. keys: top of the caps, where his palms lie;
// plates: middle of the switch plates on it (studies/rooms/build/machines.py, DESK).
export const CONSOLE_DESK=Object.freeze({top:.785,keys:.867,reach:.50,plates:Object.freeze({y:.820,z:.060})});
export const EVA={id:'eva',floor:DECK.OPERATIONS,x:1111,need:null,dur:8000};
const AIRLOCK={id:'airlock',floor:DECK.OPERATIONS,x:1260,need:null,dur:8000};
const INNER_HATCH={id:'innerHatch',floor:DECK.OPERATIONS,x:990,need:null,dur:8000};
export const EVA_PASSAGE={floor:DECK.OPERATIONS,x:1022,approach:48,plannedApproach:44,clearance:27,openTime:.7};
export const STATIONS=[...sharedStations.filter(station=>station.id!=='stereo').map(station=>({...station,floor:cabinFloor(station.floor),...(station.id==='hydro'?{x:528}:station.id==='bunk'?{x:700-4.75/.022}:station.id==='console'?{x:700+CONSOLE_SEAT.x/.022}:{}),...(['galley','hydro'].includes(station.id)?{dur:station.id==='galley'?10000:8000}:{})})),GYM,MEDICAL,EVA,AIRLOCK,INNER_HATCH,PLANT,GROOMING,SMOKING];
export const getStation=id=>STATIONS.find(station=>station.id===id);
export {LADDER_X};
