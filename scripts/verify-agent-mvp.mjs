import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import bcrypt from "bcryptjs";

const root = new URL("../", import.meta.url);
const backend = "http://127.0.0.1:3520", backendId = "fleetcore-agent-development";
const container = "fleetcore-agent-foundation-backend";
const adminKey = execFileSync("wsl.exe", ["-d","AVATECH-Convex","-u","root","--exec","docker","exec",container,"./generate_admin_key.sh"], { encoding: "utf8", stdio: ["ignore","pipe","ignore"] }).trim();
async function request(kind, path, args, admin = false) {
  const response = await fetch(`${backend}/api/${kind}`, { method: "POST", headers: { "Content-Type": "application/json", ...(admin ? { Authorization: `Convex ${adminKey}` } : {}) }, body: JSON.stringify({ path, args, format: "json" }) });
  const result = await response.json();
  if (result.status !== "success") throw new Error("Synthetic endpoint rejected the request: " + path);
  return result.value;
}
async function settings(changes) {
  const response = await fetch(`${backend}/api/update_environment_variables`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Convex ${adminKey}` }, body: JSON.stringify({ changes }) });
  assert(response.ok, "Local settings request failed");
}
const privateDir = new URL(".agent-dev/", root); mkdirSync(privateDir, { recursive: true });
const credentialsPath = new URL("credentials.dpapi",privateDir);
// Encrypt all fixture credentials with the owning Windows account; never print them.
function protect(text) {
  return execFileSync("pwsh.exe", ["-NoProfile","-Command","$raw=[Console]::In.ReadToEnd(); ConvertFrom-SecureString (ConvertTo-SecureString $raw -AsPlainText -Force)"], { input: text, encoding: "utf8" }).trim();
}
function unprotect(text) {
  return execFileSync("pwsh.exe", ["-NoProfile","-Command","$raw=[Console]::In.ReadToEnd(); [Net.NetworkCredential]::new('',(ConvertTo-SecureString $raw)).Password"], { input: text, encoding: "utf8" }).trim();
}
let saved;
if (existsSync(credentialsPath)) saved=JSON.parse(unprotect(readFileSync(credentialsPath,"utf8")));
else {
  const credentials={ password: randomBytes(24).toString("hex"), adminToken: randomBytes(32).toString("hex"), regionalToken: randomBytes(32).toString("hex"), expiredToken: randomBytes(32).toString("hex"), directoryKey: randomBytes(32).toString("hex") };
  await settings([{ name: "FLEETCORE_SYNTHETIC_SEED", value: "1" }]);
  try {
    const fixture=await request("mutation","agentDevelopment:seed", { passwordHash: await bcrypt.hash(credentials.password,10), adminToken: credentials.adminToken, regionalToken: credentials.regionalToken, expiredToken: credentials.expiredToken },true);
    saved={credentials,fixture}; writeFileSync(credentialsPath,protect(JSON.stringify(saved)));
  } finally { await settings([{ name: "FLEETCORE_SYNTHETIC_SEED", value: null }]); }
}
const {credentials:c,fixture:f}=saved;
const results=[];
async function check(name, task) { await task(); results.push(name); console.log("PASS " + name); }
const scope={token:c.regionalToken,backendId,region:"garden_route"};
await check("real login and enabled operator",async()=>{
  const token=randomBytes(32).toString("hex");
  const login=await request("action","users:login",{email:"agent-regional@example.invalid",password:c.password,token});assert.equal(login.ok,true);
  c.regionalToken=token;scope.token=token;writeFileSync(credentialsPath,protect(JSON.stringify(saved)));
});
await check("new agent reads reject missing, invalid, expired and foreign scope",async()=>{
  for(const token of [undefined,"invalid",c.expiredToken])await assert.rejects(request("query","assistantKnowledge:customers",{...scope,token,search:"Synthetic"}));
  await assert.rejects(request("query","assistantKnowledge:customers",{...scope,backendId:"other-customer",search:"Synthetic"}));
  await assert.rejects(request("query","assistantKnowledge:planner",{...scope,region:"transvaal",date:"2026-11-30"}));
});
await check("customer alias and minimal fleet retrieval",async()=>{
  const customers=await request("query","assistantKnowledge:customers",{...scope,search:"test cargo"});assert.equal(customers.candidates[0].id,f.customerId);
  const fleet=await request("query","assistantKnowledge:fleet",{...scope,kind:"driver",search:"Synthetic"});assert.equal(fleet.candidates[0].id,f.driverId);
  assert(!("phone" in fleet.candidates[0]));assert(!("idNumber" in fleet.candidates[0]));
});
await check("existing published tariff and effective-date rules",async()=>{
  const input={...scope,date:"2026-11-30",client:"test cargo",origin:"George",destination:"Cape Town",quantity:"400",quantityType:"bags"};
  assert.equal((await request("query","assistantKnowledge:quote",input)).quote.amount,4000);
  assert.equal((await request("query","assistantKnowledge:quote",{...input,date:"2026-10-31"})).quote.status,"missing_tariff");
});
await check("compact context and deferred live voice",async()=>{
  const context=JSON.parse(await request("query","assistantVoice:context",{token:c.regionalToken,region:scope.region}));
  assert.equal(context.backendId,backendId);assert(context.knowledge);for(const key of ["customers","drivers","trucks","aliases"])assert(!(key in context));
  assert.equal((await request("query","assistantGemini:status",{token:c.regionalToken})).enabled,false);
});
let date="2026-12-01";
for(let tries=0;(await request("query","assistantKnowledge:planner",{...scope,date})).routes.length;tries++){
  assert(tries<100);date=new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
}
let review;
await check("preparation, correction and stale review cannot silently save",async()=>{
  const session=await request("query","assistantCapture:get",{token:c.regionalToken,region:scope.region});
  const first=await request("mutation","assistantCapture:prepareVoice",{token:c.regionalToken,region:scope.region,revision:session.revision,requestId:randomUUID(),draft:{date,truck:"T100",driver:"Synthetic Driver",client:"test cargo",origin:"George",destination:"Cape Town",quantity:"400",quantityType:"bags"}});
  assert.equal(first.review.preview.amount,4000);
  review=await request("mutation","assistantCapture:prepareVoice",{token:c.regionalToken,region:scope.region,revision:first.revision,requestId:randomUUID(),draft:{date,quantity:"410"}});
  assert.equal(review.review.preview.amount,4100);
  await assert.rejects(request("mutation","assistantCapture:confirmVoice",{token:c.regionalToken,region:scope.region,revision:review.revision,requestId:randomUUID(),draftKey:first.review.draftKey,fingerprint:first.review.fingerprint}));
  assert.equal((await request("query","assistantKnowledge:planner",{...scope,date})).routes.length,0);
});
await check("existing reviewed save remains idempotent",async()=>{
  const args={token:c.regionalToken,region:scope.region,revision:review.revision,requestId:randomUUID(),draftKey:review.review.draftKey,fingerprint:review.review.fingerprint};
  const replies=await Promise.all([request("mutation","assistantCapture:confirmVoice",args),request("mutation","assistantCapture:confirmVoice",args)]);assert.equal(replies[0],replies[1]);
  const planner=await request("query","assistantKnowledge:planner",{...scope,date});assert.equal(planner.routes.length,1);assert.equal(planner.routes[0].amount,4100);
});
await check("operator revocation denies new knowledge reads",async()=>{
  await request("mutation","assistantOperators:configure",{token:c.adminToken,userId:f.regionalId,enabled:false});
  try{await assert.rejects(request("query","assistantKnowledge:customers",{...scope,search:"Synthetic"}));}
  finally{await request("mutation","assistantOperators:configure",{token:c.adminToken,userId:f.regionalId,enabled:true,monthlyTurnLimit:1000});}
});
writeFileSync(new URL("mvp-verification.json",privateDir),JSON.stringify({backend,backendId,checkedAt:new Date().toISOString(),passed:results},null,2));
console.log(`MVP verified: ${results.length} real synthetic acceptance groups; no provider calls or production changes.`);
