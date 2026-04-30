const DB_KEY = 'group_expense_splitter_v2'; // Upgraded to v2
const OLD_DB_KEY = 'group_expense_splitter_v1';

const createNewProfileData = (name = 'New Profile') => ({
  participants: [], // Renamed from profiles
  transactions: [],
  settings: {
    theme: 'dark',
    syncMembers: true,
    syncDates: true,
    dbTimeframe: 'monthly',
    dbDate: new Date().toISOString(),
    dbPayers: [],
    dbCalendarMode: true,
    syncMathMode: true,
    lgTimeframe: 'monthly',
    lgDate: new Date().toISOString(),
    lgPayers: [],
    lgCalendarMode: true,
    lgTab: 'one-time',
    lgSort: 'date',
    lgSortOrder: 'desc',
    profileTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
  }
});

const defaultRootState = {
  activeProfileId: 'default',
  savedProfiles: [
    {
      id: 'default',
      name: 'Default Household',
      data: createNewProfileData()
    }
  ]
};

export const loadData = async () => {
  try {
    // 1. Try to load from File API
    const response = await fetch('/api/data');
    if (response.ok) {
      const fileData = await response.json();
      if (fileData) return fileData;
    }

    // 2. MIGRATION: Fallback to localStorage V2 Data
    let v2Raw = localStorage.getItem(DB_KEY);
    let state = v2Raw ? JSON.parse(v2Raw) : null;

    // 2. Migration Safety Check:
    // If v2 is 'blank' (only one profile with no people and no money),
    // it's highly likely a race condition save occurred before migration.
    // We check V1 for recovery.
    const isBlank = !state || (
      state.savedProfiles.length === 1 &&
      state.savedProfiles[0].data.participants.length === 0 &&
      state.savedProfiles[0].data.transactions.length === 0
    );

    if (isBlank) {
      const v1Data = localStorage.getItem(OLD_DB_KEY);
      if (v1Data) {
        try {
          const oldState = JSON.parse(v1Data);
          
          // Deep migrate transaction keys
          const migratedTransactions = (oldState.transactions || []).map(t => {
            const newTx = { ...t };
            if (t.paidByProfileId) {
              newTx.paidByParticipantId = t.paidByProfileId;
              delete newTx.paidByProfileId;
            }
            if (t.splitAmongProfileIds) {
              newTx.splitAmongParticipantIds = t.splitAmongProfileIds;
              delete newTx.splitAmongProfileIds;
            }
            if (t.bucketItems) {
              newTx.bucketItems = t.bucketItems.map(it => {
                const newIt = { ...it };
                if (it.splitAmongProfileIds) {
                  newIt.splitAmongParticipantIds = it.splitAmongProfileIds;
                  delete newIt.splitAmongProfileIds;
                }
                return newIt;
              });
            }
            return newTx;
          });

          // Perform migration into the 'default' profile
          state = {
            activeProfileId: 'default',
            savedProfiles: [
              {
                id: 'default',
                name: 'Default Household',
                data: {
                  participants: oldState.profiles || [],
                  transactions: migratedTransactions,
                  settings: { 
                    ...(defaultRootState.savedProfiles[0].data.settings),
                    ...(oldState.settings || {})
                  }
                }
              }
            ]
          };

          // Persist the recovered data immediately
          await saveData(state);
          console.log("Recovery successful: Migrated legacy data into v2.");
          return state;
        } catch (e) {
          console.error("Migration/Recovery failed:", e);
        }
      }
    }

    if (state) {
      // If we grabbed from localStorage but not from file, save it to file now.
      await saveData(state);
      return state;
    }

    return defaultRootState;
  } catch (e) {
    console.error("Failed to load DB:", e);
    return defaultRootState;
  }
};

export const saveData = async (state) => {
  try {
    await fetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state, null, 2)
    });
    // Safety backup to localStorage
    localStorage.setItem(DB_KEY, JSON.stringify(state));
  } catch (e) {
    console.error("Failed to save DB:", e);
  }
};
