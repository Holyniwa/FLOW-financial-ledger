import React, { useState, useMemo } from 'react';
import { Plus, Trash2, ChevronDown, ChevronUp, Edit2, ChevronLeft, ChevronRight, Lock, Unlock, Copy, ArrowUp, ArrowDown } from 'lucide-react';
import { formatMoney } from '../utils/currency';
import { getTimeBounds, calculateExactSubscriptionHits, getCategoryColor } from '../utils/aggregator';
import { parseLocalDate, formatLocalDate, toLocalDateStr, getNowInTimeZone } from '../utils/date';

export default function Ledger({ data, setData, updateSettings }) {
  const settings = data.settings;
  const timeframe = data.settings.lgTimeframe || 'monthly';
  const showActiveSubsOnly = data.settings.lgCalendarMode;
  const currentDateView = new Date(settings.lgDate);
  const activeTab = settings.lgTab;
  const sortBy = data.settings.lgSort || 'date';
  const sortOrder = data.settings.lgSortOrder || 'desc';
  const selectedPayerIds = new Set(settings.lgPayers);

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [paidByParticipantId, setPaidByParticipantId] = useState('');
  const [splitAmongParticipantIds, setSplitAmongParticipantIds] = useState([]);
  const [splitRatios, setSplitRatios] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [transactionDate, setTransactionDate] = useState(() => getNowInTimeZone(settings.profileTimeZone));
  const [lockedParticipantIds, setLockedParticipantIds] = useState(new Set());
  
  const [isBucket, setIsBucket] = useState(false);
  const [bucketItems, setBucketItems] = useState([]);
  
  const [isSubscription, setIsSubscription] = useState(false);
  const [subFreqValue, setSubFreqValue] = useState('1');
  const [subFreqUnit, setSubFreqUnit] = useState('months');
  
  const [expandedBuckets, setExpandedBuckets] = useState({});

  const togglePayer = (id) => {
    const next = new Set(selectedPayerIds);
    if (next.has(id)) {
      if (next.size > 1) next.delete(id);
    } else {
      next.add(id);
    }
    updateSettings({ lgPayers: Array.from(next) });
  };

  const categoryCounts = React.useMemo(() => {
    const counts = {};
    data.transactions.forEach(t => {
      const cat = t.category?.trim();
      if (cat && cat !== 'Uncategorized') {
        counts[cat] = (counts[cat] || 0) + 1;
      }
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [data.transactions]);

  const shiftTime = (direction) => {
    const d = new Date(currentDateView);
    const sign = direction === 'next' ? 1 : -1;
    switch(timeframe) {
      case 'daily': d.setDate(d.getDate() + sign); break;
      case 'monthly': d.setMonth(d.getMonth() + sign); break;
      case 'yearly': d.setFullYear(d.getFullYear() + sign); break;
      case '3-months': d.setMonth(d.getMonth() + (3 * sign)); break;
      case '6-months': d.setMonth(d.getMonth() + (6 * sign)); break;
      default: break;
    }
    updateSettings({ lgDate: d.toISOString() });
  };
  
  const getWindowLabel = () => {
    const d = currentDateView;
    switch(timeframe) {
      case 'daily': return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      case 'monthly': return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      case 'yearly': return d.getFullYear().toString();
      case '3-months':
         const qStartMonth = Math.floor(d.getMonth() / 3) * 3;
         const qDate = new Date(d.getFullYear(), qStartMonth, 1);
         const qEnd = new Date(d.getFullYear(), qStartMonth + 2, 1);
         return `Q${Math.floor(qStartMonth / 3) + 1} ${d.getFullYear()} (${qDate.toLocaleDateString(undefined, {month:'short'})}-${qEnd.toLocaleDateString(undefined, {month:'short'})})`;
      case '6-months':
         const hStartMonth = Math.floor(d.getMonth() / 6) * 6;
         return `H${Math.floor(hStartMonth / 6) + 1} ${d.getFullYear()}`;
      default: return d.toLocaleDateString();
    }
  };

  const filteredTransactions = useMemo(() => {
    const bounds = getTimeBounds(currentDateView, timeframe);
    let results = [];

    data.transactions.forEach(t => {
      // Payer Filter (works for both "paid by" and "received by")
      if (!selectedPayerIds.has(t.paidByParticipantId)) return;

      if (activeTab === 'influx') {
        // Influx Cash tab: only show influx-type transactions within the time bounds
        if (t.type === 'influx') {
          const tDate = parseLocalDate(t.date);
          if (tDate >= bounds.start && tDate <= bounds.end) {
            results.push(t);
          }
        }
      } else if (activeTab === 'one-time') {
        if (t.type !== 'influx' && !t.isSubscription) {
          const tDate = parseLocalDate(t.date);
          if (tDate >= bounds.start && tDate <= bounds.end) {
            results.push(t);
          }
        }
      } else {
        if (t.type !== 'influx' && t.isSubscription) {
          if (showActiveSubsOnly) {
            const hits = calculateExactSubscriptionHits(t, bounds);
            if (hits > 0) results.push(t);
          } else {
            results.push(t);
          }
        }
      }
    });

    const tTotal = (t) => {
      if (t.isBucket && t.bucketItems) return t.bucketItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
      return parseFloat(t.amount) || 0;
    };

    results.sort((a, b) => {
      let comparison = 0;
      switch(sortBy) {
        case 'name':
          comparison = (a.title || '').localeCompare(b.title || '');
          break;
        case 'category':
          comparison = (a.category || '').localeCompare(b.category || '');
          break;
        case 'amount':
          comparison = tTotal(a) - tTotal(b);
          break;
        case 'date':
        default:
          if (activeTab === 'subscriptions') {
            const unitPriority = { 'weeks': 0, 'months': 1, 'years': 2 };
            const pA = unitPriority[a.subFreqUnit] ?? 3;
            const pB = unitPriority[b.subFreqUnit] ?? 3;
            
            if (pA !== pB) {
              comparison = pA - pB;
            } else {
              // Same unit: Sort by Cyclic position (Day of week, Day of month, or Month/Day)
              const dA = parseLocalDate(a.date);
              const dB = parseLocalDate(b.date);
              if (!dA || !dB) {
                comparison = (dA || 0) - (dB || 0);
              } else {
                if (a.subFreqUnit === 'weeks') {
                  comparison = dA.getDay() - dB.getDay();
                } else if (a.subFreqUnit === 'months') {
                  comparison = dA.getDate() - dB.getDate();
                } else if (a.subFreqUnit === 'years') {
                  // Sort by month (0-11), then day (1-31)
                  comparison = (dA.getMonth() * 100 + dA.getDate()) - (dB.getMonth() * 100 + dB.getDate());
                } else {
                  comparison = dA - dB;
                }
              }
            }
          } else {
            comparison = parseLocalDate(a.date) - parseLocalDate(b.date);
          }
          break;
      }
      return sortOrder === 'desc' ? -comparison : comparison;
    });

    return results;
  }, [data.transactions, activeTab, currentDateView, timeframe, showActiveSubsOnly, sortBy, sortOrder, selectedPayerIds]);

  const totalInView = useMemo(() => {
    return filteredTransactions.reduce((acc, t) => {
      if (t.isBucket && t.bucketItems) return acc + t.bucketItems.reduce((ba, bi) => ba + (parseFloat(bi.amount)||0), 0);
      return acc + (parseFloat(t.amount) || 0);
    }, 0);
  }, [filteredTransactions]);

  const handleToggleSplit = (id) => {
    let newSplits = [];
    if (splitAmongParticipantIds.includes(id)) {
      newSplits = splitAmongParticipantIds.filter(pid => pid !== id);
    } else {
      newSplits = [...splitAmongParticipantIds, id];
    }
    setSplitAmongParticipantIds(newSplits);
    
    // Distribute equally initially when toggled
    const newRatios = {};
    if (newSplits.length > 0) {
      const eq = 100 / newSplits.length;
      newSplits.forEach(pid => newRatios[pid] = eq);
    }
    setSplitRatios(newRatios);
    // Clear locks for simplicity when population changes
    setLockedParticipantIds(new Set());
  };

  const recalibrateWeights = (changedId, newValue) => {
    const totalSelected = splitAmongParticipantIds.length;
    if (totalSelected <= 1) {
      setSplitRatios({ [changedId]: 100 });
      return;
    }

    const others = splitAmongParticipantIds.filter(id => id !== changedId);
    const unlockedOthers = others.filter(id => !lockedParticipantIds.has(id));

    // Safety: If everyone else is locked, we can't change this person's ratio easily
    // In this case, we'll force-unlock the person with the largest remaining share or just equal share
    if (unlockedOthers.length === 0) {
      const firstOther = others[0];
      setLockedParticipantIds(prev => {
        const next = new Set(prev);
        next.delete(firstOther);
        return next;
      });
      // We'll proceed as if firstOther was unlocked
      unlockedOthers.push(firstOther);
    }

    const currentWeights = { ...splitRatios };
    const oldVal = currentWeights[changedId] || 0;
    const diff = newValue - oldVal;

    const totalUnlockedWeight = unlockedOthers.reduce((sum, id) => sum + (currentWeights[id] || 0), 0);
    
    let nextRatios = { ...currentWeights, [changedId]: newValue };

    if (totalUnlockedWeight > 0) {
      // Proportional distribution
      unlockedOthers.forEach(id => {
        const share = currentWeights[id] / totalUnlockedWeight;
        nextRatios[id] = Math.max(0, currentWeights[id] - (diff * share));
      });
    } else {
      // Equal distribution among unlocked if their weights were 0
      const rem = Math.max(0, 100 - newValue - (totalSelected - unlockedOthers.length - 1) * 0); // simplification
      const perPerson = (100 - newValue - (others.length - unlockedOthers.length)) / unlockedOthers.length; // placeholder
      // Actually simpler:
      const totalLockedWeight = others.filter(id => lockedParticipantIds.has(id)).reduce((sum, id) => sum + (currentWeights[id] || 0), 0);
      const remainingTarget = 100 - newValue - totalLockedWeight;
      const part = Math.max(0, remainingTarget / unlockedOthers.length);
      unlockedOthers.forEach(id => {
        nextRatios[id] = part;
      });
    }

    // Final normalization to ensure exact 100
    // We adjust the smallest difference into an unlocked participant
    const currentSum = Object.values(nextRatios).reduce((a, b) => a + b, 0);
    const roundingDiff = 100 - currentSum;
    if (Math.abs(roundingDiff) > 0 && unlockedOthers.length > 0) {
      nextRatios[unlockedOthers[0]] += roundingDiff;
    }

    setSplitRatios(nextRatios);
  };

  const handleSliderChange = (id, val) => {
    recalibrateWeights(id, parseFloat(val) || 0);
  };

  const handlePercentageInput = (id, val) => {
    const digits = val.replace(/\D/g, '');
    const num = parseFloat(digits || 0) / 100;
    recalibrateWeights(id, num);
  };

  const handleAmountInput = (id, val) => {
    const totalAmt = parseFloat(amount) || 0;
    if (totalAmt === 0) {
       // Allow typing into a $0 total to establish a start? 
       // Actually, ATM shift for $0 just means you're setting the %
       // But if total is $0, $ share is always $0.
       return;
    }
    const digits = val.replace(/\D/g, '');
    const num = parseFloat(digits || 0) / 100;
    const pct = (num / totalAmt) * 100;
    recalibrateWeights(id, Math.min(100, Math.max(0, pct)));
  };

  const toggleLock = (id) => {
    setLockedParticipantIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else {
        // Prevent locking everyone
        if (next.size < splitAmongParticipantIds.length - 1) {
          next.add(id);
        }
      }
      return next;
    });
  };

  const handleEqualSplit = () => {
    const count = splitAmongParticipantIds.length;
    if (count === 0) return;
    const eq = 100 / count;
    const nextRatios = {};
    splitAmongParticipantIds.forEach(id => nextRatios[id] = eq);
    setSplitRatios(nextRatios);
    setLockedParticipantIds(new Set());
  };

  const addBucketItem = () => {
    setBucketItems([...bucketItems, { id: Date.now().toString(), title: '', amount: '', splitAmongParticipantIds: [] }]);
  };

  const updateBucketItem = (id, field, value) => {
    setBucketItems(items => items.map(it => it.id === id ? { ...it, [field]: value } : it));
  };

  const removeBucketItem = (id) => {
    setBucketItems(items => items.filter(it => it.id !== id));
  };

  const toggleBucketItemSplit = (itemId, profileId) => {
    setBucketItems(items => items.map(it => {
      if (it.id !== itemId) return it;
      const currentlyHas = it.splitAmongParticipantIds.includes(profileId);
      return {
        ...it,
        splitAmongParticipantIds: currentlyHas 
          ? it.splitAmongParticipantIds.filter(pid => pid !== profileId)
          : [...it.splitAmongParticipantIds, profileId]
      };
    }));
  };

  const handleAmountATM = (val) => {
    const digits = val.replace(/\D/g, '');
    const num = parseFloat(digits || 0) / 100;
    setAmount(num.toString()); // Keep as string for the input
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title || !paidByParticipantId) return;

    let transactionAmount = amount;
    if (isBucket) {
       transactionAmount = bucketItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
    }

    // Determine transaction type based on the active tab context
    const txType = activeTab === 'influx' ? 'influx' : 'expense';

    const newTx = {
      id: editingId || Date.now().toString(),
      date: transactionDate, // Store as plain 'YYYY-MM-DD' — timezone-agnostic calendar date
      title,
      type: txType,
      amount: transactionAmount,
      paidByParticipantId, // For influx, this is the "received by" participant
      splitAmongParticipantIds: txType === 'influx' ? [] : (isBucket ? [] : splitAmongParticipantIds),
      splitRatios: txType === 'influx' ? {} : (isBucket ? {} : splitRatios),
      category: txType === 'influx' ? 'Influx' : (category || 'Uncategorized'),
      isBucket: txType === 'influx' ? false : isBucket,
      bucketItems: txType === 'influx' ? [] : (isBucket ? bucketItems : []),
      isSubscription: txType === 'influx' ? false : isSubscription,
      subFreqValue,
      subFreqUnit
    };

    if (editingId) {
      setData(prev => ({ ...prev, transactions: prev.transactions.map(t => t.id === editingId ? newTx : t) }));
    } else {
      setData(prev => ({ ...prev, transactions: [newTx, ...prev.transactions] }));
    }
    closeModal();
  };

  const closeModal = () => {
    setShowModal(false);
    setTitle('');
    setAmount('');
    setCategory('');
    setPaidByParticipantId('');
    setSplitAmongParticipantIds([]);
    setSplitRatios({});
    setEditingId(null);
    setTransactionDate(getNowInTimeZone(settings.profileTimeZone));
    setIsBucket(false);
    setBucketItems([]);
    setIsSubscription(false);
    setSubFreqValue('1');
    setSubFreqUnit('months');
  };

  const toggleBucketExpand = (id) => {
    setExpandedBuckets(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const deleteTransaction = (id) => {
    setData(prev => ({ ...prev, transactions: prev.transactions.filter(t => t.id !== id) }));
  };

  const duplicateTransaction = (t) => {
    const newTx = {
      ...t,
      id: Date.now().toString(),
      title: `${t.title} (copy)`
    };
    
    // If it's a bucket, we need to ensure the nested IDs are unique too if we want to be strict,
    // but for simple duplication, cloning the bucketItems array is usually fine as long as 
    // we don't rely on those specific IDs for unique reactivity in the same list. 
    // However, for stability, let's give the bucketItems new IDs if they exist.
    if (newTx.isBucket && newTx.bucketItems) {
      newTx.bucketItems = newTx.bucketItems.map((bi, idx) => ({
        ...bi,
        id: `${Date.now()}-${idx}`
      }));
    }

    setData(prev => ({ 
      ...prev, 
      transactions: [newTx, ...prev.transactions] 
    }));
  };

  const editTransaction = (t) => {
    setEditingId(t.id);
    // Use parseLocalDate to ensure we get the correct "calendar date" without UTC shift
    const d = parseLocalDate(t.date) || new Date();
    setTransactionDate(toLocalDateStr(d));
    setTitle(t.title);
    setAmount(t.isBucket ? '' : t.amount);
    setCategory(t.category);
    setPaidByParticipantId(t.paidByParticipantId);
    setSplitAmongParticipantIds(t.splitAmongParticipantIds || []);
    setSplitRatios(t.splitRatios || {});
    setIsBucket(t.isBucket);
    setBucketItems(t.bucketItems || []);
    setIsSubscription(t.isSubscription || false);
    setSubFreqValue(t.subFreqValue || '1');
    setSubFreqUnit(t.subFreqUnit || 'months');
    setShowModal(true);
  };

  return (
    <div className="grid">
      <div className="flex flex-between" style={{ alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' }}>
        <div className="flex gap-4" style={{ alignItems: 'center' }}>
          <h2>Ledger</h2>
          
          <div className="flex gap-2" style={{ alignItems: 'center', background: 'var(--panel-bg)', padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid var(--panel-border)' }}>
             <span className="text-muted" style={{ fontSize: '0.8rem', marginRight: '0.5rem' }}>Timeframe Block:</span>
             <select value={timeframe} onChange={e => updateSettings({ lgTimeframe: e.target.value, lgDate: getNowInTimeZone(settings.profileTimeZone) })} style={{ width: 'auto', background: 'transparent' }}>
               <option value="daily">Daily</option>
               <option value="monthly">Monthly</option>
               <option value="3-months">3 Months</option>
               <option value="6-months">6 Months</option>
               <option value="yearly">Yearly</option>
             </select>
             
              <div className="flex gap-2" style={{ alignItems: 'center', marginLeft: '1rem', borderLeft: '1px solid var(--panel-border)', paddingLeft: '1rem' }}>
                 <button className="btn-ghost" style={{ padding: '0.25rem' }} onClick={() => shiftTime('prev')}>
                   <ChevronLeft size={20} />
                 </button>
                 <h3 style={{ margin: 0, minWidth: '150px', textAlign: 'center', color: 'var(--accent-color)', fontSize: '1.1rem' }}>{getWindowLabel()}</h3>
                 <button className="btn-ghost" style={{ padding: '0.25rem' }} onClick={() => shiftTime('next')}>
                   <ChevronRight size={20} />
                 </button>
              </div>

              <div className="flex gap-2" style={{ alignItems: 'center', marginLeft: '1rem', borderLeft: '1px solid var(--panel-border)', paddingLeft: '1rem' }}>
                <label className="flex gap-2" style={{ cursor: 'pointer', margin: 0, alignItems: 'center', userSelect: 'none' }}>
                  <input type="checkbox" style={{width: 'auto', margin: 0}} checked={data.settings.lgCalendarMode} onChange={e => updateSettings({ lgCalendarMode: e.target.checked })} />
                  <span style={{ fontSize: '0.85rem', opacity: 0.8 }}>Calendar-Exact Mode</span>
                </label>
              </div>
           </div>
        </div>

        <div className="flex gap-2" style={{ alignItems: 'center' }}>
          <div className="flex" style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid var(--panel-border)', overflow: 'hidden' }}>
            <select value={sortBy} onChange={e => updateSettings({ lgSort: e.target.value })} style={{ padding: '0.55rem', background: 'transparent', border: 'none', borderRight: '1px solid var(--panel-border)', outline: 'none' }}>
              <option value="date" style={{background: 'var(--bg-color)'}}>Sort: Date</option>
              <option value="name" style={{background: 'var(--bg-color)'}}>Sort: Name</option>
              <option value="category" style={{background: 'var(--bg-color)'}}>Sort: Category</option>
              <option value="amount" style={{background: 'var(--bg-color)'}}>Sort: Amount</option>
            </select>
            <button 
              className="btn-ghost" 
              style={{ padding: '0 0.8rem', borderRadius: 0 }}
              onClick={() => updateSettings({ lgSortOrder: sortOrder === 'desc' ? 'asc' : 'desc' })}
              title={sortOrder === 'desc' ? "Descending" : "Ascending"}
            >
              {sortOrder === 'desc' ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
            </button>
          </div>

          <div className="flex gap-2" style={{ alignItems: 'center', marginLeft: '1rem', background: 'var(--panel-bg)', padding: '0.4rem 0.8rem', borderRadius: '8px', border: '1px solid var(--panel-border)' }}>
            <span className="text-muted" style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Participant Filter:</span>
            {data.participants.map(p => (
              <button 
                key={p.id} 
                className={selectedPayerIds.has(p.id) ? 'btn-primary' : 'btn-ghost'}
                style={{ 
                  padding: '0.2rem 0.6rem', 
                  fontSize: '0.8rem', 
                  border: '1px solid var(--panel-border)',
                  borderRadius: '16px',
                  background: selectedPayerIds.has(p.id) ? 'var(--accent-color)' : 'transparent',
                  opacity: selectedPayerIds.has(p.id) ? 1 : 0.6
                }}
                onClick={() => togglePayer(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex" style={{ borderBottom: '1px solid var(--panel-border)', marginTop: '1rem', gap: '2rem' }}>
        <button 
          className="btn-ghost"
          style={{ padding: '1rem 0', borderRadius: 0, borderBottom: activeTab === 'one-time' ? '2px solid var(--accent-color)' : '2px solid transparent', color: activeTab === 'one-time' ? 'var(--text-primary)' : 'var(--text-muted)' }}
          onClick={() => updateSettings({ lgTab: 'one-time' })}
        >
          One-Time Flat Payments
        </button>
        <button 
          className="btn-ghost"
          style={{ padding: '1rem 0', borderRadius: 0, borderBottom: activeTab === 'subscriptions' ? '2px solid var(--accent-color)' : '2px solid transparent', color: activeTab === 'subscriptions' ? 'var(--text-primary)' : 'var(--text-muted)' }}
          onClick={() => updateSettings({ lgTab: 'subscriptions' })}
        >
          Recurring Subscriptions
        </button>
        <button 
          className="btn-ghost"
          style={{ padding: '1rem 0', borderRadius: 0, borderBottom: activeTab === 'influx' ? '2px solid var(--success-color)' : '2px solid transparent', color: activeTab === 'influx' ? 'var(--success-color)' : 'var(--text-muted)' }}
          onClick={() => updateSettings({ lgTab: 'influx' })}
        >
          Influx Cash
        </button>

        <button className="btn-primary" onClick={() => {
          // Auto-select the only participant if there's exactly one
          if (data.participants.length === 1) {
            setPaidByParticipantId(data.participants[0].id);
          }
          setShowModal(true);
        }} style={{ marginLeft: 'auto' }}>
          <Plus size={18} /> {activeTab === 'influx' ? 'Add Influx' : 'Add Transaction'}
        </button>
      </div>

      <div className="glass-panel grid gap-4" style={{ marginTop: '1rem' }}>
        {filteredTransactions.length === 0 ? (
          <p className="text-muted" style={{ padding: '2rem', textAlign: 'center' }}>No {activeTab === 'influx' ? 'influx cash' : activeTab === 'one-time' ? 'one-time payments' : 'subscriptions'} found for {getWindowLabel()}</p>
        ) : (
          filteredTransactions.map(t => (
            <div key={t.id} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--panel-border)', borderRadius: '8px', overflow: 'hidden' }}>
              <div className="flex flex-between" style={{ padding: '1rem' }}>
                <div>
                  <h3 style={{ margin: 0 }}>
                    {t.title} 
                    <span className="text-muted" style={{fontSize: '0.8rem', marginLeft: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem'}}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: t.type === 'influx' ? 'var(--success-color)' : getCategoryColor(t.category) }}></span>
                      {t.type === 'influx' ? 'Influx' : t.category}
                    </span>
                  </h3>
                  <p className="text-muted" style={{ fontSize: '0.9em' }}>
                    {t.type === 'influx' ? 'Received by' : 'Paid by'}: <strong>{data.participants.find(p => p.id === t.paidByParticipantId)?.name || 'Unknown'}</strong> 
                    {t.isBucket && ' • Bucket'}
                    {t.isSubscription && (
                      <>
                        {` • Recur: Every ${t.subFreqValue} ${t.subFreqUnit} `}
                        <span style={{ fontSize: '0.85rem', color: 'var(--accent-color)', fontWeight: 500 }}>
                          {(() => {
                            const d = parseLocalDate(t.date);
                            if (!d) return '';
                            if (t.subFreqUnit === 'months') return `(Day ${d.getDate()})`;
                            if (t.subFreqUnit === 'years') return `(${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`;
                            if (t.subFreqUnit === 'weeks') return `(${d.toLocaleDateString(undefined, { weekday: 'short' })})`;
                            return '';
                          })()}
                        </span>
                      </>
                    )}
                    {!t.isSubscription && ` • ${formatLocalDate(t.date)}`}
                  </p>
                </div>
                <div className="flex gap-4">
                  <h3 style={{ color: t.type === 'influx' ? 'var(--success-color)' : 'var(--danger-color)' }}>{t.type === 'influx' ? '+' : '-'}{formatMoney(t.amount)}</h3>
                  {t.isBucket && (
                    <button className="btn-ghost" onClick={() => toggleBucketExpand(t.id)}>
                      {expandedBuckets[t.id] ? <ChevronUp size={20}/> : <ChevronDown size={20}/>}
                    </button>
                  )}
                  <button className="btn-ghost" title="Duplicate" onClick={() => duplicateTransaction(t)}>
                    <Copy size={18} />
                  </button>
                  <button className="btn-ghost" onClick={() => editTransaction(t)}>
                    <Edit2 size={18} />
                  </button>
                  <button className="btn-ghost text-danger" onClick={() => deleteTransaction(t.id)}>
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>

              {/* Bucket Items Dropdown */}
              {t.isBucket && expandedBuckets[t.id] && (
                <div style={{ background: 'rgba(0,0,0,0.2)', padding: '1rem', borderTop: '1px solid var(--panel-border)' }}>
                  {t.bucketItems.map((item, idx) => (
                    <div key={item.id} className="flex flex-between" style={{ padding: '0.5rem 0', borderBottom: idx < t.bucketItems.length - 1 ? '1px dashed var(--panel-border)' : 'none' }}>
                      <div>
                        <span>{item.title}</span>
                        <div className="text-muted" style={{ fontSize: '0.8em' }}>
                          Split: {item.splitAmongParticipantIds.map(pid => data.participants.find(p => p.id === pid)?.name).join(', ') || 'Nobody'}
                        </div>
                      </div>
                      <span>{formatMoney(item.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}

        {filteredTransactions.length > 0 && (
          <div className="flex" style={{ justifyContent: 'flex-end', padding: '0.5rem' }}>
            <div className="glass-panel" style={{ padding: '0.6rem 1.2rem', background: activeTab === 'influx' ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)', border: `1px solid ${activeTab === 'influx' ? 'var(--success-color)' : 'var(--danger-color)'}`, borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span className="text-muted" style={{ fontSize: '0.9rem' }}>Total in View:</span>
              <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: activeTab === 'influx' ? 'var(--success-color)' : 'var(--danger-color)' }}>{activeTab === 'influx' ? '+' : '-'}{formatMoney(totalInView)}</span>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2 style={{ marginBottom: '1.5rem' }}>
              {activeTab === 'influx' 
                ? (editingId ? 'Edit Influx' : 'New Influx Cash') 
                : (editingId ? 'Edit Expense' : 'New Expense')}
            </h2>
            <form onSubmit={handleSubmit} className="grid gap-4">

              {/* ===== INFLUX CASH MODAL (Simplified) ===== */}
              {activeTab === 'influx' ? (
                <div className="grid gap-4">
                  <div className="grid" style={{ gridTemplateColumns: '2fr 1fr', gap: '1rem' }}>
                    <div>
                      <label>Description (e.g. Friend repaid, Bonus)</label>
                      <input required value={title} onChange={e => setTitle(e.target.value)} onFocus={e => e.target.select()} placeholder="What's this cash from?" />
                    </div>
                    <div>
                      <label>Date Received</label>
                      <input required type="date" value={transactionDate} onChange={e => setTransactionDate(e.target.value)} />
                    </div>
                  </div>

                  <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div>
                      <label>Received By</label>
                      <select required value={paidByParticipantId} onChange={e => setPaidByParticipantId(e.target.value)}>
                        <option value="" disabled>Select Participant</option>
                        {data.participants.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      {/* Quick-select participant suggestion buttons */}
                      {data.participants.length > 0 && (
                        <div className="flex gap-2" style={{ flexWrap: 'wrap', marginTop: '0.5rem' }}>
                          {data.participants.map(p => (
                            <button 
                              key={p.id} 
                              type="button" 
                              className={paidByParticipantId === p.id ? 'btn-primary' : 'btn-ghost'}
                              style={{ fontSize: '0.75em', padding: '0.2rem 0.5rem', border: '1px solid var(--panel-border)', opacity: paidByParticipantId === p.id ? 1 : 0.8 }}
                              onClick={() => setPaidByParticipantId(p.id)}
                            >
                              {p.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div style={{ background: 'rgba(16, 185, 129, 0.05)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                      <label style={{ fontSize: '1.1rem', color: 'var(--success-color)' }}>Amount Received</label>
                      <div className="flex gap-2" style={{ marginTop: '0.5rem' }}>
                        <span style={{ fontSize: '1.5rem', alignSelf: 'center', color: 'var(--success-color)' }}>+$</span>
                        <input 
                          required 
                          type="text" 
                          inputMode="numeric"
                          value={parseFloat(amount || 0).toFixed(2)} 
                          onChange={e => handleAmountATM(e.target.value)} 
                          onFocus={e => e.target.select()} 
                          style={{ fontSize: '1.5rem', padding: '0.5rem' }} 
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* ===== EXPENSE MODAL (Original, untouched) ===== */
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
                  {/* LEFT SIDE */}
                  <div className="flex" style={{ flexDirection: 'column', gap: '1rem' }}>
                    <div className="grid" style={{ gridTemplateColumns: isSubscription ? '1fr' : '2fr 1fr', gap: '1rem' }}>
                      <div>
                        <label>Title (e.g. Target Run)</label>
                        <input required value={title} onChange={e => setTitle(e.target.value)} onFocus={e => e.target.select()} />
                      </div>
                      {!isSubscription && (
                        <div>
                          <label>Date</label>
                          <input required type="date" value={transactionDate} onChange={e => setTransactionDate(e.target.value)} />
                        </div>
                      )}
                    </div>
                    
                    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div>
                        <label>Paid By</label>
                        <select required value={paidByParticipantId} onChange={e => setPaidByParticipantId(e.target.value)}>
                          <option value="" disabled>Select Participant</option>
                          {data.participants.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label>Category</label>
                        <input value={category} onChange={e => setCategory(e.target.value)} onFocus={e => e.target.select()} placeholder="Groceries, Fun..." />
                        {categoryCounts.length > 0 && (
                          <div className="flex gap-2" style={{ flexWrap: 'wrap', marginTop: '0.5rem' }}>
                            {categoryCounts.slice(0, 5).map(([cat, count]) => (
                              <button 
                                key={cat} 
                                type="button" 
                                className="btn-ghost" 
                                style={{ fontSize: '0.75em', padding: '0.2rem 0.5rem', border: '1px solid var(--panel-border)', opacity: 0.8 }}
                                onClick={() => setCategory(cat)}
                              >
                                {cat} ({count})
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {!isBucket && (
                      <div style={{ background: 'rgba(0,0,0,0.2)', padding: '1.5rem', borderRadius: '8px', border: '1px solid var(--panel-border)', marginTop: '0.5rem' }}>
                        <div style={{ marginBottom: '1.5rem' }}>
                          <label style={{ fontSize: '1.1rem', color: 'var(--text-primary)' }}>Total Cost</label>
                          <div className="flex gap-2" style={{ marginTop: '0.5rem' }}>
                            <span style={{ fontSize: '1.5rem', alignSelf: 'center', color: 'var(--text-secondary)' }}>$</span>
                            <input 
                              required 
                              type="text" 
                              inputMode="numeric"
                              value={parseFloat(amount || 0).toFixed(2)} 
                              onChange={e => handleAmountATM(e.target.value)} 
                              onFocus={e => e.target.select()} 
                              style={{ fontSize: '1.5rem', padding: '0.5rem' }} 
                            />
                          </div>
                        </div>
                        
                        <div>
                          <label style={{ fontSize: '1.1rem', color: 'var(--text-primary)' }}>Who is sharing this cost?</label>
                          <p className="text-muted" style={{ fontSize: '0.85em', marginBottom: '1rem' }}>
                            Select everyone who should pay a portion. (If the person who paid is also sharing the cost, make sure they are selected too!)
                          </p>
                          <div className="flex" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                            {data.participants.map(p => (
                              <button 
                                type="button" 
                                key={p.id}
                                className={splitAmongParticipantIds.includes(p.id) ? 'btn-primary' : 'btn-ghost'}
                                style={{ border: `1px solid ${splitAmongParticipantIds.includes(p.id) ? 'var(--accent-color)' : 'var(--panel-border)'}`, padding: '0.5rem 1rem' }}
                                onClick={() => handleToggleSplit(p.id)}
                              >{p.name}</button>
                            ))}
                          </div>
                          
                          {splitAmongParticipantIds.length > 1 && (
                            <div style={{ marginTop: '0.5rem' }}>
                              <button type="button" className="btn-ghost" onClick={handleEqualSplit} style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', border: '1px solid var(--panel-border)', opacity: 0.7 }}>
                                Equally Split (Reset)
                              </button>
                            </div>
                          )}
                          
                          {splitAmongParticipantIds.length > 0 && (
                            <div className="grid gap-4" style={{ marginTop: '1.5rem', background: 'rgba(0,0,0,0.1)', padding: '1.25rem', borderRadius: '8px' }}>
                              {splitAmongParticipantIds.map(pid => {
                                const pObj = data.participants.find(p => p.id === pid);
                                const pct = splitRatios[pid] !== undefined ? splitRatios[pid] : (100 / splitAmongParticipantIds.length);
                                const userAmount = (parseFloat(amount) || 0) * (pct / 100);
                                const isLocked = lockedParticipantIds.has(pid);
                                
                                return (
                                  <div key={pid} className="flex gap-4" style={{ alignItems: 'center' }}>
                                    <button 
                                      type="button" 
                                      className="btn-ghost" 
                                      onClick={() => toggleLock(pid)}
                                      style={{ padding: '0.4rem', color: isLocked ? 'var(--accent-color)' : 'var(--text-muted)', opacity: isLocked ? 1 : 0.3 }}
                                    >
                                      {isLocked ? <Lock size={16} /> : <Unlock size={16} />}
                                    </button>

                                    <span style={{ width: '80px', fontWeight: 500, opacity: isLocked ? 0.6 : 1 }}>{pObj?.name}</span>
                                    
                                    <div style={{ flex: 1 }}></div>

                                    <div className="flex gap-2" style={{ alignItems: 'center', justifyContent: 'flex-end' }}>
                                      <div style={{ position: 'relative' }}>
                                        <input 
                                          type="text"
                                          inputMode="numeric"
                                          value={pct.toFixed(2)}
                                          onChange={e => handlePercentageInput(pid, e.target.value)}
                                          onFocus={e => e.target.select()}
                                          className="no-spinner"
                                          style={{ width: '75px', padding: '0.4rem 1.6rem 0.4rem 0.6rem', fontSize: '0.9rem', textAlign: 'right', background: isLocked ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)', color: isLocked ? 'var(--text-muted)' : 'var(--text-primary)', border: '1px solid var(--panel-border)', borderRadius: '4px' }}
                                        />
                                        <span style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', opacity: 0.5, pointerEvents: 'none' }}>%</span>
                                      </div>
                                      <div style={{ position: 'relative' }}>
                                        <span style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', opacity: 0.5, pointerEvents: 'none' }}>$</span>
                                        <input 
                                          type="text"
                                          inputMode="numeric"
                                          value={userAmount.toFixed(2)}
                                          onChange={e => handleAmountInput(pid, e.target.value)}
                                          onFocus={e => e.target.select()}
                                          className="no-spinner"
                                          style={{ width: '110px', padding: '0.4rem 0.6rem 0.4rem 1.4rem', fontSize: '0.9rem', textAlign: 'right', background: isLocked ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)', color: isLocked ? 'var(--text-muted)' : 'var(--text-primary)', border: '1px solid var(--panel-border)', borderRadius: '4px' }}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          
                          {amount && splitAmongParticipantIds.length > 0 && paidByParticipantId && (
                            <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'rgba(16, 185, 129, 0.1)', border: '1px dashed var(--success-color)', borderRadius: '8px' }}>
                              <p style={{ color: 'var(--success-color)', fontSize: '0.9em' }}>
                                <strong>Debt Summary:</strong> Everyone is responsible for their listed percentage. 
                                If they aren't {data.participants.find(p => p.id === paidByParticipantId)?.name || 'the payer'}, they owe their listed amount to the payer.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* RIGHT SIDE */}
                  <div className="flex" style={{ flexDirection: 'column', gap: '1rem' }}>
                    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px' }}>
                        <label className="flex gap-2" style={{ cursor: 'pointer', userSelect: 'none' }}>
                          <input type="checkbox" style={{width: 'auto'}} checked={isBucket} onChange={e => setIsBucket(e.target.checked)} />
                          <strong style={{ fontSize: '0.95rem' }}>Itemize Receipt</strong>
                        </label>
                        <p className="text-muted" style={{ fontSize: '0.8em', marginTop: '0.5rem' }}>
                          List items, bypass flat split.
                        </p>
                      </div>

                      <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px' }}>
                        <label className="flex gap-2" style={{ cursor: 'pointer', userSelect: 'none' }}>
                          <input type="checkbox" style={{width: 'auto'}} checked={isSubscription} onChange={e => setIsSubscription(e.target.checked)} />
                          <strong style={{ fontSize: '0.95rem' }}>Recurring Sub</strong>
                        </label>
                        <p className="text-muted" style={{ fontSize: '0.8em', marginTop: '0.5rem' }}>
                          This is a recurring charge.
                        </p>
                      </div>
                    </div>

                    {isSubscription && (
                      <div className="glass-panel" style={{ background: 'rgba(0,0,0,0.3)', padding: '1rem' }}>
                          <h4 style={{ marginBottom: '0.5rem', color: 'var(--text-primary)' }}>Subscription Settings</h4>
                          <div className="flex" style={{ flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', lineHeight: '2' }}>
                            <span className="text-muted">This charge recurs</span>
                            <strong style={{ color: 'var(--text-primary)' }}>every</strong>
                            <input required type="number" min="1" value={subFreqValue} onChange={e => setSubFreqValue(e.target.value)} style={{ width: '60px', padding: '0.4rem' }} />
                            <select value={subFreqUnit} onChange={e => setSubFreqUnit(e.target.value)} style={{ width: 'auto', padding: '0.4rem' }}>
                              <option value="days">Days</option>
                              <option value="weeks">Weeks</option>
                              <option value="months">Months</option>
                              <option value="years">Years</option>
                            </select>
                            <span className="text-muted">, starting on </span>
                            <input required type="date" value={transactionDate} onChange={e => setTransactionDate(e.target.value)} style={{ width: 'auto', padding: '0.4rem' }} />
                            <span className="text-muted">.</span>
                          </div>
                      </div>
                    )}

                    {isBucket && (
                      <div className="grid gap-4" style={{ marginTop: '0.5rem' }}>
                        <h3>Bucket Items</h3>
                        {bucketItems.map((item, idx) => (
                          <div key={item.id} style={{ background: 'rgba(0,0,0,0.3)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--panel-border)' }}>
                            <div className="flex gap-2" style={{ alignItems: 'flex-start' }}>
                              <div className="grid" style={{ gridTemplateColumns: '2fr 1fr', gap: '1rem', flex: 1 }}>
                                <input required placeholder="Item name (e.g. Apples)" value={item.title} onChange={e => updateBucketItem(item.id, 'title', e.target.value)} />
                                <input required type="number" step="0.01" placeholder="$" value={item.amount} onChange={e => updateBucketItem(item.id, 'amount', e.target.value)} />
                              </div>
                              <button type="button" className="btn-ghost text-danger" title="Remove Item" onClick={() => removeBucketItem(item.id)} style={{ padding: '0.4rem', marginTop: '0.2rem' }}>
                                <Trash2 size={18} />
                              </button>
                            </div>
                            <div className="flex" style={{ flexWrap: 'wrap', gap: '0.5rem', marginTop: '1rem' }}>
                              <span className="text-muted" style={{fontSize: '0.8em', alignSelf: 'center'}}>Assigned To:</span>
                              {data.participants.map(p => (
                                <button 
                                  type="button" 
                                  key={p.id}
                                  className={item.splitAmongParticipantIds.includes(p.id) ? 'btn-primary' : 'btn-ghost'}
                                  style={{ border: '1px solid var(--panel-border)', padding: '0.2rem 0.5rem', fontSize: '0.85em' }}
                                  onClick={() => toggleBucketItemSplit(item.id, p.id)}
                                >{p.name}</button>
                              ))}
                            </div>
                          </div>
                        ))}
                        <button type="button" className="btn-ghost" style={{ border: '1px dashed var(--panel-border)' }} onClick={addBucketItem}>
                          + Add receipt item
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex gap-4" style={{ justifyContent: 'center', marginTop: '2rem' }}>
                <button type="button" className="btn-ghost" onClick={closeModal} style={{ padding: '0.75rem 2rem' }}>Cancel</button>
                <button type="submit" className={activeTab === 'influx' ? 'btn-success' : 'btn-success'} style={{ padding: '0.75rem 2rem' }}>
                  {activeTab === 'influx' ? 'Save Influx' : 'Save Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
