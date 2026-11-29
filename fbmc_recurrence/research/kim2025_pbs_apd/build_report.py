from pathlib import Path
import csv
import json
import os

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.font_manager import fontManager
import numpy as np


OUT = Path(__file__).resolve().parent
run = json.loads((OUT/'model_runs.json').read_text(encoding='utf-8'))
cfg = json.loads((OUT/'simulation_inputs.json').read_text(encoding='utf-8'))
with (OUT/'figS6b_reported_comparison_only.csv').open(encoding='utf-8-sig') as f:
    references = list(csv.DictReader(f))
assert run['reportOnlySourceOutputsRead'] is False
rows = run['output']
e = [r for r in rows if r['carrier']=='electron']
h = [r for r in rows if r['carrier']=='hole']
v = np.array([r['reverse_bias_V'] for r in e])

for font in ('malgun','malgunbd'):
    fontManager.addfont(f'C:/Windows/Fonts/{font}.ttf')
ink, muted, blue, red, green = '#172637', '#455a6d', '#135d98', '#ad4c1d', '#2b7565'
plt.rcParams.update({'font.family':['Malgun Gothic','DejaVu Sans'], 'pdf.fonttype':42,
                     'mathtext.fontset':'dejavusans','text.color':ink, 'axes.labelcolor':ink,
                     'axes.edgecolor':'#b8c4ce','xtick.color':muted,'ytick.color':muted, 'font.size':10,
                     'axes.unicode_minus':False})


def val(data, key):
    return np.asarray([np.nan if r[key] is None else r[key] for r in data])


def page(n, tag, title, subtitle):
    fig = plt.figure(figsize=(8.27,11.69), facecolor='white')
    fig.text(.075,.957,tag, size=10, weight='bold', color=blue)
    fig.text(.075,.911,title,size=25,weight='bold')
    fig.text(.075,.873,subtitle,size=11,color=muted)
    fig.add_artist(plt.Line2D([.075,.925],[.848,.848],transform=fig.transFigure,color='#cad6de',lw=1))
    fig.text(.075,.042,'KIM ET AL. 2025   /   PbS CQD APD',size=8,color=muted)
    fig.text(.925,.042,f'{n} / 6',size=8,color=muted,ha='right')
    return fig


def text(fig, y, value, size=11, x=.075, color=ink, bold=False):
    return fig.text(x,y,value,size=size,va='top',linespacing=1.52,color=color,weight='bold' if bold else 'normal')


def block(fig, y, title, content):
    text(fig,y,title,12,color=blue,bold=True)
    text(fig,y-.034,content)


def axis(fig, x, y, w, height, ylabel, xlabel='역바이어스 크기 |V| (V)'):
    ax=fig.add_axes([x,y,w,height]); ax.set(xlabel=xlabel,ylabel=ylabel)
    ax.spines[['top','right']].set_visible(False)
    ax.grid(axis='y',alpha=.4,color='#c0ccd5'); ax.set_axisbelow(True)
    return ax


def table(fig, bounds, headers, data, widths=None):
    ax=fig.add_axes(bounds); ax.set_axis_off()
    t=ax.table(cellText=data,colLabels=headers,cellLoc='center',colLoc='center',bbox=[0,0,1,1],colWidths=widths)
    t.auto_set_font_size(False); t.set_fontsize(9.3)
    for (i,j),cell in t.get_celld().items():
        cell.set_edgecolor('#dde5eb'); cell.set_linewidth(.75)
        cell.set_facecolor('#eaf2f7' if i==0 else ('white' if i%2 else '#f6f8fa'))
        if i==0: cell.get_text().set_weight('bold')
    return ax


def paper(fig, y, label, url):
    text(fig,y,label,9,color=blue).set_url(url)


def fmt(value, places=2):
    return f'{value:.{places}f}' if value is not None else '보류'


def finish(pdf, fig):
    pdf.savefig(fig)
    if preview := os.environ.get('KIM2025_PREVIEW_DIR'):
        fig.savefig(Path(preview)/f'kim2025_report_page{pdf.get_pagecount()}.png', dpi=110)
    plt.close(fig)


