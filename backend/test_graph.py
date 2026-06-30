import os
from agents.graph import build_graph, AgentState

if __name__ == "__main__":
    print("Testing graph compilation...")
    try:
        g = build_graph()
        print("Graph compiled successfully!")
        
        initial_state: AgentState = {
            "article_text": "Acme Corp reported strong earnings.",
            "ticker": "ACME",
            "provider": "openai",
            "api_key": ""
        }
        
        print("Invoking graph using fallback heuristics & local HuggingFace embeddings...")
        res = g.invoke(initial_state)
        print("Graph run completed successfully!")
        print("Recommendation:", res["final_recommendation"])
    except Exception as e:
        print("Failed:", e)
        raise e
