import gym
from gym import spaces
import numpy as np
from stable_baselines3 import PPO

class ReturnWorkflowEnv(gym.Env):
    """Custom Environment that follows gym interface"""
    metadata = {'render.modes': ['console']}

    def __init__(self):
        super(ReturnWorkflowEnv, self).__init__()
        # Actions: 0 (Auto-Approve), 1 (Auto-Reject), 2 (Escalate to Human)
        self.action_space = spaces.Discrete(3)
        
        # Observation space: 
        # [fraud_score, vision_confidence, policy_match_confidence, user_history_score]
        self.observation_space = spaces.Box(low=0, high=1, shape=(4,), dtype=np.float32)
        
    def step(self, action):
        # Simulated environment reaction
        reward = 0
        done = True
        info = {}
        
        fraud_score, vision_conf, policy_conf, user_hist = self.state
        
        if action == 0: # Approve
            if fraud_score < 0.2 and vision_conf > 0.8 and policy_conf > 0.8:
                reward = 10 # Good approval
            else:
                reward = -50 # False approval
        elif action == 1: # Reject
            if fraud_score > 0.8 or policy_conf < 0.2:
                reward = 10 # Good rejection
            else:
                reward = -20 # False rejection
        elif action == 2: # Escalate
            reward = -5 # Cost of human time, but safe
            
        return self.state, reward, done, info

    def reset(self):
        # Generate random case state
        self.state = np.random.rand(4).astype(np.float32)
        return self.state

    def render(self, mode='console'):
        print(f"State: {self.state}")

if __name__ == "__main__":
    env = ReturnWorkflowEnv()
    print("Training RL Optimizer with PPO...")
    model = PPO("MlpPolicy", env, verbose=1)
    model.learn(total_timesteps=10000)
    
    # Save the model
    model.save("ppo_workflow_optimizer")
    print("Optimization model saved.")
