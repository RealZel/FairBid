import {action} from "./_generated/server";
import {makeFunctionReference} from "convex/server";
import {v} from "convex/values";
const ref=(name:string)=>makeFunctionReference<"mutation">("auction:"+name);
const queryRef=makeFunctionReference<"query">("auction:snapshot");
export const run=action({args:{auction:v.id("auctions"),owner:v.string(),size:v.number()},handler:async(ctx,args):Promise<any>=>{
  if(![100,250,500,1000].includes(args.size))throw Error("Choose a bounded synthetic load");
  const started=Date.now(),owner=crypto.randomUUID(),token=crypto.randomUUID();
  const {id}=await ctx.runMutation(ref("create"),{owner,token,challenge:17,testOnly:true,sourceAuction:args.auction,sourceOwner:args.owner});
  const actors=Array.from({length:Math.min(args.size,200)},(_,i)=>({token:crypto.randomUUID(),label:"Synthetic "+String(i+1).padStart(3,"0"),verified:i%4!==0}));
  await ctx.runMutation(ref("labEnroll"),{auction:id,owner,batch:actors});
  const operations=Array.from({length:args.size},(_,i)=>{
    const actor=actors[i%actors.length];const slot=Math.floor(i/actors.length);
    return {auction:id,token:actor.token,amount:25000+100*(i+1),requestId:"bidreq_"+i+"_"+slot};
  });
  const results:any[]=[];
  for(let i=0;i<operations.length;i+=25){results.push(...await Promise.all(operations.slice(i,i+25).map(op=>ctx.runMutation(ref("bid"),op))))}
  const burstActor=actors.find(a=>!a.verified)!;
  const burst=await Promise.all(Array.from({length:20},(_,i)=>ctx.runMutation(ref("bid"),{auction:id,token:burstActor.token,amount:25000,requestId:"burstreq_"+i})));
  const rateLimited=burst.filter((r:any)=>r.status==="RATE_LIMIT").length;
  const replayOp=operations.find((_,i)=>results[i].status==="ACCEPTED");
  if(!replayOp)throw Error("No bid accepted in synthetic workload");
  const replays=await Promise.all(Array.from({length:20},()=>ctx.runMutation(ref("bid"),replayOp)));
  await ctx.runMutation(ref("close"),{auction:id,owner});
  const settlements=await Promise.all(Array.from({length:20},()=>ctx.runMutation(ref("settle"),{auction:id,owner})));
  const snapshot:any=await ctx.runQuery(queryRef,{auction:id,owner});
  if(!snapshot)throw Error("Synthetic sandbox unavailable");
  const statuses:Record<string,number>={};for(const r of results)statuses[r.status]=(statuses[r.status]||0)+1;
  const expectedAmount=Math.max(...operations.filter((x,i)=>actors[i%actors.length].verified).map(x=>x.amount));
  const expectedUnverified=operations.filter((_,i)=>!actors[i%actors.length].verified).length;
  const expectedRateLimited=12+operations.filter(op=>op.token===burstActor.token).length;
  const settlementWrites=settlements.filter((r:any)=>r.status==="SETTLED").length;
  const settlementReplays=settlements.filter((r:any)=>r.status==="REPLAY").length;
  const replayCount=replays.filter((r:any)=>r.status==="REPLAY"&&r.original==="ACCEPTED").length;
  const auditOrdered=snapshot.audit.every((x:any,i:number)=>i===0||snapshot.audit[i-1].seq===x.seq+1);
  const checks={
    exactlyOneOrder:snapshot.orders.length===1&&snapshot.orders[0].amount===expectedAmount,
    exactlyOneSettlement:settlementWrites===1&&settlementReplays===19&&new Set(settlements.map((x:any)=>x.orderId)).size===1,
    highestEligibleBid:snapshot.topBid===expectedAmount,
    identicalBidReplays:replayCount===20,
    throttling:rateLimited===expectedRateLimited,
    unverifiedRejected:statuses.UNVERIFIED===expectedUnverified,
    validOutcomes:(statuses.ACCEPTED??0)+(statuses.LOW_BID??0)+(statuses.UNVERIFIED??0)===args.size,
    auditOrdered,
  };
  return {size:args.size,attempts:args.size+60,statuses,rateLimited,accepted:statuses.ACCEPTED??0,replays:replayCount,settlementWrites,settlementReplays,orderCount:snapshot.orders.length,winner:snapshot.winner,winningAmount:snapshot.topBid,expectedAmount,elapsedMs:Date.now()-started,audit:snapshot.audit,checks,passed:Object.values(checks).every(Boolean)};
}});
