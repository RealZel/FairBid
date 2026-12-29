import React,{useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {ConvexProvider,ConvexReactClient,useAction,useMutation,useQuery} from "convex/react";
import {makeFunctionReference} from "convex/server";
import * as Sentry from "@sentry/react";
import {Activity,ArrowRight,ArrowUpRight,Check,ChevronRight,Clock,Database,Fingerprint,Gavel,Layers3,LockKeyhole,Play,RefreshCw,ShieldCheck,Sparkles,Terminal,TriangleAlert,X} from "lucide-react";
import "./style.css";
const dsn=import.meta.env.VITE_SENTRY_DSN;
if(dsn) Sentry.init({dsn,defaultIntegrations:false,dataCollection:{userInfo:false,cookies:false,httpHeaders:false,httpBodies:[],urlQueryParams:false,stackFrameVariables:false,frameContextLines:0},tracesSampleRate:0,beforeSend(event){
  // Send only a sanitized error type and explicitly allowed non-identifying tags.
  return {type:event.type,event_id:event.event_id,timestamp:event.timestamp,platform:"javascript",level:event.level,exception:{values:[{type:"FairBidHandledFault",value:event.tags?.scenario==="lost_ack"?"Simulated settlement acknowledgement lost":"An unexpected sanitized client error"}]},tags:{scenario:event.tags?.scenario==="lost_ack"?"lost_ack":"client_error"}};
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
function readSession():Session|null{try{const s=JSON.parse(sessionStorage.getItem(SESSION_KEY)||"null");return s&&typeof s.id==="string"&&typeof s.token==="string"&&typeof s.challenge==="number"?s:null}catch{return null}}
function parseCents(value:string):number|null{
  const match=value.trim().match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
  if(!match)return null;const exact=Number(match[1])*100+Number((match[2]||"").padEnd(2,"0"));
  return exact>=100&&exact<=100_000_000?exact:null;
}
type Audit={seq:number;kind:string;message:string;at:number};
type LabResult={size:number;attempts:number;statuses:Record<string,number>;accepted:number;rateLimited:number;replays:number;settlementWrites:number;settlementReplays:number;orderCount:number;winner:string;winningAmount:number;expectedAmount:number;elapsedMs:number;audit:Audit[];checks:Record<string,boolean>;passed:boolean};
const cls=(...a:(string|false|undefined)[])=>a.filter(Boolean).join(" ");
function AuroraArt(){return <svg className="art" viewBox="0 0 640 520" role="img" aria-label="Abstract sculptural Aurora digital collectible">
  <defs><radialGradient id="halo"><stop stopColor="#638f83" stopOpacity=".9"/><stop offset="1" stopColor="#142a2a" stopOpacity="0"/></radialGradient><linearGradient id="ring" x2="1" y2="1"><stop stopColor="#e9f5d6"/><stop offset=".25" stopColor="#79ac96"/><stop offset=".45" stopColor="#143d3b"/><stop offset=".68" stopColor="#b4d7b1"/><stop offset="1" stopColor="#426f61"/></linearGradient><linearGradient id="side" x1="0" x2="1" y2="1"><stop stopColor="#2d4d47"/><stop offset=".5" stopColor="#102d2c"/><stop offset="1" stopColor="#789b78"/></linearGradient><pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#738e7f" opacity=".13"/></pattern><filter id="blur"><feGaussianBlur stdDeviation="20"/></filter></defs>
  <rect width="640" height="520" rx="8" fill="#152726"/><rect width="640" height="520" fill="url(#grid)"/><ellipse cx="312" cy="248" rx="300" ry="250" fill="url(#halo)"/><ellipse cx="315" cy="449" rx="145" ry="21" fill="#020b0b" filter="url(#blur)" opacity=".8"/>
  <g transform="translate(320 250) rotate(-23)"><path d="M-145 0C-145-90 -65-151 0-151S145-90 145 0 65 151 0 151-145 90-145 0 M-77 0C-77 43-41 80 0 80S77 43 77 0 41-80 0-80-77-43-77 0" fill="url(#side)" fillRule="evenodd" transform="translate(20 20)"/><path d="M-145 0C-145-90 -65-151 0-151S145-90 145 0 65 151 0 151-145 90-145 0 M-77 0C-77 43-41 80 0 80S77 43 77 0 41-80 0-80-77-43-77 0" fill="url(#ring)" stroke="#d4e5be" strokeWidth="1.5" fillRule="evenodd"/>{Array.from({length:26},(_,i)=><ellipse key={i} cx="0" cy="0" rx={78+i*2.35} ry={81+i*2.5} fill="none" stroke={i%4===0?"#dce9cc":"#182f2c"} opacity={i%4===0?".27":".22"} strokeWidth=".7"/>)}<path d="M-136-25C-125-94-64-144 2-145M62 131C109 102 139 61 143 7" fill="none" stroke="#ecf8d7" opacity=".7" strokeWidth="3" strokeLinecap="round"/></g>
  <g fontSize="13" fill="#c6d9c7" fontFamily="monospace" opacity=".65"><text x="27" y="38">AURORA / 001</text><text x="27" y="489">EDITION · 1 OF 1</text><text x="548" y="489">FAIR / 01</text></g><path d="M608 24v24m-12-12h24M32 452v24m-12-12h24" stroke="#bce2be" opacity=".5"/>
</svg>}
function App(){
 const open=useAction(action("auction:openSandbox")),join=useAction(action("auction:joinSandbox")),issueInvite=useAction(action("auction:issueInvite")),run=useAction(action("lab:run")),verify=useMutation(mut("auction:verify")),bid=useMutation(mut("auction:bid")),close=useMutation(mut("auction:close")),settle=useMutation(mut("auction:settle"));
 const [session,setSession]=useState<Session|null>(readSession),[busy,setBusy]=useState(""),[page,setPage]=useState<"auction"|"lab"|"audit">("auction"),[feedback,setFeedback]=useState(""),[answer,setAnswer]=useState(""),[amount,setAmount]=useState("250"),[lastBid,setLastBid]=useState<BidAttempt|null>(null),[pendingBid,setPendingBid]=useState<BidAttempt|null>(null),[size,setSize]=useState(100),[result,setResult]=useState<LabResult|null>(null),[fault,setFault]=useState(false),[seconds,setSeconds]=useState(Date.now()),[inviteLink,setInviteLink]=useState("");
 const lock=useRef(false);
 const snap=useQuery(query("auction:snapshot"),session?{auction:session.id,token:session.token,...(session.owner?{owner:session.owner}:{})}:"skip") as any;
 const connected=Boolean(session&&snap),verified=Boolean(snap?.participant?.verified),chances=snap?.participant?.chances??3;
 const expired=Boolean(snap&&seconds>=snap.closesAt);
 const isOpen=snap?.state==="open"&&!expired;
 const isOwner=Boolean(session?.owner&&snap?.isOwner);
 const minimum=Math.max(snap?.floor??25000,(snap?.topBid??0)+100);
 useEffect(()=>{const t=setInterval(()=>setSeconds(Date.now()),1000);return()=>clearInterval(t)},[]);
 useEffect(()=>{if(!session)return;safeStorage(()=>{const raw=sessionStorage.getItem(SESSION_KEY+":pending:"+session.id);if(raw){const attempt=JSON.parse(raw);if(Number.isSafeInteger(attempt.amount)&&typeof attempt.requestId==="string"){setPendingBid(attempt);setLastBid(attempt);setAmount((attempt.amount/100).toFixed(2))}}})},[session?.id]);
 useEffect(()=>{if(snap===null){setFeedback("This sandbox is no longer available. Start a new sandbox.");safeStorage(()=>sessionStorage.removeItem(SESSION_KEY))}},[snap]);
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
   setSession(s);setAnswer("");setAmount("250");setLastBid(null);setPendingBid(null);setFault(false);setResult(null);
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
  if(status==="ACCEPTED")setAmount(((data.amount+100)/100).toFixed(2));
 });
 const doSettle=()=>perform("Settling",async()=>{if(!session?.owner)return;
  const r=await settle({auction:session.id,owner:session.owner});
  if(r.status!=="SETTLED"&&r.status!=="REPLAY"){setFeedback("Settlement not completed: "+r.status);return}
  if(fault&&r.status==="SETTLED"){try{throw new Error("Synthetic lost settlement acknowledgement")}catch(e){if(dsn)Sentry.captureException(e,{tags:{scenario:"lost_ack"}});const retry=await settle({auction:session.id,owner:session.owner});setFeedback("Simulated acknowledgement lost. Retried safely: "+retry.status+". "+(dsn?"Fault submitted to configured Sentry SDK (delivery not verified).":"Sentry transport disabled: no DSN."));return}}
  setFeedback(r.status==="SETTLED"?"One simulated order created. No money moved.":"Settlement replayed; no additional order or charge.");
 });
 const remaining=Math.max(0,Math.floor(((snap?.closesAt??seconds)-seconds)/1000));
 const good=result?.passed===true;
 const audit=(page==="lab"?result?.audit:snap?.audit) as Audit[]|undefined;
 return <div className="shell">
 <aside><div className="brand"><div className="mark"><Layers3 size={25}/></div><div>fairbid<span>.</span><small>FAIR BY DESIGN</small></div></div><div className="nav-label">WORKSPACE</div>
  <nav>{([{k:"auction",label:"Live auction",Icon:Gavel},{k:"lab",label:"Integrity lab",Icon:Activity},{k:"audit",label:"Audit ledger",Icon:Database}] as const).map(({k,label,Icon})=><button key={k} className={cls("nav",page===k&&"active")} aria-current={page===k?"page":undefined} onClick={()=>{setPage(k);setFeedback("");setInviteLink("")}}><Icon size={19}/>{label}{page===k&&<ChevronRight size={16} className="chev"/>}</button>)}</nav>
  <div className="aside-bottom"><div className="status-card"><div className="mini-dot"/> <span>{connected?"Sandbox connected":snap===null?"Sandbox unavailable":busy?"Connecting":"Not connected"}</span><small>Convex-backed demo</small></div><div className="aside-note"><LockKeyhole size={16}/> <span>Simulation only.<br/>No real funds or NFTs.</span></div></div>
 </aside>
 <main><header><div className="breadcrumb">Workspace <ChevronRight size={14}/> <b>{page==="auction"?"Live auction":page==="lab"?"Integrity lab":"Audit ledger"}</b></div><div className="header-right"><span className="chip"><span className="dot"/> SANDBOX</span><button className="icon-btn" onClick={()=>void start()} aria-label="New sandbox" title="New sandbox" disabled={!!busy}><RefreshCw size={17}/></button></div></header>
 <div className="content"><section className="heading"><div><div className="eyebrow"><span className="dot"/> TRANSPARENT AUCTION INFRASTRUCTURE</div><h1>{page==="auction"?"A fair shot for everyone.":page==="lab"?"Trust, under pressure.":"Every event accounted for."}</h1><p>{page==="auction"?"Bid on scarce items with transparent rules and protected settlement.":page==="lab"?"Run a controlled synthetic workload against the actual auction backend.":"A server-ordered ledger of accepted bids and settlement state changes."}</p></div><button className="secondary" onClick={()=>setPage(page==="lab"?"auction":"lab")}>{page==="lab"?"Back to auction":"Test the system"} <ArrowUpRight size={16}/></button></section>
 {page==="auction"&&<><div className="auction-grid"><section className="panel artwork"><div className="art-top"><span><span className="dot"/> {isOpen?"LIVE NOW":expired&&snap?.state==="open"?"EXPIRED":(snap?.state??"LOADING").toUpperCase()}</span><span>LOT #001</span></div><AuroraArt/><div className="art-caption"><div><span className="muted small">DEMO COLLECTIBLE</span><h2>The Aurora Edition</h2><p>Generative sculpture · 1 of 1</p></div><span className="badge"><Sparkles size={14}/> Exclusive</span></div></section>
 <section className="panel bid-panel"><div className="panel-top"><span className="label">CURRENT HIGHEST BID</span><span className="pill"><ShieldCheck size={14}/> SERVER RULES</span></div><div className="price">{snap?money(snap.topBid||snap.floor):"—"} <span>USD</span></div><div className="bid-sub">{snap?.bidCount??"—"} accepted bids · {snap?.winner??(snap?"Reserve price":"Not connected")}</div><div className="line"/><div className="countrow"><Clock size={17}/><span>Time remaining</span><strong>{isOpen?String(Math.floor(remaining/60)).padStart(2,"0")+":"+String(remaining%60).padStart(2,"0"):snap?"Ended":"—"}</strong></div>
 <div className="verify-box"><div className="verify-icon"><Fingerprint size={22}/></div><div><b>{verified?"Verification complete":"Demo verification"}</b><p>{verified?"Your sandbox participant is verified.":"A lightweight demo friction check, not proof of humanity."}</p></div></div>
 {!verified&&<div className="input-row"><label htmlFor="answer">{session?session.challenge+" + 7 = ?":"Loading challenge"}</label><input id="answer" value={answer} inputMode="numeric" autoComplete="off" disabled={!isOpen||chances===0||!!busy} onChange={e=>setAnswer(e.target.value)} placeholder="Answer"/><button className="secondary compact" disabled={!session||!isOpen||chances===0||!!busy||!/^\d+$/.test(answer.trim())} onClick={()=>perform("Verifying",async()=>{if(!session)return;const r=await verify({auction:session.id,token:session.token,answer:Number(answer)});setFeedback(r.reason+" · "+r.remaining+" attempts remaining")})}>Verify</button></div>}
 <label className="label" htmlFor="bid-amount">YOUR BID · USD</label><div className="amount"><span>$</span><input id="bid-amount" type="text" inputMode="decimal" autoComplete="off" aria-describedby="bid-minimum" value={amount} disabled={!!pendingBid||!!busy||!isOpen} onChange={e=>setAmount(e.target.value)}/></div><p id="bid-minimum" className="small muted">Minimum next bid: {money(minimum)}</p><button className="primary full" disabled={!session||!!busy||(!pendingBid&&(!isOpen||!verified))} onClick={()=>void doBid()}><Gavel size={19}/> {pendingBid?"Retry pending bid":"Place bid"} <ArrowRight size={18}/></button>
 {isOwner&&isOpen&&session?.owner&&<button className="text-button" disabled={!!busy} onClick={()=>perform("Copying invite",async()=>{const r=await issueInvite({auction:session.id,owner:session.owner});const url=location.origin+location.pathname+"#join="+session.id+"."+r.invite;try{await navigator.clipboard.writeText(url);setFeedback("Invitation link copied. It expires in five minutes and can be used once.")}catch{setInviteLink(url);setFeedback("Copy this one-use invitation. It expires in five minutes.")}})}><ArrowUpRight size={14}/> Invite another participant</button>}
 {inviteLink&&<input className="invite-fallback" aria-label="One-use invitation link" value={inviteLink} readOnly onFocus={e=>e.currentTarget.select()}/>}
 <button className="text-button" disabled={!lastBid||!!busy} onClick={()=>void doBid(true)}><RefreshCw size={14}/> Replay last request (test)</button>
 <div className="line"/>{isOwner&&session?.owner&&<><div className="row"><button className="secondary compact" disabled={!session.owner||!!busy||!isOpen} onClick={()=>perform("Closing",async()=>{if(session.owner){await close({auction:session.id,owner:session.owner});setFeedback("Sandbox auction closed.")}})}>Close sandbox</button><button className="secondary compact" disabled={!session||!!busy||isOpen} onClick={()=>void doSettle()}>Settle / retry</button></div><label className="fault"><input type="checkbox" checked={fault} onChange={e=>setFault(e.target.checked)}/> Simulate lost settlement acknowledgement</label></>}
 {feedback&&<div role="status" className="notice">{feedback}</div>}{busy&&<div role="status" className="notice">{busy}…</div>}
 </section></div>
 <section className="features"><Feature icon={<ShieldCheck/>} title="Atomic winner selection" desc="Only one highest accepted bid survives transactional conflict."/><Feature icon={<Fingerprint/>} title="Bounded requests" desc="Verification and per-participant rate limits reduce abuse."/><Feature icon={<LockKeyhole/>} title="Idempotent settlement" desc="Retries reuse a single simulated order and charge."/></section></>}
 {page==="lab"&&<><section className="panel lab-control"><div><span className="eyebrow"><Terminal size={14}/> CONTROLLED ENVIRONMENT</span><h2>Synthetic auction stress test</h2><p>Verified and unverified synthetic actors, parallel bid batches, duplicate bid requests and concurrent settlement retries. No real accounts or money. The host can run up to four tests per sandbox.</p><div className="sizes" role="group" aria-label="Synthetic bid count">{[100,250,500,1000].map(n=><button key={n} className={cls("secondary",size===n&&"selected")} aria-pressed={size===n} disabled={!!busy} onClick={()=>{setSize(n);setResult(null)}}>{n}</button>)}</div></div><button className="primary" disabled={!!busy||!isOwner} onClick={()=>perform("Running synthetic lab",async()=>{if(!session?.owner)return;setResult(null);setResult(await run({size,auction:session.id,owner:session.owner}) as LabResult)})}><Play size={17}/> {busy?"Running…":"Run stress test"}</button></section>
 {feedback&&<div role="status" className="notice">{feedback}</div>}
 {result?<><div className={cls("result-banner",!good&&"warn")}><div>{good?<ShieldCheck size={30}/>:<TriangleAlert size={30}/>}</div><div><h2>{good?"Integrity invariants passed":"Invariant failure detected"}</h2><p>{result.attempts} submitted synthetic operations · {(result.elapsedMs/1000).toFixed(2)} seconds wall time</p></div><span className="pill">{good?"PASS":"FAIL"}</span></div><section className="metrics"><Metric label="Blocked burst requests" val={result.rateLimited}/><Metric label="Duplicate bid replays" val={result.replays}/><Metric label="Settlement replays" val={result.settlementReplays}/><Metric label="Simulated orders" val={result.orderCount}/></section><div className="lab-grid"><section className="panel breakdown"><h2>Bid outcomes</h2>{Object.entries(result.statuses).map(([k,n])=><div key={k} className="bar-row"><span>{k.replaceAll("_"," ")}</span><div className="track"><div style={{width:100*n/result.size+"%"}}/></div><b>{n}</b></div>)}</section><section className="panel breakdown"><h2>Final invariant checks</h2>{[[result.checks.exactlyOneOrder,"Exactly one correct order"],[result.checks.exactlyOneSettlement,"Exactly one simulated charge"],[result.checks.highestEligibleBid,"Highest eligible amount won"],[result.checks.identicalBidReplays,"Duplicate bid keys preserved"],[result.checks.throttling,"Rapid requests throttled"],[result.checks.unverifiedRejected,"Unverified bids rejected"],[result.checks.validOutcomes,"All workload outcomes accounted for"],[result.checks.auditOrdered,"Audit sequence ordered"]].map(([ok,label])=><div className="checkrow" key={String(label)}>{ok?<Check size={18}/>:<X size={18}/>} {label}</div>)}<p className="muted">Winner: {result.winner} · {money(result.winningAmount)}</p></section></div></>:<div className="panel empty"><Activity size={40}/><h2>Ready to test</h2><p>Choose a workload size. Results are calculated from the live Convex sandbox, not pre-filled.</p></div>}</>}
 {(page==="audit"||page==="lab"&&result)&&<section className="panel ledger"><div className="ledger-head"><div><h2>Audit ledger</h2><p>Ascending sequence numbers are assigned atomically. Showing up to 100 most recent entries.</p></div><span className="pill"><Database size={14}/> SERVER-ORDERED</span></div><table><caption className="sr-only">Auction audit events, newest first</caption><thead><tr><th scope="col">SEQ</th><th scope="col">EVENT</th><th scope="col">DETAIL</th><th scope="col">TIME</th></tr></thead><tbody>{audit?.map(a=><tr key={a.seq}><td>#{String(a.seq).padStart(4,"0")}</td><td><span className="event-name">{a.kind}</span></td><td>{a.message}</td><td>{new Date(a.at).toLocaleTimeString()}</td></tr>)}</tbody></table>{!audit?.length&&<p>No events yet.</p>}</section>}
 <footer><span><Layers3 size={16}/> FairBid · Build Break prototype</span><span>Powered by Convex · Sentry {dsn?"configured":"not configured"}</span></footer>
 </div></main></div>
}
function Feature({icon,title,desc}:{icon:React.ReactNode,title:string,desc:string}){return <div className="feature"><div>{icon}</div><section><b>{title}</b><p>{desc}</p></section></div>}
function Metric({label,val}:{label:string,val:React.ReactNode}){return <div className="panel metric"><span>{label}</span><strong>{val}</strong></div>}
const url=import.meta.env.VITE_CONVEX_URL;
createRoot(document.getElementById("root")!).render(url?<ConvexProvider client={new ConvexReactClient(url)}><Sentry.ErrorBoundary fallback={<div className="no-backend">FairBid encountered an unexpected error. Reload to continue.</div>}><App/></Sentry.ErrorBoundary></ConvexProvider>:<div className="no-backend"><h1>FairBid</h1><p>Set VITE_CONVEX_URL and start the backend. No mock auction data is displayed.</p></div>);
