import React, { useState } from 'react';
import { ShieldAlert, ChevronDown, ChevronUp } from 'lucide-react';

interface RecommendationCardProps {
  recommendation: {
    recommendation: string;
    confidence: number;
    reasoning_trace: string;
    needs_human_review?: boolean;
  } | null;
}

export const RecommendationCard: React.FC<RecommendationCardProps> = ({ recommendation }) => {
  const [isOpen, setIsOpen] = useState(true);

  if (!recommendation) {
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '260px' }}>
        <p style={{ color: 'var(--text-muted)' }}>Submit an article to see trading intelligence recommendation.</p>
      </div>
    );
  }

  const { recommendation: recValue, confidence, reasoning_trace, needs_human_review } = recommendation;

  // Compute circular progress properties for the gauge
  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (confidence * circumference);

  const getThemeColors = () => {
    switch (recValue.toLowerCase()) {
      case 'buy':
        return {
          badgeClass: 'badge buy',
          color: 'var(--color-buy)',
          label: 'BUY'
        };
      case 'sell':
        return {
          badgeClass: 'badge sell',
          color: 'var(--color-sell)',
          label: 'SELL'
        };
      case 'hold':
        return {
          badgeClass: 'badge hold',
          color: 'var(--color-hold)',
          label: 'HOLD'
        };
      default:
        return {
          badgeClass: 'badge review',
          color: 'var(--color-review)',
          label: 'REVIEW'
        };
    }
  };

  const theme = getThemeColors();

  // A simple, lightweight Markdown-to-HTML parser to display our agent reasoning trace beautifully
  const parseMarkdown = (md: string) => {
    if (!md) return '';
    
    // Split by lines
    const lines = md.split('\n');
    let isBlockquote = false;
    let blockquoteLines: string[] = [];
    const htmlParts: string[] = [];

    lines.forEach((line) => {
      let trimmed = line.trim();

      // Handle Alert Blockquotes
      if (trimmed.startsWith('>')) {
        isBlockquote = true;
        // Strip out the > and trim
        const inner = trimmed.substring(1).trim();
        blockquoteLines.push(inner);
        return;
      } else if (isBlockquote && !trimmed.startsWith('>')) {
        // End of blockquote block
        isBlockquote = false;
        htmlParts.push(renderBlockquote(blockquoteLines));
        blockquoteLines = [];
      }

      // Handle Headings
      if (trimmed.startsWith('###')) {
        htmlParts.push(`<h4 style="margin: 1rem 0 0.5rem 0; font-size: 1.1rem; color: var(--text-primary); font-weight: 700;">${parseInline(trimmed.substring(3).trim())}</h4>`);
      } else if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
        htmlParts.push(`<p style="font-weight: 700; margin-bottom: 0.5rem;">${parseInline(trimmed)}</p>`);
      } else if (trimmed === '') {
        htmlParts.push('<div style="height: 0.5rem;"></div>');
      } else if (/^\d+\./.test(trimmed)) {
        // Numbered list item
        const text = trimmed.replace(/^\d+\.\s*/, '');
        htmlParts.push(`<div style="display: flex; gap: 0.5rem; margin-bottom: 0.75rem; padding-left: 0.5rem;">
          <span style="color: var(--color-primary); font-weight: 700;">&bull;</span>
          <div>${parseInline(text)}</div>
        </div>`);
      } else {
        htmlParts.push(`<p style="margin-bottom: 0.5rem; color: var(--text-secondary);">${parseInline(trimmed)}</p>`);
      }
    });

    // Flush any remaining blockquotes
    if (isBlockquote && blockquoteLines.length > 0) {
      htmlParts.push(renderBlockquote(blockquoteLines));
    }

    return htmlParts.join('');
  };

  const renderBlockquote = (lines: string[]) => {
    let type = 'warning'; // default
    let cleanLines = lines.map(l => {
      if (l.includes('[!WARNING]')) {
        type = 'warning';
        return '';
      }
      if (l.includes('[!IMPORTANT]')) {
        type = 'important';
        return '';
      }
      if (l.includes('[!NOTE]')) {
        type = 'note';
        return '';
      }
      return l;
    }).filter(Boolean);

    const content = parseInline(cleanLines.join(' '));
    
    if (type === 'warning') {
      return `<div style="border-left: 4px solid var(--color-sell); background: var(--color-sell-bg); padding: 0.75rem 1rem; margin: 1rem 0; border-radius: 0 8px 8px 0; display: flex; align-items: flex-start; gap: 0.5rem;">
        <span style="color: var(--color-sell); margin-top: 0.1rem;">⚠️</span>
        <div style="font-size: 0.85rem; color: var(--text-primary); font-weight: 500;">${content}</div>
      </div>`;
    }
    
    return `<div style="border-left: 4px solid var(--color-primary); background: var(--color-primary-glow); padding: 0.75rem 1rem; margin: 1rem 0; border-radius: 0 8px 8px 0; font-size: 0.85rem; color: var(--text-primary);">${content}</div>`;
  };

  const parseInline = (text: string) => {
    // Replace strong tags **text** -> <strong>text</strong>
    let formatted = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    // Replace emphasis tags *text* -> <em>text</em>
    formatted = formatted.replace(/\*(.*?)\*/g, '<em>$1</em>');
    return formatted;
  };

  return (
    <div className="card" style={{ borderLeft: `6px solid ${theme.color}` }}>
      
      <div className="rec-layout">
        
        {/* Confidence gauge */}
        <div className="rec-gauge">
          <svg className="gauge-svg">
            <circle 
              className="gauge-bg" 
              cx="75" 
              cy="75" 
              r={radius} 
            />
            <circle 
              className="gauge-fill" 
              cx="75" 
              cy="75" 
              r={radius} 
              stroke={theme.color}
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <div className="gauge-center">
            <span className="gauge-value" style={{ color: theme.color }}>
              {Math.round(confidence * 100)}%
            </span>
            <span className="gauge-label">Confidence</span>
          </div>
        </div>

        {/* Details and recommendation */}
        <div className="rec-details">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.25rem' }}>
            <span className={theme.badgeClass}>{theme.label}</span>
            {needs_human_review && (
              <span className="badge review" style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                <ShieldAlert size={12} /> HUMAN REVIEW REQ
              </span>
            )}
          </div>
          <h2 style={{ color: theme.color }}>
            Recommend {theme.label} Action
          </h2>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            Orchestrated weights determined by consensus among sentiment, risk and live market comparison nodes.
          </p>
        </div>

      </div>

      {/* Accordion detail trace */}
      <div className="why-accordion">
        <div 
          className="accordion-header" 
          onClick={() => setIsOpen(!isOpen)}
        >
          <span>Why this recommendation? (Trace Details)</span>
          {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
        
        {isOpen && (
          <div 
            className="accordion-content"
            dangerouslySetInnerHTML={{ __html: parseMarkdown(reasoning_trace) }}
          />
        )}
      </div>

    </div>
  );
};
