/**
 * LZHCard - 多領域字卡系統、六大核心模式引擎、我的考試、AI 預覽製卡與首次個人化設定 (js/learning-studio.js)
 * 100% 向後相容既有語言單字系統與 FSRS 記憶演算法，絕不覆蓋既有使用者設定與資料。
 */
(function (global) {
  'use strict';

  function getDomainOptions() {
    return [
      { id: 'language', label: trStudio('語言學習（英文/日文/韓文等）', 'Language Learning (EN/JA/KO etc.)', '語学学習（英語・日本語・韓国語など）'), icon: 'fa-language', color: 'indigo', desc: trStudio('保留原有單字卡、測驗與 FSRS 複習', 'Keep flashcards, quizzes & FSRS scheduling', '既存の単語カード・クイズ・FSRS復習を継続') },
      { id: 'math', label: trStudio('數學', 'Mathematics', '数学'), icon: 'fa-square-root-variable', color: 'blue', desc: trStudio('公式填空、多步驟計算與定理辨析', 'Formula cloze, multi-step proofs & theorem checks', '公式穴埋め・ステップ計算・定理の整理') },
      { id: 'science', label: trStudio('自然科學（物理/化學/生物）', 'Natural Sciences (Physics / Chem / Bio)', '理科（物理・化学・生物）'), icon: 'fa-atom', color: 'emerald', desc: trStudio('多欄位、實驗情境與構造圖遮罩', 'Multi-field cards, lab scenarios & diagram occlusion', '多項目カード・実験問題・構造図マスク') },
      { id: 'medicine', label: trStudio('醫學與解剖學', 'Medicine & Anatomy', '医学・解剖学'), icon: 'fa-stethoscope', color: 'rose', desc: trStudio('解剖圖遮罩、肌肉起止點多欄位與鑑別診斷', 'Anatomy occlusion, muscle origin/insertion & differentials', '解剖図マスク・筋起始停止・鑑別診断') },
      { id: 'law', label: trStudio('法律', 'Law', '法律'), icon: 'fa-scale-balanced', color: 'amber', desc: trStudio('法條漸進式填空、構成要件與爭點比較', 'Statute cloze, legal elements & issue comparison', '条文穴埋め・構成要件・論点比較') },
      { id: 'history', label: trStudio('歷史', 'History', '歴史'), icon: 'fa-landmark', color: 'orange', desc: trStudio('年代脈絡階層樹、事件多欄位與因果比較', 'Timeline hierarchy, events & cause-effect analysis', '年代ツリー・出来事整理・因果比較') },
      { id: 'geography', label: trStudio('地理', 'Geography', '地理'), icon: 'fa-earth-asia', color: 'teal', desc: trStudio('地圖遮罩、氣候與區域階層知識', 'Map occlusion, climate & regional hierarchies', '地図マスク・気候・地域階層知識') },
      { id: 'programming', label: trStudio('程式設計', 'Programming & CS', 'プログラミング'), icon: 'fa-code', color: 'violet', desc: trStudio('語法填空、除錯情境與語法差異辨析', 'Syntax cloze, debugging scenarios & API comparisons', '構文穴埋め・デバッグ問題・仕様比較') },
      { id: 'certification', label: trStudio('專業證照考試', 'Professional Certifications', '資格試験'), icon: 'fa-certificate', color: 'cyan', desc: trStudio('法規條文填空、實務情境與錯題特訓', 'Regulation cloze, practical cases & mistake drills', '法令穴埋め・実務ケース・弱点特訓') },
      { id: 'custom', label: trStudio('其他自訂領域', 'Custom Subject', 'カスタム分野'), icon: 'fa-layer-group', color: 'slate', desc: trStudio('自由定義欄位與記憶方式', 'Define your own fields and review structure', '自由に項目と学習形式をカスタマイズ') }
    ];
  }

  function getModeMeta() {
    return {
      multi_field: {
        label: trStudio('模式 A：多欄位自訂模板', 'Mode A: Multi-Field Template', 'モード A：多項目テンプレート'),
        short: trStudio('多欄位', 'Multi-Field', '多項目'),
        icon: 'fa-table-columns',
        desc: trStudio('固定屬性知識，支援正反向抽考與折疊提示', 'Structured key-value facts with reverse quiz & foldable hints', '構造化データ・逆方向出題・折りたたみヒント対応')
      },
      image_occlusion: {
        label: trStudio('模式 B：圖片遮罩', 'Mode B: Image Occlusion', 'モード B：画像マスク'),
        short: trStudio('圖片遮罩', 'Image Mask', '画像マスク'),
        icon: 'fa-image',
        desc: trStudio('上傳解剖圖/地圖/電路圖，拖曳建立多個獨立遮罩考題', 'Upload diagrams/maps and drag masks to auto-generate cards', '解剖図・地図・回路図にマスクを描いて自動でカード化')
      },
      cloze: {
        label: trStudio('模式 C：漸進式填空', 'Mode C: Cloze Deletion', 'モード C：段階的穴埋め'),
        short: trStudio('漸進填空', 'Cloze', '穴埋め'),
        icon: 'fa-highlighter',
        desc: trStudio('支援 {{c1::答案::提示}} 多填空自動拆題', 'Supports {{c1::answer::hint}} multi-blank auto card splitting', '{{c1::答え::ヒント}} 形式で複数穴埋めを自動分割')
      },
      hierarchy_tag: {
        label: trStudio('模式 D：階層標籤與提示', 'Mode D: Concept Hierarchy', 'モード D：階層タグ知識'),
        short: trStudio('階層知識', 'Hierarchy', '階層知識'),
        icon: 'fa-sitemap',
        desc: trStudio('多層分類樹、前置/關聯知識與預設折疊延伸詳解', 'Nested topic trees, prerequisites & collapsible deep dives', '階層ツリー・前提知識・折りたたみ詳細解説')
      },
      scenario_problem: {
        label: trStudio('模式 E：情境應用與問題解決', 'Mode E: Scenario & Problem', 'モード E：応用・問題解決'),
        short: trStudio('情境解題', 'Scenario', '応用問題'),
        icon: 'fa-brain',
        desc: trStudio('完整問題情境、推導輸入、分步詳解與關鍵觀念', 'Real problems, step-by-step derivations & key concepts', '実戦問題・解答入力・ステップ解説・重要ポイント')
      },
      comparison_diagnosis: {
        label: trStudio('模式 F：比較辨析與錯誤診斷', 'Mode F: Compare & Diagnose', 'モード F：比較・誤答診断'),
        short: trStudio('比較診斷', 'Compare', '比較診断'),
        icon: 'fa-code-compare',
        desc: trStudio('易混淆概念對比、辨識依據、常見陷阱與情境判斷', 'Side-by-side contrast, criteria, pitfalls & diagnostic quiz', '混同しやすい概念の比較・判断基準・よくある罠')
      }
    };
  }

  function getGoalOptions() {
    return [
      { id: 'school', label: trStudio('學校課業與段考／期末考', 'School Courses & Midterms / Finals', '学校の授業・定期テスト対策'), icon: 'fa-school' },
      { id: 'exam', label: trStudio('升學大考／國考／研究所', 'University Entrance / National / Grad Exams', '大学受験・国家試験・大学院入試'), icon: 'fa-award' },
      { id: 'language', label: trStudio('語言檢定與外語實力提升', 'Language Proficiency & Fluency', '語学検定・外国語スキル向上'), icon: 'fa-earth-americas' },
      { id: 'professional', label: trStudio('專業證照與職場技能進修', 'Professional Certifications & Career Skills', '専門資格・キャリアスキルアップ'), icon: 'fa-briefcase' },
      { id: 'mixed', label: trStudio('跨領域自主學習（混合型）', 'Multi-Domain Self-Study (Mixed)', '複数分野の自主学習（ミックス）'), icon: 'fa-compass' }
    ];
  }

  function getDefaultMfRows() {
    return [
      { key: trStudio('概念', 'Concept', '概念'), value: '', foldable: false, isHint: false },
      { key: trStudio('核心重點', 'Key Point', '重要ポイント'), value: '', foldable: false, isHint: false },
      { key: trStudio('補充說明', 'Notes', '補足説明'), value: '', foldable: true, isHint: false }
    ];
  }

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
    // Mode A dynamic fields (initialized lazily by language)
    mfRows: null,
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
  function getStudioLang() {
    try {
      const raw = (typeof global.getCurrentLanguage === 'function' ? global.getCurrentLanguage() : '')
        || localStorage.getItem('lzhcard_native_lang')
        || localStorage.getItem('user_native_lang')
        || localStorage.getItem('lzhcard_ui_lang')
        || 'zh-TW';
      const low = String(raw || '').toLowerCase();
      if (low.startsWith('ja')) return 'ja';
      if (low.startsWith('en')) return 'en';
    } catch (_) {}
    return 'zh-TW';
  }

  function trStudio(zh, en, ja) {
    const lang = getStudioLang();
    if (lang === 'en') return en;
    if (lang === 'ja') return ja;
    return zh;
  }

  function renderHomeHub() {
    const container = document.getElementById('homeLearningHubContainer');
    if (!container) return;

    const prefs = state.preferences || {};
    const totalDueKnowledge = state.subjects.reduce((acc, s) => acc + (Number(s.due_count) || 0), 0);
    const totalSubjects = state.subjects.length;
    const totalExams = state.exams.length;
    const nextExam = state.exams.find((e) => e.exam_date) || state.exams[0] || null;
    const nextExamDays = nextExam && nextExam.exam_date ? daysUntil(String(nextExam.exam_date).slice(0, 10)) : null;
    const dailyMin = Number(prefs.dailyMinutes) || 0;
    const sugNew = Number(prefs.suggestedNewCards) || 0;
    const sugRev = Number(prefs.suggestedReviewCards) || 0;

    const summaryChips = [
      totalSubjects > 0
        ? trStudio(`${totalSubjects} 科目 · ${totalDueKnowledge} 待複習`, `${totalSubjects} Subjects · ${totalDueKnowledge} Due`, `${totalSubjects} 科目 · ${totalDueKnowledge} 復習待ち`)
        : trStudio('六大專業模式', '6 Study Modes', '6大専門モード'),
      nextExam
        ? (nextExamDays !== null && nextExamDays >= 0
          ? trStudio(`${esc(nextExam.name)} 倒數 ${nextExamDays} 天`, `${esc(nextExam.name)} in ${nextExamDays}d`, `${esc(nextExam.name)} あと${nextExamDays}日`)
          : trStudio(`${totalExams} 個考試專案`, `${totalExams} Exam Plans`, `${totalExams} 件の試験計画`))
        : trStudio('獨立考試專案', 'Exam Countdowns', '試験カウントダウン'),
      trStudio('AI 智慧製卡', 'AI Card Builder', 'AI スマート作成')
    ];

    container.innerHTML = `
      <div class="max-w-2xl mx-auto pt-1">
        <div class="apple-card p-4 sm:p-5 bg-white dark:bg-[#1C1C1E] rounded-2xl border border-black/[0.08] dark:border-white/[0.1] hover:border-black/20 dark:hover:border-white/25 transition">
          <button type="button" onclick="LearningStudio.openWorkspace('subjects')" class="w-full text-left flex items-center justify-between gap-4 cursor-pointer group">
            <div class="flex items-center gap-3.5 min-w-0">
              <div class="w-11 h-11 rounded-2xl lzh-mono-icon-box shrink-0 group-hover:scale-105 transition-transform">
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h4 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">${trStudio('專業學習工坊', 'Study Studio', '専門学習スタジオ')}</h4>
                  ${dailyMin > 0 ? `<span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">${trStudio(`每日 ${dailyMin} 分 · 新 ${sugNew} / 複 ${sugRev}`, `${dailyMin}m/day · New ${sugNew} / Rev ${sugRev}`, `毎日 ${dailyMin}分 · 新 ${sugNew} / 復 ${sugRev}`)}</span>` : ''}
                </div>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">${trStudio('專業科目字卡、考試倒數專案與 AI 智慧製卡', 'Multi-subject cards, exam countdowns & AI card builder', '専門科目カード・試験カウントダウン・AIスマート作成')}</p>
                <div class="flex items-center flex-wrap gap-1.5 mt-2">
                  ${summaryChips.map((chip) => `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-black/[0.04] dark:bg-white/[0.08] text-slate-700 dark:text-slate-300 border border-black/[0.06] dark:border-white/[0.08]">${chip}</span>`).join('')}
                </div>
              </div>
            </div>
            <svg class="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
          <div class="mt-3 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>${trStudio('點擊開啟工作坊，內建分頁自由切換三項功能', 'Tap to open the workspace and switch between all three tools', 'タップしてスタジオを開き、3つの機能を自由に切替')}</span>
            <button type="button" onclick="LearningStudio.openPersonalizationWizard(true)" class="text-[#007AFF] dark:text-[#0A84FF] font-semibold hover:underline cursor-pointer shrink-0">${trStudio('學習偏好設定', 'Preferences', '学習設定')}</button>
          </div>
        </div>
      </div>`;
  }

  // =========================================================================
  // 3. 5-Step Personalization Wizard Modal
  // =========================================================================
  function getPresetSubjectOptions() {
    return [
      { value: 'preset:pt_anatomy', domainType: 'medicine', label: trStudio('物理治療與解剖學（肌肉／肌腱／神經）', 'Physical Therapy & Anatomy (Muscles / Tendons)', '理学療法・解剖学（筋・腱・神経）') },
      { value: 'preset:medicine', domainType: 'medicine', label: trStudio('醫學與基礎解剖', 'Medicine & Basic Anatomy', '医学・基礎解剖') },
      { value: 'preset:language', domainType: 'language', label: trStudio('語言學習（英文／日文／多語）', 'Language Learning (EN / JA)', '語学学習（英語・日本語）') },
      { value: 'preset:math', domainType: 'math', label: trStudio('數學與公式推導', 'Mathematics & Formulas', '数学・公式導出') },
      { value: 'preset:science', domainType: 'science', label: trStudio('自然科學（物理／化學／生物）', 'Natural Sciences (Physics / Chem / Bio)', '理科（物理・化学・生物）') },
      { value: 'preset:law', domainType: 'law', label: trStudio('法律與條文爭點', 'Law & Statutes', '法律・条文論点') },
      { value: 'preset:history', domainType: 'history', label: trStudio('歷史與年代脈絡', 'History & Timelines', '歴史・年表') },
      { value: 'preset:geography', domainType: 'geography', label: trStudio('地理與區域環境', 'Geography & Regions', '地理・地域環境') },
      { value: 'preset:programming', domainType: 'programming', label: trStudio('程式設計與演算法', 'Programming & Algorithms', 'プログラミング・アルゴリズム') },
      { value: 'preset:certification', domainType: 'certification', label: trStudio('專業證照與國考', 'Professional Certifications', '資格試験・国家試験') }
    ];
  }

  function buildSubjectSelectOptions(selectedVal, emptyLabel) {
    const presets = getPresetSubjectOptions();
    const userGroup = state.subjects.length > 0
      ? `<optgroup label="${esc(trStudio('我的自訂科目', 'My Subjects', 'マイ科目'))}">
          ${state.subjects.map((s) => `<option value="${esc(s.id)}" ${selectedVal === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
        </optgroup>`
      : '';
    const presetGroup = `<optgroup label="${esc(trStudio('內建專業領域（可直接選用）', 'Built-in Study Domains', '内蔵専門分野'))}">
        ${presets.map((p) => `<option value="${esc(p.value)}" ${selectedVal === p.value ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
      </optgroup>`;
    return `<option value="">${esc(emptyLabel)}</option>${userGroup}${presetGroup}`;
  }

  function ensureModalRoot(id) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.dataset.lzhFsIgnore = '1';
      el.className = 'fixed inset-0 z-[90] hidden flex-col bg-[#F2F2F7] dark:bg-black overflow-hidden';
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
    const domainOptions = getDomainOptions();
    const modeMeta = getModeMeta();
    const goalOptions = getGoalOptions();

    let bodyHtml = '';
    if (step === 1) {
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${trStudio('你的主要學習目標是什麼？', 'What is your main learning goal?', '主な学習目標は何ですか？')}</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">${trStudio('我們會依照你的目標安排最順手的首頁入口，所有功能日後都可自由切換。', 'We will tailor your Home workspace to fit your goal. You can change this anytime.', '目標に合わせてホーム画面を最適化します。設定はいつでも変更できます。')}</p>
        <div class="space-y-2 pt-2">
          ${goalOptions.map((g) => `
            <button type="button" onclick="LearningStudio._setWizardField('learningGoal','${g.id}')" class="w-full p-3 rounded-xl border text-left flex items-center gap-3 transition ${d.learningGoal === g.id ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60'}">
              <i class="fa-solid ${g.icon} w-5 text-center"></i>
              <span class="text-sm font-bold">${esc(g.label)}</span>
            </button>`).join('')}
        </div>`;
    } else if (step === 2) {
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${trStudio('你想學習哪些領域？（可多選）', 'Which subjects do you study? (Multi-select)', '学習したい分野を選んでください（複数選択可）')}</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">${trStudio('不同領域會自動配置專屬字卡模板，語言學習則完整沿用原有單字系統。', 'Each domain provides tailored card templates while keeping your vocabulary decks intact.', '分野ごとの専用テンプレートを用意します。語学学習は既存の単語帳をそのまま利用できます。')}</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 max-h-72 overflow-y-auto pr-1">
          ${domainOptions.map((dom) => {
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
          <input type="text" value="${esc(d.customDomainName)}" oninput="LearningStudio._setWizardField('customDomainName', this.value, true)" placeholder="${esc(trStudio('輸入自訂領域名稱（例如：經濟學、音樂理論）', 'Enter custom subject name (e.g., Economics, Music Theory)', 'カスタム分野名を入力（例：経済学、音楽理論）'))}" class="w-full mt-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">` : ''}`;
    } else if (step === 3) {
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${trStudio('近期是否有要準備的考試？（選填）', 'Preparing for an upcoming exam? (Optional)', '近いうちに受験する試験はありますか？（任意）')}</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">${trStudio('開啟後會自動建立獨立考試專案、倒數計時與專屬錯題本。', 'Automatically creates an isolated exam tracker with countdown and mistake deck.', '専用の試験プロジェクト・カウントダウン・弱点ノートを自動作成します。')}</p>
        <div class="flex gap-2 pt-2">
          <button type="button" onclick="LearningStudio._setWizardField('hasUpcomingExam', true)" class="flex-1 py-2.5 rounded-xl border font-bold text-xs ${d.hasUpcomingExam ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}">${trStudio('有，幫我建立考試專案', 'Yes, create an exam plan', 'はい、試験プランを作成')}</button>
          <button type="button" onclick="LearningStudio._setWizardField('hasUpcomingExam', false)" class="flex-1 py-2.5 rounded-xl border font-bold text-xs ${!d.hasUpcomingExam ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}">${trStudio('暫時沒有', 'Not right now', '今はなし')}</button>
        </div>
        ${d.hasUpcomingExam ? `
          <div class="space-y-2.5 pt-3">
            <input type="text" value="${esc(d.examName)}" oninput="LearningStudio._setWizardField('examName', this.value, true)" placeholder="${esc(trStudio('考試名稱（例：2027 學測英文、普通物理期末考、日文 N2）', 'Exam name (e.g., SAT, Physics Final, JLPT N2)', '試験名（例：TOEIC、物理期末試験、JLPT N2）'))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input type="text" value="${esc(d.examSubject)}" oninput="LearningStudio._setWizardField('examSubject', this.value, true)" placeholder="${esc(trStudio('主要科目（選填）', 'Main subject (Optional)', '主な科目（任意）'))}" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
              <input type="date" value="${esc(d.examDate)}" onchange="LearningStudio._setWizardField('examDate', this.value, true)" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            </div>
          </div>` : ''}`;
    } else if (step === 4) {
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${trStudio('偏好哪幾種字卡學習模式？（可多選）', 'Preferred card study modes? (Multi-select)', 'よく使うカード作成モードは？（複数選択可）')}</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">${trStudio('可自由組合，日後新增卡片時仍能隨時切換六大模式。', 'Pick any combination — all 6 modes remain available whenever you create cards.', '自由に組み合わせ可能。カード作成時にいつでも6モードを切り替えられます。')}</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
          ${Object.entries(modeMeta).map(([mId, m]) => {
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
      const domainLabels = d.domains.map((id) => (domainOptions.find((x) => x.id === id) || {}).label || id);
      bodyHtml = `
        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${trStudio('每日可用時間與個人化摘要', 'Daily Study Time & Summary', '1日の学習時間と設定まとめ')}</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">${trStudio('每日時間僅作為建議新卡與複習量，絕不更動底層 FSRS 排程演算法。', 'Used only for daily volume recommendations; FSRS scheduling remains untouched.', '新カードと復習の目安算出にのみ使用され、FSRSアルゴリズム自体は変更されません。')}</p>
        <div class="flex flex-wrap gap-2 pt-2">
          ${[10, 20, 30, 45, 60].map((m) => `
            <button type="button" onclick="LearningStudio._setWizardField('dailyMinutes', ${m})" class="px-3.5 py-2 rounded-xl border font-bold text-xs ${d.dailyMinutes === m ? 'border-brand-500 bg-brand-600 text-white' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}">${m} ${trStudio('分鐘', 'min', '分')}</button>`).join('')}
        </div>
        <div class="mt-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
          <div class="font-extrabold text-slate-900 dark:text-white mb-1"><i class="fa-solid fa-clipboard-check text-emerald-500 mr-1.5"></i>${trStudio('即將為你建立的個人化學習環境：', 'Your personalized workspace summary:', '作成される学習環境のまとめ：')}</div>
          <div>• ${trStudio('學習領域', 'Domains', '学習分野')}：<strong>${esc(domainLabels.join(trStudio('、', ', ', '・')))}</strong></div>
          <div>• ${trStudio('偏好模式', 'Modes', '優先モード')}：<strong>${esc(d.preferredModes.map((m) => (modeMeta[m] || {}).short || m).join(trStudio('、', ', ', '・')))}</strong></div>
          ${d.hasUpcomingExam && d.examName ? `<div>• ${trStudio('考試專案', 'Exam Plan', '試験プラン')}：<strong>${esc(d.examName)}</strong>${d.examDate ? ` (${esc(d.examDate)})` : ''}</div>` : ''}
          <div>• ${trStudio(`每日建議量：新卡約 <strong>${sugNew}</strong> 張、複習約 <strong>${sugRev}</strong> 張`, `Daily target: ~<strong>${sugNew}</strong> new cards, ~<strong>${sugRev}</strong> reviews`, `1日の目安：新規 約<strong>${sugNew}</strong>枚・復習 約<strong>${sugRev}</strong>枚`)}</div>
        </div>`;
    }

    modal.innerHTML = `
      <header class="shrink-0 bg-white/92 dark:bg-[#1C1C1E]/92 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] px-3 sm:px-4 flex items-center justify-between gap-2"
        style="padding-top: calc(env(safe-area-inset-top, var(--lzh-safe-top, 0px)) + 8px); padding-bottom: 10px;">
        <button type="button" onclick="LearningStudio.closePersonalizationWizard()" class="min-h-[40px] px-2.5 py-1.5 rounded-xl text-[#007AFF] text-[15px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0">
          <i class="fa-solid fa-chevron-left text-sm"></i><span>${trStudio('返回', 'Back', '戻る')}</span>
        </button>
        <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${trStudio(`學習偏好設定 (${step}/5)`, `Study Preferences (${step}/5)`, `学習設定 (${step}/5)`)}</div>
        <button type="button" onclick="LearningStudio.skipWizard()" class="min-h-[40px] px-2.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-semibold shrink-0 cursor-pointer">${trStudio('略過', 'Skip', 'スキップ')}</button>
      </header>
      <div class="w-full h-1 bg-slate-200 dark:bg-slate-800 shrink-0">
        <div class="h-full bg-[#007AFF] transition-all duration-300" style="width:${progressPct}%"></div>
      </div>
      <div class="lzh-studio-scroll flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div class="max-w-xl mx-auto p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] space-y-2">${bodyHtml}</div>
      </div>
      <footer class="shrink-0 px-4 pt-3 bg-white/92 dark:bg-[#1C1C1E]/92 backdrop-blur-xl border-t border-black/[0.06] dark:border-white/[0.08]"
        style="padding-bottom: calc(env(safe-area-inset-bottom, var(--lzh-safe-bottom, 0px)) + 12px);">
        <div class="max-w-xl mx-auto flex items-center justify-between gap-2">
          <button type="button" onclick="LearningStudio._wizardPrev()" class="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer ${step === 1 ? 'invisible' : ''}">${trStudio('上一步', 'Back', '戻る')}</button>
          ${step < 5
            ? `<button type="button" onclick="LearningStudio._wizardNext()" class="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold shadow-xs cursor-pointer">${trStudio('下一步', 'Next', '次へ')}</button>`
            : `<button type="button" onclick="LearningStudio.submitWizard()" class="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"><i class="fa-solid fa-check mr-1"></i>${trStudio('完成並套用設定', 'Save & Apply', '完了して適用')}</button>`}
        </div>
      </footer>`;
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
      toast(trStudio('個人化學習環境已建立完成！', 'Study preferences saved!', '学習環境の設定を保存しました！'), 'success');
      await syncAndRenderHome({ checkOnboarding: false });
    } catch (err) {
      toast(trStudio('儲存個人化設定失敗：', 'Failed to save preferences: ', '設定の保存に失敗：') + (err && err.message ? err.message : err), 'error');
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
      { id: 'subjects', label: trStudio('科目與知識庫', 'Subjects & Notes', '科目・知識ベース'), icon: 'fa-layer-group' },
      { id: 'create', label: trStudio('六大模式製卡', '6-Mode Card Builder', '6モードカード作成'), icon: 'fa-plus-circle' },
      { id: 'exams', label: trStudio('我的考試', 'My Exams', '試験プラン'), icon: 'fa-calendar-check' },
      { id: 'ai', label: trStudio('AI 智慧製卡', 'AI Card Builder', 'AI スマート作成'), icon: 'fa-wand-magic-sparkles' }
    ];

    let contentHtml = '';
    if (state.activeTab === 'subjects') contentHtml = renderSubjectsTab();
    else if (state.activeTab === 'create') contentHtml = renderCreateNoteTab();
    else if (state.activeTab === 'exams') contentHtml = renderExamsTab();
    else contentHtml = renderAiTab();

    modal.innerHTML = `
      <header class="shrink-0 bg-white/92 dark:bg-[#1C1C1E]/92 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] px-3 sm:px-4 flex items-center justify-between gap-2"
        style="padding-top: calc(env(safe-area-inset-top, var(--lzh-safe-top, 0px)) + 8px); padding-bottom: 10px;">
        <button type="button" onclick="LearningStudio.closeWorkspace()" class="min-h-[40px] px-2.5 py-1.5 rounded-xl text-[#007AFF] text-[15px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0">
          <i class="fa-solid fa-chevron-left text-sm"></i><span>${trStudio('返回', 'Back', '戻る')}</span>
        </button>
        <div class="text-center min-w-0">
          <h3 class="text-[15px] font-bold text-slate-900 dark:text-white truncate">${trStudio('專業學習工坊', 'Study Studio', '専門学習スタジオ')}</h3>
        </div>
        <div class="w-16 shrink-0"></div>
      </header>
      <div class="shrink-0 px-3 sm:px-4 py-2 bg-white/75 dark:bg-[#1C1C1E]/75 border-b border-black/[0.06] dark:border-white/[0.08] flex gap-1.5 overflow-x-auto no-scrollbar">
        <div class="max-w-4xl mx-auto w-full flex gap-1.5">
          ${tabs.map((t) => `
            <button type="button" onclick="LearningStudio._switchTab('${t.id}')" class="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition cursor-pointer shrink-0 ${state.activeTab === t.id ? 'bg-[#007AFF] text-white shadow-2xs' : 'bg-slate-100 dark:bg-[#2C2C2E] text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-[#3A3A3C]'}">
              <i class="fa-solid ${t.icon}"></i><span>${t.label}</span>
            </button>`).join('')}
        </div>
      </div>
      <div class="lzh-studio-scroll flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-5 py-4">
        <div class="max-w-4xl mx-auto space-y-4">${contentHtml}</div>
      </div>`;

    if (state.activeTab === 'create' && state.selectedMode === 'image_occlusion') {
      setTimeout(initOcclusionCanvas, 0);
    }
  }

  function renderSubjectsTab() {
    const domainOptions = getDomainOptions();
    const modeMeta = getModeMeta();
    return `
      <!-- 自帶物理治療 310+ 條全身肌肉與肌腱解剖字庫一鍵載入區（完全離線可用） -->
      <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.09] space-y-3">
        <div class="flex items-start justify-between gap-3 flex-wrap">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="w-8 h-8 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center shrink-0"><i class="fa-solid fa-stethoscope"></i></span>
              <div>
                <h4 class="text-sm font-bold text-slate-900 dark:text-white">${trStudio('內建物理治療・全身肌肉與肌腱解剖字庫（419 條）', 'Built-in Physical Therapy · 419 Muscles & Tendons', '内蔵 理学療法・全身筋・腱解剖デッキ（419 項目）')}</h4>
                <p class="text-[11px] text-slate-500 dark:text-slate-400">${trStudio('完整收錄中英日名稱、起點 Origin、止點 Insertion、動作 Action、神經支配 Innervation 與臨床考點', 'Includes origin, insertion, action, innervation & PT clinical notes across 5 anatomical regions', '起始・停止・作用・支配神経・臨床ポイントを5領域で完全収録')}</p>
              </div>
            </div>
          </div>
          <button type="button" onclick="if(typeof handleLoadPtAnatomyPreset==='function') handleLoadPtAnatomyPreset('all', event);" class="min-h-[40px] px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-bold shrink-0 cursor-pointer">
            ${trStudio('一鍵載入全套（419 條）', 'Import Full Set (419)', '全セット一括読込 (419)')}
          </button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button type="button" onclick="if(typeof handleLoadPtAnatomyPreset==='function') handleLoadPtAnatomyPreset('head_neck', event);" class="min-h-[38px] px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">${trStudio('頭頸與顏面', 'Head & Neck', '頭頸部・顔面')}</button>
          <button type="button" onclick="if(typeof handleLoadPtAnatomyPreset==='function') handleLoadPtAnatomyPreset('trunk_core', event);" class="min-h-[38px] px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">${trStudio('軀幹與核心', 'Trunk & Core', '体幹・コア')}</button>
          <button type="button" onclick="if(typeof handleLoadPtAnatomyPreset==='function') handleLoadPtAnatomyPreset('upper_limb', event);" class="min-h-[38px] px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">${trStudio('上肢肩臂手', 'Upper Limb', '上肢・肩腕手')}</button>
          <button type="button" onclick="if(typeof handleLoadPtAnatomyPreset==='function') handleLoadPtAnatomyPreset('lower_limb', event);" class="min-h-[38px] px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">${trStudio('下肢骨盆腿足', 'Lower Limb', '下肢・骨盤足')}</button>
          <button type="button" onclick="if(typeof handleLoadPtAnatomyPreset==='function') handleLoadPtAnatomyPreset('tendons_ligaments', event);" class="min-h-[38px] px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-xs font-semibold text-slate-700 dark:text-slate-200 col-span-2 sm:col-span-1 cursor-pointer">${trStudio('重要肌腱韌帶', 'Tendons & Lig.', '主要腱・靭帯')}</button>
        </div>
      </div>

      <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.09] flex flex-wrap gap-2 items-center">
        <select id="lsNewSubjDomain" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
          ${domainOptions.filter((d) => d.id !== 'language').map((d) => `<option value="${d.id}">${esc(d.label)}</option>`).join('')}
        </select>
        <input id="lsNewSubjName" type="text" placeholder="${esc(trStudio('自訂科目名稱（例：普通物理、民法總則）', 'Subject name (e.g., Physics, Civil Law)', '科目名（例：一般物理、民法総則）'))}" class="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
        <button type="button" onclick="LearningStudio.createSubject()" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>${trStudio('新增科目', 'Add Subject', '科目を追加')}</button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${state.subjects.length === 0
          ? `<div class="col-span-full text-center py-8 text-xs text-slate-400">${trStudio('尚未建立專業科目，請從上方新增或透過個人化設定自動建立。', 'No subjects yet. Add one above or configure via Study Preferences.', 'まだ科目がありません。上から追加するか学習設定から作成してください。')}</div>`
          : state.subjects.map((s) => `
            <div class="p-3.5 rounded-2xl border ${state.selectedSubjectId === s.id ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/30' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'} space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 flex items-center justify-center"><i class="fa-solid ${esc(s.icon || 'fa-book')}"></i></span>
                  <div class="min-w-0">
                    <div class="text-sm font-extrabold text-slate-900 dark:text-white truncate">${esc(s.name)}</div>
                    <div class="text-[11px] text-slate-500">${trStudio(`${Number(s.card_count) || 0} 張卡 · ${Number(s.due_count) || 0} 待複習`, `${Number(s.card_count) || 0} cards · ${Number(s.due_count) || 0} due`, `${Number(s.card_count) || 0} 枚 · ${Number(s.due_count) || 0} 復習待ち`)}</div>
                  </div>
                </div>
                <button type="button" onclick="LearningStudio.deleteSubject('${s.id}')" class="text-slate-400 hover:text-rose-500 text-xs" title="${esc(trStudio('刪除科目', 'Delete Subject', '科目を削除'))}"><i class="fa-solid fa-trash"></i></button>
              </div>
              <div class="flex gap-1.5">
                <button type="button" onclick="LearningStudio.startReview({ subjectId: '${s.id}', title: '${esc(s.name)}' })" class="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold">${trStudio('開始 FSRS 複習', 'Start FSRS Review', 'FSRS復習を開始')}</button>
                <button type="button" onclick="LearningStudio._selectSubjectForCreate('${s.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold">${trStudio('製卡', 'New Card', '作成')}</button>
              </div>
            </div>`).join('')}
      </div>

      <div class="space-y-2 pt-2">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <h4 class="text-xs font-extrabold text-slate-700 dark:text-slate-200">${trStudio(`知識筆記與階層標籤篩選（${state.notes.length} 筆）`, `Notes & Tag Filter (${state.notes.length})`, `知識ノート・階層タグ絞り込み（${state.notes.length} 件）`)}</h4>
          <div class="flex gap-1.5">
            <input id="lsTagFilterInput" type="text" value="${esc(state.selectedTagFilter)}" placeholder="${esc(trStudio('依階層標籤篩選（例：物理 / 力學）', 'Filter by tag path (e.g., Physics / Mechanics)', '階層タグで絞込（例：物理 / 力学）'))}" class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <button type="button" onclick="LearningStudio.applyTagFilter()" class="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-600 text-white text-xs font-bold">${trStudio('篩選', 'Filter', '絞り込み')}</button>
            <button type="button" onclick="LearningStudio.startReview({ tag: state.selectedTagFilter, includeAll: true, title: '${esc(trStudio('全部專業知識複習', 'All Studio Cards Review', '全専門カード復習'))}' })" class="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-bold">${trStudio('複習全部', 'Review All', 'すべて復習')}</button>
          </div>
        </div>
        <div class="space-y-2 max-h-60 overflow-y-auto">
          ${state.notes.map((n) => `
            <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="px-2 py-0.5 rounded-md bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 text-[10px] font-bold">${esc((modeMeta[n.mode] || {}).short || n.mode)}</span>
                  <span class="text-xs font-extrabold text-slate-900 dark:text-white truncate">${esc(n.title || trStudio('未命名筆記', 'Untitled Note', '無題のノート'))}</span>
                  ${n.tag_path ? `<span class="text-[10px] text-slate-400">· ${esc(n.tag_path)}</span>` : ''}
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5">${trStudio(`已生成 ${Number(n.card_count) || 1} 張考題卡`, `${Number(n.card_count) || 1} review cards generated`, `${Number(n.card_count) || 1} 枚のカードを生成済み`)}</div>
              </div>
              <button type="button" onclick="LearningStudio.deleteNote('${n.id}')" class="text-slate-400 hover:text-rose-500 text-xs px-2"><i class="fa-solid fa-trash"></i></button>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function renderCreateNoteTab() {
    const mode = state.selectedMode;
    const modeMeta = getModeMeta();
    if (!Array.isArray(state.mfRows) || state.mfRows.length === 0) {
      state.mfRows = getDefaultMfRows();
    }
    let modeBody = '';

    if (mode === 'multi_field') {
      modeBody = `
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-slate-700 dark:text-slate-200">${trStudio('自訂欄位（可增刪、折疊提示、正反向抽考）', 'Custom Fields (add/remove, foldable hints & reverse quiz)', 'カスタム項目（追加削除・折りたたみ・逆方向出題対応）')}</span>
            <button type="button" onclick="LearningStudio._addMfRow()" class="px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 text-[11px] font-bold">${trStudio('+ 新增欄位', '+ Add Field', '+ 項目追加')}</button>
          </div>
          ${state.mfRows.map((r, idx) => `
            <div class="grid grid-cols-12 gap-1.5 items-center">
              <input type="text" value="${esc(r.key)}" oninput="LearningStudio._updateMfRow(${idx},'key',this.value)" placeholder="${esc(trStudio('欄位名', 'Field', '項目名'))}" class="col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
              <input type="text" value="${esc(r.value)}" oninput="LearningStudio._updateMfRow(${idx},'value',this.value)" placeholder="${esc(trStudio('欄位內容', 'Value / content', '内容を入力'))}" class="col-span-6 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
              <label class="col-span-2 text-[10px] text-slate-500 flex items-center gap-1"><input type="checkbox" ${r.foldable ? 'checked' : ''} onchange="LearningStudio._updateMfRow(${idx},'foldable',this.checked)">${trStudio('折疊', 'Fold', '折畳')}</label>
              <button type="button" onclick="LearningStudio._removeMfRow(${idx})" class="col-span-1 text-slate-400 hover:text-rose-500 text-xs"><i class="fa-solid fa-xmark"></i></button>
            </div>`).join('')}
          <label class="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
            <input id="lsMfReverse" type="checkbox"> ${trStudio('同時生成反向抽考卡片', 'Also generate a reverse-direction card', '逆方向出題カードも同時生成')}
          </label>
        </div>`;
    } else if (mode === 'image_occlusion') {
      modeBody = `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <label class="px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer">
              <i class="fa-solid fa-upload mr-1"></i>${trStudio('上傳解剖圖／地圖／電路圖', 'Upload Diagram / Map / Image', '解剖図・地図・画像をアップロード')}
              <input type="file" accept="image/*" class="hidden" onchange="LearningStudio._handleOcclusionUpload(this)">
            </label>
            <span class="text-[11px] text-slate-500 dark:text-slate-400">${trStudio('上傳後直接在圖片上拖曳滑鼠／手指畫出遮罩，每個遮罩獨立成一張卡', 'Drag directly on the image to draw masks — each mask becomes its own review card.', '画像上をドラッグしてマスクを描画します（各マスクが独立カード化）。')}</span>
          </div>
          <div class="relative rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-900 overflow-hidden flex items-center justify-center min-h-[220px]">
            ${state.occImageDataUrl
              ? `<canvas id="lsOcclusionCanvas" class="max-w-full max-h-[340px] cursor-crosshair touch-none"></canvas>`
              : `<div class="text-xs text-slate-400 py-10">${trStudio('尚未上傳圖片', 'No image uploaded yet', '画像が未選択です')}</div>`}
          </div>
          ${state.occMasks.length > 0 ? `
            <div class="space-y-1.5">
              <div class="text-xs font-bold text-slate-700 dark:text-slate-200">${trStudio(`已建立 ${state.occMasks.length} 個遮罩考題（修改或刪除單一遮罩不影響其他卡片）：`, `${state.occMasks.length} occlusion cards created (editing/deleting one does not affect others):`, `${state.occMasks.length} 個のマスク問題を作成済み（個別編集・削除可能）：`)}</div>
              ${state.occMasks.map((m, i) => `
                <div class="flex items-center gap-2">
                  <span class="text-[11px] font-bold text-amber-600 w-10">#${i + 1}</span>
                  <input type="text" value="${esc(m.label)}" oninput="LearningStudio._setMaskLabel('${m.id}', this.value)" placeholder="${esc(trStudio('輸入此遮罩正確名稱（例：左心室）', 'Correct answer for this mask (e.g., Left Ventricle)', 'このマスクの正解を入力（例：左心室）'))}" class="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
                  <button type="button" onclick="LearningStudio._deleteMask('${m.id}')" class="px-2 py-1 text-rose-500 text-xs"><i class="fa-solid fa-trash"></i></button>
                </div>`).join('')}
            </div>` : ''}
        </div>`;
    } else if (mode === 'cloze') {
      modeBody = `
        <div class="space-y-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" onclick="LearningStudio._insertClozeTag(1)" class="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold">${trStudio('+ 插入 {{c1::答案::提示}}', '+ Insert {{c1::answer::hint}}', '+ {{c1::答え::ヒント}} を挿入')}</button>
            <button type="button" onclick="LearningStudio._insertClozeTag(2)" class="px-2.5 py-1 rounded-lg bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300 text-[11px] font-bold">${trStudio('+ 插入 {{c2::答案}}', '+ Insert {{c2::answer}}', '+ {{c2::答え}} を挿入')}</button>
          </div>
          <textarea id="lsClozeText" rows="4" placeholder="${esc(trStudio('範例：民法第 184 條規定，因故意或過失，不法侵害他人之權利者，負 {{c1::損害賠償責任::法律效果}}。', 'Example: Newton’s 2nd Law states that force equals {{c1::mass × acceleration::formula}}.', '例：ニュートンの運動第2法則は {{c1::F = ma::公式}} で表される。'))}" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <label class="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input id="lsClozeShowHint" type="checkbox" checked> ${trStudio('抽考時預設顯示提示文字', 'Show hint text by default during review', '出題時にデフォルトでヒントを表示')}
          </label>
        </div>`;
    } else if (mode === 'hierarchy_tag') {
      modeBody = `
        <div class="space-y-2">
          <input id="lsHierConcept" type="text" placeholder="${esc(trStudio('核心概念名稱（例：牛頓第二運動定律）', 'Core concept name (e.g., Newton’s 2nd Law)', '中心となる概念名（例：ニュートンの運動第2法則）'))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <textarea id="lsHierAnswer" rows="3" placeholder="${esc(trStudio('精簡核心定義／重點解答', 'Concise core definition / key answer', '簡潔な定義・要点まとめ'))}" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <input id="lsHierPrereqs" type="text" placeholder="${esc(trStudio('前置知識（逗號分隔，例：慣性定律, 加速度定義）', 'Prerequisites (comma-separated, e.g., Inertia, Acceleration)', '前提知識（カンマ区切り、例：慣性の法則, 加速度）'))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
        </div>`;
    } else if (mode === 'scenario_problem') {
      modeBody = `
        <div class="space-y-2">
          <textarea id="lsScenPrompt" rows="3" placeholder="${esc(trStudio('完整問題情境（例：計算題、物理應用、程式除錯案例或臨床病例）', 'Full problem scenario (e.g., calculation, debugging case, clinical vignette)', '問題シナリオ（例：計算問題・物理応用・デバッグ事例・臨床症例）'))}" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select id="lsScenType" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
              <option value="text">${trStudio('文字推導解答', 'Text / Explanation', '文章記述解答')}</option>
              <option value="numeric">${trStudio('數值計算解答', 'Numeric Answer', '数値計算解答')}</option>
              <option value="formula">${trStudio('公式推導解答', 'Formula Derivation', '数式導出解答')}</option>
            </select>
            <input id="lsScenAnswer" type="text" placeholder="${esc(trStudio('標準答案', 'Standard answer', '模範解答'))}" class="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          </div>
          <textarea id="lsScenSteps" rows="3" placeholder="${esc(trStudio('解題步驟（每行一個步驟）', 'Solution steps (one step per line)', '解答ステップ（1行につき1ステップ）'))}" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <input id="lsScenConcepts" type="text" placeholder="${esc(trStudio('關鍵觀念（逗號分隔）', 'Key concepts (comma-separated)', '重要概念（カンマ区切り）'))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
        </div>`;
    } else {
      modeBody = `
        <div class="space-y-2">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input id="lsCmpA" type="text" placeholder="${esc(trStudio('概念 A（例：動量 p=mv）', 'Concept A (e.g., Momentum p=mv)', '概念 A（例：運動量 p=mv）'))}" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
            <input id="lsCmpB" type="text" placeholder="${esc(trStudio('概念 B（例：動能 Ek=½mv²）', 'Concept B (e.g., Kinetic Energy Ek=½mv²)', '概念 B（例：運動エネルギー Ek=½mv²）'))}" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          </div>
          <textarea id="lsCmpDiff" rows="2" placeholder="${esc(trStudio('兩者核心差異', 'Core difference between A & B', '両者の本質的な違い'))}" class="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>
          <input id="lsCmpCriteria" type="text" placeholder="${esc(trStudio('辨識依據（判斷什麼時候用哪個）', 'Decision criteria (when to use which)', '判断基準（使い分けのポイント）'))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <input id="lsCmpMistakes" type="text" placeholder="${esc(trStudio('常見錯誤與陷阱', 'Common mistakes & traps', 'よくある間違い・注意点'))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <input id="lsCmpScenario" type="text" placeholder="${esc(trStudio('情境判斷題（選填：自動額外生成一張情境辨析卡）', 'Diagnostic scenario (optional: generates an extra quiz card)', '診断シナリオ（任意：追加の識別カードを自動生成）'))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
          <input id="lsCmpCorrect" type="text" placeholder="${esc(trStudio('情境題正確概念（填概念 A 或 B 名稱）', 'Correct concept for scenario (Concept A or B)', 'シナリオの正解概念（概念 A または B）'))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
        </div>`;
    }

    return `
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        ${Object.entries(modeMeta).map(([mId, m]) => `
          <button type="button" onclick="LearningStudio._selectMode('${mId}')" class="p-2 rounded-xl border text-left text-xs font-bold flex items-center gap-1.5 ${mode === mId ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}">
            <i class="fa-solid ${m.icon}"></i><span class="truncate">${m.short}</span>
          </button>`).join('')}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <select id="lsNoteSubject" class="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1C1C1E] text-xs text-slate-900 dark:text-white">
          ${buildSubjectSelectOptions(state.selectedSubjectId, trStudio('目標科目（選填）', 'Target Subject (Optional)', '対象科目（任意）'))}
        </select>
        <select id="lsNoteExam" class="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1C1C1E] text-xs text-slate-900 dark:text-white">
          <option value="">${trStudio('不綁定考試專案', 'No Exam Plan', '試験プラン未指定')}</option>
          ${state.exams.map((e) => `<option value="${e.id}" ${state.selectedExamId === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
        </select>
        <input id="lsNoteTitle" type="text" placeholder="${esc(trStudio('知識卡片標題', 'Card / Note Title', 'カード・ノートのタイトル'))}" class="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1C1C1E] text-xs text-slate-900 dark:text-white">
      </div>

      <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700">${modeBody}</div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input id="lsNoteTagPath" type="text" placeholder="${esc(trStudio('階層標籤路徑（例：物理 / 力學 / 牛頓定律）', 'Tag path (e.g., Physics / Mechanics / Newton)', '階層タグ（例：物理 / 力学 / ニュートン）'))}" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
        <input id="lsNoteHint" type="text" placeholder="${esc(trStudio('提示欄位（複習時可選擇展開）', 'Optional hint (toggleable during review)', 'ヒント欄（復習時に任意で表示）'))}" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
      </div>
      <textarea id="lsNoteExtended" rows="2" placeholder="${esc(trStudio('延伸解釋（預設折疊，不干擾主動回憶）', 'Extended explanation (collapsed by default to protect active recall)', '詳細解説（デフォルト折畳み・想起学習の妨げになりません）'))}" class="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>

      <div class="flex justify-end">
        <button type="button" onclick="LearningStudio.saveNote()" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm"><i class="fa-solid fa-floppy-disk mr-1.5"></i>${trStudio('建立筆記並自動生成字卡', 'Save Note & Generate Cards', '保存してカードを自動生成')}</button>
      </div>`;
  }

  function renderExamsTab() {
    return `
      <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input id="lsExamName" type="text" placeholder="${esc(trStudio('考試名稱（例：2027 學測英文）', 'Exam name (e.g., TOEFL / Physics Final)', '試験名（例：TOEIC・物理期末試験）'))}" class="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
        <input id="lsExamSubject" type="text" placeholder="${esc(trStudio('學習科目', 'Subject', '科目'))}" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
        <input id="lsExamDate" type="date" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
        <div class="sm:col-span-4 flex justify-end">
          <button type="button" onclick="LearningStudio.createExam()" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold"><i class="fa-solid fa-plus mr-1"></i>${trStudio('建立獨立考試專案', 'Create Exam Plan', '試験プランを作成')}</button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        ${state.exams.length === 0
          ? `<div class="col-span-full text-center py-8 text-xs text-slate-400">${trStudio('尚未建立考試專案。不同考試的字卡、進度與錯題本彼此完全獨立。', 'No exam plans yet. Each exam keeps its own cards, progress & mistake deck.', 'まだ試験プランがありません。試験ごとにカード・進捗・弱点ノートを独立管理できます。')}</div>`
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
                    <div class="text-[11px] text-slate-500">${esc(e.subject_name || trStudio('綜合科目', 'General', '総合科目'))}${e.exam_date ? ` · ${esc(String(e.exam_date).slice(0, 10))}` : ''}</div>
                  </div>
                  <div class="flex items-center gap-1.5">
                    ${dLeft !== null ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">${dLeft >= 0 ? trStudio(`倒數 ${dLeft} 天`, `In ${dLeft}d`, `あと${dLeft}日`) : trStudio('已結束', 'Ended', '終了')}</span>` : ''}
                    <button type="button" onclick="LearningStudio.deleteExam('${e.id}')" class="text-slate-400 hover:text-rose-500 text-xs"><i class="fa-solid fa-trash"></i></button>
                  </div>
                </div>
                <div class="space-y-1">
                  <div class="flex justify-between text-[11px] text-slate-500"><span>${trStudio(`精熟進度 ${mastered}/${total}`, `Mastery ${mastered}/${total}`, `習得進捗 ${mastered}/${total}`)}</span><span>${pct}%</span></div>
                  <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden"><div class="h-full bg-emerald-500" style="width:${pct}%"></div></div>
                </div>
                <div class="flex gap-1.5 flex-wrap">
                  <button type="button" onclick="LearningStudio.startReview({ examId: '${e.id}', includeAll: true, title: '${esc(e.name)}' })" class="flex-1 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold">${trStudio('開始複習', 'Review', '復習開始')}</button>
                  <button type="button" onclick="LearningStudio.startReview({ examId: '${e.id}', wrongOnly: true, includeAll: true, title: '${esc(e.name)} · ${esc(trStudio('錯題本', 'Mistakes', '弱点'))}' })" class="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold">${trStudio(`錯題 (${wrongCnt})`, `Mistakes (${wrongCnt})`, `弱点 (${wrongCnt})`)}</button>
                  <button type="button" onclick="LearningStudio._selectExamForCreate('${e.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold">${trStudio('+ 製卡', '+ Card', '+ 作成')}</button>
                </div>
              </div>`;
          }).join('')}
      </div>`;
  }

  function renderAiTab() {
    const preview = state.aiPreview;
    const modeMeta = getModeMeta();
    return `
      <div class="space-y-3">
        <div class="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200 leading-relaxed">
          <i class="fa-solid fa-shield-halved mr-1.5"></i>${trStudio(
            '<strong>AI 智慧製卡（預覽確認制）</strong>：貼上筆記、法條、公式或教材後，AI 會自動分析結構、選擇最適合的六大模式、檢查重複並標示不確定項目；<strong>必須經由你預覽確認才會正式入庫</strong>。',
            '<strong>AI Smart Card Builder (Preview First)</strong>: Paste notes, laws, formulas, or textbook excerpts. AI selects the best study mode, checks duplicates, and flags uncertain items — <strong>nothing is saved until you review and confirm</strong>.',
            '<strong>AI スマートカード作成（プレビュー確認制）</strong>：ノート・条文・公式・教材を貼り付けると、AIが最適な6モードを自動判定し重複や要確認項目をマークします。<strong>プレビュー確認後にのみ保存されます</strong>。'
          )}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select id="lsAiSubject" class="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1C1C1E] text-xs text-slate-900 dark:text-white">
            ${buildSubjectSelectOptions(state.aiDraftSubject || state.selectedSubjectId || '', trStudio('目標科目（選填・內含 10 大領域）', 'Target Subject (Optional · 10 Domains)', '対象科目（任意・10分野内蔵）'))}
          </select>
          <select id="lsAiMode" class="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1C1C1E] text-xs text-slate-900 dark:text-white">
            <option value="">${trStudio('自動判斷最適合模式', 'Auto-select best mode', '最適なモードを自動判定')}</option>
            <option value="cloze">${trStudio('漸進式填空', 'Cloze Deletion', '段階的穴埋め')}</option>
            <option value="multi_field">${trStudio('多欄位自訂模板', 'Multi-Field Template', '多項目テンプレート')}</option>
            <option value="scenario_problem">${trStudio('情境應用解題', 'Scenario & Problem', '応用・問題解決')}</option>
            <option value="comparison_diagnosis">${trStudio('比較辨析診斷', 'Compare & Diagnose', '比較・誤答診断')}</option>
            <option value="hierarchy_tag">${trStudio('階層標籤知識', 'Concept Hierarchy', '階層タグ知識')}</option>
          </select>
          <select id="lsAiCount" class="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1C1C1E] text-xs text-slate-900 dark:text-white">
            <option value="3">${trStudio('最多生成 3 張', 'Up to 3 cards', '最大 3 枚生成')}</option>
            <option value="5" selected>${trStudio('最多生成 5 張', 'Up to 5 cards', '最大 5 枚生成')}</option>
            <option value="8">${trStudio('最多生成 8 張', 'Up to 8 cards', '最大 8 枚生成')}</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap text-[11px]">
          <span class="text-slate-500 dark:text-slate-400 font-semibold">${trStudio('快速範例：', 'Quick Templates:', '例文テンプレート：')}</span>
          <button type="button" onclick="LearningStudio._fillAiSample('pt')" class="px-2.5 py-1 rounded-full bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#007AFF] cursor-pointer">${trStudio('物理治療・旋轉肌袖', 'PT · Rotator Cuff', '理学療法・回旋筋腱板')}</button>
          <button type="button" onclick="LearningStudio._fillAiSample('law')" class="px-2.5 py-1 rounded-full bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#007AFF] cursor-pointer">${trStudio('民法條文填空', 'Civil Law Cloze', '民法条文穴埋め')}</button>
          <button type="button" onclick="LearningStudio._fillAiSample('lang')" class="px-2.5 py-1 rounded-full bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#007AFF] cursor-pointer">${trStudio('進階英文辨析', 'English Comparison', '英語類義語比較')}</button>
        </div>
        <textarea id="lsAiSourceText" rows="5" placeholder="${esc(trStudio('在此貼上教材段落、課堂筆記、公式推導、法條或題目...', 'Paste textbook paragraphs, lecture notes, formulas, statutes, or practice problems here...', '教材・授業ノート・公式導出・条文・問題文をここに貼り付けてください...'))}" class="w-full p-3.5 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1C1C1E] text-xs text-slate-900 dark:text-white"></textarea>
        <div class="flex justify-end">
          <button type="button" id="lsAiGenBtn" onclick="LearningStudio.runAiGenerate()" class="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-bold shadow-xs cursor-pointer"><i class="fa-solid fa-wand-magic-sparkles mr-1.5"></i>${trStudio('產生預覽字卡（尚未寫入）', 'Generate Preview Cards (Not Saved Yet)', 'プレビューカードを生成（未保存）')}</button>
        </div>

        ${preview ? `
          <div class="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <div class="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">${trStudio('AI 分析：', 'AI Analysis: ', 'AI 分析：')}${esc(preview.analysis || trStudio('已完成考點拆解', 'Key points extracted', '重要ポイントを抽出完了'))}</div>
              <button type="button" onclick="LearningStudio.confirmSaveAiPreview()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold">${trStudio(`確認寫入已勾選卡片 (${state.aiSelectedIds.size})`, `Save Selected Cards (${state.aiSelectedIds.size})`, `選択したカードを保存 (${state.aiSelectedIds.size})`)}</button>
            </div>
            <div class="space-y-2">
              ${(preview.previewCards || []).map((c) => `
                <label class="block p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer">
                  <div class="flex items-start gap-2">
                    <input type="checkbox" ${state.aiSelectedIds.has(c.tempId) ? 'checked' : ''} onchange="LearningStudio._toggleAiSelect('${c.tempId}', this.checked)" class="mt-0.5">
                    <div class="flex-1 min-w-0 space-y-1">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">${esc((modeMeta[c.mode] || {}).short || c.mode)}</span>
                        <span class="text-xs font-extrabold text-slate-900 dark:text-white">${esc(c.title)}</span>
                        <span class="text-[10px] text-slate-400">${esc(c.difficultyTag)}</span>
                        ${c.isDuplicateWarning ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">${trStudio('⚠️ 疑似重複', '⚠️ Possible Duplicate', '⚠️ 重複の可能性')}</span>` : ''}
                        ${c.uncertain ? `<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">${trStudio('❓ 需人工核對', '❓ Needs Check', '❓ 要確認')}</span>` : ''}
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
        toast(trStudio('目前沒有待複習卡片！', 'No cards due for review right now!', '復習待ちのカードはありません！'), 'info');
        return;
      }
      state.reviewQueue = cards;
      state.reviewIndex = 0;
      state.reviewRevealed = false;
      state.reviewShowHint = false;
      state.reviewShowExtended = false;
      state.reviewTitle = f.title || trStudio('FSRS 專業複習', 'FSRS Studio Review', 'FSRS 専門復習');
      const modal = ensureModalRoot('lzhLearningReviewModal');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      renderReviewModal();
    } catch (err) {
      toast(trStudio('載入複習卡片失敗：', 'Failed to load review cards: ', 'カードの読み込みに失敗：') + (err && err.message ? err.message : err), 'error');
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
      toast(trStudio('本次複習全部完成！', 'Review session complete!', '今回の復習をすべて完了しました！'), 'success');
      void refreshWorkspaceData();
      return;
    }

    const p = card.prompt_json || {};
    const a = card.answer_json || {};
    const mode = card.mode;
    const modeMeta = getModeMeta();
    const revealed = state.reviewRevealed;

    let frontHtml = '';
    let backHtml = '';

    if (mode === 'image_occlusion') {
      frontHtml = `
        <div class="text-xs font-bold text-amber-600 mb-2">${trStudio('請辨識圖片中紅色高亮遮罩區域的名稱', 'Identify the red highlighted mask area in the image', '画像の赤色ハイライト箇所の名称を答えてください')}</div>
        <div class="flex justify-center"><canvas id="lsReviewOccCanvas" class="max-w-full max-h-[300px] rounded-xl border border-slate-200 dark:border-slate-700"></canvas></div>`;
      backHtml = `<div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm font-extrabold text-emerald-800 dark:text-emerald-200">${trStudio('答案：', 'Answer: ', '正解：')}${esc(a.label || trStudio('已揭曉', 'Revealed', '表示済み'))}</div>`;
    } else if (mode === 'cloze') {
      frontHtml = `<div class="text-base font-bold leading-relaxed text-slate-900 dark:text-white">${esc(p.maskedText || p.text || '')}</div>`;
      backHtml = `<div class="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1">
        <div class="text-xs font-bold text-emerald-700 dark:text-emerald-300">${trStudio('完整內容：', 'Full Text:', '全文：')}</div>
        <div class="text-sm font-bold text-slate-900 dark:text-white">${esc(a.fullText || '')}</div>
      </div>`;
    } else if (mode === 'scenario_problem') {
      frontHtml = `
        <div class="text-sm font-bold leading-relaxed text-slate-900 dark:text-white whitespace-pre-wrap">${esc(p.scenario || '')}</div>
        <textarea rows="3" placeholder="${esc(trStudio('在此輸入你的答案或推導過程（支援文字／數值／公式）...', 'Type your answer or derivation steps here...', '解答や途中計算をここに入力...'))}" class="w-full mt-3 p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"></textarea>`;
      backHtml = `
        <div class="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
          <div class="font-extrabold text-emerald-800 dark:text-emerald-200 text-sm">${trStudio('標準解答：', 'Answer: ', '模範解答：')}${esc(a.standardAnswer || '')}</div>
          ${Array.isArray(a.solutionSteps) && a.solutionSteps.length > 0 ? `<div><strong>${trStudio('解題步驟：', 'Steps:', '解答ステップ：')}</strong><ol class="list-decimal ml-4 mt-1 space-y-0.5">${a.solutionSteps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>` : ''}
          ${Array.isArray(a.keyConcepts) && a.keyConcepts.length > 0 ? `<div><strong>${trStudio('關鍵觀念：', 'Key Concepts:', '重要概念：')}</strong>${a.keyConcepts.map((k) => `<span class="inline-block px-2 py-0.5 mr-1 rounded bg-white dark:bg-slate-800 border border-emerald-200">${esc(k)}</span>`).join('')}</div>` : ''}
        </div>`;
    } else if (mode === 'comparison_diagnosis') {
      frontHtml = p.questionType === 'diagnosis'
        ? `<div class="text-xs font-bold text-indigo-600 mb-1">${trStudio('情境判斷：', 'Diagnostic Case: ', '状況判断：')}${esc(p.conceptA)} vs ${esc(p.conceptB)}</div><div class="text-sm font-bold text-slate-900 dark:text-white">${esc(p.diagnosticScenario)}</div>`
        : `<div class="text-base font-extrabold text-slate-900 dark:text-white">${esc(p.promptText || `${p.conceptA} vs ${p.conceptB}`)}</div>`;
      backHtml = `
        <div class="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5 text-xs text-slate-800 dark:text-slate-100">
          ${a.correctConcept ? `<div class="font-extrabold text-sm text-emerald-700 dark:text-emerald-300">${trStudio('應選用：', 'Correct Concept: ', '正解概念：')}${esc(a.correctConcept)}</div>` : ''}
          ${a.differences ? `<div><strong>${trStudio('核心差異：', 'Key Differences: ', '本質的な違い：')}</strong>${esc(a.differences)}</div>` : ''}
          ${a.criteria ? `<div><strong>${trStudio('辨識依據：', 'Criteria: ', '判断基準：')}</strong>${esc(a.criteria)}</div>` : ''}
          ${a.commonMistakes ? `<div class="text-rose-600 dark:text-rose-300"><strong>${trStudio('常見錯誤：', 'Common Pitfalls: ', 'よくある誤り：')}</strong>${esc(a.commonMistakes)}</div>` : ''}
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
      <header class="shrink-0 bg-white/92 dark:bg-[#1C1C1E]/92 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] px-3 sm:px-4 flex items-center justify-between gap-2"
        style="padding-top: calc(env(safe-area-inset-top, var(--lzh-safe-top, 0px)) + 8px); padding-bottom: 10px;">
        <button type="button" onclick="LearningStudio.closeReviewModal()" class="min-h-[40px] px-2.5 py-1.5 rounded-xl text-[#007AFF] text-[15px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0">
          <i class="fa-solid fa-chevron-left text-sm"></i><span>${trStudio('返回', 'Back', '戻る')}</span>
        </button>
        <div class="text-center min-w-0">
          <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${esc(state.reviewTitle)}</div>
          <div class="text-[11px] font-mono text-slate-400">${state.reviewIndex + 1} / ${state.reviewQueue.length}${card.tag_path ? ` · ${esc(card.tag_path)}` : ''}</div>
        </div>
        <div class="w-16 shrink-0"></div>
      </header>
      <div class="lzh-studio-scroll flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div class="max-w-xl mx-auto p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] space-y-4">
          <div class="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-[#2C2C2E] text-[10.5px] font-bold text-slate-600 dark:text-slate-300">${esc((modeMeta[mode] || {}).label || mode)}</div>
          <div>${frontHtml}</div>
          ${card.hint ? `
            <div>
              <button type="button" onclick="LearningStudio._toggleReviewHint()" class="text-xs font-bold text-amber-600 hover:underline cursor-pointer"><i class="fa-solid fa-lightbulb mr-1"></i>${state.reviewShowHint ? trStudio('隱藏提示', 'Hide Hint', 'ヒントを隠す') : trStudio('顯示提示', 'Show Hint', 'ヒントを表示')}</button>
              ${state.reviewShowHint ? `<div class="mt-1.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-200">${esc(card.hint)}</div>` : ''}
            </div>` : ''}
          ${revealed ? backHtml : ''}
          ${revealed && card.extended_explanation ? `
            <div>
              <button type="button" onclick="LearningStudio._toggleReviewExtended()" class="text-xs font-bold text-slate-500 hover:underline cursor-pointer"><i class="fa-solid fa-chevron-down mr-1"></i>${state.reviewShowExtended ? trStudio('收合延伸解釋', 'Hide Extended Explanation', '詳細解説を閉じる') : trStudio('展開延伸解釋（預設折疊）', 'Show Extended Explanation', '詳細解説を開く')}</button>
              ${state.reviewShowExtended ? `<div class="mt-1.5 p-3 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">${esc(card.extended_explanation)}</div>` : ''}
            </div>` : ''}
        </div>
      </div>
      <footer class="shrink-0 px-4 pt-3 bg-white/92 dark:bg-[#1C1C1E]/92 backdrop-blur-xl border-t border-black/[0.06] dark:border-white/[0.08]"
        style="padding-bottom: calc(env(safe-area-inset-bottom, var(--lzh-safe-bottom, 0px)) + 12px);">
        <div class="max-w-xl mx-auto">
          ${!revealed
            ? `<button type="button" onclick="LearningStudio._revealAnswer()" class="w-full min-h-[48px] py-3 rounded-2xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-bold cursor-pointer">${trStudio('顯示答案', 'Show Answer', '答えを見る')}</button>`
            : `<div class="grid grid-cols-4 gap-2">
                 <button type="button" onclick="LearningStudio._rateCard(1)" class="min-h-[46px] py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer">${trStudio('重來', 'Again', 'もう一度')}</button>
                 <button type="button" onclick="LearningStudio._rateCard(2)" class="min-h-[46px] py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer">${trStudio('困難', 'Hard', '難しい')}</button>
                 <button type="button" onclick="LearningStudio._rateCard(3)" class="min-h-[46px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">${trStudio('良好', 'Good', '良い')}</button>
                 <button type="button" onclick="LearningStudio._rateCard(4)" class="min-h-[46px] py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer">${trStudio('簡單', 'Easy', '簡単')}</button>
               </div>`}
        </div>
      </footer>`;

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
      if (!Array.isArray(state.mfRows)) state.mfRows = getDefaultMfRows();
      state.mfRows.push({ key: '', value: '', foldable: false, isHint: false });
      renderWorkspace();
    },
    _updateMfRow(idx, field, val) {
      if (Array.isArray(state.mfRows) && state.mfRows[idx]) state.mfRows[idx][field] = val;
    },
    _removeMfRow(idx) {
      if (Array.isArray(state.mfRows) && state.mfRows.length > 1) {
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
      const selected = el.value.slice(start, end) || trStudio('答案', 'answer', '答え');
      const hintTxt = trStudio('提示', 'hint', 'ヒント');
      const snippet = `{{c${idx}::${selected}${idx === 1 ? `::${hintTxt}` : ''}}}`;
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
        toast(trStudio('科目已建立！', 'Subject created!', '科目を作成しました！'), 'success');
        await refreshWorkspaceData();
      } catch (err) {
        toast(trStudio('建立科目失敗：', 'Failed to create subject: ', '科目の作成に失敗：') + (err.message || err), 'error');
      }
    },
    async deleteSubject(id) {
      try {
        await global.LzhApi.learning.deleteSubject(id);
        toast(trStudio('已刪除科目', 'Subject deleted', '科目を削除しました'), 'info');
        await refreshWorkspaceData();
      } catch (err) {
        toast(trStudio('刪除失敗：', 'Delete failed: ', '削除に失敗：') + (err.message || err), 'error');
      }
    },
    applyTagFilter() {
      state.selectedTagFilter = document.getElementById('lsTagFilterInput')?.value?.trim() || '';
      void refreshWorkspaceData();
    },
    async deleteNote(id) {
      try {
        await global.LzhApi.learning.deleteNote(id);
        toast(trStudio('已刪除筆記與關聯卡片', 'Note and linked cards deleted', 'ノートと関連カードを削除しました'), 'info');
        await refreshWorkspaceData();
      } catch (err) {
        toast(trStudio('刪除失敗：', 'Delete failed: ', '削除に失敗：') + (err.message || err), 'error');
      }
    },
    async saveNote() {
      const mode = state.selectedMode;
      const rawSubjVal = document.getElementById('lsNoteSubject')?.value || '';
      let subjectId = rawSubjVal && !rawSubjVal.startsWith('preset:') ? rawSubjVal : null;
      if (!subjectId && rawSubjVal && rawSubjVal.startsWith('preset:') && global.LzhApi && global.LzhApi.learning) {
        const presetMeta = getPresetSubjectOptions().find((p) => p.value === rawSubjVal);
        if (presetMeta) {
          try {
            const created = await global.LzhApi.learning.createSubject({
              domainType: presetMeta.domainType,
              name: presetMeta.label.split('（')[0].trim()
            });
            if (created && created.subject && created.subject.id) subjectId = created.subject.id;
          } catch (_) {}
        }
      }
      const examId = document.getElementById('lsNoteExam')?.value || null;
      const title = document.getElementById('lsNoteTitle')?.value?.trim() || '';
      const tagPath = document.getElementById('lsNoteTagPath')?.value?.trim() || '';
      const hint = document.getElementById('lsNoteHint')?.value?.trim() || '';
      const extendedExplanation = document.getElementById('lsNoteExtended')?.value?.trim() || '';

      let fields = {};
      let media = {};
      let prerequisites = [];

      if (mode === 'multi_field') {
        const rows = Array.isArray(state.mfRows) ? state.mfRows : getDefaultMfRows();
        rows.forEach((r) => {
          if (r.key.trim()) fields[r.key.trim()] = r.value;
        });
        fields._fieldOrder = rows.filter((r) => r.key.trim()).map((r) => ({ key: r.key.trim(), foldable: r.foldable }));
        fields._enableReverse = Boolean(document.getElementById('lsMfReverse')?.checked);
      } else if (mode === 'image_occlusion') {
        if (!state.occImageDataUrl || state.occMasks.length === 0) {
          toast(trStudio('請先上傳圖片並至少畫出 1 個遮罩區域', 'Please upload an image and draw at least 1 mask first.', '先に画像をアップロードし、マスクを1つ以上描いてください。'), 'warning');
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
          title: title || fields.concept || fields.conceptA || trStudio('知識筆記', 'Study Note', '知識ノート'),
          fields,
          media,
          tagPath,
          tags: tagPath.split('/').map((s) => s.trim()).filter(Boolean),
          prerequisites,
          hint,
          extendedExplanation
        });
        const cardCnt = (res.cards || []).length;
        toast(trStudio(`建立成功！已自動生成 ${cardCnt} 張字卡`, `Saved! ${cardCnt} cards generated.`, `保存完了！${cardCnt} 枚のカードを生成しました。`), 'success');
        state.occMasks = [];
        state.activeTab = 'subjects';
        await refreshWorkspaceData();
      } catch (err) {
        toast(trStudio('建立失敗：', 'Save failed: ', '作成に失敗：') + (err.message || err), 'error');
      }
    },
    async createExam() {
      const name = document.getElementById('lsExamName')?.value?.trim() || '';
      const subjectName = document.getElementById('lsExamSubject')?.value?.trim() || '';
      const examDate = document.getElementById('lsExamDate')?.value || null;
      if (!name) {
        toast(trStudio('請輸入考試名稱', 'Please enter an exam name.', '試験名を入力してください。'), 'warning');
        return;
      }
      try {
        await global.LzhApi.learning.createExam({ name, subjectName, examDate });
        toast(trStudio('獨立考試專案已建立！', 'Exam plan created!', '試験プランを作成しました！'), 'success');
        await refreshWorkspaceData();
      } catch (err) {
        toast(trStudio('建立考試失敗：', 'Failed to create exam: ', '試験プラン作成失敗：') + (err.message || err), 'error');
      }
    },
    async deleteExam(id) {
      try {
        await global.LzhApi.learning.deleteExam(id);
        toast(trStudio('已刪除考試專案', 'Exam plan deleted', '試験プランを削除しました'), 'info');
        await refreshWorkspaceData();
      } catch (err) {
        toast(trStudio('刪除失敗：', 'Delete failed: ', '削除に失敗：') + (err.message || err), 'error');
      }
    },
    _fillAiSample(kind) {
      const sel = document.getElementById('lsAiSubject');
      const box = document.getElementById('lsAiSourceText');
      if (!box) return;
      if (kind === 'pt') {
        if (sel) sel.value = 'preset:pt_anatomy';
        state.aiDraftSubject = 'preset:pt_anatomy';
        box.value = trStudio(
          '棘上肌（Supraspinatus）：起點為肩胛骨棘上窩，止點為肱骨大結節上刻面，由肩胛上神經（C5-C6）支配，負責啟動肩關節前 15 度外展並協助穩定盂肱關節；臨床常見夾擠症候群，可用 Empty Can Test 評估。',
          'Supraspinatus: Origin supraspinous fossa of scapula, Insertion superior facet of greater tubercle of humerus, Innervation suprascapular nerve (C5-C6), Action initiates first 15 deg shoulder abduction and stabilizes glenohumeral joint; tested via Empty Can Test.',
          '棘上筋（Supraspinatus）：起始は肩甲骨棘上窩、停止は上腕骨大結節上面、支配神経は肩甲上神経（C5-C6）。肩関節外転の初動15度を担い、Empty Can Testで評価する。'
        );
      } else if (kind === 'law') {
        if (sel) sel.value = 'preset:law';
        state.aiDraftSubject = 'preset:law';
        box.value = trStudio(
          '民法第 184 條第 1 項前段：因故意或過失，不法侵害他人之權利者，負損害賠償責任。要件包含：行為、不法性、侵害權利、損害、相當因果關係及故意或過失。',
          'Negligence elements in tort law: Duty of care, breach of duty, causation (actual & proximate), and legally recognizable damages.',
          '民法709条（不法行為）：故意又は過失によって他人の権利又は法律上保護される利益を侵害した者は、これによって生じた損害を賠償する責任を負う。'
        );
      } else {
        if (sel) sel.value = 'preset:language';
        state.aiDraftSubject = 'preset:language';
        box.value = trStudio(
          '辨析 affect（動詞，影響）與 effect（名詞，效果／動詞，促成）；resilient（有韌性的）常搭配 bounce back from adversity 使用。',
          'Compare affect (verb: to influence) vs effect (noun: result; verb: to bring about); resilient (able to recover quickly from adversity).',
          'affect（動詞：影響を与える）と effect（名詞：効果）の違い、および resilient（回復力のある）の用法を整理する。'
        );
      }
      box.focus();
    },
    async runAiGenerate() {
      const sourceText = document.getElementById('lsAiSourceText')?.value?.trim() || '';
      const rawSubjectVal = document.getElementById('lsAiSubject')?.value || '';
      state.aiDraftSubject = rawSubjectVal;
      const preferredMode = document.getElementById('lsAiMode')?.value || '';
      const maxCards = Number(document.getElementById('lsAiCount')?.value || 5);
      if (sourceText.length < 6) {
        toast(trStudio('請先貼上至少 6 字的筆記或教材內容', 'Please paste at least 6 characters of study material.', '6文字以上のノートまたは教材を貼り付けてください。'), 'warning');
        return;
      }
      // 先於最頂層檢查 AI 隱私授權，同意後當次立刻繼續生成，絕不被全螢幕頁壓在背後
      if (typeof global.ensureAiPrivacyConsent === 'function') {
        const consentOk = await global.ensureAiPrivacyConsent({ feature: 'learning_studio_ai' });
        if (!consentOk) return;
      }
      const btn = document.getElementById('lsAiGenBtn');
      if (btn) { btn.disabled = true; btn.textContent = trStudio('AI 分析拆解中...', 'Analyzing with AI...', 'AI で解析中...'); }
      try {
        const isPreset = rawSubjectVal.startsWith('preset:');
        const presetMeta = isPreset ? getPresetSubjectOptions().find((p) => p.value === rawSubjectVal) : null;
        const sub = !isPreset ? state.subjects.find((s) => s.id === rawSubjectVal) : null;
        const res = await global.LzhApi.learning.aiGenerate({
          sourceText,
          subjectId: sub ? sub.id : undefined,
          domainType: sub ? sub.domain_type : (presetMeta ? presetMeta.domainType : 'custom'),
          preferredMode: preferredMode || undefined,
          maxCards
        });
        state.aiPreview = res;
        state.aiSelectedIds = new Set((res.previewCards || []).filter((c) => !c.isDuplicateWarning).map((c) => c.tempId));
        renderWorkspace();
      } catch (err) {
        toast(err.message || trStudio('AI 製卡失敗', 'AI card generation failed', 'AI カード生成に失敗しました'), 'error');
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles mr-1.5"></i>${trStudio('產生預覽字卡（尚未寫入）', 'Generate Preview Cards (Not Saved Yet)', 'プレビューカードを生成（未保存）')}`; }
      }
    },
    async confirmSaveAiPreview() {
      if (!state.aiPreview) return;
      let rawSubjectId = document.getElementById('lsAiSubject')?.value || state.aiDraftSubject || '';
      let subjectId = rawSubjectId && !rawSubjectId.startsWith('preset:') ? rawSubjectId : null;
      if (!subjectId && rawSubjectId && rawSubjectId.startsWith('preset:') && global.LzhApi && global.LzhApi.learning) {
        const presetMeta = getPresetSubjectOptions().find((p) => p.value === rawSubjectId);
        if (presetMeta) {
          try {
            const created = await global.LzhApi.learning.createSubject({
              domainType: presetMeta.domainType,
              name: presetMeta.label.split('（')[0].trim()
            });
            if (created && created.subject && created.subject.id) {
              subjectId = created.subject.id;
            }
          } catch (_) {}
        }
      }
      const toSave = (state.aiPreview.previewCards || []).filter((c) => state.aiSelectedIds.has(c.tempId));
      if (toSave.length === 0) {
        toast(trStudio('請至少勾選一張卡片', 'Please select at least 1 card to save.', '保存するカードを1枚以上選択してください。'), 'warning');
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
      toast(trStudio(`已確認並正式寫入 ${savedCount} 筆 AI 字卡！`, `Saved ${savedCount} AI cards!`, `${savedCount} 件の AI カードを保存しました！`), 'success');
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
  if (typeof global.addEventListener === 'function') {
    global.addEventListener('lzh:language-changed', () => {
      state.mfRows = null;
      renderHomeHub();
      const ws = document.getElementById('lzhLearningWorkspaceModal');
      if (ws && !ws.classList.contains('hidden')) renderWorkspace();
      const wiz = document.getElementById('lzhPersonalizationModal');
      if (wiz && !wiz.classList.contains('hidden')) renderWizard();
      const rev = document.getElementById('lzhLearningReviewModal');
      if (rev && !rev.classList.contains('hidden')) renderReviewModal();
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
