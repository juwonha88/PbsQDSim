// Minimal DOM harness for interaction contracts; not a browser-layout substitute.
export class Element{
 constructor(tag){this.tag=tag;this.children=[];this.parentElement=null;this.events={};this.attributes={};this.dataset={};this.style={};this._text='';this._value=null;this.className='';this.name='';this.id='';this.type='';this.required=false;this.disabled=false;this.hidden=false;this.checked=false;this.selected=false;if(tag==='select')Object.defineProperty(this,'type',{get:()=>this.multiple?'select-multiple':'select-one'});}
 get classList(){return{add:(...v)=>{this.className=[...new Set([...this.className.split(' ').filter(Boolean),...v])].join(' ');},remove:(...v)=>{this.className=this.className.split(' ').filter(c=>!v.includes(c)).join(' ');}};}
 get textContent(){return this._text+this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}set textContent(v){this._text=String(v);this.children=[];}
 get options(){return this.children.filter(c=>c.tag==='option');}get selectedOptions(){return this.options.filter(o=>o.selected);}
 get value(){if(this.tag==='select')return this._value??this.options.find(o=>o.selected)?.value??this.options[0]?.value??'';return this._value??'';}set value(v){this._value=String(v);if(this.tag==='select')for(const o of this.options)o.selected=o.value===this._value;}
 detach(){if(this.parentElement){this.parentElement.children=this.parentElement.children.filter(c=>c!==this);this.parentElement=null;}}
 append(...children){for(const c of children){if(typeof c==='object'){c.detach();c.parentElement=this;}this.children.push(c);}}
 prepend(...children){for(const c of [...children].reverse()){if(typeof c==='object'){c.detach();c.parentElement=this;}this.children.unshift(c);}}
 replaceChildren(...c){for(const old of this.children)if(typeof old==='object')old.parentElement=null;this.children=[];this._text='';if(this.tag==='select')this._value=null;this.append(...c);}
 after(n){const p=this.parentElement;if(!p)return;n.detach();const i=p.children.indexOf(this);p.children.splice(i+1,0,n);n.parentElement=p;}
 before(n){const p=this.parentElement;if(!p)return;n.detach();const i=p.children.indexOf(this);p.children.splice(i,0,n);n.parentElement=p;}
 setAttribute(k,v){this.attributes[k]=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5)]=String(v);else if(k==='class')this.className=String(v);else if(['id','name','type'].includes(k))this[k]=String(v);}getAttribute(k){return this.attributes[k]??null;}
 matches(selector){if(selector.startsWith('#'))return this.id===selector.slice(1);if(selector.startsWith('.'))return this.className.split(' ').includes(selector.slice(1));if(selector==='[data-tab]')return this.dataset.tab!==undefined;if(selector==='input[name]')return this.tag==='input'&&Boolean(this.name);return this.tag===selector;}
 closest(selector){for(let n=this;n;n=n.parentElement)if(n.matches(selector))return n;return null;}
 all(){return[this,...this.children.filter(c=>typeof c==='object').flatMap(c=>c.all())];}
 querySelectorAll(selector){const parts=selector.split(' ').filter(p=>p!=='>');return this.all().slice(1).filter(n=>{if(!n.matches(parts.at(-1)))return false;let at=n.parentElement;for(let i=parts.length-2;i>=0;i--){while(at&&!at.matches(parts[i]))at=at.parentElement;if(!at)return false;at=at.parentElement;}return true;});}querySelector(s){return this.querySelectorAll(s)[0]??null;}
 get elements(){return{namedItem:name=>this.all().find(n=>n.name===name)??null};}
 addEventListener(k,cb){(this.events[k]??=[]).push(cb);}async fire(k){if(k==='click'&&this.disabled)return;for(const cb of this.events[k]??[])await cb({type:k,target:this,preventDefault(){},key:''});}dispatchEvent(event){for(const cb of this.events[event.type]??[])cb(event);return true;}
 cloneNode(){const n=new Element(this.tag);for(const k of ['_text','_value','className','name','id','type','selected'])if(k!=='type'||this.tag!=='select')n[k]=this[k];return n;}
 focus(){}scrollIntoView(){}click(){return this.fire('click');}remove(){this.detach();}
}
export function dom(kind){
 const body=new Element('body'),main=new Element('main'),footer=new Element('footer');body.append(main);main.append(footer);
 const doc={body,createElement:t=>new Element(t),createElementNS:(ns,t)=>new Element(t),querySelector:s=>body.querySelector(s),querySelectorAll:s=>body.querySelectorAll(s),getElementById:id=>body.querySelector('#'+id)};
 const add=(tag,id,parent=main)=>{const n=new Element(tag);n.id=id;parent.append(n);return n;};
 if(kind==='advanced')return{document:doc,body,main};
 const prefix=kind==='path'?'path-':'',panel=add('aside',prefix+'input'),top=add('div',prefix+'input-top',panel);top.className='panel-top';add('button',kind==='path'?'path-demo':'demo',top);add('p',prefix+'input-note',panel);
 const form=add('form',kind==='path'?'path-parameters':'parameters',panel),groups=[new Element('fieldset'),new Element('fieldset'),new Element('fieldset')];form.append(...groups);
 const input=(name,group,required=true)=>{const label=new Element('label'),n=new Element('input');n.name=name;n.type='number';n.required=required;label.append(n);groups[group].append(label);return n;};
 if(kind==='local'){
  for(const carrier of ['electron','hole'])for(const p of ['A','Ecrit','Exponent'])input(carrier+p,0);
  input('width',1);input('velocityElectron',1,false);input('velocityHole',1,false);for(const n of ['fieldMin','fieldMax','points','probeField','voltageMin','voltageMax'])input(n,2);
 }else{
  for(const n of ['rateElectron','rateHole','deadElectron','deadHole'])input(n,0);
  for(const n of ['pathMax','probeDistance','points','width'])input(n,1,n!=='width');for(const n of ['trials','seed','maxEvents'])input(n,2,false);
 }
 const area=add('div',prefix+'run-area',form);area.className='run-area';add('p',prefix+'error',area);add('button',kind==='local'?'run':'path-run',area);
 if(kind==='local'){
  for(const tab of ['coefficients','gain','noise']){const b=add('button','tab-'+tab);b.dataset.tab=tab;}
  for(const id of ['metrics','trace','chart','chart-title','chart-description','chart-panel','probe-label','assumptions','status','save-svg','save-csv','save-json'])add('div',id);
  const legend=add('div','legend');legend.className='chart-legend';add('span','legend-electron',legend);add('span','legend-hole',legend);
 }else for(const id of ['path-status','path-metrics','path-trace','path-pdf-chart','path-cdf-chart','path-mc','path-probe-label','path-assumptions','path-save-csv','path-save-json','path-pdf-svg','path-cdf-svg'])add('div',id);
 return{document:doc,body,main,form};
}
export class FormDataMock{
 constructor(form){this.entries=form.all().filter(n=>n.tag==='input'&&n.name&&!n.disabled&&n.type!=='checkbox').map(n=>[n.name,n.value]);}
 [Symbol.iterator](){return this.entries[Symbol.iterator]();}
}
