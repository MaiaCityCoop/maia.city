import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {seed} from "./cap-seed";
import {database} from "./cap-db";
import {measure} from "./cap-measure";
import {review} from "../runner/delivery/rehearse";
import {gitPublisher,publishNext} from "../runner/delivery/publish";
import {register,dispatchSnapshot, report} from "../runner/api/ops/snapshot";
import {restore,verdicts} from "../runner/api/gates/snapshot";
const root=process.cwd(), sha="14a2cd963ce40697b524e3b1fab6125571242111";
const {p}=review("runner",sha,"harness/preview.json");
assert.equal(p.policy,"d267db9a70e288b56bd26182a5b21ff6da37652c3e8431f003a2ba7ac1923d0b");
const {db,close}=await database(root);
const git=(...args:string[])=>execFileSync("git",["-C","publisher",...args],{encoding:"utf8"}).trim();
const states=async()=>Object.fromEntries((await db.query("select state,count(*)::int as n from delivery.change group by state")).rows.map(x=>[x.state,x.n]));
try{
 const start=performance.now();
 const {remote,base}=await seed(db,root,sha,async(base:string)=>{
   await register(db,p);
   await db.query("insert into delivery.stream(verified,policy,runner) values($1,$2,$3)",[base,p.policy,sha]);
 });
 let hint: {snapshot:string,suspect:string}|undefined;
 let n=0,rounds=0;
 const seconds=()=>Math.round((performance.now()-start)/10)/100;
 console.log("ADMITTED",seconds(),await states());
 while(rounds<2){
   const t=seconds();
   const before=(await db.query('select verified from delivery.stream')).rows[0].verified;
   const {next}=gitPublisher(db,"publisher",undefined,sha,hint);
   hint=undefined;
   const jobs=(await Promise.all(Array.from({length:16},next))).filter(j=>j!==null);
   if(!jobs.length)break;
   assert.equal(jobs.length,1);
   const {id,members,tip,conflicts,unavailable}=jobs[0]!;
   assert(tip);rounds++;
   assert.equal(members.length,32);
   assert.deepEqual(conflicts,rounds===1?['2','9','10']:[]);
   assert.deepEqual(unavailable,rounds===1?['10']:[]);
   const parents=git('rev-list','--first-parent','--reverse','--format=%s','--no-commit-header',base+'..'+tip).split('\n');
   assert.deepEqual(parents.slice(n),members.filter(i=>!conflicts.includes(i)).map(i=>'Integrate change '+i));
   assert(await dispatchSnapshot(db,id,async()=>id));
   const [job]=(await db.query(`select s.manifest,s.policy,p.required::text[] as required,s.extra::text[] as extra,
 (select jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'path',o.location,'check',o.spec))
 from delivery.obligation o where o.key=any(p.required || s.extra)) as definitions
 from delivery.snapshot s join delivery.policy p on p.digest=s.policy
 where s.id=$1 and s.state='active' and s.candidate=$2 and s.runner_sha=$3 and s.run_id=$4 and s.deadline>clock_timestamp()`,[id,tip,sha,id])).rows;
   const plan=restore(job);
   assert.equal(plan.policy,p.policy);
   console.log("COMPOSED",JSON.stringify({id,tip,conflicts,unavailable,size:members.length,seconds:seconds()}));
   const {archive,readings}=await measure(root,plan,id,tip,job.manifest,sha,remote);
   const r=report.parse({snapshot:id,candidate:tip,manifest:job.manifest,bundle:archive,readings});
   const {results,proof}=verdicts(plan,r.readings,id,job.manifest,archive);
   assert.equal(Object.keys(results).length,426);

   const failures=[...plan.protected,...plan.candidate].filter(c=>!results[c.key]).map(c=>c.path);
   assert.deepEqual(failures,[]);

   await db.query("select delivery.finish($1,$2,$3,$4,$5,$6,$7)",[id,tip,job.manifest,proof,archive,JSON.stringify(results),JSON.stringify(r.readings)]);
   assert.equal((await db.query("select verified from delivery.stream")).rows[0].verified,tip);
   n+=members.length-conflicts.length;
   console.log("VERIFIED",JSON.stringify({id,tip,archive,checks:r.readings.length,n,seconds:seconds(),batchSeconds:seconds()-t,states:await states()}));
 }
 for(const attempt of [2,3]){
  const job=await publishNext(gitPublisher(db,'publisher',undefined,sha).next)
  assert('unavailable' in job && !job.tip)
  assert.deepEqual(job.unavailable,['10'])
  const [lost]=(await db.query('select state, attempts from delivery.change where id=10')).rows
  assert.deepEqual(lost,{state:attempt===2?'ready':'paused',attempts:attempt})
 }
 assert.equal(await gitPublisher(db,'publisher',undefined,sha).next(),null)
 const [rates]=(await db.query("select verified,conflicts,expired from delivery.rates('-infinity','infinity')")).rows
 assert.deepEqual(rates,{verified:61,conflicts:2,expired:0})
 const elapsed=seconds();
 assert.equal(rounds,2);assert.equal(n,61);
 assert.deepEqual(await states(),{verified:61,paused:1,conflict:2,ready:1});
 const verified=(await db.query('select verified from delivery.stream')).rows[0].verified;
 const expected=git("show",base+":capacity.md").replace(/Value (\d+): 0/g,(s,i)=>+i<63 && +i!==7 && +i!==8?"Value "+i+": 1":s);
 assert.equal(git("show",verified+":capacity.md"),expected);
 assert.equal(git("diff","--name-only",sha,verified),"capacity.md");
 console.log("CAPACITY",JSON.stringify({rounds,n,elapsed,rates,states:await states(),runner:sha}));
}finally{await close()}

