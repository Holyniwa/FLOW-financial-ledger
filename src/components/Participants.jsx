import React, { useState } from 'react';
import { Plus, Trash2, Edit2, X, Save, UserPlus, ChevronDown, ChevronUp } from 'lucide-react';
import { formatMoney } from '../utils/currency';
import { normalizeIncomeByTimeframe } from '../utils/aggregator';
import { parseLocalDate, formatLocalDate } from '../utils/date';

export default function Participants({ data, setData }) {
  const [name, setName] = useState('');
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeFrequency, setIncomeFrequency] = useState('monthly');
  const [incomeAnchor, setIncomeAnchor] = useState(''); // Anchor date/day
  const [incomeStrict, setIncomeStrict] = useState(false); // Strictly twice a month modifier
  const [startingBalance, setStartingBalance] = useState(''); // Starting balance seed amount
  const [startingBalanceDate, setStartingBalanceDate] = useState(''); // 'As of' date for starting balance
  const [editingId, setEditingId] = useState(null);
  
  // Collapse state for influx nesting: { [participantId]: boolean (master), [participantId + '-' + monthKey]: boolean (per-month) }
  const [collapsedInflux, setCollapsedInflux] = useState({});

  const toggleCollapse = (key) => {
    setCollapsedInflux(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const startEdit = (p) => {
    setEditingId(p.id);
    setName(p.name);
    setIncomeAmount(p.incomeAmount.toString());
    setIncomeFrequency(p.incomeFrequency);
    setIncomeAnchor(p.incomeAnchor || '');
    setIncomeStrict(p.incomeStrict || false);
    setStartingBalance(p.startingBalance ? p.startingBalance.toString() : '');
    setStartingBalanceDate(p.startingBalanceDate || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setName('');
    setIncomeAmount('');
    setIncomeFrequency('monthly');
    setIncomeAnchor('');
    setIncomeStrict(false);
    setStartingBalance('');
    setStartingBalanceDate('');
  };

  const handleAddParticipant = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    
    if (editingId) {
      setData(prev => ({
        ...prev,
        participants: prev.participants.map(p => p.id === editingId ? {
          ...p,
          name,
          incomeAmount: parseFloat(incomeAmount) || 0,
          incomeFrequency,
          incomeAnchor,
          incomeStrict,
          startingBalance: parseFloat(startingBalance) || 0,
          startingBalanceDate
        } : p)
      }));
      cancelEdit();
    } else {
      const newParticipant = {
        id: Date.now().toString(),
        name,
        incomeAmount: parseFloat(incomeAmount) || 0,
        incomeFrequency,
        incomeAnchor,
        incomeStrict,
        startingBalance: parseFloat(startingBalance) || 0,
        startingBalanceDate
      };

      setData(prev => ({
        ...prev,
        participants: [...prev.participants, newParticipant]
      }));

      setName('');
      setIncomeAmount('');
      setStartingBalance('');
      setStartingBalanceDate('');
    }
  };

  const removeParticipant = (id) => {
    setData(prev => ({
      ...prev,
      participants: prev.participants.filter(p => p.id !== id)
    }));
  };

  return (
    <div className="grid">
      <div className="glass-panel">
        <h2 style={{ marginBottom: '1.5rem' }}>{editingId ? 'Edit Participant' : 'Create Participant'}</h2>
        <form onSubmit={handleAddParticipant} className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) auto', alignItems: 'end', gap: '1rem' }}>
          <div>
            <label className="text-muted" style={{ display: 'block', marginBottom: '0.5rem' }}>Name</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Alice" />
          </div>
          <div>
            <label className="text-muted" style={{ display: 'block', marginBottom: '0.5rem' }}>Income Amount</label>
            <input type="number" step="0.01" value={incomeAmount} onChange={e => setIncomeAmount(e.target.value)} placeholder="0.00" />
          </div>
          <div>
            <label className="text-muted" style={{ display: 'block', marginBottom: '0.5rem' }}>Income Frequency</label>
            <select value={incomeFrequency} onChange={e => {
              setIncomeFrequency(e.target.value);
              setIncomeAnchor(''); // Reset anchor when frequency changes
              setIncomeStrict(false);
            }}>
              <option value="weekly">Weekly</option>
              <option value="bi-weekly">Bi-Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          <div className="flex gap-2">
            {editingId && (
              <button type="button" className="btn-ghost" onClick={cancelEdit} style={{ padding: '0.6rem 1rem' }}>
                <X size={18} />
              </button>
            )}
            <button type="submit" className="btn-primary" style={{ padding: '0.6rem 1.5rem' }}>
              {editingId ? <><Save size={18} /> Save</> : <><UserPlus size={18} /> Add</>}
            </button>
          </div>

          {/* Conditional Anchor Field Row */}
          <div style={{ gridColumn: 'span 3', background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--panel-border)', marginTop: '0.5rem' }}>
             <p className="text-muted" style={{ margin: '0 0 0.5rem 0', fontSize: '0.8rem', textTransform: 'uppercase' }}>Influx Timing (Optional)</p>
             <div className="flex gap-4" style={{ alignItems: 'center' }}>
                {incomeFrequency === 'weekly' && (
                  <div className="flex gap-2" style={{ alignItems: 'center' }}>
                    <span style={{ fontSize: '0.9rem' }}>Payout hits every:</span>
                    <select value={incomeAnchor} onChange={e => setIncomeAnchor(e.target.value)} style={{ width: 'auto' }}>
                      <option value="">Choose Day...</option>
                      <option value="0">Monday</option>
                      <option value="1">Tuesday</option>
                      <option value="2">Wednesday</option>
                      <option value="3">Thursday</option>
                      <option value="4">Friday</option>
                      <option value="5">Saturday</option>
                      <option value="6">Sunday</option>
                    </select>
                  </div>
                )}
                {incomeFrequency === 'monthly' && (
                  <div className="flex gap-2" style={{ alignItems: 'center' }}>
                    <span style={{ fontSize: '0.9rem' }}>Payout hits on day:</span>
                    <input 
                      type="number" 
                      min="1" max="31" 
                      value={incomeAnchor} 
                      onChange={e => setIncomeAnchor(e.target.value)} 
                      placeholder="1st, 15th, etc" 
                      style={{ width: '80px' }}
                    />
                  </div>
                )}
                {(incomeFrequency === 'bi-weekly' || incomeFrequency === 'yearly') && (
                  <div className="flex gap-2" style={{ alignItems: 'center' }}>
                    <span style={{ fontSize: '0.9rem' }}>{incomeFrequency === 'bi-weekly' ? 'First Payout (determines 14-day cycle):' : 'Next Payout Date:'}</span>
                    <input 
                      type="date" 
                      value={incomeAnchor} 
                      onChange={e => setIncomeAnchor(e.target.value)} 
                      style={{ width: 'auto' }}
                    />
                    {incomeFrequency === 'bi-weekly' && (
                      <label className="flex gap-2" style={{ marginLeft: '1rem', cursor: 'pointer', userSelect: 'none', borderLeft: '1px solid var(--panel-border)', paddingLeft: '1rem' }}>
                        <input type="checkbox" style={{width: 'auto', margin: 0}} checked={incomeStrict} onChange={e => setIncomeStrict(e.target.checked)} />
                        <span style={{ fontSize: '0.85rem', opacity: 0.8 }}>Strictly twice a month</span>
                      </label>
                    )}
                  </div>
                )}
                {!incomeAnchor && <span className="text-muted" style={{ fontSize: '0.8rem', fontStyle: 'italic' }}>Optional - Used for cash-flow graphs</span>}
             </div>
          </div>

          {/* Starting Balance Seed */}
          <div style={{ gridColumn: 'span 3', background: 'rgba(16, 185, 129, 0.04)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.15)', marginTop: '0.5rem' }}>
             <p className="text-muted" style={{ margin: '0 0 0.5rem 0', fontSize: '0.8rem', textTransform: 'uppercase' }}>Starting Balance (Optional)</p>
             <div className="flex gap-4" style={{ alignItems: 'center' }}>
                <div className="flex gap-2" style={{ alignItems: 'center' }}>
                  <span style={{ fontSize: '0.9rem' }}>Balance:</span>
                  <input 
                    type="number" 
                    step="0.01" 
                    value={startingBalance} 
                    onChange={e => setStartingBalance(e.target.value)} 
                    placeholder="0.00" 
                    style={{ width: '130px' }}
                  />
                </div>
                <div className="flex gap-2" style={{ alignItems: 'center' }}>
                  <span style={{ fontSize: '0.9rem' }}>As of:</span>
                  <input 
                    type="date" 
                    value={startingBalanceDate} 
                    onChange={e => setStartingBalanceDate(e.target.value)} 
                    style={{ width: 'auto' }}
                  />
                </div>
                {!startingBalance && !startingBalanceDate && <span className="text-muted" style={{ fontSize: '0.8rem', fontStyle: 'italic' }}>Seeds the flow chart with a real-world balance</span>}
             </div>
          </div>
        </form>
      </div>

      <div className="glass-panel">
        <h2 style={{ marginBottom: '1.5rem' }}>Active Participants</h2>
        {data.participants.length === 0 ? (
          <p className="text-muted">No participants added yet.</p>
        ) : (
          <div className="grid gap-4">
            {data.participants.map(p => {
              // Find influx transactions that belong to this participant, sorted most recent first
              const participantInflux = (data.transactions || [])
                .filter(t => t.type === 'influx' && t.paidByParticipantId === p.id)
                .sort((a, b) => parseLocalDate(b.date) - parseLocalDate(a.date));

              return (
                <div key={p.id} style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--panel-border)', overflow: 'hidden' }}>
                  <div className="flex flex-between" style={{ padding: '1rem' }}>
                    <div>
                      <h3 style={{ margin: 0 }}>{p.name}</h3>
                      <p className="text-muted" style={{ marginBottom: '0.25rem' }}>
                        {formatMoney(p.incomeAmount)} / {p.incomeFrequency} {p.incomeStrict ? '(Twice a Month)' : ''}
                        <span style={{ fontSize: '0.85em', opacity: 0.7 }}> (Est. {formatMoney(normalizeIncomeByTimeframe(p.incomeAmount, p.incomeFrequency, 'monthly', p.incomeStrict))}/mo)</span>
                      </p>
                      {p.incomeAnchor && (
                        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--accent-color)', opacity: 0.9 }}>
                          Influx Timing: {
                            p.incomeFrequency === 'weekly' ? ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][parseInt(p.incomeAnchor)] :
                            p.incomeFrequency === 'monthly' ? `Day ${p.incomeAnchor} of month` :
                            formatLocalDate(p.incomeAnchor)
                          }
                        </p>
                      )}
                      {p.startingBalance > 0 && (
                        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--success-color)', opacity: 0.9 }}>
                          Starting Balance: {formatMoney(p.startingBalance)}{p.startingBalanceDate ? ` (as of ${formatLocalDate(p.startingBalanceDate)})` : ''}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button className="btn-ghost" onClick={() => startEdit(p)}>
                        <Edit2 size={18} />
                      </button>
                      <button className="btn-ghost text-danger" onClick={() => removeParticipant(p.id)}>
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>

                  {/* Nested Influx Cash Entries — Grouped by Month */}
                  {participantInflux.length > 0 && (
                    <div style={{ borderTop: '1px solid var(--panel-border)', background: 'rgba(16, 185, 129, 0.03)' }}>
                      {/* Master collapse toggle */}
                      <div 
                        className="flex flex-between" 
                        style={{ padding: '0.6rem 1rem', cursor: 'pointer', userSelect: 'none' }}
                        onClick={() => toggleCollapse(p.id)}
                      >
                        <p className="text-muted" style={{ margin: 0, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          One-Time Influx ({participantInflux.length})
                        </p>
                        {collapsedInflux[p.id] ? <ChevronDown size={14} className="text-muted" /> : <ChevronUp size={14} className="text-muted" />}
                      </div>

                      {/* Year → Month groups — only visible when master is not collapsed */}
                      {!collapsedInflux[p.id] && (() => {
                        // Step 1: Group entries by year, then by month within each year
                        const yearGroups = {};
                        participantInflux.forEach(t => {
                          const d = parseLocalDate(t.date);
                          const year = d.getFullYear().toString();
                          const monthKey = `${year}-${String(d.getMonth()).padStart(2, '0')}`;
                          const monthLabel = d.toLocaleDateString(undefined, { month: 'long' });

                          if (!yearGroups[year]) yearGroups[year] = { months: {} };
                          if (!yearGroups[year].months[monthKey]) yearGroups[year].months[monthKey] = { label: monthLabel, items: [] };
                          yearGroups[year].months[monthKey].items.push(t);
                        });

                        // Sort years descending (most recent first)
                        const sortedYears = Object.keys(yearGroups).sort((a, b) => b.localeCompare(a));

                        return sortedYears.map(year => {
                          const yearData = yearGroups[year];
                          const yearCollapseKey = `${p.id}-y-${year}`;
                          const isYearCollapsed = collapsedInflux[yearCollapseKey];
                          const sortedMonthKeys = Object.keys(yearData.months).sort((a, b) => b.localeCompare(a));
                          const yearTotal = sortedMonthKeys.reduce((acc, mk) => 
                            acc + yearData.months[mk].items.reduce((a2, t) => a2 + (parseFloat(t.amount) || 0), 0), 0
                          );
                          const yearCount = sortedMonthKeys.reduce((acc, mk) => acc + yearData.months[mk].items.length, 0);

                          return (
                            <div key={year} style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                              {/* Year header */}
                              <div 
                                className="flex flex-between" 
                                style={{ padding: '0.5rem 1rem 0.5rem 1.25rem', cursor: 'pointer', userSelect: 'none' }}
                                onClick={() => toggleCollapse(yearCollapseKey)}
                              >
                                <div className="flex gap-2" style={{ alignItems: 'center' }}>
                                  {isYearCollapsed ? <ChevronDown size={13} className="text-muted" /> : <ChevronUp size={13} className="text-muted" />}
                                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', opacity: 0.8 }}>{year}</span>
                                  <span className="text-muted" style={{ fontSize: '0.7rem' }}>({yearCount})</span>
                                </div>
                                <span style={{ fontSize: '0.85rem', color: 'var(--success-color)', fontWeight: 600 }}>+{formatMoney(yearTotal)}</span>
                              </div>

                              {/* Months within this year */}
                              {!isYearCollapsed && sortedMonthKeys.map(mk => {
                                const group = yearData.months[mk];
                                const monthCollapseKey = `${p.id}-${mk}`;
                                const isMonthCollapsed = collapsedInflux[monthCollapseKey];
                                const monthTotal = group.items.reduce((acc, t) => acc + (parseFloat(t.amount) || 0), 0);

                                return (
                                  <div key={mk} style={{ borderTop: '1px solid rgba(255,255,255,0.02)' }}>
                                    {/* Month header */}
                                    <div 
                                      className="flex flex-between" 
                                      style={{ padding: '0.35rem 1rem 0.35rem 2.25rem', cursor: 'pointer', userSelect: 'none' }}
                                      onClick={() => toggleCollapse(monthCollapseKey)}
                                    >
                                      <div className="flex gap-2" style={{ alignItems: 'center' }}>
                                        {isMonthCollapsed ? <ChevronDown size={11} className="text-muted" /> : <ChevronUp size={11} className="text-muted" />}
                                        <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-primary)', opacity: 0.7 }}>{group.label}</span>
                                        <span className="text-muted" style={{ fontSize: '0.7rem' }}>({group.items.length})</span>
                                      </div>
                                      <span style={{ fontSize: '0.8rem', color: 'var(--success-color)', fontWeight: 500 }}>+{formatMoney(monthTotal)}</span>
                                    </div>

                                    {/* Individual entries */}
                                    {!isMonthCollapsed && (
                                      <div style={{ display: 'grid', gap: 0, padding: '0 1rem 0.4rem 3.25rem' }}>
                                        {group.items.map(t => (
                                          <div key={t.id} className="flex flex-between" style={{ fontSize: '0.85rem', padding: '0.3rem 0.5rem', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.05)' }}>
                                            <div className="flex gap-2" style={{ alignItems: 'center' }}>
                                              <span style={{ color: 'var(--text-primary)', opacity: 0.9 }}>{t.title}</span>
                                              <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                                                {formatLocalDate(t.date, { month: 'short', day: 'numeric' })}
                                              </span>
                                            </div>
                                            <span style={{ color: 'var(--success-color)', fontWeight: 600 }}>+{formatMoney(t.amount)}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
