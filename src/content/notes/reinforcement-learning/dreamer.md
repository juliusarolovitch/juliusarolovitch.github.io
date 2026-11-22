---
title: Dreamer
updated: 2026-11-18
hidden: false
order: 2
---

## Introduction

Dreamer learns a compact simulator from experience and trains a policy inside that simulator. The world model predicts the consequences of actions, the critic estimates future return from the resulting states, and the actor learns to choose actions that increase expected return. Training the actor and critic primarily on imagined trajectories can improve sample efficiency by reducing the amount of real environment interaction needed to learn a useful policy.

Although intuitively appealing, authors note that robustly learning and leveraging world models to achieve strong task performance has been an
open problem and required a range of robustness techniques based on normalization, balancing, and transformations.

The three networks - the dynamics model, the critic, and the actor - are trained concurrently from replayed experience while the agent
interacts with the environment. Authors note that in order to succeed across domains, all three components need to accomodate different
signal magnitudes and robustly balance terms in their objectives; this is challenging because they want to achieve robust performance across
diverse domains with fixed hyperparameters.

For Dreamer V3, which we focus on in this note, the world model is implemented as a Recurrent State-Space Model (RSSM). An encoder maps sensory inputs $x_t$ to stochastic representations $z_t$. Then, a sequence model with recurrent state $h_t$ predicts the sequence of these representations given past actions $a_{t-1}$.

<img src="/notes/topic-notes/dreamer-rssm.png" alt="The RSSM unrolled over three steps: an encoder maps each input x_t to a stochastic state z_t, a recurrent state h_t carries information forward using the action a_t, and a decoder reconstructs x_t from the model state" loading="lazy" />

The model state is the concatenation of a deterministic recurrent state $h_t$ and a stochastic representation $z_t$. $h_t$ summarizes
the past but cannot express uncertainty, while $z_t$ is a compact code of the current observation. The encoder gives a posterior $q(z_t \mid h_t, x_t)$
that captures the new information in the observation, and the dynamics predictor gives a prior $p(\hat{z}_t \mid h_t)$ over possible
next states.

Before Dreamer V1-V4, PlaNet used online trajectory optimization with a Gaussian RSSM. Dreamer V1 also used a Gaussian RSSM, Dreamer V2 and V3 used a categorical RSSM, and Dreamer V4 uses a transformer.
Broadly, model learning learns to predict which observations and rewards are plausible given an action and observation history. Behaviour learning, meanwhile, learns which actions produce high return under a learned model.
The two, while similar, have different problems - a model can predict well but yield a policy that chooses ineffective actions, while behaviour policies can learn to exploit errors in the model that don't transfer into the real world.
Unlike PlaNet, Dreamer consolidates the cost of trajectory optimization into a single network forward pass.

We use the following convention throughout: at time $t$, the agent sees $x_t$, has just received reward $r_t$ from action $a_{t-1}$, forms a model state $s_t$, and chooses $a_t$. The environment then returns $(x_{t+1},r_{t+1},c_{t+1})$. Here $c_{t+1}=0$ means the transition terminates the task; otherwise it is 1. This convention makes formulating the training problem for a reward head on $s_{t+1}$ natural.

$$
x_t \longrightarrow s_t
\xrightarrow{a_t} s_{t+1}
\longrightarrow (x_{t+1},r_{t+1},c_{t+1}).
$$

| Symbol | Meaning |
|---|---|
| $x_t,a_t,r_t,c_t$ | Observation, outgoing action, arriving reward, continuation label. |
| $h_t,z_t,s_t$ | Deterministic memory, stochastic latent, full RSSM state $s_t=(h_t,z_t)$. |
| $q_\phi(z_t\mid h_t,x_t)$ | Observation-informed posterior (recognition model). |
| $p_\phi(z_t\mid h_t)$ | Predictive prior, available without the current observation. |
| $\phi,\theta,\psi$ | World-model, actor, and critic parameters. |
| $\pi_\theta(a_t\mid s_t),\,v_\psi(s_t)$ | Action distribution and expected future return. |
| $\gamma,\lambda,H$ | Discount factor, return mixing coefficient, imagination horizon. |
| $\operatorname{sg}(u)$ | Same forward value as $u$, but zero derivative through this occurrence. |
| $B,T,N,K$ | Replay batch size, sequence length, latent factors, classes per factor. |

