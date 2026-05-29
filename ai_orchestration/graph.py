import operator
from typing import Annotated, TypedDict, List
from langgraph.graph import StateGraph, END

class ReturnState(TypedDict):
    case_id: str
    order_number: str
    reason: str
    description: str
    proof_url: str
    vision_assessment: str
    policy_matched: str
    fraud_score: float
    confidence_score: float
    decision: str
    escalation_reason: str
    audit_trail: List[str]

def vision_analysis_node(state: ReturnState):
    print(f"[{state['case_id']}] Running Vision Analysis...")
    return {"vision_assessment": "Product shows visible damage on right edge."}

def policy_matching_node(state: ReturnState):
    print(f"[{state['case_id']}] Matching Policy...")
    return {"policy_matched": "Standard 30-day Damage Return Policy"}

def fraud_detection_node(state: ReturnState):
    print(f"[{state['case_id']}] Checking Fraud History...")
    return {"fraud_score": 0.05}

def decision_gateway_node(state: ReturnState):
    print(f"[{state['case_id']}] Generating Decision...")
    fraud_score = state.get("fraud_score", 1.0)
    if fraud_score < 0.2:
        return {"decision": "APPROVE", "confidence_score": 0.95}
    return {"decision": "ESCALATE", "escalation_reason": "High fraud risk"}

# Define the LangGraph workflow
workflow = StateGraph(ReturnState)

# Add Nodes
workflow.add_node("vision_analysis", vision_analysis_node)
workflow.add_node("policy_matching", policy_matching_node)
workflow.add_node("fraud_detection", fraud_detection_node)
workflow.add_node("decision_gateway", decision_gateway_node)

# Add Edges
workflow.set_entry_point("vision_analysis")
workflow.add_edge("vision_analysis", "policy_matching")
workflow.add_edge("policy_matching", "fraud_detection")
workflow.add_edge("fraud_detection", "decision_gateway")
workflow.add_edge("decision_gateway", END)

# Compile
app = workflow.compile()
