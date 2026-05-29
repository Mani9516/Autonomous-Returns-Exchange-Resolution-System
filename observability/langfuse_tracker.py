"""
Langfuse Observability Integration
Tracks all AI agent calls, LLM traces, and evaluation metrics.
"""
import os
from typing import Optional, Dict, Any, List
from datetime import datetime
import uuid
import logging

logger = logging.getLogger(__name__)

try:
    from langfuse import Langfuse
    from langfuse.decorators import observe, langfuse_context
    LANGFUSE_AVAILABLE = True
except ImportError:
    LANGFUSE_AVAILABLE = False
    logger.warning("Langfuse not installed. Observability will use local logging fallback.")


class ObservabilityManager:
    """
    Centralized observability manager for tracking all AI operations.
    Falls back to local logging if Langfuse is not configured.
    """

    def __init__(self):
        self.enabled = False
        self.client = None
        self.traces: List[Dict] = []  # local fallback store

        if LANGFUSE_AVAILABLE:
            host = os.getenv("LANGFUSE_HOST", "http://langfuse:3000")
            public_key = os.getenv("LANGFUSE_PUBLIC_KEY", "")
            secret_key = os.getenv("LANGFUSE_SECRET_KEY", "")

            if public_key and secret_key:
                try:
                    self.client = Langfuse(
                        public_key=public_key,
                        secret_key=secret_key,
                        host=host
                    )
                    self.enabled = True
                    logger.info("✅ Langfuse observability connected.")
                except Exception as e:
                    logger.warning(f"Langfuse connection failed: {e}. Using local fallback.")
            else:
                logger.info("Langfuse keys not set. Using local logging fallback.")

    def create_trace(self, name: str, case_id: str, metadata: Optional[Dict] = None) -> str:
        """Create a new trace for a return processing pipeline run."""
        trace_id = str(uuid.uuid4())

        if self.enabled and self.client:
            trace = self.client.trace(
                id=trace_id,
                name=name,
                metadata={
                    "case_id": case_id,
                    "system": "autonomous-returns",
                    **(metadata or {})
                },
                tags=["returns", "ai-orchestration"]
            )
            logger.info(f"Langfuse trace created: {trace_id}")
        else:
            # Local fallback
            trace_record = {
                "trace_id": trace_id,
                "name": name,
                "case_id": case_id,
                "metadata": metadata or {},
                "timestamp": datetime.utcnow().isoformat(),
                "spans": []
            }
            self.traces.append(trace_record)
            logger.info(f"[LOCAL TRACE] {name} | case={case_id} | id={trace_id}")

        return trace_id

    def log_agent_span(
        self,
        trace_id: str,
        agent_name: str,
        input_data: Dict,
        output_data: Dict,
        model: str = "local/ollama",
        latency_ms: int = 0
    ):
        """Log an individual agent call as a span within a trace."""
        span_id = str(uuid.uuid4())

        if self.enabled and self.client:
            span = self.client.span(
                trace_id=trace_id,
                name=agent_name,
                input=input_data,
                output=output_data,
                metadata={
                    "model": model,
                    "latency_ms": latency_ms
                }
            )
        else:
            logger.info(
                f"[LOCAL SPAN] agent={agent_name} | model={model} | "
                f"latency={latency_ms}ms | trace={trace_id}"
            )

        return span_id

    def log_llm_generation(
        self,
        trace_id: str,
        model: str,
        prompt: str,
        completion: str,
        usage: Optional[Dict] = None
    ):
        """Log an LLM generation event."""
        if self.enabled and self.client:
            self.client.generation(
                trace_id=trace_id,
                name=f"llm-{model}",
                model=model,
                model_parameters={"temperature": 0.1},
                input=prompt,
                output=completion,
                usage=usage or {"input": 0, "output": 0}
            )
        else:
            logger.info(
                f"[LOCAL LLM] model={model} | "
                f"prompt_len={len(prompt)} | "
                f"completion_len={len(completion)}"
            )

    def score_trace(self, trace_id: str, score_name: str, value: float, comment: str = ""):
        """Add an evaluation score to a trace (e.g., accuracy, confidence)."""
        if self.enabled and self.client:
            self.client.score(
                trace_id=trace_id,
                name=score_name,
                value=value,
                comment=comment
            )
        else:
            logger.info(f"[LOCAL SCORE] trace={trace_id} | {score_name}={value:.2f} | {comment}")

    def flush(self):
        """Flush all pending events to Langfuse."""
        if self.enabled and self.client:
            self.client.flush()


# Global singleton instance
observability = ObservabilityManager()


def get_observability() -> ObservabilityManager:
    return observability
