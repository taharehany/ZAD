function adminData_(store, now) {
  return {
    users: store.all('Users').map(publicUser_),
    challenges: store.all('Challenges').map(row => currentChallenge_(row, now)),
    activities: store.all('ActivityTemplates').map(publicActivity_),
    invitations: store.all('Invitations').map(publicInvitation_),
    memberships: store.all('ChallengeParticipants').map(row => pick_(row, ['challengeId', 'userId', 'status'])),
  };
}
function timezone_(value, now) {
  const timezone = string_(value, 80, 1);
  invalid_(timezone === 'UTC' || /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/.test(timezone));
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone }).format(now);
    dateKey_(now, timezone);
  } catch (_) { invalid_(false); }
  return timezone;
}
function mutateAdmin_(store, user, input, now) {
  const timestamp = new Date(now).toISOString();
  switch (input.kind) {
    case 'challenge': {
      const data = input.challenge || {};
      const previous = data.id ? challenge_(store, data.id) : null;
      const timezone = timezone_(data.timezone, now);
      const today = dateKey_(now, timezone);
      const startDate = validDate_(data.startDate);
      const row = { id: previous?.id || uuid_(), name: string_(data.name, 100, 2), description: string_(data.description, 500),
        startDate, duration: int_(data.duration, 1, 90), timezone, createdAt: previous?.createdAt || timestamp };
      row.status = lifecycle_(row, today);
      if (previous && lifecycle_(previous, dateKey_(now, previous.timezone)) !== 'upcoming') {
        assert_(previous.startDate === row.startDate && previous.duration === row.duration && previous.timezone === row.timezone,
          'INVALID', 'لا يمكن تغيير التاريخ أو المدة أو المنطقة الزمنية بعد بدء التحدي.');
      } else {
        assert_(startDate >= today, 'INVALID', 'ابدأ التحدي اليوم أو اختر تاريخًا قادمًا.');
      }
      store.put('Challenges', row, previous);
      if (!previous) {
        store.put('ChallengeParticipants', { challengeId: row.id, userId: user.id, status: 'active', joinedAt: timestamp });
        if (input.seedDefaults === true) {
          for (const activity of defaultActivities_(row)) store.put('ActivityTemplates', activity);
        }
      } else if (row.startDate !== previous.startDate) {
        // A schedule can move before launch. Move template start dates with it.
        for (const template of store.all('ActivityTemplates').filter(item => item.challengeId === row.id)) {
          store.put('ActivityTemplates', { ...template, effectiveDate: row.startDate }, template);
        }
      }
      return {};
    }
    case 'activity': {
      const data = input.activity || {};
      const challenge = challenge_(store, data.challengeId);
      const today = dateKey_(now, challenge.timezone);
      const effectiveDate = today < challenge.startDate ? challenge.startDate : shiftDay_(today, 1);
      assert_(lifecycle_(challenge, effectiveDate) !== 'completed', 'DAY_LOCKED', 'لا توجد أيام قادمة لتطبيق هذا التعديل.');
      const activities = store.all('ActivityTemplates').filter(row => row.challengeId === challenge.id);
      const previous = data.id ? find_(activities.filter(row => row.id === data.id).sort((a, b) => b.version - a.version), () => true) : null;
      const activeIds = new Set(activities.map(row => row.id));
      assert_(previous || activeIds.size < 70, 'INVALID', 'وصل التحدي إلى الحد الأقصى من الأنشطة.');
      invalid_(ACTIVITY_TYPES.includes(data.type));
      const row = {
        id: previous?.id || uuid_(), challengeId: challenge.id, category: string_(data.category, 70, 1),
        title: string_(data.title, 100, 1), type: data.type, target: data.type === 'boolean' ? 1 : int_(data.target, 1, 1000000),
        unit: data.type === 'boolean' ? '' : string_(data.unit, 30), sortOrder: int_(data.sortOrder, 0, 500),
        version: (previous?.version ?? 0) + 1, active: bool_(data.active), effectiveDate,
      };
      store.put('ActivityTemplates', row);
      return {};
    }
    case 'user': {
      const target = find_(store.all('Users'), row => row.id === input.userId);
      assert_(target.id !== user.id, 'FORBIDDEN', 'لا يمكنك تعطيل حسابك من هنا.');
      const active = bool_(input.active);
      store.put('Users', { ...target, active }, target);
      if (!active) {
        for (const session of store.all('Sessions').filter(row => row.userId === target.id && row.active)) {
          store.put('Sessions', { ...session, active: false }, session);
        }
      }
      return {};
    }
    case 'membership': {
      const challenge = challenge_(store, input.challengeId);
      const target = find_(store.all('Users'), row => row.id === input.userId);
      const active = bool_(input.active);
      const previous = store.all('ChallengeParticipants').find(row => row.challengeId === challenge.id && row.userId === target.id);
      store.put('ChallengeParticipants', { challengeId: challenge.id, userId: target.id, joinedAt: previous?.joinedAt || timestamp,
        status: active ? 'active' : 'inactive' }, previous);
      return {};
    }
    case 'invite': {
      const challenge = challenge_(store, input.challengeId);
      const expiry = Date.parse(input.expiresAt);
      invalid_(Number.isFinite(expiry) && expiry > now && expiry < now + 365 * DAY_MS);
      const code = secret_('invite-code').slice(0, 32);
      store.put('Invitations', {
        id: uuid_(), challengeId: challenge.id, codeHash: signature_('invite', code), expiresAt: new Date(expiry).toISOString(),
        maxUses: int_(input.maxUses, 1, 100), usageCount: 0, active: true,
      });
      return { code };
    }
    case 'revoke': {
      const row = find_(store.all('Invitations'), invite => invite.id === input.invitationId);
      store.put('Invitations', { ...row, active: false }, row);
      return {};
    }
    default: invalid_(false);
  }
}

