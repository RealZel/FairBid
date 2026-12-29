import {defineConfig,loadEnv} from "vite";
export default defineConfig(({command,mode})=>{
  if(command==="build"){
    const env=loadEnv(mode,process.cwd(),"VITE_");
    const value=env.VITE_CONVEX_URL;
    if(!value)throw Error("VITE_CONVEX_URL is required for a working FairBid build. Configure a local or authorized Convex deployment first.");
    const url=new URL(value);
    if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname)))throw Error("Use HTTPS for non-local Convex deployments.");
  }
  return {};
});
