class BPMNWorkflowEngine:
    def __init__(self):
        self.active_instances = {}
        self.process_definitions = {}

    def deploy_process(self, process_id, definition):
        self.process_definitions[process_id] = definition
        print(f"Deployed process: {process_id}")

    def start_instance(self, process_id, initial_variables):
        if process_id not in self.process_definitions:
            raise ValueError("Process not found")
        
        instance_id = f"PROC-{len(self.active_instances) + 1}"
        self.active_instances[instance_id] = {
            "process_id": process_id,
            "variables": initial_variables,
            "state": "RUNNING",
            "current_node": "StartEvent_1"
        }
        return instance_id

    def execute_step(self, instance_id):
        instance = self.active_instances.get(instance_id)
        if not instance or instance["state"] != "RUNNING":
            return
        
        # Simulate BPMN execution logic
        current_node = instance["current_node"]
        print(f"Executing {current_node} for {instance_id}...")
        
        if current_node == "StartEvent_1":
            instance["current_node"] = "Task_VisionAnalysis"
        elif current_node == "Task_VisionAnalysis":
            instance["current_node"] = "Task_PolicyMatching"
        elif current_node == "Task_PolicyMatching":
            instance["current_node"] = "Gateway_Decision"
        elif current_node == "Gateway_Decision":
            # Example decision split
            fraud_score = instance["variables"].get("fraud_score", 0.0)
            if fraud_score < 0.2:
                instance["current_node"] = "Event_Approve"
            else:
                instance["current_node"] = "Event_Escalate"
        else:
            instance["state"] = "COMPLETED"
            print(f"Instance {instance_id} completed.")

if __name__ == "__main__":
    engine = BPMNWorkflowEngine()
    engine.deploy_process("Return_Flow_V1", {})
    inst = engine.start_instance("Return_Flow_V1", {"fraud_score": 0.1})
    for _ in range(5):
        engine.execute_step(inst)
