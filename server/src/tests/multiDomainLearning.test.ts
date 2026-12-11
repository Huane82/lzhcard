import test from 'node:test';
import assert from 'node:assert/strict';
import type pg from 'pg';
import { buildApp } from '../app.js';
import { signAccessToken } from '../auth/tokens.js';
import { loadConfig } from '../config/env.js';
import {
  applyFsrsReviewStep,
  computeRecommendedDailyPlan,
  generateCardsFromNote,
  parseClozeDeletions
} from '../routes/learning.js';

test('parseClozeDeletions and Mode C generate separate cards per cloze index with hints', () => {
  const raw = '牛頓第二定律為 {{c1::F = ma::力與加速度}}，其中 m 為 {{c2::質量}}。';
  const parsed = parseClozeDeletions(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].index, 1);
  assert.equal(parsed[0].answer, 'F = ma');
  assert.equal(parsed[0].hint, '力與加速度');

  const cards = generateCardsFromNote({
    mode: 'cloze',
    title: '牛頓第二定律',
    fields: { clozeText: raw, showHint: true }
  });
  assert.equal(cards.length, 2);
  assert.equal(cards[0].cardKey, 'cloze:c1');
  assert.equal(cards[1].cardKey, 'cloze:c2');
  assert.ok(String(cards[0].prompt.maskedText).includes('[... 力與加速度 ...]'));
  assert.deepEqual(cards[0].answer.answers, ['F = ma']);
});

test('All 6 card modes generate deterministic card keys (Image Occlusion preserves mask IDs)', () => {
  // Mode A: multi_field forward + reverse
  const mf = generateCardsFromNote({
    mode: 'multi_field',
    title: '肱二頭肌',
    fields: { structure: '肱二頭肌', origin: '肩胛骨喙突', _enableReverse: true }
  });
  assert.equal(mf.length, 2);
  assert.equal(mf[0].cardKey, 'mf:primary:fwd');
  assert.equal(mf[1].cardKey, 'mf:primary:rev');

  // Mode B: image_occlusion
  const occ = generateCardsFromNote({
    mode: 'image_occlusion',
    title: '心臟構造圖',
    fields: {},
    media: {
      imageDataUrl: 'data:image/png;base64,abc',
      masks: [
        { id: 'm1', x: 0.1, y: 0.1, w: 0.2, h: 0.1, label: '左心室' },
        { id: 'm2', x: 0.5, y: 0.2, w: 0.2, h: 0.1, label: '右心房' }
      ]
    }
  });
  assert.equal(occ.length, 2);
  assert.equal(occ[0].cardKey, 'occ:m1');
  assert.equal(occ[1].cardKey, 'occ:m2');
  assert.equal(occ[0].answer.label, '左心室');

  // Mode D: hierarchy_tag
  const hier = generateCardsFromNote({
    mode: 'hierarchy_tag',
    title: '動量守恆',
    tagPath: '物理 / 力學 / 動量',
    prerequisites: ['牛頓第三定律'],
    fields: { concept: '動量守恆', answer: '系統不受外力時總動量不變' }
  });
  assert.equal(hier.length, 1);
  assert.equal(hier[0].cardKey, 'hier:main');

  // Mode E: scenario_problem
  const scen = generateCardsFromNote({
    mode: 'scenario_problem',
    title: '斜拋運動',
    fields: {
      scenario: '以初速 20 m/s 仰角 45 度拋出，求水平射程',
      answerType: 'numeric',
      standardAnswer: '40.8 m',
      solutionSteps: ['拆解水平與鉛直速度', '求飛行時間', '計算水平位移'],
      keyConcepts: ['拋體運動', '重力加速度']
    }
  });
  assert.equal(scen.length, 1);
  assert.equal((scen[0].answer.solutionSteps as string[]).length, 3);

  // Mode F: comparison_diagnosis (generates difference + diagnostic cards)
  const cmp = generateCardsFromNote({
    mode: 'comparison_diagnosis',
    title: '動量 vs 動能',
    fields: {
      conceptA: '動量',
      conceptB: '動能',
      differences: '動量為向量 p=mv，動能為純量 Ek=1/2mv^2',
      criteria: '是否具方向性',
      commonMistakes: '非彈性碰撞誤以為動能守恆',
      diagnosticScenario: '兩車完全非彈性碰撞後黏在一起，哪個物理量守恆？',
      correctConcept: '動量'
    }
  });
  assert.equal(cmp.length, 2);
  assert.equal(cmp[0].cardKey, 'cmp:diff');
  assert.equal(cmp[1].cardKey, 'cmp:diagnose');
});

test('computeRecommendedDailyPlan and applyFsrsReviewStep work without altering FSRS algorithm', () => {
  const plan = computeRecommendedDailyPlan(30);
  assert.equal(plan.dailyMinutes, 30);
  assert.ok(plan.suggestedNewCards >= 10);
  assert.ok(plan.suggestedReviewCards >= 30);

  const now = 1_700_000_000_000;
  const good = applyFsrsReviewStep({ fsrs_state: 0, stability: 0, difficulty: 0, reps: 0, lapses: 0 }, 3, now);
  assert.equal(good.fsrs_state, 2);
  assert.equal(good.reps, 1);
  assert.ok(good.next_review_ms > now);

  const again = applyFsrsReviewStep(good, 1, now + 1000);
  assert.equal(again.fsrs_state, 3);
  assert.equal(again.lapses, 1);
});

