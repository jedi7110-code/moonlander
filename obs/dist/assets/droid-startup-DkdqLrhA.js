const n=3.2;function i(t){if(t<.16)return 0;if(t<.28)return .86;if(t<.51)return 0;if(t<.67)return 1;const r=Math.max(0,Math.min(1,(t-.85)/(3.2-.85)));return r*r*(3-2*r)}export{n as D,i as d};
