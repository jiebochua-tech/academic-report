let DEFAULT_WEIGHTS = { cw: 30, ass: 30, exam: 40 };

let state = {
  activePage: 'table',
  activeGrade: '',
  activeSemester: 1,
  gradesList: [],
  subjects: []
};

let mainBarChartInstance = null;
let distributionPieChartInstance = null;

function isDashVal(val) {
  if (val === null || val === undefined) return true;
  const str = String(val).trim();
  return str === '-' || str === '';
}

function getScoreColorConfig(score) {
  if (score === null || score === undefined || score === '-') {
    return { text: 'text-slate-500', textDark: 'text-slate-600', bg: 'bg-slate-100', border: 'border-slate-200', hex: '#94a3b8', label: '无成绩' };
  }
  const val = Number(score) || 0;
  if (val >= 80) {
    return { text: 'text-emerald-700', textDark: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', hex: '#10b981', label: '优秀' };
  } else if (val >= 60) {
    return { text: 'text-blue-700', textDark: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', hex: '#3b82f6', label: '中等' };
  } else {
    return { text: 'text-rose-700', textDark: 'text-rose-700', bg: 'bg-rose-50', border: 'border-rose-200', hex: '#f43f5e', label: '不及格' };
  }
}

function calculateSubjectScore(subject) {
  if (subject.isWeighted === false) {
    if (!isDashVal(subject.finalScore)) {
      return Math.round(Number(subject.finalScore));
    }
    let scores = [];
    if (!isDashVal(subject.coursework)) scores.push(Number(subject.coursework));
    if (!isDashVal(subject.assessment)) scores.push(Number(subject.assessment));
    if (!isDashVal(subject.exam)) scores.push(Number(subject.exam));
    if (scores.length === 0) return null;
    return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  }

  const w = subject.weights || DEFAULT_WEIGHTS;
  let totalWeightedScore = 0;
  let activeWeightSum = 0;

  if (!isDashVal(subject.coursework)) {
    totalWeightedScore += Number(subject.coursework) * (w.cw / 100);
    activeWeightSum += w.cw;
  }
  if (!isDashVal(subject.assessment)) {
    totalWeightedScore += Number(subject.assessment) * (w.ass / 100);
    activeWeightSum += w.ass;
  }
  if (!isDashVal(subject.exam)) {
    totalWeightedScore += Number(subject.exam) * (w.exam / 100);
    activeWeightSum += w.exam;
  }

  if (activeWeightSum === 0) return null;
  const normalizedScore = (totalWeightedScore / activeWeightSum) * 100;
  return Math.round(normalizedScore);
}

function calculateSubjectPoints(subject) {
  const score = calculateSubjectScore(subject);
  if (score === null) return 0;
  const credits = Number(subject.credits) || 0;
  return Math.round(score * credits * 100) / 100;
}

function getSemesterStats(grade, semesterId) {
  if (!grade) return { subjects: [], totalCredits: 0, totalPoints: 0, avg: 0 };
  const semSubjects = state.subjects.filter(s => s.grade === grade && s.semester === semesterId);
  let totalCredits = 0;
  let totalPoints = 0;

  semSubjects.forEach(s => {
    const sc = calculateSubjectScore(s);
    if (sc !== null) {
      totalCredits += Number(s.credits) || 0;
      totalPoints += calculateSubjectPoints(s);
    }
  });

  const semAvg = totalCredits > 0 ? (totalPoints / totalCredits) : 0;
  return {
    subjects: semSubjects,
    totalCredits: Math.round(totalCredits * 100) / 100,
    totalPoints: Math.round(totalPoints * 100) / 100,
    avg: Math.round(semAvg * 100) / 100
  };
}

function getYearlyAverage(grade) {
  if (!grade) return 0;
  const sem1Stats = getSemesterStats(grade, 1);
  const sem2Stats = getSemesterStats(grade, 2);
  const yearlyAvg = (sem1Stats.avg + sem2Stats.avg) / 2;
  return Math.round(yearlyAvg * 100) / 100;
}

function loadState() {
  const savedSubjects = localStorage.getItem('grade_tracker_subjects_v3');
  const savedGrades = localStorage.getItem('grade_tracker_grades_v3');
  const savedWeights = localStorage.getItem('grade_tracker_global_weights');

  if (savedWeights) {
    try { DEFAULT_WEIGHTS = JSON.parse(savedWeights); } catch (e) { }
  }

  if (savedSubjects) {
    try { state.subjects = JSON.parse(savedSubjects); } catch (e) { state.subjects = []; }
  }

  if (savedGrades) {
    try { state.gradesList = JSON.parse(savedGrades); } catch (e) { state.gradesList = []; }
  }

  populateGradeDropdown();
}

function clearAllDataPrompt() {
  showConfirmModal("清空全部数据", "确定要清空所有年级及学科数据吗？此操作无法撤销。", () => {
    state.subjects = [];
    state.gradesList = [];
    state.activeGrade = '';
    saveState();
    populateGradeDropdown();
    renderTable();
    showToast("已清空所有数据", "info");
  });
}

function toggleExportMenu() {
  const menu = document.getElementById('export-dropdown-menu');
  menu.classList.toggle('hidden');
}

function hideExportMenu() {
  document.getElementById('export-dropdown-menu').classList.add('hidden');
}

function toggleAddSubjectDropdown() {
  const menu = document.getElementById('add-subject-dropdown-menu');
  menu.classList.toggle('hidden');
}

function hideAddSubjectDropdown() {
  document.getElementById('add-subject-dropdown-menu').classList.add('hidden');
}

document.addEventListener('click', (e) => {
  const exportMenu = document.getElementById('export-dropdown-menu');
  const exportBtn = e.target.closest('button[onclick="toggleExportMenu()"]');
  if (!exportBtn && exportMenu && !exportMenu.classList.contains('hidden')) {
    exportMenu.classList.add('hidden');
  }

  const addMenu = document.getElementById('add-subject-dropdown-menu');
  const addBtn = e.target.closest('button[onclick="toggleAddSubjectDropdown()"]');
  if (!addBtn && addMenu && !addMenu.classList.contains('hidden')) {
    addMenu.classList.add('hidden');
  }
});

function exportJSON() {
  const backupObj = {
    version: "3.7",
    exportTime: new Date().toLocaleString(),
    globalWeights: DEFAULT_WEIGHTS,
    gradesList: state.gradesList,
    subjects: state.subjects
  };
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupObj, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `学业成绩备份_${new Date().toISOString().slice(0, 10)}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  showToast("JSON 数据备份导出成功！", "success");
}

function triggerImportJSON() {
  document.getElementById('import-json-file').click();
}

function importJSON(event) {
  const file = event.target.files[ 0 ];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const parsed = JSON.parse(e.target.result);
      let importedSubjects = [];
      let importedGrades = [];

      if (Array.isArray(parsed)) {
        importedSubjects = parsed;
      } else if (parsed && Array.isArray(parsed.subjects)) {
        importedSubjects = parsed.subjects;
        if (Array.isArray(parsed.gradesList)) importedGrades = parsed.gradesList;
        if (parsed.globalWeights) DEFAULT_WEIGHTS = parsed.globalWeights;
      } else {
        throw new Error("文件格式无法识别");
      }

      state.subjects = importedSubjects;
      if (importedGrades.length > 0) {
        state.gradesList = Array.from(new Set(importedGrades));
      } else {
        const extracted = Array.from(new Set(state.subjects.map(s => s.grade))).filter(Boolean);
        state.gradesList = extracted;
      }

      state.activeGrade = state.gradesList[ 0 ] || '';

      saveState();
      populateGradeDropdown();
      renderTable();
      showToast("JSON 数据恢复成功！", "success");
    } catch (err) {
      showToast("导入失败：无效的 JSON 格式文件", "warning");
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function exportCSV() {
  if (state.subjects.length === 0) {
    showToast("当前暂无数据可供导出", "warning");
    return;
  }

  let csvContent = "\uFEFF";
  csvContent += "年级,学期,学科名称,学点,课业成绩,学习评估成绩,期末考成绩,加权得分(取整),学科积分\n";

  state.subjects.forEach(s => {
    const score = calculateSubjectScore(s);
    const points = calculateSubjectPoints(s);
    const semName = s.semester === 1 ? "第一学期" : "第二学期";
    const displayScore = score !== null ? score : "-";
    const row = [
      `"${s.grade}"`,
      `"${semName}"`,
      `"${s.name.replace(/"/g, '""')}"`,
      s.credits,
      `"${s.coursework}"`,
      `"${s.assessment}"`,
      `"${s.exam}"`,
      displayScore,
      points.toFixed(2)
    ].join(",");
    csvContent += row + "\n";
  });

  const blob = new Blob([ csvContent ], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `学业成绩汇总表_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast("CSV 表格导出成功", "success");
}

function populateGradeDropdown() {
  const select = document.getElementById('grade-select');
  const chartSelect = document.getElementById('chart-filter-grade');
  const deleteBtn = document.getElementById('delete-grade-btn');

  select.innerHTML = '';
  chartSelect.innerHTML = '<option value="all">全部年级</option>';

  if (state.gradesList.length === 0) {
    const opt = document.createElement('option');
    opt.value = "";
    opt.innerText = "暂无年级 (请新建)";
    select.appendChild(opt);
    state.activeGrade = "";
    if (deleteBtn) deleteBtn.classList.add('hidden');
  } else {
    if (deleteBtn) deleteBtn.classList.remove('hidden');
    state.gradesList.forEach(g => {
      const opt1 = document.createElement('option');
      opt1.value = g;
      opt1.innerText = g;
      select.appendChild(opt1);

      const opt2 = document.createElement('option');
      opt2.value = g;
      opt2.innerText = g;
      chartSelect.appendChild(opt2);
    });

    if (!state.gradesList.includes(state.activeGrade)) {
      state.activeGrade = state.gradesList[ 0 ];
    }
    select.value = state.activeGrade;
  }
}

function switchGrade(grade) {
  state.activeGrade = grade;
  renderTable();
}

function addNewGradePrompt() {
  const newGradeName = prompt("请输入要新建的年级名称（如：初一、初二）：");
  if (newGradeName && newGradeName.trim() !== "") {
    const trimmed = newGradeName.trim();
    if (!state.gradesList.includes(trimmed)) {
      state.gradesList.push(trimmed);
      state.activeGrade = trimmed;
      saveState();
      populateGradeDropdown();
      renderTable();
      showToast(`已成功添加年级【${trimmed}】`, "success");
    } else {
      state.activeGrade = trimmed;
      populateGradeDropdown();
      renderTable();
    }
  }
}

function deleteCurrentGradePrompt() {
  if (!state.activeGrade) return;
  showConfirmModal("删除当前年级", `确定要删除“${state.activeGrade}”及其名下的所有学科成绩吗？`, () => {
    const deletedGrade = state.activeGrade;
    state.subjects = state.subjects.filter(s => s.grade !== deletedGrade);
    state.gradesList = state.gradesList.filter(g => g !== deletedGrade);
    state.activeGrade = state.gradesList[ 0 ] || '';
    saveState();
    populateGradeDropdown();
    renderTable();
    showToast(`已删除年级【${deletedGrade}】`, "info");
  });
}

function switchPage(page) {
  state.activePage = page;
  const tablePage = document.getElementById('page-table');
  const analyticsPage = document.getElementById('page-analytics');
  const btnTable = document.getElementById('nav-btn-table');
  const btnAnalytics = document.getElementById('nav-btn-analytics');

  if (page === 'table') {
    tablePage.classList.remove('hidden');
    analyticsPage.classList.add('hidden');
    btnTable.className = "flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all duration-150 bg-white text-teal-700 shadow-sm whitespace-nowrap";
    btnAnalytics.className = "flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all duration-150 bg-white/15 hover:bg-white/25 text-white border border-white/25 whitespace-nowrap";
  } else {
    tablePage.classList.add('hidden');
    analyticsPage.classList.remove('hidden');
    btnAnalytics.className = "flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all duration-150 bg-white text-teal-700 shadow-sm whitespace-nowrap";
    btnTable.className = "flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all duration-150 bg-white/15 hover:bg-white/25 text-white border border-white/25 whitespace-nowrap";

    document.getElementById('chart-filter-grade').value = state.activeGrade || 'all';
    populateSubjectFilterDropdown();
    updateAnalyticsView();
  }
}

function switchSemester(semId) {
  state.activeSemester = semId;
  const tab1 = document.getElementById('sem-tab-1');
  const tab2 = document.getElementById('sem-tab-2');

  if (semId === 1) {
    tab1.className = "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all bg-white text-teal-700 shadow-sm";
    tab2.className = "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all text-slate-600 hover:text-slate-900";
  } else {
    tab2.className = "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all bg-white text-teal-700 shadow-sm";
    tab1.className = "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all text-slate-600 hover:text-slate-900";
  }
  renderTable();
}

function updateGlobalCards() {
  const sem1 = getSemesterStats(state.activeGrade, 1);
  const sem2 = getSemesterStats(state.activeGrade, 2);
  const yearly = getYearlyAverage(state.activeGrade);

  document.getElementById('card-grade-title').innerText = state.activeGrade ? `${state.activeGrade} · 学年总平均` : '未选择年级 · 学年总平均';
  document.getElementById('card-yearly-avg').innerText = yearly.toFixed(2);
  document.getElementById('card-sem1-avg').innerText = sem1.avg.toFixed(2);
  document.getElementById('card-sem1-credits').innerText = `累计有效学点：${sem1.totalCredits} 学点`;

  document.getElementById('card-sem2-avg').innerText = sem2.avg.toFixed(2);
  document.getElementById('card-sem2-credits').innerText = `累计有效学点：${sem2.totalCredits} 学点`;

  const currentGradeSubjects = state.subjects.filter(s => s.grade === state.activeGrade);
  const totalPointsSum = currentGradeSubjects.reduce((acc, curr) => acc + calculateSubjectPoints(curr), 0);

  document.getElementById('card-total-subjects').innerHTML = `${currentGradeSubjects.length} <span class="text-sm font-normal text-slate-400">门</span>`;
  document.getElementById('card-total-points').innerText = `年度学科总积分：${totalPointsSum.toFixed(1)}`;
}

function toggleStarSubject(id) {
  const subject = state.subjects.find(s => s.id === id);
  if (subject) {
    subject.starred = !subject.starred;
    saveState();
    renderTable();
    showToast(subject.starred ? `已标星学科【${subject.name}】` : `已取消标星【${subject.name}】`, "info");
  }
}

function renderTable() {
  const tbody = document.getElementById('grade-table-body');
  tbody.innerHTML = '';

  const emptyState = document.getElementById('table-empty-state');
  const emptyMsg = document.getElementById('empty-state-msg');
  const emptyBtn = document.getElementById('empty-add-btn');

  if (!state.activeGrade) {
    emptyState.classList.remove('hidden');
    emptyMsg.innerText = "目前尚未创建任何年级，请点击上方“添加年级”按钮开始";
    emptyBtn.onclick = addNewGradePrompt;
    emptyBtn.innerText = "+ 添加第一个年级";
  } else {
    emptyBtn.onclick = addNewSubject;
    emptyBtn.innerText = "+ 立即添加学科";

    const currentSubjects = state.subjects.filter(s => s.grade === state.activeGrade && s.semester === state.activeSemester);

    if (currentSubjects.length === 0) {
      emptyState.classList.remove('hidden');
      emptyMsg.innerText = `【${state.activeGrade}】Sem ${state.activeSemester} 尚未添加任何学科`;
    } else {
      emptyState.classList.add('hidden');
    }

    currentSubjects.forEach(subject => {
      const score = calculateSubjectScore(subject);
      const points = calculateSubjectPoints(subject);
      const scoreCfg = getScoreColorConfig(score);

      const tr = document.createElement('tr');
      tr.className = subject.starred
        ? "bg-sky-50/80 hover:bg-sky-100/70 transition-colors border-l-4 border-sky-500"
        : "hover:bg-slate-50/80 transition-colors border-l-4 border-transparent";

      tr.innerHTML = `
                        <td class="py-3 px-4 font-semibold text-slate-800">
                            ${escapeHtml(subject.name)}
                        </td>
                        <td class="py-3 px-3 text-center text-slate-600">
                            ${subject.credits}
                        </td>
                        <td class="py-3 px-3 text-center font-medium ${isDashVal(subject.coursework) ? 'text-slate-400' : ''}">
                            ${isDashVal(subject.coursework) ? '-' : subject.coursework}
                        </td>
                        <td class="py-3 px-3 text-center font-medium ${isDashVal(subject.assessment) ? 'text-slate-400' : ''}">
                            ${isDashVal(subject.assessment) ? '-' : subject.assessment}
                        </td>
                        <td class="py-3 px-3 text-center font-medium ${isDashVal(subject.exam) ? 'text-slate-400' : ''}">
                            ${isDashVal(subject.exam) ? '-' : subject.exam}
                        </td>
                        <td class="py-3 px-3 text-center">
                            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${scoreCfg.bg} ${scoreCfg.text} border ${scoreCfg.border}">
                                <span>${score !== null ? score : '-'}</span>
                                <span class="text-[10px] opacity-75">(${scoreCfg.label})</span>
                            </span>
                        </td>
                        <td class="py-3 px-3 font-bold text-teal-700 text-center">
                            ${points.toFixed(2)}
                        </td>
                        <td class="py-3 px-3 text-center">
                            <div class="flex items-center justify-center gap-1">
                                <button onclick="toggleStarSubject('${subject.id}')" class="p-1.5 ${subject.starred ? 'text-amber-400 hover:text-amber-500' : 'text-slate-300 hover:text-amber-400'} rounded-lg transition-colors" title="${subject.starred ? '取消标星' : '标星关注此科目'}">
                                    <svg class="w-4 h-4" fill="${subject.starred ? 'currentColor' : 'none'}" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"></path></svg>
                                </button>
                                <button onclick="openSubjectModal('${subject.id}')" class="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors" title="修改学科信息与权重">
                                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
                                </button>
                                <button onclick="deleteSubject('${subject.id}')" class="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors" title="删除学科">
                                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                </button>
                            </div>
                        </td>
                    `;
      tbody.appendChild(tr);
    });
  }

  const stats = getSemesterStats(state.activeGrade, state.activeSemester);
  document.getElementById('foot-total-credits').innerText = stats.totalCredits;
  document.getElementById('foot-total-points').innerText = stats.totalPoints.toFixed(2);
  document.getElementById('foot-sem-avg').innerText = stats.avg.toFixed(2);

  const currentSubjectsList = state.subjects.filter(s => s.grade === state.activeGrade && s.semester === state.activeSemester);
  const validScoresList = currentSubjectsList.map(s => calculateSubjectScore(s)).filter(sc => sc !== null);
  const totalScoreSum = validScoresList.reduce((acc, curr) => acc + curr, 0);
  const avgSubjectScore = validScoresList.length > 0 ? (totalScoreSum / validScoresList.length) : 0;
  document.getElementById('foot-avg-score').innerText = `${avgSubjectScore.toFixed(1)} 分(均)`;

  updateGlobalCards();
}

function addNewSubject() {
  if (!state.activeGrade) {
    showToast("请先创建或选择一个年级", "warning");
    return;
  }
  const newId = 'sub_' + Date.now();
  const count = state.subjects.filter(s => s.grade === state.activeGrade && s.semester === state.activeSemester).length + 1;
  const newSubject = {
    id: newId,
    grade: state.activeGrade,
    semester: state.activeSemester,
    name: `新学科 ${count}`,
    credits: 3,
    finalScore: '-',
    coursework: 80,
    assessment: 80,
    exam: 80,
    starred: false,
    isWeighted: true,
    weights: { ...DEFAULT_WEIGHTS }
  };
  state.subjects.push(newSubject);
  saveState();
  renderTable();
  openSubjectModal(newId);
}

function openImportSubjectsModal() {
  if (!state.activeGrade) {
    showToast("请先创建或选择一个年级", "warning");
    return;
  }

  const sourceSelect = document.getElementById('import-source-select');
  sourceSelect.innerHTML = '';

  let availableSources = [];
  state.gradesList.forEach(g => {
    [ 1, 2 ].forEach(sem => {
      if (!(g === state.activeGrade && sem === state.activeSemester)) {
        const count = state.subjects.filter(s => s.grade === g && s.semester === sem).length;
        if (count > 0) {
          availableSources.push({ grade: g, semester: sem, count: count });
        }
      }
    });
  });

  if (availableSources.length === 0) {
    showToast("没有找到可供导入的源学期（其他学期暂未添加学科）", "warning");
    return;
  }

  availableSources.forEach(src => {
    const opt = document.createElement('option');
    opt.value = `${src.grade}_${src.semester}`;
    opt.innerText = `${src.grade} - Sem ${src.semester} (共 ${src.count} 门学科)`;
    sourceSelect.appendChild(opt);
  });

  renderImportSubjectsList();
  document.getElementById('import-subjects-modal').classList.remove('hidden');
}

function closeImportSubjectsModal() {
  document.getElementById('import-subjects-modal').classList.add('hidden');
}

function renderImportSubjectsList() {
  const sourceVal = document.getElementById('import-source-select').value;
  const container = document.getElementById('import-subjects-list');
  container.innerHTML = '';

  if (!sourceVal) return;

  const [ srcGrade, srcSemStr ] = sourceVal.split('_');
  const srcSem = parseInt(srcSemStr);

  const sourceSubjects = state.subjects.filter(s => s.grade === srcGrade && s.semester === srcSem);

  if (sourceSubjects.length === 0) {
    container.innerHTML = '<span class="text-xs text-slate-400">该学期暂无任何学科</span>';
    return;
  }

  sourceSubjects.forEach(sub => {
    const item = document.createElement('div');
    item.className = 'flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200/80 text-xs';
    item.innerHTML = `
                    <label class="flex items-center gap-2 cursor-pointer w-full">
                        <input type="checkbox" name="import-sub-item" value="${sub.id}" checked class="w-3.5 h-3.5 text-teal-600 rounded border-slate-300">
                        <span class="font-bold text-slate-800">${escapeHtml(sub.name)}</span>
                        <span class="text-slate-400 text-[11px]">(${sub.credits} 学点)</span>
                    </label>
                `;
    container.appendChild(item);
  });
}

function toggleSelectAllImportSubjects() {
  const checkboxes = document.querySelectorAll('input[name="import-sub-item"]');
  if (checkboxes.length === 0) return;
  const allChecked = Array.from(checkboxes).every(cb => cb.checked);
  checkboxes.forEach(cb => cb.checked = !allChecked);
}

function deleteSubject(id) {
  const sub = state.subjects.find(s => s.id === id);
  showConfirmModal("删除学科", `确定要删除“${sub ? sub.name : '该学科'}”吗？`, () => {
    state.subjects = state.subjects.filter(s => s.id !== id);
    saveState();
    renderTable();
    showToast("学科已删除", "info");
  });
}

function toggleWeightCollapse() {
  const content = document.getElementById('weight-collapse-content');
  const arrow = document.getElementById('weight-arrow-icon');
  content.classList.toggle('hidden');
  arrow.classList.toggle('rotate-180');
}

function openSettingsModal() {
  document.getElementById('global-w-cw').value = DEFAULT_WEIGHTS.cw;
  document.getElementById('global-w-ass').value = DEFAULT_WEIGHTS.ass;
  document.getElementById('global-w-exam').value = DEFAULT_WEIGHTS.exam;

  document.getElementById('weight-collapse-content').classList.add('hidden');
  document.getElementById('weight-arrow-icon').classList.remove('rotate-180');

  validateGlobalWeightSum();
  document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
}

function validateGlobalWeightSum() {
  const cw = Number(document.getElementById('global-w-cw').value) || 0;
  const ass = Number(document.getElementById('global-w-ass').value) || 0;
  const exam = Number(document.getElementById('global-w-exam').value) || 0;
  const sum = cw + ass + exam;

  const previewBadge = document.getElementById('weight-preview-badge');
  const sumValSpan = document.getElementById('global-weight-sum-val');
  const sumBar = document.getElementById('global-weight-sum-bar');

  previewBadge.innerText = `${cw} / ${ass} / ${exam}`;
  sumValSpan.innerText = `${sum}%`;

  if (sum === 100) {
    sumBar.className = "p-2 rounded-lg text-xs flex justify-between items-center bg-emerald-50 text-emerald-800 border border-emerald-200";
  } else {
    sumBar.className = "p-2 rounded-lg text-xs flex justify-between items-center bg-amber-50 text-amber-800 border border-amber-200";
  }
  return sum === 100;
}

function toggleWeightedStateInModal() {
  const isWeighted = document.getElementById('edit-is-weighted').checked;
  const finalScoreInput = document.getElementById('edit-final-score');
  const wInputs = [ 'edit-w-cw', 'edit-w-ass', 'edit-w-exam' ];

  finalScoreInput.disabled = isWeighted;
  if (isWeighted) {
    finalScoreInput.classList.add('bg-slate-100', 'text-slate-400', 'cursor-not-allowed');
    finalScoreInput.classList.remove('bg-slate-50');
    finalScoreInput.placeholder = "已开启权重占比，系统将自动计算";
  } else {
    finalScoreInput.classList.remove('bg-slate-100', 'text-slate-400', 'cursor-not-allowed');
    finalScoreInput.classList.add('bg-slate-50');
    finalScoreInput.placeholder = "0-100 或 -";
  }

  wInputs.forEach(id => {
    const input = document.getElementById(id);
    input.disabled = !isWeighted;
    if (!isWeighted) {
      input.classList.add('bg-slate-100', 'text-slate-400', 'cursor-not-allowed');
      input.classList.remove('bg-slate-50');
    } else {
      input.classList.remove('bg-slate-100', 'text-slate-400', 'cursor-not-allowed');
      input.classList.add('bg-slate-50');
    }
  });

  const sumBar = document.getElementById('weight-sum-bar');
  if (!isWeighted) {
    sumBar.classList.add('opacity-40', 'pointer-events-none');
  } else {
    sumBar.classList.remove('opacity-40', 'pointer-events-none');
    validateWeightSumModal();
  }
}

function openSubjectModal(subjectId) {
  const subject = state.subjects.find(s => s.id === subjectId);
  if (!subject) return;

  document.getElementById('edit-subject-id').value = subjectId;
  document.getElementById('edit-name').value = subject.name;
  document.getElementById('edit-credits').value = subject.credits;

  const isWeighted = subject.isWeighted !== undefined ? subject.isWeighted : true;
  document.getElementById('edit-is-weighted').checked = isWeighted;

  document.getElementById('edit-final-score').value = isDashVal(subject.finalScore) ? '-' : subject.finalScore;
  document.getElementById('edit-cw').value = isDashVal(subject.coursework) ? '-' : subject.coursework;
  document.getElementById('edit-ass').value = isDashVal(subject.assessment) ? '-' : subject.assessment;
  document.getElementById('edit-exam').value = isDashVal(subject.exam) ? '-' : subject.exam;

  const w = subject.weights || DEFAULT_WEIGHTS;
  document.getElementById('edit-w-cw').value = w.cw;
  document.getElementById('edit-w-ass').value = w.ass;
  document.getElementById('edit-w-exam').value = w.exam;

  toggleWeightedStateInModal();
  document.getElementById('subject-modal').classList.remove('hidden');
}

function closeSubjectModal() {
  document.getElementById('subject-modal').classList.add('hidden');
}

function validateWeightSumModal() {
  const cw = Number(document.getElementById('edit-w-cw').value) || 0;
  const ass = Number(document.getElementById('edit-w-ass').value) || 0;
  const exam = Number(document.getElementById('edit-w-exam').value) || 0;
  const sum = cw + ass + exam;

  const sumValSpan = document.getElementById('weight-sum-val');
  const sumBar = document.getElementById('weight-sum-bar');
  sumValSpan.innerText = `${sum}%`;

  if (sum === 100) {
    sumBar.className = "mt-2 p-2 rounded-xl text-xs flex justify-between items-center bg-emerald-50 text-emerald-800 border border-emerald-200";
  } else {
    sumBar.className = "mt-2 p-2 rounded-xl text-xs flex justify-between items-center bg-amber-50 text-amber-800 border border-amber-200";
  }
  return sum === 100;
}

function resetDefaultWeightInModal() {
  document.getElementById('edit-w-cw').value = DEFAULT_WEIGHTS.cw;
  document.getElementById('edit-w-ass').value = DEFAULT_WEIGHTS.ass;
  document.getElementById('edit-w-exam').value = DEFAULT_WEIGHTS.exam;
  validateWeightSumModal();
}

function parseScoreInput(val) {
  const str = String(val).trim();
  if (str === '-' || str === '') return '-';
  const num = parseFloat(str);
  if (isNaN(num) || num < 0 || num > 100) return null;
  return num;
}

function populateSubjectFilterDropdown() {
  const select = document.getElementById('chart-filter-sub');
  const currentGradeFilter = document.getElementById('chart-filter-grade').value;
  const currentSemFilter = document.getElementById('chart-filter-sem').value;

  let filtered = state.subjects;
  if (currentGradeFilter !== 'all') {
    filtered = filtered.filter(s => s.grade === currentGradeFilter);
  }
  if (currentSemFilter !== 'all') {
    filtered = filtered.filter(s => s.semester === parseInt(currentSemFilter));
  }

  select.innerHTML = '<option value="all">全部学科</option>';
  filtered.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.innerText = `${s.name} (${s.grade} - Sem ${s.semester})`;
    select.appendChild(opt);
  });
}

function updateAnalyticsView() {
  const gradeFilter = document.getElementById('chart-filter-grade').value;
  const semFilter = document.getElementById('chart-filter-sem').value;
  const subFilter = document.getElementById('chart-filter-sub').value;

  let targetSubjects = state.subjects;
  if (gradeFilter !== 'all') targetSubjects = targetSubjects.filter(s => s.grade === gradeFilter);
  if (semFilter !== 'all') targetSubjects = targetSubjects.filter(s => s.semester === parseInt(semFilter));
  if (subFilter !== 'all') targetSubjects = targetSubjects.filter(s => s.id === subFilter);

  const validSubjects = targetSubjects.filter(s => calculateSubjectScore(s) !== null);

  if (validSubjects.length > 0) {
    let highest = validSubjects[ 0 ];
    let lowest = validSubjects[ 0 ];
    let totalScores = 0;

    validSubjects.forEach(s => {
      const sc = calculateSubjectScore(s);
      totalScores += sc;
      if (sc > calculateSubjectScore(highest)) highest = s;
      if (sc < calculateSubjectScore(lowest)) lowest = s;
    });

    document.getElementById('stat-highest-name').innerText = highest.name;
    document.getElementById('stat-highest-score').innerText = calculateSubjectScore(highest);

    document.getElementById('stat-lowest-name').innerText = lowest.name;
    document.getElementById('stat-lowest-score').innerText = calculateSubjectScore(lowest);

    const avg = totalScores / validSubjects.length;
    document.getElementById('stat-filtered-avg').innerText = avg.toFixed(2);
    document.getElementById('stat-filtered-count').innerText = `基于 ${validSubjects.length} 门有效学科数据`;
  } else {
    document.getElementById('stat-highest-name').innerText = "-";
    document.getElementById('stat-highest-score').innerText = "-";
    document.getElementById('stat-lowest-name').innerText = "-";
    document.getElementById('stat-lowest-score').innerText = "-";
    document.getElementById('stat-filtered-avg').innerText = "0.00";
    document.getElementById('stat-filtered-count').innerText = "暂无有效数据";
  }

  renderMainBarChart(targetSubjects, gradeFilter, semFilter);
  renderDistributionPieChart(targetSubjects);
}

function renderMainBarChart(subjects, gradeFilter, semFilter) {
  const ctx = document.getElementById('mainBarChart').getContext('2d');
  if (mainBarChartInstance) mainBarChartInstance.destroy();

  const validSubjects = subjects.filter(s => calculateSubjectScore(s) !== null);
  const labels = validSubjects.map(s => `${s.name} (${s.grade})`);
  const scores = validSubjects.map(s => calculateSubjectScore(s));

  let benchmarkValue = 0;
  const targetGrade = gradeFilter !== 'all' ? gradeFilter : state.activeGrade;

  if (semFilter === '1') benchmarkValue = getSemesterStats(targetGrade, 1).avg;
  else if (semFilter === '2') benchmarkValue = getSemesterStats(targetGrade, 2).avg;
  else benchmarkValue = getYearlyAverage(targetGrade);

  const benchmarkData = validSubjects.map(() => benchmarkValue);

  document.getElementById('bar-chart-subtitle').innerText = gradeFilter === 'all' ? '跨年级全视角' : `${gradeFilter || '指定年级'} 视角`;

  mainBarChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [
        {
          label: '学科加权得分',
          data: scores,
          backgroundColor: scores.map(s => getScoreColorConfig(s).hex),
          borderRadius: 8,
          order: 2
        },
        {
          label: `基准线 (${benchmarkValue.toFixed(2)})`,
          data: benchmarkData,
          type: 'line',
          borderColor: 'rgba(244, 63, 94, 0.9)',
          borderWidth: 2,
          borderDash: [ 5, 5 ],
          pointRadius: 0,
          fill: false,
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top', labels: { font: { family: 'Inter', size: 12 } } },
        tooltip: {
          callbacks: {
            label: function(context) {
              const score = context.raw;
              const cfg = getScoreColorConfig(score);
              return `${context.dataset.label}: ${score} 分 (${cfg.label})`;
            }
          }
        }
      },
      scales: {
        y: { beginAtZero: true, max: 100, grid: { color: '#f1f5f9' } },
        x: { grid: { display: false } }
      }
    }
  });
}

function renderDistributionPieChart(subjects) {
  const ctx = document.getElementById('distributionPieChart').getContext('2d');
  if (distributionPieChartInstance) distributionPieChartInstance.destroy();

  let excellent = 0, medium = 0, fail = 0;
  subjects.forEach(s => {
    const sc = calculateSubjectScore(s);
    if (sc !== null) {
      if (sc >= 80) excellent++;
      else if (sc >= 60) medium++;
      else fail++;
    }
  });

  distributionPieChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: [ '优秀 (≥80)', '中等 (60-79)', '不及格 (<60)' ],
      datasets: [ {
        data: [ excellent, medium, fail ],
        backgroundColor: [ '#10b981', '#3b82f6', '#f43f5e' ],
        borderWidth: 3,
        borderColor: '#ffffff'
      } ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      cutout: '70%'
    }
  });
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  let bgClass = 'bg-slate-800 text-white';
  if (type === 'success') bgClass = 'bg-emerald-600 text-white';
  if (type === 'warning') bgClass = 'bg-amber-600 text-white';

  toast.className = `pointer-events-auto flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-xs font-semibold transition-all duration-300 transform translate-y-2 opacity-0 ${bgClass}`;
  toast.innerHTML = `<span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => toast.classList.remove('translate-y-2', 'opacity-0'), 10);
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

