import React, { useState, useEffect } from 'react';
import { Key, Moon, Sun, Play, AlertCircle, RefreshCw, BookOpen, Layers } from 'lucide-react';
import { ApiKeyInput } from './components/ApiKeyInput';
import { GraphVisualization } from './components/GraphVisualization';
import { RecommendationCard } from './components/RecommendationCard';
import { HistoryPanel } from './components/HistoryPanel';

const API_BASE = 'http://localhost:8000';

// Feed data is embedded client-side (no /feed backend endpoint needed)
const FEED_ITEMS: FeedItem[] = [
  {
    id: 'feed_1',
    ticker: 'AAPL',
    title: 'Apple launches Next-Gen AI chips with 40% performance gains',
    source: 'TechCrunch Financials',
    summary: 'Apple Inc. unveiled its custom-built AI silicon today, showcasing substantial power savings and a 40% boost in machine learning compute. Wall Street reacts favorably, though EU regulators are reviewing compliance.',
    content: 'Apple Inc. (AAPL) has officially unveiled its new silicon chip family designed for heavy-duty edge AI workloads. During the keynote, executives demonstrated 40% performance gains in neural processing tasks alongside 30% power reduction. Analysts are calling this a major catalyst for the upcoming product refresh cycle. However, European antitrust authorities are auditing whether the integration of Apple AI libraries restricts competition under the Digital Markets Act (DMA).',
  },
  {
    id: 'feed_2',
    ticker: 'TSLA',
    title: 'Tesla faces supply chain delays and EU regulatory audit',
    source: 'Bloomberg News',
    summary: 'Tesla is experiencing production slowdowns from shipping disruptions and battery shortages. EU regulators are probing recycling practices at Gigafactory Berlin.',
    content: 'Tesla Inc. (TSLA) shares faced pressure as the company acknowledged a production bottleneck. Shipping reroutes in the Red Sea delayed critical components, leading to a 2-week slowdown at Gigafactory Berlin. The EU Environmental Agency launched a formal audit into battery recycling compliance. Experts warn fines could cost up to $300 million.',
  },
  {
    id: 'feed_3',
    ticker: 'NVDA',
    title: 'NVIDIA beats revenue estimates, but export bans spark concerns',
    source: 'Reuters Business',
    summary: 'NVIDIA reported record quarterly revenue driven by cloud AI demand, but expanded US export controls introduce headwinds.',
    content: 'NVIDIA Corp. (NVDA) reported blockbuster Q1 earnings with a 260% year-over-year revenue surge. Data Center revenue crushed forecasts. Yet management addressed the Department of Commerce\'s export restriction updates, which further restrict AI GPU shipments to specific regions — analysts estimate 10-15% of projected international business could be impacted.',
  },
  {
    id: 'feed_4',
    ticker: 'MSFT',
    title: 'Microsoft enters strategic clean energy partnership',
    source: 'Wall Street Journal',
    summary: 'Microsoft signs a multi-gigawatt clean energy contract to power its AI cloud datacenters, hedging against rising utility costs.',
    content: 'Microsoft Corp. (MSFT) signed one of the largest corporate clean energy contracts in history, committing to 12 gigawatts of solar and wind capacity for its AI datacenter network. Investors see this as a strategic hedge against rising utility costs. Environmental compliance officers confirmed alignment with 2030 carbon-negative targets.',
  },
];

interface FeedItem {
  id: string;
  ticker: string;
  title: string;
  source: string;
  summary: string;
  content: string;
}

interface HistoryLog {
  id: number;
  ticker: string;
  recommendation: string;
  confidence: number;
  reasoning_trace: string;
  created_at: string;
}

