import { parseLocalDate } from './date';

// Base normalization function to convert any freq/unit to a target timeframe projection
export const normalizeTimeframeCost = (amount, freqValue, freqUnit, targetTimeframe) => {
  const numAmount = parseFloat(amount) || 0;
  const value = parseInt(freqValue) || 1;
  const unit = freqUnit || 'months'; // 'days', 'weeks', 'months', 'years'
  
  // Convert cost to a daily baseline
  let dailyRate = 0;
  switch (unit) {
    case 'days': dailyRate = numAmount / value; break;
    case 'weeks': dailyRate = numAmount / (value * 7); break;
    case 'months': dailyRate = numAmount / (value * 30.416); break;
    case 'years': dailyRate = numAmount / (value * 365); break;
    default: dailyRate = numAmount / (value * 30.416); // assume months fallback
  }
  
  // Project to target targetTimeframe string
  switch (targetTimeframe) {
    case 'daily': return dailyRate;
    case 'monthly': return dailyRate * 30.416;
    case '3-months': return dailyRate * 91.25;
    case '6-months': return dailyRate * 182.5;
    case 'yearly': return dailyRate * 365;
    default: return dailyRate * 30.416; // default monthly
  }
};

// Backwards compatible wrapper for Income (which uses string mnemonics)
export const normalizeIncomeByTimeframe = (amount, frequencyMnemonic, targetTimeframe, isStrict = false) => {
  let freqValue = 1;
  let freqUnit = 'months';

  if (frequencyMnemonic === 'bi-weekly' && isStrict) {
    // Semi-monthly is exactly twice a month, bypassing the rolling 14-day average
    const monthlyRate = parseFloat(amount) * 2;
    
    switch (targetTimeframe) {
      case 'daily': return monthlyRate / 30.416;
      case 'monthly': return monthlyRate;
      case '3-months': return monthlyRate * 3;
      case '6-months': return monthlyRate * 6;
      case 'yearly': return monthlyRate * 12;
      default: return monthlyRate;
    }
  }

  switch (frequencyMnemonic) {
    case 'weekly': freqUnit = 'weeks'; break;
    case 'bi-weekly': freqValue = 2; freqUnit = 'weeks'; break;
    case 'monthly': freqUnit = 'months'; break;
    case 'yearly': freqUnit = 'years'; break;
  }

  return normalizeTimeframeCost(amount, freqValue, freqUnit, targetTimeframe);
};


export const calculateSettleUp = (participants, transactions) => {
  // balances track how much you are owed (+) or how much you owe (-)
  const balances = {};
  
  // Initialize balances to 0 for all active participants
  participants.forEach(p => {
    balances[p.id] = 0;
  });

  transactions.forEach(t => {
    if (t.type !== 'expense') return; // We only settle up expenses

    const paidBy = t.paidByParticipantId;
    
    // Ignore invalid transactions
    if (!balances.hasOwnProperty(paidBy)) return;

    if (t.isBucket && t.bucketItems && t.bucketItems.length > 0) {
      let totalBucketCost = 0;
      
      // Calculate costs per nested item
      t.bucketItems.forEach(item => {
        const itemCost = parseFloat(item.amount) || 0;
        totalBucketCost += itemCost;

        const splits = item.splitAmongParticipantIds || [];
        const ratios = item.splitRatios || {};
        const splitCount = splits.length;

        if (splitCount > 0) {
          splits.forEach(pid => {
            if (balances.hasOwnProperty(pid)) {
              const pct = ratios[pid] !== undefined ? ratios[pid] : (100 / splitCount);
              balances[pid] -= itemCost * (pct / 100); // They owe their share
            }
          });
        }
      });
      
      // The person who paid getting credited the total cost
      balances[paidBy] += totalBucketCost;

    } else {
      // Simple Flat expense
      const totalCost = parseFloat(t.amount) || 0;
      balances[paidBy] += totalCost; // Person who paid is owed the total

      const splits = t.splitAmongParticipantIds || [];
      const ratios = t.splitRatios || {};
      const splitCount = splits.length;

      if (splitCount > 0) {
        splits.forEach(pid => {
          if (balances.hasOwnProperty(pid)) {
            const pct = ratios[pid] !== undefined ? ratios[pid] : (100 / splitCount);
            balances[pid] -= totalCost * (pct / 100); // They owe their share
          }
        });
      }
    }
  });

  // Now balances holds everyone's net position.
  // We compute the minimum debts.
  const debtors = [];
  const creditors = [];

  for (const [id, balance] of Object.entries(balances)) {
    // Avoid floating point math rounding errors like -0.0000000000001
    const rounded = Math.round(balance * 100) / 100;
    if (rounded < 0) {
      debtors.push({ id, amount: Math.abs(rounded) });
    } else if (rounded > 0) {
      creditors.push({ id, amount: rounded });
    }
  }

  // Sort largest debts/credits first to settle biggest chunks first
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const settleTransactions = [];

  while (debtors.length > 0 && creditors.length > 0) {
    const debtor = debtors[0];
    const creditor = creditors[0];

    const amountToSettle = Math.min(debtor.amount, creditor.amount);

    // Filter out ~0 dust
    if (amountToSettle >= 0.01) {
      settleTransactions.push({
        from: debtor.id,
        to: creditor.id,
        amount: amountToSettle
      });
    }

    debtor.amount -= amountToSettle;
    creditor.amount -= amountToSettle;

    // Remove if they are now settled
    if (debtor.amount < 0.01) debtors.shift();
    if (creditor.amount < 0.01) creditors.shift();
  }

  return settleTransactions;
};

