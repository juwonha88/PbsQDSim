import {chromium,expect} from '../frontend/node_modules/@playwright/test/index.mjs'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {unzipSync,strFromU8} from '../frontend/node_modules/fflate/esm/index.mjs'
import assert from 'node:assert/strict'
const out=new URL('../tmp/structure-next-verification/',import.meta.url)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const context=await browser.newContext({offline:true,viewport:{width:1536,height:1000},acceptDownloads:true}),page=await context.newPage(),errors=[],requests=[]
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())})
 await page.goto(new URL('../output/presentation/QD-Structure-Builder.html',import.meta.url).href)
 await expect(page.locator('.qb-metrics>div').first()).toContainText('3,953')
 await page.getByLabel('리간드',{exact:true}).selectOption('EDT')
 await page.getByLabel('분자 형태',{exact:true}).selectOption('edt-monoanion')
 await expect(page.locator('.qb-file')).toContainText('9 atoms')
 await page.getByRole('button',{name:'표면에 자동 분산 배치'}).click()
 await expect(page.getByRole('status')).toContainText('6/6개 자동 배치')
 await expect(page.locator('.qb-metrics>div').first()).toContainText('4,007')
 await page.screenshot({path:fileURLToPath(new URL('EDT-whole-QD.png',out))})
 await page.getByRole('button',{name:'계산 준비',exact:true}).click()
 await expect(page.getByRole('dialog')).toBeVisible()
 await page.getByRole('button',{name:'CP2K 입력 ZIP 저장'}).click()
 await expect(page.getByRole('alert')).toContainText('전하')
 await page.getByLabel('전체 구조 전하',{exact:true}).fill('-5')
 await page.getByRole('button',{name:'CP2K 입력 ZIP 저장'}).click();await expect(page.getByRole('alert')).toContainText('다중도')
 await page.getByLabel('전체 구조 전하',{exact:true}).fill('-6')
 await page.getByLabel('산화 모델 상태',{exact:true}).fill('none; automated software test only')
 await page.getByLabel('리간드 모델 상태',{exact:true}).fill('6 monoanionic EDT candidates; software test only')
 await page.getByLabel('고정 원자',{exact:true}).selectOption('interior')
 const waiting=page.waitForEvent('download');await page.getByRole('button',{name:'CP2K 입력 ZIP 저장'}).click();const dl=await waiting,bytes=new Uint8Array(await readFile(await dl.path())),files=unzipSync(bytes)
 const config=JSON.parse(strFromU8(files['model.json'])),manifest=JSON.parse(strFromU8(files['structure.json'])),input=strFromU8(files['input.inp'])
 assert.equal(config.charge,-6);assert.equal(config.run_type,'GEO_OPT');assert.equal(manifest.operations[0].ligand_metadata.formal_charge,-1);assert.equal(manifest.operations[0].placements.length,6)
 assert.equal(input.split('\n').filter(s=>/^   (Pb|S|C|H) [-\d]/.test(s)).length,4007);assert.match(input,/&FIXED_ATOMS/)
 await writeFile(new URL('software-test-CP2K.zip',out),bytes)
 await page.screenshot({path:fileURLToPath(new URL('calculation-preparation.png',out))})
 await page.getByRole('button',{name:'닫기',exact:true}).click()
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:fileURLToPath(new URL('mobile.png',out))});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
 console.log(JSON.stringify({builtinLigand:true,batchCount:6,fullAtoms:4007,chargeSpinValidation:true,geoOptZip:true,fixedInterior:true,mobile:true,offline:true,errors}))
}finally{await browser.close()}
