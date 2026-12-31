const t="tarairon-curtis-changed-v1";let e=!1;const r=()=>{e=!0;try{localStorage.setItem(t,"1")}catch{}},a=()=>{try{return e||localStorage.getItem(t)==="1"}catch{return e}};export{a as c,r};
