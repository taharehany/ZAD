const DAY_MS = 86400000;
const ACTIVITY_TYPES = ['boolean', 'counter', 'pages', 'verses', 'minutes', 'custom'];
const HEX_ID = /^[a-f0-9]{64}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assert_(valid, code, message) {
  if (!valid) {
    const error = new Error(message);
    error.code = code;
    throw error;
  }
}
function invalid_(valid) { assert_(valid, 'INVALID', 'بعض البيانات غير صالحة.'); }
function string_(value, max, min = 0, trim = true) {
  invalid_(typeof value === 'string');
  const text = trim ? value.trim() : value;
  invalid_(text.length >= min && text.length <= max && !text.includes('\0'));
  return text;
}
function int_(value, min, max) {
  invalid_(Number.isInteger(value) && value >= min && value <= max);
  return value;
}
function bool_(value) { invalid_(typeof value === 'boolean'); return value; }
function find_(rows, predicate) {
  const result = rows.find(predicate);
  assert_(result, 'NOT_FOUND', 'السجل غير موجود.');
  return result;
}
function uuid_() { return Utilities.getUuid(); }
function dateKey_(now, timezone) { return Utilities.formatDate(new Date(now), timezone, 'yyyy-MM-dd'); }
function shiftDay_(date, days) { return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10); }
function validDate_(date) {
  invalid_(typeof date === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date + 'T00:00:00Z')) && shiftDay_(date, 0) === date);
  return date;
}
function lifecycle_(challenge, date) {
  if (date < challenge.startDate) return 'upcoming';
  return date >= shiftDay_(challenge.startDate, challenge.duration) ? 'completed' : 'active';
}
function clock_(challenge, now) {
  const date = dateKey_(now, challenge.timezone);
  let left = now;
  let right = now + 36 * 3600000;
  while (left + 1 < right) {
    const middle = Math.floor((left + right) / 2);
    if (dateKey_(middle, challenge.timezone) === date) left = middle;
    else right = middle;
  }
  return { date, closesAt: new Date(right).toISOString(), serverTime: new Date(now).toISOString() };
}
function currentChallenge_(challenge, now) {
  return { ...publicChallenge_(challenge), status: lifecycle_(challenge, dateKey_(now, challenge.timezone)) };
}
function pick_(source, fields) { return Object.fromEntries(fields.map(key => [key, source[key]])); }
function publicUser_(row) { return pick_(row, SCHEMA.Users.filter(key => key !== 'authProviderId')); }
function publicChallenge_(row) { return pick_(row, SCHEMA.Challenges); }
function publicActivity_(row) { return pick_(row, SCHEMA.ActivityTemplates); }
function publicInvitation_(row) { return pick_(row, SCHEMA.Invitations.filter(key => key !== 'codeHash')); }
function publicProgress_(row) {
  return pick_(row, ['id', 'challengeId', 'date', 'activityId', 'activityVersion', 'targetSnapshot', 'value', 'status', 'version']);
}
function publicReflection_(row) { return pick_(row, ['text', 'version']); }

function challenge_(store, id) { return find_(store.all('Challenges'), row => row.id === id); }
function membership_(store, user, id, allowAdmin = false) {
  const row = store.all('ChallengeParticipants').find(item => item.challengeId === id && item.userId === user.id);
  assert_(row?.status === 'active' || (allowAdmin && user.role === 'admin'), 'FORBIDDEN', 'لا تملك صلاحية الوصول إلى هذه الرحلة.');
}
function editable_(store, user, id, date, now) {
  const challenge = challenge_(store, id);
  membership_(store, user, id);
  const today = dateKey_(now, challenge.timezone);
  assert_(today === date && lifecycle_(challenge, today) === 'active', 'DAY_LOCKED', 'أُغلق هذا اليوم. تعذّر حفظ التغيير.');
  return challenge;
}
function activeTemplates_(templates, date) {
  const latest = new Map();
  for (const row of templates) {
    if (row.effectiveDate <= date && (latest.get(row.id)?.version ?? 0) < row.version) latest.set(row.id, row);
  }
  return [...latest.values()].filter(row => row.active).sort((a, b) => a.sortOrder - b.sortOrder);
}
function templateDays_(challenge, templates) {
  return Array.from({ length: challenge.duration }, (_, index) => {
    const date = shiftDay_(challenge.startDate, index);
    return { date, activities: activeTemplates_(templates, date).map(publicActivity_) };
  });
}
function personalDays_(templates, progress, reflections) {
  const journal = new Map(reflections.map(row => [row.date, publicReflection_(row)]));
  const entries = new Map();
  for (const row of progress) {
    if (!entries.has(row.date)) entries.set(row.date, []);
    entries.get(row.date).push(publicProgress_(row));
  }
  return templates.map(day => ({ ...day, progress: entries.get(day.date) || [], reflection: journal.get(day.date) || null }));
}
function ownDays_(store, user, challenge) {
  const templates = templateDays_(challenge, store.all('ActivityTemplates').filter(row => row.challengeId === challenge.id));
  const progress = store.all('DailyProgress').filter(row => row.challengeId === challenge.id && row.userId === user.id);
  const reflections = store.all('DailyReflections').filter(row => row.challengeId === challenge.id && row.userId === user.id);
  return personalDays_(templates, progress, reflections);
}

