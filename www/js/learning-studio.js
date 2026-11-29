/**
 * LZHCard - 多領域字卡系統、六大核心模式引擎、我的考試、AI 預覽製卡與首次個人化設定 (js/learning-studio.js)
 * 100% 向後相容既有語言單字系統與 FSRS 記憶演算法，絕不覆蓋既有使用者設定與資料。
 */
(function (global) {
  'use strict';

  const DOMAIN_OPTIONS = [
    { id: 'language', label: '語言學習（英文/日文/韓文等）', icon: 'fa-language', color: 'indigo', desc: '保留原有單字卡、測驗與 FSRS 複習' },
    { id: 'math', label: '數學', icon: 'fa-square-root-variable', color: 'blue', desc: '公式填空、多步驟計算與定理辨析' },
    { id: 'science', label: '自然科學（物理/化學/生物）', icon: 'fa-atom', color: 'emerald', desc: '多欄位、實驗情境與構造圖遮罩' },
    { id: 'medicine', label: '醫學與解剖學', icon: 'fa-stethoscope', color: 'rose', desc: '解剖圖遮罩、肌肉起止點多欄位與鑑別診斷' },
    { id: 'law', label: '法律', icon: 'fa-scale-balanced', color: 'amber', desc: '法條漸進式填空、構成要件與爭點比較' },
    { id: 'history', label: '歷史', icon: 'fa-landmark', color: 'orange', desc: '年代脈絡階層樹、事件多欄位與因果比較' },
    { id: 'geography', label: '地理', icon: 'fa-earth-asia', color: 'teal', desc: '地圖遮罩、氣候與區域階層知識' },
    { id: 'programming', label: '程式設計', icon: 'fa-code', color: 'violet', desc: '語法填空、除錯情境與語法差異辨析' },
    { id: 'certification', label: '專業證照考試', icon: 'fa-certificate', color: 'cyan', desc: '法規條文填空、實務情境與錯題特訓' },
    { id: 'custom', label: '其他自訂領域', icon: 'fa-layer-group', color: 'slate', desc: '自由定義欄位與記憶方式' }
  ];

  const MODE_META = {
    multi_field: { label: '模式 A：多欄位自訂模板', short: '多欄位', icon: 'fa-table-columns', desc: '固定屬性知識，支援正反向抽考與折疊提示' },
    image_occlusion: { label: '模式 B：圖片遮罩', short: '圖片遮罩', icon: 'fa-image', desc: '上傳解剖圖/地圖/電路圖，拖曳建立多個獨立遮罩考題' },
    cloze: { label: '模式 C：漸進式填空', short: '漸進填空', icon: 'fa-highlighter', desc: '支援 {{c1::答案::提示}} 多填空自動拆題' },
    hierarchy_tag: { label: '模式 D：階層標籤與提示', short: '階層知識', icon: 'fa-sitemap', desc: '多層分類樹、前置/關聯知識與預設折疊延伸詳解' },
    scenario_problem: { label: '模式 E：情境應用與問題解決', short: '情境解題', icon: 'fa-brain', desc: '完整問題情境、推導輸入、分步詳解與關鍵觀念' },
    comparison_diagnosis: { label: '模式 F：比較辨析與錯誤診斷', short: '比較診斷', icon: 'fa-code-compare', desc: '易混淆概念對比、辨識依據、常見陷阱與情境判斷' }
  };

  const GOAL_OPTIONS = [
    { id: 'school', label: '學校課業與段考／期末考', icon: 'fa-school' },
    { id: 'exam', label: '升學大考／國考／研究所', icon: 'fa-award' },
    { id: 'language', label: '語言檢定與外語實力提升', icon: 'fa-earth-americas' },
    { id: 'professional', label: '專業證照與職場技能進修', icon: 'fa-briefcase' },
    { id: 'mixed', label: '跨領域自主學習（混合型）', icon: 'fa-compass' }
  ];

  const state = {
    initialized: false,
    onboardingStatus: null,
    preferences: {},
    subjects: [],
    exams: [],
    notes: [],
    activeTab: 'subjects',
    selectedSubjectId: '',
    selectedExamId: '',
    selectedMode: 'multi_field',
    selectedTagFilter: '',
    // Wizard state
    wizardStep: 1,
    wizardForceReconfigure: false,
    wizardDraft: {
      learningGoal: 'mixed',
      domains: ['language'],
      customDomainName: '',
      hasUpcomingExam: false,
      examName: '',
      examSubject: '',
      examDate: '',
      preferredModes: ['multi_field', 'cloze'],
      dailyMinutes: 20
    },
    // Mode A dynamic fields
    mfRows: [
      { key: '概念', value: '', foldable: false, isHint: false },
      { key: '核心重點', value: '', foldable: false, isHint: false },
      { key: '補充說明', value: '', foldable: true, isHint: false }
    ],
    // Mode B Image Occlusion canvas editor state
    occImageDataUrl: '',
    occMasks: [],
    occDrawing: false,
    occStartX: 0,
    occStartY: 0,
    occCurrentRect: null,
    // AI Preview state
    aiPreview: null,
    aiSelectedIds: new Set(),
    // Review session state
    reviewQueue: [],
    reviewIndex: 0,
    reviewRevealed: false,
    reviewShowHint: false,
    reviewShowExtended: false,
    reviewTitle: ''
  };

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(msg, type) {
    if (typeof global.showToast === 'function') {
      global.showToast(msg, type || 'info');
    } else {
      console.log('[LearningStudio]', msg);
    }
  }

  function hasLocalLegacyData() {
    try {
      const rawDecks = localStorage.getItem('flashcards_decks');
      if (rawDecks) {
        const parsed = JSON.parse(rawDecks);
        if (Array.isArray(parsed) && parsed.length > 0) return true;
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) return true;
      }
      if (localStorage.getItem('lzhcard_onboarding_completed') === 'true') return true;
      if (localStorage.getItem('lzhcard_onboarding_v2_done') === 'true') return true;
    } catch (_) {}
    return false;
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const target = new Date(dateStr + 'T00:00:00');
    if (Number.isNaN(target.getTime())) return null;
    const diff = Math.ceil((target.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
    return diff;
  }

  // =========================================================================
  // 1. Server-Authoritative Init & First-Time Personalization Guardrail
  // =========================================================================
  async function syncAndRenderHome(options) {
    const opts = options || {};
    if (!global.LzhApi || !global.LzhApi.learning) {
      renderHomeHub();
      return;
    }
    const token = await global.LzhApi.getAuthToken();
    if (!token) {
      renderHomeHub();
      return;
    }
    try {
      const [obRes, subRes, examRes] = await Promise.all([
        global.LzhApi.learning.onboardingStatus().catch(() => null),
        global.LzhApi.learning.subjects().catch(() => null),
        global.LzhApi.learning.exams().catch(() => null)
      ]);

      if (obRes && obRes.ok) {
        state.onboardingStatus = obRes;
        state.preferences = obRes.preferences || {};
      }
      if (subRes && subRes.ok) {
        state.subjects = Array.isArray(subRes.subjects) ? subRes.subjects : [];
      }
      if (examRes && examRes.ok) {
        state.exams = Array.isArray(examRes.exams) ? examRes.exams : [];
      }
      state.initialized = true;
      renderHomeHub();

      // STRICT Guardrail: ONLY show first-time personalization for genuinely new users
      if (
        opts.checkOnboarding &&
        obRes &&
        obRes.ok &&
        obRes.needsOnboarding === true &&
        obRes.isExistingUser === false &&
        !hasLocalLegacyData()
      ) {
        openPersonalizationWizard(false);
      }
    } catch (err) {
      console.warn('[LearningStudio] 初始化同步略過：', err && err.message ? err.message : err);
      renderHomeHub();
    }
  }

  // =========================================================================
  // 2. Dynamic Home Learning Hub (#homeLearningHubContainer)
  // =========================================================================
  function renderHomeHub() {
    const container = document.getElementById('homeLearningHubContainer');
    if (!container) return;

    const prefs = state.preferences || {};
    const order = Array.isArray(prefs.homeModules) && prefs.homeModules.length > 0
      ? prefs.homeModules
      : ['knowledge', 'exams', 'ai_studio'];
    const totalDueKnowledge = state.subjects.reduce((acc, s) => acc + (Number(s.due_count) || 0), 0);
    const totalSubjects = state.subjects.length;
    const totalExams = state.exams.length;
    const nextExam = state.exams.find((e) => e.exam_date) || state.exams[0] || null;
    const nextExamDays = nextExam && nextExam.exam_date ? daysUntil(String(nextExam.exam_date).slice(0, 10)) : null;
    const dailyMin = Number(prefs.dailyMinutes) || 0;
    const sugNew = Number(prefs.suggestedNewCards) || 0;
    const sugRev = Number(prefs.suggestedReviewCards) || 0;

    const cardMap = {
      knowledge: `
        <div onclick="LearningStudio.openWorkspace('subjects')" role="button" tabindex="0" class="group cursor-pointer p-4 bg-white dark:bg-slate-800 hover:bg-emerald-50/50 dark:hover:bg-slate-700/60 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-2">
            <div class="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-300 flex items-center justify-center text-lg">
              <i class="fa-solid fa-layer-group"></i>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              ${totalSubjects > 0 ? `${totalSubjects} 科目 · ${totalDueKnowledge} 待複習` : '六大專業模式'}
            </span>
          </div>
          <div>
            <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">專業知識學習</h4>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">數學、物理、醫學、法律、程式等六大字卡與圖片遮罩</p>
          </div>
        </div>`,
      exams: `
        <div onclick="LearningStudio.openWorkspace('exams')" role="button" tabindex="0" class="group cursor-pointer p-4 bg-white dark:bg-slate-800 hover:bg-amber-50/50 dark:hover:bg-slate-700/60 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-2">
            <div class="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300 flex items-center justify-center text-lg">
              <i class="fa-solid fa-calendar-check"></i>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              ${nextExam ? (nextExamDays !== null && nextExamDays >= 0 ? `倒數 ${nextExamDays} 天` : `${totalExams} 個專案`) : '獨立考試專案'}
            </span>
          </div>
          <div>
            <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">我的考試${nextExam ? ` · ${esc(nextExam.name)}` : ''}</h4>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">獨立科目進度、考試倒數與專屬錯題特訓本</p>
          </div>
        </div>`,
      ai_studio: `
        <div onclick="LearningStudio.openWorkspace('ai')" role="button" tabindex="0" class="group cursor-pointer p-4 bg-white dark:bg-slate-800 hover:bg-indigo-50/50 dark:hover:bg-slate-700/60 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-2">
            <div class="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 flex items-center justify-center text-lg">
              <i class="fa-solid fa-wand-magic-sparkles"></i>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              預覽確認入庫
            </span>
          </div>
          <div>
            <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">AI 智慧製卡</h4>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">貼上教材、公式或筆記，AI 自動拆解考點並檢查重複</p>
          </div>
        </div>`
    };

    const renderedKeys = [];
    order.forEach((k) => {
      if (cardMap[k] && !renderedKeys.includes(k)) renderedKeys.push(k);
    });
    ['knowledge', 'exams', 'ai_studio'].forEach((k) => {
      if (!renderedKeys.includes(k)) renderedKeys.push(k);
    });

    const dailyBanner = dailyMin > 0
      ? `<div class="flex items-center justify-between flex-wrap gap-2 px-3.5 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
           <span><i class="fa-solid fa-bullseye text-brand-500 mr-1.5"></i>個人化建議（每日 ${dailyMin} 分鐘）：新卡約 <strong>${sugNew}</strong> 張、複習約 <strong>${sugRev}</strong> 張（不更動 FSRS 演算法）</span>
           <button type="button" onclick="LearningStudio.openPersonalizationWizard(true)" class="text-brand-600 dark:text-brand-400 font-bold hover:underline">調整學習偏好</button>
         </div>`
      : `<div class="flex items-center justify-between flex-wrap gap-2 px-3.5 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
           <span><i class="fa-solid fa-sparkles text-brand-500 mr-1.5"></i>已擴充多領域專業字卡、圖片遮罩、獨立考試專案與 AI 製卡</span>
           <button type="button" onclick="LearningStudio.openPersonalizationWizard(true)" class="text-brand-600 dark:text-brand-400 font-bold hover:underline">自訂個人化首頁</button>
         </div>`;

    container.innerHTML = `
      <div class="max-w-2xl mx-auto space-y-3 pt-2">
        ${dailyBanner}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          ${renderedKeys.map((k) => cardMap[k]).join('')}
        </div>
      </div>`;
  }

  // =========================================================================
  // 3. 5-Step Personalization Wizard Modal
  // =========================================================================
  function ensureModalRoot(id) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = 'fixed inset-0 z-[90] hidden items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto';
      document.body.appendChild(el);
    }
    return el;
  }

  function openPersonalizationWizard(forceReconfigure) {
    state.wizardForceReconfigure = Boolean(forceReconfigure);
    state.wizardStep = 1;
    const prefs = state.preferences || {};
    state.wizardDraft = {
      learningGoal: prefs.learningGoal || 'mixed',
      domains: Array.isArray(prefs.domains) && prefs.domains.length > 0 ? [...prefs.domains] : ['language'],
      customDomainName: '',
      hasUpcomingExam: Boolean(prefs.hasUpcomingExam),
      examName: '',
      examSubject: '',
      examDate: '',
      preferredModes: Array.isArray(prefs.preferredModes) && prefs.preferredModes.length > 0
        ? [...prefs.preferredModes]
        : ['multi_field', 'cloze'],
      dailyMinutes: Number(prefs.dailyMinutes) || 20
    };
    const modal = ensureModalRoot('lzhPersonalizationModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    renderWizard();
  }

  function closePersonalizationWizard() {
    const modal = document.getElementById('lzhPersonalizationModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  function renderWizard() {
    const modal = ensureModalRoot('lzhPersonalizationModal');
    const step = state.wizardStep;
    const d = state.wizardDraft;
    const progressPct = Math.round((step / 5) * 100);

    let bodyHtml = '';
    if (step === 1) {
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">你的主要學習目標是什麼？</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">我們會依照你的目標安排最順手的首頁入口，所有功能日後都可自由切換。</p>
        <div class="space-y-2 pt-2">
          ${GOAL_OPTIONS.map((g) => `
            <button type="button" onclick="LearningStudio._setWizardField('learningGoal','${g.id}')" class="w-full p-3 rounded-xl border text-left flex items-center gap-3 transition ${d.learningGoal === g.id ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60'}">
              <i class="fa-solid ${g.icon} w-5 text-center"></i>
              <span class="text-sm font-bold">${esc(g.label)}</span>
            </button>`).join('')}
        </div>`;
    } else if (step === 2) {
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">你想學習哪些領域？（可多選）</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">不同領域會自動配置專屬字卡模板，語言學習則完整沿用原有單字系統。</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 max-h-72 overflow-y-auto pr-1">
          ${DOMAIN_OPTIONS.map((dom) => {
            const active = d.domains.includes(dom.id);
            return `
              <button type="button" onclick="LearningStudio._toggleWizardArray('domains','${dom.id}')" class="p-2.5 rounded-xl border text-left transition ${active ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60'}">
                <div class="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white">
                  <i class="fa-solid ${dom.icon} text-brand-500"></i>
                  <span>${esc(dom.label)}</span>
                </div>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">${esc(dom.desc)}</p>
              </button>`;
          }).join('')}
        </div>
        ${d.domains.includes('custom') ? `
          <input type="text" value="${esc(d.customDomainName)}" oninput="LearningStudio._setWizardField('customDomainName', this.value, true)" placeholder="輸入自訂領域名稱（例如：經濟學、音樂理論）" class="w-full mt-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">` : ''}`;
    } else if (step === 3) {
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">近期是否有要準備的考試？（選填）</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">開啟後會自動建立獨立考試專案、倒數計時與專屬錯題本。</p>
        <div class="flex gap-2 pt-2">
          <button type="button" onclick="LearningStudio._setWizardField('hasUpcomingExam', true)" class="flex-1 py-2.5 rounded-xl border font-bold text-xs ${d.hasUpcomingExam ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}">有，幫我建立考試專案</button>
          <button type="button" onclick="LearningStudio._setWizardField('hasUpcomingExam', false)" class="flex-1 py-2.5 rounded-xl border font-bold text-xs ${!d.hasUpcomingExam ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}">暫時沒有</button>
        </div>
        ${d.hasUpcomingExam ? `
          <div class="space-y-2.5 pt-3">
            <input type="text" value="${esc(d.examName)}" oninput="LearningStudio._setWizardField('examName', this.value, true)" placeholder="考試名稱（例：2027 學測英文、普通物理期末考、日文 N2）" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input type="text" value="${esc(d.examSubject)}" oninput="LearningStudio._setWizardField('examSubject', this.value, true)" placeholder="主要科目（選填）" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
              <input type="date" value="${esc(d.examDate)}" onchange="LearningStudio._setWizardField('examDate', this.value, true)" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            </div>
          </div>` : ''}`;
    } else if (step === 4) {
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">偏好哪幾種字卡學習模式？（可多選）</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">可自由組合，日後新增卡片時仍能隨時切換六大模式。</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
          ${Object.entries(MODE_META).map(([mId, m]) => {
            const active = d.preferredModes.includes(mId);
            return `
              <button type="button" onclick="LearningStudio._toggleWizardArray('preferredModes','${mId}')" class="p-2.5 rounded-xl border text-left transition ${active ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'}">
                <div class="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white">
                  <i class="fa-solid ${m.icon} text-brand-500"></i>
                  <span>${esc(m.label)}</span>
                </div>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">${esc(m.desc)}</p>
              </button>`;
          }).join('')}
        </div>`;
    } else {
      const sugNew = Math.max(5, Math.min(60, Math.round(d.dailyMinutes * 0.6)));
      const sugRev = Math.max(15, Math.min(240, Math.round(d.dailyMinutes * 2.2)));
      const domainLabels = d.domains.map((id) => (DOMAIN_OPTIONS.find((x) => x.id === id) || {}).label || id);
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">每日可用時間與個人化摘要</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">每日時間僅作為建議新卡與複習量，絕不更動底層 FSRS 排程演算法。</p>
        <div class="flex flex-wrap gap-2 pt-2">
          ${[10, 20, 30, 45, 60].map((m) => `
            <button type="button" onclick="LearningStudio._setWizardField('dailyMinutes', ${m})" class="px-3.5 py-2 rounded-xl border font-bold text-xs ${d.dailyMinutes === m ? 'border-brand-500 bg-brand-600 text-white' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}">${m} 分鐘</button>`).join('')}
        </div>
        <div class="mt-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
          <div class="font-extrabold text-slate-900 dark:text-white mb-1"><i class="fa-solid fa-clipboard-check text-emerald-500 mr-1.5"></i>即將為你建立的個人化學習環境：</div>
          <div>• 學習領域：<strong>${esc(domainLabels.join('、'))}</strong></div>
          <div>• 偏好模式：<strong>${esc(d.preferredModes.map((m) => (MODE_META[m] || {}).short || m).join('、'))}</strong></div>
          ${d.hasUpcomingExam && d.examName ? `<div>• 考試專案：<strong>${esc(d.examName)}</strong>${d.examDate ? `（${esc(d.examDate)}）` : ''}</div>` : ''}
          <div>• 每日建議量：新卡約 <strong>${sugNew}</strong> 張、複習約 <strong>${sugRev}</strong> 張</div>
        </div>`;
    }

    modal.innerHTML = `
      <div class="w-full max-w-xl bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div class="px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
          <div class="text-xs font-extrabold text-brand-600 dark:text-brand-400">個人化學習設定 · 步驟 ${step} / 5</div>
          <button type="button" onclick="LearningStudio.skipWizard()" class="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold">略過</button>
        </div>
        <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-700">
          <div class="h-full bg-brand-500 transition-all duration-300" style="width:${progressPct}%"></div>
        </div>
        <div class="p-5 space-y-2">${bodyHtml}</div>
        <div class="px-5 py-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2">
          <button type="button" onclick="LearningStudio._wizardPrev()" class="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-600 dark:text-slate-300 ${step === 1 ? 'invisible' : ''}">上一步</button>
          ${step < 5
            ? `<button type="button" onclick="LearningStudio._wizardNext()" class="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold shadow-sm">下一步</button>`
            : `<button type="button" onclick="LearningStudio.submitWizard()" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm"><i class="fa-solid fa-check mr-1"></i>完成並套用設定</button>`}
        </div>
      </div>`;
  }

  async function submitWizard() {
    try {
      const payload = Object.assign({}, state.wizardDraft, {
        forceReconfigure: state.wizardForceReconfigure
      });
      if (global.LzhApi && global.LzhApi.learning) {
        const res = await global.LzhApi.learning.completeOnboarding(payload);
        if (res && res.ok) {
          state.preferences = res.preferences || state.preferences;
        }
      }
      if (typeof global.markOnboardingSetupSeen === 'function') {
        global.markOnboardingSetupSeen(true);
      }
      closePersonalizationWizard();
      toast('個人化學習環境已建立完成！', 'success');
      await syncAndRenderHome({ checkOnboarding: false });
    } catch (err) {
      toast('儲存個人化設定失敗：' + (err && err.message ? err.message : err), 'error');
    }
  }

  async function skipWizard() {
    try {
      if (!state.wizardForceReconfigure && global.LzhApi && global.LzhApi.learning) {
        await global.LzhApi.learning.completeOnboarding({
          domains: ['language'],
          preferredModes: ['multi_field', 'cloze'],
          dailyMinutes: 20,
          forceReconfigure: false
        }).catch(() => {});
      }
      if (typeof global.markOnboardingSetupSeen === 'function') {
        global.markOnboardingSetupSeen(true);
      }
    } finally {
      closePersonalizationWizard();
    }
  }

  // =========================================================================
  // 4. Unified Multi-Domain Workspace Modal (Subjects, 6 Modes, Exams, AI)
  // =========================================================================
  async function openWorkspace(tab) {
    state.activeTab = tab || 'subjects';
    const modal = ensureModalRoot('lzhLearningWorkspaceModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    renderWorkspace();
    await refreshWorkspaceData();
  }

  function closeWorkspace() {
    const modal = document.getElementById('lzhLearningWorkspaceModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  async function refreshWorkspaceData() {
    if (!global.LzhApi || !global.LzhApi.learning) return;
    try {
      const [subRes, examRes, noteRes] = await Promise.all([
        global.LzhApi.learning.subjects().catch(() => null),
        global.LzhApi.learning.exams().catch(() => null),
        global.LzhApi.learning.notes({
          ...(state.selectedSubjectId ? { subjectId: state.selectedSubjectId } : {}),
          ...(state.selectedExamId ? { examId: state.selectedExamId } : {}),
          ...(state.selectedTagFilter ? { tag: state.selectedTagFilter } : {})
        }).catch(() => null)
      ]);
      if (subRes && subRes.ok) state.subjects = subRes.subjects || [];
      if (examRes && examRes.ok) state.exams = examRes.exams || [];
      if (noteRes && noteRes.ok) state.notes = noteRes.notes || [];
      renderHomeHub();
      renderWorkspace();
    } catch (_) {}
  }

  function renderWorkspace() {
    const modal = ensureModalRoot('lzhLearningWorkspaceModal');
    const tabs = [
      { id: 'subjects', label: '科目與知識庫', icon: 'fa-layer-group' },
      { id: 'create', label: '六大模式製卡', icon: 'fa-plus-circle' },
      { id: 'exams', label: '我的考試', icon: 'fa-calendar-check' },
      { id: 'ai', label: 'AI 智慧製卡', icon: 'fa-wand-magic-sparkles' }
    ];

    let contentHtml = '';
    if (state.activeTab === 'subjects') contentHtml = renderSubjectsTab();
    else if (state.activeTab === 'create') contentHtml = renderCreateNoteTab();
    else if (state.activeTab === 'exams') contentHtml = renderExamsTab();
    else contentHtml = renderAiTab();

    modal.innerHTML = `
      <div class="w-full max-w-4xl max-h-[92vh] bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center text-sm"><i class="fa-solid fa-graduation-cap"></i></span>
            <div>
              <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">LZHCard 多領域學習工作室</h3>
              <p class="text-[11px] text-slate-500 dark:text-slate-400">完整相容 FSRS 記憶排程與原有語言單字系統</p>
            </div>
          </div>
          <button type="button" onclick="LearningStudio.closeWorkspace()" class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-200 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="px-4 py-2 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 flex gap-1.5 overflow-x-auto">
          ${tabs.map((t) => `
            <button type="button" onclick="LearningStudio._switchTab('${t.id}')" class="px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 transition ${state.activeTab === t.id ? 'bg-brand-600 text-white shadow-xs' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'}">
              <i class="fa-solid ${t.icon}"></i><span>${t.label}</span>
            </button>`).join('')}
        </div>
        <div class="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">${contentHtml}</div>
      </div>`;

    if (state.activeTab === 'create' && state.selectedMode === 'image_occlusion') {
      setTimeout(initOcclusionCanvas, 0);
    }
  }

  function renderSubjectsTab() {
    return `
      <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 flex flex-wrap gap-2 items-center">
        <select id="lsNewSubjDomain" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
          ${DOMAIN_OPTIONS.filter((d) => d.id !== 'language').map((d) => `<option value="${d.id}">${esc(d.label)}</option>`).join('')}
        </select>
        <input id="lsNewSubjName" type="text" placeholder="自訂科目名稱（例：普通物理、民法總則）" class="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
        <button type="button" onclick="LearningStudio.createSubject()" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>新增科目</button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${state.subjects.length === 0
          ? `<div class="col-span-full text-center py-8 text-xs text-slate-400">尚未建立專業科目，請從上方新增或透過個人化設定自動建立。</div>`
          : state.subjects.map((s) => `
            <div class="p-3.5 rounded-2xl border ${state.selectedSubjectId === s.id ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/30' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'} space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 flex items-center justify-center"><i class="fa-solid ${esc(s.icon || 'fa-book')}"></i></span>
                  <div class="min-w-0">
                    <div class="text-sm font-extrabold text-slate-900 dark:text-white truncate">${esc(s.name)}</div>
                    <div class="text-[11px] text-slate-500">${Number(s.card_count) || 0} 張卡 · ${Number(s.due_count) || 0} 待複習</div>
                  </div>
                </div>
                <button type="button" onclick="LearningStudio.deleteSubject('${s.id}')" class="text-slate-400 hover:text-rose-500 text-xs" title="刪除科目"><i class="fa-solid fa-trash"></i></button>
              </div>
              <div class="flex gap-1.5">
                <button type="button" onclick="LearningStudio.startReview({ subjectId: '${s.id}', title: '${esc(s.name)}' })" class="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold">開始 FSRS 複習</button>
                <button type="button" onclick="LearningStudio._selectSubjectForCreate('${s.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold">製卡</button>
              </div>
            </div>`).join('')}
      </div>

      <div class="space-y-2 pt-2">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <h4 class="text-xs font-extrabold text-slate-700 dark:text-slate-200">知識筆記與階層標籤篩選（${state.notes.length} 筆）</h4>
          <div class="flex gap-1.5">
            <input id="lsTagFilterInput" type="text" value="${esc(state.selectedTagFilter)}" placeholder="依階層標籤篩選（例：物理 / 力學）" class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <button type="button" onclick="LearningStudio.applyTagFilter()" class="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-600 text-white text-xs font-bold">篩選</button>
            <button type="button" onclick="LearningStudio.startReview({ tag: state.selectedTagFilter, includeAll: true, title: '全部專業知識複習' })" class="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-bold">複習全部</button>
          </div>
        </div>
        <div class="space-y-2 max-h-60 overflow-y-auto">
          ${state.notes.map((n) => `
            <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="px-2 py-0.5 rounded-md bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 text-[10px] font-bold">${esc((MODE_META[n.mode] || {}).short || n.mode)}</span>
                  <span class="text-xs font-extrabold text-slate-900 dark:text-white truncate">${esc(n.title || '未命名筆記')}</span>
                  ${n.tag_path ? `<span class="text-[10px] text-slate-400">· ${esc(n.tag_path)}</span>` : ''}
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5">已生成 ${Number(n.card_count) || 1} 張考題卡</div>
              </div>
              <button type="button" onclick="LearningStudio.deleteNote('${n.id}')" class="text-slate-400 hover:text-rose-500 text-xs px-2"><i class="fa-solid fa-trash"></i></button>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function renderCreateNoteTab() {
    const mode = state.selectedMode;
    let modeBody = '';

    if (mode === 'multi_field') {
      modeBody = `
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-slate-700 dark:text-slate-200">自訂欄位（可增刪、折疊提示、正反向抽考）</span>
            <button type="button" onclick="LearningStudio._addMfRow()" class="px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 text-[11px] font-bold">+ 新增欄位</button>
          </div>
          ${state.mfRows.map((r, idx) => `
            <div class="grid grid-cols-12 gap-1.5 items-center">
              <input type="text" value="${esc(r.key)}" oninput="LearningStudio._updateMfRow(${idx},'key',this.value)" placeholder="欄位名" class="col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
              <input type="text" value="${esc(r.value)}" oninput="LearningStudio._updateMfRow(${idx},'value',this.value)" placeholder="欄位內容" class="col-span-6 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
              <label class="col-span-2 text-[10px] text-slate-500 flex items-center gap-1"><input type="checkbox" ${r.foldable ? 'checked' : ''} onchange="LearningStudio._updateMfRow(${idx},'foldable',this.checked)">折疊</label>
              <button type="button" onclick="LearningStudio._removeMfRow(${idx})" class="col-span-1 text-slate-400 hover:text-rose-500 text-xs"><i class="fa-solid fa-xmark"></i></button>
            </div>`).join('')}
          <label class="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
            <input id="lsMfReverse" type="checkbox"> 同時生成反向抽考卡片
          </label>
        </div>`;
    } else if (mode === 'image_occlusion') {
      modeBody = `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <label class="px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer">
              <i class="fa-solid fa-upload mr-1"></i>上傳解剖圖／地圖／電路圖
              <input type="file" accept="image/*" class="hidden" onchange="LearningStudio._handleOcclusionUpload(this)">
            </label>
            <span class="text-[11px] text-slate-500 dark:text-slate-400">上傳後直接在圖片上拖曳滑鼠／手指畫出遮罩，每個遮罩獨立成一張卡</span>
          </div>
          <div class="relative rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-900 overflow-hidden flex items-center justify-center min-h-[220px]">
            ${state.occImageDataUrl
              ? `<canvas id="lsOcclusionCanvas" class="max-w-full max-h-[340px] cursor-crosshair touch-none"></canvas>`
              : `<div class="text-xs text-slate-400 py-10">尚未上傳圖片</div>`}
          </div>
          ${state.occMasks.length > 0 ? `
            <div class="space-y-1.5">
              <div class="text-xs font-bold text-slate-700 dark:text-slate-200">已建立 ${state.occMasks.length} 個遮罩考題（修改或刪除單一遮罩不影響其他卡片）：</div>
              ${state.occMasks.map((m, i) => `
                <div class="flex items-center gap-2">
                  <span class="text-[11px] font-bold text-amber-600 w-10">#${i + 1}</span>
                  <input type="text" value="${esc(m.label)}" oninput="LearningStudio._setMaskLabel('${m.id}', this.value)" placeholder="輸入此遮罩正確名稱（例：左心室）" class="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
                  <button type="button" onclick="LearningStudio._deleteMask('${m.id}')" class="px-2 py-1 text-rose-500 text-xs"><i class="fa-solid fa-trash"></i></button>
                </div>`).join('')}
            </div>` : ''}
        </div>`;
    } else if (mode === 'cloze') {
      modeBody = `
        <div class="space-y-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" onclick="LearningStudio._insertClozeTag(1)" class="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold">+ 插入 {{c1::答案::提示}}</button>
            <button type="button" onclick="LearningStudio._insertClozeTag(2)" class="px-2.5 py-1 rounded-lg bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300 text-[11px] font-bold">+ 插入 {{c2::答案}}</button>
          </div>
          <textarea id="lsClozeText" rows="4" placeholder="範例：民法第 184 條規定，因故意或過失，不法侵害他人之權利者，負 {{c1::損害賠償責任::法律效果}}。" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <label class="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input id="lsClozeShowHint" type="checkbox" checked> 抽考時預設顯示提示文字
          </label>
        </div>`;
    } else if (mode === 'hierarchy_tag') {
      modeBody = `
        <div class="space-y-2">
          <input id="lsHierConcept" type="text" placeholder="核心概念名稱（例：牛頓第二運動定律）" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <textarea id="lsHierAnswer" rows="3" placeholder="精簡核心定義／重點解答" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <input id="lsHierPrereqs" type="text" placeholder="前置知識（逗號分隔，例：慣性定律, 加速度定義）" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
        </div>`;
    } else if (mode === 'scenario_problem') {
      modeBody = `
        <div class="space-y-2">
          <textarea id="lsScenPrompt" rows="3" placeholder="完整問題情境（例：計算題、物理應用、程式除錯案例或臨床病例）" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select id="lsScenType" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
              <option value="text">文字推導解答</option>
              <option value="numeric">數值計算解答</option>
              <option value="formula">公式推導解答</option>
            </select>
            <input id="lsScenAnswer" type="text" placeholder="標準答案" class="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          </div>
          <textarea id="lsScenSteps" rows="3" placeholder="解題步驟（每行一個步驟）" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <input id="lsScenConcepts" type="text" placeholder="關鍵觀念（逗號分隔）" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
        </div>`;
    } else {
      modeBody = `
        <div class="space-y-2">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input id="lsCmpA" type="text" placeholder="概念 A（例：動量 p=mv）" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <input id="lsCmpB" type="text" placeholder="概念 B（例：動能 Ek=½mv²）" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          </div>
          <textarea id="lsCmpDiff" rows="2" placeholder="兩者核心差異" class="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <input id="lsCmpCriteria" type="text" placeholder="辨識依據（判斷什麼時候用哪個）" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <input id="lsCmpMistakes" type="text" placeholder="常見錯誤與陷阱" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <input id="lsCmpScenario" type="text" placeholder="情境判斷題（選填：自動額外生成一張情境辨析卡）" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <input id="lsCmpCorrect" type="text" placeholder="情境題正確概念（填概念 A 或 B 名稱）" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
        </div>`;
    }

    return `
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        ${Object.entries(MODE_META).map(([mId, m]) => `
          <button type="button" onclick="LearningStudio._selectMode('${mId}')" class="p-2 rounded-xl border text-left text-xs font-bold flex items-center gap-1.5 ${mode === mId ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}">
            <i class="fa-solid ${m.icon}"></i><span class="truncate">${m.short}</span>
          </button>`).join('')}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <select id="lsNoteSubject" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <option value="">不指定科目</option>
          ${state.subjects.map((s) => `<option value="${s.id}" ${state.selectedSubjectId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
        </select>
        <select id="lsNoteExam" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <option value="">不綁定考試專案</option>
          ${state.exams.map((e) => `<option value="${e.id}" ${state.selectedExamId === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
        </select>
        <input id="lsNoteTitle" type="text" placeholder="知識卡片標題" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
      </div>

      <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700">${modeBody}</div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input id="lsNoteTagPath" type="text" placeholder="階層標籤路徑（例：物理 / 力學 / 牛頓定律）" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
        <input id="lsNoteHint" type="text" placeholder="提示欄位（複習時可選擇展開）" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
      </div>
      <textarea id="lsNoteExtended" rows="2" placeholder="延伸解釋（預設折疊，不干擾主動回憶）" class="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>

      <div class="flex justify-end">
        <button type="button" onclick="LearningStudio.saveNote()" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm"><i class="fa-solid fa-floppy-disk mr-1.5"></i>建立筆記並自動生成字卡</button>
      </div>`;
  }

  function renderExamsTab() {
    return `
      <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input id="lsExamName" type="text" placeholder="考試名稱（例：2027 學測英文）" class="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
        <input id="lsExamSubject" type="text" placeholder="學習科目" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
        <input id="lsExamDate" type="date" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
        <div class="sm:col-span-4 flex justify-end">
          <button type="button" onclick="LearningStudio.createExam()" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>建立獨立考試專案</button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        ${state.exams.length === 0
          ? `<div class="col-span-full text-center py-8 text-xs text-slate-400">尚未建立考試專案。不同考試的字卡、進度與錯題本彼此完全獨立。</div>`
          : state.exams.map((e) => {
            const total = Number(e.total_cards) || 0;
            const mastered = Number(e.mastered_cards) || 0;
            const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
            const dLeft = e.exam_date ? daysUntil(String(e.exam_date).slice(0, 10)) : null;
            const wrongCnt = Array.isArray(e.wrong_card_ids) ? e.wrong_card_ids.length : 0;
            return `
              <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 space-y-2.5">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">${esc(e.name)}</h4>
                    <div class="text-[11px] text-slate-500">${esc(e.subject_name || '綜合科目')}${e.exam_date ? ` · ${esc(String(e.exam_date).slice(0, 10))}` : ''}</div>
                  </div>
                  <div class="flex items-center gap-1.5">
                    ${dLeft !== null ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">${dLeft >= 0 ? `倒數 ${dLeft} 天` : '已結束'}</span>` : ''}
                    <button type="button" onclick="LearningStudio.deleteExam('${e.id}')" class="text-slate-400 hover:text-rose-500 text-xs"><i class="fa-solid fa-trash"></i></button>
                  </div>
                </div>
                <div class="space-y-1">
                  <div class="flex justify-between text-[11px] text-slate-500"><span>精熟進度 ${mastered}/${total}</span><span>${pct}%</span></div>
                  <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden"><div class="h-full bg-emerald-500" style="width:${pct}%"></div></div>
                </div>
                <div class="flex gap-1.5 flex-wrap">
                  <button type="button" onclick="LearningStudio.startReview({ examId: '${e.id}', includeAll: true, title: '${esc(e.name)}' })" class="flex-1 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold">開始複習</button>
                  <button type="button" onclick="LearningStudio.startReview({ examId: '${e.id}', wrongOnly: true, includeAll: true, title: '${esc(e.name)} · 錯題本' })" class="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold">錯題 (${wrongCnt})</button>
                  <button type="button" onclick="LearningStudio._selectExamForCreate('${e.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold">+ 製卡</button>
                </div>
              </div>`;
          }).join('')}
      </div>`;
  }

  function renderAiTab() {
    const preview = state.aiPreview;
    return `
      <div class="space-y-3">
        <div class="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200">
          <i class="fa-solid fa-shield-halved mr-1.5"></i><strong>AI 智慧製卡（預覽確認制）</strong>：貼上筆記、法條、公式或教材後，AI 會自動分析結構、選擇最適合的六大模式、檢查重複並標示不確定項目；<strong>必須經由你預覽確認才會正式入庫</strong>。
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select id="lsAiSubject" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <option value="">目標科目（選填）</option>
            ${state.subjects.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}
          </select>
          <select id="lsAiMode" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <option value="">自動判斷最適合模式</option>
            <option value="cloze">漸進式填空</option>
            <option value="multi_field">多欄位自訂模板</option>
            <option value="scenario_problem">情境應用解題</option>
            <option value="comparison_diagnosis">比較辨析診斷</option>
            <option value="hierarchy_tag">階層標籤知識</option>
          </select>
          <select id="lsAiCount" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <option value="3">最多生成 3 張</option>
            <option value="5" selected>最多生成 5 張</option>
            <option value="8">最多生成 8 張</option>
          </select>
        </div>
        <textarea id="lsAiSourceText" rows="5" placeholder="在此貼上教材段落、課堂筆記、公式推導、法條或題目..." class="w-full p-3 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
        <div class="flex justify-end">
          <button type="button" id="lsAiGenBtn" onclick="LearningStudio.runAiGenerate()" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-sm"><i class="fa-solid fa-wand-magic-sparkles mr-1.5"></i>產生預覽字卡（尚未寫入）</button>
        </div>

        ${preview ? `
          <div class="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <div class="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">AI 分析：${esc(preview.analysis || '已完成考點拆解')}</div>
              <button type="button" onclick="LearningStudio.confirmSaveAiPreview()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold">確認寫入已勾選卡片 (${state.aiSelectedIds.size})</button>
            </div>
            <div class="space-y-2">
              ${(preview.previewCards || []).map((c) => `
                <label class="block p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer">
                  <div class="flex items-start gap-2">
                    <input type="checkbox" ${state.aiSelectedIds.has(c.tempId) ? 'checked' : ''} onchange="LearningStudio._toggleAiSelect('${c.tempId}', this.checked)" class="mt-0.5">
                    <div class="flex-1 min-w-0 space-y-1">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">${esc((MODE_META[c.mode] || {}).short || c.mode)}</span>
                        <span class="text-xs font-extrabold text-slate-900 dark:text-white">${esc(c.title)}</span>
                        <span class="text-[10px] text-slate-400">${esc(c.difficultyTag)}</span>
                        ${c.isDuplicateWarning ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">⚠️ 疑似重複</span>` : ''}
                        ${c.uncertain ? `<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">❓ 需人工核對</span>` : ''}
                      </div>
                      <pre class="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap font-sans">${esc(JSON.stringify(c.fields, null, 2))}</pre>
                    </div>
                  </div>
                </label>`).join('')}
            </div>
          </div>` : ''}
      </div>`;
  }

  // =========================================================================
  // 5. Image Occlusion Interactive Canvas Module (Mode B)
  // =========================================================================
  function initOcclusionCanvas() {
    const canvas = document.getElementById('lsOcclusionCanvas');
    if (!canvas || !state.occImageDataUrl) return;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      const maxW = 640;
      const scale = img.width > maxW ? maxW / img.width : 1;
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);

      const draw = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        state.occMasks.forEach((m, idx) => {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 2;
          const x = m.x * canvas.width;
          const y = m.y * canvas.height;
          const w = m.w * canvas.width;
          const h = m.h * canvas.height;
          ctx.fillRect(x, y, w, h);
          ctx.strokeRect(x, y, w, h);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 13px sans-serif';
          ctx.fillText(`#${idx + 1}`, x + 6, y + 16);
        });
        if (state.occCurrentRect) {
          const r = state.occCurrentRect;
          ctx.fillStyle = 'rgba(99, 102, 241, 0.45)';
          ctx.strokeStyle = '#4f46e5';
          ctx.lineWidth = 2;
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.strokeRect(r.x, r.y, r.w, r.h);
        }
      };

      draw();

      const getPt = (e) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
          x: ((clientX - rect.left) / rect.width) * canvas.width,
          y: ((clientY - rect.top) / rect.height) * canvas.height
        };
      };

      const onDown = (e) => {
        e.preventDefault();
        const pt = getPt(e);
        state.occDrawing = true;
        state.occStartX = pt.x;
        state.occStartY = pt.y;
        state.occCurrentRect = { x: pt.x, y: pt.y, w: 0, h: 0 };
      };
      const onMove = (e) => {
        if (!state.occDrawing) return;
        e.preventDefault();
        const pt = getPt(e);
        state.occCurrentRect = {
          x: Math.min(state.occStartX, pt.x),
          y: Math.min(state.occStartY, pt.y),
          w: Math.abs(pt.x - state.occStartX),
          h: Math.abs(pt.y - state.occStartY)
        };
        draw();
      };
      const onUp = () => {
        if (!state.occDrawing) return;
        state.occDrawing = false;
        const r = state.occCurrentRect;
        state.occCurrentRect = null;
        if (r && r.w > 10 && r.h > 10) {
          state.occMasks.push({
            id: 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
            x: Number((r.x / canvas.width).toFixed(4)),
            y: Number((r.y / canvas.height).toFixed(4)),
            w: Number((r.w / canvas.width).toFixed(4)),
            h: Number((r.h / canvas.height).toFixed(4)),
            label: ''
          });
          renderWorkspace();
        } else {
          draw();
        }
      };

      canvas.onmousedown = onDown;
      canvas.onmousemove = onMove;
      canvas.onmouseup = onUp;
      canvas.ontouchstart = onDown;
      canvas.ontouchmove = onMove;
      canvas.ontouchend = onUp;
    };
    img.src = state.occImageDataUrl;
  }

  // =========================================================================
  // 6. Unified FSRS Review Modal (All 6 Modes)
  // =========================================================================
  async function startReview(filter) {
    const f = filter || {};
    if (!global.LzhApi || !global.LzhApi.learning) return;
    try {
      const res = await global.LzhApi.learning.dueCards({
        ...(f.subjectId ? { subjectId: f.subjectId } : {}),
        ...(f.examId ? { examId: f.examId } : {}),
        ...(f.tag ? { tag: f.tag } : {}),
        ...(f.wrongOnly ? { wrongOnly: 'true' } : {}),
        ...(f.includeAll ? { includeAll: 'true' } : {})
      });
      const cards = (res && res.cards) || [];
      if (cards.length === 0) {
        toast('目前沒有待複習卡片！', 'info');
        return;
      }
      state.reviewQueue = cards;
      state.reviewIndex = 0;
      state.reviewRevealed = false;
      state.reviewShowHint = false;
      state.reviewShowExtended = false;
      state.reviewTitle = f.title || 'FSRS 專業複習';
      const modal = ensureModalRoot('lzhLearningReviewModal');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      renderReviewModal();
    } catch (err) {
      toast('載入複習卡片失敗：' + (err && err.message ? err.message : err), 'error');
    }
  }

  function closeReviewModal() {
    const modal = document.getElementById('lzhLearningReviewModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  function renderReviewModal() {
    const modal = ensureModalRoot('lzhLearningReviewModal');
    const card = state.reviewQueue[state.reviewIndex];
    if (!card) {
      closeReviewModal();
      toast('本次複習全部完成！', 'success');
      void refreshWorkspaceData();
      return;
    }

    const p = card.prompt_json || {};
    const a = card.answer_json || {};
    const mode = card.mode;
    const revealed = state.reviewRevealed;

    let frontHtml = '';
    let backHtml = '';

    if (mode === 'image_occlusion') {
      frontHtml = `
        <div class="text-xs font-bold text-amber-600 mb-2">請辨識圖片中紅色高亮遮罩區域的名稱</div>
        <div class="flex justify-center"><canvas id="lsReviewOccCanvas" class="max-w-full max-h-[300px] rounded-xl border border-slate-200 dark:border-slate-700"></canvas></div>`;
      backHtml = `<div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm font-extrabold text-emerald-800 dark:text-emerald-200">答案：${esc(a.label || '已揭曉')}</div>`;
    } else if (mode === 'cloze') {
      frontHtml = `<div class="text-base font-bold leading-relaxed text-slate-900 dark:text-white">${esc(p.maskedText || p.text || '')}</div>`;
      backHtml = `<div class="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1">
        <div class="text-xs font-bold text-emerald-700 dark:text-emerald-300">完整內容：</div>
        <div class="text-sm font-bold text-slate-900 dark:text-white">${esc(a.fullText || '')}</div>
      </div>`;
    } else if (mode === 'scenario_problem') {
      frontHtml = `
        <div class="text-sm font-bold leading-relaxed text-slate-900 dark:text-white whitespace-pre-wrap">${esc(p.scenario || '')}</div>
        <textarea rows="3" placeholder="在此輸入你的答案或推導過程（支援文字／數值／公式）..." class="w-full mt-3 p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>`;
      backHtml = `
        <div class="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
          <div class="font-extrabold text-emerald-800 dark:text-emerald-200 text-sm">標準解答：${esc(a.standardAnswer || '')}</div>
          ${Array.isArray(a.solutionSteps) && a.solutionSteps.length > 0 ? `<div><strong>解題步驟：</strong><ol class="list-decimal ml-4 mt-1 space-y-0.5">${a.solutionSteps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>` : ''}
          ${Array.isArray(a.keyConcepts) && a.keyConcepts.length > 0 ? `<div><strong>關鍵觀念：</strong>${a.keyConcepts.map((k) => `<span class="inline-block px-2 py-0.5 mr-1 rounded bg-white dark:bg-slate-800 border border-emerald-200">${esc(k)}</span>`).join('')}</div>` : ''}
        </div>`;
    } else if (mode === 'comparison_diagnosis') {
      frontHtml = p.questionType === 'diagnosis'
        ? `<div class="text-xs font-bold text-indigo-600 mb-1">情境判斷：${esc(p.conceptA)} vs ${esc(p.conceptB)}</div><div class="text-sm font-bold text-slate-900 dark:text-white">${esc(p.diagnosticScenario)}</div>`
        : `<div class="text-base font-extrabold text-slate-900 dark:text-white">${esc(p.promptText || `${p.conceptA} vs ${p.conceptB}`)}</div>`;
      backHtml = `
        <div class="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5 text-xs text-slate-800 dark:text-slate-100">
          ${a.correctConcept ? `<div class="font-extrabold text-sm text-emerald-700 dark:text-emerald-300">應選用：${esc(a.correctConcept)}</div>` : ''}
          ${a.differences ? `<div><strong>核心差異：</strong>${esc(a.differences)}</div>` : ''}
          ${a.criteria ? `<div><strong>辨識依據：</strong>${esc(a.criteria)}</div>` : ''}
          ${a.commonMistakes ? `<div class="text-rose-600 dark:text-rose-300"><strong>常見錯誤：</strong>${esc(a.commonMistakes)}</div>` : ''}
        </div>`;
    } else {
      // multi_field & hierarchy_tag
      frontHtml = `<div class="text-lg font-extrabold text-slate-900 dark:text-white">${esc(p.primaryValue || p.concept || card.note_title || '')}</div>
        ${p.question ? `<div class="text-xs text-slate-500 mt-1">${esc(p.question)}</div>` : ''}`;
      const ansFields = a.fields && typeof a.fields === 'object' ? Object.entries(a.fields) : [];
      backHtml = `
        <div class="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5 text-xs text-slate-800 dark:text-slate-100">
          ${a.summary ? `<div class="text-sm font-bold">${esc(a.summary)}</div>` : ''}
          ${ansFields.map(([k, v]) => `<div><strong>${esc(k)}：</strong>${esc(v)}</div>`).join('')}
        </div>`;
    }

    modal.innerHTML = `
      <div class="w-full max-w-xl bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div class="px-5 py-3.5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
          <div>
            <div class="text-xs font-extrabold text-brand-600 dark:text-brand-400">${esc(state.reviewTitle)} · ${state.reviewIndex + 1} / ${state.reviewQueue.length}</div>
            ${card.tag_path ? `<div class="text-[11px] text-slate-400">${esc(card.tag_path)}</div>` : ''}
          </div>
          <button type="button" onclick="LearningStudio.closeReviewModal()" class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="p-5 space-y-4">
          <div class="inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">${esc((MODE_META[mode] || {}).label || mode)}</div>
          <div>${frontHtml}</div>
          ${card.hint ? `
            <div>
              <button type="button" onclick="LearningStudio._toggleReviewHint()" class="text-[11px] font-bold text-amber-600 hover:underline"><i class="fa-solid fa-lightbulb mr-1"></i>${state.reviewShowHint ? '隱藏提示' : '顯示提示'}</button>
              ${state.reviewShowHint ? `<div class="mt-1 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-200">${esc(card.hint)}</div>` : ''}
            </div>` : ''}
          ${revealed ? backHtml : ''}
          ${revealed && card.extended_explanation ? `
            <div>
              <button type="button" onclick="LearningStudio._toggleReviewExtended()" class="text-[11px] font-bold text-slate-500 hover:underline"><i class="fa-solid fa-chevron-down mr-1"></i>${state.reviewShowExtended ? '收合延伸解釋' : '展開延伸解釋（預設折疊）'}</button>
              ${state.reviewShowExtended ? `<div class="mt-1 p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">${esc(card.extended_explanation)}</div>` : ''}
            </div>` : ''}
        </div>
        <div class="px-5 py-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-700">
          ${!revealed
            ? `<button type="button" onclick="LearningStudio._revealAnswer()" class="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-extrabold">顯示答案</button>`
            : `<div class="grid grid-cols-4 gap-2">
                 <button type="button" onclick="LearningStudio._rateCard(1)" class="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold">重來</button>
                 <button type="button" onclick="LearningStudio._rateCard(2)" class="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold">困難</button>
                 <button type="button" onclick="LearningStudio._rateCard(3)" class="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold">良好</button>
                 <button type="button" onclick="LearningStudio._rateCard(4)" class="py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold">簡單</button>
               </div>`}
        </div>
      </div>`;

    if (mode === 'image_occlusion' && p.imageUrl) {
      setTimeout(() => drawReviewOcclusionCanvas(p.imageUrl, p.masks || [], p.targetMaskId, revealed), 0);
    }
  }

  function drawReviewOcclusionCanvas(imageUrl, masks, targetMaskId, revealed) {
    const canvas = document.getElementById('lsReviewOccCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      const maxW = 540;
      const scale = img.width > maxW ? maxW / img.width : 1;
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      (masks || []).forEach((m) => {
        const isTarget = m.id === targetMaskId;
        if (isTarget && revealed) {
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 3;
          ctx.strokeRect(m.x * canvas.width, m.y * canvas.height, m.w * canvas.width, m.h * canvas.height);
          return;
        }
        ctx.fillStyle = isTarget ? 'rgba(239, 68, 68, 0.88)' : 'rgba(245, 158, 11, 0.78)';
        ctx.fillRect(m.x * canvas.width, m.y * canvas.height, m.w * canvas.width, m.h * canvas.height);
        if (isTarget) {
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 16px sans-serif';
          ctx.fillText('?', m.x * canvas.width + (m.w * canvas.width) / 2 - 4, m.y * canvas.height + (m.h * canvas.height) / 2 + 5);
        }
      });
    };
    img.src = imageUrl;
  }

  // =========================================================================
  // 7. Public Actions
  // =========================================================================
  const LearningStudio = {
    syncAndRenderHome,
    renderHomeHub,
    openPersonalizationWizard,
    closePersonalizationWizard,
    submitWizard,
    skipWizard,
    openWorkspace,
    closeWorkspace,
    startReview,
    closeReviewModal,

    _setWizardField(k, v, noRender) {
      state.wizardDraft[k] = v;
      if (!noRender) renderWizard();
    },
    _toggleWizardArray(k, val) {
      const arr = state.wizardDraft[k] || [];
      const idx = arr.indexOf(val);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(val);
      if (arr.length === 0) arr.push(val);
      renderWizard();
    },
    _wizardNext() {
      state.wizardStep = Math.min(5, state.wizardStep + 1);
      renderWizard();
    },
    _wizardPrev() {
      state.wizardStep = Math.max(1, state.wizardStep - 1);
      renderWizard();
    },
    _switchTab(tab) {
      state.activeTab = tab;
      renderWorkspace();
    },
    _selectSubjectForCreate(id) {
      state.selectedSubjectId = id;
      state.activeTab = 'create';
      renderWorkspace();
    },
    _selectExamForCreate(id) {
      state.selectedExamId = id;
      state.activeTab = 'create';
      renderWorkspace();
    },
    _selectMode(m) {
      state.selectedMode = m;
      renderWorkspace();
    },
    _addMfRow() {
      state.mfRows.push({ key: '', value: '', foldable: false, isHint: false });
      renderWorkspace();
    },
    _updateMfRow(idx, field, val) {
      if (state.mfRows[idx]) state.mfRows[idx][field] = val;
    },
    _removeMfRow(idx) {
      if (state.mfRows.length > 1) {
        state.mfRows.splice(idx, 1);
        renderWorkspace();
      }
    },
    _handleOcclusionUpload(input) {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.occImageDataUrl = String(reader.result || '');
        state.occMasks = [];
        renderWorkspace();
      };
      reader.readAsDataURL(file);
    },
    _setMaskLabel(id, val) {
      const m = state.occMasks.find((x) => x.id === id);
      if (m) m.label = val;
    },
    _deleteMask(id) {
      state.occMasks = state.occMasks.filter((x) => x.id !== id);
      renderWorkspace();
    },
    _insertClozeTag(idx) {
      const el = document.getElementById('lsClozeText');
      if (!el) return;
      const start = el.selectionStart || 0;
      const end = el.selectionEnd || 0;
      const selected = el.value.slice(start, end) || '答案';
      const snippet = `{{c${idx}::${selected}${idx === 1 ? '::提示' : ''}}}`;
      el.value = el.value.slice(0, start) + snippet + el.value.slice(end);
      el.focus();
    },
    _toggleAiSelect(tempId, checked) {
      if (checked) state.aiSelectedIds.add(tempId);
      else state.aiSelectedIds.delete(tempId);
      renderWorkspace();
    },
    _revealAnswer() {
      state.reviewRevealed = true;
      renderReviewModal();
    },
    _toggleReviewHint() {
      state.reviewShowHint = !state.reviewShowHint;
      renderReviewModal();
    },
    _toggleReviewExtended() {
      state.reviewShowExtended = !state.reviewShowExtended;
      renderReviewModal();
    },
    async _rateCard(rating) {
      const card = state.reviewQueue[state.reviewIndex];
      if (card && global.LzhApi && global.LzhApi.learning) {
        await global.LzhApi.learning.reviewCard(card.id, rating).catch(() => {});
      }
      state.reviewIndex += 1;
      state.reviewRevealed = false;
      state.reviewShowHint = false;
      state.reviewShowExtended = false;
      renderReviewModal();
    },

    async createSubject() {
      const domainType = document.getElementById('lsNewSubjDomain')?.value || 'custom';
      const name = document.getElementById('lsNewSubjName')?.value?.trim() || '';
      try {
        await global.LzhApi.learning.createSubject({ domainType, name });
        toast('科目已建立！', 'success');
        await refreshWorkspaceData();
      } catch (err) {
        toast('建立科目失敗：' + (err.message || err), 'error');
      }
    },
    async deleteSubject(id) {
      try {
        await global.LzhApi.learning.deleteSubject(id);
        toast('已刪除科目', 'info');
        await refreshWorkspaceData();
      } catch (err) {
        toast('刪除失敗：' + (err.message || err), 'error');
      }
    },
    applyTagFilter() {
      state.selectedTagFilter = document.getElementById('lsTagFilterInput')?.value?.trim() || '';
      void refreshWorkspaceData();
    },
    async deleteNote(id) {
      try {
        await global.LzhApi.learning.deleteNote(id);
        toast('已刪除筆記與關聯卡片', 'info');
        await refreshWorkspaceData();
      } catch (err) {
        toast('刪除失敗：' + (err.message || err), 'error');
      }
    },
    async saveNote() {
      const mode = state.selectedMode;
      const subjectId = document.getElementById('lsNoteSubject')?.value || null;
      const examId = document.getElementById('lsNoteExam')?.value || null;
      const title = document.getElementById('lsNoteTitle')?.value?.trim() || '';
      const tagPath = document.getElementById('lsNoteTagPath')?.value?.trim() || '';
      const hint = document.getElementById('lsNoteHint')?.value?.trim() || '';
      const extendedExplanation = document.getElementById('lsNoteExtended')?.value?.trim() || '';

      let fields = {};
      let media = {};
      let prerequisites = [];

      if (mode === 'multi_field') {
        state.mfRows.forEach((r) => {
          if (r.key.trim()) fields[r.key.trim()] = r.value;
        });
        fields._fieldOrder = state.mfRows.filter((r) => r.key.trim()).map((r) => ({ key: r.key.trim(), foldable: r.foldable }));
        fields._enableReverse = Boolean(document.getElementById('lsMfReverse')?.checked);
      } else if (mode === 'image_occlusion') {
        if (!state.occImageDataUrl || state.occMasks.length === 0) {
          toast('請先上傳圖片並至少畫出 1 個遮罩區域', 'warning');
          return;
        }
        media = { imageDataUrl: state.occImageDataUrl, masks: state.occMasks };
      } else if (mode === 'cloze') {
        fields = {
          clozeText: document.getElementById('lsClozeText')?.value || '',
          showHint: Boolean(document.getElementById('lsClozeShowHint')?.checked)
        };
      } else if (mode === 'hierarchy_tag') {
        fields = {
          concept: document.getElementById('lsHierConcept')?.value || title,
          answer: document.getElementById('lsHierAnswer')?.value || ''
        };
        prerequisites = String(document.getElementById('lsHierPrereqs')?.value || '').split(',').map((s) => s.trim()).filter(Boolean);
      } else if (mode === 'scenario_problem') {
        fields = {
          scenario: document.getElementById('lsScenPrompt')?.value || '',
          answerType: document.getElementById('lsScenType')?.value || 'text',
          standardAnswer: document.getElementById('lsScenAnswer')?.value || '',
          solutionSteps: String(document.getElementById('lsScenSteps')?.value || '').split('\n').map((s) => s.trim()).filter(Boolean),
          keyConcepts: String(document.getElementById('lsScenConcepts')?.value || '').split(',').map((s) => s.trim()).filter(Boolean)
        };
      } else {
        fields = {
          conceptA: document.getElementById('lsCmpA')?.value || '',
          conceptB: document.getElementById('lsCmpB')?.value || '',
          differences: document.getElementById('lsCmpDiff')?.value || '',
          criteria: document.getElementById('lsCmpCriteria')?.value || '',
          commonMistakes: document.getElementById('lsCmpMistakes')?.value || '',
          diagnosticScenario: document.getElementById('lsCmpScenario')?.value || '',
          correctConcept: document.getElementById('lsCmpCorrect')?.value || ''
        };
      }

      try {
        const res = await global.LzhApi.learning.createNote({
          subjectId,
          examId,
          mode,
          title: title || fields.concept || fields.conceptA || '知識筆記',
          fields,
          media,
          tagPath,
          tags: tagPath.split('/').map((s) => s.trim()).filter(Boolean),
          prerequisites,
          hint,
          extendedExplanation
        });
        toast(`建立成功！已自動生成 ${(res.cards || []).length} 張字卡`, 'success');
        state.occMasks = [];
        state.activeTab = 'subjects';
        await refreshWorkspaceData();
      } catch (err) {
        toast('建立失敗：' + (err.message || err), 'error');
      }
    },
    async createExam() {
      const name = document.getElementById('lsExamName')?.value?.trim() || '';
      const subjectName = document.getElementById('lsExamSubject')?.value?.trim() || '';
      const examDate = document.getElementById('lsExamDate')?.value || null;
      if (!name) {
        toast('請輸入考試名稱', 'warning');
        return;
      }
      try {
        await global.LzhApi.learning.createExam({ name, subjectName, examDate });
        toast('獨立考試專案已建立！', 'success');
        await refreshWorkspaceData();
      } catch (err) {
        toast('建立考試失敗：' + (err.message || err), 'error');
      }
    },
    async deleteExam(id) {
      try {
        await global.LzhApi.learning.deleteExam(id);
        toast('已刪除考試專案', 'info');
        await refreshWorkspaceData();
      } catch (err) {
        toast('刪除失敗：' + (err.message || err), 'error');
      }
    },
    async runAiGenerate() {
      const sourceText = document.getElementById('lsAiSourceText')?.value?.trim() || '';
      const subjectId = document.getElementById('lsAiSubject')?.value || '';
      const preferredMode = document.getElementById('lsAiMode')?.value || '';
      const maxCards = Number(document.getElementById('lsAiCount')?.value || 5);
      if (sourceText.length < 6) {
        toast('請先貼上至少 6 字的筆記或教材內容', 'warning');
        return;
      }
      const btn = document.getElementById('lsAiGenBtn');
      if (btn) { btn.disabled = true; btn.textContent = 'AI 分析拆解中...'; }
      try {
        const sub = state.subjects.find((s) => s.id === subjectId);
        const res = await global.LzhApi.learning.aiGenerate({
          sourceText,
          subjectId: subjectId || undefined,
          domainType: sub ? sub.domain_type : 'custom',
          preferredMode: preferredMode || undefined,
          maxCards
        });
        state.aiPreview = res;
        state.aiSelectedIds = new Set((res.previewCards || []).filter((c) => !c.isDuplicateWarning).map((c) => c.tempId));
        renderWorkspace();
      } catch (err) {
        toast(err.message || 'AI 製卡失敗', 'error');
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles mr-1.5"></i>產生預覽字卡（尚未寫入）'; }
      }
    },
    async confirmSaveAiPreview() {
      if (!state.aiPreview) return;
      const subjectId = document.getElementById('lsAiSubject')?.value || null;
      const toSave = (state.aiPreview.previewCards || []).filter((c) => state.aiSelectedIds.has(c.tempId));
      if (toSave.length === 0) {
        toast('請至少勾選一張卡片', 'warning');
        return;
      }
      let savedCount = 0;
      for (const c of toSave) {
        try {
          await global.LzhApi.learning.createNote({
            subjectId,
            mode: c.mode,
            title: c.title,
            fields: c.fields,
            tags: c.tags,
            tagPath: c.tagPath,
            hint: c.hint,
            extendedExplanation: c.extendedExplanation,
            difficultyTag: c.difficultyTag,
            sourceAi: true
          });
          savedCount += 1;
        } catch (_) {}
      }
      state.aiPreview = null;
      state.aiSelectedIds.clear();
      toast(`已確認並正式寫入 ${savedCount} 筆 AI 字卡！`, 'success');
      state.activeTab = 'subjects';
      await refreshWorkspaceData();
    }
  };

  global.LearningStudio = LearningStudio;

  // Render initial hub once DOM is ready
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      renderHomeHub();
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
