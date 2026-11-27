import {fieldLabel,formatValue} from './study-display.mjs';

const provenance={
 measured:'직접 측정한 원자료입니다. 광·암 전류에서 계산한 비의 모델 가정은 산출 근거를 따로 확인하세요.',
 figure_digitized:'논문 또는 PPT 그래프의 좌표를 판독한 값입니다. 원자료와 판독 오차가 다를 수 있습니다.',
 inferred:'측정 또는 입력한 값에서 수식으로 역산하거나 적합한 값입니다.',
 assumed:'시나리오에서 선택하거나 교육용 예제에 지정한 가정값입니다.',
 provided:'입력 파일 또는 사용자가 제공한 값입니다. 출처를 확인하세요.',
 user_entered:'사용자가 대화에서 값과 단위를 직접 지정한 입력입니다.',
 literature:'참고 문헌이 보고한 값입니다. 재료·온도·전계 범위를 확인하세요.',
 literature_equation:'문헌에 제시된 수식으로 그린 참조선입니다.',
 forward_recovery:'정방향 계산으로 만든 값으로 역산을 검산한 예제입니다.',
 mixed:'출처 또는 가정이 둘 이상 섞인 값입니다. 원본 열과 계산 조건을 확인하세요.'
};
const status={
 converged:'현재 계산에서 반복 또는 격자 안정성 기준을 충족했습니다.',
 grid_not_converged:'공간 격자를 세분했을 때 결과 변화가 설정한 허용치를 넘었습니다.',
 grid_check_incomplete:'세분화 계산을 끝내지 못했거나 격자 한도에 도달했습니다.',
 computed_grid_unchecked:'수치가 계산됐습니다. 추가 격자 비교 여부는 진단표를 확인하세요.',
 completed_mc_grid_unchecked:'MC 시행을 마쳤습니다. 표준오차는 표본 오차이며 격자 오차와 구별됩니다.',
 truncated_statistics_withheld:'사건·입자 한도에 걸린 시행이 있어 전체 평균과 분포의 통계를 보류했습니다.',
 missing_or_invalid_input:'이 행의 이유 열에 필요한 입력 또는 범위 오류가 표시됩니다.',
 missing_primary:'일차 광전류 입력이 필요합니다. 가정 기준비를 쓸 경우 별도로 선택하세요.',
 missing_nonzero_primary:'증배 분모에는 같은 조건의 0이 아닌 일차 광전류가 필요합니다.',
 missing_light_dark:'같은 조건의 광·암전류 또는 이미 차감한 순광전류를 입력하세요.',
 missing_eqe_or_reference:'같은 시료·파장·측정 조건의 EQE와 기준 전압 EQE가 필요합니다.',
 missing_noise_band:'잡음 스펙트럼에서 평균에 사용할 주파수 하한과 상한을 입력하세요.',
 missing_light_dark_band_points:'각 반복의 광·암 스펙트럼이 설정한 평균 대역을 덮어야 합니다.',
 nonpositive_delta_PSD:'광 PSD에서 암 PSD를 뺀 뒤의 대역 평균이 양수가 아니어서 F를 구할 수 없습니다.',
 measured_F_below_unity:'단순 증배 통계의 하한 F=1 아래입니다. PSD 배경, 대역, 일차 전류와 증배 정규화를 확인하세요.',
 missing_matching_measured_current_or_gain:'같은 측정 ID에서 암전류를 차감한 전류 [A]와 확인된 일차 전류, 또는 밀도 입력의 면적을 확인하세요.',
 indistinguishable_from_unity:'전자·정공 증배가 입력 오차 또는 수치 허용치 내에서 1 부근에 있어 k를 보류합니다.',
 alpha_zero:'전자 이온화 계수가 0이므로 β/α를 계산할 수 없습니다.',
 amplitude_fit_at_bound:'적합값이 A 탐색 범위 끝에 도달했습니다. 입력과 적합 범위를 검토하세요.',
 fbmc_input_required:'풀밴드 MC에는 Eₙ(k), 산란·충격이온화 전이율, 자손 상태, 소자 전계와 주입 조건이 필요합니다.'
};
const currentKind={
 light:'빛을 비추었을 때 장비가 읽은 전류입니다.',
 dark:'같은 바이어스에서 빛을 끈 상태의 전류입니다.',
 net:'광조사 값에서 암전류를 뺀 순광전류입니다. 이미 차감된 표에 사용합니다.',
 primary:'증배가 없을 때 같은 전압·광조건에서 수집되는 일차 광전류입니다.'
};
const fields={
 sample_id:'시료를 구분하는 ID입니다. 전극·수송층·두께가 다른 시료에는 별도 ID를 사용하고 관련 표에서 같은 철자를 쓰세요.',
 hole_sample_id:'전자 주입 시료와 같은 증배층·전계 조건으로 짝지은 정공 경계 주입 시료입니다.',
 material_id:'계수식·계수 표·율 표를 시료에 연결하는 재료 ID입니다. 파일마다 같은 재료에는 같은 값을 사용하세요.',
 measurement_id:'측정값과 광·암 잡음, 주파수 응답을 묶는 고유 ID입니다. 광파워·온도·바이어스가 바뀌면 새 ID를 사용하세요.',
 thickness_nm:'전하가 증배되는 활성층 폭 W [nm]입니다. 전극이나 전체 소자의 두께와 구별하세요.',
 area_cm2:'전류밀도에 곱해 전류 [A]로 환산할 때 사용하는 해당 소자의 유효 면적 [cm²]입니다.',
 structure:'증배층과 ETL·HTL·전극 등 층 구조를 기록합니다.',
 ligand:'예를 들어 FPA-S 또는 OLA처럼 해당 시료에 사용한 표면 리간드입니다.',
 blend_order:'혼합비에 쓰인 재료들의 순서입니다.',
 blend_ratio:'지정한 재료 순서에 따른 혼합비입니다. 질량비 등 비의 기준을 출처와 함께 기록하세요.',
 illumination_side:'빛이 입사하는 면입니다. 깊이별 생성분포를 비교할 때 필요합니다.',
 injection_type:'경계 전자 주입, 경계 정공 주입 또는 내부에서 생성되는 전자·정공 쌍을 선택합니다.',
 carrier:'전자(electron) 또는 정공(hole)입니다. 두 종류는 별도의 계수와 문턱을 가질 수 있습니다.',
 bias_V:'측정 또는 계산의 단자 바이어스 [V]입니다. 역바이어스의 음수 부호를 원본 그대로 유지합니다.',
 reverse_bias_V:'그래프에 표시한 역바이어스의 크기 |V| [V]입니다. 부호 있는 원본은 바이어스 열에서 확인하세요.',
 reference_V:'일차 응답 가정 또는 상대비 계산에 사용하는 기준 바이어스 [V]입니다.',
 reference_lower_V:'기준 전압의 순광전류를 보간할 때 사용한 아래쪽 실측 전압 [V]입니다.',
 reference_upper_V:'기준 전압의 순광전류를 보간할 때 사용한 위쪽 실측 전압 [V]입니다.',
 reference_source:'기준 순광전류를 계산하는 데 사용한 원본 행 또는 보간에 사용한 두 행입니다.',
 reference_net_current:'해당 시료의 기준 전압 순광전류 또는 순광전류밀도입니다. 같은 단위의 순광전류와 나눕니다.',
 wavelength_nm:'조사광 파장 [nm]입니다. 운반자 운동에너지와 구별합니다.',
 temperature_K:'측정하거나 계수에 적용한 절대온도 [K]입니다.',
 optical_power_W:'측정 조건의 입사 광파워 [W]입니다. 광·암 PSD와 일차 전류를 같은 조건으로 짝짓는 데 사용합니다.',
 active_layer_voltage_V:'활성층 양단 전위차 [V]입니다. 균일장에서는 크기를 활성층 폭으로 나눕니다.',
 field_drop_V:'모델 전계를 활성층 깊이에 걸쳐 적분한 전위차 [V]입니다.',
 field_V_per_m:'활성층 전계의 크기 E [V/m]입니다. 균일장에서 E=|Vactive|/W이고 깊이별 전계는 입력점을 보간합니다.',
 inverse_field_1e7_cm_V:'1/E를 10⁻⁷ cm/V 단위로 표시합니다. E가 커질수록 이 축의 값은 작아집니다.',
 field_model:'전계의 출처입니다. 깊이별 표, 지정 활성층 전압 또는 단자 전압 전체 적용 가정 중 하나를 씁니다.',
 generation_model:'깊이별 상대 생성분포를 입력하거나 균일 생성 가정을 선택합니다.',
 relative_free_pair_generation:'해당 깊이에서 자유 전하쌍이 생성될 상대 가중치입니다. 전체 가중치로 정규화해 깊이 평균을 냅니다.',
 x_nm:'증배층 내부의 좌표 [nm]입니다. x=0부터 W까지이며, 이 앱에서 전자는 x가 증가하는 방향으로 이동합니다.',
 first_start_nm:'첫 이온화 분포에 사용하는 캐리어 출발 깊이 [nm]입니다. 빈 값은 활성층 중앙입니다.',
 distance_nm:'출발점부터 캐리어가 이동한 거리 [nm]입니다. 절대 깊이 x와 구별합니다.',
 plot_distance_nm:'그래프 이동 거리 [nm]입니다. 논문 부호를 선택하면 전자는 음수, 정공은 양수입니다.',
 plot_distance_um:'그래프 이동 거리 [µm]입니다. 1 µm는 1,000 nm입니다.',
 dead_space_nm:'충격이온화 문턱을 넘기 전까지의 이동 거리입니다. 균일장에서 d=Eth/E이며 국소 계수 모드에서는 0입니다.',
 threshold_eV:'충격이온화를 허용하는 문턱 에너지 [eV]입니다. 광자의 에너지와 구별됩니다.',
 energy_eV:'전도대 또는 가전자대 가장자리 등 입력한 기준에서 잰 운반자 운동에너지 [eV]입니다.',
 energy_reference:'운동에너지의 0 eV 기준입니다. 예를 들어 전자율은 전도대 최저점 기준으로 입력할 수 있습니다.',
 rate_s_inv:'운반자의 시간당 충격이온화율 WII [s⁻¹]입니다. 거리당 이온화 계수로 자동 환산하지 않습니다.',
 W0_s_inv:'운동에너지 기반 이온화율 식의 크기 계수 [s⁻¹]입니다. 별도로 측정·문헌 확인한 값이 없으면 명시적인 가정입니다.',
 energy_min_eV:'이온화율 식 또는 표에 적용할 에너지의 하한 [eV]입니다.',
 energy_max_eV:'이온화율 식 또는 표에 적용할 에너지의 상한 [eV]입니다.',
 exponent:'계수식에서는 전계 지수 m, 이온화율 식에서는 에너지 지수 p입니다. 둘 다 무차원입니다.',
 coefficient_definition:'local은 문턱 거리 0, enabled는 문턱에 도달한 뒤의 값, bulk는 벌크의 유효 거리당 값입니다. 정의가 같은 계수만 비교하세요.',
 A_per_m:'전계 계수식 a(E)=A exp[−(Ecrit/E)^m]의 크기 계수 [m⁻¹]입니다.',
 initial_A_per_m:'비국소 적합 또는 복원 검산에서 A 탐색을 시작한 값 [m⁻¹]입니다.',
 forward_A_per_m:'A 복원 검산에서 정방향 증배를 만드는 데 넣은 원래 A [m⁻¹]입니다.',
 Ecrit_V_per_m:'전계 계수식의 특성 전계 [V/m]입니다. 이온화 문턱 에너지나 소자 항복 전압과 구별합니다.',
 coefficient_per_m:'전자 또는 정공의 거리당 이온화 계수 [m⁻¹]입니다. 계수 정의와 출처, 적용 전계를 함께 확인하세요.',
 alpha_per_m:'전자 거리당 충격이온화 계수 α [m⁻¹]입니다. 값을 비교할 때 국소·문턱 이후·벌크 정의를 확인하세요.',
 beta_per_m:'정공 거리당 충격이온화 계수 β [m⁻¹]입니다. 값을 비교할 때 국소·문턱 이후·벌크 정의를 확인하세요.',
 alpha_per_cm:'전자 거리당 충격이온화 계수 α [cm⁻¹]입니다. m⁻¹ 값의 1/100입니다.',
 beta_per_cm:'정공 거리당 충격이온화 계수 β [cm⁻¹]입니다. m⁻¹ 값의 1/100입니다.',
 coefficient_per_cm:'같은 계수를 cm⁻¹로 표시합니다. m⁻¹의 값에서 100으로 나눕니다.',
 alpha_equivalent_bulk_per_m:'균일장의 문턱 이후 전자 계수로부터 1/(d+1/αenabled)로 환산한 등가 벌크 값입니다.',
 beta_equivalent_bulk_per_m:'균일장의 문턱 이후 정공 계수로부터 1/(d+1/βenabled)로 환산한 등가 벌크 값입니다.',
 k:'정공/전자 이온화 계수비 β/α입니다. 같은 정의의 계수와 α>0인 조건에서만 계산하며 Mₑ/Mₕ와 구별합니다.',
 k_noise:'순수 전자 주입의 실측 F와 M을 국소 잡음식에 대입해 구한 유효 k입니다.',
 k_coefficients:'같은 조건에 연결된 국소 계수 β/α입니다.',
 k_difference:'잡음으로 얻은 유효 k에서 계수의 비 β/α를 뺀 차이입니다.',
 eqe_percent:'입사 광자당 수집 전자 수의 비를 백분율로 표시합니다. 예를 들어 590%는 590으로 입력합니다.',
 reference_eqe_percent:'같은 시료·광조건의 기준 바이어스에서 측정한 EQE [%]입니다.',
 eqe_ratio:'EQE(V)/EQE(Vref)입니다. 이 비를 증배로 해석하려면 일차 광응답이 일정해야 합니다.',
 sim_ratio:'현재 바이어스의 모델 증배를 같은 모델의 기준 전압 증배로 나눈 값입니다.',
 selection_gain:'별도로 확보한 전자 또는 정공 경계 주입 증배를 넣습니다. 무차원이고 1 이상이어야 합니다.',
 selection_basis:'일차 광전류, 직접 제공 증배, 기준 순광전류 가정 중 선택 주입 증배를 계산한 근거입니다.',
 M_selection:'선택 주입 증배입니다. 측정 일차 전류, 직접 입력 또는 활성화한 기준 순광전류 가정에서 얻습니다.',
 Mexp:'암전류를 차감한 실측 순광전류를 같은 바이어스의 일차 광전류로 나눈 증배입니다.',
 Msim:'모델의 평균 증배입니다. MC는 시행 평균을, 재귀는 기대값과 생성분포를 사용합니다.',
 M:'한 일차 캐리어 또는 한 일차 전하쌍 기준의 평균 수집 증배입니다.',
 Me:'전자 경계 주입에서 얻은 증배 Mₑ입니다.',
 Mh:'정공 경계 주입에서 얻은 증배 Mₕ입니다.',
 Mpair:'같은 깊이에서 생성된 전자·정공 쌍의 기대 증배로 (z+y)/2입니다.',
 M_device:'깊이별 쌍 증배를 생성분포로 가중 평균한 소자 증배입니다.',
 M_MC_same_case:'재귀와 같은 계수·전계·주입·생성분포 조건의 RPL-MC 평균입니다.',
 M_reference:'논문 그래프에서 판독한 전압별 증배 참조값입니다.',
 uniform_local_M:'균일 전계·국소 계수·균일 광생성 조건의 해석해입니다. 항복점에서는 유한한 정상 증배를 표시하지 않습니다.',
 gain:'한 MC 시행의 수집 증배입니다. 완전 수집 조건에서는 1+충격이온화 횟수입니다.',
 count:'이 증배값 또는 구간에 해당하는 MC 시행 횟수입니다.',
 probability:'해당 증배값의 시행 횟수를 전체 시행 수로 나눈 확률입니다.',
 MC_SE:'MC 평균의 표준오차입니다. 통계 오차, 공간 격자 오차와 모델 가정은 서로 구별됩니다.',
 F:'초과잡음 계수 F입니다. 같은 평균 증배에서 값이 작을수록 증배의 통계적 변동이 작습니다.',
 Fsim:'증배 모델에서 F=⟨m²⟩/⟨m⟩²로 계산한 초과잡음 계수입니다.',
 Fexp:'광−암 PSD의 대역 평균을 2q|Iph|Mexp로 나눈 실측 초과잡음 계수입니다.',
 Fexp_SE:'반복 측정마다 얻은 값을 바탕으로 구한 실측 F의 표준오차입니다.',
 second_moment:'각 시행의 증배를 제곱한 뒤 평균한 값 ⟨m²⟩입니다. 평균 증배의 제곱과 구별합니다.',
 pdf_per_m:'첫 이온화 확률밀도 h [m⁻¹]입니다. 거리 구간에 걸쳐 적분하면 그 구간의 확률입니다.',
 pdf_per_um:'첫 이온화 확률밀도 [µm⁻¹]입니다. m⁻¹ 표시값을 10⁶으로 나눕니다.',
 cdf:'이 거리까지 첫 이온화가 발생했을 누적 확률로 1−S입니다.',
 survival:'현재 거리까지 이온화 없이 남았을 확률 S입니다.',
 exit_survival:'캐리어가 첫 이온화 없이 전극에 도달할 확률입니다.',
 event_probability:'전극에 도달하기 전에 적어도 한 번 이온화할 확률입니다.',
 event_mass:'이 거리 구간에 처음 이온화할 확률입니다. 밀도와 달리 무차원입니다.',
 probability_sum:'전극 전 이온화 확률과 이온화 없는 탈출 확률을 합한 값입니다. 수치 오차 내에서 1입니다.',
 first_II_e:'선택한 출발 조건에서 전자가 전극 전에 이온화할 확률입니다.',
 first_II_h:'선택한 출발 조건에서 정공이 전극 전에 이온화할 확률입니다.',
 first_exit_e:'전자가 이온화 없이 전극까지 도달할 확률입니다.',
 first_exit_h:'정공이 이온화 없이 전극까지 도달할 확률입니다.',
 z:'해당 깊이에서 전자로 시작했을 때 수집되는 자손 전하 수의 기댓값입니다.',
 y:'해당 깊이에서 정공으로 시작했을 때 수집되는 자손 전하 수의 기댓값입니다.',
 step:'재귀의 반복 번호입니다. 물리적 경과 시간과 구별됩니다.',
 grid_points:'활성층을 나눈 공간 격자점 수입니다.',
 iteration_residual:'현재 결과를 재귀 방정식에 대입했을 때 남는 수치 잔차입니다.',
 relativeGridChange:'격자를 세분하기 전후 결과의 최대 상대 변화입니다.',
 normalization_error:'사건 확률과 탈출 확률의 합이 1에서 벗어난 수치 오차입니다.',
 mc_completed_trials:'계산 한도에 걸리지 않고 정상 종료한 MC 시행 수입니다.',
 mc_truncated_trials:'사건 수·입자 수 한도에 걸려 종료 조건까지 추적하지 못한 MC 시행입니다.',
 frequency_Hz:'잡음 또는 응답을 측정한 주파수 [Hz]입니다.',
 light_A_sqrt_Hz:'광조사 조건의 진폭 스펙트럼 밀도 ASD [A/√Hz]입니다. PSD는 이 값을 제곱합니다.',
 dark_A_sqrt_Hz:'암조건의 진폭 스펙트럼 밀도 ASD [A/√Hz]입니다. PSD는 이 값을 제곱합니다.',
 Slight_A2_Hz:'광조사 ASD를 제곱한 전류 전력 스펙트럼 밀도 [A²/Hz]입니다.',
 Sdark_A2_Hz:'암조건 ASD를 제곱한 전류 전력 스펙트럼 밀도 [A²/Hz]입니다.',
 delta_A2_Hz:'광조사 PSD에서 암조건 PSD를 뺀 값 [A²/Hz]입니다.',
 mean_delta_A2_Hz:'선택 주파수 대역에서 광−암 PSD를 적분해 대역폭으로 나눈 값입니다.',
 shot_noise_denominator_A2_Hz:'실측 F의 분모 2q|Iph|Mexp [A²/Hz]입니다.',
 response_dB:'광응답의 정규화된 주파수 특성 [dB]입니다. 잡음 평균에 적절한 대역을 확인할 때 사용합니다.',
 repeat:'동일 측정 조건에서 반복한 독립 측정의 ID입니다.',
 n_repeats:'광·암 잡음의 대역 평균에 사용된 반복 측정 수입니다.',
 split:'calibration은 적합에 사용하고, holdout은 적합에서 제외해 독립적으로 비교합니다.',
 uncertainty:'증배 M에 대한 절대 불확실성입니다. 예를 들어 5±0.2이면 0.2를 입력합니다.',
 prediction:'사용자가 공급한 독립 대체 모델의 예측 증배입니다.',
 difference:'같은 조건에서 모델 증배에서 실측 증배를 뺀 값입니다.',
 ratio_difference:'모델의 기준 증배 대비 비에서 실측 EQE 기준비를 뺀 값입니다.',
 inverse_delta_per_m:'균일장 국소 역산에서 Δ=ln(Mₑ/Mₕ)/W [m⁻¹]입니다.',
 direction:'계수 또는 상태 데이터의 결정 방향입니다. 예를 들어 GaN 문헌의 Γ–A와 Γ–M을 구별합니다.',
 band_id:'풀밴드 자료에서 운반자 상태가 속한 밴드 번호 또는 ID입니다.',
 k_unit:'kx·ky·kz에 적용되는 결정 파수의 단위입니다. 이온화 계수비 k와 구별합니다.',
 weight:'밴드 상태 등을 에너지별 평균으로 집계할 때 주는 상대 가중치입니다.',
 source:'값이 나온 원본 파일, 셀, 그래프, 문헌 또는 가정의 근거입니다.',
 panel:'슬라이드의 패널, Excel의 원본 셀 등 입력값의 위치입니다.',
 slide:'값을 판독한 원본 PPT의 슬라이드 번호입니다.',
 provenance:'실측·원문 판독·역산·문헌·가정 등 값이 확보된 방법입니다.',
 coefficient_provenance:'전자 및 정공 계수에 사용된 자료의 출처 구분입니다.',
 status:'해당 행이 계산됐는지, 가정 범위를 벗어났거나 보류됐는지 알려줍니다.',
 reason:'빈 값이나 보류가 발생한 구체적인 입력 또는 수치 조건입니다.',
 basis:'해당 값이 원본에서 왔는지, 역산·보간·외삽으로 얻었는지 나타냅니다.',
 series:'같은 조건 또는 출처로 묶인 그래프 곡선의 이름입니다.'
};
for(const [key,meaning] of Object.entries(currentKind)){
 fields[key+'_current_A']=meaning+' 단위는 A입니다.';
 fields[key+'_J_A_cm2']=meaning+' 단위는 A/cm²입니다. A/nm² 원본을 이 단위로 바꾸려면 10¹⁴를 곱합니다.';
}
Object.assign(fields,{
 Iph_A:fields.net_current_A,light_A:fields.light_current_A,dark_A:fields.dark_current_A,primary_A:fields.primary_current_A,
 dark_J_used_A_cm2:fields.dark_J_A_cm2,M_plotted:fields.Msim,M_MC_plotted:fields.M_MC_same_case,sim_ratio_plotted:fields.sim_ratio,
 Fsim_SE:'MC에서 산출된 모델 F의 근사 표준오차입니다.',
 band_min_Hz:'광−암 PSD를 평균한 주파수 구간의 하한 [Hz]입니다.',
 band_max_Hz:'광−암 PSD를 평균한 주파수 구간의 상한 [Hz]입니다.',
 field_min_V_per_m:'해당 계수 또는 계수식이 적용되는 전계 하한 [V/m]입니다.',
 field_max_V_per_m:'해당 계수 또는 계수식이 적용되는 전계 상한 [V/m]입니다.',
 dark_source:'암전류를 실측·입력했는지, 비율로 가정했는지, 원본에서 이미 차감했는지 표시합니다.',
 basis_status:fields.status,k_status:fields.status,simulation_status:fields.status,coefficient_status:fields.status,
 comparison_status:'모델과 실측의 시료·전압·온도·광파워 등 비교 조건의 일치 여부입니다.',
 table:'이 값이 계산에 투입된 입력 표의 이름입니다.',
 assumed_primary:'설정에서 허용한 일차 전류의 기준 가정입니다.',
 assumed_field:'실제 전계 입력이 비어 있을 때 사용하는 균일장 가정입니다.',
 assumed_generation:'실제 깊이별 생성분포가 없을 때 적용하는 생성 가정입니다.',
 assumed_breakdown_V:'외삽 시나리오에 사용한 항복 전압입니다.',
 coefficient_source:'이 계산에서 최종 사용한 계수와 그 생성 경로입니다.',
 sensitivity_ratio:'전자 A와 정공 A의 효과가 데이터에서 얼마나 구분되는지 나타내는 적합 진단값입니다.',
 calibration_chi2:'적합에 사용한 증배의 잔차를 입력 불확실성으로 정규화한 제곱합입니다.',
 calibration_pairs:'목적함수에 포함한 전자·정공 증배 쌍의 수입니다.',
 bound_reached:'적합 매개변수가 설정한 탐색 범위의 경계에 도달했는지 표시합니다.',
 weighted_descendants:'첫 이온화 위치별 자손 기대값의 가중합입니다.',
 equation_residual:'해당 행의 재귀에서 좌변과 우변의 차이입니다.',
 generation_weight_integral:'깊이별 자유쌍 생성분포를 증배층 전체에서 적분한 분모입니다.',
 generation_weighted_gain_integral:'깊이별 생성분포와 쌍 증배의 곱을 적분한 분자입니다.',
 model:'대체 메커니즘이나 비교 계산 모델의 이름입니다.',
 Fpair:'해당 깊이의 쌍 생성에서 구한 초과잡음 계수입니다.',
 second_moment_pair:'한 깊이에서 출발한 전하쌍의 증배 제곱 평균입니다.',
 MC_plot_SE:fields.MC_SE,MC_same_case_SE:fields.MC_SE,
 M_reference_source:fields.source,Me_basis:fields.selection_basis,Mh_basis:fields.selection_basis,
 Me_observed:'전자 경계 주입에서 실측 또는 정방향 검산으로 입력한 목표 증배입니다.',
 Mh_observed:'정공 경계 주입에서 실측 또는 정방향 검산으로 입력한 목표 증배입니다.',
 Me_sim:'적합 후 계수를 사용해 다시 계산한 전자 경계 주입 증배입니다.',
 Mh_sim:'적합 후 계수를 사용해 다시 계산한 정공 경계 주입 증배입니다.',
 Me_residual:'적합 후 계산한 전자 증배에서 목표 전자 증배를 뺀 값입니다.',
 Mh_residual:'적합 후 계산한 정공 증배에서 목표 정공 증배를 뺀 값입니다.',
 ionization_residual:'충격이온화 모델 증배에서 같은 조건의 실측 증배를 뺀 값입니다.',
 alternative_residual:'대체 모델 증배에서 같은 조건의 실측 증배를 뺀 값입니다.',
 Mexp_status:fields.status,eqe_ratio_status:fields.status,electron_status:fields.status,hole_status:fields.status,
 electron_definition:fields.coefficient_definition,hole_definition:fields.coefficient_definition,injection_kind:fields.injection_type,
 absoluteResidual:'재귀 방정식에서 좌변과 우변 사이의 절대 수치 오차입니다.',
 residual:'현재 반복의 방정식 잔차입니다.',
 iterationResidual:'재귀 반복의 최종 방정식 잔차입니다.',
 secondMomentResidual:'증배 제곱 평균을 재귀로 구할 때의 방정식 잔차입니다.',
 iterationRelativeChange:'인접한 두 재귀 반복에서 계산값이 상대적으로 변한 크기입니다.',
 relativeChange:'직전 단계와 현재 단계 사이의 상대 변화입니다.',
 relativeTolerance:'수치 비교에서 허용하는 상대 차이의 한도입니다.',
 residualTolerance:'방정식 수치 잔차에 대해 설정된 허용 한도입니다.',
 residualOK:'재계산한 수치 잔차가 허용 한도 안에 들어왔는지 표시합니다.',
 directRelativeDifference:'같은 재귀 커널의 직접해와 반복해 사이의 최대 상대 차이입니다.',
 refinementStatus:'공간 격자 세분화 비교를 완료했는지와 허용 오차를 만족했는지 나타냅니다.',
 gridConvergenceChecked:'공간 격자를 세분해 결과를 비교했는지 표시합니다.',
 iterationStatus:'분기 기댓값을 구하는 반복 계산의 종료 상태입니다.',
 secondMomentStatus:'증배 제곱 평균을 구하는 반복 계산의 종료 상태입니다.',
 minPivot:'직접해를 구하는 선형계에서 선택된 최소 피벗 크기입니다.',
 coarseGridPoints:'격자 수렴 비교에서 세분화하기 전의 공간 격자점 수입니다.',
 gridPoints:fields.grid_points,iterations:fields.step,normalizationError:fields.normalization_error,
 alpha_min:'증배 절대 오차를 전파했을 때 얻는 전자 계수 범위의 하한입니다.',
 alpha_max:'증배 절대 오차를 전파했을 때 얻는 전자 계수 범위의 상한입니다.',
 beta_min:'증배 절대 오차를 전파했을 때 얻는 정공 계수 범위의 하한입니다.',
 beta_max:'증배 절대 오차를 전파했을 때 얻는 정공 계수 범위의 상한입니다.',
 k_min:'입력 증배 오차를 전파해 얻은 계수비 범위의 하한입니다.',
 k_max:'입력 증배 오차를 전파해 얻은 계수비 범위의 상한입니다.',
 chargeBalanceScope:'Ramo 방식의 수집 전하 검산에 포함된 시행 범위를 알려줍니다.',
 maxChargeBalanceError:'정상 종료한 시행에서 분기 계수와 경로로 집계한 수집 전하의 최대 차이입니다.',
 chi2:'이 조건의 적합에 사용된 불확실성 정규화 증배 잔차의 제곱합입니다.',
 completedTrials:fields.mc_completed_trials,truncatedTrials:fields.mc_truncated_trials,
 truncationReasons:'어떤 사건 수 또는 입자·경로 처리 한도로 인해 시행이 잘렸는지 집계합니다.',
 trials:'전압당 요청한 Monte Carlo 시행 수입니다.',
 processedParticles:'전체 MC 시행 계산 중 처리한 입자 수입니다.',
 processedFlightPieces:'속도 또는 전계에 따라 나눈 경로 조각 중 처리된 개수입니다.',
 totalParticleLimit:'한 계산에서 처리할 수 있는 전체 입자 수 한도입니다.',
 flightPieceLimit:'한 계산에서 처리할 수 있는 전체 경로 조각 수 한도입니다.',
 peakParticles:'한 시행에서 기록된 최대 입자 수 관련 진단입니다.',
 maxUsedEvents:'한 시행에서 기록된 최대 충격이온화 사건 수입니다.',
 velocityModel:'경로 시간 계산에 사용된 속도 설정입니다. 상수 속도·깊이별 보간·입력 없음으로 표시됩니다.',
 velocityProfilePoints:'입력한 깊이별 속도 프로파일의 점 개수입니다.',
 velocityProfileRefinementChecked:'깊이별 속도 입력을 더 세분해 결과를 비교했는지 표시합니다.',
 current_ratio:'현재 순광전류를 같은 조건의 기준 바이어스 순광전류로 나눈 절댓값입니다.',
 measurement_unit:'광·암 전류와 기준값을 비교할 때 사용한 단위입니다. A 또는 A/cm²입니다.',
 computed_onset_nm:'계산한 첫 충격이온화 문턱 거리 [nm]입니다.',
 reported_peak_distance_nm:'논문 그래프에서 판독한 첫 이온화 확률밀도의 피크 위치 [nm]입니다.',
 reported_peak_per_um:'논문 그래프에서 판독한 첫 이온화 확률밀도 피크 [µm⁻¹]입니다.',
 source_axis_error_per_um:'원문 그림의 축을 좌표로 변환할 때 추정한 세로축 오차 [µm⁻¹]입니다.',
 dead_e_nm:'전자의 충격이온화 문턱에 도달할 거리 [nm]입니다.',
 dead_h_nm:'정공의 충격이온화 문턱에 도달할 거리 [nm]입니다.',
 enabled_per_m:'첫 이온화를 계산할 때 해당 경로점에 적용된 거리당 계수 [m⁻¹]입니다.',
 work_eV:'출발점부터 이 위치까지 전계가 캐리어에 준 일 [eV]입니다.',
 electron_A_per_m:'적합 또는 수치 복원 후 전자의 크기 계수 A [m⁻¹]입니다.',
 hole_A_per_m:'적합 또는 수치 복원 후 정공의 크기 계수 A [m⁻¹]입니다.',
 exponent_argument_e:'전자 계수식 exp[−(Ecrit/E)^m]에서 지수의 크기 (Ecrit/E)^m입니다.',
 exponent_argument_h:'정공 계수식 exp[−(Ecrit/E)^m]에서 지수의 크기 (Ecrit/E)^m입니다.',
 electron_weight_scale:'정규화된 전자 첫 사건 경로의 수치 가중치 크기 진단입니다.',
 hole_weight_scale:'정규화된 정공 첫 사건 경로의 수치 가중치 크기 진단입니다.',
 evaluations:'적합 중 목적함수를 계산한 후보 매개변수의 수입니다.',
 relative_A_error:'정방향 A 대비 복원한 A의 상대 차이입니다.',
 target_kind:'적합의 목표 증배가 실측인지 정방향 검산 계산인지 표시합니다.',
 scope:'모델이나 적합에서 적용한 범위와 제한입니다.',
 relative_comparison:'기준으로 정규화한 실측과 모델을 비교할 때 적용한 상태입니다.',
 first_event_probe_x_nm:'첫 사건 확률을 집계한 출발 깊이 [nm]입니다.',
 recurrence_first_step_x_nm:'재귀 첫 분기에 사용한 검사 깊이 [nm]입니다.',
 recurrence_first_step_z:'첫 분기까지 포함했을 때의 전자 자손 전하 기댓값입니다.',
 recurrence_value:'이 행의 재귀식에 탈출과 자손 가중합을 대입한 값입니다.',
 mc_sum_gain:'모든 완료 시행에서 얻은 증배를 더한 값입니다. 평균 증배의 분자입니다.',
 seed:'MC 난수의 초기값입니다.',
 equation:'이 행을 계산하는 데 적용한 재귀식입니다.',
 method:'이 값에 사용된 수치 해법, 보간 또는 문헌 판독 방식입니다.',
 record:'현재 출력 행의 진단 또는 기록 유형입니다.',
 detail:'해당 조건의 보충 설명이나 부족한 근거입니다.',
 source_sha256:'입력 원본의 버전을 확인하는 SHA-256 해시입니다.'
});

