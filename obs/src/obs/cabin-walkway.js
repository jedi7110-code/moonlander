import {CABIN_AISLE,CONSOLE_SEAT,DECK,LOUNGE_TABLE,LOUNGE_ACCESS,getStation,ladderApproachDepth,LADDER_WAY} from './layout.js';

const loungeEntry=(getStation('lounge').x-700)*.022+LOUNGE_ACCESS.sideX;
export const LOUNGE_TABLE_PASSAGE=Object.freeze({floor:1,x:LOUNGE_TABLE.x,
  halfWidth:LOUNGE_TABLE.x-loungeEntry,depth:LOUNGE_TABLE.z+LOUNGE_TABLE.depth/2+.45});
// The three pilots' chairs stand in the aisle of LEVEL 1: it bends out behind them, level over all three and so
// also where he stops for the middle one, and is back in line before the stair tower on the left.
// (laneOnly: the robot in its dock beside the first desk is not in the way)
export const CONSOLE_PASSAGE=Object.freeze({laneOnly:true,floor:DECK.OPERATIONS,x:CONSOLE_SEAT.x,halfWidth:3.32,level:1.90,depth:1.57});
export const inConsolePassage=(floor,x)=>floor===CONSOLE_PASSAGE.floor&&Math.abs(x-CONSOLE_PASSAGE.x)<CONSOLE_PASSAGE.halfWidth;
// Both bends share the narrow robot lane; reserve them while the crew passes.
export function crewPassages(actor){
  const sofa=actor?.loungeAvoidance?.robot?null:actor?.loungeAvoidance;
  const table=actor?.floor===1?LOUNGE_TABLE_PASSAGE:null;
  // The adjacent bends form one passing section. Reserving each separately
  // would strand a robot between them while Milo waits at the second bend.
  if(sofa&&table&&sofa.floor===table.floor){
    const left=Math.min(sofa.x-sofa.halfWidth,table.x-table.halfWidth);
    const right=Math.max(sofa.x+sofa.halfWidth,table.x+table.halfWidth);
    return [{floor:table.floor,x:(left+right)/2,halfWidth:(right-left)/2}];
  }
  // (once he sits in the chair, turned to his desk, the lane behind him is free again)
  const console=actor?.floor===CONSOLE_PASSAGE.floor&&!actor.aside?.clear?CONSOLE_PASSAGE:null;
  return [sofa,table,console].filter(Boolean);
}

// The aisle line, straight past the ladder's doorway. ladderSide: on the way to the ladder or from
// it, on this side of it (-1 or 1): the line then turns in to the doorway (LADDER_WAY).
export function crewWalkway(x,floor,facing=1,avoidance=null,tableAccess=false,ladderSide=0){
  let z=CABIN_AISLE.crewZ,slope=0,detouring=false;
  if(ladderSide&&Math.abs(x)<LADDER_WAY.outer){
    const {outer,power}=LADDER_WAY,offset=ladderApproachDepth(floor)-CABIN_AISLE.crewZ,t=1-Math.abs(x)/outer;
    z+=offset*t**power;slope=-ladderSide*offset*power*t**(power-1)/outer;detouring=true;
  }
  if(floor===1&&!tableAccess){
    // The right staircase opens beyond the lounge. Keep through traffic in
    // front of the table, returning to the exact authored entrance on its
    // left, so sitting down never jumps sideways. The tangent also eases
    // to zero at the entrance and at the straight section past the table.
    const inner=LOUNGE_TABLE.width/2+.10,outer=LOUNGE_TABLE_PASSAGE.halfWidth;
    const t=Math.max(0,Math.min(1,(outer-Math.abs(x-LOUNGE_TABLE.x))/(outer-inner)));
    const height=LOUNGE_TABLE_PASSAGE.depth-CABIN_AISLE.crewZ;
    z+=height*t*t*t*(10+t*(-15+6*t));
    slope-=Math.sign(x-LOUNGE_TABLE.x)*height*30*t*t*(1-t)*(1-t)/(outer-inner);
    detouring||=t>0;
  }
  if(inConsolePassage(floor,x)){
    const {halfWidth:outer,level:inner,depth}=CONSOLE_PASSAGE,dx=x-CONSOLE_PASSAGE.x,t=Math.min(1,(outer-Math.abs(dx))/(outer-inner)),height=depth-CABIN_AISLE.crewZ;
    z+=height*t*t*t*(10+t*(-15+6*t));slope-=Math.sign(dx)*height*30*t*t*(1-t)*(1-t)/(outer-inner);detouring=true;
  }
  if(avoidance&&avoidance.floor===floor){
    const dx=x-avoidance.x,r=avoidance.halfWidth;
    if(Math.abs(dx)<r){
      // Zero position and tangent offsets at both ends join the authored
      // lounge entrance without a snap, sideways slide, or changed seat pose.
      const q=1-(dx/r)**2,height=avoidance.depth-CABIN_AISLE.crewZ;
      z+=height*q*q*q;slope-=6*height*dx/(r*r)*q*q;detouring=true;
    }
  }
  return !detouring?{z}:{z,yaw:Math.atan2(facing,slope*facing)};
}

// The short approach to the adjacent cushion is behind the table's left
// corner. It starts/ends at the normal entrance before using that lane.
export const actorWalkway=(actor,x=(actor.x-700)*.022)=>walkwayFor(actor,x,actor.facing);
export function walkwayFor(actor,x,facing){
  const along=actor.lead?leadAlong(actor.lead,actor.floor,x):null;
  if(along===null||along<=STAIR_LEAD.straight)return crewWalkway(x,actor.floor,facing,actor.loungeAvoidance,actor.loungeTableAccess,actor.ladderSide);
  const f=actor.lead.trip.frame(along),slope=f.dz/f.dx;
  return {z:f.z,yaw:Math.atan2(facing,slope*facing)};
}
// Milo, held up as he walks into the stairs, stops a little past where they are entered and sets off again from there
// (CrewMotion.leadIn). A stair trip runs straight along the aisle at first and then turns off it: from there on his lane is
// the trip's own line, so that he joins it where he walks. lead: {trip, direction}, which way along x the trip sets off.
// m past the entrance. straight: along the aisle so far; from: the farthest he sets off from (he stops within .69);
// join: on the trip from here at the latest; reach: and as far along x the line is followed.
export const STAIR_LEAD=Object.freeze({straight:.4,from:.75,join:.95,reach:.87});
// metres along the trip where it is at x, or null where the lead does not go
export function leadAlong({trip,direction},floor,x){
  const past=(x-trip.from.x)*direction;
  if(trip.fromFloor!==floor||past<0||past>STAIR_LEAD.reach)return null;
  let t=past;
  if(past>STAIR_LEAD.straight)for(let i=0;i<8;i++){const f=trip.frame(t);t+=(past-(f.x-trip.from.x)*direction)/Math.max(.3,f.dx*direction);}
  return t;
}
