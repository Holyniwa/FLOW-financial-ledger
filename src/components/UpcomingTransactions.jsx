import React, { useState, useMemo } from 'react';
import { 
  CalendarDays, 
  TrendingUp, 
  CheckCircle2, 
  History,
  Info,
  ChevronRight
} from 'lucide-react';
import { parseLocalDate, formatLocalDate, getNowInTimeZone } from '../utils/date';
import { getHitDates, getCategoryColor } from '../utils/aggregator';

export default function UpcomingTransactions({ data, settings, updateSettings }) {
  const [showMultipleHits, setShowMultipleHits] = useState(false);
  const selectedPayerIds = useMemo(() => new Set(settings.utPayers || []), [settings.utPayers]);

  const togglePayer = (pid) => {
    const next = new Set(selectedPayerIds);
    if (next.has(pid)) {
      if (next.size > 1) next.delete(pid);
    } else {
      next.add(pid);
    }
    updateSettings({ utPayers: Array.from(next) });
  };

  // 1. Setup projection bounds
  const today = useMemo(() => parseLocalDate(getNowInTimeZone(settings.profileTimeZone || 'UTC')), [settings.profileTimeZone]);
  
  const windowEnd = useMemo(() => {
    const end = new Date(today);
    end.setFullYear(end.getFullYear() + 1);
    return end;
  }, [today]);

  // 2. Aggregate Projected hits
  const projectedItems = useMemo(() => {
    const items = [];
    const bounds = { start: today, end: windowEnd };

    (data.transactions || []).forEach(t => {
      // Shared Data access
      if (!selectedPayerIds.has(t.paidByParticipantId)) return;

      const cost = t.isBucket && t.bucketItems 
        ? t.bucketItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0)
        : parseFloat(t.amount) || 0;

      if (t.isSubscription) {
         const freqValue = parseInt(t.subFreqValue) || 1;
         const freqUnit = t.subFreqUnit || 'months';
         const isStrict = t.subFreqUnit === 'bi-weekly' && t.subFreqStrict;

         const dates = getHitDates(parseLocalDate(t.date), freqValue, freqUnit, bounds, isStrict);
         
         if (dates.length > 0) {
            if (showMultipleHits) {
               dates.forEach(d => {
                  items.push({ ...t, projectedDate: d, amount: cost });
               });
            } else {
               // Goal: Nearest hit ONLY
               items.push({ ...t, projectedDate: dates[0], amount: cost });
            }
         }
      } else {
         // One-time or Influx
         const tDate = parseLocalDate(t.date);
         if (tDate >= today && tDate <= windowEnd) {
            items.push({ ...t, projectedDate: tDate, amount: cost });
         }
      }
    });

    // Sort strictly by projected date
    return items.sort((a, b) => a.projectedDate - b.projectedDate);
  }, [data.transactions, today, windowEnd, showMultipleHits, selectedPayerIds]);

  const formatMoney = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const getDaysRemainingLabel = (targetDate) => {
    const diffTime = targetDate - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays < 30) return `In ${diffDays} days`;
    
    const diffMonths = Math.floor(diffDays / 30);
    if (diffMonths === 1) return 'In 1 month';
    return `In ${diffMonths} months`;
  };

  return (
    <div className="upcoming-roadmap animate-in">
      <div className="flex flex-between" style={{ alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <div className="flex gap-4">
             <h2 className="flex gap-2"><CalendarDays className="text-accent" /> Upcoming Transactions</h2>
             <span className="text-muted" style={{ fontSize: '0.9rem', opacity: 0.6, background: 'var(--panel-bg)', padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--panel-border)' }}>12-Month Roadmap</span>
          </div>
          <p className="text-muted" style={{ marginTop: '0.4rem' }}>A projection of scheduled changes based on your current configuration.</p>
        </div>

        <div className="flex gap-4" style={{ alignItems: 'center' }}>
          <div className="flex gap-2" style={{ alignItems: 'center', background: 'var(--panel-bg)', padding: '0.4rem 0.8rem', borderRadius: '8px', border: '1px solid var(--panel-border)' }}>
            <span className="text-muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', fontWeight: 'bold', letterSpacing: '0.05em' }}>Participant Filter:</span>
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

          <div className="glass-panel flex gap-4" style={{ padding: '0.75rem 1.25rem', border: '1px solid var(--panel-border)' }}>
            <label className="flex gap-3" style={{ cursor: 'pointer', userSelect: 'none' }}>
              <input 
                type="checkbox" 
                checked={showMultipleHits} 
                onChange={e => setShowMultipleHits(e.target.checked)} 
                style={{ width: 'auto' }}
              />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                 <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Show Multiple Hits</span>
                 <span className="text-muted" style={{ fontSize: '0.75rem' }}>Explode recurring subscriptions</span>
              </div>
            </label>
          </div>
        </div>
      </div>

      <div className="glass-panel grid gap-4" style={{ padding: '1.5rem', minHeight: '400px' }}>
        {projectedItems.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem', padding: '4rem 0' }}>
            <CheckCircle2 size={48} className="text-muted" style={{ opacity: 0.3 }} />
            <p className="text-muted">No upcoming transactions found in the next 12 months.</p>
          </div>
        ) : (
          projectedItems.map((item, idx) => {
            const daysLabel = getDaysRemainingLabel(item.projectedDate);
            const isToday = daysLabel === 'Today';
            
            return (
              <div 
                key={`${item.id}-${idx}`} 
                className="roadmap-item flex flex-between"
                style={{ 
                  background: 'rgba(255,255,255,0.02)', 
                  border: '1px solid var(--panel-border)', 
                  borderRadius: '12px', 
                  padding: '1.25rem',
                  transition: 'transform 0.2s, background 0.2s',
                  position: 'relative',
                  overflow: 'hidden'
                }}
              >
                {/* Visual Accent for Today */}
                {isToday && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px', background: 'var(--accent-color)' }}></div>}

                <div className="flex gap-4">
                   <div style={{ 
                     width: '48px', 
                     height: '48px', 
                     borderRadius: '10px', 
                     background: item.type === 'influx' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                     display: 'flex',
                     alignItems: 'center',
                     justifyContent: 'center',
                     color: item.type === 'influx' ? 'var(--success-color)' : 'var(--accent-color)'
                   }}>
                     {item.type === 'influx' ? <TrendingUp size={22} /> : (item.isSubscription ? <History size={22} /> : <ChevronRight size={22} />)}
                   </div>

                   <div>
                     <h3 style={{ margin: 0, fontSize: '1.1rem' }}>
                       {item.title}
                       <span className="text-muted" style={{fontSize: '0.75rem', marginLeft: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                         <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: item.type === 'influx' ? 'var(--success-color)' : getCategoryColor(item.category) }}></span>
                         {item.type === 'influx' ? 'Inbound' : item.category}
                       </span>
                     </h3>
                     <p className="text-muted" style={{ fontSize: '0.85rem', marginTop: '0.2rem' }}>
                       {item.type === 'influx' ? 'Received by' : 'Paid by'}: <strong style={{color: 'var(--text-primary)'}}>{data.participants.find(p => p.id === item.paidByParticipantId)?.name || 'Owner'}</strong>
                       <span style={{ margin: '0 0.5rem', opacity: 0.3 }}>•</span>
                       {formatLocalDate(item.projectedDate)}
                     </p>
                   </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                   <h3 style={{ margin: 0, color: item.type === 'influx' ? 'var(--success-color)' : 'var(--danger-color)', fontSize: '1.25rem' }}>
                     {item.type === 'influx' ? '+' : '-'}{formatMoney(item.amount)}
                   </h3>
                   <span style={{ 
                     fontSize: '0.8rem', 
                     fontWeight: 'bold', 
                     color: isToday ? 'var(--accent-color)' : 'var(--text-muted)',
                     background: isToday ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                     padding: isToday ? '2px 8px' : '0',
                     borderRadius: '4px'
                   }}>
                     {daysLabel}
                   </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex gap-2" style={{ marginTop: '1.5rem', opacity: 0.6, fontSize: '0.8rem', justifyContent: 'center' }}>
        <Info size={14} />
        <span>Projections assume no changes to existing subscriptions within the next 12 months.</span>
      </div>
    </div>
  );
}
