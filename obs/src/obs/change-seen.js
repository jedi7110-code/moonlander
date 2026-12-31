// Whether Curtis has already changed before the player's eyes in the cabin. Until then the observation mode does not give
// it away: its key for the change is not there (the user, 2026-12-30). Kept by this browser, and read by the
// observation mode's own page, which comes from the same address.
const KEY='tarairon-curtis-changed-v1';
let here=false;                                            // (if the browser keeps nothing: until the page is closed)
export const rememberChange=()=>{here=true;try{localStorage.setItem(KEY,'1');}catch{}};
export const changeSeen=()=>{try{return here||localStorage.getItem(KEY)==='1';}catch{return here;}};
