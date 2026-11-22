export type DiagramNode = {
  x: number; y: number; w: number; label: string; detail: string;
  color: 'observation' | 'memory' | 'latent' | 'policy' | 'reward'; stage: number;
};
type Edge = { path: string; stage: number; dashed?: boolean; label?: string; x?: number; y?: number };
type Step = { title: string; text: string; math: string };
type Diagram = { title: string; description: string; caption: string; nodes: DiagramNode[]; edges: Edge[]; steps: Step[] };

export const diagrams: Record<'world' | 'imagine' | 'learn', Diagram> = {
  world: {
    title: 'RSSM Observation Step',
    description: 'Past state and action update memory. Memory predicts a prior; memory and a real observation infer a posterior. A posterior sample joins memory to predict observation, reward, and continuation. KL losses compare the two distributions.',
    caption: '',
    nodes: [
      { x: 20, y: 35, w: 180, label: 'Previous state + action', detail: 'hₜ₋₁, zₜ₋₁, aₜ₋₁', color: 'memory', stage: 0 },
      { x: 285, y: 35, w: 170, label: 'Memory', detail: 'hₜ = f(hₜ₋₁, zₜ₋₁, aₜ₋₁)', color: 'memory', stage: 0 },
      { x: 555, y: 35, w: 180, label: 'Prior p', detail: 'Predict zₜ from hₜ', color: 'latent', stage: 1 },
      { x: 20, y: 205, w: 180, label: 'Real observation', detail: 'xₜ → encoder', color: 'observation', stage: 2 },
      { x: 285, y: 205, w: 170, label: 'Posterior q', detail: 'Infer zₜ from hₜ and xₜ', color: 'latent', stage: 2 },
      { x: 555, y: 205, w: 180, label: 'Model state', detail: 'sₜ = (hₜ, zₜ), zₜ ∼ q', color: 'latent', stage: 3 },
      { x: 555, y: 330, w: 180, label: 'Prediction heads', detail: 'xₜ · rₜ · cₜ', color: 'reward', stage: 3 },
    ],
    edges: [
      { path: 'M200 67 H277', stage: 0 },
      { path: 'M455 67 H547', stage: 1 },
      { path: 'M200 237 H277', stage: 2 },
      { path: 'M370 99 V197', stage: 2 },
      { path: 'M455 237 H547', stage: 3, label: 'sample', x: 503, y: 224 },
      { path: 'M455 85 H480 V185 H645 V197', stage: 3, label: 'carry hₜ', x: 551, y: 174 },
      { path: 'M645 269 V322', stage: 3 },
      { path: 'M645 99 V138 H420 V197', stage: 4, dashed: true, label: 'KL: compare q and p', x: 565, y: 125 },
    ],
    steps: [
      { title: 'Updating Recurrent Memory', text: 'Replay supplies the previous action. The recurrent network combines it with the previous state to update memory. At this point, the model has not seen the new observation.', math: String.raw`h_t=f_\phi(h_{t-1},z_{t-1},a_{t-1})` },
      { title: 'Computing the Prior', text: 'The prior predicts a distribution over the current latent from memory alone. This is the prediction Dreamer will have to rely on during imagination.', math: String.raw`p_t=p_\phi(z_t\mid h_t)` },
      { title: 'Computing the Posterior', text: 'The posterior sees both memory and the encoded real observation. It can incorporate information that the prior could not have known.', math: String.raw`q_t=q_\phi(z_t\mid h_t,e_\phi(x_t))` },
      { title: 'Evaluating Prediction Heads', text: 'Sample a latent from the posterior. Three heads learn to reconstruct the observation and predict the arriving reward and continuation label from this state.', math: String.raw`z_t\sim q_t,\qquad s_t=(h_t,z_t)` },
      { title: 'Prior–Posterior KL Losses', text: 'The dynamics loss teaches the prior to match the posterior.', math: String.raw`\mathcal L_{\mathrm{dyn}}=\max(1,\mathrm{KL}[\mathrm{sg}(q_t)\Vert p_t])` },
    ],
  },
  imagine: {
    title: 'Latent Imagination Rollout',
    description: 'A replay posterior state starts an imagined rollout. The actor samples an action, the recurrent model and prior produce the next state, reward and continuation are predicted, and the process repeats.',
    caption: '',
    nodes: [
      { x: 25, y: 155, w: 160, label: 'Replay start', detail: 'ŝ₀ = stop-gradient(sₜ)', color: 'observation', stage: 0 },
      { x: 230, y: 30, w: 160, label: 'Actor π', detail: 'Sample action â₀', color: 'policy', stage: 1 },
      { x: 300, y: 155, w: 170, label: 'Imagined state', detail: 'ŝ₁ = (ĥ₁, ẑ₁), ẑ₁ ∼ p', color: 'latent', stage: 2 },
      { x: 300, y: 320, w: 170, label: 'Predicted outcome', detail: 'Reward r̂₁ · continue ĉ₁', color: 'reward', stage: 2 },
      { x: 550, y: 30, w: 160, label: 'Same actor π', detail: 'Sample action â₁', color: 'policy', stage: 3 },
      { x: 560, y: 155, w: 170, label: 'Next imagined state', detail: 'ŝ₂, then ŝ₃, …, ŝH', color: 'latent', stage: 3 },
      { x: 560, y: 320, w: 170, label: 'Critic v', detail: 'Value beyond the horizon', color: 'reward', stage: 3 },
    ],
    edges: [
      { path: 'M105 155 V62 H222', stage: 1 },
      { path: 'M185 187 H292', stage: 2, label: 'memory + prior', x: 239, y: 212 },
      { path: 'M310 94 V147', stage: 2 },
      { path: 'M385 219 V312', stage: 2 },
      { path: 'M430 155 V62 H542', stage: 3 },
      { path: 'M470 187 H552', stage: 3 },
      { path: 'M630 94 V147', stage: 3 },
      { path: 'M645 219 V312', stage: 3 },
    ],
    steps: [
      { title: 'Initializing from Replay', text: 'Infer a state from a replayed observation, then detach it from the model-training graph.', math: String.raw`\hat s_0=\mathrm{sg}(s_t)` },
      { title: 'Sampling an Action', text: 'The actor sees the model state and samples an action.', math: String.raw`\hat a_k\sim\pi_\theta(\cdot\mid\hat s_k)` },
      { title: 'Predicting the Next State', text: 'Update memory with the action, then sample the next latent from the world model prior. The reward and continuation heads score the resulting state.', math: String.raw`\hat h_{k+1}=f_\phi(\hat h_k,\hat z_k,\hat a_k),\quad\hat z_{k+1}\sim p_\phi(\cdot\mid\hat h_{k+1})` },
      { title: 'Rollout and Value Bootstrapping', text: 'Feed the imagined state back to the same actor. At the finite rollout horizon, the critic estimates the remaining return. Note that the world model parameters stay fixed during this behavior update.', math: String.raw`\hat s_0\to\hat s_1\to\cdots\to\hat s_H,\qquad G_H=v_\psi(\hat s_H)` },
    ],
  },
  learn: {
    title: 'Return and Advantage Computation',
    description: 'Here we have a toy trajectory has rewards 1 and 2, discount 0.9, continuation 1, lambda 1, and final value 4. Working backward gives returns 5.6 and 6.04. The initial critic baseline 3 gives advantage 3.04.',
    caption: '',
    nodes: [
      { x: 25, y: 40, w: 175, label: 'State ŝ₀', detail: 'Baseline v₀ = 3', color: 'latent', stage: 0 },
      { x: 290, y: 40, w: 175, label: 'State ŝ₁', detail: 'Arriving reward r̂₁ = 1', color: 'latent', stage: 0 },
      { x: 555, y: 40, w: 175, label: 'State ŝ₂', detail: 'Arriving reward r̂₂ = 2', color: 'latent', stage: 0 },
      { x: 555, y: 195, w: 175, label: 'Bootstrap G₂', detail: 'Final critic value = 4', color: 'reward', stage: 1 },
      { x: 290, y: 195, w: 175, label: 'Return G₁', detail: '2 + 0.9 × 4 = 5.60', color: 'reward', stage: 2 },
      { x: 25, y: 195, w: 175, label: 'Return G₀', detail: '1 + 0.9 × 5.60 = 6.04', color: 'reward', stage: 3 },
      { x: 25, y: 330, w: 175, label: 'Critic target', detail: 'Fit a distribution to G₀', color: 'reward', stage: 4 },
      { x: 290, y: 330, w: 250, label: 'Actor advantage', detail: 'G₀ − v₀ = 6.04 − 3 = +3.04', color: 'policy', stage: 4 },
    ],
    edges: [
      { path: 'M200 72 H282', stage: 0, label: 'â₀', x: 243, y: 58 },
      { path: 'M465 72 H547', stage: 0, label: 'â₁', x: 508, y: 58 },
      { path: 'M643 104 V187', stage: 1 },
      { path: 'M555 227 H473', stage: 2 },
      { path: 'M290 227 H208', stage: 3 },
      { path: 'M112 259 V322', stage: 4 },
      { path: 'M200 246 H415 V322', stage: 4 },
    ],
    steps: [
      { title: 'Example Trajectory', text: 'Take two predicted rewards, 1 and 2. We use discount γ = 0.9 and continuation ĉ = 1 (the trajectory continues). Lets say the initial critic predicts a return of 3 at the starting state.', math: String.raw`\hat r_1=1,\quad\hat r_2=2,\quad\gamma=0.9` },
      { title: 'Terminal Value Bootstrap', text: 'The rollout ends. We use the critic’s value of the final imagined state, 4, to account for rewards beyond the two-step horizon.', math: String.raw`G_2=v_2=4` },
      { title: 'Computing the Intermediate Return', text: 'The return from state ŝ₁ combines the next reward with the discounted final value.', math: String.raw`G_1=\hat r_2+\gamma G_2=2+0.9(4)=5.60` },
      { title: 'Computing the Initial Return', text: 'The initial return contains both imagined rewards and the final bootstrap. Now we have a target for the state where the actor chose its first action.', math: String.raw`G_0=\hat r_1+\gamma G_1=1+0.9(5.60)=6.04` },
      { title: 'Critic Targets and Actor Advantages', text: 'The critic learns to predict the return target. The actor compares that target with its baseline, sees the positive advantage, and increases the sampled action’s log probability through the policy-gradient term.', math: String.raw`A_0=G_0-v_0=6.04-3=+3.04` },
    ],
  },
};