// Calculate categorical breakdown for a pie chart
// ignores incomes. groups by category.
export const calculateCategoryBreakdown = (transactions) => {
  const breakdown = {};
  
  transactions.forEach(t => {
    if (t.type !== 'expense') return;
    
    // For buckets, we assume the bucket itself has a category (like 'Supermarket')
    // and sub-items just inherit it conceptually for this chart.
    const rawCat = t.category?.trim() || 'Uncategorized';
    const cat = rawCat.charAt(0).toUpperCase() + rawCat.slice(1).toLowerCase(); // Sentence case normalization
    
    let totalCost = 0;
    if (t.isBucket && t.bucketItems && t.bucketItems.length > 0) {
      totalCost = t.bucketItems.reduce((acc, item) => acc + (parseFloat(item.amount) || 0), 0);
    } else {
      totalCost = parseFloat(t.amount) || 0;
    }
    
    if (!breakdown[cat]) breakdown[cat] = { total: 0, items: [] };
    breakdown[cat].total += totalCost;
    breakdown[cat].items.push({ title: t.title, amount: totalCost });
  });

  // format for reacharts: [{name: 'Food', value: 400, items: [...]}]
  return Object.entries(breakdown).map(([name, data]) => ({ 
    name, 
    value: data.total, 
    items: data.items 
  })).sort((a,b) => b.value - a.value);
};

export const getTimeBounds = (targetDate, timeframe) => {
  const date = parseLocalDate(targetDate);
  let start = new Date(date);
  let end = new Date(date);

  switch (timeframe) {
    case 'daily':
      start.setHours(0,0,0,0);
      end.setHours(23,59,59,999);
      break;
    case 'monthly':
      start = new Date(date.getFullYear(), date.getMonth(), 1, 0,0,0,0);
      end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23,59,59,999);
      break;
    case 'yearly':
      start = new Date(date.getFullYear(), 0, 1, 0,0,0,0);
      end = new Date(date.getFullYear(), 11, 31, 23,59,59,999);
      break;
    case '3-months': // Align to basic expanding quarters
      const qStartMonth = Math.floor(date.getMonth() / 3) * 3;
      start = new Date(date.getFullYear(), qStartMonth, 1, 0,0,0,0);
      end = new Date(date.getFullYear(), qStartMonth + 3, 0, 23,59,59,999);
      break;
    case '6-months': // Align to basic expanding half-years
      const hStartMonth = Math.floor(date.getMonth() / 6) * 6;
      start = new Date(date.getFullYear(), hStartMonth, 1, 0,0,0,0);
      end = new Date(date.getFullYear(), hStartMonth + 6, 0, 23,59,59,999);
      break;
    default:
      start = new Date(date.getFullYear(), date.getMonth(), 1, 0,0,0,0);
      end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23,59,59,999);
      break;
  }
  return { start, end };
};

