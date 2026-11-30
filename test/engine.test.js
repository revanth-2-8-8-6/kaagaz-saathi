'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../server/engine');

test('full conversation flow produces personalized checklist and handles rejection advice', () => {
  const session = engine.createSession('en');
  assert.equal(session.step, engine.STEPS.ASK_LOAN_TYPE);

  let res = engine.processTurn(session, 'Business MUDRA loan');
  assert.equal(res.step, engine.STEPS.ASK_STAGE);

  res = engine.processTurn(session, 'My loan was rejected');
  assert.equal(res.step, engine.STEPS.ASK_AMOUNT);

  res = engine.processTurn(session, '3 lakh');
  assert.equal(res.step, engine.STEPS.ASK_INCOME);

  res = engine.processTurn(session, '2.4 lakh');
  assert.equal(res.step, engine.STEPS.ASK_BANK);

  res = engine.processTurn(session, 'SBI');
  assert.equal(res.step, engine.STEPS.DONE);
  assert.ok(res.checklist);
  assert.equal(res.checklist.collateralFree, true);
  assert.equal(res.checklist.bank, 'SBI');
  assert.ok(res.checklist.rejectionAdvice);
  assert.ok(res.checklist.documents.length >= 5);
});

test('engine switches to Telugu when Telugu input is given and resets cleanly', () => {
  const session = engine.createSession('en');
  const res = engine.processTurn(session, 'చదువు కోసం లోన్ కావాలి');
  assert.equal(res.lang, 'te');
  assert.equal(res.step, engine.STEPS.ASK_STAGE);

  const resetRes = engine.processTurn(session, 'restart');
  assert.equal(resetRes.step, engine.STEPS.ASK_LOAN_TYPE);
  assert.equal(resetRes.checklist, null);
});