const settings={
 referenceV:'무증배라고 두는 기준 전압 [V]입니다. 기준 순광전류로 나누거나 EQE 기준비를 구하는 데 쓰입니다. 연결 연구에서 정확한 순광전류 기준점이 없으면 주변 측정점 사이를 선형 보간합니다.',
 electronSampleId:fields.Me+' 전자 경계 주입으로 등록된 시료를 선택하세요.',
 holeSampleId:fields.Mh+' 정공 경계 주입으로 등록된 시료를 선택하세요.',
 localInverse:'두 시료가 같은 증배층 폭과 균일 전계를 가지며 전자·정공이 각각 순수하게 경계 주입된다고 확인할 때 켭니다.',
 assumeDark:'암전류 입력이 비어 있을 때만 광전류를 설정 배수로 나눈 암전류를 사용합니다.',
 electronDarkFactor:'실측 암전류가 없을 때 전자 소자의 광조사 전류를 이 값으로 나눕니다. 1보다 큰 값을 사용하세요.',
 holeDarkFactor:'실측 암전류가 없을 때 정공 소자의 광조사 전류를 이 값으로 나눕니다. 1보다 큰 값을 사용하세요.',
 assumeReferencePrimary:'독립 일차 전류가 없는 경우, 기준 전압의 순광전류가 다른 바이어스에서도 일정하다고 가정합니다. 실측 일차 전류가 있으면 우선 적용됩니다.',
 assumeTerminalField:'전계 값이 비어 있는 경우에만 단자 전압 전체가 활성층에 걸린다고 두고 E=|V|/W를 계산합니다.',
 assumeUniformGeneration:'깊이별 생성분포가 없는 내부 광생성 사례에서만 활성층 전체의 자유쌍 생성 가중치를 동일하게 둡니다.',
 projectBreakdownV:'실측 범위만 선택하거나, 마지막 역산점의 k를 고정해 가정 항복 전압까지 외삽합니다. 항복점의 정상 증배는 표시하지 않습니다.',
 sampleId:'결과에 포함할 시료입니다. 전체 시료를 선택하면 메뉴에 맞는 조건을 모두 계산합니다.',
 materialId:fields.material_id+' 시료에 별도 재료 ID가 있는 조건에서는 그 값을 우선 사용합니다.',
 wavelengthNm:'전계만 있고 파장별 측정이나 생성 행이 없는 조건에 사용할 파장입니다.',
 gridPoints:'깊이별 전계·생성분포와 재귀가 평가되는 공간 격자점 수입니다. 점이 많을수록 계산 시간이 늘어납니다.',
 refine:'기본 격자와 더 촘촘한 격자로 결과를 비교합니다.',
 gridTolerance:'격자 세분화 전후 허용하는 최대 상대 차이를 소수로 입력합니다. 0.001은 0.1%입니다.',
 trials:'전압당 Monte Carlo 시행 횟수입니다. 잘린 시행이 있으면 통계가 보류됩니다.',
 seed:'MC 난수 초기값입니다. 같은 입력과 시드는 같은 시행을 다시 재현하는 데 사용합니다.',
 matchTemperatureK:'모델과 비교할 측정 온도 [K]입니다. 온도가 지정된 실측과 비교할 때 같은 값을 선택하세요.',
 matchOpticalPowerW:'모델과 비교할 측정 광파워 [W]입니다. 광파워가 지정된 실측과 비교할 때 같은 값을 선택하세요.',
 compareMC:'현재 재귀와 같은 계수·전계·주입·생성분포의 RPL-MC를 추가로 실행합니다.',
 compareRelative:'일차 응답이 일정하다고 두고 EQE(V)/EQE(Vref)와 Msim(V)/Msim(Vref)를 같은 기준으로 비교합니다.',
 noiseMinHz:'광·암 PSD 차이를 평균할 대역의 하한 [Hz]입니다. 두 스펙트럼이 이 구간을 함께 덮어야 합니다.',
 noiseMaxHz:'광·암 PSD 차이를 평균할 대역의 상한 [Hz]입니다. 하한보다 커야 합니다.',
 noiseLocalReference:'순수 전자 주입의 McIntyre 국소식 F=kM+(1−k)(2−1/M)을 여러 k에서 참조선으로 표시합니다.',
 fieldMin:'전계별 계수 그래프의 시작 전계 [V/m]입니다. 계수표가 덮지 않는 구간의 결과는 비어 있습니다.',
 fieldMax:'전계별 계수 그래프의 끝 전계 [V/m]입니다.',
 probeEnergyEv:'이온화율 식 또는 표의 수식 대입을 확인할 운반자 운동에너지 [eV]입니다.',
 fitNonlocal:'선택 주입 증배에 맞춰 전자·정공 A만 조정합니다. 특성 전계·지수·문턱을 고정하고 검증용 행은 적합에서 제외합니다.',
 fitMinFactor:'입력한 A에 곱할 탐색 배율의 하한입니다.',
 fitMaxFactor:'입력한 A에 곱할 탐색 배율의 상한입니다.',
 fitRoundTrip:'입력한 A로 먼저 증배를 만든 뒤, 그 증배에서 A를 다시 찾는 수치 검산입니다.',
 fitElectronInitialA:'전자 A를 역산할 때 탐색을 시작할 값 [m⁻¹]입니다.',
 fitHoleInitialA:'정공 A를 역산할 때 탐색을 시작할 값 [m⁻¹]입니다.',
 fitHoldoutBiasV:'적합에 쓰지 않고 복원 결과를 평가할 바이어스 [V]입니다.',
 fitGridPoints:'정방향 재귀와 A 적합에서 사용할 공간 격자점 수입니다.',
 equivalentBulk:'균일장에서 문턱 이후 계수와 문턱 거리 d를 사용해 등가 벌크 계수 1/(d+1/a)를 계산합니다.',
 part2Mode:'첫 이온화 PDF·CDF, 전압별 증배 또는 두 항목 모두를 계산합니다.',
 firstStartNm:fields.first_start_nm,
 firstCarrier:'첫 이온화 분포를 계산할 초기 캐리어를 선택합니다.',
 firstSigned:'논문과 같은 거리 부호로 표시합니다. 전자는 음수, 정공은 양수입니다.',
 firstDistanceUnit:'첫 이온화 그래프의 가로축 단위 nm 또는 µm를 선택합니다.',
 firstDensityUnit:'첫 이온화 확률밀도의 세로축 단위 m⁻¹ 또는 µm⁻¹를 선택합니다.',
 reverseBiasMagnitude:'전압 축에 부호 있는 전압 대신 역바이어스의 크기 |V|를 표시합니다.',
 gainLog:'전압별 증배 그래프의 세로축을 로그로 표시합니다. 로그축에는 양수 값만 그립니다.'
};

