import http from "node:http";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

mkdirSync("visual-review",{recursive:true});
const now = new Date();
const iso = (days = 0) => new Date(now.getTime() + days * 86400000).toISOString();
const day = (days = 0) => iso(days).slice(0, 10);
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const user = { id: uid(99), aud: "authenticated", role: "authenticated", email: "demo@study-system.local", email_confirmed_at: iso(), confirmed_at: iso(), updated_at: iso(), identities: [], is_anonymous: false, app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { full_name: "Estudante Demo" }, created_at: iso(-200) };
const subjects = [
  { id: uid(1), name: "Nutrição Clínica", color: "#737373", icon: "book", position: 0, daily_limit: 30, priority: 1 },
  { id: uid(2), name: "Bioquímica", color: "#737373", icon: "flask", position: 1, daily_limit: 20, priority: 2 },
  { id: uid(3), name: "Avaliação Nutricional", color: "#737373", icon: "brain", position: 2, daily_limit: 20, priority: 3 }
];
const topics = [
  { id: uid(11), subject_id: uid(1), name: "Terapia nutricional", position: 0 },
  { id: uid(12), subject_id: uid(1), name: "Doenças crônicas", position: 1 },
  { id: uid(21), subject_id: uid(2), name: "Metabolismo energético", position: 0 },
  { id: uid(31), subject_id: uid(3), name: "Antropometria", position: 0 }
];
const questions = [
  { id: uid(101), type: "mcq", statement: "Qual é o principal objetivo da terapia nutricional no paciente hospitalizado?", back: "", options: [{id:"a",text:"Recuperar ou manter o estado nutricional"},{id:"b",text:"Restringir todos os macronutrientes"},{id:"c",text:"Substituir o tratamento clínico"} ,{id:"d",text:"Reduzir a ingestão hídrica"}], correct_option:"a", explanation:"A terapia nutricional busca prevenir e tratar a desnutrição, adequando a oferta de energia e nutrientes.", notes:"Rever diretrizes.", subject_id:uid(1), topic_id:uid(11), tags:["terapia","hospitalar"], difficulty:2, source:"Cuppari", favorite:true, dedupe_key:"q1", import_id:null, deleted_at:null, created_at:iso(-30), updated_at:iso(-2), attempts:8,hits:6,misses:2,last_correct:true,last_answered:iso(-1),fsrs_state:2,due:iso(-1) },
  { id: uid(102), type: "flashcard", statement: "Defina balanço nitrogenado positivo.", back:"A ingestão de nitrogênio supera as perdas, indicando retenção proteica.", options:[],correct_option:null,explanation:"Ocorre em situações anabólicas, como crescimento e recuperação.",notes:"",subject_id:uid(1),topic_id:uid(11),tags:["proteína"],difficulty:2,source:"manual",favorite:false,dedupe_key:"q2",import_id:null,deleted_at:null,created_at:iso(-20),updated_at:iso(-2),attempts:4,hits:2,misses:2,last_correct:false,last_answered:iso(-1),fsrs_state:2,due:iso(-2) },
  { id: uid(103), type: "mcq", statement: "Qual via metabólica produz ATP rapidamente na ausência de oxigênio?", back:"", options:[{id:"a",text:"Glicólise anaeróbia"},{id:"b",text:"Ciclo de Krebs"},{id:"c",text:"Beta-oxidação"},{id:"d",text:"Fosforilação oxidativa"}],correct_option:"a",explanation:"A glicólise pode ocorrer no citosol sem utilização direta de oxigênio.",notes:"",subject_id:uid(2),topic_id:uid(21),tags:["metabolismo"],difficulty:1,source:"manual",favorite:false,dedupe_key:"q3",import_id:null,deleted_at:null,created_at:iso(-18),updated_at:iso(-1),attempts:6,hits:5,misses:1,last_correct:true,last_answered:iso(-1),fsrs_state:2,due:iso(2) },
  { id: uid(104), type: "flashcard", statement: "O que representa o IMC?", back:"A relação entre massa corporal (kg) e estatura ao quadrado (m²).",options:[],correct_option:null,explanation:"É um indicador de triagem, não descreve isoladamente a composição corporal.",notes:"",subject_id:uid(3),topic_id:uid(31),tags:["antropometria","IMC"],difficulty:1,source:"manual",favorite:true,dedupe_key:"q4",import_id:null,deleted_at:null,created_at:iso(-12),updated_at:iso(-1),attempts:3,hits:3,misses:0,last_correct:true,last_answered:iso(-1),fsrs_state:2,due:iso(4) },
  { id: uid(105), type: "mcq", statement: "Em pacientes com risco nutricional, qual instrumento pode apoiar a avaliação subjetiva global?",back:"",options:[{id:"a",text:"ASG"},{id:"b",text:"Escala de Glasgow"},{id:"c",text:"Índice de Apgar"},{id:"d",text:"Escore de Wells"}],correct_option:"a",explanation:"A Avaliação Subjetiva Global considera história clínica e exame físico.",notes:"",subject_id:uid(1),topic_id:uid(12),tags:["triagem"],difficulty:3,source:"manual",favorite:false,dedupe_key:"q5",import_id:null,deleted_at:null,created_at:iso(-8),updated_at:iso(-1),attempts:5,hits:2,misses:3,last_correct:false,last_answered:iso(-1),fsrs_state:2,due:iso(-1) }
];
const overview = questions.map(q => ({...q}));
const reviewLogs = questions.slice(0,4).map((q,i)=>({id:uid(300+i),state:2,review:iso(-i),question_id:q.id,questions:{subject_id:q.subject_id}}));
const answers = Array.from({length:18},(_,i)=>({day:day(-17+i),subject_id:subjects[i%3].id,total:8+(i%5),correct:5+(i%4),ms:420000+(i*12000)}));
const reviews = Array.from({length:12},(_,i)=>({day:day(-11+i),new:2+(i%3),review:5+(i%6),learning:1,total:8+(i%7)}));
const goals = [{id:uid(501),kind:"daily_questions",target:25,subject_id:null},{id:uid(502),kind:"weekly_minutes",target:300,subject_id:null}];
const tables = {
  preferences:[{user_id:user.id,data:{theme:"system",timezone:"America/Fortaleza",animations:true,limits:{session:30,newPerDay:20,reviewsPerDay:100},study:{showTimer:true,collapseExplanation:false,shuffle:true},fsrs:{retention:.9,maxInterval:36500,weights:null},notify:{enabled:true,email:false,review:true,goals:true,hour:8,days:[1,2,3,4,5]},fontScale:1,autoBackup:"off",shortcuts:{},dashboard:{}}}],
  subjects, topics, questions, question_overview:overview, review_logs:reviewLogs,
  goals, notifications:[{id:uid(601),title:"Revisões programadas",body:"Você tem questões aguardando revisão hoje.",read_at:null,created_at:iso(-1)}],
  study_sessions:[{id:uid(701),kind:"custom",queue:[uid(101),uid(102),uid(105)],position:1,status:"active",active_ms:780000,started_at:iso(-1)}],
  card_states:questions.map((q,i)=>({question_id:q.id,due:q.due??iso(2),stability:3+i,difficulty:5,elapsed_days:2,scheduled_days:3,learning_steps:0,reps:4,lapses:q.misses,state:q.fsrs_state,last_review:iso(-1),questions:{subject_id:q.subject_id,topic_id:q.topic_id,deleted_at:null}})),
  answers:questions.flatMap(q=>[{id:uid(800+questions.indexOf(q)*2),question_id:q.id,answered_at:iso(-2),correct:true},{id:uid(801+questions.indexOf(q)*2),question_id:q.id,answered_at:iso(-1),correct:false}]),
  exam_templates:[], exams:[], exam_questions:[], exam_answers:[], drafts:[], question_versions:[], tags:[], files:[], backups:[], activity_log:[]
};
const topicStats = topics.map(t=>({subject_id:t.subject_id,topic_id:t.id,topic_name:t.name,questions:questions.filter(q=>q.topic_id===t.id).length,attempts:questions.filter(q=>q.topic_id===t.id).reduce((n,q)=>n+q.attempts,0),hits:questions.filter(q=>q.topic_id===t.id).reduce((n,q)=>n+q.hits,0)}));
const stats = {answers,reviews};

