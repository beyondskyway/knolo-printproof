// Printproof. All child processes use a fresh, dedicated output directory.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync,
         readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { evaluate } from './crop.mjs'

const [root, deps] = process.argv.slice(2)
if (!root || !deps) throw new Error('Usage: node demo.mjs NEW_DIRECTORY TOOLS_DIRECTORY')
const out = resolve(root), nm = resolve(deps, 'node_modules')
const bin = (pkg, name) => join(nm,'@knolo',pkg,'bin',name+'.mjs')
const cli = bin('cli','knolo'), box = bin('box','knolo-box'), server = bin('mcp','knolo-mcp')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const read = file => JSON.parse(readFileSync(file,'utf8'))
const save = (file,data) => writeFileSync(file, JSON.stringify(data,null,2)+'\n',{flag:'wx'})
const pin = {
  byteSha256:'d352b4d66e901d4af12cedf850ba7002631e4f5793a0c9d1701b75fc3c9ec8f3',
  stateRoot:'sha256-9087279bc105ce28c52283339fa2052920f5988322d9eeb333fd4c51f75f2624'
}
for (const [pkg,v] of Object.entries({box:'0.1.2',cli:'6.2.11',mcp:'0.2.4',core:'6.2.4',tools:'0.2.2'})) {
  assert.equal(read(join(nm,'@knolo',pkg,'package.json')).version,v)
}
mkdirSync(out,{mode:0o700})
const dir = name => join(out,name)
const options = {cwd:out,timeout:12000,encoding:'utf8',env:{
  HOME:out, TMPDIR:out, TMP:out, TEMP:out, XDG_CACHE_HOME:dir('cache'),
  ...(process.platform==='win32' ? {SystemRoot:process.env.SystemRoot} : {})
}}
const run = (...args) => JSON.parse(execFileSync(process.execPath,args,{...options,stdio:'pipe'}))
const inputs = new Map()
mkdirSync(dir('cards'))
for (const card of ['press.md','preview.md','ticket.md']) {
  const url = new URL(card,import.meta.url)
  assert(lstatSync(url).isFile())
  const text = readFileSync(url,'utf8').replaceAll('\r\n','\n')
  inputs.set(card,text.trimEnd())
  writeFileSync(dir('cards/'+card),text,{flag:'wx'})
}
const empty = {roots:[]}
save(dir('box.json'),{
  output:dir('image'), grokHome:dir('unused'), agentId:'press', autoRebuild:false,
  scopes:{skills:empty, files:{roots:[dir('cards')]}, memory:empty, transcripts:empty}
})
const status = run(box,'build','--config',dir('box.json'))
assert.deepEqual(status.map(x=>[x.id,x.pinMatches,x.stateRoot]),[['files',true,pin.stateRoot]])
const pack = dir('image/files.v5'), config = dir('image/knolo-mcp.json')
const bytes = readFileSync(pack)
assert.equal(hash(bytes),pin.byteSha256)
assert.deepEqual(read(config).mounts.map(x=>[x.path,x.sha256]),[[pack,pin.byteSha256]])
console.log('PIN',JSON.stringify(pin))

// A local stdio connection. One request at a time, with a bounded server lifetime.
const child = spawn(process.execPath,[server,'--config',config],{...options,timeout:30000})
const exit = once(child,'exit')
const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]()
child.stderr.on('data', chunk=>process.stderr.write(chunk))
let counter=0
async function rpc(method,params,notification=false) {
  const id=notification ? undefined : ++counter
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')
  if (notification) return
  for (;;) {
    const line=await lines.next()
    assert(!line.done,'MCP server stopped before responding')
    const msg=JSON.parse(line.value)
    if (msg.id===undefined) continue
    assert.equal(msg.id,id)
    assert(!msg.error && !msg.result?.isError,JSON.stringify(msg))
    return msg.result
  }
}

