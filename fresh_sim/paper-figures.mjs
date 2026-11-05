import {readFile} from 'node:fs/promises';
const dir=new URL('./research/graph_validation/',import.meta.url),read=async name=>JSON.parse(await readFile(new URL(name,dir),'utf8'));
export async function paperFigures(){
 const [gan,review,inas,path,gain,inventory]=await Promise.all(['gan_partI/comparison.json','review/comparison.json','inas/comparison.json','gan_partII/comparison.json','gan_partII/gain_source_field_comparison.json','figure_inventory.json'].map(read));
 const entries=[],plot=(title,xLabel,yLabel,xMin,xMax,yMin,yMax,extra={})=>({title,xLabel,yLabel,xMin,xMax,yMin,yMax,...extra});
 function add(id,title,sourceImage,note,input){entries.push({id,title,available:true,sourceImage,note,input:{model:'paper_figure',...input}});}
 for(const f of gan.figures){const p=f.curves[0].input;add('ganI_'+f.id,'GaN Part I · '+f.id.replace('fig','Fig.')+' · 이온화 계수',`gan_partI/${f.id}-source.png`,'표의 피팅식 평가입니다. Γ–A 전자 곡선은 원문과 최대 약 6.5% 차이가 남습니다.',{kind:'coefficients',fieldMin:p.fieldMin,fieldMax:p.fieldMax,points:401,inverseFieldScale:1e9,coefficientScale:.01,branches:f.curves.map(c=>({name:c.name,parameters:c.input[c.carrier]})),plot:plot('GaN Part I '+f.id,'Inverse field [1e-7 cm/V]','Ionization coefficient [1/cm]',2.5,5.5,100,1e5,{logY:true,legendRight:true})});}
 add('review_fig5a','Nonlocal review · Fig.5(a) · 국소 F(M) 기준선','review/fig5a-source.png','국소 기준선 11개만 검증했습니다. 원문 실험 점·비국소 감소 곡선을 계산하는 예제는 아닙니다.',{kind:'noise',gainMin:1,gainMax:10,points:301,branches:review.curves.map(c=>({name:'k='+c.k,k:c.k})),plot:plot('Review Fig.5(a): local reference','Electron multiplication M','Excess noise F',1,10,1,5,{logX:true})});
 const e=inas.input.electron,range=inas.input.applicabilityFieldRange_V_m;
 add('inas_fig9','InAs · Fig.9 · 이온화 계수 실선','inas/original_fig9.png','원문 Eq.(2) parameterization입니다. 깨끗한 실선 추출 9점의 최대 차이 약 0.58%. 다른 문헌의 곡선은 포함하지 않습니다.',{kind:'coefficients',fieldMin:range[0],fieldMax:range[1],points:301,inverseFieldScale:1e6,coefficientScale:.01,branches:[{name:'InAs electron alpha',parameters:e}],plot:plot('InAs Fig.9 parameterization','Inverse field [1e-4 cm/V]','alpha [1/cm]',0,2,100,1e5,{logY:true})});
 add('inas_fig10','InAs · Fig.10 · P1/P2/P3 증배','inas/original_fig10.png','β=0, SIMS 명목 폭 근사입니다. 원문 W(V)가 없어 P1/P3은 불일치합니다. 그래프는 M(E)−1입니다.',{kind:'electron_gain',electron:e,fieldMin:range[0],fieldMax:range[1],points:301,fieldScale:1e-6,subtractOne:true,branches:inas.input.structures.map(s=>({name:s.id,widthM:s.nominalWidth_m})),plot:plot('InAs Fig.10: nominal widths','Field [1e4 V/cm]','Multiplication minus one',0,6,.01,100,{logY:true})});
 add('inas_fig7','InAs · Fig.7 · 국소 k=0 기준선','inas/original_fig7.png','국소 기준선만 생성합니다. 실측 InAs 비국소 잡음 감소는 미재현입니다.',{kind:'noise',gainMin:1,gainMax:20,points:301,branches:[{name:'Local k=0',k:0}],plot:plot('InAs Fig.7 local reference','Multiplication M','Excess noise F',1,20,1,3.5)});
 add('ganII_fig6','GaN Part II · Fig.6 · 이온화 경로 PDF','gan_partII/original_fig6_highres.png','Table II와 식으로 계산한 경로입니다. 원문 점선 peak 약21nm와 식의 d=8.75nm가 불일치합니다. Full-band MC 실선을 계산한 것이 아닙니다.',{kind:'path',path:path.input,distanceScale:1e6,densityScale:1e-6,plot:plot('GaN Part II Fig.6: printed inputs','x [um]','Ionization PDF [1/um]',-.4,.4,0,10)});
 add('ganII_fig7','GaN Part II · Fig.7 · 원문 E(x)의 증배 3점','gan_partII/original_fig7.png','80/88/96V의 원문 field를 사용합니다. 전기장 자체의 재계산이 아닙니다. 96V는 수렴 후에도 약13.8% 차이. 약10초 소요될 수 있습니다.',{kind:'gain_from_field',cases:gain.cases.map(c=>({voltageV:c.reverseBiasV,input:c.input})),plot:plot('GaN Part II Fig.7: source-field conditions','Reverse bias [V]','Electron multiplication',50,100,1,100,{logY:true})});
 const represented=new Set(['ganI_fig11','ganI_fig12','review_fig05','inas_fig09','inas_fig10','inas_fig07','ganII_fig06','ganII_fig07']);
 for(const f of inventory.figures)if(!represented.has(f.id))entries.push({id:f.id,title:`${f.paperId} · Fig.${f.figure} · ${f.title}`,available:false,note:f.reason,assessment:f.assessment,sourceImage:f.visualReview.image,input:null});
 entries.push(...await read('new-paper-presets.json'));
 entries.push(...await read('mqw-next-presets.json'));
 entries.push(...await read('high-gain-reference-presets.json'));
 entries.push(...await read('low-noise-attempt-presets.json'));
 return entries;
}
export async function paperFigureSource(id){const item=(await paperFigures()).find(i=>i.id===id);if(!item)throw Error('Figure를 찾을 수 없습니다.');return new URL(item.sourceImage,dir);}