function personalStats_(days, today) {
  const daily = days.filter(day => day.date <= today).map(day => ({
    date: day.date,
    completion: completion_(day.activities, new Map(day.progress.map(row => [row.activityId, row]))),
  }));
  const eligible = daily.filter(day => day.completion !== null);
  const earned = eligible.reduce((sum, day) => sum + day.completion, 0);
  let longest = 0;
  let running = 0;
  let streak = 0;
  for (const day of eligible) {
    running = day.completion === 1 ? running + 1 : 0;
    longest = Math.max(longest, running);
    if (day.date < today || day.completion === 1) streak = running;
  }
  return {
    daily, streak, longest, elapsedRate: earned / (eligible.length || 1),
    fullRate: earned / (days.filter(day => day.date > today && day.activities.length).length + eligible.length || 1),
    completed: eligible.filter(day => day.completion === 1).length,
    partial: eligible.filter(day => day.completion > 0 && day.completion < 1).length,
    missed: eligible.filter(day => day.completion === 0 && day.date < today).length,
  };
}

function completion_(activities, progress) {
  let eligible = 0;
  let earned = 0;
  for (const activity of activities) {
    const entry = progress.get(activity.id);
    if (entry?.status === 'na') continue;
    eligible++;
    earned += Math.min(1, (entry?.value ?? 0) / (entry?.targetSnapshot ?? activity.target));
  }
  return eligible ? earned / eligible : null;
}
function aggregate_(store, challenge, user, templates, progress, today) {
  membership_(store, user, challenge.id, true);
  const members = new Set(store.all('ChallengeParticipants').filter(
    row => row.challengeId === challenge.id && row.status === 'active',
  ).map(row => row.userId));
  const shared = store.all('Users').filter(row => row.active && row.shareProgress && members.has(row.id));
  const entries = new Map();
  for (const row of progress) {
    const key = row.userId + '|' + row.date;
    if (!entries.has(key)) entries.set(key, new Map());
    entries.get(key).set(row.activityId, row);
  }
  return shared.map(person => {
    const heatmap = templates.map(day => day.date > today ? -1 :
      completion_(day.activities, entries.get(person.id + '|' + day.date) || new Map()));
    let streak = 0;
    for (let index = heatmap.length - 1; index >= 0; index--) {
      if (heatmap[index] === null || heatmap[index] < 0 || (templates[index].date === today && heatmap[index] !== 1)) continue;
      if (heatmap[index] !== 1) break;
      streak++;
    }
    const elapsed = heatmap.filter(value => value !== null && value >= 0);
    return {
      id: person.id, displayName: person.displayName, avatar: person.avatar,
      completion: elapsed.reduce((total, value) => total + value, 0) / (elapsed.length || 1),
      streak, completedDays: elapsed.filter(value => value === 1).length, heatmap: heatmap.map(value => value ?? 0),
    };
  });
}

function workspace_(store, user, requestedId, now, compact = false, selectionOnly = false) {
  const membershipIds = new Set(store.all('ChallengeParticipants').filter(
    row => row.userId === user.id && row.status === 'active',
  ).map(row => row.challengeId));
  const challenges = store.all('Challenges').filter(row => membershipIds.has(row.id)).map(row => currentChallenge_(row, now));
  const challenge = challenges.find(row => row.id === requestedId) || challenges.find(row => row.status === 'active') ||
    challenges.find(row => row.status === 'upcoming') || challenges[challenges.length - 1] || null;
  if (selectionOnly) return { challenges, challenge, clock: challenge ? clock_(challenge, now) : null };
  if (!challenge) return { user: publicUser_(user), challenges, challenge, clock: null, days: [], participants: [] };
  const clock = clock_(challenge, now);
  const versions = store.all('ActivityTemplates').filter(row => row.challengeId === challenge.id);
  const templates = templateDays_(challenge, versions);
  const progress = store.all('DailyProgress').filter(row => row.challengeId === challenge.id);
  const reflections = store.all('DailyReflections').filter(row => row.challengeId === challenge.id && row.userId === user.id);
  return {
    user: publicUser_(user), challenges, challenge, clock,
    ...(compact ? { templates: versions.map(publicActivity_) } : {}),
    days: personalDays_(compact ? templates.map(day => ({ date: day.date })) : templates, progress.filter(row => row.userId === user.id), reflections),
    participants: aggregate_(store, challenge, user, templates, progress, clock.date),
  };
}