The objective of a policy is expected discounted reward:

$$
J(\theta)=
\mathbb{E}\!\left[
\sum_{k=0}^{\infty}
\gamma^k
\left(\prod_{j=1}^{k}c_{t+j}\right)
r_{t+k+1}
\right].
$$

Training of Dreamer has two connected components:
1. Fit the world model to recorded trajectories
2. Use multi-step trajectories to train the actor and the critic.

Let's delve into both. In this note, we specifically focus on Dreamer V3.

<figure>
  <img src="/notes/topic-notes/dreamer-rssm-step.svg" alt="One RSSM observation step: previous state and action update recurrent memory, which feeds the prior and observation-informed posterior. A posterior sample and recurrent memory form the state used by the prediction heads. A dashed arrow marks the KL comparison." loading="lazy" />
</figure>

## Training the World Model

Dreamer V1-V3 used a Recurrent State Space Model (RSSM) for its world model, a recurrent network architecture that is able to both capture representations of observation and action
history along with a multimodal belief over the current state.

The RSSM's state is composed of $h_t$, which represents an encoding of the action and observation history, along with $z_t$, a latent sample of a learned representation of the posterior $q_\phi$. The observation encoder is denoted $e_\phi$.

Training occurs in the following steps. First, sample a real trajectory from replay. The observations, actions, rewards, and continuation labels in this part were actually recorded from the environment:

1. **Propogate memory:**

   $$
   h_t=f_\phi(h_{t-1},z_{t-1},a_{t-1}).
   $$

2. **Compute the posterior:**

   $$
   z_t\sim q_\phi\!\left(z_t\mid h_t,e_\phi(x_t)\right).
   $$

   The full state is now $s_t=(h_t,z_t)$. We evaluate the world model losses here, at the observation-informed state. The observation decoder is compared against the recorded $x_t$, the reward head against the recorded $r_t$, and the continuation head against the recorded $c_t$. The prior $p_\phi(z_t\mid h_t)$ is also compared with the posterior distribution through the KL losses.

   I go over a numerical example of how to conduct forward passes and backpropogation through the categorical sampling of the latent in the Appendix.

3. **Propogate memory:**

   $$
   h_{t+1}=f_\phi(h_t,z_t,a_t).
   $$

   Here $a_t$ is the next recorded action. Repeat over the sequence and aggregate the losses to update the world-model parameters $\phi$.

The observation therefore reaches deterministic memory along the path

$$
x_t\longrightarrow e_\phi(x_t)\longrightarrow z_t\longrightarrow h_{t+1}.
$$

The posterior network $q_\phi$ is trained partly through the observation decoder, which reconstructs the observation from the latent state $h_t,z_t$. The reconstruction loss compares this prediction with the actual observation, and its gradients update both the decoder and the posterior network. Meanwhile, the prior $p_\phi$ is trained to match the observation-informed posterior $q_\phi$. The posterior is also regularized toward the prior, encouraging a representation that remains informative about the observation while being predictable from history and actions.

The prediction losses have the form

$$
\mathcal L_{\mathrm{pred},t}
=-\log p_\phi(x_t\mid s_t)
-\log p_\phi(r_t\mid s_t)
-\log p_\phi(c_t\mid s_t).
$$

Each $p_\phi$ here denotes the relevant output head, rather than the latent prior. In V3, reward prediction uses a two-hot cross-entropy target, continuation uses binary cross-entropy, and observation reconstruction uses the loss appropriate to the input modality.

Writing $q_t=q_\phi(z_t\mid h_t,e_\phi(x_t))$ and $p_t=p_\phi(z_t\mid h_t)$, the two KL branches are

