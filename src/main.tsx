import React,{useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {ConvexProvider,ConvexReactClient,useAction,useMutation,useQuery} from "convex/react";
import {makeFunctionReference} from "convex/server";
import * as Sentry from "@sentry/react";
import {Activity,ArrowRight,ArrowUpRight,Check,ChevronRight,Clock,Database,Download,Fingerprint,Gavel,LockKeyhole,Play,RefreshCw,ShieldCheck,Terminal,TriangleAlert,X,Copy} from "lucide-react";
import "./style.css";
const dsn=import.meta.env.VITE_SENTRY_DSN;
const sentryRelease=/^[0-9a-f]{40}$/.test(import.meta.env.VITE_FAIRBID_RELEASE||"")?"fairbid@"+import.meta.env.VITE_FAIRBID_RELEASE:undefined;
const sentryEnvironment=import.meta.env.PROD?"production":"development";
if(dsn) Sentry.init({dsn,release:sentryRelease,environment:sentryEnvironment,sendClientReports:false,defaultIntegrations:false,dataCollection:{userInfo:false,cookies:false,httpHeaders:false,httpBodies:[],urlQueryParams:false,stackFrameVariables:false,frameContextLines:0},tracesSampleRate:0,beforeSend(event){
  // Send only a sanitized error type and explicitly allowed non-identifying tags.
  return {type:event.type,event_id:event.event_id,timestamp:event.timestamp,platform:"javascript",level:event.level,environment:sentryEnvironment,release:sentryRelease,exception:{values:[{type:"FairBidHandledFault",value:event.tags?.scenario==="lost_ack"?"Simulated settlement acknowledgement lost":"An unexpected sanitized client error"}]},tags:{scenario:event.tags?.scenario==="lost_ack"?"lost_ack":"client_error"}};
}});
const action=(x:string)=>makeFunctionReference<"action">(x);
const mut=(x:string)=>makeFunctionReference<"mutation">(x);
const query=(x:string)=>makeFunctionReference<"query">(x);
const money=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n/100);
const key=()=>crypto.randomUUID();
type Session={id:string;owner?:string;token:string;challenge:number};
type BidAttempt={amount:number;requestId:string};
const SESSION_KEY="fairbid-session-v2";
const safeStorage=(fn:()=>void)=>{try{fn()}catch{/* Demo works without browser storage. */}};
function readSession():Session|null{try{const s=JSON.parse(sessionStorage.getItem(SESSION_KEY)||"null");return s&&typeof s.id==="string"&&/^[a-z0-9]{20,64}$/.test(s.id)&&typeof s.token==="string"&&/^[a-zA-Z0-9_-]{8,100}$/.test(s.token)&&Number.isSafeInteger(s.challenge)&&(s.owner===undefined||typeof s.owner==="string"&&/^[a-zA-Z0-9_-]{8,100}$/.test(s.owner))?s:null}catch{return null}}
function parseCents(value:string):number|null{
  const match=value.trim().match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
  if(!match)return null;const exact=Number(match[1])*100+Number((match[2]||"").padEnd(2,"0"));
  return exact>=100&&exact<=100_000_000?exact:null;
}
type Audit={seq:number;kind:string;message:string;at:number};
type LabResult={reportVersion?:number;reconciliation?:{auditRows:number;bidRows:number;requestRows:number;participantRows:number;orderRows:number};size:number;attempts:number;contentionRetries?:number;statuses:Record<string,number>;accepted:number;rateLimited:number;replays:number;settlementWrites:number;settlementReplays:number;orderCount:number;winner:string;winningAmount:number;expectedAmount:number;elapsedMs:number;audit:Audit[];checks:Record<string,boolean>;passed:boolean};
// A report contains only returned synthetic outcomes, not session capabilities.
function downloadReport(result:LabResult){
 const blob=new Blob([JSON.stringify({project:"FairBid",scope:"Synthetic auction; no real funds",...result},null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`fairbid-integrity-${result.size}-bids.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const cls=(...a:(string|false|undefined)[])=>a.filter(Boolean).join(" ");
function PixelMark(){return <span className="pixel-mark" aria-hidden="true"><i/></span>}
function Recovery(){return <div className="no-backend" role="alert"><h1>FairBid</h1><p>We couldn’t restore this sandbox. Reload to try again, or start a fresh sandbox if this session is no longer valid.</p><div className="sizes"><button className="secondary" onClick={()=>location.reload()}>Reload</button><button className="primary" onClick={()=>{safeStorage(()=>{const s=readSession();if(s)sessionStorage.removeItem(SESSION_KEY+":pending:"+s.id);sessionStorage.removeItem(SESSION_KEY)});location.reload()}}>Start fresh</button></div></div>}
function AuroraArt(){return <img className="art" src={`${import.meta.env.BASE_URL}art/aurora-city.png`} width="1448" height="1086" alt="Pixel art of a futuristic waterfront city reflected in a canal at sunset" fetchPriority="high"/>}
function LabArt(){return <img className="lab-art" src={`${import.meta.env.BASE_URL}art/integrity-vault.png`} alt="" width="1536" height="1024" loading="lazy"/>}
function App(){
 const open=useAction(action("auction:openSandbox")),join=useAction(action("auction:joinSandbox")),issueInvite=useAction(action("auction:issueInvite")),run=useAction(action("lab:run")),verify=useMutation(mut("auction:verify")),bid=useMutation(mut("auction:bid")),close=useMutation(mut("auction:close")),settle=useMutation(mut("auction:settle"));
 const [session,setSession]=useState<Session|null>(readSession),[busy,setBusy]=useState(""),[page,setPage]=useState<"auction"|"lab"|"audit">("auction"),[feedback,setFeedback]=useState(""),[answer,setAnswer]=useState(""),[amount,setAmount]=useState("250"),[lastBid,setLastBid]=useState<BidAttempt|null>(null),[pendingBid,setPendingBid]=useState<BidAttempt|null>(null),[size,setSize]=useState(100),[result,setResult]=useState<LabResult|null>(null),[fault,setFault]=useState(false),[seconds,setSeconds]=useState(Date.now()),[inviteLink,setInviteLink]=useState(""),[amountEdited,setAmountEdited]=useState(false),[advanced,setAdvanced]=useState(false);
 const lock=useRef(false);
 const snap=useQuery(query("auction:snapshot"),session?{auction:session.id,token:session.token,...(session.owner?{owner:session.owner}:{})}:"skip") as any;
 const connected=Boolean(session&&snap),verified=Boolean(snap?.participant?.verified),chances=snap?.participant?.chances??3;
 const expired=Boolean(snap&&seconds>=snap.closesAt);
 const isOpen=snap?.state==="open"&&!expired;
 const isOwner=Boolean(session?.owner&&snap?.isOwner);
 const minimum=Math.max(snap?.floor??25000,(snap?.topBid??0)+100);
 const atCeiling=minimum>100_000_000;
 const typedCents=parseCents(amount);
 const canUseMinimum=amountEdited&&!pendingBid&&!atCeiling&&typedCents!==null&&typedCents<minimum;
 // Follow live updates only until the bidder explicitly edits the amount.
 // Never change a pending request's original amount or replay key.
 useEffect(()=>{if(connected&&!amountEdited&&!pendingBid)setAmount((Math.min(minimum,100_000_000)/100).toFixed(2))},[connected,minimum,amountEdited,pendingBid]);
 useEffect(()=>{const t=setInterval(()=>setSeconds(Date.now()),1000);return()=>clearInterval(t)},[]);
 useEffect(()=>{if(!session)return;safeStorage(()=>{const raw=sessionStorage.getItem(SESSION_KEY+":pending:"+session.id);if(raw){const attempt=JSON.parse(raw);if(Number.isSafeInteger(attempt.amount)&&typeof attempt.requestId==="string"){setPendingBid(attempt);setLastBid(attempt);setAmount((attempt.amount/100).toFixed(2))}}})},[session?.id]);
 useEffect(()=>{if(snap===null){setFeedback("This sandbox is no longer available. Start a new sandbox.");setPendingBid(null);setLastBid(null);safeStorage(()=>{sessionStorage.removeItem(SESSION_KEY);if(session)sessionStorage.removeItem(SESSION_KEY+":pending:"+session.id)})}},[snap]);
 const start=async(invitation=false)=>{
  if(lock.current)return;lock.current=true;setBusy("Starting isolated auction");setFeedback("");setInviteLink("");
  const joining=invitation&&location.hash.startsWith("#join=");
  try{
   let s:Session;if(joining){const [auction,invite,...extra]=location.hash.slice(6).split(".");
    // Strip the invitation capability from the address bar before any request.
    history.replaceState(null,"",location.pathname);
    if(!auction||!invite||extra.length)throw Error("Invalid invitation");
    s=await join({auction,invite}) as Session;
   }else{s=await open({}) as Session;}
   if(session)safeStorage(()=>sessionStorage.removeItem(SESSION_KEY+":pending:"+session.id));
   safeStorage(()=>sessionStorage.setItem(SESSION_KEY,JSON.stringify(s)));
   setSession(s);setAnswer("");setAmount("250");setAmountEdited(false);setLastBid(null);setPendingBid(null);setFault(false);setResult(null);setAdvanced(false);setPage("auction");
  }catch{setFeedback(joining?"Invitation expired, already used, or invalid. Ask the host for a new link.":"Unable to start a sandbox. Check the backend or try later.")}
  finally{lock.current=false;setBusy("")}
 };
 useEffect(()=>{if(location.hash.startsWith("#join=")||!session)void start(true)},[]);
 const perform=async(label:string,fn:()=>Promise<void>)=>{
  if(lock.current)return;lock.current=true;setBusy(label);setFeedback("");setInviteLink("");
  try{await fn()}catch{setFeedback("Unable to confirm the request. Retry safely or check the backend.")}
  finally{lock.current=false;setBusy("")}
 };
 const doBid=(repeat=false)=>perform("Submitting bid",async()=>{if(!session)return;
  const cents=parseCents(amount);
  const data=pendingBid??(repeat?lastBid:null)??(cents===null?null:{amount:cents,requestId:key()});
  if(!data){setFeedback("Enter $1–$1,000,000 with at most two decimal places.");return}
  // Keep the exact key and amount before the request. If the response is
  // ambiguous, retry that same attempt (also after page reload in this tab).
  setLastBid(data);setPendingBid(data);safeStorage(()=>sessionStorage.setItem(SESSION_KEY+":pending:"+session.id,JSON.stringify(data)));
  let r:any;try{r=await bid({auction:session.id,token:session.token,...data})}catch{setFeedback("Bid outcome is unconfirmed. Retry the pending bid with the same amount and request key.");return}
  setPendingBid(null);safeStorage(()=>sessionStorage.removeItem(SESSION_KEY+":pending:"+session.id));
  const status=r.status==="REPLAY"?r.original:r.status;
  const messages:Record<string,string>={ACCEPTED:"Bid accepted and recorded in the live audit.",LOW_BID:"Bid is below the minimum increment.",UNVERIFIED:"Complete the demo verification first.",RATE_LIMIT:"Rate limit reached. Retry the request after "+Math.ceil((r.retryAfterMs??60000)/1000)+" seconds.",CLOSED:"Auction is closed.",KEY_CONFLICT:"This request key belongs to a different amount.",INVALID:"Invalid bid or sandbox access."};
  setFeedback(r.status==="REPLAY"?"Duplicate request detected; original result: "+status.replaceAll("_"," ")+".":messages[status]??"Bid not accepted.");
  if(status==="ACCEPTED"){setAmountEdited(false);setAmount((Math.min(Math.max(minimum,data.amount+100),100_000_000)/100).toFixed(2))}
 });
 const doSettle=()=>perform("Settling",async()=>{if(!session?.owner)return;
  const r=await settle({auction:session.id,owner:session.owner});
  if(r.status!=="SETTLED"&&r.status!=="REPLAY"){setFeedback("Settlement not completed: "+r.status);return}
  if(fault&&r.status==="SETTLED"){try{throw new Error("Synthetic lost settlement acknowledgement")}catch(e){if(dsn)Sentry.captureException(e,{tags:{scenario:"lost_ack"}});const retry=await settle({auction:session.id,owner:session.owner});if(retry.status!=="REPLAY"||retry.orderId!==r.orderId){setFeedback("Settlement recovery could not confirm the same order. Check the audit ledger.");return}setFeedback("Simulated acknowledgement lost. Retried safely: "+retry.status+". "+(dsn?"Fault submitted to configured Sentry SDK (delivery not verified).":"Sentry transport disabled: no DSN."));return}}
  setFeedback(r.status==="SETTLED"?"One simulated order created. No money moved.":"Settlement replayed; no additional order or charge.");
 });
 const remaining=Math.max(0,Math.ceil(((snap?.closesAt??seconds)-seconds)/1000));
 const good=result?.reportVersion===2&&result.passed===true&&Object.keys(result.checks).length===10&&Object.values(result.checks).every(Boolean);
 const activeState=!snap?(busy?"Connecting":"Unavailable"):isOpen?"Live auction":snap.state==="settled"?"Settled":"Closed";
 const stateClass=isOpen?"live":snap?.state==="settled"?"settled":"idle";
 const labRunning=busy==="Running synthetic lab";
 const liveBids=(snap?.bids??[]) as {label:string;amount:number;seq:number;at:number}[];
 const audit=(page==="lab"?result?.audit:snap?.audit) as Audit[]|undefined;
 return <div className="shell">
 <header className="topbar">
  <div className="topbar-inner">
   <button className="brand" onClick={()=>setPage("auction")} aria-label="FairBid home"><PixelMark/><span>fairbid<span className="brand-period">.</span></span></button>
   <nav aria-label="Workspace">{([{k:"auction",label:"Live auction",Icon:Gavel},{k:"lab",label:"Integrity lab",Icon:Activity},{k:"audit",label:"Audit ledger",Icon:Database}] as const).map(({k,label,Icon})=><button key={k} className={cls("nav",page===k&&"active")} aria-current={page===k?"page":undefined} onClick={()=>{setPage(k);setFeedback("");setInviteLink("")}}><Icon size={17}/><span>{label}</span></button>)}</nav>
   <div className="header-right"><span className="connection"><span className={cls("dot",connected&&"online")}/>{connected?"Sandbox connected":snap===null?"Sandbox unavailable":busy?"Connecting":"Not connected"}</span><button className="icon-btn" onClick={()=>void start()} aria-label="New sandbox" title="New sandbox" disabled={!!busy}><RefreshCw size={17}/><span>New sandbox</span></button></div>
  </div>
 </header>
 <main className="content">
  <section className="heading"><div><h1>{page==="auction"?"Trust the result. Prove it.":page==="lab"?"Trust, under pressure.":"Every bid leaves a trace."}</h1><p>{page==="auction"?"Live bids. One verifiable winner.":page==="lab"?"Put the auction’s integrity to the test.":"Trace accepted bids and settlement in server order."}</p></div><div className="demo-tag"><LockKeyhole size={15}/> Simulation · No real funds</div></section>
  {page==="auction"&&<>
   <div className="auction-grid">
    <section className="panel artwork" aria-label="Collectible">
     <div className="art-frame"><AuroraArt/><div className="art-overlay"><span className={cls("state",stateClass)}><span className="dot"/>{activeState}</span><span className="lot">1 OF 1</span></div></div>
     <div className="art-caption"><div><span className="label">DIGITAL COLLECTIBLE</span><h2>{snap?.title??"The Aurora Edition"}</h2><p>Pixel art · Future waterfront</p></div><div className="edition-mark" aria-hidden="true"><PixelMark/></div>{isOpen&&<button className="mobile-bid-link secondary" aria-label="Go to bidding panel" onClick={()=>document.getElementById("bidding-panel")?.focus()}>{money(snap.topBid||snap.floor)} <ArrowRight size={15}/></button>}</div>
     <div className="recent"><div className="recent-head"><h3>Recent bids</h3><button className="text-button" onClick={()=>setPage("audit")}>View ledger <ChevronRight size={14}/></button></div>{liveBids.length?liveBids.slice(0,3).map((b,i)=><div className="recent-row" key={b.seq}><span className={cls("bid-avatar",i===0&&"leader")}><Gavel size={15}/></span><span>{b.label}{i===0&&<small>Highest bid</small>}</span><strong>{money(b.amount)}</strong></div>):<p className="empty-bids">No bids yet. Make the first move.</p>}</div>
    </section>
    <section className="panel bid-panel" id="bidding-panel" tabIndex={-1} aria-label="Bidding panel">
     <div className="panel-top"><span className="label">{snap?.topBid?"CURRENT HIGHEST BID":"STARTING PRICE"}</span><span className="pill"><ShieldCheck size={14}/> Server rules</span></div>
     <div className="price">{snap?money(snap.topBid||snap.floor):"—"} <span>USD</span></div><div className="bid-sub">{snap?.bidCount??"—"} accepted bids · {snap?.winner??(snap?"Reserve price":"Not connected")}</div>
     <div className="countrow"><Clock size={17}/><span>Time remaining</span><strong>{isOpen?String(Math.floor(remaining/60)).padStart(2,"0")+":"+String(remaining%60).padStart(2,"0"):snap?"Ended":"—"}</strong></div>
     {snap?.state==="settled"&&<div className="settled-panel"><ShieldCheck size={23}/><div><b>Settlement complete</b><p>{snap.winner} won · One simulated order · No money moved</p></div></div>}
     {isOpen&&<><div className="verify-box"><div className="verify-icon">{verified?<Check size={21}/>:<Fingerprint size={22}/>}</div><div><b>{verified?"Verification complete":"Demo verification"}</b><p>{verified?"Ready to bid.":chances===0?"Challenge locked. Start a new sandbox or request an invite.":"Demo check · not identity verification."}</p></div></div>
     {!verified&&<form className="input-row" onSubmit={e=>{e.preventDefault();if(!session||!isOpen||chances===0||!!busy||!/^\d+$/.test(answer.trim()))return;void perform("Verifying",async()=>{const r=await verify({auction:session.id,token:session.token,answer:Number(answer)});setFeedback(r.ok?"Verification successful.":r.reason+" · "+r.remaining+" attempts remaining")})}}><label htmlFor="answer">{session?session.challenge+" + 7 = ?":"Loading challenge"}</label><input id="answer" value={answer} inputMode="numeric" autoComplete="off" disabled={!isOpen||chances===0||!!busy} onChange={e=>setAnswer(e.target.value)} placeholder="Answer"/><button type="submit" className="secondary compact" disabled={!session||!isOpen||chances===0||!!busy||!/^\d+$/.test(answer.trim())}>Verify</button></form>}</>}
     {(isOpen||pendingBid)&&<form className="bid-form" onSubmit={e=>{e.preventDefault();if(!session||!!busy||(!pendingBid&&(!isOpen||!verified||atCeiling)))return;void doBid()}}><label className="label" htmlFor="bid-amount">YOUR BID · USD</label><div className="amount"><span>$</span><input id="bid-amount" type="text" inputMode="decimal" autoComplete="off" aria-describedby="bid-minimum" value={amount} disabled={!!pendingBid||!!busy||!isOpen||atCeiling} onChange={e=>{setAmountEdited(true);setAmount(e.target.value)}}/></div><p id="bid-minimum" className="small muted">{pendingBid?"Retry will use the original amount and request key.":atCeiling?"Maximum supported price reached.":"Minimum next bid: "+money(minimum)}{canUseMinimum&&<button type="button" className="text-button use-minimum" onClick={()=>{setAmountEdited(false);setAmount((minimum/100).toFixed(2))}}>Use minimum</button>}</p><button type="submit" className="primary full" disabled={!session||!!busy||(!pendingBid&&(!isOpen||!verified||atCeiling))}><Gavel size={19}/> {pendingBid?"Retry pending bid":"Place bid"} <ArrowRight size={18}/></button></form>}
     {isOwner&&isOpen&&session?.owner&&<button className="secondary invite-button" disabled={!!busy} onClick={()=>perform("Copying invite",async()=>{const r=await issueInvite({auction:session.id,owner:session.owner});const url=location.origin+location.pathname+"#join="+session.id+"."+r.invite;try{await navigator.clipboard.writeText(url);setFeedback("Invitation link copied. It expires in five minutes and can be used once.")}catch{setInviteLink(url);setFeedback("Copy this one-use invitation. It expires in five minutes.")}})}><Copy size={15}/> Invite another participant</button>}
     {inviteLink&&<input className="invite-fallback" aria-label="One-use invitation link" value={inviteLink} readOnly onFocus={e=>e.currentTarget.select()}/>}
     {(isOwner||lastBid)&&<div className="demo-controls">
      <button className="disclosure" type="button" aria-expanded={advanced} aria-controls="advanced-controls" onClick={()=>setAdvanced(v=>!v)}><Terminal size={15}/> Demo controls <ChevronRight className={advanced?"rotated":""} size={16}/></button>
      {advanced&&<div id="advanced-controls"><button className="text-button" disabled={!lastBid||!!busy} onClick={()=>void doBid(true)}><RefreshCw size={14}/> Replay last request (test)</button>
       {isOwner&&session?.owner&&<><div className="row"><button className="secondary compact" disabled={!!busy||!isOpen} onClick={()=>perform("Closing",async()=>{await close({auction:session.id,owner:session.owner});setFeedback("Sandbox auction closed.")})}>Close sandbox</button><button className="secondary compact" disabled={!!busy||isOpen||!snap?.winner} onClick={()=>void doSettle()}>Settle / retry</button></div><label className="fault"><input type="checkbox" checked={fault} onChange={e=>setFault(e.target.checked)}/> Simulate lost settlement acknowledgement</label>{!isOpen&&!snap?.winner&&snap&&<p>No winning bid. Nothing to settle.</p>}</>}
      </div>}
     </div>}
     {feedback&&<div role="status" className="notice">{feedback}</div>}{busy&&<div role="status" className="notice">{busy}…</div>}
     {!connected&&!busy&&<button className="secondary full" onClick={()=>void start()}>Start a new sandbox <ArrowRight size={16}/></button>}
    </section>
   </div>
   <section className="trust-strip" aria-label="Auction safeguards"><Feature icon={<ShieldCheck/>} title="Atomic winner selection" desc="One highest accepted bid."/><Feature icon={<Fingerprint/>} title="Bounded requests" desc="Demo verification and throttling."/><Feature icon={<LockKeyhole/>} title="Replay-safe settlement" desc="One simulated order, even after retries."/><button className="lab-link" onClick={()=>setPage("lab")}>Test the system <ArrowUpRight size={16}/></button></section>
  </>}
  {page==="lab"&&<><section className="panel lab-control"><div className="lab-copy"><h2>Synthetic auction stress test</h2><p>Run concurrent synthetic bids, blocked requests and settlement retries against Convex. Up to 4 tests per sandbox; batches of up to 25 concurrent calls.</p><div className="sizes" role="group" aria-label="Synthetic bid count">{[100,250,500,1000].map(n=><button key={n} className={cls("secondary",size===n&&"selected")} aria-pressed={size===n} disabled={!!busy} onClick={()=>{setSize(n);setResult(null)}}>{n.toLocaleString("en-US")}</button>)}</div><button className="primary" disabled={!!busy||!isOwner} onClick={()=>perform("Running synthetic lab",async()=>{if(!session?.owner)return;setResult(null);setResult(await run({size,auction:session.id,owner:session.owner}) as LabResult)})}><Play size={17}/> {labRunning?"Running…":"Run stress test"}</button>{!isOwner&&<p className="small muted">Only the sandbox host can run the lab.</p>}</div><LabArt/></section>
   {feedback&&<div role="status" className="notice">{feedback}</div>}
   {result?<><div role="status" className={cls("result-banner",!good&&"warn")}><div>{good?<ShieldCheck size={30}/>:<TriangleAlert size={30}/>}</div><div><h2>{good?"Integrity invariants passed":result.reportVersion!==2?"Backend update required":"Invariant failure detected"}</h2><p>{result.attempts.toLocaleString("en-US")} synthetic operations · {(result.elapsedMs/1000).toFixed(2)} s{result.contentionRetries?` · ${result.contentionRetries} safe retries`:""}</p></div><span className="pill">{good?"10/10 PASS":"FAIL"}</span></div><section className="metrics"><Metric label="Blocked burst requests" val={result.rateLimited}/><Metric label="Duplicate bid replays" val={result.replays}/><Metric label="Settlement replays" val={result.settlementReplays}/><Metric label="Simulated orders" val={result.orderCount}/></section><div className="lab-grid"><section className="panel breakdown"><h2>Bid outcomes</h2>{Object.entries(result.statuses).map(([k,n])=><div key={k} className="bar-row"><span>{k.replaceAll("_"," ")}</span><div className="track"><div style={{width:100*n/result.size+"%"}}/></div><b>{n}</b></div>)}{result.reconciliation&&<div className="reconcile-details"><h3>Ledger reconciliation</h3><div className="reconcile-flow"><div><strong>{result.reconciliation.requestRows.toLocaleString("en-US")}</strong><span>Stored requests</span></div><ArrowRight size={16}/><div><strong>{result.reconciliation.bidRows.toLocaleString("en-US")}</strong><span>Accepted bids</span></div><ArrowRight size={16}/><div><strong>{result.reconciliation.orderRows}</strong><span>Orders</span></div></div><p className="small muted">{result.reconciliation.auditRows.toLocaleString("en-US")} audit events · {result.reconciliation.participantRows.toLocaleString("en-US")} participants checked</p></div>}<div className="report-actions"><p className="muted">Winner: {result.winner} · {money(result.winningAmount)}</p><button className="secondary compact" onClick={()=>downloadReport(result)}><Download size={15}/> Download test report</button></div></section><section className="panel breakdown"><h2>Final invariant checks</h2>{[[result.checks.exactlyOneOrder,"Exactly one correct order"],[result.checks.exactlyOneSettlement,"Exactly one simulated charge"],[result.checks.highestEligibleBid,"Correct eligible participant won"],[result.checks.identicalBidReplays,"Duplicate bid keys preserved"],[result.checks.throttling,"Rapid requests throttled"],[result.checks.unverifiedRejected,"Unverified bids rejected"],[result.checks.validOutcomes,"All workload outcomes accounted for"],[result.checks.auditOrdered,"Full audit sequence reconciled"],[result.checks.requestLedger,"Every accepted request matches one bid"],[result.checks.eligibleBids,"Only eligible bids recorded"]].map(([ok,label])=><div className={cls("checkrow",!ok&&"failed")} key={String(label)}>{ok?<Check size={18}/>:<X size={18}/>} <span>{label}</span></div>)}</section></div></>:<div className="panel empty" role="status"><Activity size={32}/><h2>{labRunning?"Testing auction invariants…":"Ready to test"}</h2><p>{labRunning?"Running on the local or configured Convex backend.":"Choose a workload to see real, calculated results."}</p>{labRunning&&<div className="loading-bar"/>}</div>}</>}
  {(page==="audit"||page==="lab"&&result)&&<section className="panel ledger"><div className="ledger-head"><div><h2>Audit ledger</h2><p>Newest first · Up to 100 server-ordered events</p></div><span className="pill"><Database size={14}/> Server-ordered</span></div><div className="table-scroll" tabIndex={0} role="region" aria-label="Audit event table"><table><caption className="sr-only">Auction audit events, newest first</caption><thead><tr><th scope="col">SEQ</th><th scope="col">EVENT</th><th scope="col">DETAIL</th><th scope="col">TIME</th></tr></thead><tbody>{audit?.map(a=><tr key={a.seq}><td>#{String(a.seq).padStart(4,"0")}</td><td><span className="event-name">{a.kind}</span></td><td>{a.message}</td><td>{new Date(a.at).toLocaleTimeString()}</td></tr>)}</tbody></table></div>{!audit?.length&&<p>No events yet.</p>}</section>}
  <footer><span><PixelMark/> FairBid · Build Break</span><span>Convex · Sentry {dsn?"configured":"not configured"}</span></footer>
 </main></div>
}

function Feature({icon,title,desc}:{icon:React.ReactNode,title:string,desc:string}){return <div className="feature"><div>{icon}</div><section><b>{title}</b><p>{desc}</p></section></div>}
function Metric({label,val}:{label:string,val:React.ReactNode}){return <div className="panel metric"><span>{label}</span><strong>{val}</strong></div>}
const url=import.meta.env.VITE_CONVEX_URL;
createRoot(document.getElementById("root")!).render(url?<ConvexProvider client={new ConvexReactClient(url)}><Sentry.ErrorBoundary fallback={<Recovery/>}><App/></Sentry.ErrorBoundary></ConvexProvider>:<div className="no-backend"><h1>FairBid</h1><p>Set VITE_CONVEX_URL and start the backend. No mock auction data is displayed.</p></div>);
