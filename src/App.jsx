import React, { useState, useEffect, useMemo } from 'react';
import { loadData, saveData } from './utils/storage';
import Dashboard from './components/Dashboard';
import Participants from './components/Participants'; // Renamed
import ProfileManager from './components/ProfileManager'; // New
import Ledger from './components/Ledger';
import SettleUp from './components/SettleUp';
import UpcomingTransactions from './components/UpcomingTransactions';
import PatchNotes from './components/PatchNotes'; // New
import { LayoutDashboard, Users, Receipt, HandCoins, Moon, Sun, FolderTree, Sparkles, CalendarDays } from 'lucide-react';

export default function App() {
  const [rootState, setRootState] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');

  useEffect(() => {
    loadData().then(setRootState);
  }, []);

  // Derive active data
  const activeProfile = useMemo(() => {
    if (!rootState) return null;
    return rootState.savedProfiles.find(p => p.id === rootState.activeProfileId) || rootState.savedProfiles[0];
  }, [rootState]);

  const activeData = activeProfile ? activeProfile.data : null;

  // Helper to update ONLY the active profile's data
  const setData = (updater) => {
    setRootState(prev => {
      const nextSaved = prev.savedProfiles.map(p => {
        if (p.id === prev.activeProfileId) {
          const newData = typeof updater === 'function' ? updater(p.data) : { ...p.data, ...updater };
          return { ...p, data: newData };
        }
        return p;
      });
      return { ...prev, savedProfiles: nextSaved };
    });
  };

  // Sync participant IDs into filters automatically
  useEffect(() => {
    if (!activeData) return;
    const participantIds = activeData.participants.map(p => p.id);
    const dbPayers = activeData.settings.dbPayers || [];
    const lgPayers = activeData.settings.lgPayers || [];
    const utPayers = activeData.settings.utPayers || [];

    let needsUpdate = false;
    const nextDb = [...dbPayers];
    const nextLg = [...lgPayers];
    const nextUt = [...utPayers];

    participantIds.forEach(id => {
      if (!nextDb.includes(id)) { nextDb.push(id); needsUpdate = true; }
      if (!nextLg.includes(id)) { nextLg.push(id); needsUpdate = true; }
      if (!nextUt.includes(id)) { nextUt.push(id); needsUpdate = true; }
    });

    // Remove stale IDs
    const finalDb = nextDb.filter(id => participantIds.includes(id));
    const finalLg = nextLg.filter(id => participantIds.includes(id));
    const finalUt = nextUt.filter(id => participantIds.includes(id));
    
    if (finalDb.length !== nextDb.length || finalLg.length !== nextLg.length || finalUt.length !== nextUt.length) {
      needsUpdate = true;
    }

    if (needsUpdate) {
      setData(prev => ({
        ...prev,
        settings: { ...prev.settings, dbPayers: finalDb, lgPayers: finalLg, utPayers: finalUt }
      }));
    }
  }, [activeData?.participants, rootState?.activeProfileId]);

  // Save to local storage whenever rootState changes
  useEffect(() => {
    if (!rootState) return;
    saveData(rootState);

    // Apply theme
    if (activeData?.settings?.theme === 'pitch-black') {
      document.documentElement.setAttribute('data-theme', 'pitch-black');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }, [rootState, activeData]);

  if (!rootState || !activeData) {
    return <div className="glass-panel" style={{ textAlign: 'center', padding: '3rem', margin: '2rem', marginTop: '20vh' }}><h3>Initializing Database...</h3><p className="text-muted">Loading your ledger from disk.</p></div>;
  }

  const toggleTheme = () => {
    setData(prev => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'dark' ? 'pitch-black' : 'dark'
      }
    }));
  };

  const updateSettings = (updates) => {
    setData(prev => {
      let nextSettings = { ...prev.settings, ...updates };

      // Synchronization Engine
      if (nextSettings.syncMembers) {
        if (updates.dbPayers) { nextSettings.lgPayers = updates.dbPayers; nextSettings.utPayers = updates.dbPayers; }
        if (updates.lgPayers) { nextSettings.dbPayers = updates.lgPayers; nextSettings.utPayers = updates.lgPayers; }
        if (updates.utPayers) { nextSettings.dbPayers = updates.utPayers; nextSettings.lgPayers = updates.utPayers; }
      }

      if (nextSettings.syncDates) {
        if (updates.dbDate) nextSettings.lgDate = updates.dbDate;
        if (updates.lgDate) nextSettings.dbDate = updates.lgDate;
        if (updates.dbTimeframe) nextSettings.lgTimeframe = updates.dbTimeframe;
        if (updates.lgTimeframe) nextSettings.dbTimeframe = updates.lgTimeframe;
      }

      if (nextSettings.syncMathMode) {
        if (updates.dbCalendarMode !== undefined) nextSettings.lgCalendarMode = updates.dbCalendarMode;
        if (updates.lgCalendarMode !== undefined) nextSettings.dbCalendarMode = updates.lgCalendarMode;
      }

      return { ...prev, settings: nextSettings };
    });
  };

  return (
    <div className="app-container">
      <header className="flex flex-between" style={{ marginBottom: '2rem', alignItems: 'flex-start' }}>
        <div className="flex gap-4" style={{ alignItems: 'center' }}>
          <div>
            <div className="flex gap-2" style={{ alignItems: 'baseline' }}>
              <h1>FLOW: Financial Ledger Of your Wallet</h1>
              <span className="text-muted" style={{ fontSize: '0.75rem', fontWeight: 'bold', opacity: 0.6 }}>v0.3.3</span>
            </div>
            <p className="text-muted" style={{ fontSize: '0.8rem' }}>Active Profile: <strong style={{ color: 'var(--accent-color)' }}>{activeProfile.name}</strong></p>
            <button className={`nav-tab flex gap-2 ${activeTab === 'patch-notes' ? 'active' : ''}`} onClick={() => setActiveTab('patch-notes')} style={{ color: 'var(--accent-color)', opacity: activeTab === 'patch-notes' ? 1 : 0.7, padding: '0.2rem 0', fontSize: '1.5rem', marginTop: '0.8rem', borderRadius: 0, borderBottom: activeTab === 'patch-notes' ? '1px solid var(--accent-color)' : 'none' }}>
              <Sparkles size={14} /> Patch Notes
            </button>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '0.75rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', minWidth: '200px', border: '1px solid var(--panel-border)' }}>
          <button className="btn-ghost" onClick={toggleTheme} style={{ width: '100%', justifyContent: 'center', background: 'rgba(255,255,255,0.05)' }}>
            {activeData.settings.theme === 'dark' ? <Moon size={16} style={{ marginRight: '8px' }} /> : <Sun size={16} style={{ marginRight: '8px' }} />}
            {activeData.settings.theme === 'dark' ? 'Cosmic Dark' : 'Pitch Black'}
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderTop: '1px solid var(--panel-border)', paddingTop: '0.75rem' }}>
            <label className="flex gap-2" style={{ cursor: 'pointer', userSelect: 'none', fontSize: '0.85rem' }}>
              <input
                type="checkbox"
                style={{ width: 'auto', margin: 0 }}
                checked={activeData.settings.syncMembers}
                onChange={e => updateSettings({ syncMembers: e.target.checked })}
              />
              <span>Sync Participant Filters</span>
            </label>
            <label className="flex gap-2" style={{ cursor: 'pointer', userSelect: 'none', fontSize: '0.85rem' }}>
              <input
                type="checkbox"
                style={{ width: 'auto', margin: 0 }}
                checked={activeData.settings.syncDates}
                onChange={e => updateSettings({ syncDates: e.target.checked })}
              />
              <span>Sync Timeframes</span>
            </label>
            <label className="flex gap-2" style={{ cursor: 'pointer', userSelect: 'none', fontSize: '0.85rem' }}>
              <input
                type="checkbox"
                style={{ width: 'auto', margin: 0 }}
                checked={activeData.settings.syncMathMode}
                onChange={e => updateSettings({ syncMathMode: e.target.checked })}
              />
              <span>Sync Math Modes</span>
            </label>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', borderTop: '1px solid var(--panel-border)', paddingTop: '0.75rem' }}>
            <label style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 'bold', letterSpacing: '0.05em' }}>Home Timezone</label>
            <select
              value={activeData.settings.profileTimeZone || ""}
              onChange={e => updateSettings({ profileTimeZone: e.target.value })}
              style={{ fontSize: '0.8rem', padding: '0.3rem', background: 'rgba(255,255,255,0.05)', color: 'var(--text-primary)', border: '1px solid var(--panel-border)', borderRadius: '4px' }}
            >
              <option value="">System Local</option>
              {Intl.supportedValuesOf('timeZone').map(tz => (
                <option key={tz} value={tz}>{tz.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <div className="nav-tabs">
        <button className={`nav-tab flex gap-2 ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
          <LayoutDashboard size={18} /> Dashboard
        </button>
        <button className={`nav-tab flex gap-2 ${activeTab === 'ledger' ? 'active' : ''}`} onClick={() => setActiveTab('ledger')}>
          <Receipt size={18} /> Ledger
        </button>
        <button className={`nav-tab flex gap-2 ${activeTab === 'upcoming' ? 'active' : ''}`} onClick={() => setActiveTab('upcoming')}>
          <CalendarDays size={18} /> Upcoming Transactions
        </button>
        <button className={`nav-tab flex gap-2 ${activeTab === 'settle' ? 'active' : ''}`} onClick={() => setActiveTab('settle')}>
          <HandCoins size={18} /> Settle Up
        </button>
        <button className={`nav-tab flex gap-2 ${activeTab === 'participants' ? 'active' : ''}`} onClick={() => setActiveTab('participants')}>
          <Users size={18} /> Participants
        </button>
        <button className={`nav-tab flex gap-2 ${activeTab === 'profiles' ? 'active' : ''}`} onClick={() => setActiveTab('profiles')} style={{ marginLeft: 'auto' }}>
          <FolderTree size={18} /> Profiles
        </button>
      </div>

      <main>
        {activeTab === 'dashboard' && <Dashboard data={activeData} updateSettings={updateSettings} />}
        {activeTab === 'ledger' && <Ledger data={activeData} updateSettings={updateSettings} setData={setData} />}
        {activeTab === 'upcoming' && <UpcomingTransactions data={activeData} settings={activeData.settings} updateSettings={updateSettings} />}
        {activeTab === 'settle' && <SettleUp data={activeData} />}
        {activeTab === 'participants' && <Participants data={activeData} setData={setData} />}
        {activeTab === 'profiles' && <ProfileManager rootState={rootState} setRootState={setRootState} />}
        {activeTab === 'patch-notes' && <PatchNotes />}
      </main>
    </div>
  );
}