$$
\begin{aligned}
\mathcal L_{\mathrm{dyn},t}
&=\max\!\left(1,\operatorname{KL}[\operatorname{sg}(q_t)\Vert p_t]\right),\\
\mathcal L_{\mathrm{rep},t}
&=\max\!\left(1,\operatorname{KL}[q_t\Vert\operatorname{sg}(p_t)]\right).
\end{aligned}
$$

These two terms are constructed because of the following:
1. The $max(1, \cdot)$ allows for some disagreement between the prior and posterior without a penalty gradient, since the posterior learning
more accurate outcomes also benefits the actor and critic training.
2. While we could have a single term $\max\!\left(1,\operatorname{KL}[q_t\Vert p_t]\right)$, keeping them separate permits the objective to weigh divergence
between the two learned distributions separately, putting more pressure on the prior to match the posterior than vice versa.

The world-model loss then averages $\mathcal L_{\mathrm{pred}}+\mathcal L_{\mathrm{dyn}}+0.1\mathcal L_{\mathrm{rep}}$ over replay batch and time.

## Training the Actor and Critic

Imagination lets Dreamer learn from simulated experience, reducing the need for real environment interactions and therefore improving sample efficiency. The actor learns which actions to take while the critic estimates the future return from a state when following that actor. These updates alternate with world-model training throughout learning, but the world model is fixed during each behaviour (actor+critic) update. The losses below follow Dreamer V3.

1. **Generate an imagined trajectory**

   We start from an observation-informed state $s_t$ inferred from real replay, detach it from the world-model training graph, and call it $\hat s_0=\operatorname{sg}(s_t)$. Here, a hat indicates an imagined quantity (similar to state *estimate* in controls), $k$ counts imagination steps, and $H$ is the rollout horizon. The different indices may be confusing, but what we're saying is to take the state at real trajectory time $t$, and use it as the starting state of imagination.

   At each step, the actor samples an action and the world model predicts its consequence:

   $$
   \begin{aligned}
   \hat a_k&\sim\pi_\theta(\cdot\mid\hat s_k),\\
   \hat h_{k+1}&=f_\phi(\hat h_k,\hat z_k,\hat a_k),\\
   \hat z_{k+1}&\sim p_\phi(\cdot\mid\hat h_{k+1}),\\
   \hat s_{k+1}&=(\hat h_{k+1},\hat z_{k+1}).
   \end{aligned}
   $$

   There is no new observation from the true environment here, so the latent comes from the prior (this is what we train the prior for). At $\hat s_{k+1}$, the reward head predicts the arriving reward $\hat r_{k+1}$ and the continuation head predicts the probability $\hat c_{k+1}$ that the episode continues. Repeat for $H$ transitions:

   $$
   \hat s_0\xrightarrow{\hat a_0}\hat s_1
   \xrightarrow{\hat a_1}\cdots
   \xrightarrow{\hat a_{H-1}}\hat s_H.
   $$

   The critic evaluates each state, producing $v_k=v_\psi(\hat s_k)$ for $k=0,\ldots,H$. Each value estimates future return, and the final state
   is the one where imagination stops.

2. **Forming the return target**

   The critic is trained by bootstrapping. We need a training target $G_k$ estimating how much discounted reward follows each state. Beyond the rollout, we use the critic's estimate:

   $$
   G_H=v_H.
   $$

   Then we work backward, from $k=H-1$ to $0$:

   $$
   G_k=\hat r_{k+1}+\gamma\hat c_{k+1}
   \left[(1-\lambda)v_{k+1}+\lambda G_{k+1}\right].
   $$

   Going term by term:

   - $\hat r_{k+1}$ is the predicted reward from the next transition.
   - $\gamma$ discounts rewards further into the future; $\hat c_{k+1}$ gates the future contribution by continuation probability.
   - $v_{k+1}$ estimates the remaining return directly from the next state.
   - $G_{k+1}$ uses more of the imagined trajectory. The mixing parameter $\lambda\in[0,1]$ balances these two estimates.

   With $\lambda=0$, the target uses one predicted reward and the next critic value. With $\lambda=1$, it uses all remaining imagined rewards and the final critic value. Intermediate choices give $\lambda$-returns, and Dreamer V3 uses $\lambda=0.95$ by default. This means the training target
   mixes 5% of the critic value with 95% of the return target, which relies on the critic at the terminal state of the imagination and largely on the world model's reward head before the terminal state.