const tables={
 Samples:'시료 ID별 두께, 주입 방식, 재료와 면적을 연결하는 표입니다.',
 Measurements:'시료·전압·파장별 EQE와 광·암·일차 전류 또는 직접 확보한 증배를 입력합니다.',
 Field:'같은 시료·전압의 위치별 전계 E(x), 활성층 전압 또는 명시적인 단자 전압 가정을 입력합니다.',
 DeviceField:'소자 두께와 전압별 전계 조건을 정의합니다. 같은 조건에는 전계 표와 이 표 중 하나를 씁니다.',
 Generation:'0 nm부터 증배층 끝까지 자유 전하쌍의 상대 생성분포를 지정합니다.',
 Ionization:'전자·정공의 거리당 계수식 A, Ecrit, 지수와 문턱을 적습니다.',
 Coefficients:'전자·정공의 전계별 계수 표입니다. 입력점 사이를 선형 보간하며 같은 조건에서 계수식과 하나를 선택합니다.',
 RateLaw:'운반자 운동에너지에서 시간당 충격이온화율을 주는 식을 입력합니다.',
 RateTable:'운동에너지 또는 밴드·파수 상태별 시간당 이온화율을 입력합니다.',
 Noise:'같은 측정 ID의 주파수별 광·암 ASD와 반복 번호입니다.',
 Response:'같은 측정 ID의 주파수 응답입니다. 대역 안의 응답 평탄도를 확인하는 데 사용합니다.',
 DarkJV:'온도·전압별 암전류밀도를 비교하는 참고 표입니다.',
 Alternative:'동일 조건에서 대체 메커니즘이 독립적으로 예측한 증배입니다.',
 SelectionGains:'전자·정공 소자별 광·암 전류, 기준 순광전류, 적용한 일차 전류와 선택 주입 증배입니다.',
 Gains:'전압별 모델 증배, 실측 증배나 기준비, 비교 가능 여부와 계산 상태입니다.',
 GainVsBias:'전압별 평균 증배를 주입 방식·시료별로 확인합니다.',
 Spatial:'깊이별 전계, 생성 가중치, 이온화 계수 및 한 위치에서의 증배입니다.',
 Iterations:'분기 기대값의 반복별 변화입니다. 반복 번호는 물리 시간이 아닙니다.',
 Diagnostics:'입력 누락, 검증 상태, 격자 변화, MC 잘림과 수렴의 근거입니다.',
 GainDistribution:'MC에서 관측한 시행별 증배와 빈도로 증배의 변동을 확인합니다.',
 FirstEvent:'첫 이온화 경로의 누적 확률과 무이온화 탈출입니다.',
 FirstIonization:'출발 깊이에서 전극까지 전자·정공의 첫 이온화 밀도와 누적 확률을 표시합니다.',
 NoisePSD:'광·암 ASD를 각각 제곱한 PSD와 광−암 PSD 차이입니다.',
 NoiseMeasured:'동일 측정 ID 및 주파수 대역의 실측 초과잡음과 계산 근거입니다.',
 NoiseVsGain:'가로축 M은 평균 증배, 세로축 F는 증배의 변동입니다. 같은 M에서 F가 낮으면 증배 잡음이 작습니다. 실측과 원문 판독은 점, 현재 모델과 국소 참조식은 선으로 표시합니다.',
 NoiseBandAverages:'측정 ID·반복별 광−암 PSD의 사다리꼴 적분과 대역 평균입니다.',
 NoisePaperComparison:'같은 M에서 앱의 F와 Fig. 7의 하단 QW40 RPL선 판독값을 비교합니다. 판독 허용폭은 실험 불확도와 구별됩니다.',
 NoiseKComparison:'순수 전자 주입의 실측 F에서 구한 유효 k와 계수비 β/α를 비교합니다.',
 Mechanisms:'정해진 측정 조건에 일치하는 모델 증배와 실측값의 잔차입니다.',
 RateVsEnergy:'캐리어 운동에너지에 따른 시간당 충격이온화율입니다.',
 RateStates:'밴드와 파수 상태별 시간당 충격이온화율입니다.',
 CoefficientVsField:'활성층 전계에 따른 전자·정공 계수와 계수비입니다.',
 CoefficientVsBias:'소자 전압별 실제 입력 전계를 적용한 전자·정공 계수와 계수비입니다.',
 SpatialProfiles:'비균일장 조건의 깊이별 전계와 계수입니다.',
 GaNFig12:'GaN 문헌의 결정 방향별 계수식 계산과 원문 그래프 판독 결과를 비교합니다.',
 Inputs:'계산에 전달된 시료 조건, 물성, 가정, 설정입니다.',
 InputAudit:'각 계산에 사용된 수치, 입력 종류와 출처를 확인합니다.',
 LinkedCoefficients:'앞 단계의 국소 역산 및 가정 항복 외삽에서 얻은 계수입니다.',
 UpstreamGains:'앞 단계에서 계산한 전자·정공 선택 주입 증배와 정규화 근거입니다.',
 Workflow:'공유 파일, 무증배 기준, 적용 가정과 부족한 입력을 확인합니다.',
 Sources:'원본 파일·시료 조건·문헌·가정의 출처를 확인합니다.',
 Provenance:'원본 파일·시료 조건·문헌·가정의 출처를 확인합니다.',
 Fit:'A 적합의 탐색·식별성·오차 진단입니다.',
 FitLaws:'정방향 또는 실측 증배에 적합한 A와 고정 계수식 조건입니다.',
 FitConditions:'조건별 관측·계산 증배와 적합·검증 분할 및 잔차입니다.',
 FitSpatial:'복원한 A를 대입해 얻은 깊이별 계수비와 증배입니다.',
 FitRecurrence:'복원 계수로 재귀를 계산할 때 사용한 첫 사건 확률, 자손 기대값 및 잔차입니다.'
};

