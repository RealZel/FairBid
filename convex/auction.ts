import { mutationGeneric as mutation, queryGeneric as query, internalMutationGeneric as internalMutation, actionGeneric as action, makeFunctionReference } from "convex/server";
import {v} from "convex/values";
const auctionId=v.id("auctions");
const safeKey=(s:string)=>/^[a-zA-Z0-9_-]{8,100}$/.test(s);
const validCents=(n:number)=>Number.isSafeInteger(n)&&n>=100&&n<=100_000_000;
async function readParticipant(ctx:any,auction:any,token:string){return ctx.db.query("participants").withIndex("by_auction_token",(q:any)=>q.eq("auction",auction).eq("token",token)).unique()}
async function getOwner(ctx:any,id:any,owner:string){const a:any=await ctx.db.get(id);if(!a||a.owner!==owner)throw new Error("Sandbox access required");return a}
async function record(ctx:any,a:any,kind:string,message:string){let seq=a.seq+1; await ctx.db.patch(a._id,{seq});await ctx.db.insert("audit",{auction:a._id,seq,at:Date.now(),kind,message});return seq}
async function consumeBudget(ctx:any,key:string,max:number){
  const t=Date.now();const previous=await ctx.db.query("budgets").withIndex("by_key",(q:any)=>q.eq("key",key)).unique();
  if(!previous){await ctx.db.insert("budgets",{key,windowStart:t,count:1});return}
  if(t-previous.windowStart>=3600000){await ctx.db.patch(previous._id,{windowStart:t,count:1});return}
  if(previous.count>=max)throw new Error("Sandbox capacity reached. Try later.");
  await ctx.db.patch(previous._id,{count:previous.count+1});
}
const seedRef=makeFunctionReference<"mutation">("auction:create");
export const openSandbox=action({args:{},handler:async(ctx):Promise<any>=>{
  // Server-issued random bearer secrets, never included in public audit output.
  const owner=crypto.randomUUID(),token=crypto.randomUUID(),invite=crypto.randomUUID();return ctx.runMutation(seedRef,{owner,token,invite,challenge:5+Math.floor(Math.random()*90),testOnly:false});
}});
export const create=internalMutation({args:{owner:v.string(),token:v.string(),invite:v.string(),challenge:v.number(),testOnly:v.boolean()},handler:async(ctx,args)=>{
  const t=Date.now();
  await consumeBudget(ctx,args.testOnly?"lab":"sandbox",args.testOnly?12:120);
  const id=await ctx.db.insert("auctions",{owner:args.owner,invite:args.invite,participantCount:1,title:"The Aurora Edition",state:"open",closesAt:t+1000*60*30,floor:25000,topBid:0,bidCount:0,seq:0,testOnly:args.testOnly});
  await ctx.db.insert("participants",{auction:id,token:args.token,label:"You",challenge:args.challenge,verified:args.testOnly,attempts:0,windowStart:t,windowCount:0});
  await record(ctx,await ctx.db.get(id),"OPENED","Sandbox auction opened; no real funds or assets");
  return {id,owner:args.owner,token:args.token,invite:args.invite,challenge:args.challenge};
}});
const joinRef=makeFunctionReference<"mutation">("auction:join");
export const joinSandbox=action({args:{auction:auctionId,invite:v.string()},handler:async(ctx,args):Promise<any>=>{
  return ctx.runMutation(joinRef,{...args,token:crypto.randomUUID(),challenge:5+Math.floor(Math.random()*90)});
}});
export const join=internalMutation({args:{auction:auctionId,invite:v.string(),token:v.string(),challenge:v.number()},handler:async(ctx,args)=>{
  const a:any=await ctx.db.get(args.auction);if(!a||a.invite!==args.invite||a.testOnly||a.state!=="open"||Date.now()>=a.closesAt)throw Error("Invitation unavailable");
  if(a.participantCount>=40)throw Error("Sandbox has reached 40 participants");
  const count=a.participantCount+1;await ctx.db.patch(a._id,{participantCount:count});
  await ctx.db.insert("participants",{auction:a._id,token:args.token,label:"Guest "+count,challenge:args.challenge,verified:false,attempts:0,windowStart:Date.now(),windowCount:0});
  return {id:a._id,token:args.token,challenge:args.challenge};
}});
export const verify=mutation({args:{auction:auctionId,token:v.string(),answer:v.number()},handler:async(ctx,args)=>{
  const p=await readParticipant(ctx,args.auction,args.token);if(!p)return {ok:false,reason:"Unknown participant"};if(p.verified)return {ok:true,reason:"Already verified"};
  if(p.attempts>=3)return {ok:false,reason:"Challenge locked after 3 tries"};
  const ok=args.answer===p.challenge+7;await ctx.db.patch(p._id,{verified:ok,attempts:p.attempts+1});
  return {ok,reason:ok?"Demo participant verified":"Incorrect answer"};
}});
async function bidImpl(ctx:any,args:any){
  const a=await ctx.db.get(args.auction);const p=await readParticipant(ctx,args.auction,args.token);
  if(!a||!p||!safeKey(args.requestId)||!validCents(args.amount))return {status:"INVALID"};
  const prior=await ctx.db.query("requests").withIndex("by_key",(q:any)=>q.eq("auction",args.auction).eq("participant",p.token).eq("requestId",args.requestId)).unique();
  if(prior)return {status:prior.amount===args.amount?"REPLAY":"KEY_CONFLICT",original:prior.status,seq:prior.seq};
  let status:string;let seq:number|undefined;const now=Date.now();
  const windowCount=now-p.windowStart>=60_000?0:p.windowCount;
  if(windowCount>=8)return {status:"RATE_LIMIT"};
  await ctx.db.patch(p._id,{windowStart:windowCount===0?now:p.windowStart,windowCount:windowCount+1});
  if(!p.verified)status="UNVERIFIED";else if(a.state!=="open"||now>=a.closesAt)status="CLOSED";
  else if(args.amount<Math.max(a.floor,a.topBid+100))status="LOW_BID";
  else{
    status="ACCEPTED";seq=await record(ctx,a,"BID",p.label+" placed $"+(args.amount/100).toFixed(2));
    await ctx.db.insert("bids",{auction:a._id,participant:p.token,label:p.label,amount:args.amount,requestId:args.requestId,seq,at:now});
    await ctx.db.patch(a._id,{topBid:args.amount,bidCount:a.bidCount+1,winner:p.token});
  }
  await ctx.db.insert("requests",{auction:args.auction,participant:p.token,requestId:args.requestId,amount:args.amount,status,...(seq===undefined?{}:{seq})});
  return {status,seq};
}
export const bid=mutation({args:{auction:auctionId,token:v.string(),amount:v.number(),requestId:v.string()},handler:bidImpl});
export const close=mutation({args:{auction:auctionId,owner:v.string()},handler:async(ctx,args)=>{
  const a=await getOwner(ctx,args.auction,args.owner);if(a.state!=="open")return {state:a.state};
  await record(ctx,a,"CLOSED","Sandbox closed; highest accepted bid wins");await ctx.db.patch(a._id,{state:"closed",closesAt:Math.min(a.closesAt,Date.now())});return {state:"closed"};
}});
export const settle=mutation({args:{auction:auctionId,owner:v.string()},handler:async(ctx,args)=>{
  const a=await getOwner(ctx,args.auction,args.owner);
  const existing=await ctx.db.query("orders").withIndex("by_auction",q=>q.eq("auction",a._id)).unique();
  if(existing)return {status:"REPLAY",orderId:existing._id};
  if(a.state==="open"&&Date.now()<a.closesAt)return {status:"OPEN"};
  if(!a.winner)return {status:"NO_WINNER"};
  const id=await ctx.db.insert("orders",{auction:a._id,winner:a.winner,amount:a.topBid,state:"simulated",paymentKey:"settle:"+a._id,createdAt:Date.now()});
  await record(ctx,a,"SETTLED","One simulated order and charge created for the winning bid");await ctx.db.patch(a._id,{state:"settled"});return {status:"SETTLED",orderId:id};
}});
export const snapshot=query({args:{auction:auctionId,owner:v.optional(v.string()),token:v.optional(v.string())},handler:async(ctx,args)=>{
  const a:any=await ctx.db.get(args.auction);if(!a||!(args.owner&&a.owner===args.owner)&&!(args.token&&await readParticipant(ctx,args.auction,args.token)))throw Error("Sandbox access required");
  const bids=await ctx.db.query("bids").withIndex("by_auction_seq",q=>q.eq("auction",a._id)).order("desc").take(100);
  const audit=await ctx.db.query("audit").withIndex("by_auction_seq",q=>q.eq("auction",a._id)).order("desc").take(100);
  const orders=await ctx.db.query("orders").withIndex("by_auction",q=>q.eq("auction",a._id)).collect();
  const winner=a.winner?await readParticipant(ctx,a._id,a.winner):null;
  return {title:a.title,state:a.state,floor:a.floor,topBid:a.topBid,bidCount:a.bidCount,closesAt:a.closesAt,winner:winner?.label??null,
    bids:bids.map(b=>({label:b.label,amount:b.amount,seq:b.seq,at:b.at})),audit:audit.map(x=>({seq:x.seq,kind:x.kind,message:x.message,at:x.at})),orders:orders.map(o=>({amount:o.amount,state:o.state,createdAt:o.createdAt})),testOnly:a.testOnly};
}});
export const labEnroll=internalMutation({args:{auction:auctionId,owner:v.string(),batch:v.array(v.object({token:v.string(),label:v.string(),verified:v.boolean()}))},handler:async(ctx,args)=>{
  const a=await getOwner(ctx,args.auction,args.owner);if(!a.testOnly||args.batch.length>200)throw Error("Lab only");
  for(const p of args.batch)await ctx.db.insert("participants",{auction:a._id,...p,challenge:17,attempts:0,windowStart:Date.now(),windowCount:0});
}});
