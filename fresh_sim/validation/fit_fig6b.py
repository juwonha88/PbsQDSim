"""Development-only conditional curve benchmark. Never modifies product physics or data."""
from pathlib import Path
import csv,json,hashlib,subprocess,math
import numpy as np
from scipy.optimize import least_squares

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
SOURCE=HERE/'digitized/supplement_fig6b_v1.csv'
raw=SOURCE.read_bytes()
rows=list(csv.DictReader(raw.decode('utf-8').splitlines()))
eligible=[r for r in rows if r['usable_inverse']=='True']
train=[r for r in eligible if r['split']=='calibration']
test=[r for r in eligible if r['split']=='holdout']
assert len(train)>=4 and len(test)>=3
v=np.array([float(r['voltage_V']) for r in train])
observed=np.array([[float(r['Mn']),float(r['Mp'])] for r in train])
lower=np.log([math.exp(-10),.001,.05]*2)
upper=np.log([math.exp(10),1000,8]*2)

def gains(parameters,voltage,penalty=False):
    ae,be,me,ah,bh,mh=np.exp(parameters)
    en=ae*np.exp(-(be/voltage)**me)
    ho=ah*np.exp(-(bh/voltage)**mh)
    delta=en-ho
    # Independent reference, used only by optimizer. All final predictions checked against JS.
    rel=np.ones_like(delta)
    small=np.abs(delta)<1e-6
    rel[small]=1+delta[small]/2+delta[small]**2/6
    with np.errstate(over='ignore',invalid='ignore'):
        rel[~small]=np.expm1(delta[~small])/delta[~small]
        denom=1-ho*rel
        Mh=1/np.maximum(denom,1e-14)
        Me=np.exp(np.minimum(delta,700))*Mh
    values=np.stack([Me,Mh],axis=1)
    return values,denom

def residual(p):
    prediction,denom=gains(p,v)
    err=(np.log(np.maximum(prediction,1e-300))-np.log(observed)).ravel()
    invalid=denom<=0
    # Fixed-size smooth penalty helps optimizer move out of a supercritical trial.
    penalty=np.maximum(-denom,0)*100
    return np.concatenate([np.nan_to_num(err,nan=1e6,posinf=1e6,neginf=-1e6),np.nan_to_num(penalty,nan=1e6,posinf=1e6)])

delta=np.log(observed[:,0]/observed[:,1])
ke=(observed[:,1]-1)/(observed[:,0]-1)
gamma_e=delta/(1-ke)
gamma_h=ke*gamma_e
seeds=[]
for carrier,gamma in [('electron',gamma_e),('hole',gamma_h)]:
    def res(p):
        a,b,m=np.exp(p)
        return np.log(a)-(b/v)**m-np.log(gamma)
    candidates=[]
    for exponent in (.25,.75,1.5,3,6):
        start=np.log([max(gamma)*2,15,exponent])
        opt=least_squares(res,start,bounds=(lower[:3],upper[:3]),max_nfev=2000)
        candidates.append(opt)
    seeds.append(min(candidates,key=lambda x:np.sum(x.fun*x.fun)).x)

initial=np.concatenate(seeds)
rng=np.random.default_rng(6142026)
starts=[initial]
for i in range(15):
    p=initial+rng.normal(0,.25,6)
    starts.append(np.clip(p,lower+1e-7,upper-1e-7))
solutions=[]
for i,start in enumerate(starts):
    opt=least_squares(residual,start,bounds=(lower,upper),max_nfev=4000,ftol=1e-10,xtol=1e-10,gtol=1e-10)
    solutions.append(opt)
    print(f'start {i+1}/{len(starts)} calibration SSE {sum(opt.fun**2):.9g}',flush=True)