Object.assign(fields,{
 F:'초과잡음 F=⟨m²⟩/⟨m⟩²입니다. 같은 M에서 낮을수록 증배가 일정합니다. F=1이면 증배가 별도 변동을 만들지 않습니다.',
 Fsim:'동일 소자 모델의 제곱평균을 평균 증배의 제곱으로 나눈 값입니다.',
 Fexp:'광−암 PSD 대역 평균을 2q|Iph|Mexp로 정규화한 값입니다. 같은 측정 ID의 광·암 전류와 일차 광전류가 필요합니다.',
 M:'일차 전하 하나당 평균 증배입니다. 낮은 잡음 성능은 원하는 M에서 F를 비교하세요.',
 k:'계수비 β/α입니다. 같은 계수 정의와 전계에서 정공 이온화 계수 β를 전자 계수 α로 나눕니다.',
 k_noise:'실측 F와 M을 순수 전자 주입의 McIntyre 국소식에 대입한 유효 k입니다.',
 M_origin:'같은 입력의 3번 재귀 M을 연결했는지, 4번에서 계산했는지 표시합니다.',
 M_origin_reason:'3번과 일치 여부를 확인한 조건, 또는 4번에서 다시 계산한 이유입니다.',
 upstream_run_id:'4번의 F 분모에 사용한 3번 재귀 실행의 식별자입니다.',
 alpha_source:'전자 계수에 실제 사용된 식 또는 표의 출처입니다. 계수 표의 정확한 원본 행은 아래 대입 단계에서 확인합니다.',
 beta_source:'정공 계수에 실제 사용된 식 또는 표의 출처입니다. 계수 표의 정확한 원본 행은 아래 대입 단계에서 확인합니다.',
 linked_coefficient_source:'표 보간에 관여한 1번 선택 주입 계수의 원본 파일·셀입니다.',
 reference_F:'같은 M에서 그림의 하단 검은 QW40 RPL선을 보간한 F입니다.',
 F_residual:'현재 모델 F에서 같은 M의 원문 RPL선 F를 뺀 값입니다.',
 noise_band_integral_A2:'주파수에 대해 광−암 PSD를 적분한 면적입니다.',
 noise_band_steps:'대역 적분에 사용한 인접 주파수 구간의 수입니다.'
});
settings.noiseMqwReference='Tao 등 Fig. 7에서 읽은 실측점과 QW40 RPL선을 비교에 표시합니다. 이 점들은 계산 입력과 독립입니다.';
Object.assign(settings,{
 projectEvaluationV:'모델을 평가할 바이어스입니다. 같은 전압의 실측 파장 스펙트럼도 표시합니다. 일차전류를 정규화하는 기준 전압이나 항복전압은 별도입니다.',
 projectThresholdEv:'거리 검산에 쓰는 사용자 지정 유효 문턱 에너지입니다. 문턱 이후 계수에 적용할지는 따로 선택하세요.',
 projectThresholdMinEv:'유효 문턱 에너지의 비교 하한입니다. 상한/가정값과 함께 전계 적분 거리만 비교합니다.',
 projectBandgapEv:'유효 문턱과 비교할 QD의 밴드갭 입력값입니다. 낮은 문턱을 사용할 때 시나리오 경고를 출력합니다.',
 projectApplyThreshold:'같은 재료에 입력한 전자·정공의 문턱 이후(enabled) 계수에만 적용합니다. 적용 출처가 가정으로 기록되고, 국소 역산표의 정의는 그대로 유지됩니다.'
});
Object.assign(tables,{
 Evaluation:'평가 바이어스에서 각 시나리오의 모델 M·F와 측정 시료의 EQE를 보여줍니다. 시료 ID와 자료 종류를 확인하세요.',
 EqeSpectrum:'평가 전압의 파장별 EQE 실측값입니다. 두께나 증배를 역산한 값과 독립입니다.',
 ThresholdSensitivity:'평가 전압에서 경계로부터 처음 문턱까지의 거리입니다. 명목 균일 전계에서는 문턱 에너지[eV]를 전계[V/m]로 나눕니다.'
});
Object.assign(fields,{
 evaluation_V:'모델과 EQE를 살펴볼 바이어스입니다. 무증배 기준이 따로 있습니다.',
 bandgap_eV:'비교에 넣은 QD 밴드갭 [eV]입니다.',
 field_mean_V_per_m:'전계 적분을 활성층 두께로 나눈 평균입니다. 비균일장의 문턱 거리는 위치별 전계로 적분합니다.'
});
export const fieldHelp=key=>fields[key]??(/^k[xyz]$/.test(key)?'해당 축의 결정 파수 성분입니다. 파수 단위 열과 함께 읽습니다.':null);
export const settingHelp=key=>settings[key]??null;
export const tableHelp=key=>tables[key]??null;
export function chartHelp(def){
 const axes=[['가로축',[def.x],def.logX],['세로축',def.ys,def.logY]].map(([label,keys,log])=>
  label+' · '+keys.map(fieldLabel).join(', ')+(log?' · 로그 눈금에서 0과 음수는 빠집니다.':''));
 return [tableHelp(def.table),...axes,def.error||def.errorBy?'오차 막대가 표시되면 선택한 곡선의 표준오차입니다.':null,
  def.band?'음영은 잡음 평균에 사용한 주파수 대역입니다.':null].filter(Boolean).join('\n');
}
export function valueHelp(key,value,row){
 if(value==null||value===''){
  const reason=row.reason??status[row.status]??status[row.simulation_status]??status[row.comparison_status]??row.simulation_status;
  return [fieldLabel(key)+' 값이 비어 있습니다.',reason,fieldHelp(key)].filter(Boolean).join('\n');
 }
 if(['provenance','coefficient_provenance'].includes(key))return String(value).split(' + ').map(part=>provenance[part]??part).join('\n');
 if(key==='status'||key.endsWith('_status')||key.endsWith('Status'))return status[value]??String(value);
 if(['source','reference_source','panel','reason','basis','assumed_field','assumed_primary','assumed_generation'].includes(key))return String(value);
 return fieldHelp(key);
}

