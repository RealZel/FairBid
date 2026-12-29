import {mutation,query,internalMutation,internalQuery,action,type MutationCtx,type QueryCtx} from "./_generated/server";
import type {Doc,Id} from "./_generated/dataModel";
import {makeFunctionReference} from "convex/server";
import {v} from "convex/values";

const auctionId=v.id("auctions");
const safeKey=(s:string)=>/^[a-zA-Z0-9_-]{8,100}$/.test(s);
const validCents=(n:number)=>Number.isSafeInteger(n)&&n>=100&&n<=100_000_000;
const MINUTE=60_000, HOUR=60*MINUTE, RETENTION=24*HOUR;
const ref=(name:string)=>makeFunctionReference<"mutation">("auction:"+name);

// Only capability digests are retained in application tables. The client must
// keep the unguessable original bearer secret; a digest is not a valid token.
async function capabilityHash(s:string):Promise<string|null>{
  if(!safeKey(s))return null;
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}
async function requiredHash(s:string){const h=await capabilityHash(s);if(!h)throw Error("Invalid capability");return h}
async function participantByHash(ctx:MutationCtx|QueryCtx,auction:Id<"auctions">,hash:string){
  return ctx.db.query("participants").withIndex("by_auction_token",q=>q.eq("auction",auction).eq("token",hash)).unique();
}
async function readParticipant(ctx:MutationCtx|QueryCtx,auction:Id<"auctions">,token:string){
  const h=await capabilityHash(token);return h?participantByHash(ctx,auction,h):null;
}
async function getOwner(ctx:MutationCtx|QueryCtx,id:Id<"auctions">,owner:string){
  const a=await ctx.db.get(id);if(!a||Date.now()>=a.retainUntil||a.owner!==await capabilityHash(owner))throw Error("Sandbox access required");return a;
}
async function record(ctx:MutationCtx,a:Doc<"auctions">,kind:string,message:string){
  const seq=a.seq+1;await ctx.db.patch(a._id,{seq});await ctx.db.insert("audit",{auction:a._id,seq,at:Date.now(),kind,message});return seq;
}
async function consumeBudget(ctx:MutationCtx,key:string,max:number){
  const t=Date.now();const previous=await ctx.db.query("budgets").withIndex("by_key",q=>q.eq("key",key)).unique();
  if(!previous){await ctx.db.insert("budgets",{key,windowStart:t,count:1});return}
  if(t-previous.windowStart>=HOUR){await ctx.db.patch(previous._id,{windowStart:t,count:1});return}
  if(previous.count>=max)throw Error("Sandbox capacity reached. Try later.");
  await ctx.db.patch(previous._id,{count:previous.count+1});
}
export const openSandbox=action({args:{},handler:async(ctx):Promise<any>=>{
  return ctx.runMutation(ref("create"),{owner:crypto.randomUUID(),token:crypto.randomUUID(),challenge:5+Math.floor(Math.random()*90),testOnly:false});
}});
export const create=internalMutation({args:{owner:v.string(),token:v.string(),challenge:v.number(),testOnly:v.boolean(),sourceAuction:v.optional(auctionId),sourceOwner:v.optional(v.string())},handler:async(ctx,args)=>{
  const t=Date.now();
  if(args.sourceAuction!==undefined||args.sourceOwner!==undefined){
    if(!args.sourceAuction||!args.sourceOwner)throw Error("Sandbox access required");
    const source=await getOwner(ctx,args.sourceAuction,args.sourceOwner);
    if(!args.testOnly||source.testOnly||source.labRuns>=4)throw Error("This sandbox has used its four lab runs");
    await ctx.db.patch(source._id,{labRuns:source.labRuns+1});
  }
  await consumeBudget(ctx,args.testOnly?"lab":"sandbox",args.testOnly?12:120);
  const id=await ctx.db.insert("auctions",{owner:await requiredHash(args.owner),participantCount:1,invitesIssued:0,labRuns:0,title:"The Aurora Edition",state:"open",closesAt:t+30*MINUTE,retainUntil:t+RETENTION,floor:25000,topBid:0,bidCount:0,seq:0,testOnly:args.testOnly});
  await ctx.db.insert("participants",{auction:id,token:await requiredHash(args.token),label:"Host",challenge:args.challenge,verified:args.testOnly,attempts:0,windowStart:t,windowCount:0});
  await record(ctx,(await ctx.db.get(id))!,"OPENED","Sandbox auction opened; no real funds or assets");
  await ctx.scheduler.runAt(t+30*MINUTE,ref("expire"),{auction:id});
  await ctx.scheduler.runAt(t+RETENTION,ref("purge"),{auction:id});
  return {id,owner:args.owner,token:args.token,challenge:args.challenge};
}});
export const issueInvite=action({args:{auction:auctionId,owner:v.string()},handler:async(ctx,args):Promise<any>=>{
  const invite=crypto.randomUUID();return ctx.runMutation(ref("saveInvite"),{...args,invite});
}});
export const saveInvite=internalMutation({args:{auction:auctionId,owner:v.string(),invite:v.string()},handler:async(ctx,args)=>{
  const a=await getOwner(ctx,args.auction,args.owner);
  if(a.testOnly||a.state!=="open"||Date.now()>=a.closesAt||a.invitesIssued>=39)throw Error("Invitation unavailable");
  const expiresAt=Math.min(a.closesAt,Date.now()+5*MINUTE);
  await ctx.db.insert("invites",{auction:a._id,tokenHash:await requiredHash(args.invite),expiresAt,used:false});
  await ctx.db.patch(a._id,{invitesIssued:a.invitesIssued+1});
  return {invite:args.invite,expiresAt};
}});
export const joinSandbox=action({args:{auction:auctionId,invite:v.string()},handler:async(ctx,args):Promise<any>=>{
  return ctx.runMutation(ref("join"),{...args,token:crypto.randomUUID(),challenge:5+Math.floor(Math.random()*90)});
}});
export const join=internalMutation({args:{auction:auctionId,invite:v.string(),token:v.string(),challenge:v.number()},handler:async(ctx,args)=>{
  const a=await ctx.db.get(args.auction);const hash=await capabilityHash(args.invite);
  if(!a||!hash||a.testOnly||a.state!=="open"||Date.now()>=a.closesAt)throw Error("Invitation unavailable");
  const inv=await ctx.db.query("invites").withIndex("by_auction_hash",q=>q.eq("auction",a._id).eq("tokenHash",hash)).unique();
  if(!inv||inv.used||Date.now()>=inv.expiresAt||a.participantCount>=40)throw Error("Invitation unavailable");
  const count=a.participantCount+1;
  await ctx.db.patch(inv._id,{used:true});
  await ctx.db.patch(a._id,{participantCount:count});
  await ctx.db.insert("participants",{auction:a._id,token:await requiredHash(args.token),label:"Guest "+count,challenge:args.challenge,verified:false,attempts:0,windowStart:Date.now(),windowCount:0});
  return {id:a._id,token:args.token,challenge:args.challenge};
}});
export const verify=mutation({args:{auction:auctionId,token:v.string(),answer:v.number()},handler:async(ctx,args)=>{
  const a=await ctx.db.get(args.auction);const p=await readParticipant(ctx,args.auction,args.token);
  if(!a||Date.now()>=a.retainUntil||!p)return {ok:false,reason:"Unknown participant",remaining:0};
  if(p.verified)return {ok:true,reason:"Already verified",remaining:Math.max(0,3-p.attempts)};
  if(a.state!=="open"||Date.now()>=a.closesAt)return {ok:false,reason:"Auction closed",remaining:0};
  if(p.attempts>=3)return {ok:false,reason:"Challenge locked after 3 tries",remaining:0};
  // Invalid form submissions do not consume a challenge guess.
  if(!Number.isSafeInteger(args.answer)||args.answer<0||args.answer>1000)return {ok:false,reason:"Enter a whole number",remaining:3-p.attempts};
  const ok=args.answer===p.challenge+7;await ctx.db.patch(p._id,{verified:ok,attempts:p.attempts+1});
  return {ok,reason:ok?"Demo participant verified":"Incorrect answer",remaining:2-p.attempts};
}});
async function bidImpl(ctx:MutationCtx,args:{auction:Id<"auctions">;token:string;amount:number;requestId:string}){
  // Reject out-of-range values before touching the database.
  if(!safeKey(args.requestId)||!validCents(args.amount))return {status:"INVALID"};
  const a=await ctx.db.get(args.auction);const p=await readParticipant(ctx,args.auction,args.token);
  if(!a||Date.now()>=a.retainUntil||!p)return {status:"INVALID"};
  const prior=await ctx.db.query("requests").withIndex("by_key",q=>q.eq("auction",args.auction).eq("participant",p.token).eq("requestId",args.requestId)).unique();
  if(prior)return {status:prior.amount===args.amount?"REPLAY":"KEY_CONFLICT",original:prior.status,...(prior.seq===undefined?{}:{seq:prior.seq})};
  let status:string;let seq:number|undefined;const now=Date.now();
  // Closed/expired requests cannot create unlimited new rows.
  if(a.state!=="open"||now>=a.closesAt)return {status:"CLOSED"};
  const windowCount=now-p.windowStart>=MINUTE?0:p.windowCount;
  // Rate-limit rejection is transient: the same key can be retried after the
  // window. No per-request storage is allocated to throttled attempts.
  if(windowCount>=8)return {status:"RATE_LIMIT",retryAfterMs:Math.max(0,p.windowStart+MINUTE-now)};
  await ctx.db.patch(p._id,{windowStart:windowCount===0?now:p.windowStart,windowCount:windowCount+1});
  if(!p.verified)status="UNVERIFIED";
  else if(args.amount<Math.max(a.floor,a.topBid+100))status="LOW_BID";
  else{
    status="ACCEPTED";seq=await record(ctx,a,"BID",p.label+" placed $"+(args.amount/100).toFixed(2));
    await ctx.db.insert("bids",{auction:a._id,participant:p.token,label:p.label,amount:args.amount,requestId:args.requestId,seq,at:now});
    await ctx.db.patch(a._id,{topBid:args.amount,bidCount:a.bidCount+1,winner:p.token});
  }
  await ctx.db.insert("requests",{auction:args.auction,participant:p.token,requestId:args.requestId,amount:args.amount,status,...(seq===undefined?{}:{seq})});
  return {status,...(seq===undefined?{}:{seq})};
}
export const bid=mutation({args:{auction:auctionId,token:v.string(),amount:v.number(),requestId:v.string()},handler:bidImpl});
async function finalizeClose(ctx:MutationCtx,a:Doc<"auctions">,reason:string){
  if(a.state!=="open")return a;
  const seq=await record(ctx,a,"CLOSED",reason);
  const closesAt=Math.min(a.closesAt,Date.now());await ctx.db.patch(a._id,{state:"closed",closesAt});
  return {...a,seq,state:"closed" as const,closesAt};
}
export const expire=internalMutation({args:{auction:auctionId},handler:async(ctx,args)=>{
  const a=await ctx.db.get(args.auction);if(a&&a.state==="open"&&Date.now()>=a.closesAt)await finalizeClose(ctx,a,"Sandbox expired; highest accepted bid wins");
}});
export const close=mutation({args:{auction:auctionId,owner:v.string()},handler:async(ctx,args)=>{
  const a=await getOwner(ctx,args.auction,args.owner);return {state:(await finalizeClose(ctx,a,"Sandbox closed; highest accepted bid wins")).state};
}});
export const settle=mutation({args:{auction:auctionId,owner:v.string()},handler:async(ctx,args)=>{
  let a=await getOwner(ctx,args.auction,args.owner);
  const existing=await ctx.db.query("orders").withIndex("by_auction",q=>q.eq("auction",a._id)).unique();
  if(existing)return {status:"REPLAY",orderId:existing._id};
  if(a.state==="open"){
    if(Date.now()<a.closesAt)return {status:"OPEN"};
    a=await finalizeClose(ctx,a,"Sandbox expired; highest accepted bid wins");
  }
  if(!a.winner)return {status:"NO_WINNER"};
  const id=await ctx.db.insert("orders",{auction:a._id,winner:a.winner,amount:a.topBid,state:"simulated",paymentKey:"settle:"+a._id,createdAt:Date.now()});
  await record(ctx,a,"SETTLED","One simulated order and charge created for the winning bid");await ctx.db.patch(a._id,{state:"settled"});return {status:"SETTLED",orderId:id};
}});
export const snapshot=query({args:{auction:auctionId,owner:v.optional(v.string()),token:v.optional(v.string())},handler:async(ctx,args)=>{
  const a=await ctx.db.get(args.auction);
  if(!a||Date.now()>=a.retainUntil)return null;
  const participant=args.token?await readParticipant(ctx,args.auction,args.token):null;
  const isOwner=Boolean(args.owner&&a.owner===await capabilityHash(args.owner));
  if(!isOwner&&!participant)return null;
  const bids=await ctx.db.query("bids").withIndex("by_auction_seq",q=>q.eq("auction",a._id)).order("desc").take(100);
  const audit=await ctx.db.query("audit").withIndex("by_auction_seq",q=>q.eq("auction",a._id)).order("desc").take(100);
  const orders=await ctx.db.query("orders").withIndex("by_auction",q=>q.eq("auction",a._id)).take(2);
  const winner=a.winner?await participantByHash(ctx,a._id,a.winner):null;
  return {title:a.title,state:a.state,floor:a.floor,topBid:a.topBid,bidCount:a.bidCount,closesAt:a.closesAt,retainUntil:a.retainUntil,winner:winner?.label??null,isOwner,
    participant:participant?{verified:participant.verified,chances:Math.max(0,3-participant.attempts),label:participant.label}:null,
    bids:bids.map(b=>({label:b.label,amount:b.amount,seq:b.seq,at:b.at})),audit:audit.map(x=>({seq:x.seq,kind:x.kind,message:x.message,at:x.at})),orders:orders.map(o=>({amount:o.amount,state:o.state,createdAt:o.createdAt})),testOnly:a.testOnly};
}});
// Independent bounded reconciliation of the entire synthetic ledger. This is
// internal-only, never an endpoint exposing participant digests or raw keys.
export const reconcileLab=internalQuery({args:{
  auction:auctionId,owner:v.string(),size:v.number(),expectedToken:v.string(),expectedAmount:v.number()
},handler:async(ctx,args)=>{
  const a=await getOwner(ctx,args.auction,args.owner);
  if(!a.testOnly||![100,250,500,1000].includes(args.size))throw Error("Lab only");
  const [bids,audit,requests,participants,orders]=await Promise.all([
    ctx.db.query("bids").withIndex("by_auction_seq",q=>q.eq("auction",a._id)).take(1001),
    ctx.db.query("audit").withIndex("by_auction_seq",q=>q.eq("auction",a._id)).take(1004),
    ctx.db.query("requests").withIndex("by_key",q=>q.eq("auction",a._id)).take(1009),
    ctx.db.query("participants").withIndex("by_auction_token",q=>q.eq("auction",a._id)).take(202),
    ctx.db.query("orders").withIndex("by_auction",q=>q.eq("auction",a._id)).take(2),
  ]);
  const expectedHash=await requiredHash(args.expectedToken);
  const byParticipant=new Map(participants.map(p=>[p.token,p]));
  const requestKey=(p:string,r:string)=>p+":"+r;
  const byRequest=new Map(requests.map(r=>[requestKey(r.participant,r.requestId),r]));
  const byBid=new Map(bids.map(b=>[requestKey(b.participant,b.requestId),b]));
  const top=bids[bids.length-1],order=orders[0];
  const auditOrdered=audit.length===bids.length+3&&audit.length===a.seq&&
    audit.every((event,i)=>event.seq===i+1&&event.kind===(i===0?"OPENED":i===audit.length-2?"CLOSED":i===audit.length-1?"SETTLED":"BID"))&&
    bids.every((b,i)=>b.seq===i+2);
  const requestLedger=requests.length===args.size+8&&byRequest.size===requests.length&&
    byBid.size===bids.length&&bids.length===a.bidCount&&
    bids.every(b=>{const r=byRequest.get(requestKey(b.participant,b.requestId));return r?.status==="ACCEPTED"&&r.amount===b.amount&&r.seq===b.seq})&&
    requests.every(r=>{const b=byBid.get(requestKey(r.participant,r.requestId));return r.status==="ACCEPTED"?Boolean(b):!b&&r.seq===undefined&&["UNVERIFIED","LOW_BID"].includes(r.status)});
  const eligibleBids=participants.length===Math.min(args.size,200)+1&&
    participants.length===a.participantCount&&byParticipant.size===participants.length&&
    bids.every((b,i)=>byParticipant.get(b.participant)?.verified===true&&
      b.label===byParticipant.get(b.participant)?.label&&
      b.amount>=Math.max(a.floor,i===0?0:bids[i-1].amount+100)&&b.amount<=100_000_000)&&
    requests.every(r=>{const p=byParticipant.get(r.participant);return p!==undefined&&(p.verified?r.status!=="UNVERIFIED":r.status==="UNVERIFIED")});
  const exactlyOneOrder=a.state==="settled"&&orders.length===1&&order.amount===args.expectedAmount&&
    order.winner===expectedHash&&order.paymentKey==="settle:"+a._id&&order.state==="simulated";
  const highestEligibleBid=top?.amount===args.expectedAmount&&top.participant===expectedHash&&
    a.topBid===args.expectedAmount&&a.winner===expectedHash;
  return {checks:{auditOrdered,requestLedger,eligibleBids,exactlyOneOrder,highestEligibleBid},
    counts:{auditRows:audit.length,bidRows:bids.length,requestRows:requests.length,participantRows:participants.length,orderRows:orders.length}};
}});
export const labEnroll=internalMutation({args:{auction:auctionId,owner:v.string(),batch:v.array(v.object({token:v.string(),label:v.string(),verified:v.boolean()}))},handler:async(ctx,args)=>{
  const a=await getOwner(ctx,args.auction,args.owner);if(!a.testOnly||args.batch.length>200||a.participantCount!==1)throw Error("Lab only");
  for(const p of args.batch)await ctx.db.insert("participants",{auction:a._id,token:await requiredHash(p.token),label:p.label,verified:p.verified,challenge:17,attempts:0,windowStart:Date.now(),windowCount:0});
  await ctx.db.patch(a._id,{participantCount:args.batch.length+1});
}});
// Chunked, scheduled retention cleanup. Every query is restricted to this auction.
export const purge=internalMutation({args:{auction:auctionId},handler:async(ctx,args)=>{
  const a=await ctx.db.get(args.auction);if(!a||Date.now()<a.retainUntil)return;
  const batches=[
    await ctx.db.query("participants").withIndex("by_auction_token",q=>q.eq("auction",a._id)).take(100),
    await ctx.db.query("invites").withIndex("by_auction_hash",q=>q.eq("auction",a._id)).take(100),
    await ctx.db.query("bids").withIndex("by_auction_seq",q=>q.eq("auction",a._id)).take(100),
    await ctx.db.query("requests").withIndex("by_key",q=>q.eq("auction",a._id)).take(100),
    await ctx.db.query("audit").withIndex("by_auction_seq",q=>q.eq("auction",a._id)).take(100),
    await ctx.db.query("orders").withIndex("by_auction",q=>q.eq("auction",a._id)).take(100),
  ];
  for(const rows of batches)for(const row of rows)await ctx.db.delete(row._id);
  if(batches.some(rows=>rows.length===100))await ctx.scheduler.runAfter(0,ref("purge"),{auction:a._id});
  else await ctx.db.delete(a._id);
}});