function App() {
  // Config & Modals
  const [provider, setProvider] = useState<string>('gemini');
  const [showKeyModal, setShowKeyModal] = useState<boolean>(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // Input states
  const [ticker, setTicker] = useState<string>('');
  const [articleText, setArticleText] = useState<string>('');
  const [model, setModel] = useState<string>('');
  const [selectedFeedId, setSelectedFeedId] = useState<string | null>(null);

  // Loaded DB data
  const [feedItems] = useState<FeedItem[]>(FEED_ITEMS);
  const [historyLogs, setHistoryLogs] = useState<HistoryLog[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState<boolean>(false);

  // Streaming & Pipeline States
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [activeNode, setActiveNode] = useState<string | null>(null);
  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [finalRecommendation, setFinalRecommendation] = useState<any | null>(null);

  // Check key statuses
  const [hasOpenaiKey, setHasOpenaiKey] = useState<boolean>(false);
  const [hasAnthropicKey, setHasAnthropicKey] = useState<boolean>(false);
  const [hasGeminiKey, setHasGeminiKey] = useState<boolean>(false);
  const [hasDeepseekKey, setHasDeepseekKey] = useState<boolean>(false);
  const [hasOpenrouterKey, setHasOpenrouterKey] = useState<boolean>(false);

  useEffect(() => {
    // Initial data loads
    loadHistory();
    checkKeyStatus();

    // Event listener for key changes
    window.addEventListener('api_keys_changed', checkKeyStatus);
    return () => window.removeEventListener('api_keys_changed', checkKeyStatus);
  }, []);

  const checkKeyStatus = () => {
    setHasOpenaiKey(!!localStorage.getItem('news_to_trade_openai_key'));
    setHasAnthropicKey(!!localStorage.getItem('news_to_trade_anthropic_key'));
    setHasGeminiKey(!!localStorage.getItem('news_to_trade_gemini_key'));
    setHasDeepseekKey(!!localStorage.getItem('news_to_trade_deepseek_key'));
    setHasOpenrouterKey(!!localStorage.getItem('news_to_trade_openrouter_key'));
  };

  const loadHistory = async () => {
    setIsHistoryLoading(true);
    try {
      const res = await fetch(`${API_BASE}/history`);
      if (res.ok) {
        const data = await res.json();
        // Backend returns { results: [...] }
        setHistoryLogs(data.results || []);
      }
    } catch (e) {
      console.error('Failed to load analysis history:', e);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('color-scheme', nextTheme);
  };

  const selectFeedArticle = (item: FeedItem) => {
    setSelectedFeedId(item.id);
    setTicker(item.ticker);
    setArticleText(item.content);
  };

  const handleSelectHistoryLog = (log: HistoryLog) => {
    // Load log details straight into the UI results panel
    setTicker(log.ticker);
    setArticleText('');
    setFinalRecommendation({
      recommendation: log.recommendation,
      confidence: log.confidence,
      reasoning_trace: log.reasoning_trace,
    });
    // Mark graph nodes as completed since it's historical
    setActiveNode(null);
    setCompletedNodes(['ingest_retrieve', 'sentiment', 'risk', 'market_context', 'decision']);
    setSelectedFeedId(null);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticker.trim() || !articleText.trim()) return;

    setIsAnalyzing(true);
    setErrorMsg(null);
    setFinalRecommendation(null);
    setActiveNode('ingest_retrieve');
    setCompletedNodes([]);

    // Get user-supplied API key for the selected provider
    const apiKey = provider === 'gemini'
      ? (localStorage.getItem('news_to_trade_gemini_key') || '')
      : provider === 'openai'
      ? (localStorage.getItem('news_to_trade_openai_key') || '')
      : provider === 'anthropic'
      ? (localStorage.getItem('news_to_trade_anthropic_key') || '')
      : provider === 'deepseek'
      ? (localStorage.getItem('news_to_trade_deepseek_key') || '')
      : (localStorage.getItem('news_to_trade_openrouter_key') || '');

    try {
      const response = await fetch(`${API_BASE}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          article_text: articleText,
          ticker: ticker.trim().toUpperCase(),
          provider: provider,
          api_key: apiKey || undefined,
          model: model.trim() || undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(`Backend server error: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) {
        throw new Error('Failed to open streaming reader from connection.');
      }

      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        
        // Save the last partial line back to the buffer
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          // New format: plain "data: {json}" lines, terminated by "data: [DONE]"
          if (trimmed.startsWith('data:')) {
            const dataStr = trimmed.substring(5).trim();

            if (dataStr === '[DONE]') {
              setActiveNode(null);
              setIsAnalyzing(false);
              loadHistory();
              break;
            }

            try {
              const parsed = JSON.parse(dataStr);
              
              // LangGraph stream format: { node_name: { state_update } }
              for (const [nodeName, stateUpdate] of Object.entries(parsed)) {
                setActiveNode(nodeName);
                setCompletedNodes((prev) => {
                  if (!prev.includes(nodeName)) {
                    return [...prev, nodeName];
                  }
                  return prev;
                });

                const update = stateUpdate as any;
                if (update.final_recommendation) {
                  setFinalRecommendation(update.final_recommendation);
                }
              }
            } catch (err) {
              console.error('Failed to parse SSE data:', err, dataStr);
            }
          }
        }
      }

      // If we exited the read loop without [DONE] (connection closed)
      setIsAnalyzing(false);
      setActiveNode(null);
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e.message || 'Network request failed. Ensure backend is running.');
      setIsAnalyzing(false);
      setActiveNode(null);
    }
  };

  const getProgressPercentage = () => {
    const total = 5;
    let completed = completedNodes.length;
    // Don't count clarify if not run, or count it towards total if run
    return Math.min(Math.round((completed / total) * 100), 100);
  };

  return (
    <div className="app-container">
      {/* Header bar */}
      <header>
        <div className="logo-section">
          <h1>📈 News-to-Trade</h1>
          <p>Multi-Agent Financial Intelligence Orchestrator</p>
        </div>

        <div className="header-controls">
          {/* Key status indicators */}
          <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.8rem' }}>
            <span 
              className={`badge ${hasGeminiKey ? 'buy' : 'review'}`} 
              style={{ cursor: 'pointer', padding: '0.25rem 0.5rem' }}
              onClick={() => setShowKeyModal(true)}
            >
              Gemini: {hasGeminiKey ? 'LOADED' : 'LOCAL MOCK'}
            </span>
            <span 
              className={`badge ${hasDeepseekKey ? 'buy' : 'review'}`} 
              style={{ cursor: 'pointer', padding: '0.25rem 0.5rem' }}
              onClick={() => setShowKeyModal(true)}
            >
              DeepSeek: {hasDeepseekKey ? 'LOADED' : 'LOCAL MOCK'}
            </span>
            <span 
              className={`badge ${hasOpenrouterKey ? 'buy' : 'review'}`} 
              style={{ cursor: 'pointer', padding: '0.25rem 0.5rem' }}
              onClick={() => setShowKeyModal(true)}
            >
              OpenRouter: {hasOpenrouterKey ? 'LOADED' : 'LOCAL MOCK'}
            </span>
            <span 
              className={`badge ${hasOpenaiKey ? 'buy' : 'review'}`} 
              style={{ cursor: 'pointer', padding: '0.25rem 0.5rem' }}
              onClick={() => setShowKeyModal(true)}
            >
              OpenAI: {hasOpenaiKey ? 'LOADED' : 'LOCAL MOCK'}
            </span>
            <span 
              className={`badge ${hasAnthropicKey ? 'buy' : 'review'}`} 
              style={{ cursor: 'pointer', padding: '0.25rem 0.5rem' }}
              onClick={() => setShowKeyModal(true)}
            >
              Anthropic: {hasAnthropicKey ? 'LOADED' : 'LOCAL MOCK'}
            </span>
          </div>

          <button 
            className="btn" 
            style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }} 
            onClick={() => setShowKeyModal(true)}
          >
            <Key size={14} /> Configure Keys
          </button>

          <button className="theme-toggle-btn" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      {/* Main dashboard widgets */}
      <div className="dashboard-grid">
        
        {/* Column 1: News feed and inputs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Feed Card */}
          <div className="card">
            <h3 className="card-title">
              <span>
                <BookOpen size={18} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} /> Live Financial News Feed
              </span>
            </h3>
            
            <div className="feed-items">
              {feedItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  No articles available in feed.
                </div>
              ) : (
                feedItems.map((item) => (
                  <div 
                    key={item.id}
                    className={`feed-item ${selectedFeedId === item.id ? 'active' : ''}`}
                    style={{ 
                      borderColor: selectedFeedId === item.id ? 'var(--color-primary)' : 'var(--border-color)',
                      boxShadow: selectedFeedId === item.id ? '0 0 10px var(--color-primary-glow)' : 'none'
                    }}
                    onClick={() => selectFeedArticle(item)}
                  >
                    <div className="feed-meta">
                      <span className="feed-ticker">{item.ticker}</span>
                      <span className="feed-source">{item.source}</span>
                    </div>
                    <div className="feed-title">{item.title}</div>
                    <div className="feed-summary">{item.summary}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Analysis Form Card */}
          <div className="card">
            <h3 className="card-title">
              <span>
                <Layers size={18} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} /> News Ingestion Input
              </span>
            </h3>
            
            <form onSubmit={handleAnalyze}>
              <div className="form-group form-row">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label htmlFor="ticker-input">Ticker Symbol</label>
                  <input
                    id="ticker-input"
                    type="text"
                    placeholder="e.g. AAPL"
                    value={ticker}
                    onChange={(e) => setTicker(e.target.value)}
                    required
                    style={{ textTransform: 'uppercase' }}
                    disabled={isAnalyzing}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label htmlFor="provider-select">LLM Engine</label>
                  <select
                    id="provider-select"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    disabled={isAnalyzing}
                  >
                    <option value="gemini">Google Gemini (Free)</option>
                    <option value="deepseek">DeepSeek (Low cost)</option>
                    <option value="openrouter">OpenRouter (Free models)</option>
                    <option value="openai">OpenAI (gpt-4o-mini)</option>
                    <option value="anthropic">Anthropic (claude-3-5-haiku)</option>
                  </select>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label htmlFor="model-input">Custom Model Name (Optional)</label>
                  <input
                    id="model-input"
                    type="text"
                    placeholder="e.g. meta-llama/llama-3.2-3b-instruct:free"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    disabled={isAnalyzing}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="article-text-area">Financial Article Body</label>
                <textarea
                  id="article-text-area"
                  placeholder="Paste financial news article content here..."
                  value={articleText}
                  onChange={(e) => setArticleText(e.target.value)}
                  rows={8}
                  required
                  disabled={isAnalyzing}
                />
              </div>

              {errorMsg && (
                <div 
                  style={{ 
                    background: 'var(--color-sell-bg)', 
                    border: '1px solid var(--color-sell)', 
                    color: 'var(--text-primary)',
                    padding: '0.75rem',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                  }}
                >
                  <AlertCircle size={16} style={{ color: 'var(--color-sell)', flexShrink: 0 }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button 
                type="submit" 
                className="btn" 
                style={{ width: '100%' }}
                disabled={isAnalyzing || !ticker.trim() || !articleText.trim()}
              >
                {isAnalyzing ? (
                  <>
                    <RefreshCw size={16} className="spin-anim" /> Orchestrating Graph nodes...
                  </>
                ) : (
                  <>
                    <Play size={16} fill="currentColor" /> Run LangGraph Analyzer
                  </>
                )}
              </button>

              {isAnalyzing && (
                <div className="progress-bar-container">
                  <div 
                    className="progress-bar-fill" 
                    style={{ width: `${getProgressPercentage()}%` }}
                  />
                </div>
              )}
            </form>
          </div>

        </div>

        {/* Column 2: Graph Visualization and Analysis results */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* LangGraph Orchestrator visual panel */}
          <div className="card">
            <h3 className="card-title">
              <span>LangGraph Multi-Agent Pipeline</span>
              {activeNode && (
                <span className="badge review loading-dots" style={{ fontSize: '0.7rem' }}>
                  Processing Node: {activeNode}
                </span>
              )}
            </h3>
            
            <GraphVisualization 
              activeNode={activeNode} 
              completedNodes={completedNodes} 
            />
          </div>

          {/* Decision Recommendation Card */}
          <RecommendationCard recommendation={finalRecommendation} />

        </div>

      </div>

      {/* History Log view */}
      <HistoryPanel 
        logs={historyLogs} 
        onSelectLog={handleSelectHistoryLog}
        onRefresh={loadHistory}
        isLoading={isHistoryLoading}
      />

      {/* API Key Modal Overlay */}
      <ApiKeyInput
        provider={provider}
        setProvider={setProvider}
        isOpen={showKeyModal}
        onClose={() => setShowKeyModal(false)}
      />
    </div>
  );
}

export default App;