export function pointHelp(def,yKey,row,errorKey){
 const coordinate=key=>fieldLabel(key)+' '+formatValue(row[key]);
 const condition=(def.conditionBy??def.group).filter(key=>key!==def.x&&key!==yKey&&row[key]!=null).map(coordinate);
 const evidence=provenance[row.provenance]??String(row.coefficient_provenance??'').split(' + ')
  .map(key=>provenance[key]??key).filter(Boolean).join(' ');
 return [coordinate(def.x)+' · '+coordinate(yKey),...condition,
  Number.isFinite(row[errorKey])?'표준오차 '+formatValue(row[errorKey]):null,
  row.source||row.M_reference_source?'출처 · '+(row.source??row.M_reference_source):null,
  row.M_origin?'평균 증배 · '+row.M_origin:null,evidence,
  row.reason?row.reason:status[row.status],fieldHelp(yKey)].filter(Boolean).join('\n');
}

const symbols={
 'I_light':fields.light_current_A,'I_dark':fields.dark_current_A,'I_ph':fields.Iph_A,
 'I_0':fields.primary_current_A,'I_ref':fields.reference_net_current,
 'J_light':fields.light_J_A_cm2,'J_dark':fields.dark_J_A_cm2,'J_ph':fields.net_J_A_cm2,
 'J_0':fields.primary_J_A_cm2,'J_ref':fields.reference_net_current,
 'M_e':fields.Me,'M_h':fields.Mh,'M_exp':fields.Mexp,'M_sim':fields.Msim,'M_pair':fields.Mpair,
 'M_sel':fields.M_selection,'M_fit':'적합한 계수를 넣어 계산한 증배입니다.',
 'M_model':'현재 비교하는 모델의 증배입니다.',
 'M_target':'피팅의 목표로 쓴 실측 증배 또는 정방향으로 만든 검산 기준 증배입니다.',
 M:fields.M,W:fields.thickness_nm+' 식에 대입할 때에는 m로 환산합니다.',
 E:fields.field_V_per_m,'E_crit':fields.Ecrit_V_per_m,'E_th':fields.threshold_eV,
 'E_0':'전계 보간에 쓰는 아래쪽 입력 전계 [V/m]입니다.',
 'E_1':'전계 보간에 쓰는 위쪽 입력 전계 [V/m]입니다.',
 'V_active':fields.active_layer_voltage_V,
 'R_EQE':fields.eqe_ratio,'EQE_V':fields.eqe_percent,'EQE_ref':fields.reference_eqe_percent,
 'α':fields.alpha_per_m,'β':fields.beta_per_m,k:fields.k,'k_noise':fields.k_noise,
 'Δ_k':fields.k_difference,'Δ':fields.inverse_delta_per_m,'ΔM':fields.difference,'ΔM_model−exp':fields.difference,
 A:fields.A_per_m,'A_start':fields.initial_A_per_m,'A_fit':'모델 증배와 목표 증배의 차이를 줄이도록 적합한 A [m⁻¹]입니다.',
 s:'적합 중 A 시작값에 곱한 무차원 배율입니다.',
 a:fields.coefficient_per_m,'a_표':'입력 표에서 해당 전계의 계수를 직접 읽은 값입니다.',
 'a_0':'보간의 아래쪽 전계 E₀에서의 이온화 계수입니다.',
 'a_1':'보간의 위쪽 전계 E₁에서의 이온화 계수입니다.',
 'a_cm⁻¹':fields.coefficient_per_cm,'a_m⁻¹':fields.coefficient_per_m,
 'W_II':fields.rate_s_inv,'W_0':fields.W0_s_inv,
 'ε':fields.energy_eV,p:'운동에너지 기반 이온화율 식의 무차원 지수입니다.',
 d:fields.dead_space_nm,h:fields.pdf_per_m,S:fields.survival,'S_exit':fields.exit_survival,
 'S_e':fields.first_exit_e,'S_h':fields.first_exit_h,'S_e,i':fields.first_exit_e,'S_h,i':fields.first_exit_h,
 'P_II':fields.event_probability,'P_II,e':fields.first_II_e,CDF:fields.cdf,
 G:fields.relative_free_pair_generation,z:fields.z,y:fields.y,
 'z_i':fields.z,'y_i':fields.y,'z_j':fields.z,'y_j':fields.y,
 'K_e,ij':'깊이 i에서 출발한 전자가 깊이 j에서 처음 이온화할 확률입니다.',
 'K_h,ij':'깊이 i에서 출발한 정공이 깊이 j에서 처음 이온화할 확률입니다.',
 '∑_j':'이온화가 일어날 수 있는 깊이 격자점 j에 대해 더합니다.',
 r:fields.step,N:'통계에 사용하는 MC 시행의 전체 개수입니다. 시행이 잘리면 통계를 보류합니다.',
 'N_m':fields.count,'n_m':fields.count,'P_m':fields.probability,
 m:'한 번의 MC 시행에서 얻은 수집 증배입니다. 완전 수집 조건에서는 1+이온화 횟수입니다.',
 F:fields.F,'F_exp':fields.Fexp,'F_k=0':'McIntyre 국소 전자 주입식에서 k=0일 때의 참조 F=2−1/M입니다.',
 'F_ref':fields.reference_F,'F_sim':fields.Fsim,'ΔF':fields.F_residual,
 'q_e':'전자에서 시작한 전체 자손 수의 제곱평균입니다.','q_h':'정공에서 시작한 전체 자손 수의 제곱평균입니다.',
 'Q_pair':'같은 위치에서 내부 생성된 전하쌍의 수집 증배를 제곱한 평균입니다.',
 'Q_sim':'생성 깊이별 제곱평균을 자유쌍 생성량으로 가중한 값입니다.',
 'S_light':fields.Slight_A2_Hz,'S_dark':fields.Sdark_A2_Hz,
 'A_i':'서로 이웃한 두 주파수 사이에서 광−암 PSD를 사다리꼴로 적분한 면적입니다.',
 'ΔS_avg,r':'해당 반복의 광−암 PSD 대역 평균입니다.',
 'ASD_light':fields.light_A_sqrt_Hz,'ASD_dark':fields.dark_A_sqrt_Hz,
 'ΔS':fields.delta_A2_Hz,'ΔS_avg':fields.mean_delta_A2_Hz,
 'f_low':fields.band_min_Hz,'f_high':fields.band_max_Hz,
 q:'기본 전하량 1.602176634×10⁻¹⁹ C입니다.',
 dx:'깊이 방향의 작은 길이 구간입니다. 적분은 활성층 전체의 기여를 합합니다.',
 df:'주파수 방향의 작은 구간입니다. 적분은 선택 주파수 대역의 기여를 합합니다.',
 ln:'밑이 자연상수 e인 자연로그입니다.',
 exp:'자연상수 e를 괄호 안 값으로 거듭제곱합니다.',
 e:'자연상수 e≈2.71828입니다.',
 max:'괄호 안 값들 가운데 가장 큰 값을 사용합니다.'
};

