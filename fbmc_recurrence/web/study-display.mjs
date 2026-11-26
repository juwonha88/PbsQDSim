const privateFields = new Set(['source','provenance','source_sha256','slide','panel','coefficient_provenance']);
export const visibleColumns = keys => keys.filter(key => !privateFields.has(key));

// Keep the on-screen projection independent of the file schema.
export const generalLabel = value => String(value)
 .replace(/GaN-Gamma([AM])|Gamma([AM])_/g,(_,a,b)=>'Γ–'+(a??b)+(b?' ':''))
 .replace(/GaN (?=electron|hole)/g,'')
 .replace(/PbS-assumed/g,'PbS · 가정 물성')
 .replace(/\belectron\b/g,'전자').replace(/\bhole\b/g,'정공')
 .replace(/Table II 계산/g,'계산').replace(/원문 평균선/g,'참조 평균')
 .replace(/원문 선/g,'참조').replace(/rate law/g,'모형 계산');

const names = {
 sample_id:'시료',hole_sample_id:'정공 주입 시료',measurement_id:'측정 ID',material_id:'재료',carrier:'전하 종류',
 bias_V:'바이어스 [V]',reference_V:'기준 바이어스 [V]',wavelength_nm:'파장 [nm]',temperature_K:'온도 [K]',
 optical_power_W:'광파워 [W]',thickness_nm:'두께 [nm]',area_cm2:'면적 [cm²]',x_nm:'깊이 [nm]',distance_nm:'이동 거리 [nm]',
 energy_eV:'운동에너지 [eV]',threshold_eV:'문턱 에너지 [eV]',field_drop_V:'활성층 전위차 [V]',
 active_layer_voltage_V:'활성층 전압 [V]',field_V_per_m:'전계 [V/m]',inverse_field_1e7_cm_V:'역전계 [10⁻⁷ cm/V]',
 A_per_m:'계수 A [m⁻¹]',Ecrit_V_per_m:'특성 전계 [V/m]',exponent:'지수',alpha_per_m:'전자 계수 α [m⁻¹]',
 beta_per_m:'정공 계수 β [m⁻¹]',alpha_per_cm:'전자 계수 α [cm⁻¹]',beta_per_cm:'정공 계수 β [cm⁻¹]',
 coefficient_per_m:'이온화 계수 [m⁻¹]',coefficient_per_cm:'이온화 계수 [cm⁻¹]',
 alpha_equivalent_bulk_per_m:'등가 벌크 α [m⁻¹]',beta_equivalent_bulk_per_m:'등가 벌크 β [m⁻¹]',
 k:'계수비 β/α',rate_s_inv:'이온화율 [s⁻¹]',W0_s_inv:'이온화율 W₀ [s⁻¹]',eqe_percent:'EQE [%]',
 reference_eqe_percent:'기준 EQE [%]',eqe_ratio:'기준 EQE 대비 비',sim_ratio:'기준 모델 증배 대비 비',
 Iph_A:'순광전류 [A]',net_J_A_cm2:'순광전류밀도 [A/cm²]',light_current_A:'광전류 [A]',
 dark_current_A:'암전류 [A]',primary_current_A:'일차 전류 [A]',
 light_J_A_cm2:'광전류밀도 [A/cm²]',dark_J_A_cm2:'암전류밀도 [A/cm²]',primary_J_A_cm2:'일차 전류밀도 [A/cm²]',
 M:'평균 증배 M',M_selection:'선택 주입 증배',Mexp:'실측 증배',Msim:'모델 증배',Me:'전자 주입 증배',
 Mh:'정공 주입 증배',Mpair:'전하쌍 증배',M_MC_same_case:'동일 조건 MC 증배',gain:'시행별 증배',
 mode:'계산 방식',F:'초과잡음 계수 F',Fexp:'실측 초과잡음',Fsim:'모델 초과잡음',Fexp_SE:'실측 F 표준오차',
 MC_SE:'MC 표준오차',second_moment:'증배의 제곱 평균',probability:'확률',cdf:'누적 확률',
 survival:'생존 확률',relative_free_pair_generation:'상대 전하쌍 생성량',frequency_Hz:'주파수 [Hz]',
 light_A_sqrt_Hz:'광 ASD [A/√Hz]',dark_A_sqrt_Hz:'암 ASD [A/√Hz]',
 Slight_A2_Hz:'광 PSD [A²/Hz]',Sdark_A2_Hz:'암 PSD [A²/Hz]',delta_A2_Hz:'광−암 PSD [A²/Hz]',
 mean_delta_A2_Hz:'대역 평균 광−암 PSD [A²/Hz]',step:'재귀 반복',status:'상태',reason:'확인 사항',
 simulation_status:'모델 계산 상태',comparison_status:'비교 조건',series:'곡선',count:'횟수',
 z:'전자 자손 기댓값 z',y:'정공 자손 기댓값 y',coefficient_definition:'계수 정의',prediction:'대체 모델 증배',
 difference:'모델−실측 증배',ratio_difference:'모델−실측 기준비',grid_points:'공간 격자 수',
 dead_e_nm:'전자 문턱 거리 [nm]',dead_h_nm:'정공 문턱 거리 [nm]',
 field_model:'전계 입력 방식',generation_model:'생성분포 입력 방식',injection_type:'주입 방식',
 n_repeats:'사용 반복 수',mc_completed_trials:'완료한 시행',mc_truncated_trials:'잘린 시행',
 model_at_reference_per_cm:'참조 전계에서 계산한 계수 [cm⁻¹]',relative_difference:'계산−참조 상대차'
};
export const fieldLabel = key => names[key]??key.replace(/_/g,' ');
const titleOverrides = {GaNFig12:'결정 방향별 이온화 계수'};
export const chartTitle = definition => titleOverrides[definition.table]??definition.title;
const values = {
 computed:'계산 완료',matched_input_conditions:'일치',missing_or_invalid_input:'입력 확인 필요',
 computed_grid_unchecked:'계산 완료 · 격자 미검사',converged:'수렴',grid_not_converged:'격자 미수렴',
 completed_mc_grid_unchecked:'시행 완료 · 격자 미검사',truncated_statistics_withheld:'통계 보류 · 잘린 시행',
 input:'입력값 사용',missing:'입력 없음',profile:'위치별 분포',uniform:'균일 분포',
 local:'국소',bulk:'벌크',enabled:'문턱 이후',internal_pair:'내부 전하쌍',
 terminal_voltage_assumption:'단자 전압 전부 적용 가정',active_voltage:'활성층 전압 지정',
 no_matching_model_condition:'일치하는 모델 조건 없음',
 simulation_temperature_or_power_not_confirmed:'온도 또는 광파워 확인 필요',
 missing_eqe_or_reference:'측정 EQE 또는 기준 EQE 누락',missing_nonzero_primary:'0이 아닌 일차 전류 필요',
 missing_primary:'일차 전류 누락',missing_light_dark:'광·암 전류 필요',specified_primary:'입력한 일차 전류',
 assumed_constant_primary_at_Vref:'기준 바이어스의 일차 전류 일정 가정',
 missing_noise_band:'잡음 주파수 대역 필요',missing_light_dark_band_points:'대역 내 광·암 잡음 자료 부족',
 nonpositive_delta_PSD:'광−암 PSD 평균이 양수가 아님',missing_matching_measured_current_or_gain:'동일 조건의 전류 또는 증배 필요',
 indistinguishable_from_unity:'증배가 1과 구별되지 않음',alpha_zero:'전자 계수가 0임',
 nonuniform_use_spatial:'비균일 전계 · 깊이별 표 사용',incomplete_or_outside_table:'계수 누락 또는 입력 범위 밖'
};
export const formatValue = value => {
 if (value === null || value === undefined) return '—';
 if (typeof value === 'number') return Math.abs(value)>=1e5||(value!==0&&Math.abs(value)<.001)
  ? value.toExponential(5) : String(Number(value.toPrecision(8)));
 if (typeof value === 'boolean') return value?'예':'아니요';
  return Object.hasOwn(values,value)?values[value]:generalLabel(typeof value==='object'?JSON.stringify(value):value);
};
