// Disposable delivery/exercise-fixture schema only. No UI, network or real review evidence.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, realpathSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import assert from 'node:assert/strict'

export async function seed(db:any,root:string,sha:string,initialize?:(base:string)=>Promise<unknown>):Promise<{remote:string,base:string}> {
  assert(isAbsolute(root) && /^[a-f0-9]{40}$/.test(sha))
  root=realpathSync(root)
  const runner=join(root,'runner'),publisher=join(root,'publisher'),remote=join(root,'remote.git')
  const env={PATH:process.env.PATH,HOME:root,GIT_ALLOW_PROTOCOL:'file',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_NO_REPLACE_OBJECTS:'1'}
  const git=(cwd:string,args:string[],input?:string)=>execFileSync('git',['-c','core.hooksPath=/dev/null',...args],{cwd,env,encoding:'utf8',input,stdio:['pipe','pipe','pipe']}).trim()
  assert.equal(git(runner,['rev-parse','HEAD']),sha)
  assert.equal((await db.query('select 1 from delivery.change limit 1')).rows.length,0)
  mkdirSync(remote)
  mkdirSync(publisher)
  git(root,['init','-q','--bare',remote])
  git(root,['clone','-q','--shared','--no-checkout','--',runner,publisher])
  const pub=(...args:string[])=>git(publisher,args)
  pub('checkout','-q','--detach',sha)
  pub('config','user.name','Local fixture')
  pub('config','user.email','fixture@example.invalid')
  pub('remote','set-url','origin',remote)
  const rows=Array.from({length:66},(_,n)=>'## Item '+n+'\n\nValue '+n+': 0\n\nEnd '+n+'\n\n')
  // cap-1 and cap-2 edit item 0 differently. cap-3..64 edit 1..62. cap-65 waits on cap-2.
  const drift = git(runner,['show',sha+'^:delivery/README.md'])+'\n'
  const clean = git(runner,['show',sha+':delivery/README.md'])+'\n'
  assert.equal(drift.length,clean.length+2)
  assert.equal(drift.replace(/ +/g,' '),clean.replace(/ +/g,' '))
  let script=''
  for(let n=0;n<=65;n++){
    const name=n?'cap-'+n:'cap-base'
    const body=rows.map((line,k)=>n && k===Math.max(0,n-2)?line.replace(': 0',n===2?': 2':': 1'):line).join('').trimEnd()+'\n'
    script+='commit refs/heads/'+name+'\ncommitter Fixture <fixture@example.invalid> '+(1700000000+n)+' +0000\ndata '+name.length+'\n'+name+'\nfrom '+(n?'refs/heads/cap-base':sha)+'\nM 100644 inline capacity.md\ndata '+Buffer.byteLength(body)+'\n'+body+'\n'+(n===9?'M 100644 inline delivery/README.md\ndata '+Buffer.byteLength(drift)+'\n'+drift+'\n':'')+'\n'
  }
  git(publisher,['fast-import','--quiet','--done'],script+'done\n')
  pub('push','-q','--atomic','origin','refs/heads/cap-*:refs/heads/cap-*')
  const tips=new Map(pub('for-each-ref','--format=%(refname:short) %(objectname)','refs/heads/cap-*').split('\n').map(s=>s.split(' ') as [string,string]))
  assert.equal(tips.size,66)
  const base=tips.get('cap-base')!
  assert.equal(pub('rev-parse','HEAD'),sha)
  assert.equal(pub('status','--porcelain'),'')
  const {digest}=await import(join(runner,'api/gates/snapshot.ts'))
  await initialize?.(base)
  let bad='',blocked=''
  for(let n=1;n<=65;n++){
    const id=randomUUID(),branch='cap-'+n,head=tips.get(branch)!
    const {rows:[{pr_number:pr}]}=await db.query('insert into intent(id,branch) values ($1,$2) returning pr_number',[id,branch])
    const review='review-'+pr
    const deps=n===65?[{id:blocked,level:'merged',revision:bad}]:[]
    if(n===65)await db.query("insert into intent_need(intent_id,need_id,level) values ($1,$2,'merged')",[id,blocked])
    const proof=digest('review',[id,pr,{branch,head,review},deps])
    const {rows:[{revision}]}=await db.query('select delivery.admit($1,$2,$3,$4::bigint[])::text as revision',[id,head,proof,n===65?'{'+bad+'}':'{}'])
    await db.query('update delivery.change set admitted_review_id=$1 where id=$2',[review,revision])
    if(n===2){bad=revision;blocked=id}
  }
  return {remote,base}
}