const operators={
 '∫':'선택한 위치 또는 주파수 범위의 기여를 적분해 더합니다.',
 'Σ':'전체 계산 조건 또는 MC 구간에 대해 합산합니다.',
 '|':'절댓값을 사용해 전류나 전압의 방향 부호와 크기를 구별합니다.'
};
export function formulaHelp(expression){
 const terms=new Map(),nodes=new Map();
 const text=node=>typeof node==='string'?node:node.children.map(text).join('');
 function visit(node){
  if(!node||typeof node==='string')return;
  const key=node.tag==='mi'?text(node):node.tag==='msub'?node.children.map(text).join('_'):null;
  if(key&&symbols[key]){terms.set(key,symbols[key]);nodes.set(node,key);return;}
  for(const child of node.children)visit(child);
 }
 visit(expression);
 if(terms.has('m')&&terms.has('E_crit'))terms.set('m','이온화 계수의 전계 의존 곡선 모양을 정하는 무차원 지수입니다.');
 return {
  terms:[...terms].map(([key,meaning])=>[key,meaning]),
  nodeHelp:node=>terms.get(nodes.get(node))??(node.tag==='mo'?operators[text(node)]:null)
 };
}

export const scientificValueHelp='예를 들어 3.03×10⁻⁶은 0.00000303입니다. 지수 부호는 전류나 바이어스 자체의 부호와 별개입니다. A/nm²에서 A/cm²로 환산하면 10¹⁴를 곱합니다.';
export const isPowerOfTen=expression=>expression.tag==='msup'&&expression.children[0]?.tag==='mn'&&expression.children[0].children[0]==='10';
export function hasScientificValue(expression){
 if(!expression||typeof expression==='string')return false;
 return isPowerOfTen(expression)||expression.children.some(hasScientificValue);
}

