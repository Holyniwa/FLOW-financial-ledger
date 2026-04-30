import React from 'react';
import { Sparkles, CheckCircle2, Calendar, Gauge } from 'lucide-react';

export default function PatchNotes() {
  const versions = [
    {
      date: "April 30, 2026",
      version: "v0.3.3",
      status: "Latest",
      changes: [
        {
          title: "Bucket Item Deletion Fix",
          description: "Resolved an issue preventing the deletion of individual items within an itemized receipt.",
          bullets: [
            "Added a dedicated delete button (trash icon) to each bucket item in the 'Edit Expense' modal.",
            "Items can now be completely removed from a transaction rather than just zeroing out their cost."
          ]
        }
      ]
    },
    {
      date: "April 27, 2026",
      version: "v0.3.2",
      status: null,
      changes: [
        {
          title: "Financial Dashboard Refinements",
          description: "Enhanced the visual clarity and accuracy of the financial summary metrics.",
          bullets: [
            "Integrated 'Influx Cash' aggregation into the Dashboard summary cards for accurate cash tracking",
            "Fixed 'Disposable Income' logic to correctly factor in both starting amounts and one-off influxes",
            "New Dual-Metric View: Split the result into 'Net Balance (w/ Starting)' and 'Disposable Income (Period Only)'",
            "Visual Precision: Added negative sign prefixes to all expense values (Dashboard, Pie Chart tooltips, and Breakdown list)",
            "UI Symmetry: Unified the formatting of summary cards for a consistent, professional aesthetic",
            "Added 'System Local' as the default/top option for Home Timezone for seamless multi-device sync"
          ]
        }
      ]
    },
    {
      date: "April 26, 2026",
      version: "v0.3.1",
      status: null,
      changes: [
        {
          title: "Massive Backend Migration",
          description: "Transitioned from browser-locked LocalStorage to a permanent File-Based Backend (data.json).",
          bullets: [
            "Data is now stored on your hard drive, making it port-independent and cache-proof",
            "Automatic Migration: System sweeps old browser memory on first boot and ports it to the file backend",
            "Integrated Vite Middleware allows the 'Backend Brain' to run without extra terminal windows",
            "Async Database Loading with a new 'Initializing' splash screen to prevent state race-conditions"
          ]
        },
        {
          title: "Vibe Sync & UI Polish",
          description: "Visual parity updates between FLOW and Food Tracker.",
          bullets: [
            "Enhanced 'Cosmic Dark' background with a deep-space radial gradient",
            "Fixed null-reference crashes during high-speed app switching"
          ]
        }
      ]
    },
    {
      date: "April 21, 2026",
      version: "v0.3.0",
      status: null,
      changes: [
        {
          title: "FLOW Rebranding & Identity",
          description: "Full system rebrand from 'Group Expense Splitter' to 'FLOW: Financial Ledger Of your Wallet'.",
          bullets: [
            "Updated application title and platform identifiers to reflect the new FLOW identity",
            "Relocated 'Profiles' to the far right of the navigation for a cleaner administrative separation",
            "Moved 'Patch Notes' to the header area to keep system updates distinct from financial tabs"
          ]
        },
        {
          title: "Upcoming Transactions Roadmap",
          description: "A standalone 12-month financial projection engine focused on isolated peeking.",
          bullets: [
            "New 'Upcoming Transactions' primary tab with a dedicated 12-month roadmap view",
            "Integrated 'Multiple Hits' toggle to expand recurring payments without affecting other views",
            "Smart 'Days Remaining' markers (Today, Tomorrow, In X days) for better urgency tracking",
            "Strictly isolated rendering engine ensures Roadmap settings never leak into the Ledger",
            "Roadmap participant filters now correctly sync with Dashboard/Ledger when enabled"
          ]
        },
        {
          title: "Systemic Date Stability & Regional Sync",
          description: "Eliminated timezone-related bugs and added cross-device synchronization.",
          bullets: [
            "Implemented Timezone-Agnostic date parsing to fix the 'off-by-one' day bug",
            "New 'Home Timezone' setting to synchronize 'Today' across shared devices",
            "Added exact Hit Day display (e.g., 'Day 15') to the Recurring Subscriptions list",
            "Added 'Cyclic Sorting' for subscriptions: Group by Unit, then sort by Day/Month",
            "Unified Dashboard and Ledger headers with integrated 'Calendar-Exact Mode' switches",
            "Renamed 'Paid By' filters to 'Participant Filter' for better influx/expense inclusivity",
            "Increased maximum saved profiles from 10 to 20",
            "Improved dark mode accessibility for all dropdown select menus",
            "Ensure transaction dates always lock to the intended calendar day"
          ]
        },
        {
          title: "Dashboard Overhaul & Expense Breakdown",
          description: "Major visual and functional renovations to the main financial summary.",
          bullets: [
            "New 3-line expense panel separating 'Recurring Payments' from 'One-Time Purchases'",
            "Relocated 'Grand Total' to a dedicated summary row at the bottom of the precision sidebar",
            "Forced 2-line label wrapping for labels to maintain visual stability during amount changes",
            "Fixed 'Calendar-Exact' data sync issue where Dashboard could get out of step with Ledger settings"
          ]
        },
        {
          title: "Ledger Organization & Sorting",
          description: "Improved navigation and data control within the transaction list.",
          bullets: [
            "Added Ascending/Descending sort direction toggle beside the sort criteria",
            "Relocated '+ Add Transaction' button to the list header for faster access",
            "Simplified header layout by removing redundant expense bubbles"
          ]
        },
        {
          title: "Participant Influx Timing",
          description: "Added foundations for future cash-flow timeline visualizations.",
          bullets: [
            "New 'Influx Timing' optional fields in the participant editor",
            "Frequency-specific inputs: Weekly (Days), Monthly (1-31), Bi-Weekly/Yearly (Date Picker)",
            "Visual payout schedules displayed on participant cards in the active list"
          ]
        },
        {
          title: "Terminology Standardization",
          description: "Refined naming conventions to be more intuitive for new users.",
          bullets: [
            "Renamed 'Bills Hit' to 'Recurring Payments'",
            "Renamed 'Pro-rated Subs' to 'Recurring Estimate'"
          ]
        }
      ]
    },
    {
      date: "April 19, 2026",
      version: "v0.2.1",
      changes: [
        {
          title: "Influx Cash (One-Time Inbound Money)",
          description: "New 3rd tab in the Ledger for tracking non-recurring income like gifts, repayments, or bonuses.",
          bullets: [
            "Simplified modal with 'Received By' participant selection and green +$ amount styling",
            "Quick-select participant suggestion buttons for fast entry",
            "Ledger list now shows -$ red for expenses and +$ green for influx cash",
            "Dates displayed alongside entries for one-time payments and influx (matching subscription recur info)"
          ]
        },
        {
          title: "Participant Influx Nesting",
          description: "Influx cash entries are now visually nested under the participant who received them.",
          bullets: [
            "3-tier collapsible hierarchy: Master → Year → Month",
            "Each level shows total count and green +$ subtotal",
            "Most recent entries appear first, sorted by date descending"
          ]
        },
        {
          title: "Flow Chart Integration",
          description: "Influx cash entries are now plotted as positive income spikes on the Cash Flow Timeline.",
          bullets: [
            "Influx events appear in chart tooltips as 'Title (Influx) +$amount' in green",
            "Chart view selection (Pie/Flow) now persists when switching between app tabs"
          ]
        },
        {
          title: "Timezone-Safe Date Storage",
          description: "Resolved a systemic timezone drift issue that caused dates to shift by 1 day in certain timezones.",
          bullets: [
            "Dates now stored as plain YYYY-MM-DD strings (timezone-agnostic)",
            "All flow chart date-keying converted to local-time helpers, eliminating UTC drift",
            "Profiles can now be shared across timezones without date inconsistencies"
          ]
        },
        {
          title: "Cash Flow Mountain Chart",
          description: "Added a time-based area chart to visualize the running balance over your selected timeframe.",
          bullets: [
            "New toggle on Dashboard to switch between Pie Chart and Flow Chart",
            "Day-by-day cashflow aggregation accurately modeling exact incoming and outgoing money",
            "Diagnostic tooltips showing per-day transaction breakdowns with color-coded balance"
          ]
        }
      ]
    },
    {
      date: "April 18, 2026",
      version: "v0.2.0",
      changes: [
        {
          title: "Date Calibration Fix",
          description: "Resolved a systemic issue where dates (like Feb 1st) were shifting to the previous day in local time.",
          bullets: [
            "Standardized local-date parsing in Ledger and Participant views",
            "Corrected UTC-vs-Local mismatch in timeframe calculations"
          ]
        },
        {
          title: "Strictly Twice-a-Month Income",
          description: "Added a precision modifier for Bi-Weekly income to support fixed semi-monthly cycles.",
          bullets: [
            "New 'Strictly twice a month' toggle in Participant editor",
            "Adjustments ensure exactly 2x paycheck per month (24 checks/yr)"
          ]
        },
        {
          title: "Date Utility Architecture",
          description: "Centralized all date logic into a dedicated utility layer.",
          bullets: [
            "New shared 'date.js' utility file",
            "Consistent formatting and parsing across the entire application"
          ]
        }
      ]
    },
    {
      date: "April 17, 2026",
      version: "v0.1.0",
      changes: [
        {
          title: "Initial Program Launch",
          description: "Major release including the core infrastructure for expense tracking and group splitting.",
          bullets: [
            "Advanced Ledger with Itemized 'Bucket' Receipts",
            "Real-time Dashboard with exact subscription tracking",
            "Multi-profile support with Import/Export share codes",
            "Smart 'Settle Up' algorithm for minimum debt transitions",
            "Dual-theme system (Cosmic Dark & Pitch Black)"
          ]
        }
      ]
    }
  ];

  return (
    <div className="grid gap-6" style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div className="flex gap-4" style={{ alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ background: 'var(--accent-color)', padding: '0.75rem', borderRadius: '12px' }}>
          <Sparkles size={28} style={{ color: 'white' }} />
        </div>
        <div>
          <h2 style={{ margin: 0 }}>System Patch Notes</h2>
          <p className="text-muted" style={{ margin: 0 }}>Project Improvement Log</p>
        </div>
      </div>

      {versions.map((ver, vIdx) => (
        <div key={vIdx} className="glass-panel" style={{ padding: '0', overflow: 'hidden', border: '1px solid var(--panel-border)' }}>
          <div style={{ background: 'rgba(59, 130, 246, 0.1)', padding: '1rem 1.5rem', borderBottom: '1px solid var(--panel-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="flex gap-2" style={{ alignItems: 'baseline' }}>
              <h3 style={{ margin: 0, color: 'var(--accent-color)' }}>{ver.date}</h3>
              <span className="text-muted" style={{ fontSize: '0.8rem', opacity: 0.8 }}>({ver.version})</span>
            </div>
            {ver.status && <span style={{ fontSize: '0.75rem', background: 'var(--accent-color)', color: 'white', padding: '0.2rem 0.6rem', borderRadius: '4px', fontWeight: 'bold' }}>{ver.status}</span>}
          </div>
          
          <div style={{ padding: '1.5rem' }} className="grid gap-6">
            {ver.changes.map((change, cIdx) => (
              <div key={cIdx} className="grid gap-2">
                <div className="flex gap-2" style={{ alignItems: 'center' }}>
                  <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent-color)' }}></div>
                  <h4 style={{ margin: 0 }}>{change.title}</h4>
                </div>
                <p className="text-muted" style={{ fontSize: '0.9rem', margin: '0 0 0.5rem 1rem' }}>{change.description}</p>
                <ul style={{ margin: '0 0 0 2rem', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {change.bullets.map((bullet, bIdx) => (
                    <li key={bIdx} className="text-muted" style={{ fontSize: '0.85rem', listStyle: 'none', display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                      <CheckCircle2 size={14} style={{ color: 'var(--success-color)', marginTop: '2px', flexShrink: 0 }} />
                      {bullet}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ))}

      <div style={{ textAlign: 'center', opacity: 0.5, marginTop: '2rem' }}>
        <p style={{ fontSize: '0.8rem' }}>End of Log</p>
      </div>
    </div>
  );
}
