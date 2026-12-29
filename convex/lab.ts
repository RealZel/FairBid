import {action} from "./_generated/server";
import {makeFunctionReference} from "convex/server";
import {v} from "convex/values";
const ref=(name:string)=>makeFunctionReference<"mutation">("auction:"+name);
const queryRef=makeFunctionReference<"query">("auction:snapshot");
const reconcileRef=makeFunctionReference<"query">("auction:reconcileLab");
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
  // Convex already retries OCC conflicts internally. Under a hot document or a
  // slower host that retry budget can be exhausted. Retry only operations
  // whose server contracts are idempotent, always with the same arguments.
  // Never retry sandbox creation/enrollment, which have different semantics.
  let contentionRetries=0;
  async function retryMutation(name:"bid"|"settle",args:Record<string,string|number>):Promise<any>{
    for(let attempt=0;;attempt++){
      try{return await ctx.runMutation(ref(name),args)}catch(error){
        if(attempt>=4)throw error;
        contentionRetries++;
        // Bounded backoff and jitter spread competing requests; no outcome is fabricated.
        await new Promise<void>(resolve=>setTimeout(resolve,30*(2**attempt)+Math.floor(Math.random()*60)));
      }
    }
  }
  const results:any[]=[];
  for(let i=0;i<operations.length;i+=25){results.push(...await Promise.all(operations.slice(i,i+25).map(op=>retryMutation("bid",op))))}
  // Use the isolated lab host, which has not submitted a workload bid. This
  // makes the burst test independent of a rollover in the 60-second window
  // during a slow 1,000-bid run. Five concurrent requests per wave are still
  // rapid and avoid artificially exhausting the database's internal OCC budget.
  const burst:any[]=[];
  for(let i=0;i<20;i+=5){burst.push(...await Promise.all(Array.from({length:5},(_,j)=>retryMutation("bid",{auction:id,token,amount:25000,requestId:"burstreq_"+(i+j)}))))}
  const rateLimited=burst.filter((r:any)=>r.status==="RATE_LIMIT").length;
  const replayOp=operations.find((_,i)=>results[i].status==="ACCEPTED");
  if(!replayOp)throw Error("No bid accepted in synthetic workload");
  const replays=await Promise.all(Array.from({length:20},()=>retryMutation("bid",replayOp)));
  await ctx.runMutation(ref("close"),{auction:id,owner});
  const settlements=await Promise.all(Array.from({length:20},()=>retryMutation("settle",{auction:id,owner})));
  const snapshot:any=await ctx.runQuery(queryRef,{auction:id,owner});
  if(!snapshot)throw Error("Synthetic sandbox unavailable");
  const statuses:Record<string,number>={};for(const r of results)statuses[r.status]=(statuses[r.status]||0)+1;
  const eligible=operations.filter((_,i)=>actors[i%actors.length].verified);
  const expectedOp=eligible[eligible.length-1];
  const expectedAmount=expectedOp.amount;
  const reconciliation=await ctx.runQuery(reconcileRef,{auction:id,owner,size:args.size,expectedToken:expectedOp.token,expectedAmount});
  const expectedUnverified=operations.filter((_,i)=>!actors[i%actors.length].verified).length;
  const expectedRateLimited=12;
  const settlementWrites=settlements.filter((r:any)=>r.status==="SETTLED").length;
  const settlementReplays=settlements.filter((r:any)=>r.status==="REPLAY").length;
  const replayCount=replays.filter((r:any)=>r.status==="REPLAY"&&r.original==="ACCEPTED").length;
  const checks={
    ...reconciliation.checks,
    exactlyOneSettlement:settlementWrites===1&&settlementReplays===19&&new Set(settlements.map((x:any)=>x.orderId)).size===1,
    identicalBidReplays:replayCount===20,
    throttling:rateLimited===expectedRateLimited&&burst.filter(r=>r.status==="LOW_BID").length===8,
    unverifiedRejected:statuses.UNVERIFIED===expectedUnverified,
    validOutcomes:(statuses.ACCEPTED??0)+(statuses.LOW_BID??0)+(statuses.UNVERIFIED??0)===args.size,
  };
  return {reportVersion:2,reconciliation:reconciliation.counts,size:args.size,attempts:args.size+60,contentionRetries,statuses,rateLimited,accepted:statuses.ACCEPTED??0,replays:replayCount,settlementWrites,settlementReplays,orderCount:snapshot.orders.length,winner:snapshot.winner,winningAmount:snapshot.topBid,expectedAmount,elapsedMs:Date.now()-started,audit:snapshot.audit,checks,passed:Object.values(checks).every(Boolean)};
}});