const helpId='study-context-help';
export function helpTarget(node,text,{toggle=false,focus=false}={}){
 if(!text)return node;
 node.setAttribute('data-help',text);
 if(toggle)node.setAttribute('data-help-toggle','');
 if(focus)node.setAttribute('tabindex','0');
 return node;
}
export function helpButton(label,text,visible='ⓘ'){
 const button=document.createElement('button');
 button.type='button';button.className='help-trigger';
 button.textContent=visible;button.setAttribute('aria-label',label+' 도움말');
 return helpTarget(button,text,{toggle:true});
}

export function installStudyHelp(){
 const popup=document.createElement('div');
 popup.id=helpId;popup.className='study-tooltip';popup.setAttribute('role','tooltip');popup.hidden=true;
 document.body.append(popup);
 let current=null,pinned=false,description=null,trigger=null;
 const target=e=>e.target.closest?.('[data-help]');
 function hide(){
  if(current){
   if(description===null)current.removeAttribute('aria-describedby');
   else current.setAttribute('aria-describedby',description);
  }
  current=null;description=null;trigger=null;pinned=false;popup.hidden=true;
 }
 function position(){
  if(!current)return;
  const rect=current.getBoundingClientRect(),margin=8;
  if(!current.isConnected||rect.bottom<0||rect.top>window.innerHeight){hide();return;}
  const left=Math.max(margin,Math.min(rect.left,document.documentElement.clientWidth-popup.offsetWidth-margin));
  const top=rect.bottom+margin+popup.offsetHeight<=window.innerHeight?
   rect.bottom+margin:Math.max(margin,rect.top-popup.offsetHeight-margin);
  popup.style.left=left+'px';popup.style.top=top+'px';
 }
 function show(node,mode){
  const text=node.getAttribute('data-help');
  if(!text)return;
  if(current!==node){
   hide();current=node;description=node.getAttribute('aria-describedby');
   node.setAttribute('aria-describedby',[description,helpId].filter(Boolean).join(' '));
  }
  trigger=mode;popup.textContent=text;popup.hidden=false;
  position();
 }
 document.addEventListener('pointerover',e=>{const n=target(e);if(n&&!pinned&&e.pointerType!=='touch')show(n,'pointer');});
 document.addEventListener('pointerout',e=>{
  if(!pinned&&trigger==='pointer'&&target(e)===current&&!current?.contains(e.relatedTarget))hide();
 });
 document.addEventListener('focusin',e=>{const n=target(e);if(n&&(!pinned||n!==current))show(n,'focus');});
 document.addEventListener('focusout',e=>{if(!pinned&&target(e)===current&&!current?.contains(e.relatedTarget))hide();});
 document.addEventListener('click',e=>{
  const n=target(e);
  if(n?.hasAttribute('data-help-toggle')){
   if(pinned&&n===current)hide();
   else{show(n,'click');pinned=true;}
  }else if(pinned)hide();
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&current)hide();});
 window.addEventListener('resize',position);
 document.addEventListener('scroll',position,true);
 document.addEventListener('study-help-update',e=>{
  if(e.target===current||e.target===document.activeElement)show(e.target,trigger??'focus');
 });
 new MutationObserver(()=>{if(current&&!current.isConnected)hide();}).observe(document.body,{childList:true,subtree:true});
}
