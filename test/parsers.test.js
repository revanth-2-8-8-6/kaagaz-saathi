'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const parsers = require('../server/parsers');

test('parseYesNo handles English, Hindi, Telugu, and mixed phrases', () => {
  assert.equal(parsers.parseYesNo('yes'), 'yes');
  assert.equal(parsers.parseYesNo('అవును సరే'), 'yes');
  assert.equal(parsers.parseYesNo('हाँ ठीक है'), 'yes');
  assert.equal(parsers.parseYesNo('ok no'), 'no');
  assert.equal(parsers.parseYesNo('కాదు'), 'no');
  assert.equal(parsers.parseYesNo('maybe later'), null);
});

test('parseLoanType detects education, business, agriculture, and home loans', () => {
  assert.equal(parsers.parseLoanType('I need an education loan for college'), 'education');
  assert.equal(parsers.parseLoanType('చదువు కోసం లోన్ కావాలి'), 'education');
  assert.equal(parsers.parseLoanType('दुकान के लिए मुद्रा लोन'), 'business');
  assert.equal(parsers.parseLoanType('రైతు పంట రుణం KCC'), 'agriculture');
  assert.equal(parsers.parseLoanType('home loan for house'), 'home');
  assert.equal(parsers.parseLoanType('hello world'), null);
});

test('parseAmount parses digits, lakhs, thousands, Telugu & Devanagari numerals', () => {
  assert.equal(parsers.parseAmount('50000'), 50000);
  assert.equal(parsers.parseAmount('2 lakh'), 200000);
  assert.equal(parsers.parseAmount('1.5 లక్షలు'), 150000);
  assert.equal(parsers.parseAmount('३ लाख'), 300000);
  assert.equal(parsers.parseAmount('25k'), 25000);
  assert.equal(parsers.parseAmount('abc'), null);
  assert.equal(parsers.parseAmount('100'), null);
});

test('parseBank normalizes major Indian banks and accepts custom names', () => {
  assert.equal(parsers.parseBank('State Bank of India'), 'SBI');
  assert.equal(parsers.parseBank('యూనియన్ బ్యాంక్'), 'Union Bank');
  assert.equal(parsers.parseBank('Andhra Pragathi Grameena Bank'), 'Regional Rural Bank (Grameen)');
  assert.equal(parsers.parseBank('Kotak Mahindra Bank'), 'Kotak Mahindra Bank');
  assert.equal(parsers.parseBank(''), null);
});