root=OUT/'Kim2025_PbS_APD_report.pdf'
with PdfPages(root, metadata={'Title':'Kim et al. 2025 PbS CQD APD | J–V 기반 재귀·몬테카를로 모델','Author':'PbS CQD APD 연구 분석'}) as pdf:
    fig=page(1,'요약','PbS CQD APD 시뮬레이션','보충그림 6a의 940 nm 광·암 J–V에서 유효 계수를 역산한 결과')
    text(fig,.812,'논문에서 이미 계산한 α·β·k·M·F는 모델 입력으로 사용하지 않았다.',13,bold=True)
    text(fig,.770,'광·암 J–V 판독 → 일차전류 가정 → 유효 α·β·k → 재귀·몬테카를로 M 및 F',11.4,color=blue)
    r25e,r25h=e[-1],h[-1]
    table(fig,[.075,.560,.85,.155],['−25 V','유효 α (cm⁻¹)','유효 β (cm⁻¹)','k = β/α','M 재귀','M MC','F 재귀','F MC'],
          [[label,f'{r["alpha_per_m"]/100:,.0f}',f'{r["beta_per_m"]/100:,.0f}',fmt(r['k'],4),
            fmt(r['M_rec']),fmt(r['M_mc']),fmt(r['F_rec']),fmt(r['F_mc'])] for label,r in [('전자 주입',r25e),('정공 주입',r25h)]],
          [.17,.15,.15,.125,.105,.105,.105,.09])
    block(fig,.518,'논문과 비교',f"저자가 보고한 −25 V 선택 주입의 증배는 전자 약 39배, 정공 약 3배다.\n"
          f"이 계산에서 전자는 {fmt(r25e['M_rec'],1)}배, 정공은 {fmt(r25h['M_rec'],2)}배다. 전자 쪽 차이가 크며,\n"
          f"4–7 V 전자 암전류를 0으로 두면 전자 M은 {fmt(r25e['M_alt_zero_e_dark'],1)}배로 바뀐다.")
    block(fig,.376,'발표에서 주장할 수 있는 범위','선택 주입 조건하에서 전자 쪽 유효 이온화 계수가 더 크다는 경향을 확인했다.\n'
          'F는 모델이 예측한 증배 변동이다. 원문과 절대값을 검증하려면 장치별\n'
          '정확한 무증배 광전류, 증배층 전계, 조건이 맞는 광·암 PSD가 필요하다.')
    block(fig,.238,'파일과 적용 대상','앱 3번 또는 4번에서 Kim2025_app_input.json을 열고 계산 실행을 누른다.\n'
          'PDF의 MC는 같은 앱 코어를 조건당 50,000회 이상 별도로 실행해 얻었다.\n'
          '논문의 585 nm급 PbS CQD 소자를 대상으로 하며, 800 nm FPA-S 값은 섞지 않았다.')
    paper(fig,.106,'Kim et al., Nature Nanotechnology 20, 237–245 (2025)  ·  DOI 10.1038/s41565-024-01831-x',
          'https://doi.org/10.1038/s41565-024-01831-x')
    finish(pdf,fig)

    fig=page(2,'출처와 입력','원문 J–V를 입력으로 바꾸는 과정','보충그림 6a, 보충 PDF 14쪽 · 본문과 보충자료의 그림 번호를 구분')
    table(fig,[.075,.634,.85,.179],['항목','사용한 값','출처 또는 근거'],[
          ['두께 W','585 nm','보충그림 1·표 3. Fig. 6 선택 소자 양쪽에 공통 가정'],
          ['파장','940 nm','보충그림 6a. 광량 절대값은 계산에서 사용하지 않음'],
          ['전계 E','|V| / W','단자 전압 전부가 활성층에 걸리는 1D 균일 전계 가정'],
          ['일차전류 J₀','4, 5, 6, 7 V의 중앙값','각 소자 광·암 곡선을 뺀 뒤 같은 기준 구간 사용'],
          ['경계 주입','전자와 정공 각각','OA 처리 차단층에 의한 선택 주입을 이상화']], [.22,.265,.515])
    ax=axis(fig,.135,.308,.745,.272,'전류밀도 크기 (mA/cm²)')
    for carrier,color in [('electron',blue),('hole',red)]:
        data=[r for r in cfg['current_rows'] if r['carrier']==carrier]; bias=[r['reverse_bias_V'] for r in data]
        c='전자' if carrier=='electron' else '정공'
        ax.plot(bias,[r['abs_light_mA_cm2'] for r in data],c=color,marker='.',label=c+' 광조사')
        ax.plot(bias,[r['abs_dark_mA_cm2'] for r in data],c=color,ls='--',label=c+' 암상태')
    ax.axvspan(4,7,color='#d9e8ec',alpha=.75); ax.legend(ncol=2,frameon=False,loc='upper left',fontsize=9)
    refs=run['baseline_mA_cm2']
    block(fig,.238,'판독 오차가 분모에 크게 작용',f"Jph = |Jlight| − |Jdark|. 중앙 기준 J₀는 전자 {refs['electron']:.3f}, 정공 {refs['hole']:.3f} mA/cm²다.\n"
          '원 PDF에 포함된 1,579×646 px 이미지에서 실선과 암전류 대시를 분리했다.\n'
          '전자는 약 9.2 V 아래에서 대시가 가려져 첫 네 대시의 선형 외삽으로 보완했다.\n'
          '전압 끝점은 플롯 테두리 바로 안쪽을 읽었다. 세로 1 px는 약 0.034 mA/cm²다.')
    finish(pdf,fig)

    fig=page(3,'이온화 계수','α·β·k를 얻는 과정','국소 모델의 유효 계수 · 충돌 이온화 확률을 단위 경로 길이로 표현')
    text(fig,.816,r'$M_e^*=J_{\mathrm{ph},e}(V)/J_{0,e},\quad M_h^*=J_{\mathrm{ph},h}(V)/J_{0,h},\quad D=W^{-1}\ln(M_e^*/M_h^*)$',14)
    text(fig,.751,r'$\alpha=D\frac{M_e^*-1}{M_e^*-M_h^*},\qquad \beta=D\frac{M_h^*-1}{M_e^*-M_h^*},\qquad k=\beta/\alpha$',15)
    text(fig,.676,'전자·정공이 같은 증배층과 전계를 가진다고 가정한다. 출발 전류는 전압에\n'
         '무관하다고 두므로 전하 수집이나 접촉 주입 변화도 유효 계수에 섞일 수 있다.')
    text(fig,.621,f"-25 V 대입  |  $E=4.27\\times10^7$ V/m,  "
         f"$M_e^*={r25e['M_raw_JV_proxy']:.2f}$,  $M_h^*={r25h['M_raw_JV_proxy']:.2f}$",10.4,color=blue)
    cal=np.isin(v,run['calibrationVoltages'])
    ax=axis(fig,.135,.385,.745,.205,'이온화 계수 (cm⁻¹)',''); ax.set_yscale('log')
    for key,label,color in [('alpha_per_m',r'$\alpha$',blue),('beta_per_m',r'$\beta$',red)]:
        y=val(e,key)/100; ax.plot(v,y,c=color,label=label); ax.scatter(v[cal],y[cal],c=color,s=20,zorder=3)
    ax.set(ylim=(880,72000),yticks=[1000,2000,5000,10000,20000,50000],
           yticklabels=['1,000','2,000','5,000','10,000','20,000','50,000'])
    ax.legend(frameon=False,loc='center right');ax.tick_params(labelbottom=False)
    ax=axis(fig,.135,.201,.745,.150,r'$k=\beta/\alpha$')
    y=val(e,'k');ax.plot(v,y,c=green);ax.scatter(v[cal],y[cal],c=green,s=20,zorder=3)
    ax.set_xticks([12,14,16,18,20,22,24,25])
    text(fig,.133,'점은 계수를 역산한 12·14·16·18·20·22·24·25 V다. 중간 홀수 전압은\n'
         'α와 β를 각각 선형 보간했다. 원문 표 1의 값은 6쪽에서만 비교한다.',10.5)
    finish(pdf,fig)

    fig=page(4,'증배','전압에 따른 M','같은 유효 α·β로 격자 재귀와 무작위 경로 MC를 각각 실행')
    for ypos,data,carrier,title,color in [( .526,e,'electron','전자 경계 주입',blue),(.237,h,'hole','정공 경계 주입',red)]:
        ax=axis(fig,.137,ypos,.735,.215,'증배 M','' if carrier=='electron' else '역바이어스 크기 |V| (V)')
        ax.set_title(title,loc='left',color=color,weight='bold',fontsize=11)
        ax.plot(v,val(data,'M_rec'),'-',c=color,label='재귀')
        ax.errorbar(v,val(data,'M_mc'),yerr=val(data,'M_mc_se'),fmt='o',mfc='white',c=color,ms=4,capsize=2,label='MC ±1 표준오차')
        ax.scatter(v[~cal],val(data,'M_raw_JV_proxy')[~cal],marker='s',facecolors='none',edgecolors=green,s=24,label='6a 홀드아웃 J–V')
        reported=[r for r in references if r['carrier']==carrier and float(r['reverse_bias_V'])>=12]
        ax.plot([float(r['reverse_bias_V']) for r in reported],[float(r['reported_M_digitized']) for r in reported],
                c='#555e66',ls='--',label='원문 6b · 결과 비교')
        ax.legend(frameon=False,fontsize=8,loc='upper left')
        ax.set_xticks([12,14,16,18,20,22,24,25])
    me_holdout, mh_holdout = [np.mean([abs(r['M_rec']/r['M_raw_JV_proxy']-1) for r in data if r['role']=='held_out_raw_JV']) for data in (e,h)]
    text(fig,.166,'홀드아웃은 계수 역산에 사용하지 않은 13·15·17·19·21·23 V의 J–V이다.\n'
         f'홀드아웃 평균 절대 상대 오차는 전자 {me_holdout:.1%}, 정공 {mh_holdout:.1%}다. 같은 그림의 J₀를 공유한다.\n'
         '원문 6b는 동일 실험 계열의 저자 처리값이므로 독립 소자 검증으로 볼 수 없다.\n'
         '논문 본문 Fig. 4의 PropaneDT 최대 M≈85는 별도 소자의 성능 비교값이다.',10.5)
    finish(pdf,fig)

    fig=page(5,'초과잡음','F–V와 F–M','F는 같은 평균 증배에서도 사건별 증배가 얼마나 퍼지는지 나타낸다')
    text(fig,.813,r'$F=\frac{\mathbb{E}[m^2]}{\mathbb{E}[m]^2}=1+\frac{\mathrm{Var}(m)}{M^2},\quad m=1+N_{\mathrm{II}}$',15)
    desc=[(.495,'역바이어스 크기 |V| (V)',False),(.208,'평균 증배 M',True)]
    for y,xlabel,vs_m in desc:
        ax=axis(fig,.139,y,.728,.218,r'초과잡음 $F$',xlabel)
        ax.set_yscale('log'); ax.set_ylim(1,120);ax.set_yticks([1,2,5,10,20,50,100], labels=['1','2','5','10','20','50','100'])
        if vs_m:
            ax.set_xscale('log');ax.set_xlim(1,110);ax.set_xticks([1,2,5,10,20,50,100], labels=['1','2','5','10','20','50','100'])
        else:
            ax.set_xticks([12,14,16,18,20,22,24,25])
        for data,color,label in [(e,blue,'전자'),(h,red,'정공')]:
            x=val(data,'M_rec') if vs_m else v
            ax.plot(x,val(data,'F_rec'),c=color,label=label+' 재귀')
            ax.errorbar(val(data,'M_mc') if vs_m else v,val(data,'F_mc'),yerr=val(data,'F_mc_se'),
                        fmt='o',mfc='white',c=color,ms=3.5,capsize=2,label=label+' MC')
        ax.legend(frameon=False,ncol=2,fontsize=8,loc='upper right' if vs_m else 'upper left')
    text(fig,.138,'전계에 따라 k가 바뀌므로 아래 그림은 단일 고정 k 곡선이 아니다.\n'
         '보충그림 18은 암잡음 스펙트럼과 RMS를 보고한다. 동일 조건의 광·암 PSD 및\n'
         '독립 일차전류가 없어 실측 F를 산출하거나 모형 F와 직접 비교할 수 없다.',10.5)
    finish(pdf,fig)

    fig=page(6,'검산과 해석','모델 결과를 해석하는 기준','원문 보고값은 수치 비교에만 사용 · 국소 균일 모델 안에서 재현성 확인')
    block(fig,.818,'재귀와 MC의 계산','전자 첫 이온화가 두 전자와 한 정공을 만들면 후손 평균은 2z+y이다. 정공이면 z+2y다.\n'
          '전자·정공 각각 생존확률 S와 첫 이온화 커널 K를 이용해 격자에서 평균을 푼다.')
    text(fig,.733,r'$z=S_e+K_e(2z+y),\quad y=S_h+K_h(z+2y),\quad M_e=[z(0)+1]/2,\quad M_h=[y(W)+1]/2$',11.5)
    text(fig,.688,'F 재귀는 분기 후 자손의 제곱 및 교차항까지 계산한다. MC는 각 사건 간 길이를\n'
         '지수분포에서 뽑고 m=1+이온화 횟수의 1·2차 표본 모멘트를 누적한다.',10.4)
    text(fig,.639,r'$q_e=S_e+K_e(2q_e+q_h+2z^2+4zy),\quad q_h=S_h+K_h(q_e+2q_h+2y^2+4zy)$',10.8)
    table(fig,[.075,.485,.85,.128],['비교 항목','이 계산','저자 보고값'],[
          ['전자·정공 이온화 계수 (cm⁻¹)',f"{r25e['alpha_per_m']/100:,.0f} / {r25e['beta_per_m']/100:,.0f} (−25 V)",'6.23×10⁶ / 2.71×10⁵ (보충표 1)'],
          ['k = β/α',fmt(r25e['k'],4),'0.0435 (표의 두 수치로 계산)'],
          ['전자·정공 선택 M',f"{fmt(r25e['M_rec'],1)} / {fmt(r25h['M_rec'],2)} (−25 V)",'약 39 / 약 3 (보충그림 6b)']], [.36,.29,.35])
    text(fig,.459,'표 1의 수치는 저자가 선택 증배에서 유도한 ATLAS 입력이다. 같은 −25 V의\n'
         '국소 계수라는 근거가 없어 물성 절대값의 일치 판정에 사용하지 않았다.',10.5)
    m_error=max(abs(r['M_rec']/r['M_local_check']-1) for r in rows)
    f_error=max(abs(r['F_rec']/r['F_local_check']-1) for r in rows)
    n_censored=sum(r['mc_truncated'] for r in rows)
    text(fig,.37,f"MC 50,000회(20×2,500), 정공 −24·−25 V는 200,000회. 총 중단 {n_censored:,}회.\n"
         f'재귀는 101→201 격자로 검사했다. 국소 해석해 대비 최대 오차는 M {m_error:.2%}, F {f_error:.2%}다.\n'
         f'표준오차에는 J–V 판독과 모델 가정이 포함되지 않는다.',10.5)
    text(fig,.275,r'$F_e=2-M_e^{-1}+(M_h-1)(M_e-1)/M_e\quad$ (정공은 e와 h 교환)',11)
    text(fig,.226,'국소 모형이므로 0 eV 입력은 dead space를 끄는 코드 설정이다. 보충표 3의\n'
         '결함 반응 문턱(PropaneDT 0.224 eV)은 공개 자료만으로 두 캐리어의 비국소\n'
         '문턱으로 대응시킬 수 없다. 접촉·트랩·터널링·도약 손실은 따로 풀지 않았다.',10.5)
    text(fig,.153,'앱 기본 설정에서는 고전압의 직접해 검산 경고가 생긴다. PDF는 같은 코어의 반복 허용오차를\n'
         '10⁻¹²로 낮춘 결과이며, 기본 설정의 M과 F는 PDF 값과 상대 2×10⁻⁹ 이내로 일치했다.',8.6,color=muted)
    paper(fig,.120,'McIntyre (1966), Multiplication noise in uniform avalanche diodes  ·  DOI 10.1109/T-ED.1966.15651',
          'https://doi.org/10.1109/T-ED.1966.15651')
    finish(pdf,fig)

print(root)
