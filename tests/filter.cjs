const assert = require('node:assert/strict')
const vm = require('node:vm')
const js = require('node:fs').readFileSync('public/ef.js','utf8')
const elements = {}
const $ = id => elements[id] ||= {value:''}
const rows = []
$('rows').replaceChildren = () => { rows.length = 0 }
$('rows').insertRow = () => {
  const row = {
    cells:[], classList:{toggle(){}},
    insertCell(){
      const cell = {style:{}, append(child){this.child=child}, replaceChildren(child){this.child=child}}
      this.cells.push(cell)
      return cell
    }
  }
  rows.push(row)
  return row
}
$('filter').selectedIndex = 5
const ctx = vm.createContext({
  $, document:{querySelector:()=>({}),createElement:()=>({})},
  source:'İkas', c:{list:'',field:'amount',check:'unit',value:'Adet'}, money:String, busy:false,
  txt:(id,t)=>{$(id).textContent=t}, info:()=>{}, sel:new Map(), on:(id,fn)=>$(id).onclick=fn
})
for(const [first,next] of [['function possible(', 'function refresh('],
  ['function needsCode(', "on('more',"], ['let planned=', 'function workbook('],
  ['let items=', 'function pair('], ["$('all').onchange=", "on('clear',"]]){
  const start=js.indexOf(first)
  vm.runInContext(js.slice(start,js.indexOf(next,start)),ctx)
}
const product={id:'sample',name:'Kalem',sku:'K',prices:[{sellPrice:24}],unit:{},codes:['123'],cats:[]}
assert.equal(ctx.prep({...product,name:'Kalem x8'}).qty,8)
assert.equal(ctx.prep({...product,name:'Kalem x8',unit:{amount:6}}).qty,6)
assert.equal(ctx.prep({...product,unit:{unit:'Kg'}}).qty,0)
for(const source of ['CSV','İkas']){
  ctx.source=source
  ctx.data=[{...product}]
  ctx.s={rows:ctx.data.map(ctx.prep)}
  ctx.save=()=>{}
  $('filter').selectedIndex=0
  ctx.render()
  const row=ctx.s.rows[0]
  assert.equal(row.qty,1)
  assert.equal(row.each,2400)
  assert.equal(row.error,'')
  for(const value of ['6','']){
    const input=rows[0].cells[2].child
    input.validity={valid:true}
    input.value=value
    input.onchange()
    assert.equal(row.qty,value?6:1)
    assert.equal(row.each,value?400:2400)
    assert.equal(ctx.prep(ctx.data[0]).qty,row.qty)
  }
}
$('filter').selectedIndex=5
ctx.s={rows:[[],[''],['  '],['123']].map((codes,id)=>ctx.prep({
  id,product:'p',name:'Item '+id,prices:[],unit:{},cats:[],codes
}))}
ctx.render()
assert.equal(rows.length,3)
assert.ok(rows.every(row=>row.cells.length===6))
const check=rows[1].cells[0].child
check.checked=true
check.onchange()
assert.ok(ctx.sel.has(1))
assert.equal($('plan').disabled,false)
$('q').value='Item 2'
ctx.render()
assert.equal(rows.length,1)
$('q').value=''
$('filter').selectedIndex=0
ctx.data=ctx.s.rows.map(p=>({...p}))
ctx.data[0].manual=2
ctx.data[0].prices=[{sellPrice:10}]
ctx.s.rows[3].error=''
ctx.render()
assert.equal(rows.length,4)
assert.equal(rows[1].cells[0].child.checked,true)
$('all').checked=true
$('all').onchange()
assert.equal(ctx.sel.size,4)
assert.equal($('plan').textContent,'Barkod Üret (3)')
ctx.prepare()
assert.equal(vm.runInContext('items.length',ctx),1)
$('planRows').replaceChildren=()=>{}
$('planRows').insertRow=$('rows').insertRow
$('confirmSend').parentElement={}
$('review').showModal=()=>{}
ctx.save=async()=>{}
const calls=[]
let retry=true
ctx.api=async req=>{
  calls.push(req)
  if(req.variant===1 && req.action==='apply' && retry){
    retry=false
    throw Error('offline')
  }
  return {code:'code'+req.variant,sku:'sku'+req.variant,done:req.action==='apply'}
}
async function test(){
  await $('plan').onclick()
  assert.deepEqual(calls.map(x=>x.variant),[0,1,2])
  await $('send').onclick()
  assert.ok(calls.every(x=>x.action==='plan'))
  $('confirmSend').checked=true
  await $('send').onclick()
  assert.equal(ctx.targets().length,1)
  assert.equal(ctx.s.rows[3].codes[0],'123')
  assert.equal(ctx.s.rows[0].codes[0],'code0')
  ctx.prepare()
  assert.equal(vm.runInContext('items.length',ctx),2)
  $('confirmSend').checked=true
  await $('send').onclick()
  assert.equal(calls.length,7)
  assert.equal(calls.at(-1).confirmedCode,'code1')
  assert.equal($('plan').hidden,true)
  console.log('OK')
}
test().catch(err=>{console.error(err);process.exitCode=1})
