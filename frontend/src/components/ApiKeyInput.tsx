import React, { useState, useEffect } from 'react';
import { Key, Eye, EyeOff, Check, X } from 'lucide-react';

interface ApiKeyInputProps {
  provider: string;
  setProvider: (p: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const ApiKeyInput: React.FC<ApiKeyInputProps> = ({
  provider,
  setProvider,
  isOpen,
  onClose,
}) => {
  const [openaiKey, setOpenaiKey] = useState('');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [deepseekKey, setDeepseekKey] = useState('');
  const [openrouterKey, setOpenrouterKey] = useState('');
  const [showOpenai, setShowOpenai] = useState(false);
  const [showAnthropic, setShowAnthropic] = useState(false);
  const [showGemini, setShowGemini] = useState(false);
  const [showDeepseek, setShowDeepseek] = useState(false);
  const [showOpenrouter, setShowOpenrouter] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    // Load keys from localStorage on mount
    const savedOpenai = localStorage.getItem('news_to_trade_openai_key') || '';
    const savedAnthropic = localStorage.getItem('news_to_trade_anthropic_key') || '';
    const savedGemini = localStorage.getItem('news_to_trade_gemini_key') || '';
    const savedDeepseek = localStorage.getItem('news_to_trade_deepseek_key') || '';
    const savedOpenrouter = localStorage.getItem('news_to_trade_openrouter_key') || '';
    setOpenaiKey(savedOpenai);
    setAnthropicKey(savedAnthropic);
    setGeminiKey(savedGemini);
    setDeepseekKey(savedDeepseek);
    setOpenrouterKey(savedOpenrouter);
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('news_to_trade_openai_key', openaiKey.trim());
    localStorage.setItem('news_to_trade_anthropic_key', anthropicKey.trim());
    localStorage.setItem('news_to_trade_gemini_key', geminiKey.trim());
    localStorage.setItem('news_to_trade_deepseek_key', deepseekKey.trim());
    localStorage.setItem('news_to_trade_openrouter_key', openrouterKey.trim());
    
    // Set headers globally or dispatch updates
    window.dispatchEvent(new Event('api_keys_changed'));
    
    setIsSaved(true);
    setTimeout(() => {
      setIsSaved(false);
      onClose();
    }, 1000);
  };

  if (!isOpen) return null;

  return (
    <div className="overlay-modal">
      <div className="modal-content">
        <button className="modal-close" onClick={onClose}>
          <X size={20} />
        </button>
        
        <h3 className="card-title" style={{ marginBottom: '1.5rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Key size={20} className="text-primary" /> API Key Configuration
          </span>
        </h3>
        
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="form-group">
            <label>Default LLM Provider</label>
            <select 
              value={provider} 
              onChange={(e) => setProvider(e.target.value)}
              style={{ width: '100%' }}
            >
              <option value="gemini">Google Gemini (Free)</option>
              <option value="deepseek">DeepSeek (Free trials/Low cost)</option>
              <option value="openrouter">OpenRouter (Free models)</option>
              <option value="openai">OpenAI (GPT models)</option>
              <option value="anthropic">Anthropic (Claude models)</option>
            </select>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              Gemini and OpenRouter offer free tiers/models with no billing required. DeepSeek offers extremely low-cost API access. If no key is provided, the system falls back to local heuristic analysis.
            </p>
          </div>

          <div className="form-group">
            <label>Gemini API Key (Optional)</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showGemini ? 'text' : 'password'}
                placeholder="AIza..."
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                style={{ width: '100%', paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                onClick={() => setShowGemini(!showGemini)}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                }}
              >
                {showGemini ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              Get a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)' }}>aistudio.google.com/apikey</a>.
            </p>
          </div>

          <div className="form-group">
            <label>DeepSeek API Key (Optional)</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showDeepseek ? 'text' : 'password'}
                placeholder="sk-..."
                value={deepseekKey}
                onChange={(e) => setDeepseekKey(e.target.value)}
                style={{ width: '100%', paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                onClick={() => setShowDeepseek(!showDeepseek)}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                }}
              >
                {showDeepseek ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              Register and get free trial tokens at <a href="https://platform.deepseek.com" target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)' }}>platform.deepseek.com</a>.
            </p>
          </div>

          <div className="form-group">
            <label>OpenRouter API Key (Optional)</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showOpenrouter ? 'text' : 'password'}
                placeholder="sk-or-..."
                value={openrouterKey}
                onChange={(e) => setOpenrouterKey(e.target.value)}
                style={{ width: '100%', paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                onClick={() => setShowOpenrouter(!showOpenrouter)}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                }}
              >
                {showOpenrouter ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              Get a free key for Llama 3 free models at <a href="https://openrouter.ai" target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)' }}>openrouter.ai</a>.
            </p>
          </div>

          <div className="form-group">
            <label>OpenAI API Key (Optional)</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showOpenai ? 'text' : 'password'}
                placeholder="sk-..."
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                style={{ width: '100%', paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                onClick={() => setShowOpenai(!showOpenai)}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                }}
              >
                {showOpenai ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label>Anthropic API Key (Optional)</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showAnthropic ? 'text' : 'password'}
                placeholder="sk-ant-..."
                value={anthropicKey}
                onChange={(e) => setAnthropicKey(e.target.value)}
                style={{ width: '100%', paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                onClick={() => setShowAnthropic(!showAnthropic)}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                }}
              >
                {showAnthropic ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button 
            type="submit" 
            className="btn" 
            style={{ 
              marginTop: '0.5rem', 
              background: isSaved ? 'var(--color-buy)' : 'var(--color-primary)' 
            }}
          >
            {isSaved ? (
              <>
                <Check size={18} /> Keys Saved!
              </>
            ) : (
              'Save Keys'
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
