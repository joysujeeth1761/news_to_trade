import React, { useState } from 'react';
import { Search, Calendar, RefreshCw } from 'lucide-react';

interface HistoryLog {
  id: number;
  ticker: string;
  recommendation: string;
  confidence: number;
  reasoning_trace: string;
  created_at: string;
}

interface HistoryPanelProps {
  logs: HistoryLog[];
  onSelectLog: (log: HistoryLog) => void;
  onRefresh: () => void;
  isLoading: boolean;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  logs,
  onSelectLog,
  onRefresh,
  isLoading,
}) => {
  const [tickerSearch, setTickerSearch] = useState('');
  const [recFilter, setRecFilter] = useState('ALL');

  const filteredLogs = logs.filter((log) => {
    const matchesTicker = log.ticker.toLowerCase().includes(tickerSearch.toLowerCase().trim());
    
    const recValue = log.recommendation || 'hold';
    const matchesRec = recFilter === 'ALL' || recValue.toUpperCase() === recFilter.toUpperCase();
    
    return matchesTicker && matchesRec;
  });

  const formatDate = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  const getBadgeClass = (rec: string) => {
    switch (rec?.toLowerCase()) {
      case 'buy':
        return 'badge buy';
      case 'sell':
        return 'badge sell';
      case 'hold':
        return 'badge hold';
      default:
        return 'badge review';
    }
  };

  return (
    <div className="card">
      <h3 className="card-title">
        <span>Analysis History Logs</span>
        <button 
          onClick={onRefresh} 
          disabled={isLoading}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
            fontSize: '0.8rem',
            padding: '0.25rem'
          }}
          className={isLoading ? 'loading-dots' : ''}
        >
          <RefreshCw size={14} className={isLoading ? 'spin-anim' : ''} />
          Refresh
        </button>
      </h3>

      {/* Filters bar */}
      <div className="history-filters">
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flexGrow: 1 }}>
          <input
            type="text"
            placeholder="Search Ticker..."
            value={tickerSearch}
            onChange={(e) => setTickerSearch(e.target.value)}
            style={{ width: '100%', paddingLeft: '2rem' }}
          />
          <Search size={14} style={{ position: 'absolute', left: '0.75rem', color: 'var(--text-muted)' }} />
        </div>

        <select 
          value={recFilter} 
          onChange={(e) => setRecFilter(e.target.value)}
          style={{ width: '150px' }}
        >
          <option value="ALL">All Actions</option>
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
          <option value="HOLD">HOLD</option>
        </select>
      </div>

      {/* Table grid */}
      <div className="history-table-container">
        {filteredLogs.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
            No past analyses found matching filters.
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Ticker</th>
                <th>Recommendation</th>
                <th>Confidence</th>
                <th>Date Analyzed</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((log) => {
                const rec = log.recommendation || 'hold';
                const confidence = log.confidence || 0;
                
                return (
                  <tr 
                    key={log.id} 
                    className="history-row" 
                    onClick={() => onSelectLog(log)}
                  >
                    <td className="history-ticker">{log.ticker}</td>
                    <td>
                      <span className={getBadgeClass(rec)}>{rec.toUpperCase()}</span>
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {Math.round(confidence * 100)}%
                    </td>
                    <td style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderBottom: 'none' }}>
                      <Calendar size={12} className="text-muted" />
                      {formatDate(log.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
