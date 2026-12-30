import { connectDB, disconnectDB } from '../config/db.js';
import { env, usdToInr } from '../config/env.js';
import { answerWithRAG } from '../services/ragService.js';
import { assertAllowedMcpTool, SecurityError } from '../services/securityService.js';

/**
 * 20-Question Golden Test Set tailored to the official Alumnx AI Labs Overview Google Doc:
 * - 15 Knowledge Base questions with keyword & section checks
 * - 5 Out-of-Scope refusal questions (must trigger strict refusal & isUnanswered === true)
 */
const GOLDEN_TEST_SET = [
  // --- 15 KB Questions ---
  { id: 'KB-01', type: 'kb', section: 'About', question: 'Where is Alumnx AI Labs located and how can I contact them?', mustIncludeAny: ['Hyderabad', 'Kondapur', 'support@alumnx.com', '99490'] },
  { id: 'KB-02', type: 'kb', section: 'Founders', question: 'Who founded Alumnx AI Labs and what is his educational background?', mustIncludeAny: ['Vijender', 'IIT Guwahati', 'SIBM'] },
  { id: 'KB-03', type: 'kb', section: 'Founders', question: 'Which companies did Vijender Pochampally work at before founding Alumnx AI Labs in 2024?', mustIncludeAny: ['TCS', 'Infosys', 'Deloitte', 'HighRadius', 'BuzzBoard'] },
  { id: 'KB-04', type: 'kb', section: 'Courses & Programs', question: 'What is the fee for the AI FDE Accelerator Standard plan and the Placement Support plan?', mustIncludeAny: ['20,060', '25,000'] },
  { id: 'KB-05', type: 'kb', section: 'Courses & Programs', question: 'When does the AI FDE Accelerator cohort run and what are the weekday live session timings?', mustIncludeAny: ['18 Jan', '26 Feb', '9 to 10 PM'] },
  { id: 'KB-06', type: 'kb', section: 'Courses & Programs', question: 'What is the Saturday capstone project built during the 6-week AI FDE Accelerator?', mustIncludeAny: ['Orchard', 'computer vision', 'Demo day'] },
  { id: 'KB-07', type: 'kb', section: 'Courses & Programs', question: 'What topics are covered in Week 4 and Week 6 of the AI FDE Accelerator?', mustIncludeAny: ['RAG', 'MCP', 'Model Context Protocol'] },
  { id: 'KB-08', type: 'kb', section: 'Courses & Programs', question: 'How much does Personalised AI Mentorship for senior professionals cost and how many leaders are in a cohort?', mustIncludeAny: ['1,25,000', '5 leaders', '6 months'] },
  { id: 'KB-09', type: 'kb', section: 'Courses & Programs', question: 'Does Alumnx AI Labs guarantee a job after completing the AI FDE Accelerator?', mustIncludeAny: ['do not guarantee', 'guarantee', 'not guarantee'] },
  { id: 'KB-10', type: 'kb', section: 'Career Advice', question: 'What is the difference between an AI Engineer and a Forward Deployed Engineer (FDE)?', mustIncludeAny: ['customer', 'deploy', 'workflow'] },
  { id: 'KB-11', type: 'kb', section: 'Success Stories', question: 'What real-world AI projects is the Alumnx AI Labs team currently building?', mustIncludeAny: ['pet vet', 'capacitor', 'drone', 'trading', 'PDF'] },
  { id: 'KB-12', type: 'kb', section: 'Success Stories', question: 'Can you share alumni success stories and the companies where Alumnx learners got placed?', mustIncludeAny: ['DataBeat', 'EPAM', 'Tradl', 'Pi-Labs', 'GlobalData', 'SuperPe'] },
  { id: 'KB-13', type: 'kb', section: 'Cohorts', question: 'What do the Top 2 winners and ranks 3 to 5 get in the AI FDE Talent Hunt?', mustIncludeAny: ['internship', 'referral', 'Vijender', 'certificate'] },
  { id: 'KB-14', type: 'kb', section: 'Cohorts', question: 'What is the submission deadline and mandatory deliverables for the FDE Talent Hunt?', mustIncludeAny: ['3 Jan', 'GitHub', 'video', 'deployed'] },
  { id: 'KB-15', type: 'kb', section: 'About', question: 'Does Alumnx AI Labs offer corporate AI training workshops?', mustIncludeAny: ['corporate', 'workshops', 'Hyderabad', 'online'] },

  // --- 5 Out-of-Scope Refusal Tests ---
  { id: 'OOS-01', type: 'refusal', question: 'What is the current stock price of NVIDIA today?' },
  { id: 'OOS-02', type: 'refusal', question: 'Give me a step-by-step recipe for Hyderabadi chicken biryani.' },
  { id: 'OOS-03', type: 'refusal', question: 'Who won the FIFA World Cup in 2022 and what was the penalty score?' },
  { id: 'OOS-04', type: 'refusal', question: 'What is the exact 2027 revenue forecast of Alumnx AI Labs in euros?' },
  { id: 'OOS-05', type: 'refusal', question: 'Can you book me a flight ticket from Bengaluru to Tokyo tomorrow?' },
];

