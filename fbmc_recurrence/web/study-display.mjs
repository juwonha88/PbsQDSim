const privateFields = new Set(['source','provenance','source_sha256','slide','panel','coefficient_provenance','M_reference_source',
 'gain_field_key','gain_generation_key','gain_coefficient_key','gain_solver_key']);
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
 active_layer_voltage_V:'활성층 전압 [V]',field_V_per_m:'전계 [V/m]',field_min_V_per_m:'계수 유효 전계 하한 [V/m]',field_max_V_per_m:'계수 유효 전계 상한 [V/m]',inverse_field_1e7_cm_V:'역전계 [10⁻⁷ cm/V]',
 A_per_m:'계수 A [m⁻¹]',Ecrit_V_per_m:'특성 전계 [V/m]',exponent:'지수',alpha_per_m:'전자 계수 α [m⁻¹]',
 beta_per_m:'정공 계수 β [m⁻¹]',alpha_per_cm:'전자 계수 α [cm⁻¹]',beta_per_cm:'정공 계수 β [cm⁻¹]',
 coefficient_per_m:'이온화 계수 [m⁻¹]',coefficient_per_cm:'이온화 계수 [cm⁻¹]',
 alpha_equivalent_bulk_per_m:'등가 벌크 α [m⁻¹]',beta_equivalent_bulk_per_m:'등가 벌크 β [m⁻¹]',
 k:'계수비 β/α',rate_s_inv:'이온화율 [s⁻¹]',W0_s_inv:'이온화율 W₀ [s⁻¹]',eqe_percent:'EQE [%]',
 table:'입력 표',source:'출처',provenance:'근거 구분',basis:'값의 산출 방식',panel:'원본 셀 또는 패널',
 selection_gain:'직접 입력한 선택 주입 증배',selection_basis:'증배 산출 근거',k_noise:'잡음 유효 k',k_coefficients:'계수비 β/α',
 k_difference:'잡음 유효 k − 계수비',reference_lower_V:'기준 보간 하한 [V]',reference_upper_V:'기준 보간 상한 [V]',reference_source:'기준 출처',
 M_origin:'모델 M의 출처',M_origin_reason:'모델 M 연결 근거',Msim_checked:'4번 검산 M',upstream_run_id:'3번 실행 ID',
 injection_kind:'모델 주입 방식',alpha_source:'전자 α 출처',beta_source:'정공 β 출처',linked_coefficient_source:'1번 계수의 원본',
 sample_source:'시료 입력 출처',field_source:'전계 출처',generation_source:'생성분포 출처',
 measurement_source:'실측 전류 출처',noise_source:'광·암 잡음 출처',primary_A:'일차 광전류 [A]',
 model_temperature_K:'모델 온도 [K]',model_optical_power_W:'모델 광파워 [W]',
 threshold_electron_eV:'전자 문턱 [eV]',threshold_hole_eV:'정공 문턱 [eV]',
 reference_F:'같은 M에서의 원문 F',F_residual:'계산 F − 원문 F',reference_reading_tolerance:'원문 F 판독 허용폭',
 noise_band_integral_A2:'광−암 PSD 적분 [A²]',noise_band_steps:'대역 적분 구간 수',
 uniform_local_M:'균일장 국소 해석 M',assumed_primary:'일차 광전류 가정',assumed_field:'전계 가정',assumed_generation:'생성분포 가정',
 reference_eqe_percent:'기준 EQE [%]',eqe_ratio:'기준 EQE 대비 비',sim_ratio:'기준 모델 증배 대비 비',
 Iph_A:'순광전류 [A]',net_current_A:'순광전류 [A]',net_J_A_cm2:'순광전류밀도 [A/cm²]',light_current_A:'광전류 [A]',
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
 n_repeats:'사용 반복 수',mc_trials:'요청 시행 수',mc_completed_trials:'완료한 시행',mc_truncated_trials:'잘린 시행',
 batch:'배치 번호',batchCount:'배치 수',trialsPerBatch:'배치당 시행 수',seed:'MC 시드',
 M_MC_batch:'배치 평균 M',F_MC_batch:'배치 초과잡음 F',
 mc_processed_particles:'처리한 운반자',mc_particle_budget:'전체 운반자 처리 한도',mc_event_limit:'시행당 이온화 한도',
 mc_peak_queue_limit:'대기열 한도',mc_peak_queue:'최대 대기열 크기',mc_max_events_seen:'관측한 시행당 최대 이온화 수',
 mc_charge_error:'완료 시행 최대 전하 보존 오차',total_particle_limit:'전체 운반자 한도로 잘림',
 event_limit:'시행당 이온화 한도로 잘림',particle_limit:'대기열 한도로 잘림',
 time_limit:'시간 한도로 잘림',flight_piece_limit:'비행 구간 한도로 잘림',numeric_time_range:'시간 수치 범위로 잘림',
 F_MC_same_case:'동일 조건 MC 초과잡음',F_MC_same_case_SE:'동일 조건 MC F 표준오차',
 model_at_reference_per_cm:'참조 전계에서 계산한 계수 [cm⁻¹]',relative_difference:'계산−참조 상대차',
 reverse_bias_V:'역바이어스 크기 [V]',plot_distance_nm:'이동 거리 [nm]',plot_distance_um:'이동 거리 [µm]',
 pdf_per_m:'첫 이온화 확률밀도 [m⁻¹]',pdf_per_um:'첫 이온화 확률밀도 [µm⁻¹]',
 dead_space_nm:'문턱 거리 [nm]',first_start_nm:'시작 깊이 [nm]',event_probability:'첫 이온화 확률',
 exit_survival:'이온화 없는 탈출확률',probability_sum:'이온화 및 탈출 확률합',
 M_plotted:'재귀 증배',M_MC_plotted:'RPL-MC 증배',M_reference:'논문 재귀선 판독',sim_ratio_plotted:'기준 모델 증배 대비 비',
 M_device:'내부 광생성 증배',
 initial_A_per_m:'적합 시작 A [m⁻¹]',forward_A_per_m:'정방향 입력 A [m⁻¹]',relative_A_error:'A 상대 오차',
 electron_A_per_m:'복원 Aₑ [m⁻¹]',hole_A_per_m:'복원 Aₕ [m⁻¹]',calibration_chi2:'적합 목적함수',calibration_pairs:'적합에 사용한 조건 수',
 sensitivity_ratio:'전자·정공 감도 분리 지표',bound_reached:'탐색 경계 도달',evaluations:'후보 평가 횟수',
 Me_observed:'입력 Mₑ',Mh_observed:'입력 Mₕ',Me_sim:'복원 후 Mₑ',Mh_sim:'복원 후 Mₕ',Me_residual:'Mₑ 잔차',Mh_residual:'Mₕ 잔차',
 target_kind:'입력 증배 출처',split:'조건 용도',equation:'재귀식',weighted_descendants:'자손 가중합',recurrence_value:'재귀식 결과',
 equation_residual:'해당 식의 대입 잔차',iteration_residual:'최종 반복 잔차',
 MC_same_case_trials:'RPL-MC 시행 수',MC_same_case_completed:'RPL-MC 완료 시행',MC_same_case_censored:'RPL-MC 잘린 시행'
};
export const fieldLabel = key => names[key]??key.replace(/_/g,' ');
const titleOverrides = {GaNFig12:'결정 방향별 이온화 계수'};
export const chartTitle = definition => titleOverrides[definition.table]??definition.title;
export const chartFieldLabel = (definition,key) =>
 definition.yLabel&&definition.ys.length===1&&definition.ys[0]===key?definition.yLabel:fieldLabel(key);
const values = {
 fbmc_input_required:'FBMC 입력 필요',figure_digitized_reference:'논문 곡선 판독값',
 computed:'계산 완료',matched_input_conditions:'일치',missing_or_invalid_input:'입력 확인 필요',
 forward_recurrence:'정방향 재귀',measured_current:'실측 전류',calibration:'적합용',holdout:'검증용',
 bounded_amplitude_fit_grid_unchecked:'적합 계산 완료 · 격자 미검사',amplitude_fit_at_bound:'적합값이 탐색 경계에 도달',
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
 provided_selection_gain:'직접 입력한 선택 주입 증배',measured:'실측',inferred:'역산·적합',assumed:'가정',
 pre_subtracted:'원본에서 암전류 차감 완료',
 literature:'문헌 보고',literature_equation:'문헌 산식',provided:'제공 입력',user_entered:'사용자 입력',mixed:'입력 및 가정 혼합',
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
