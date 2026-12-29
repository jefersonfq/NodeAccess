// Disposable Linux profile, real packaged agent + Chromium native messaging + TLS WebSocket.
// The consent UI, data store and catalog are synthetic. Never point this at production.
import { realPopup, harnessTools, xkeys } from './smoke-kit.mjs'
import { chromium } from 'playwright'
import Fastify from 'fastify'
import { WebSocketServer } from 'ws'
import { randomBytes, createHash, X509Certificate } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve, join } from 'node:path'
import { homedir } from 'node:os'
import { mkdirSync, readFileSync, mkdtempSync, realpathSync, statSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { bindVaultBridge } from '../../apps/backend/src/modules/agents/vault-agent-bridge.js'
import { registerVaultAgent } from '../../apps/backend/src/modules/vault-security/vault-agent.routes.js'
import { DpopNonces, DpopVerifier } from '../../apps/backend/src/modules/vault-security/vault-extension-dpop.js'

const dir = resolve('.tmp/agent-lab')
assert.equal(realpathSync(dir), dir)
const lab = statSync(dir)
assert.ok(lab.isDirectory() && lab.uid === process.getuid?.() && (lab.mode & 0o022) === 0)
// Keep the native IPC socket within the Linux pathname limit, even in a deep worktree.
const profiles = join(homedir(), '.tmp', 'vault-lab')
mkdirSync(profiles, { recursive: true, mode: 0o700 })
assert.equal(realpathSync(profiles), profiles)
const owner = statSync(profiles)
assert.ok(owner.isDirectory() && owner.uid === process.getuid?.() && (owner.mode & 0o077) === 0)
const home = mkdtempSync(join(profiles, 'p-'))
const cert = readFileSync(join(dir,'cert.pem')), key = readFileSync(join(dir,'key.pem'))
const pin = createHash('sha256').update(new X509Certificate(cert).publicKey.export({type:'spki',format:'der'})).digest('base64')
const app = Fastify({https:{cert,key}})
const agent = { agentId: 42, userId: 7, tenantId: 3 }
const config = { origin: '', secret: randomBytes(32).toString('hex') }
const ids: string[] = [], paths: string[] = [], direct: string[] = []
const token = randomBytes(32).toString('base64url')
const code = randomBytes(32).toString('base64url')
const nonces = new DpopNonces(config.secret)
const used = new Set<string>()
const verifier = new DpopVerifier(nonces,{claim: async id => !used.has(id) && !!used.add(id)})
let required = false
const verify = async (req, method, authorization?) => {
  assert.deepEqual(req.agent,agent)
  if (authorization) assert.equal(authorization,'DPoP '+token)
  await verifier.verify(req.proof,{method,url:req.url,...(authorization ? {accessToken:token} : {})})
  paths.push(new URL(req.url).pathname.split('/').pop())
}
const service = {
  nonces,
  async token(req, body) {
    await verify(req,'POST'); assert.equal(body.code,code)
    return { accessToken:token,tokenType:'DPoP',expiresAt:1800000,serverNow:0 }
  },
  async items(req, auth) { await verify(req,'GET',auth); return { items:[], nextCursor:null } },
  async capabilities(req, auth) {
    await verify(req,'GET',auth)
    return { apiVersion:1, minExtensionVersion:'0.1.0', kinds:['secret'], features:{ reveal:false,copy:false,create:false,agentRequired:required },portalOrigin:config.origin,expiresAt:1800000,serverNow:0 }
  },
  async forget(req) { await verify(req,'POST');return {state:'FORGOTTEN'} },
}
const prefix = '/api/v1/vault-security/extension'
app.get('/',async()=> 'ok')
app.get('/vault/extension/connect',async(req,reply)=>{
  const q=new URL(req.url,config.origin).searchParams
  assert.equal(q.get('redirectUri'),'https://'+ids[0]+'.chromiumapp.org/')
  return reply.redirect(q.get('redirectUri')+'?state='+q.get('state')+'&code='+code+'&lang=en')
})
app.post(prefix+'/renew',async(_,reply)=>reply.code(401).send({code:'EXTENSION_UNAUTHORIZED'}))
app.addHook('onRequest',(req,_reply,done)=>{
  if(req.url.startsWith(prefix) && !req.url.startsWith(prefix+'/agent-')) direct.push(req.url)
  done()
})
app.post(prefix+'/token',async(req,reply)=>{
  assert.equal(req.body.code,code)
  assert(!req.headers.authorization)
  paths.push(required ? 'rejected' : 'authorized')
  if(required)return reply.code(403).send({code:'EXTENSION_AGENT_REQUIRED'})
  return { accessToken:token,tokenType:'DPoP',expiresAt:1800000,serverNow:0 }
})
app.get(prefix+'/items',async()=>({items:[],nextCursor:null}))
app.get(prefix+'/capabilities',async()=>({apiVersion:1,minExtensionVersion:'0.1.0',kinds:['secret'],features:{reveal:false,copy:false,create:false,agentRequired:false},portalOrigin:config.origin,expiresAt:1800000,serverNow:0}))
app.register((r,_,done)=>{ registerVaultAgent(r,{admitted:run=>run()},service,config,ids);done() },{prefix})
const wsServer = new WebSocketServer({server:app.server,path:'/ws/agent'})
wsServer.on('connection',(ws,request)=>{
  console.log('wss-connected')
  assert.equal(request.headers.authorization,'Bearer '+token)
  bindVaultBridge(ws,config,agent,async()=>true)
  ws.send(JSON.stringify({type:'registered',agentId:42,agentMode:'USER_BOUND',accessMode:'managed_acl',vaultOrigin:config.origin}))
  ws.on('message',data=>{ const msg=JSON.parse(data.toString()); if(msg.type==='vault_request') console.log('relay frame'); if(msg.type==='vault_request') assert(!data.toString().includes(token)) })
})
const xvfb=spawn('/usr/bin/Xvfb',['-displayfd','3','-screen','0','1280x900x24','-nolisten','tcp','-nolisten','unix'],{stdio:['ignore','ignore','inherit','pipe']})
let browser, proc
try {
  const display=':'+(await once(xvfb.stdio[3],'data'))[0].toString().trim()
  const env={...process.env,HOME:home,XDG_CONFIG_HOME:join(home,'.config'),DISPLAY:display}
  config.origin=await app.listen({host:'127.0.0.1',port:0})
  const dist=join(home,'dist')
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--config','apps/extension/vite.config.ts','--outDir',dist,'--logLevel','error'],{env:{...process.env,VAULTNACCESS_PORTAL_ORIGIN:config.origin}})
  const launch=()=>chromium.launchPersistentContext(join(home,'.config','chromium'),{channel:'chromium',headless:false,env,args:['--disable-extensions-except='+dist,'--load-extension='+dist,'--ignore-certificate-errors-spki-list='+pin]})
  browser=await launch()
  const worker=browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker',{timeout:15000})
  ids.push(new URL(worker.url()).host)
  const binary=resolve('apps/agent/dist/nodeaccess-agent-linux')
  execFileSync(binary,['--install-vault-extension',ids[0]],{env})
  const start=()=>spawn(binary,['--server',config.origin,'--ca',join(dir,'cert.pem')],{env:{...env,NODEACCESS_AGENT_TOKEN:token},stdio:['ignore','ignore','inherit']})
  proc=start()
  let page=await browser.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>console.log('UI error',e.message.slice(0,110)))
  await page.goto('chrome-extension://'+ids[0]+'/popup.html')
  page.on('response',res=>console.log('http',new URL(res.url()).pathname,res.status()))
  page.on('requestfailed',req=>console.log('network error',new URL(req.url()).pathname,req.failure()?.errorText))

  let route=page.getByTestId('agent-route')
  const wait=async name=>{await page.locator('[data-route="'+name+'"]').waitFor(); console.log(name)}
  const select=async()=>{if(!await route.locator('button').first().isVisible())await route.locator('summary').click(); await route.locator('button').first().click()}
  await wait('direct')
  await page.getByTestId('vaultnaccess-connect').waitFor()
  await select()
  await sleep(1200)
  // Only this isolated browser display. Confirm Chrome's optional permission with the keyboard.
  const gesture = xkeys
  const press=(keyName)=>execFileSync('/usr/bin/python3',['-c',gesture.replace("[b'Alt_L',b'Shift_L',b'v']","[b'"+keyName+"']")],{env})
  press('Left');await sleep(100);press('Return')
  await sleep(1400)
  await browser.close()
  browser=await launch()
  const nextWorker=browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker',{timeout:20000})
  console.log('native permission',await nextWorker.evaluate(()=>chrome.permissions.contains({permissions:['nativeMessaging']})))
  page=await browser.newPage()
  page.setDefaultTimeout(12000)
  route=page.getByTestId('agent-route')
  await page.goto('chrome-extension://'+ids[0]+'/popup.html')
  await wait('detected')
  await select()
  await wait('active')
  const connect = async (expected = 'token') => {
    const popupURL='chrome-extension://'+ids[0]+'/popup.html'
    await page.goto('about:blank')
    const result={display,activeTab:{}}
    const {until}=harnessTools(result)
    const popup=await realPopup({target:page,context:browser,worker:nextWorker,popupURL,result,until})
    assert(popup)
    const n=paths.length
    await popup.locator('[data-testid=vaultnaccess-connect]').click()
    await until(()=>paths.slice(n).includes(expected),'Missing '+expected,20000)
    await sleep(800)
    await popup.close()
    await page.goto(popupURL)
  }
  const before=direct.length
  await connect()
  for(let i=0;i<100 && !paths.includes('capabilities');i++)await sleep(100)
  console.log('paths',paths,'ui',await route.innerText())
  assert(paths.includes('items') && paths.includes('capabilities') && paths.includes('token'),paths.join(','))
  assert.equal(direct.length,before)
  console.log('sealed DPoP session',paths)
  proc.kill('SIGTERM');await once(proc,'exit')
  await page.reload()
  await wait('offline')
  assert.equal(direct.length,before)
  if(!await route.locator('button').last().isVisible())await route.locator('summary').click()
  await route.locator('button').last().click()
  await wait('direct')
  proc=start()
  await sleep(900)
  await page.reload()
  await wait('detected')
  await select()
  await wait('active')
  await page.reload()
  await page.getByTestId('vaultnaccess-connect').waitFor()
  assert.equal(direct.length,before)
  required=true
  await connect()
  await wait('managed')
  assert.equal(await route.locator('button').count(),0)
  assert.equal(direct.length,before)
  proc.kill('SIGTERM');await once(proc,'exit')
  await page.reload()
  await wait('managedOffline')
  await route.locator('summary').click()
  await route.locator('button').last().click()
  await wait('required')
  assert.equal(direct.length,before)
  await connect('rejected')
  await wait('required')
  assert.deepEqual(direct.slice(before),[prefix+'/token'])
  required=false
  await connect('authorized')
  await wait('direct')
  assert(direct.includes(prefix+'/items'))
  console.log('PASS')
} finally {
  proc?.kill('SIGTERM')
  await browser?.close()
  xvfb.kill()
  for(const ws of wsServer.clients)ws.terminate()
  wsServer.close()
  await app.close()
}
