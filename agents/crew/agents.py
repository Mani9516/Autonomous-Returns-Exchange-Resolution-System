from crewai import Agent, Task, Crew, Process
from langchain_community.llms import Ollama

# Configure Ollama Local LLMs as requested
deepseek_llm = Ollama(model="deepseek-r1")
qwen_llm = Ollama(model="qwen2.5")
llama_llm = Ollama(model="llama3")

# Agents
vision_agent = Agent(
    role="Vision Assessment Specialist",
    goal="Analyze uploaded product images and determine damage extent.",
    backstory="You are an expert quality assurance agent. You examine images carefully for defects.",
    verbose=True,
    allow_delegation=False,
    llm=llama_llm
)

policy_agent = Agent(
    role="Policy Reasoning Agent",
    goal="Match the customer's request and damage assessment against company return policies.",
    backstory="You have memorized all company return policies and can apply complex rules logically.",
    verbose=True,
    allow_delegation=False,
    llm=deepseek_llm # DeepSeek for reasoning
)

resolution_agent = Agent(
    role="Resolution Agent",
    goal="Make the final decision to approve, reject, or escalate the return request.",
    backstory="You are the final decision maker balancing customer satisfaction and business cost.",
    verbose=True,
    allow_delegation=True,
    llm=deepseek_llm
)

# Tasks
assess_damage_task = Task(
    description="Analyze the return request and associated evidence for case {case_id}.",
    expected_output="A detailed damage report.",
    agent=vision_agent
)

apply_policy_task = Task(
    description="Based on the damage report, determine which policy applies.",
    expected_output="A policy matching result.",
    agent=policy_agent
)

resolve_case_task = Task(
    description="Make the final approve/reject/escalate decision based on policy and fraud risk.",
    expected_output="A final resolution decision with confidence score.",
    agent=resolution_agent
)

return_crew = Crew(
    agents=[vision_agent, policy_agent, resolution_agent],
    tasks=[assess_damage_task, apply_policy_task, resolve_case_task],
    process=Process.sequential,
    verbose=True
)

if __name__ == "__main__":
    # Example execution
    result = return_crew.kickoff(inputs={'case_id': 'CASE-9912'})
    print(result)