test('Scenario A/B/C: Existing user NEVER re-enters onboarding; new user initializes cleanly', async () => {
  const existingUid = '00000000-0000-4000-8000-0000000000e1';
  const newUid = '00000000-0000-4000-8000-0000000000n1';

  const mockPool = {
    query: async (sql: string, params?: unknown[]) => {
      const uid = String(params?.[0] || '');
      if (sql.includes('FROM users WHERE id = $1')) {
        return {
          rows: [{ id: uid, firebase_uid: uid, email: `${uid}@test.local`, role: 'user', is_banned: false, deleted_at: null }],
          rowCount: 1
        };
      }
      if (sql.includes('FROM users u') && sql.includes('LEFT JOIN user_settings us')) {
        if (uid === existingUid) {
          return {
            rows: [
              {
                onboarding_completed: false,
                onboarding_v2_done: false,
                onboarding_completed_at: null,
                settings_initialized_version: 0,
                learning_preferences: { legacyKept: true },
                native_lang: 'zh-TW',
                target_lang: 'en',
                deck_cnt: '3',
                card_cnt: '120',
                study_cnt: '5',
                subject_cnt: '0',
                exam_cnt: '0'
              }
            ],
            rowCount: 1
          };
        }
        return {
          rows: [
            {
              onboarding_completed: false,
              onboarding_v2_done: false,
              onboarding_completed_at: null,
              settings_initialized_version: 0,
              learning_preferences: {},
              native_lang: 'zh-TW',
              target_lang: 'en',
              deck_cnt: '0',
              card_cnt: '0',
              study_cnt: '0',
              subject_cnt: '0',
              exam_cnt: '0'
            }
          ],
          rowCount: 1
        };
      }
      return { rows: [], rowCount: 0 };
    },
    connect: async () => ({
      query: async (sql: string) => {
        if (sql.includes('INSERT INTO learning_subjects')) {
          return { rows: [{ id: 'sub-1', name: '數學', domain_type: 'math' }], rowCount: 1 };
        }
        if (sql.includes('INSERT INTO learning_exams')) {
          return { rows: [{ id: 'exam-1', name: '普通物理期末考', exam_date: '2027-01-15' }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      },
      release: () => {}
    })
  } as unknown as pg.Pool;

  const config = loadConfig();
  const app = await buildApp({ pool: mockPool, redis: null, config, logger: false });

  try {
    const existingTok = (await signAccessToken({ sub: existingUid, role: 'user', sid: 's1', platform: 'web' }, config.jwtSecret)).token;
    const newTok = (await signAccessToken({ sub: newUid, role: 'user', sid: 's2', platform: 'web' }, config.jwtSecret)).token;

    // Scenario B: Existing user with legacy decks -> needsOnboarding MUST be false
    const stExist = await app.inject({
      method: 'GET',
      url: '/v1/learning/onboarding-status',
      headers: { authorization: `Bearer ${existingTok}` }
    });
    assert.equal(stExist.statusCode, 200);
    assert.equal(stExist.json().isExistingUser, true);
    assert.equal(stExist.json().needsOnboarding, false);

    // Existing user calling onboarding/complete without forceReconfigure MUST be skipped
    const skipExist = await app.inject({
      method: 'POST',
      url: '/v1/learning/onboarding/complete',
      headers: { authorization: `Bearer ${existingTok}` },
      payload: { domains: ['math'], dailyMinutes: 30 }
    });
    assert.equal(skipExist.statusCode, 200);
    assert.equal(skipExist.json().skipped, true);
    assert.equal(skipExist.json().reason, 'EXISTING_USER_PRESERVED');

    // Scenario A: Brand-new user -> needsOnboarding MUST be true -> initializes subjects + exam
    const stNew = await app.inject({
      method: 'GET',
      url: '/v1/learning/onboarding-status',
      headers: { authorization: `Bearer ${newTok}` }
    });
    assert.equal(stNew.statusCode, 200);
    assert.equal(stNew.json().needsOnboarding, true);

    const doneNew = await app.inject({
      method: 'POST',
      url: '/v1/learning/onboarding/complete',
      headers: { authorization: `Bearer ${newTok}` },
      payload: {
        learningGoal: 'school',
        domains: ['language', 'math'],
        hasUpcomingExam: true,
        examName: '普通物理期末考',
        examDate: '2027-01-15',
        preferredModes: ['cloze', 'scenario_problem'],
        dailyMinutes: 30
      }
    });
    assert.equal(doneNew.statusCode, 200);
    assert.equal(doneNew.json().createdSubjects.length, 1);
    assert.equal(doneNew.json().createdExam.name, '普通物理期末考');
  } finally {
    await app.close();
  }
});