3. **Training the critic**

   The basic task is to bring $v_\psi(\hat s_k)$ closer to $G_k$. Conceptually, a squared-error critic would minimize $(v_\psi(\hat s_k)-\operatorname{sg}(G_k))^2$.

   V3 instead predicts a probability distribution $P_\psi(b_i\mid\hat s_k)$ over fixed, exponentially spaced return bins $b_i$. Its scalar value is the probability-weighted mean:

   $$
   v_\psi(\hat s_k)=\sum_i b_i\,P_\psi(b_i\mid\hat s_k).
   $$

   Convert the target into $y_k=\operatorname{twohot}(\operatorname{sg}(G_k))$: place weight on the two neighboring bins, with more weight on the closer one. For example, a target of 3 between bins 2 and 6 gets weights $0.75$ and $0.25$.

   Later imagined states receive less weight if they are unlikely to be reached before termination. Define discounted continuation weights

   $$
   w_0=1,\qquad w_k=\prod_{j=1}^{k}\gamma\hat c_j.
   $$

   The main critic loss is the cross-entropy between the target bin weights and predicted probabilities:

   $$
   \mathcal L_{V,\mathrm{imag}}
   =-\mathbb E\sum_{k=0}^{H-1}\operatorname{sg}(w_k)
   \sum_i y_{k,i}\log P_\psi(b_i\mid\operatorname{sg}(\hat s_k)).
   $$

   Here $i$ indexes bins, $k$ indexes rollout steps, and $\mathbb E$ denotes averaging over sampled starting states and rollouts. Minimizing this loss puts more predicted probability on bins supported by the return target.

   You may ask - why do we need probability bins over training on the target directly? That's a good question. Recall that Dreamer is intended to be easily
   ported to new domains, and different domains may have drastically different return magnitudes. By using binning, we make the training less sensitive to
   reward magnitudes.

   V3 also stabilizes the critic with a penalty toward a slowly averaged critic's predictions and an auxiliary replay-value loss, weighted by $0.3$. The latter combines real replay rewards with imagined return estimates at replay states, but the equation above shows the main imagination loss.

4. **Training the actor**

   The advantage of an action taken by the actor is the return from the taken action minus the value of being in the origin state as estimated by the critic:

   $$
   A_k=G_k-v_k.
   $$

   If $G_k=8$ and $v_k=5$, the sampled action has advantage $3$: its sampled imagined outcome was better than the baseline.

   To control update scale, define

   $$
   \widetilde A_k=\frac{A_k}{\max(1,S)},
   $$

   where $S$ is an exponentially smoothed estimate of the 95th-minus-5th percentile range of imagined returns. The denominator scales down large advantages without amplifying small ones.

   The actor loss is

   $$
   \begin{aligned}
   \mathcal L_\pi=-\mathbb E\sum_{k=0}^{H-1}\operatorname{sg}(w_k)\Big[\,
   &\operatorname{sg}(\widetilde A_k)
   \log\pi_\theta(\hat a_k\mid\hat s_k)\\
   &+\eta\,\mathcal H[\pi_\theta(\cdot\mid\hat s_k)]\,\Big].
   \end{aligned}
   $$

   The sampled actions and states are treated as fixed inputs in this V3 update. The terms mean:

   - $\log\pi_\theta(\hat a_k\mid\hat s_k)$ is the log probability (or log density for continuous actions) the actor assigns to the sampled action. With the leading minus sign, minimizing the loss increases it for positive advantages and decreases it for negative ones.
   - $\mathcal H[\pi_\theta]$ is the policy's entropy. Its positive coefficient $\eta$ inside the brackets rewards maintaining exploration.
   - $w_k$ is the same discounted continuation weight used above.

## Inference

After training, the agent receives real observations during execution and uses the posterior. The observation encoder is used during deployment too. With the learned parameters fixed, each step is:

1. **Receive $x_t$ and update memory** using the previous inferred state and the action actually taken:

   $$
   h_t=f_\phi(h_{t-1},z_{t-1},a_{t-1}).
   $$