function filtered(rows, url) {
  let data=[...rows]; const p=url.searchParams;
  for(const [key,value] of p) {
    if(["select","order","limit","offset","or"].includes(key)) continue;
    const m=key.match(/^([a-zA-Z0-9_]+)\.(eq|gt|gte|lt|lte|is|not|ilike|contains|in)$/);
    if(!m) continue;
    const [,field,op]=m; const val=value.replace(/^"|"$/g,"");
    data=data.filter(row=>{
      const x=row[field];
      if(op==="eq") return String(x)===val;
      if(op==="gt") return x!=null && x>val;
      if(op==="gte") return x!=null && x>=val;
      if(op==="lt") return x!=null && x<val;
      if(op==="lte") return x!=null && x<=val;
      if(op==="is") return val==="null" ? x==null : String(x)===val;
      if(op==="not") return val==="null" ? x!=null : String(x)!==val;
      if(op==="ilike") return String(x??"").toLowerCase().includes(val.replace(/%/g,"").toLowerCase());
      if(op==="contains") return Array.isArray(x) && x.includes(val.replace(/[{}"]/g,""));
      if(op==="in") return val.replace(/[()"]/g,"").split(",").includes(String(x));
      return true;
    });
  }
  const order=p.getAll("order");
  if(order.length) { const [field,dir]=order[0].split("."); data.sort((a,b)=>String(a[field]??"").localeCompare(String(b[field]??""))*(dir==="desc"?-1:1)); }
  const range=url.searchParams.get("range"); const limit=Number(p.get("limit")??(range?range.split("-")[1]-range.split("-")[0]+1:1000)); const offset=Number(p.get("offset")??(range?range.split("-")[0]:0));
  return data.slice(offset,offset+limit);
}
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost:54321");
  res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Headers","authorization,apikey,content-type,prefer,range,accept-profile");res.setHeader("Access-Control-Allow-Methods","GET,POST,PATCH,DELETE,OPTIONS");res.setHeader("Access-Control-Expose-Headers","content-range");
  if(req.method==="OPTIONS"){res.writeHead(204);return res.end();}
  const send=(code,data,extra={})=>{res.writeHead(code,{"content-type":"application/json",...extra});res.end(JSON.stringify(data));};
  if(url.pathname==="/auth/v1/user") { console.log("MOCK_AUTH_USER", req.headers.authorization ?? "no-auth", req.headers.cookie ?? "no-cookie"); return send(200,user); }
  if(url.pathname.startsWith("/auth/v1/")) return send(200,{user,session:null});
  if(url.pathname.startsWith("/rest/v1/rpc/")) {
    const fn=url.pathname.split("/").pop();
    if(fn==="is_authorized") { console.log("MOCK_AUTHZ_RPC"); return send(200,true); }
    if(fn==="stats_daily") return send(200,stats);
    if(fn==="topic_stats") return send(200,topicStats);
    return send(200,[]);
  }
  if(url.pathname.startsWith("/rest/v1/")) {
    const table=url.pathname.split("/").pop(); const rows=tables[table]??[];
    if(req.method==="GET"||req.method==="HEAD") {
      const result=filtered(rows,url);
      const count=rows.length;
      const headers=url.searchParams.has("select")&&req.headers.prefer?.includes("count=exact")?{"content-range":`0-${Math.max(0,result.length-1)}/${count}`}:{};
      if(req.method==="HEAD") { res.writeHead(200,headers); return res.end(); }
      if(req.headers.accept?.includes("application/vnd.pgrst.object+json")) return result.length ? send(200,result[0],headers) : send(406,{code:"PGRST116",message:"No rows found"},headers);
      return send(200,result,headers);
    }
    if(req.method==="POST") return send(201,[]);
    if(req.method==="PATCH"||req.method==="DELETE") return send(204,null);
  }
  if(url.pathname.startsWith("/storage/v1/")) return send(200,{});
  return send(200,[]);
});
await new Promise(resolve=>server.listen(54321,"0.0.0.0",resolve));
const browser=await chromium.launch({headless:true});
const routes=["/","/today","/subjects","/library","/exams","/stats","/errors","/calendar","/goals","/settings","/editor/new"];
const viewports=[{name:"desktop",width:1440,height:1000},{name:"tablet",width:1024,height:900},{name:"mobile",width:390,height:844}];
const errors=[];
for(const viewport of viewports){
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:1});
  const expiry = Math.floor(Date.now()/1000) + 315360000;
  const jwt = [JSON.stringify({alg:"HS256",typ:"JWT"}), JSON.stringify({sub:user.id,aud:"authenticated",role:"authenticated",exp:expiry}), "visual-review-signature"].map((part) => Buffer.from(part).toString("base64url")).join(".");
  const session={access_token:jwt,refresh_token:"visual-review-refresh",expires_in:315360000,expires_at:expiry,token_type:"bearer",user};
  const encoded=Buffer.from(JSON.stringify(session)).toString("base64url");
  await context.addCookies([{name:"sb-localhost-auth-token",value:"base64-"+encoded,url:"http://localhost:3000",sameSite:"Lax"}]);
  const page=await context.newPage();
  page.on("pageerror",e=>errors.push(`${viewport.name}: ${e.message}`));
  for(const route of routes){
    try{
      await page.goto(`http://localhost:3000${route}`,{waitUntil:"domcontentloaded",timeout:15000});
      await page.waitForTimeout(500);
      if (route !== "/" && new URL(page.url()).pathname === "/login") errors.push("Authenticated route redirected to login: " + route);
      const dims = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
      if (dims.scroll > dims.width + 2) errors.push("Horizontal overflow: " + viewport.name + " " + route);
      const file=route==="/"?"dashboard":route.slice(1).replaceAll("/","-");
      await page.screenshot({path:`visual-review/${file}-${viewport.name}.png`,fullPage:true});
      if((await page.locator("body").innerText()).includes("Não foi possível carregar")) errors.push(`${viewport.name} ${route}: load error visible`);
    }catch(e){errors.push(`${viewport.name} ${route}: ${e.message}`);}
  }
  for (const theme of ["sepia", "ocean"]) {
    await page.goto("http://localhost:3000/today", { waitUntil: "domcontentloaded", timeout: 15000 });
    await page.waitForTimeout(500);
    await page.evaluate((name) => {
      const root = document.documentElement;
      root.classList.remove("theme-sepia", "theme-ocean", "dark");
      if (name === "sepia") root.classList.add("theme-sepia");
      if (name === "ocean") root.classList.add("theme-ocean", "dark");
    }, theme);
    await page.screenshot({ path: "visual-review/today-" + theme + "-" + viewport.name + ".png", fullPage: true });
  }
  await context.close();
}
await browser.close();
server.close();
if(errors.length){console.error(errors.join("\\n"));process.exitCode=1;}
