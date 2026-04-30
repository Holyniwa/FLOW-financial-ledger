import React, { useState, useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, AreaChart, Area, XAxis, YAxis, CartesianGrid } from 'recharts';
import { ChevronLeft, ChevronRight, Plus, Minus } from 'lucide-react';
import { formatMoney } from '../utils/currency';
import { normalizeIncomeByTimeframe, normalizeTimeframeCost, calculateCategoryBreakdown, getTimeBounds, calculateExactSubscriptionHits, getCategoryColor, generateFlowTimeline, calculateOpeningBalance } from '../utils/aggregator';
import { parseLocalDate, getNowInTimeZone } from '../utils/date';

const RADIAN = Math.PI / 180;

const CustomTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div style={{ background: 'var(--bg-color)', padding: '1rem', border: '1px solid var(--panel-border)', minWidth: '250px', borderRadius: '8px', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)' }}>
        <p style={{ fontWeight: 'bold', marginBottom: '0.75rem', color: payload[0].fill }}>
          {`${data.name} (${data.items.length}) : -${formatMoney(data.value)}`}
        </p>
        <div style={{ maxHeight: '150px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingRight: '0.5rem' }}>
          {data.items.map((item, idx) => (
            <div key={idx} className="flex flex-between text-muted" style={{ fontSize: '0.85rem', gap: '1rem' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '180px' }}>{item.title}</span>
              <span>-{formatMoney(item.amount)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

const CustomFlowTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const balanceColor = data.balance >= 0 ? 'var(--success-color)' : 'var(--danger-color)';

    return (
      <div style={{ background: 'var(--bg-color)', padding: '1rem', border: '1px solid var(--panel-border)', minWidth: '220px', borderRadius: '8px', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)' }}>
        <p style={{ fontWeight: 600, marginBottom: '0.5rem', color: 'var(--text-primary)', opacity: 0.8 }}>{label}</p>
        <p style={{ fontSize: '1.1rem', fontWeight: 'bold', color: balanceColor, marginBottom: '0.75rem' }}>
          Balance: {formatMoney(data.balance)}
        </p>

        {data.events && data.events.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderTop: '1px solid var(--panel-border)', paddingTop: '0.75rem' }}>
            <span className="text-muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Transactions Today ({data.events.length})</span>
            {data.events.map((ev, i) => (
              <div key={i} className="flex flex-between" style={{ fontSize: '0.85rem', gap: '1rem' }}>
                <span style={{ color: 'var(--text-primary)', opacity: 0.9, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '140px' }}>{ev.name}</span>
                <span style={{ color: ev.type === 'income' ? 'var(--success-color)' : 'var(--danger-color)' }}>
                  {ev.type === 'income' ? '+' : '-'}{formatMoney(ev.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  return null;
};

const renderCustomizedLabel = (props) => {
  const { cx, cy, midAngle, outerRadius, fill, payload, percent, index, allLabelY } = props;
  const sin = Math.sin(-RADIAN * midAngle);
  const cos = Math.cos(-RADIAN * midAngle);

  // Point A: Surface of the pie
  const sx = cx + outerRadius * cos;
  const sy = cy + outerRadius * sin;

  // Point B: Elbow point
  const mx = cx + (outerRadius + 15) * cos;
  const my = cy + (outerRadius + 15) * sin;

  // Point C: Adjusted vertical position (The "Push" Logic)
  const isRight = cos >= 0;
  const ex = mx + (isRight ? 15 : -15);
  // Lookup the staggered Y position calculated in the parent
  const ey = (allLabelY && allLabelY[index] !== undefined) ? allLabelY[index] : my;

  const textAnchor = isRight ? 'start' : 'end';

  return (
    <g>
      {/* Bent connection line: Surface -> Elbow -> Staggered End */}
      <path d={`M${sx},${sy}L${mx},${my}L${ex},${ey}`} stroke={fill} fill="none" />
      <circle cx={ex} cy={ey} r={2} fill={fill} stroke="none" />
      <text x={ex + (isRight ? 12 : -12)} y={ey} dy={5} textAnchor={textAnchor} fill="var(--text-primary)" style={{ fontSize: '0.75rem', fontWeight: 500 }}>
        {`${payload.name} ${(percent * 100).toFixed(0)}%`}
      </text>
    </g>
  );
};

export default function Dashboard({ data, updateSettings }) {
  const settings = data.settings;
  const timeframe = settings.dbTimeframe;
  const currentDateView = new Date(settings.dbDate);
  const isExactMode = settings.dbCalendarMode;
  const selectedPayerIds = useMemo(() => new Set(settings.dbPayers), [settings.dbPayers]);
  const [expandedCategories, setExpandedCategories] = useState(new Set());
  const chartView = settings.dbChartView || 'pie'; // 'pie' or 'flow' — persisted in settings

  const toggleCategory = (name) => {
    const next = new Set(expandedCategories);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setExpandedCategories(next);
  };

  const togglePayer = (id) => {
    const next = new Set(selectedPayerIds);
    if (next.has(id)) {
      if (next.size > 1) next.delete(id); // Keep at least one for context
    } else {
      next.add(id);
    }
    updateSettings({ dbPayers: Array.from(next) });
  };

  const shiftTime = (direction) => {
    const d = new Date(currentDateView);
    const sign = direction === 'next' ? 1 : -1;
    switch (timeframe) {
      case 'daily': d.setDate(d.getDate() + sign); break;
      case 'monthly': d.setMonth(d.getMonth() + sign); break;
      case 'yearly': d.setFullYear(d.getFullYear() + sign); break;
      case '3-months': d.setMonth(d.getMonth() + (3 * sign)); break;
      case '6-months': d.setMonth(d.getMonth() + (6 * sign)); break;
      default: break;
    }
    updateSettings({ dbDate: d.toISOString() });
  };

  const getWindowLabel = () => {
    const d = currentDateView;
    switch (timeframe) {
      case 'daily': return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      case 'monthly': return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      case 'yearly': return d.getFullYear().toString();
      case '3-months':
        const qStartMonth = Math.floor(d.getMonth() / 3) * 3;
        const qDate = new Date(d.getFullYear(), qStartMonth, 1);
        const qEnd = new Date(d.getFullYear(), qStartMonth + 2, 1);
        return `Q${Math.floor(qStartMonth / 3) + 1} ${d.getFullYear()} (${qDate.toLocaleDateString(undefined, { month: 'short' })}-${qEnd.toLocaleDateString(undefined, { month: 'short' })})`;
      case '6-months':
        const hStartMonth = Math.floor(d.getMonth() / 6) * 6;
        return `H${Math.floor(hStartMonth / 6) + 1} ${d.getFullYear()}`;
      default: return d.toLocaleDateString();
    }
  };

  const bounds = useMemo(() => getTimeBounds(currentDateView, timeframe), [currentDateView, timeframe]);

  // Filter and process transactions realistically inside of the current bounded window
  const processedData = useMemo(() => {
    const activeTransactions = [];
    let timeframeSubs = 0;
    let activeFlatExpenses = 0;
    let timeframeInflux = 0;

    data.transactions.forEach(t => {
      // Payer Filter
      if (!selectedPayerIds.has(t.paidByParticipantId)) return;

      if (t.type === 'influx') {
        const tDate = parseLocalDate(t.date);
        if (tDate >= bounds.start && tDate <= bounds.end) {
          timeframeInflux += parseFloat(t.amount) || 0;
        }
        return;
      }

      if (t.type !== 'expense') return;

      if (!t.isSubscription) {
        const tDate = parseLocalDate(t.date);
        if (tDate >= bounds.start && tDate <= bounds.end) {
          activeTransactions.push(t);
          let c = parseFloat(t.amount) || 0;
          if (t.isBucket && t.bucketItems) {
            c = t.bucketItems.reduce((acc, b) => acc + (parseFloat(b.amount) || 0), 0);
          }
          activeFlatExpenses += c;
        }
      } else {
        // Subscription Logic
        let simulatedObj = { ...t };
        let finalCost = 0;

        if (data.settings.dbCalendarMode) {
          const hits = calculateExactSubscriptionHits(t, bounds);
          if (hits > 0) {
            finalCost = (parseFloat(t.amount) || 0) * hits;
            simulatedObj.amount = finalCost;
            if (t.isBucket && t.bucketItems) {
              simulatedObj.bucketItems = t.bucketItems.map(b => ({ ...b, amount: (parseFloat(b.amount) || 0) * hits }));
            }
            activeTransactions.push(simulatedObj);
            timeframeSubs += finalCost;
          }
        } else {
          // Smoothed Rate Mode
          finalCost = normalizeTimeframeCost(t.amount, t.subFreqValue, t.subFreqUnit, timeframe);
          simulatedObj.amount = finalCost;
          if (t.isBucket && t.bucketItems) {
            simulatedObj.bucketItems = t.bucketItems.map(b => ({ ...b, amount: normalizeTimeframeCost(b.amount, t.subFreqValue, t.subFreqUnit, timeframe) }));
          }
          activeTransactions.push(simulatedObj);
          timeframeSubs += finalCost;
        }
      }
    });

    return { activeTransactions, timeframeSubs, activeFlatExpenses, timeframeInflux };
  }, [data.transactions, selectedPayerIds, bounds, data.settings.dbCalendarMode, timeframe]);

  const { activeTransactions, timeframeSubs, activeFlatExpenses, timeframeInflux } = processedData;

  // Calculate projected income (filtered by selected participant IDs)
  const timeframeIncome = useMemo(() => {
    return data.participants.reduce((acc, p) => {
      if (!selectedPayerIds.has(p.id)) return acc;
      return acc + normalizeIncomeByTimeframe(p.incomeAmount, p.incomeFrequency, timeframe, p.incomeStrict);
    }, 0);
  }, [data.participants, selectedPayerIds, timeframe]);

  const breakdownData = useMemo(() => calculateCategoryBreakdown(activeTransactions), [activeTransactions]);

  const flowTimelineData = useMemo(() => {
    if (chartView !== 'flow') return [];
    return generateFlowTimeline(data.participants, activeTransactions, data.transactions, bounds, selectedPayerIds);
  }, [chartView, data.participants, activeTransactions, data.transactions, bounds, selectedPayerIds]);

  const openingBalance = useMemo(() => {
    return calculateOpeningBalance(data.participants, data.transactions, bounds, selectedPayerIds);
  }, [data.participants, data.transactions, bounds, selectedPayerIds]);

  // The "Smart Staggering" Engine
  const allLabelY = useMemo(() => {
    if (!breakdownData.length) return {};

    const cy = 150; // Centralized height of the chart container
    const r = 100; // outerRadius
    const minGap = 20; // The "Invisible Border" height

    // 1. Map items to their ideal angles and initial Y positions
    const total = breakdownData.reduce((acc, curr) => acc + curr.value, 0);
    let startAngle = 0;

    const items = breakdownData.map((d, i) => {
      const sweep = (d.value / total) * 360;
      const mid = startAngle + sweep / 2;
      startAngle += sweep;

      // Recharts angles: 0 is 3 o'clock, increases clockwise
      const rad = -RADIAN * mid;
      const idealY = cy + (r + 30) * Math.sin(rad);
      const isRight = Math.cos(rad) >= 0;
      return { index: i, idealY, y: idealY, isRight };
    });

    const resolve = (sideItems) => {
      sideItems.sort((a, b) => a.idealY - b.idealY);
      for (let i = 1; i < sideItems.length; i++) {
        if (sideItems[i].y < sideItems[i - 1].y + minGap) {
          sideItems[i].y = sideItems[i - 1].y + minGap;
        }
      }
    };

    resolve(items.filter(it => it.isRight));
    resolve(items.filter(it => !it.isRight));

    const mapping = {};
    items.forEach(it => { mapping[it.index] = it.y; });
    return mapping;
  }, [breakdownData]);

  const stableLabelRenderer = useMemo(() => (props) =>
    renderCustomizedLabel({ ...props, allLabelY }),
    [allLabelY]);

  return (
    <div className="grid">
      <div className="flex flex-between" style={{ alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' }}>
        <div className="flex gap-4" style={{ alignItems: 'center' }}>
          <h2>Dashboard</h2>

          <div className="flex gap-2" style={{ alignItems: 'center', background: 'var(--panel-bg)', padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid var(--panel-border)' }}>
            <span className="text-muted" style={{ fontSize: '0.8rem', marginRight: '0.5rem' }}>Timeframe Block:</span>
            <select value={timeframe} onChange={e => updateSettings({ dbTimeframe: e.target.value, dbDate: getNowInTimeZone(settings.profileTimeZone) })} style={{ width: 'auto', background: 'transparent' }}>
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
                <input type="checkbox" style={{ width: 'auto', margin: 0 }} checked={data.settings.dbCalendarMode} onChange={e => updateSettings({ dbCalendarMode: e.target.checked })} />
                <span style={{ fontSize: '0.85rem', opacity: 0.8 }}>Calendar-Exact Mode</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div className="flex flex-between" style={{ fontSize: '0.8rem', marginBottom: '0.2rem', alignItems: 'flex-start' }}>
            <span className="text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em', lineHeight: '1.2' }}>
              Filtered<br />Income
            </span>
            <span className="text-success" style={{ fontWeight: 600, marginTop: '2px' }}>{formatMoney(timeframeIncome)}</span>
          </div>
          <div className="flex flex-between" style={{ fontSize: '0.8rem', marginBottom: '0.2rem', alignItems: 'flex-start' }}>
            <span className="text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em', lineHeight: '1.2' }}>
              Starting<br />Amount
            </span>
            <span className={openingBalance < 0 ? 'text-danger' : 'text-primary'} style={{ fontWeight: 600, marginTop: '2px', opacity: 0.9 }}>{formatMoney(openingBalance)}</span>
          </div>
          <div className="flex flex-between" style={{ fontSize: '0.8rem', alignItems: 'flex-start' }}>
            <span className="text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em', lineHeight: '1.2' }}>
              Influx<br />Cash
            </span>
            <span className="text-success" style={{ fontWeight: 600, marginTop: '2px' }}>{formatMoney(timeframeInflux)}</span>
          </div>
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div className="flex flex-between" style={{ fontSize: '0.8rem', marginBottom: '0.2rem', alignItems: 'flex-start' }}>
            <span className="text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em', lineHeight: '1.2' }}>
              {isExactMode ? <>Recurring<br />Payments</> : <>Recurring<br />Estimate</>}
            </span>
            <span className="text-danger" style={{ fontWeight: 600, marginTop: '2px' }}>-{formatMoney(timeframeSubs)}</span>
          </div>
          <div className="flex flex-between" style={{ fontSize: '0.8rem', alignItems: 'flex-start' }}>
            <span className="text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em', lineHeight: '1.2' }}>
              One-Time<br />Purchases
            </span>
            <span className="text-danger" style={{ fontWeight: 600, marginTop: '2px' }}>-{formatMoney(activeFlatExpenses)}</span>
          </div>
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div className="flex flex-between" style={{ fontSize: '0.8rem', marginBottom: '0.5rem', alignItems: 'flex-start' }}>
            <span className="text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em', lineHeight: '1.2' }}>
              Net Balance<br />
              <span style={{ textTransform: 'none', letterSpacing: 'normal', fontSize: '0.7rem', opacity: 0.7 }}>(w/ Starting)</span>
            </span>
            <span style={{ fontWeight: 'bold', fontSize: '1.1rem', marginTop: '2px', color: (timeframeIncome + openingBalance + timeframeInflux - timeframeSubs - activeFlatExpenses) >= 0 ? 'var(--success-color)' : 'var(--danger-color)' }}>
              {formatMoney(timeframeIncome + openingBalance + timeframeInflux - timeframeSubs - activeFlatExpenses)}
            </span>
          </div>
          <div className="flex flex-between" style={{ fontSize: '0.8rem', alignItems: 'flex-start' }}>
            <span className="text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em', lineHeight: '1.2' }}>
              Disposable<br />
              <span style={{ textTransform: 'none', letterSpacing: 'normal', fontSize: '0.7rem', opacity: 0.7 }}>(Period Only)</span>
            </span>
            <span style={{ fontWeight: 600, fontSize: '0.95rem', marginTop: '2px', color: (timeframeIncome + timeframeInflux - timeframeSubs - activeFlatExpenses) >= 0 ? 'var(--success-color)' : 'var(--danger-color)' }}>
              {formatMoney(timeframeIncome + timeframeInflux - timeframeSubs - activeFlatExpenses)}
            </span>
          </div>
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', justifyContent: 'center' }}>
          <button className={`btn-ghost ${chartView === 'pie' ? 'active' : ''}`} onClick={() => updateSettings({ dbChartView: 'pie' })} style={{ background: chartView === 'pie' ? 'var(--panel-bg)' : 'transparent', border: chartView === 'pie' ? '1px solid var(--panel-border)' : '1px solid transparent' }}>
            Pie Chart
          </button>
          <button className={`btn-ghost ${chartView === 'flow' ? 'active' : ''}`} onClick={() => updateSettings({ dbChartView: 'flow' })} style={{ background: chartView === 'flow' ? 'var(--panel-bg)' : 'transparent', border: chartView === 'flow' ? '1px solid var(--panel-border)' : '1px solid transparent' }}>
            Flow Chart
          </button>
        </div>
      </div>

      <div className="glass-panel" style={{ height: '450px', display: 'flex', gap: '2rem', padding: '1.5rem' }}>
        {/* Command Sidebar */}
        <div style={{ width: '220px', flexShrink: 0, borderRight: '1px solid var(--panel-border)', paddingRight: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Filters Section */}
          <div>
            <h4 className="text-muted" style={{ fontSize: '0.75rem', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '1rem' }}>Participant Filter:</h4>
            <div className="grid gap-2">
              {data.participants.map(p => (
                <label key={p.id} className="flex gap-2" style={{ cursor: 'pointer', padding: '0.4rem', borderRadius: '4px', background: selectedPayerIds.has(p.id) ? 'rgba(59, 130, 246, 0.1)' : 'transparent', transition: 'all 0.2s' }}>
                  <input type="checkbox" style={{ width: 'auto', margin: 0 }} checked={selectedPayerIds.has(p.id)} onChange={() => togglePayer(p.id)} />
                  <span style={{ fontSize: '0.95rem', color: selectedPayerIds.has(p.id) ? 'var(--text-primary)' : 'var(--text-muted)' }}>{p.name}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Visualizer Area */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <h3 style={{ marginBottom: '1rem' }}>{chartView === 'pie' ? 'Expense Breakdown' : 'Cash Flow Timeline'} ({getWindowLabel()})</h3>

          <div style={{ display: 'flex', flex: 1, minHeight: 0, gap: '1rem' }}>
            <div style={{ flex: 1.5, minWidth: 0 }}>
              {chartView === 'pie' && breakdownData.length > 0 && (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart margin={{ top: 20, right: 100, bottom: 20, left: 100 }}>
                    <Pie
                      data={breakdownData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                      label={stableLabelRenderer}
                      isAnimationActive={false}
                    >
                      {breakdownData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={getCategoryColor(entry.name)} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              )}
              {chartView === 'pie' && breakdownData.length === 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', flexDirection: 'column', gap: '1rem' }}>
                  <p className="text-muted">No expenses found for the selected payers in {getWindowLabel()}</p>
                </div>
              )}

              {chartView === 'flow' && flowTimelineData.length > 0 && (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={flowTimelineData} margin={{ top: 20, right: 30, left: 10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent-color)" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="var(--accent-color)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.2)" fontSize={12} tickMargin={10} minTickGap={30} />
                    <YAxis stroke="rgba(255,255,255,0.2)" fontSize={12} tickFormatter={(val) => `$${val}`} />
                    <Tooltip content={<CustomFlowTooltip />} />
                    <Area type="monotone" dataKey="balance" stroke="var(--accent-color)" strokeWidth={3} fillOpacity={1} fill="url(#colorBalance)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
              {chartView === 'flow' && flowTimelineData.length === 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', flexDirection: 'column', gap: '1rem' }}>
                  <p className="text-muted">No timeframe data available</p>
                </div>
              )}
            </div>

            {/* Side List for Precision */}
            <div style={{ flex: 1, overflowY: 'auto', paddingRight: '0.5rem', borderLeft: '1px solid var(--panel-border)', paddingLeft: '1rem', display: 'flex', flexDirection: 'column' }}>
              <h4 className="text-muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', marginBottom: '1.5rem' }}>Full Breakdown</h4>
              <div className="grid gap-2">
                {breakdownData.sort((a, b) => b.value - a.value).map((cat, i) => {
                  const isExpanded = expandedCategories.has(cat.name);
                  return (
                    <div key={i} className="grid">
                      <div
                        className="flex flex-between"
                        style={{
                          fontSize: '0.85rem',
                          cursor: 'pointer',
                          padding: '2px 4px',
                          borderRadius: '4px',
                          background: isExpanded ? 'rgba(255,255,255,0.03)' : 'transparent',
                          transition: 'all 0.2s'
                        }}
                        onClick={() => toggleCategory(cat.name)}
                      >
                        <div className="flex gap-2">
                          <div style={{ width: '10px', height: '10px', borderRadius: '2px', background: getCategoryColor(cat.name), marginTop: '4px' }}></div>
                          <span style={{ fontWeight: isExpanded ? 600 : 400 }}>{cat.name}</span>
                          {isExpanded ? <Minus size={12} className="text-muted" /> : <Plus size={12} className="text-muted" />}
                        </div>
                        <span className="text-muted">-{formatMoney(cat.value)}</span>
                      </div>

                      {isExpanded && (
                        <div className="grid gap-1" style={{ paddingLeft: '1.25rem', marginTop: '0.2rem', marginBottom: '0.4rem', borderLeft: '1px solid rgba(255,255,255,0.05)' }}>
                          {cat.items.map((item, idx) => (
                            <div key={idx} className="flex flex-between" style={{ fontSize: '0.7rem', opacity: 0.7 }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '140px' }}>{item.title}</span>
                              <span>-{formatMoney(item.amount)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Grand Total Row */}
              <div
                className="flex flex-between"
                style={{
                  marginTop: 'auto',
                  padding: '1rem 4px 0.25rem 4px',
                  borderTop: '1px solid var(--panel-border)',
                  fontSize: '0.9rem',
                  fontWeight: 'bold'
                }}
              >
                <span className="text-muted" style={{ textTransform: 'uppercase', fontSize: '0.7rem', letterSpacing: '0.05em' }}>Grand Total</span>
                <span className="text-danger">-{formatMoney(timeframeSubs + activeFlatExpenses)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}



