import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { calculateSettleUp } from '../utils/aggregator';
import { formatMoney } from '../utils/currency';

export default function SettleUp({ data }) {
  // Memoize the settlement algorithm so it only re-runs when data changes
  const settleTransactions = useMemo(() => {
    return calculateSettleUp(data.participants, data.transactions);
  }, [data.participants, data.transactions]);

  return (
    <div className="grid">
      <div className="glass-panel" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
        <h1 style={{ marginBottom: '1rem', fontSize: '2rem' }}>Settle Up</h1>
        <p className="text-muted" style={{ maxWidth: '600px', margin: '0 auto', marginBottom: '2rem' }}>
          This calculates the absolute most efficient way for everyone to pay each other back. By comparing everyone's debts and credits globally, we minimize the total number of transactions needed.
        </p>

        {settleTransactions.length === 0 ? (
          <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid var(--success-color)', padding: '2rem', borderRadius: '12px', display: 'inline-block' }}>
            <h2 className="text-success">All Settled Up! 🎉</h2>
            <p style={{ marginTop: '0.5rem' }}>Nobody owes anyone anything. The math is perfectly balanced.</p>
          </div>
        ) : (
          <div className="grid gap-4" style={{ maxWidth: '700px', margin: '0 auto' }}>
            {settleTransactions.map((st, idx) => {
              const fromParticipant = data.participants.find(p => p.id === st.from);
              const toParticipant = data.participants.find(p => p.id === st.to);

              return (
                <div key={idx} className="flex flex-between glass-panel" style={{ background: 'rgba(255,255,255,0.03)', padding: '1.5rem' }}>
                  <div className="flex gap-4 text-muted" style={{ fontSize: '1.2rem', fontWeight: 500 }}>
                    <span style={{ color: 'var(--danger-color)' }}>{fromParticipant?.name || 'Unknown'}</span>
                    <ArrowRight size={24} />
                    <span style={{ color: 'var(--success-color)' }}>{toParticipant?.name || 'Unknown'}</span>
                  </div>
                  <h2 style={{ margin: 0, fontSize: '1.5rem' }}>{formatMoney(st.amount)}</h2>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: '3rem', padding: '1rem', borderTop: '1px solid var(--panel-border)', opacity: 0.6 }}>
          <p style={{ fontSize: '0.85rem', maxWidth: '500px', margin: '0 auto', fontStyle: 'italic' }}>
            <strong>Tip:</strong> These calculations are driven by the <strong>"Who is sharing this cost?"</strong> section of your Ledger. 
            If you pay for someone else, they will show up here as owing you back.
          </p>
        </div>
      </div>
    </div>
  );
}