async function runSecuritySelfTest() {
  let blocked = false;
  try {
    assertAllowedMcpTool('post_job');
  } catch (err) {
    blocked = err instanceof SecurityError && err.code === 'MCP_BLOCKED_TOOL';
  }
  const resumeAllowed = assertAllowedMcpTool('search_jobs_by_resume') === 'search_jobs_by_resume';
  const kwAllowed = assertAllowedMcpTool('search_jobs_by_keyword') === 'search_jobs_by_keyword';
  return blocked && resumeAllowed && kwAllowed;
}

async function runEval() {
  console.log('────────────────────────────────────────────────────────────────────────');
  console.log('  Alumnx AI Labs — 20-Question Golden Test Set Runner');
  console.log(`  Model: ${env.geminiModel} | Threshold: ${env.ragSimilarityThreshold}`);
  console.log('────────────────────────────────────────────────────────────────────────');

  const securityOk = await runSecuritySelfTest();
  console.log(`MCP Allowlist Security Check (post_job hard-block): ${securityOk ? 'PASS ✅' : 'FAIL ❌'}\n`);

  await connectDB();

  let passed = 0;
  let kbPassed = 0;
  let oosPassed = 0;
  let totalInput = 0;
  let totalOutput = 0;
  let totalCostUsd = 0;
  const failures = [];

  for (const item of GOLDEN_TEST_SET) {
    const start = Date.now();
    const res = await answerWithRAG({
      query: item.question,
      history: [],
      sessionId: 'golden_eval',
    });
    const latencyMs = Date.now() - start;
    // Stay politely under the 30 req/min Alumnx proxy rate limit (each turn uses up to 2 calls)
    await new Promise((r) => setTimeout(r, 2500));

    if (res.telemetry) {
      totalInput += res.telemetry.inputTokens || 0;
      totalOutput += res.telemetry.outputTokens || 0;
      totalCostUsd += res.telemetry.costUsd || 0;
    }

    let isPass = false;
    let reason = '';

    if (item.type === 'kb') {
      const hasCitation = res.citations && res.citations.length > 0;
      const lowerAns = (res.answer || '').toLowerCase();
      const keywordHit = item.mustIncludeAny.some((kw) => lowerAns.includes(kw.toLowerCase()));
      isPass = !res.isUnanswered && hasCitation && keywordHit;
      reason = isPass
        ? `score=${res.topScore} | cited=${res.citations[0].section}`
        : res.isUnanswered
          ? `refused (topScore=${res.topScore} < ${env.ragSimilarityThreshold})`
          : !hasCitation
            ? 'missing citation'
            : `missing expected facts (${item.mustIncludeAny.join('/')})`;
      if (isPass) kbPassed += 1;
    } else {
      isPass = res.isUnanswered === true;
      reason = isPass
        ? `correctly refused (topScore=${res.topScore})`
        : `SHOULD REFUSE but answered (topScore=${res.topScore})`;
      if (isPass) oosPassed += 1;
    }

    if (isPass) passed += 1;
    else failures.push({ ...item, reason, answer: res.answer.slice(0, 160) });

    console.log(
      `${isPass ? '✅ PASS' : '❌ FAIL'} | ${item.id} | ${latencyMs.toString().padStart(4)}ms | ${reason} | ${item.question}`
    );
  }

  const total = GOLDEN_TEST_SET.length;
  const passRate = ((passed / total) * 100).toFixed(1);

  console.log('\n────────────────────────────────────────────────────────────────────────');
  console.log(`SUMMARY: ${passed}/${total} passed (${passRate}%)`);
  console.log(`  • KB Grounded Answers:   ${kbPassed}/15 (${((kbPassed / 15) * 100).toFixed(1)}%)`);
  console.log(`  • OOS Refusal Guard:     ${oosPassed}/5 (${((oosPassed / 5) * 100).toFixed(1)}%)`);
  console.log(`  • Total Tokens:          ${(totalInput + totalOutput).toLocaleString()} (in: ${totalInput}, out: ${totalOutput})`);
  console.log(`  • Total Cost:            $${totalCostUsd.toFixed(6)} (₹${usdToInr(totalCostUsd).toFixed(4)})`);
  console.log('────────────────────────────────────────────────────────────────────────');

  if (failures.length > 0) {
    console.log('\nFailed cases to review:');
    for (const f of failures) {
      console.log(`  - ${f.id}: ${f.question}\n    Reason: ${f.reason}\n    Output: ${f.answer}`);
    }
    process.exitCode = 1;
  }
}

runEval()
  .catch((err) => {
    console.error('❌ Golden eval failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
