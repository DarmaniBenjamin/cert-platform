---
key: 14.3
title: AI and Agentic AI in Network Operations
description: Machine learning, predictive AI and generative AI, then agentic AI - assistants that plan and take actions with tools - and the guardrails that keep them safe in network operations.
lab: none
labTasks: all
objectives: 5.1
---

## The Terms

### AI, machine learning, predictive and generative

- **Artificial intelligence (AI)**: the broad idea of software doing tasks that normally need human judgement.
- **Machine learning (ML)**: a kind of AI that learns patterns from **data** instead of following rules a person wrote. Show it months of interface statistics and it learns what "normal" looks like for each link.
- **Predictive AI**: uses ML on historical and live data to **forecast or classify**: "this link will be full in three weeks", "this is unusual", "this access point will probably fail".
- **Generative AI**: creates **new content**, such as text, configurations or code, from a prompt. Large language models (**LLMs**) are generative AI.

? [l143-ml] What kind of AI learns patterns from data rather than following hand-written rules? = machine learning | ml

? [l143-gen] Which type of AI creates new content, such as a configuration, from a prompt?
( ) Predictive AI
(x) Generative AI
( ) Rule-based AI
( ) Supervised routing

## Predictive AI in the Network

### From data to insight

Networks produce huge amounts of data: interface counters, syslog, NetFlow, wireless client data, telemetry streamed every few seconds. No team can watch all of it. ML and predictive AI help by:

- **Baselining and anomaly detection**: learning normal behaviour for each device and time of day, then flagging what's unusual (a switch port suddenly sending ten times its normal traffic, a spike in failed Wi-Fi logins).
- **Predicting problems**: forecasting when a link will run out of capacity, or spotting the signs of a failing optic or power supply before it fails.
- **Finding the root cause**: correlating thousands of events to point at the one that matters ("120 clients can't connect because the DHCP server on VLAN 30 stopped answering").
- **Security**: spotting behaviour that doesn't fit, such as a printer suddenly talking to an unknown server, which could mean it has been compromised.
- **Wireless optimisation**: adjusting channels and power across access points based on what the clients actually experience.

Cisco examples: **AI Network Analytics** and assurance in **Catalyst Center**, and the AI features in **Meraki** and **ThousandEyes**.

? [l143-baseline] What does an ML system learn first so it can spot anomalies?
( ) The vendor of each device
(x) A baseline of normal behaviour
( ) The administrator's password
( ) The default configuration

? [l143-predict] Warning that a WAN link will reach capacity next month is an example of which type of AI? = predictive | predictive ai

## Generative AI in the Network

### Assistants for engineers

Generative AI, usually an **AI assistant** built on an LLM, helps network engineers by:

- **Answering questions in plain language**: "Which switches in the Brooklyn office have ports in err-disabled?"
- **Writing configurations and scripts**: a first draft of an ACL, an Ansible playbook or a Python script.
- **Explaining**: summarising a long log, explaining what a configuration does, or translating CLI output into a clear description.
- **Documentation**: drafting change requests and describing network diagrams.

Cisco calls its assistant the **Cisco AI Assistant**, built into products such as Catalyst Center and Meraki.

### Use it with care

Generative AI can sound confident and still be **wrong**: an LLM can invent a command that doesn't exist, or produce an ACL with the lines in the wrong order. Treat its output like a draft from a new colleague:

- **Review** every configuration before it's applied, and test it in a lab first.
- Keep a **human in the loop** for changes to production.
- Don't paste **sensitive data** (passwords, keys, customer details) into public AI tools.

? [l143-care] What should an engineer do with a configuration written by a generative AI assistant?
( ) Apply it directly to production; AI is always correct
(x) Review and test it before applying it
( ) Ignore it; AI can't write configurations
( ) Send it to the vendor for approval first

## Agentic AI

### From answering to acting

A generative AI **assistant** answers: you ask, it replies with text, and you decide what to do. An **AI agent** goes further: given a **goal**, it **plans** the steps, **uses tools** to carry them out, looks at the results, and decides what to do next, looping until the goal is met or it needs a human.

In network operations, an agent's tools are the same ones you use: read-only show commands, the controller's API, the ticketing system, the monitoring platform, and sometimes configuration changes. A troubleshooting agent might work like this:

```walkthrough An AI agent investigates "Branch 12 users can't reach the CRM"
devices: TICKET | AGENT | DSW1 | R12 | ENGINEER
---
at: TICKET > AGENT
title: A ticket arrives with a goal
Goal: Find out why Branch 12 users can't reach the CRM
text: The agent is given the goal and a set of allowed tools, not a script of exact steps.
---
at: AGENT > DSW1
title: It plans and runs a read-only check
Tool: show interfaces status, show logging
text: The agent decides the access layer is a sensible first place to look. Read-only commands carry no risk.
---
at: AGENT > R12
title: It follows the evidence to the branch router
Tool: show ip route 10.50.0.0, ping 10.50.0.10 source g0/0
Finding: no route to 10.50.0.0/16; the default route is missing since 02:14
text: It reasons over the results, just as you would, and narrows the problem to one device and one change.
---
at: AGENT > ENGINEER
title: It proposes a fix and asks for approval
Proposal: Restore ip route 0.0.0.0 0.0.0.0 203.0.113.1 on R12
text: Changes to production go to a human first. The agent includes its evidence so the engineer can check its reasoning.
---
at: ENGINEER > AGENT
title: Approved: the agent applies and verifies
Tool: configure R12, then ping 10.50.0.10 from the branch
text: The agent records what it did in the ticket. Every action is logged, so it can be audited and rolled back.
```

### Guardrails

Because an agent **acts**, mistakes cost more than a wrong answer from a chatbot. Teams keep agents safe with:

- **Least privilege**: start with **read-only** tools; give change permissions only where needed.
- **Human in the loop**: an engineer **approves** changes to production before they're made.
- **Scope limits**: which devices, which commands, which hours (for example, only during a change window).
- **Logging and audit**: every tool call and decision is recorded.
- **Verification and rollback**: the agent checks its change worked and can undo it.

Put together with the automation in this module, AI moves networks towards **AIOps** and **intent-based networking**: you state the intent, and the system works to keep the network matching it, with engineers setting policy and approving the changes that matter.

? [l143-agent] What makes an AI agent different from a generative AI chatbot?
( ) It only answers questions about networking
(x) It plans steps and uses tools to take actions towards a goal
( ) It never makes mistakes
( ) It can only read logs

? [l143-guardrail] An AI agent can troubleshoot the network. Which guardrail keeps it from making an unreviewed change to production? = human in the loop | approval | human approval | an engineer approves changes

## Lesson Summary

### What to remember

- **ML** learns from data; **predictive AI** forecasts and spots anomalies; **generative AI** creates new content (text, configs, code).
- Predictive uses: baselines and anomaly detection, capacity forecasting, root-cause analysis, security, Wi-Fi optimisation.
- Generative uses: plain-language questions, drafting configurations and scripts, explaining logs and configs.
- Always review and test AI output; keep a human in the loop; protect sensitive data.
- **Agentic AI** pursues a **goal**: it plans, uses **tools** (show commands, APIs, tickets), checks results and loops.
- Guardrails: **least privilege** (read-only first), **human approval** for changes, scope limits, logging, verification and rollback.
