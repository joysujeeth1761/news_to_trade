import React from 'react';
import { Database, TrendingUp, ShieldAlert, Cpu, CheckSquare, HelpCircle } from 'lucide-react';

interface GraphVisualizationProps {
  activeNode: string | null;
  completedNodes: string[];
}

export const GraphVisualization: React.FC<GraphVisualizationProps> = ({
  activeNode,
  completedNodes,
}) => {
  const getNodeClass = (nodeName: string) => {
    if (activeNode === nodeName) return 'running';
    if (completedNodes.includes(nodeName)) return 'completed';
    return 'idle';
  };

  const getLineClass = (fromNode: string, toNode: string) => {
    if (completedNodes.includes(fromNode) && completedNodes.includes(toNode)) {
      return 'connector-line completed';
    }
    if (activeNode === fromNode || (completedNodes.includes(fromNode) && activeNode === toNode)) {
      return 'connector-line active';
    }
    return 'connector-line';
  };

  return (
    <div className="pipeline-container">
      <div className="flow-wrapper" style={{ height: '380px', position: 'relative' }}>
        
        {/* SVG Connectors Background */}
        <svg className="connections-svg" viewBox="0 0 950 350" preserveAspectRatio="xMidYMid meet">
          <defs>
            {/* Arrowhead markers */}
            <marker id="arrow-idle" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--border-color)" />
            </marker>
            <marker id="arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--color-primary)" />
            </marker>
            <marker id="arrow-completed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--color-buy)" />
            </marker>
          </defs>

          {/* Ingest -> Parallel Analysis Nodes */}
          <path d="M 180 175 C 230 175, 230 65, 280 65" className={getLineClass('ingest_retrieve', 'sentiment')} markerEnd="url(#arrow-idle)" />
          <path d="M 180 175 H 280" className={getLineClass('ingest_retrieve', 'risk')} markerEnd="url(#arrow-idle)" />
          <path d="M 180 175 C 230 175, 230 285, 280 285" className={getLineClass('ingest_retrieve', 'market_context')} markerEnd="url(#arrow-idle)" />

          {/* Parallel Analysis Nodes -> Decision */}
          <path d="M 430 65 C 480 65, 480 175, 530 175" className={getLineClass('sentiment', 'decision')} markerEnd="url(#arrow-idle)" />
          <path d="M 430 175 H 530" className={getLineClass('risk', 'decision')} markerEnd="url(#arrow-idle)" />
          <path d="M 430 285 C 480 285, 480 175, 530 175" className={getLineClass('market_context', 'decision')} markerEnd="url(#arrow-idle)" />

          {/* Decision -> Clarify (Conditional Edge) */}
          <path d="M 680 175 C 720 175, 720 250, 760 250" className={getLineClass('decision', 'clarify')} markerEnd="url(#arrow-idle)" />
          
          {/* Decision -> End (Direct Edge) */}
          <path d="M 680 175 H 850" className={getLineClass('decision', 'end')} markerEnd="url(#arrow-idle)" />

          {/* Clarify -> End */}
          <path d="M 870 250 C 900 250, 900 195, 905 195" className={getLineClass('clarify', 'end')} markerEnd="url(#arrow-idle)" />
        </svg>

        {/* Column 1: Ingestion */}
        <div className="node-column" style={{ position: 'absolute', left: '30px', top: '135px' }}>
          <div className={`flow-node ${getNodeClass('ingest_retrieve')}`}>
            <span className="node-label">Step 1</span>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
              <Database size={14} /> Ingest & Retrieve
            </span>
          </div>
        </div>

        {/* Column 2: Parallel Analysis Agents */}
        <div className="node-column" style={{ position: 'absolute', left: '280px', top: '25px', gap: '2.5rem' }}>
          <div className={`flow-node ${getNodeClass('sentiment')}`}>
            <span className="node-label">Sentiment Agent</span>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
              <TrendingUp size={14} /> sentiment_node
            </span>
          </div>

          <div className={`flow-node ${getNodeClass('risk')}`}>
            <span className="node-label">Risk Agent</span>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
              <ShieldAlert size={14} /> risk_node
            </span>
          </div>

          <div className={`flow-node ${getNodeClass('market_context')}`}>
            <span className="node-label">Market Agent</span>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
              <Cpu size={14} /> market_context_node
            </span>
          </div>
        </div>

        {/* Column 3: Decision Fan-in */}
        <div className="node-column" style={{ position: 'absolute', left: '530px', top: '135px' }}>
          <div className={`flow-node ${getNodeClass('decision')}`}>
            <span className="node-label">Fan-In synthesis</span>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
              <CheckSquare size={14} /> decision_node
            </span>
          </div>
        </div>

        {/* Column 4: Conditional Clarify */}
        <div className="node-column" style={{ position: 'absolute', left: '730px', top: '210px' }}>
          <div className={`flow-node ${getNodeClass('clarify')}`}>
            <span className="node-label">Confidence &lt; 0.4</span>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
              <HelpCircle size={14} /> clarify_node
            </span>
          </div>
        </div>

        {/* Column 5: End Node */}
        <div className="node-column" style={{ position: 'absolute', left: '860px', top: '145px' }}>
          <div 
            className={`flow-node ${completedNodes.includes('decision') || completedNodes.includes('clarify') ? 'completed' : 'idle'}`} 
            style={{ minWidth: '80px', borderRadius: '50%' }}
          >
            <span style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>END</span>
          </div>
        </div>

      </div>
    </div>
  );
};
