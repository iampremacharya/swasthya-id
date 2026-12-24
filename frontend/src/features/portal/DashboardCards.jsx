import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

export function MetricCards({ items }) {
  return <div className="dashboard-metrics">
    {items.map(({ label, value, icon: Icon, tone = 'brand', detail, onClick }) => {
      const Container = onClick ? 'button' : 'article';
      return <Container key={label} type={onClick ? 'button' : undefined} onClick={onClick} className={`metric-card metric-${tone} ${onClick ? 'metric-action' : ''}`}>
        <span className="flex items-center justify-between gap-2"><span className="metric-icon"><Icon size={19}/></span>{onClick && <ArrowUpRight size={16} className="metric-arrow" aria-hidden="true"/>}</span>
        <span className="metric-value">{value}</span><span className="metric-label">{label}</span>
        {detail && <span className="metric-detail">{detail}</span>}
      </Container>;
    })}
  </div>;
}

export function RecordActivityChart({ records }) {
  const [groupBy, setGroupBy] = useState('date');
  const grouped = new Map();
  for (const record of records) {
    const key = groupBy === 'date' ? record.date : record.type;
    grouped.set(key, (grouped.get(key) || 0) + 1);
  }
  const entries = groupBy === 'date' ? [...grouped.entries()].reverse() : [...grouped.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const maximum = Math.max(1, ...entries.map(([, count]) => count));
  return <section className="surface chart-card">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="eyebrow">Record overview</p><h2 className="section-title mt-1">Record activity</h2></div><span className="chart-legend">Records</span></div>
    <div className="chart-switch" role="group" aria-label="Group records by">
      {[['date', 'By date'], ['category', 'By category']].map(([id, label]) => <button key={id} type="button" aria-pressed={groupBy === id} onClick={() => setGroupBy(id)}>{label}</button>)}
    </div>
    {entries.length ? <div className="activity-chart" role="img" aria-label={'Records by ' + groupBy + ': ' + entries.map(([date, count]) => date + ', ' + count).join('; ')}>
      {entries.map(([date, count]) => <div key={date} className="chart-column"><span className="chart-count">{count}</span><div className="chart-track"><div className="chart-bar" style={{ height: (count / maximum * 100) + '%' }}/></div><span className="chart-date">{date}</span></div>)}
    </div> : <p className="muted-copy mt-6">No records available to summarize.</p>}
    <p className="mt-3 text-xs text-slate-500">Counts of available records by {groupBy === 'date' ? 'recorded date' : 'category'}.</p>
  </section>;
}