export const calculateExactSubscriptionHits = (transaction, bounds) => {
  if (!transaction.isSubscription) return 0;
  
  const startDate = parseLocalDate(transaction.date);
  if (!startDate || isNaN(startDate.getTime())) return 0;
  
  const bStart = new Date(bounds.start);
  const bEnd = new Date(bounds.end);
  
  // If the bounds end before the sub even started, 0 hits
  if (bEnd < startDate) return 0;
  
  let hits = 0;
  let currentHit = new Date(startDate);
  
  const freqValue = parseInt(transaction.subFreqValue) || 1;
  const freqUnit = transaction.subFreqUnit || 'months';
  
  // Guard max iterations
  let iterations = 0;
  while (currentHit <= bEnd && iterations < 10000) {
    if (currentHit >= bStart && currentHit <= bEnd) {
      hits++;
    }
    
    // Advance to next exact hit
    if (freqUnit === 'days') {
      currentHit.setDate(currentHit.getDate() + freqValue);
    } else if (freqUnit === 'weeks') {
      currentHit.setDate(currentHit.getDate() + (freqValue * 7));
    } else if (freqUnit === 'months') {
      currentHit.setMonth(currentHit.getMonth() + freqValue);
    } else if (freqUnit === 'years') {
      currentHit.setFullYear(currentHit.getFullYear() + freqValue);
    }
    iterations++;
  }
  
  return hits;
};

// Returns an array of exact hit dates for a recurring event starting on startDate
export const getHitDates = (startDate, freqValue, freqUnit, bounds, isStrictSemiMonthly = false) => {
  const dates = [];
  const bStart = new Date(bounds.start);
  const bEnd = new Date(bounds.end);
  let currentHit = new Date(startDate);
  
  if (bEnd < currentHit) return dates;
  
  let iterations = 0;
  while (currentHit <= bEnd && iterations < 10000) {
    if (currentHit >= bStart && currentHit <= bEnd) {
      dates.push(new Date(currentHit));
    }
    
    if (isStrictSemiMonthly) {
       // Drift-free semi-monthly generation logic
       // Guarantees exactly 24 payments/year locked to the calendar month of the anchor dates.
       const y = startDate.getFullYear();
       const m = startDate.getMonth();
       const d = startDate.getDate();
       
       const nextIter = iterations + 1;
       const nextMonth = m + Math.floor(nextIter / 2);
       const nextDay = d + (nextIter % 2 === 0 ? 0 : 14); // 1st hit is +0 (day d), 2nd hit is +14 (d+14)
       
       currentHit = new Date(y, nextMonth, nextDay);
    } else {
      if (freqUnit === 'days') {
        currentHit.setDate(currentHit.getDate() + freqValue);
      } else if (freqUnit === 'weeks') {
        currentHit.setDate(currentHit.getDate() + (freqValue * 7));
      } else if (freqUnit === 'months') {
        currentHit.setMonth(currentHit.getMonth() + freqValue);
      } else if (freqUnit === 'years') {
        currentHit.setFullYear(currentHit.getFullYear() + freqValue);
      } else {
        currentHit.setMonth(currentHit.getMonth() + 1); // fallback
      }
    }
    iterations++;
  }
  return dates;
};

/**
 * Internal helper to create a YYYY-MM-DD string in LOCAL time
 */