function upsert_(store, user, input, now, reflection = false) {
  const challengeId = string_(input.challengeId, 100, 1);
  const date = validDate_(input.date);
  invalid_(typeof input.requestId === 'string' && UUID_PATTERN.test(input.requestId));
  const expected = int_(input.expectedVersion, 0, Number.MAX_SAFE_INTEGER - 1);
  const activityId = reflection ? '' : string_(input.activityId, 100, 1);
  const table = reflection ? 'DailyReflections' : 'DailyProgress';
  membership_(store, user, challengeId);
  const matches = store.all(table).filter(row => row.userId === user.id && row.challengeId === challengeId &&
    row.date === date && (reflection || row.activityId === activityId));
  assert_(matches.length <= 1, 'DUPLICATE', 'تكرّر السجل. اطلب من المشرف مراجعة البيانات قبل الحفظ.');
  const previous = matches[0];
  const receipts = previous?.receipts ? JSON.parse(previous.receipts) : [];
  const fingerprint = digest_('request|' + JSON.stringify([expected, input.value, input.status, input.text]));
  const replay = receipts.find(receipt => receipt.id === input.requestId);
  if (replay) {
    assert_(replay.fingerprint === fingerprint, 'CONFLICT', 'سبق استخدام معرّف هذا الطلب.');
    return reflection ? { ...replay.result, text: input.text } : replay.result;
  }
  editable_(store, user, challengeId, date, now);
  assert_((previous?.version ?? 0) === expected, 'CONFLICT', 'تغيّر السجل في جلسة أخرى. حدّث البيانات ثم أعد المحاولة.');
  const timestamp = new Date(now).toISOString();
  const row = {
    id: previous?.id || uuid_(), userId: user.id, challengeId, date, updatedAt: timestamp, version: expected + 1,
  };
  if (reflection) row.text = string_(input.text, 2000, 0, false);
  else {
    const activity = find_(activeTemplates_(store.all('ActivityTemplates').filter(row => row.challengeId === challengeId), date), row => row.id === activityId);
    invalid_(input.status === 'recorded' || input.status === 'na');
    const value = int_(input.value, 0, activity.type === 'boolean' ? 1 : 1000000);
    Object.assign(row, {
      activityId, activityVersion: previous?.activityVersion ?? activity.version, targetSnapshot: previous?.targetSnapshot ?? activity.target,
      value: input.status === 'na' ? 0 : value, status: input.status, createdAt: previous?.createdAt ?? timestamp,
    });
  }
  const result = reflection ? publicReflection_(row) : publicProgress_(row);
  // Store the small receipt with the same atomic row write. Do not duplicate private reflection text.
  const receipt = { id: input.requestId, fingerprint, result: reflection ? { version: result.version } : result };
  row.receipts = JSON.stringify([...receipts.slice(-19), receipt]);
  store.put(table, row, previous);
  store.writeDays.set(challengeId, date);
  return result;
}

// One script lock and one Sheets commit. Conflicts are returned only to the affected record.
function batchProgress_(store, user, changes, now) {
  invalid_(Array.isArray(changes) && changes.length > 0 && changes.length <= 20);
  const seen = new Set();
  for (const item of changes) {
    invalid_(item && typeof item === 'object');
    const key = JSON.stringify([string_(item.challengeId, 100, 1), validDate_(item.date), string_(item.activityId, 100, 1)]);
    invalid_(!seen.has(key));
    seen.add(key);
  }
  return changes.map(item => {
    try {
      return envelope_(upsert_(store, user, item, now));
    } catch (problem) {
      if (!['DAY_LOCKED', 'CONFLICT', 'INVALID', 'FORBIDDEN', 'NOT_FOUND', 'DUPLICATE'].includes(problem.code)) throw problem;
      return envelope_(null, problem);
    }
  });
}
