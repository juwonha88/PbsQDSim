import { chromium, expect } from '../frontend/node_modules/@playwright/test/index.mjs'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from '../frontend/node_modules/fflate/esm/index.mjs'
const out=new URL('../tmp/structure-verification/',import.meta.url)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
 const context=await browser.newContext({offline:true,viewport:{width:1536,height:1000},acceptDownloads:true}), page=await context.newPage(), errors=[],network=[]
 page.on('pageerror',e=>errors.push(e.message)); page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
 await page.goto(new URL('../frontend/dist/index.html',import.meta.url).href)
 await page.getByRole('button',{name:'QD 구조'}).click()
 await expect(page.getByLabel('목표 직경',{exact:true})).toHaveValue('7')
 const baseline=await page.locator('.qb-metrics>div').first().innerText()
 await page.screenshot({path:fileURLToPath(new URL('core.png',out))})
 const d1=page.waitForEvent('download');await page.getByRole('button',{name:'XYZ 저장'}).click();const dl=await d1, xyz=await readFile(await dl.path(),'utf8'), lines=xyz.trim().split('\n')
 const n=Number(lines[0]);assert.ok(n>1000);assert.equal(lines.length,n+2)
 const site=lines.slice(2).findIndex(line=>{const [e,x,y,z]=line.split(/\s+/);return e==='Pb'&&Number(x)>20&&Number(y)===0&&Number(z)===0})
 // Find the outermost +x Pb along the axis.
 let index=site;lines.slice(2).forEach((line,i)=>{const [e,x,y,z]=line.split(/\s+/),old=Number(lines[index+2].split(/\s+/)[1]);if(e==='Pb'&&Number(y)===0&&Number(z)===0&&Number(x)>old)index=i})
 await page.getByLabel('원자 번호',{exact:true}).fill(String(index+1))
 await page.getByRole('button',{name:'선택 Pb에 O 배치'}).click();await expect(page.locator('.qb-metrics>div').nth(3)).toContainText('1')
 await page.getByRole('button',{name:'마지막 배치 취소'}).click();assert.equal(await page.locator('.qb-metrics>div').first().innerText(),baseline)
 await page.getByLabel('원자 번호',{exact:true}).fill(String(index+1))
 await page.getByLabel('리간드',{exact:true}).selectOption('EDT')
 await page.locator('input[type=file]').nth(1).setInputFiles({name:'synthetic.xyz',mimeType:'text/plain',buffer:Buffer.from('2\nTEST ONLY\nS 0 0 0\nC 1 0 0\n')})
 await page.getByRole('button',{name:'선택 Pb에 리간드 배치'}).click();await expect(page.getByRole('status')).toContainText('2개 원자 배치')
 const dz=page.waitForEvent('download');await page.getByRole('button',{name:'구조 패키지'}).click();const z=unzipSync(new Uint8Array(await readFile(await (await dz).path())));assert.ok(z['structure.xyz']);const m=JSON.parse(strFromU8(z['structure.json']));assert.equal(m.status,'unrelaxed_candidate_not_DFT_result');assert.equal(m.operations[0].species,'EDT')
 await page.getByLabel('목표 직경',{exact:true}).fill('0');await page.getByRole('button',{name:/코어 생성/}).click();await expect(page.getByRole('alert')).toBeVisible()
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:fileURLToPath(new URL('mobile.png',out))});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log(JSON.stringify({atoms:n,xyzRows:lines.length-2,oxygenPlacement:true,ligandPlacement:true,zip:true,mobile:true,offline:true,errors}))
}finally{await browser.close()}
