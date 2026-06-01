# Mani9516-Autonomous-Returns-Exchange-Resolution-Agent

**Frontend on Vercel:** step-by-step guide in [docs/VERCEL.md](docs/VERCEL.md) (set Git **Root Directory** to `frontend`, set `NEXT_PUBLIC_API_URL` to your API).

Overview

The Autonomous Returns & Exchange Resolution System is an enterprise-grade AI platform that transforms how e-commerce companies process returns and exchanges.

Instead of relying on manual customer support review, the system uses:

Multi-Agent AI workflows
Computer Vision
Retrieval-Augmented Generation (RAG)
Reinforcement Learning optimization
BPMN-inspired orchestration
Local LLM inference using Ollama

to make fast, explainable, and policy-compliant return decisions.

The platform is designed to automate large-scale return operations while maintaining fairness, transparency, and human oversight for ambiguous cases.

Key Features
AI-Powered Return Automation
Automated approval/rejection/escalation
Real-time image damage analysis
AI-based fraud detection
Policy-aware reasoning
Multi-Agent Architecture

Built using:

LangGraph
CrewAI
Microsoft AutoGen

Specialized agents collaborate to process each return request intelligently.

Vision Intelligence

Uses multimodal AI to:

Detect cracks, dents, scratches
Identify wrong-item deliveries
Validate customer claims
Estimate severity and probable cause
Retrieval-Augmented Generation (RAG)
ChromaDB vector database
Semantic policy retrieval
Context-grounded AI reasoning
Policy citation and explainability
Local LLM Infrastructure

Multi-Agent Workflow
1. Vision Agent

Analyzes uploaded images using multimodal AI.

Outputs:

Defect detection
Severity analysis
Damage classification
Probable cause
2. Description Validation Agent

Checks consistency between:

Customer complaint
Vision analysis

Uses semantic similarity embeddings.

3. Policy Retrieval Agent

Retrieves relevant return policies using:

ChromaDB
Semantic search
RAG pipelines
4. Fraud Detection Agent

Detects suspicious return behavior using:

Pattern analysis
Historical return data
Confidence scoring
5. Resolution Agent

Makes:

APPROVE
REJECT
ESCALATE

decisions based on:

Policy confidence
Vision confidence
Time window
Fraud probability
6. Communication Agent

Generates customer-facing responses:

Approval messages
Rejection explanations
Escalation notifications


The platform includes a BPMN-inspired orchestration engine with:

State transitions
Workflow routing
Retry handling
Escalation gateways
Human review integration
Reinforcement Learning Optimizer

The RL optimizer dynamically improves workflows using:

PPO
DQN

Optimizes:

Decision latency
Escalation frequency
Automation confidence
Operational cost
Observability with Langfuse

Tracks:

Agent performance
Prompt execution
Workflow latency
LLM usage
Confidence scores
Escalation metrics
Discord Integration

Features:

Real-time alerts
Admin review commands
Workflow monitoring
AI decision notifications

#Future Enhancements
Video-based damage analysis
Voice complaint processing
Fine-tuned custom vision models
Fraud graph intelligence
Multi-language support
AI-generated refund optimization
Autonomous refund execution

Impact
Operational Benefits
70%+ automation rate
Faster return resolution
Reduced support workload
Lower operational costs
Customer Benefits
Instant decisions

## Local development

**Backend** (from `backend/`):

```bash
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

**Frontend** — for day-to-day work, install and run **only** inside `frontend/`:

```bash
cd frontend
npm install
npm run dev
```

The repo has a **minimal root `package.json`** (with `next` / `react` / `react-dom`) so **Vercel** can detect Next.js when the project root is the repository root. **Locally, do not run `npm install` at the repository root** unless you know you need it—doing so creates a **root `node_modules`** and can bring back runtime errors such as `Cannot find module '../../segment'` (two copies of Next.js).

Set `NEXT_PUBLIC_API_URL` to your API (for example `http://127.0.0.1:8000`) if it is not already in `frontend/.env.local`. Then open `http://localhost:3000`.

**If you still see `../../segment` or split `node_modules/next` paths:** stop every dev server and any `node` using this repo, delete the **`node_modules` folder at the repo root** (not only `frontend/node_modules`), delete **`frontend/.next`**, then run `npm install` again inside **`frontend/`** only.