const toLocalKey = (d) => {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dy = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mo}-${dy}`;
};

/**
 * Calculates the opening balance for a specific timeframe window.
 * It accumulates all income/expenses from the earliest seed date up to (but NOT including) the window start.
 */
export const calculateOpeningBalance = (participants, allTransactions, bounds, selectedPayerIds) => {
  const startObj = new Date(bounds.start);
  
  // 1. Determine earliest seed date and initial seed balance sum
  let computeStart = new Date(startObj);
  let seedBalance = 0;
  
  participants.forEach(p => {
    if (!selectedPayerIds.has(p.id)) return;
    const bal = parseFloat(p.startingBalance) || 0;
    if (bal <= 0) return;
    
    if (p.startingBalanceDate) {
      const balDate = parseLocalDate(p.startingBalanceDate);
      if (balDate && balDate <= startObj) {
        seedBalance += bal;
        if (balDate < computeStart) computeStart = new Date(balDate);
      }
    } else {
      seedBalance += bal;
    }
  });

  const extBounds = { start: computeStart, end: new Date(startObj.getTime() - 1) };
  if (extBounds.end < extBounds.start) return seedBalance;

  const dailyFlows = {};

  // 1. Plot Participant Incomes
  participants.forEach(p => {
    if (!selectedPayerIds.has(p.id)) return;
    const amount = parseFloat(p.incomeAmount) || 0;
    if (amount <= 0) return;

    let dates = [];
    let freqValue = 1;
    let freqUnit = 'months';
    switch (p.incomeFrequency) {
      case 'weekly': freqUnit = 'weeks'; break;
      case 'bi-weekly': freqValue = 2; freqUnit = 'weeks'; break;
      case 'yearly': freqUnit = 'years'; break;
    }
    const isStrict = p.incomeFrequency === 'bi-weekly' && p.incomeStrict;

    if (p.incomeAnchor) {
       dates = getHitDates(parseLocalDate(p.incomeAnchor), freqValue, freqUnit, extBounds, isStrict);
    } else {
       // If no anchor, project recurringly from the start of the simulation context
       dates = getHitDates(computeStart, freqValue, freqUnit, extBounds, isStrict);
    }
    
    dates.forEach(d => {
      const dStr = toLocalKey(d);
      if (!dailyFlows[dStr]) dailyFlows[dStr] = { income: 0, expense: 0 };
      dailyFlows[dStr].income += amount;
    });
  });

  // 2. Plot Expenses
  (allTransactions || []).forEach(t => {
    if (t.type !== 'expense') return;
    if (!selectedPayerIds.has(t.paidByParticipantId)) return;

    let cost = 0;
    if (t.isBucket && t.bucketItems) {
      cost = t.bucketItems.reduce((acc, item) => acc + (parseFloat(item.amount) || 0), 0);
    } else {
      cost = parseFloat(t.amount) || 0;
    }

    if (t.isSubscription) {
      const freqValue = parseInt(t.subFreqValue) || 1;
      const freqUnit = t.subFreqUnit || 'months';
      const dates = getHitDates(parseLocalDate(t.date), freqValue, freqUnit, extBounds);
      
      dates.forEach(d => {
        const dStr = toLocalKey(d);
        if (!dailyFlows[dStr]) dailyFlows[dStr] = { income: 0, expense: 0 };
        dailyFlows[dStr].expense += cost;
      });
    } else {
      const tDate = parseLocalDate(t.date);
      if (tDate < extBounds.start || tDate > extBounds.end) return;
      const dStr = toLocalKey(tDate);
      if (!dailyFlows[dStr]) dailyFlows[dStr] = { income: 0, expense: 0 };
      dailyFlows[dStr].expense += cost;
    }
  });

  // 3. Plot Influx
  (allTransactions || []).forEach(t => {
    if (t.type !== 'influx') return;
    if (!selectedPayerIds.has(t.paidByParticipantId)) return;
    
    const tDate = parseLocalDate(t.date);
    if (tDate < extBounds.start || tDate > extBounds.end) return;
    
    const amount = parseFloat(t.amount) || 0;
    const dStr = toLocalKey(tDate);
    if (!dailyFlows[dStr]) dailyFlows[dStr] = { income: 0, expense: 0 };
    dailyFlows[dStr].income += amount;
  });

  // 4. Accumulate
  let currentBal = seedBalance;
  let cursor = new Date(computeStart);
  while (cursor <= extBounds.end) {
    const dStr = toLocalKey(cursor);
    const flows = dailyFlows[dStr];
    if (flows) {
      currentBal += flows.income;
      currentBal -= flows.expense;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return currentBal;
};

export const generateFlowTimeline = (participants, activeTransactions, allTransactions, bounds, selectedPayerIds) => {
  const timeline = [];
  const startObj = new Date(bounds.start);
  const endObj = new Date(bounds.end);

  const openingBalance = calculateOpeningBalance(participants, allTransactions, bounds, selectedPayerIds);
  
  const dailyFlows = {}; // 'YYYY-MM-DD' => { income: 0, expense: 0, events: [] }

  // 1. Plot Participant Incomes (visible window only)
  participants.forEach(p => {
    if (!selectedPayerIds.has(p.id)) return;
    const amount = parseFloat(p.incomeAmount) || 0;
    if (amount <= 0) return;

    let dates = [];
    let freqValue = 1;
    let freqUnit = 'months';
    switch (p.incomeFrequency) {
      case 'weekly': freqUnit = 'weeks'; break;
      case 'bi-weekly': freqValue = 2; freqUnit = 'weeks'; break;
      case 'yearly': freqUnit = 'years'; break;
    }
    const isStrict = p.incomeFrequency === 'bi-weekly' && p.incomeStrict;

    if (p.incomeAnchor) {
       dates = getHitDates(parseLocalDate(p.incomeAnchor), freqValue, freqUnit, bounds, isStrict);
    } else {
       // If no anchor, project recurringly from the start of the timeframe window
       dates = getHitDates(startObj, freqValue, freqUnit, bounds, isStrict);
    }
    
    dates.forEach(d => {
      const dStr = toLocalKey(d);
      if (!dailyFlows[dStr]) dailyFlows[dStr] = { income: 0, expense: 0, events: [] };
      dailyFlows[dStr].income += amount;
      dailyFlows[dStr].events.push({ type: 'income', name: `${p.name} (Income)`, amount: amount });
    });
  });

  // 2. Plot Expenses (visible window only)
  (allTransactions || []).forEach(t => {
    if (t.type !== 'expense') return;
    if (!selectedPayerIds.has(t.paidByParticipantId)) return;

    let cost = 0;
    if (t.isBucket && t.bucketItems) {
      cost = t.bucketItems.reduce((acc, item) => acc + (parseFloat(item.amount) || 0), 0);
    } else {
      cost = parseFloat(t.amount) || 0;
    }

    if (t.isSubscription) {
      const freqValue = parseInt(t.subFreqValue) || 1;
      const freqUnit = t.subFreqUnit || 'months';
      const dates = getHitDates(parseLocalDate(t.date), freqValue, freqUnit, bounds);
      
      dates.forEach(d => {
        const dStr = toLocalKey(d);
        if (!dailyFlows[dStr]) dailyFlows[dStr] = { income: 0, expense: 0, events: [] };
        dailyFlows[dStr].expense += cost;
        dailyFlows[dStr].events.push({ type: 'expense', name: t.title || 'Subscription', amount: cost });
      });
    } else {
      const tDate = parseLocalDate(t.date);
      if (tDate < startObj || tDate > endObj) return;
      const dStr = toLocalKey(tDate);
      if (!dailyFlows[dStr]) dailyFlows[dStr] = { income: 0, expense: 0, events: [] };
      dailyFlows[dStr].expense += cost;
      dailyFlows[dStr].events.push({ type: 'expense', name: t.title || 'Expense', amount: cost });
    }
  });

  // 3. Plot Influx (visible window only)
  (allTransactions || []).forEach(t => {
    if (t.type !== 'influx') return;
    if (!selectedPayerIds.has(t.paidByParticipantId)) return;
    
    const tDate = parseLocalDate(t.date);
    if (tDate < startObj || tDate > endObj) return;
    
    const amount = parseFloat(t.amount) || 0;
    const dStr = toLocalKey(tDate);
    if (!dailyFlows[dStr]) dailyFlows[dStr] = { income: 0, expense: 0, events: [] };
    dailyFlows[dStr].income += amount;
    dailyFlows[dStr].events.push({ type: 'income', name: `${t.title} (Influx)`, amount: amount });
  });

  // 4. Generate sequential timeline starting from openingBalance
  let currentBal = openingBalance;
  let cursor = new Date(startObj);
  
  while (cursor <= endObj) {
    const dStr = toLocalKey(cursor);
    const flows = dailyFlows[dStr] || { income: 0, expense: 0, events: [] };
    
    currentBal += flows.income;
    currentBal -= flows.expense;
    
    timeline.push({
      date: cursor.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      balance: currentBal,
      stamp: dStr,
      events: flows.events
    });

    cursor.setDate(cursor.getDate() + 1);
  }

  return timeline;
};

export const CATEGORY_COLORS = [
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ef4444', // Red
  '#6366f1', // Indigo
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#8b5cf6', // Violet
  '#14b8a6', // Teal
  '#84cc16', // Lime
  '#f43f5e'  // Rose
];

export const getCategoryColor = (category) => {
  const cat = category?.trim().toLowerCase() || 'uncategorized';
  
  // Mapping some known common categories for best aesthetics
  const known = {
    'groceries': '#3b82f6', // Blue
    'bills': '#10b981',    // Green
    'work': '#ef4444',     // Red
    'entertainment': '#8b5cf6', // Purple
    'service': '#f59e0b',  // Orange
    'app': '#ec4899',      // Pink
    'uncategorized': '#94a3b8' // Slate/Gray
  };

  if (known[cat]) return known[cat];

  // Deterministic fallback for any other string
  let hash = 0;
  for (let i = 0; i < cat.length; i++) {
    hash = cat.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % CATEGORY_COLORS.length;
  return CATEGORY_COLORS[index];
};
