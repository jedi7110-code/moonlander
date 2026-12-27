// The skeleton both men share, in metres from the deck, for a man of 1.82 m in boots 3.5 cm high.
// Proportions after Drillis & Contini and the ANSUR survey: the shoulder joints lie well inside
// the width of the shoulders, and level with the root of the neck.
export const SHOULDER=Object.freeze({x:.186,y:1.500});
// Arms at rest hang clear of the ribs, eight degrees out from the shoulder, far enough for the bent fingers to clear the thigh.
export const ARM_HANG=.14;
export const UPPER_ARM=.322,FOREARM=.258;
export const ELBOW_HEIGHT=SHOULDER.y-UPPER_ARM;
// The skin's bind pose is older than these proportions: there the arms hang this far out.
export const BIND_ARM_X=.207;
export const HEAD_AT=Object.freeze([0,1.649,-.009]);
// The root of the neck, about which the head turns.
export const NECK_Y=HEAD_AT[1]-.030;
// How high the neckline of the T-shirt runs (neckline() in studies/clothes/drape.py): low over the
// breastbone, high at the nape and at the sides of the neck. Above it he shows the head's own skin.
export const neckline=(x,z)=>{const t=Math.min(1,Math.max(0,(Math.abs(x)-.02)/.065));return 1.546-.30*z+.020*t*t*(3-2*t);};
export const necklineGLSL=(x,z)=>`(1.546-.30*(${z})+.020*smoothstep(.02,.085,abs(${x})))`;
// Barefoot, in metres. The skeleton above is the first; Curtis is the same build enlarged.
export const HEIGHT=Object.freeze({milo:1.82,curtis:1.88});