function checkReceipt(label, query, result) {
  const {hits,receipts}=result
  assert.equal(receipts.length,1)
  const {receiptId:id}=receipts[0]
  assert.match(id,/^qr_[a-f0-9]+$/)
  const bundle=dir(label+'.receipt.json')
  run(cli,'receipt','export',id,'--config',config,'--out',bundle,'--redact')
  const verify=run(cli,'receipt','verify',bundle,'--pack',pack)
  const cite=run(cli,'receipt','cite',bundle,'--pack',pack)
  assert(verify.ok && verify.redactedCaller && verify.decision==='allow')
  assert.equal(verify.receiptId,id)
  assert.equal(verify.integrity,'record-and-replay')
  assert.deepEqual(cite.pack,pin)
  const raw=readFileSync(bundle,'utf8')
  assert.equal(cite.bundleSha256,'sha256-'+hash(raw))
  assert(!raw.includes(out) && !/\/Users\/|\/Volumes\/|\/home\/|[A-Z]:\\\\/i.test(raw))
  const {receipt}=JSON.parse(raw)
  assert.equal(receipt.query,query)
  assert.equal(receipt.hitCount,hits.length)
  assert.deepEqual(receipt.returned,hits.map(({objectId,start,end})=>({objectId,start,end})))
  const cards={}
  for (const h of hits) {
    assert.equal(h.receiptId,id)
    assert.equal(h.stateRoot,pin.stateRoot)
    assert.equal(h.imageId,'files')
    assert.equal(h.start,0)
    assert.equal(h.end,Buffer.byteLength(h.excerpt))
    const card=/^source: cards\/(press|preview|ticket)\.md\nlocator: [^\n]+\n\n([\s\S]+)$/.exec(h.excerpt)
    assert(card && !Object.hasOwn(cards,card[1]),'unexpected or duplicate record')
    assert.equal(card[2],inputs.get(card[1]+'.md'))
    const data=/^\x60{3}json\n([^\n]+)\n\x60{3}$/m.exec(card[2])
    assert(data,'missing data')
    cards[card[1]]=JSON.parse(data[1])
  }
  save(dir(label+'.verify.json'),verify)
  save(dir(label+'.cite.json'),cite)
  return {cards,bundle}
}

const cases=[
  ['release','KingfisherTicket OR KestrelPress',['press','ticket']],
  ['preview','KingfisherTicket OR KestrelPreview',['preview','ticket']],
  ['missing','KestrelPress',['press']]
]
const records={}
try {
  await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},
    clientInfo:{name:'printproof',version:'1.0.0'}})
  await rpc('notifications/initialized',{},true)
  for (const [name,query,want] of cases) {
    const result=await rpc('tools/call',{name:'knolo_search',arguments:{query}})
    records[name]=checkReceipt(name,query,result.structuredContent)
    assert.deepEqual(Object.keys(records[name].cards).sort(),want)
  }
} finally {
  child.stdin.end()
  const [code]=await exit
  if (code!==0) throw new Error('MCP process failed: '+code)
}
function assess(label,stage,which) {
  const {press,preview,ticket} = records[label].cards
  return evaluate(stage,press??preview,{...ticket,job:ticket?.[which]})
}
const decisions={
  first:assess('release','release','first'),
  second:assess('release','release','second'),
  digital:assess('preview','proof','second'),
  wrongStage:assess('preview','release','second'),
  missingTicket:assess('missing','release','second')
}
assert.deepEqual(Object.values(decisions).map(d=>d.status),['FIT','HOLD','FIT','REVIEW','REVIEW'])
assert.deepEqual(decisions.first.rect,[56,0,1931,1275])
assert.deepEqual(decisions.second,{status:'HOLD',min:76,max:75})
save(dir('decisions.json'),decisions)
console.log(JSON.stringify(decisions,null,2))

// Test corruption on a new disposable copy. The original is never written.
const other=dir('changed.v5')
const changed=Buffer.from(bytes)
changed[changed.length-1]^=1
writeFileSync(other,changed,{flag:'wx'})
let rejected=false
try {
  execFileSync(process.execPath,[cli,'receipt','verify',records.release.bundle,'--pack',other],
               {...options,stdio:'pipe'})
} catch (error) {
  if (error.status>0 && /mismatch|invalid|digest|hash|checksum|integrity/i.test(error.stderr+error.stdout))
    rejected=true
  else throw error
}
assert(rejected,'changed image unexpectedly verified')
console.log('PASS: three verified receipts, five decisions, changed image rejected')