function defaultActivities_(challenge) {
  const categories = [
    ['الصلوات المفروضة', ['صلاة الفجر', 'صلاة الظهر', 'صلاة العصر', 'صلاة المغرب', 'صلاة العشاء']],
    ['السنن والنوافل', ['سنة الفجر', 'السنن الرواتب', 'صلاة الضحى', 'قيام الليل', 'صلاة الوتر']],
    ['الأذكار', ['أذكار الصباح', 'أذكار المساء', 'أذكار النوم', ['الاستغفار', 'counter', 100, 'مرة'],
      ['الصلاة على النبي ﷺ', 'counter', 50, 'مرة'], ['التسبيح والتحميد والتكبير', 'counter', 33, 'مرة']]],
    ['القرآن الكريم', [['ورد القراءة اليومي', 'pages', 10, 'صفحة'], ['حفظ القرآن', 'verses', 3, 'آيات'],
      ['مراجعة المحفوظ', 'verses', 5, 'آيات'], ['تدبر القرآن', 'minutes', 15, 'دقيقة']]],
    ['الأعمال الصالحة', ['الصدقة', 'بر الوالدين', 'صلة الرحم', 'مساعدة الآخرين', ['طلب العلم', 'minutes', 15, 'دقيقة'], 'عمل صالح إضافي']],
  ];
  return categories.flatMap(([category, items]) => items.map(item => {
    const [title, type = 'boolean', target = 1, unit = ''] = typeof item === 'string' ? [item] : item;
    return { category, title, type, target, unit };
  })).map((item, sortOrder) => ({
    ...item, id: uuid_(), challengeId: challenge.id, sortOrder, version: 1, effectiveDate: challenge.startDate, active: true,
  }));
}

function pruneExpiredSessions_() {
  const id = properties_().getProperty('SPREADSHEET_ID');
  locked_(() => {
    const store = new SheetStore(id);
    const rows = store.all('Sessions').filter(row => Date.parse(row.expiresAt) < Date.now() - 7 * DAY_MS).reverse();
    const sheetId = store.sheets.Sessions;
    const requests = rows.map(row => ({ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: row._row, endIndex: row._row + 1 } } }));
    if (requests.length) Sheets.Spreadsheets.batchUpdate({ requests }, id);
  });
}
