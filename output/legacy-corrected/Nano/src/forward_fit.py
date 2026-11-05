"""Legacy L1 forward fit, using positive log parameters and analytic seeds."""
from dataclasses import dataclass
import numpy as np
from scipy.optimize import minimize
from .forward_model import forward_mn_mp
from .inversion import invert_single_point
@dataclass
class ForwardFitResult:
    A_alpha: float
    B_alpha: float
    A_beta: float
    B_beta: float
    residual: float
    success: bool
    n_eval: int
    message: str

def forward_fit(E,Mn_data,Mp_data,W,*,x0=None,bounds_lb=1e-6):
    E=np.asarray(E,float);Mn_data=np.asarray(Mn_data,float);Mp_data=np.asarray(Mp_data,float)
    if E.shape!=Mn_data.shape or E.shape!=Mp_data.shape or E.size<3 or np.any(E<=0) or np.unique(E).size<2 or np.any(~np.isfinite(E)) or np.any(~np.isfinite(Mn_data)) or np.any(~np.isfinite(Mp_data)) or np.any(Mn_data<1) or np.any(Mp_data<1):
        raise ValueError('At least three valid pure-injection voltage points required')
    if x0 is None:
        try:
            points=[invert_single_point(me,mh,W) for me,mh in zip(Mn_data,Mp_data)]
            vals=[]
            for coefficients in [[p.alpha for p in points],[p.beta for p in points]]:
                coefficients=np.asarray(coefficients)
                if np.any(coefficients<=0):raise ValueError('Zero coefficient')
                slope,intercept=np.polyfit(1e7/E,np.log(coefficients),1)
                vals.extend([np.exp(intercept),max(-slope*1e7,1e3)])
            x0=vals
        except (ValueError,OverflowError):
            x0=[1e6,1e7,1e5,1e7]
    x0=np.asarray(x0,float)
    if x0.shape!=(4,) or np.any(x0<=0) or np.any(~np.isfinite(x0)):raise ValueError('Four positive initial values required')
    def objective(logx):
        if np.any(logx<-30) or np.any(logx>40):return 1e100
        me,mh=forward_mn_mp(E,W,*np.exp(logx))
        if np.any(~np.isfinite(me)) or np.any(~np.isfinite(mh)):return 1e100
        return float(np.sum(np.abs(me-Mn_data)+np.abs(mh-Mp_data)))
    result=minimize(objective,np.log(x0),method='Nelder-Mead',bounds=[(np.log(bounds_lb),40)]*4,options={'maxiter':5000,'xatol':1e-9,'fatol':1e-10})
    values=np.exp(result.x)
    ok=bool(result.success and np.isfinite(result.fun) and result.fun<1e90)
    return ForwardFitResult(*map(float,values),float(result.fun),ok,int(result.nfev),str(result.message)+'; success is optimizer convergence, not independent mechanism validation')