2. **Encode the observation and infer the current latent:**

   $$
   z_t\sim q_\phi\!\left(z_t\mid h_t,e_\phi(x_t)\right).
   $$

3. **Choose an action with the actor:**

   $$
   a_t\sim\pi_\theta(\cdot\mid h_t,z_t).
   $$

4. **Execute $a_t$ in the environment.** Receive $x_{t+1}$, $r_{t+1}$, and $c_{t+1}$; carry $(h_t,z_t,a_t)$ into the next step. At a new episode, reset the recurrent carry and previous-action input according to the implementation.

The observation encoder and posterior remain active during real-world execution because fresh observations are available. The observation decoder, reward predictor, and critic are not used during inference.

## Appendix

1. **How do we get gradients through categorical sampling in the RSSM?**

   A categorical sample from the categorical representation of the posterior is discrete. Ordinary backpropagation cannot differentiate through the choice of category. DreamerV3 uses a straight-through estimator, where the forward pass uses a sampled one-hot vector, while the backward pass follows the probabilities that generated it. This lets reconstruction and other prediction losses train the posterior through its sampled latent. Let's work through an example to see how it works.

   Consider one three-category factor in the posterior. Let its logits be $\ell$, with probabilities

   $$
   p=\operatorname{softmax}(\ell)=[0.1,\;0.7,\;0.2].
   $$

   Here $p$ denotes this probability vector (note this example omits V3's 1% uniform mixing). Suppose sampling selects category 2:

   $$
   z_{\mathrm{sample}}=[0,\;1,\;0].
   $$

   Construct the latent passed to the decoder as

   $$
   \boxed{z=p+\operatorname{sg}(z_{\mathrm{sample}}-p)}.
   $$

   **Forward pass.** Stop-gradient does not change numerical values, so

   $$
   z=[0.1,\;0.7,\;0.2]+[-0.1,\;0.3,\;-0.2]
   =[0,\;1,\;0].
   $$

   The observation decoder then sees this sample, and losses are evaluated relative to it.

   **Backward pass.** The stopped term contributes no derivative, leaving

   $$
   \frac{\partial z}{\partial p}=I.
   $$

   Thus the downstream gradient passes unchanged from $z$ to $p$, then passes through the softmax to the logits. The forward value is hard, but the backward path is differentiable.

   For a concrete reconstruction example, use a toy scalar decoder

   $$
   \hat x=[1,\;2,\;4]\,z,\qquad
   x=3,\qquad L=\tfrac12(\hat x-x)^2.
   $$

   Treat $z$ as a column vector here. Our sample gives $\hat x=2$ and $L=0.5$. The decoder sends back

   $$
   \nabla_z L=(\hat x-x)[1,\;2,\;4]
   =[-1,\;-2,\;-4].
   $$

   The straight-through rule gives the same gradient $g=\nabla_p L$. Using the softmax derivative,

   $$
   \frac{\partial L}{\partial\ell_i}
   =p_i\left(g_i-\sum_jp_jg_j\right).
   $$

   Since $\sum_jp_jg_j=-2.3$, the logit gradient is

   $$
   \nabla_\ell L
   =[0.1(1.3),\;0.7(0.3),\;0.2(-1.7)]
   =[0.13,\;0.21,\;-0.34].
   $$

   Gradient descent subtracts this gradient, lowering the first two logits and raises the third. In this toy example, the backward signal pushes toward a higher decoder output. That signal then propagates into the posterior network's parameters and the decoder also receives its own parameter gradients.

   In PyTorch, this looks like:

   ```python
   probs = logits.softmax(dim=-1)
   sample = torch.distributions.OneHotCategorical(probs=probs).sample()
   z = probs + (sample - probs).detach()
   ```

   Note that this is a biased gradient approximation, and not the exact derivative of categorical sampling or a guarantee that every update improves the expected loss. The numerical gradient above is the surrogate gradient chosen by the estimator. The prior–posterior KL loss compares distributions directly, so it does not need this estimator to differentiate through a sample.