let pendingConfirmAction = null;
function showConfirmModal(title, msg, onConfirm) {
  document.getElementById('confirm-modal-title').innerText = title;
  document.getElementById('confirm-modal-msg').innerText = msg;
  pendingConfirmAction = onConfirm;
  document.getElementById('confirm-modal').classList.remove('hidden');
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

window.onload = function() {
  loadState();
  renderTable();

  document.getElementById('confirm-modal-cancel').onclick = () => {
    document.getElementById('confirm-modal').classList.add('hidden');
    pendingConfirmAction = null;
  };
  document.getElementById('confirm-modal-action').onclick = () => {
    if (pendingConfirmAction) pendingConfirmAction();
    document.getElementById('confirm-modal').classList.add('hidden');
    pendingConfirmAction = null;
  };

  document.getElementById('import-subjects-form').onsubmit = (e) => {
    e.preventDefault();
    const checkedBoxes = document.querySelectorAll('input[name="import-sub-item"]:checked');

    if (checkedBoxes.length === 0) {
      showToast("请至少勾选一门要导入的学科", "warning");
      return;
    }

    let importedCount = 0;
    checkedBoxes.forEach(cb => {
      const sourceSubId = cb.value;
      const sourceSub = state.subjects.find(s => s.id === sourceSubId);

      if (sourceSub) {
        const newId = 'sub_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
        state.subjects.push({
          id: newId,
          grade: state.activeGrade,
          semester: state.activeSemester,
          name: sourceSub.name,
          credits: sourceSub.credits,
          finalScore: '-',
          coursework: '-',
          assessment: '-',
          exam: '-',
          starred: false,
          isWeighted: sourceSub.isWeighted !== undefined ? sourceSub.isWeighted : true,
          weights: sourceSub.weights ? { ...sourceSub.weights } : { ...DEFAULT_WEIGHTS }
        });
        importedCount++;
      }
    });

    saveState();
    renderTable();
    closeImportSubjectsModal();
    showToast(`成功将 ${importedCount} 门学科导入到【${state.activeGrade} - Sem ${state.activeSemester}】！`, "success");
  };

  [ 'global-w-cw', 'global-w-ass', 'global-w-exam' ].forEach(id => {
    document.getElementById(id).oninput = validateGlobalWeightSum;
  });

  document.getElementById('settings-form').onsubmit = (e) => {
    e.preventDefault();
    if (!validateGlobalWeightSum()) {
      showToast("默认权重占比之和必须等于 100%", "warning");
      return;
    }
    DEFAULT_WEIGHTS = {
      cw: Number(document.getElementById('global-w-cw').value),
      ass: Number(document.getElementById('global-w-ass').value),
      exam: Number(document.getElementById('global-w-exam').value)
    };

    const applyAll = document.getElementById('apply-to-existing-subjects').checked;
    if (applyAll) {
      state.subjects.forEach(s => {
        s.weights = { ...DEFAULT_WEIGHTS };
      });
    }

    saveState();
    renderTable();
    closeSettingsModal();
    showToast("系统设置更新成功！", "success");
  };

  [ 'edit-w-cw', 'edit-w-ass', 'edit-w-exam' ].forEach(id => {
    document.getElementById(id).oninput = validateWeightSumModal;
  });

  document.getElementById('subject-form').onsubmit = (e) => {
    e.preventDefault();

    const isWeighted = document.getElementById('edit-is-weighted').checked;

    const parsedFinal = parseScoreInput(document.getElementById('edit-final-score').value);
    const parsedCw = parseScoreInput(document.getElementById('edit-cw').value);
    const parsedAss = parseScoreInput(document.getElementById('edit-ass').value);
    const parsedExam = parseScoreInput(document.getElementById('edit-exam').value);

    if (!isWeighted && parsedFinal === null) {
      showToast("最后得分请输入 0-100 的有效数字或无成绩符号 '-'", "warning");
      return;
    }

    if (parsedCw === null || parsedAss === null || parsedExam === null) {
      showToast("成绩请输入 0-100 的有效数字或无成绩符号 '-'", "warning");
      return;
    }

    if (isWeighted && !validateWeightSumModal()) {
      showToast("三种权重占比之和必须等于 100%", "warning");
      return;
    }

    const subjectId = document.getElementById('edit-subject-id').value;
    const subject = state.subjects.find(s => s.id === subjectId);
    if (subject) {
      subject.name = document.getElementById('edit-name').value.trim();
      subject.credits = parseFloat(document.getElementById('edit-credits').value) || 0;
      subject.isWeighted = isWeighted;

      subject.finalScore = parsedFinal;
      subject.coursework = parsedCw;
      subject.assessment = parsedAss;
      subject.exam = parsedExam;

      subject.weights = {
        cw: Number(document.getElementById('edit-w-cw').value),
        ass: Number(document.getElementById('edit-w-ass').value),
        exam: Number(document.getElementById('edit-w-exam').value)
      };

      saveState();
      renderTable();
      closeSubjectModal();
      showToast("学科数据修改成功！", "success");
    }
  };
};