best=min(solutions,key=lambda s:sum(s.fun**2))
ae,be,me,ah,bh,mh=np.exp(best.x)
# Width is a conditional nominal scale, not independently verified for selective devices.
width=585e-9
all_v=[float(r['voltage_V']) for r in rows]
check={'width':width,'electron':{'A':ae/width,'Ecrit':be/width,'exponent':me},'hole':{'A':ah/width,'Ecrit':bh/width,'exponent':mh},'voltage':all_v}
node_code="""import {multiplication,coefficient} from './core/local.mjs';let s='';for await (const b of process.stdin)s+=b;const p=JSON.parse(s);console.log(JSON.stringify(p.voltage.map(v=>{const E=v/p.width;return {voltage:v,...multiplication(coefficient(E,p.electron),coefficient(E,p.hole),p.width)}})));"""
node=subprocess.run(['node','--input-type=module','-e',node_code],input=json.dumps(check),text=True,capture_output=True,cwd=ROOT,check=True)
actual=json.loads(node.stdout)
reference,_=gains(best.x,np.array(all_v))
prediction=[]
for i,(row,a) in enumerate(zip(rows,actual)):
    if a['status']=='ok':
        assert np.allclose([a['Me'],a['Mh']],reference[i],rtol=1e-8,atol=1e-8)
    r={**row,**{'pred_Mn':a['Me'],'pred_Mp':a['Mh'],'pred_status':a['status']}}
    for key,pred_key in [('Mn','pred_Mn'),('Mp','pred_Mp')]:
        obs=float(row[key]);pred=r[pred_key]
        r[key+'_relative_error']=None if pred is None else (pred-obs)/obs
        lo=float(row[key+'_minus_2px']);hi=float(row[key+'_plus_2px'])
        r[key+'_within_2px']=pred is not None and lo-1e-8<=pred<=hi+1e-8
    prediction.append(r)

def scores(split):
    data=[r for r in prediction if r['usable_inverse']=='True' and r['split']==split]
    result={'points':len(data)}
    for key in ('Mn','Mp'):
        obs=np.array([float(r[key]) for r in data]);pred=np.array([r['pred_'+key] if r['pred_'+key] is not None else np.nan for r in data]);err=np.abs(pred-obs)
        result[key]={'MAE':float(np.nanmean(err)),'MAPE_percent':float(np.nanmean(err/obs)*100),'max_relative_error_percent':float(np.nanmax(err/obs)*100),'within_2px_points':sum(r[key+'_within_2px'] for r in data),'finite_predictions':int(np.isfinite(pred).sum())}
    return result

train_score=scores('calibration');test_score=scores('holdout')
passed=all(test_score[k]['within_2px_points']==test_score['points'] for k in ('Mn','Mp'))
singular=np.linalg.svd(best.jac,compute_uv=False)
report={
 'source_csv':SOURCE.name,'source_sha256':hashlib.sha256(raw).hexdigest(),
 'protocol':'benchmark_protocol.md','status':'conditional_digitized_holdout_pass' if passed else 'conditional_digitized_holdout_fail',
 'calibration':train_score,'holdout':test_score,'six_parameter_fit_training_points':len(train),
 'parameters_voltage_form':{'a_e_A_times_W':ae,'b_e_Ecrit_times_W_V':be,'m_e':me,'a_h_A_times_W':ah,'b_h_Ecrit_times_W_V':bh,'m_h':mh},
 'conditional_SI_parameters':check,
 'width_note':'585 nm is a nominal layer scale. The selective devices use a CQD-OA blocking layer and do not have a confirmed identical multiplication width. Only products A*W and Ecrit*W are identifiable in this uniform-field model.',
 'fit':{'objective':'log(Me),log(Mh) calibration residuals only; no holdout used','starts':len(starts),'seed':6142026,'SSE':float(sum(best.fun**2)),'optimizer_success':bool(best.success),'parameter_bounds_voltage_form':{'a':[math.exp(-10),math.exp(10)],'b_V':[.001,1000],'m':[.05,8]},'near_bound_parameters':[i for i,x in enumerate(best.x) if min(x-lower[i],upper[i]-x)<.01],'jacobian_singular_values':singular.tolist(),'jacobian_condition':float(singular[0]/singular[-1]),'calibration_SSE_across_starts':[float(sum(s.fun**2)) for s in solutions]},
 'independent_js_core_verification':'all finite predictions agree with actual fresh core at rtol=1e-8,atol=1e-8',
 'full_curve_status':'not established; low-voltage curve includes values incompatible with unit-baseline ideal local multiplication, and source denominator/baseline conditions are incomplete',
 'not_claimed':['independent PbS material constants','full ATLAS reproduction','physical mechanism proof','validation outside this curve','measurement uncertainty interval'],
 'rows':prediction
}
out=HERE/'results';out.mkdir(exist_ok=True)
(out/'fig6b_fit.json').write_text(json.dumps(report,indent=2,ensure_ascii=False,allow_nan=False),encoding='utf-8')
with (out/'fig6b_comparison.csv').open('w',newline='',encoding='utf-8-sig') as f:
    w=csv.DictWriter(f,fieldnames=list(prediction[0]));w.writeheader();w.writerows(prediction)
print(json.dumps({k:report[k] for k in ['status','calibration','holdout','parameters_voltage_form','fit']},indent=2))
