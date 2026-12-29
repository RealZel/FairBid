import {actionGeneric as action,makeFunctionReference} from "convex/server";
import {v} from "convex/values";
const ref=(name:string)=>makeFunctionReference<"mutation">("auction:"+name);
const queryRef=makeFunctionReference<"query">("auction:snapshot");
export const run=action({args:{size:v.number()},handler:async(ctx,args):Promise<any>=>{
  if(![100,250,500,1000].includes(args.size))throw new Error("Choose a bounded synthetic load");
  const started=Date.now(),owner=crypto.randomUUID(),token=crypto.randomUUID();
  const {id}=await ctx.runMutation(ref("create"),{owner,token,invite:crypto.randomUUID(),challenge:17,testOnly:true});
  // A fixed deterministic workload. Concurrent batches preserve reproducible highest bid.
  const actors=Array.from({length:Math.min(args.size,200)},(_,i)=>({token:crypto.randomUUID(),label:"Synthetic "+String(i+1).padStart(3,"0"),verified:i%4!==0}));
  await ctx.runMutation(ref("labEnroll"),{auction:id,owner,batch:actors});
  const operations=Array.from({length:args.size},(_,i)=>{
    const actor=actors[i%actors.length];const slot=Math.floor(i/actors.length);
    return {auction:id,token:actor.token,amount:25000+100*(i+1),requestId:"bidreq_"+i+"_"+slot};
  });
  // Retry exact request IDs from the first accepted verified bidder. A single
  // request key remains attached to its original outcome, even after settlement.
  const results:any[]=[];
  for(let i=0;i<operations.length;i+=25){results.push(...await Promise.all(operations.slice(i,i+25).map(op=>ctx.runMutation(ref("bid"),op))))}
  const burstActor=actors.find(a=>!a.verified)!;
  const burst=await Promise.all(Array.from({length:20},(_,i)=>ctx.runMutation(ref("bid"),{auction:id,token:burstActor.token,amount:25000,requestId:"burstreq_"+i})));
  const rateLimited=burst.filter((r:any)=>r.status==="RATE_LIMIT").length;
  const replayOp=operations.find((_,i)=>results[i].status==="ACCEPTED")!;
  const replays=await Promise.all(Array.from({length:20},()=>ctx.runMutation(ref("bid"),replayOp)));
  await ctx.runMutation(ref("close"),{auction:id,owner});
  const settlements=await Promise.all(Array.from({length:20},()=>ctx.runMutation(ref("settle"),{auction:id,owner})));
  const snapshot:any=await ctx.runQuery(queryRef,{auction:id,owner});
  const statuses:Record<string,number>={};for(const r of results)statuses[r.status]=(statuses[r.status]||0)+1;
  return {size:args.size,attempts:args.size+60,statuses,rateLimited,accepted:statuses.ACCEPTED??0,replays:replays.filter((r:any)=>r.status==="REPLAY").length,settlementWrites:settlements.filter((r:any)=>r.status==="SETTLED").length,settlementReplays:settlements.filter((r:any)=>r.status==="REPLAY").length,orderCount:snapshot.orders.length,winner:snapshot.winner,winningAmount:snapshot.topBid,expectedAmount:Math.max(...operations.filter((x,i)=>actors[i%actors.length].verified).map(x=>x.amount)),elapsedMs:Date.now()-started,audit:snapshot.audit};
}});
