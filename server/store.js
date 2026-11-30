'use strict';

/*
 * Atomic JSON file persistence store for user accounts and saved loan checklists.
 * Isolates storage logic from HTTP routes and business rules.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function createStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'kaagaz-db.json');

  let state = { users: [], checklists: [] };
  if (fs.existsSync(dbPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.checklists)) {
        state = parsed;
      }
    } catch {
      // Preserve clean empty state if file was unreadable.
      state = { users: [], checklists: [] };
    }
  }

  function persist() {
    const tmpPath = `${dbPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbPath);
  }

  function findUserByEmail(email) {
    const normalized = String(email || '').trim().toLowerCase();
    return state.users.find((u) => u.email === normalized) || null;
  }

  function findUserById(userId) {
    return state.users.find((u) => u.id === userId) || null;
  }

  function createUser({ name, email, passwordHash, preferredLang }) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (findUserByEmail(normalizedEmail)) {
      return null;
    }
    const user = {
      id: crypto.randomUUID(),
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      preferredLang: preferredLang || 'en',
      createdAt: new Date().toISOString()
    };
    state.users.push(user);
    persist();
    return user;
  }

  function listChecklistsByUser(userId) {
    return state.checklists
      .filter((item) => item.userId === userId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  function saveChecklist(userId, checklist) {
    const entry = {
      id: crypto.randomUUID(),
      userId,
      schemeName: checklist.schemeName,
      loanType: checklist.loanType,
      stage: checklist.stage,
      amountFormatted: checklist.amountFormatted,
      incomeFormatted: checklist.incomeFormatted,
      bank: checklist.bank,
      collateralFree: Boolean(checklist.collateralFree),
      documents: (checklist.documents || []).map((d) => ({
        id: d.id,
        label: d.label,
        checked: Boolean(d.checked)
      })),
      tip: checklist.tip,
      rejectionAdvice: checklist.rejectionAdvice || null,
      createdAt: new Date().toISOString()
    };
    state.checklists.push(entry);
    persist();
    return entry;
  }

  function updateChecklistDocs(userId, checklistId, checkedIds) {
    const entry = state.checklists.find((c) => c.id === checklistId && c.userId === userId);
    if (!entry) return null;
    const checkedSet = new Set(Array.isArray(checkedIds) ? checkedIds : []);
    entry.documents = entry.documents.map((doc) => ({
      ...doc,
      checked: checkedSet.has(doc.id)
    }));
    persist();
    return entry;
  }

  function deleteChecklist(userId, checklistId) {
    const idx = state.checklists.findIndex((c) => c.id === checklistId && c.userId === userId);
    if (idx === -1) return false;
    state.checklists.splice(idx, 1);
    persist();
    return true;
  }

  return {
    findUserByEmail,
    findUserById,
    createUser,
    listChecklistsByUser,
    saveChecklist,
    updateChecklistDocs,
    deleteChecklist
  };
}

module.exports = { createStore };
