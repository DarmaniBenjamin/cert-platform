---
key: 11.6
title: AI and Machine Learning in Network Operations
description: The difference between machine learning, predictive AI and generative AI, and how each is used to monitor, troubleshoot and run networks.
lab: none
labTasks: all
objectives: 6.4
---

## The Terms

### AI, machine learning, predictive and generative

- **Artificial intelligence (AI)**: the broad idea of software doing tasks that normally need human judgement.
- **Machine learning (ML)**: a kind of AI that learns patterns from **data** instead of following rules a person wrote. Show it months of interface statistics and it learns what "normal" looks like for each link.
- **Predictive AI**: uses ML on historical and live data to **forecast or classify**: "this link will be full in three weeks", "this is unusual", "this access point will probably fail".
- **Generative AI**: creates **new content**, such as text, configurations or code, from a prompt. Large language models (**LLMs**) are generative AI.

? [l116-ml] What kind of AI learns patterns from data rather than following hand-written rules? = machine learning | ml

? [l116-gen] Which type of AI creates new content, such as a configuration, from a prompt?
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

? [l116-baseline] What does an ML system learn first so it can spot anomalies?
( ) The vendor of each device
(x) A baseline of normal behaviour
( ) The administrator's password
( ) The default configuration

? [l116-predict] Warning that a WAN link will reach capacity next month is an example of which type of AI? = predictive | predictive ai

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

? [l116-care] What should an engineer do with a configuration written by a generative AI assistant?
( ) Apply it directly to production; AI is always correct
(x) Review and test it before applying it
( ) Ignore it; AI can't write configurations
( ) Send it to the vendor for approval first

## AI and Automation Together

### Toward self-managing networks

Put AI together with the automation from this module and you get networks that can increasingly look after themselves: telemetry feeds ML, ML spots a problem and suggests a fix, and an automation tool applies it, with an engineer approving the change. This is sometimes called **AIOps** or **intent-based networking**: you state the intent, and the system works to keep the network matching it.

## Lesson Summary

### What to remember

- **ML** learns from data; **predictive AI** forecasts and spots anomalies; **generative AI** creates new content (text, configs, code).
- Predictive uses: baselines and anomaly detection, capacity forecasting, root-cause analysis, security, Wi-Fi optimisation.
- Generative uses: plain-language questions, drafting configurations and scripts, explaining logs and configs.
- Always review and test AI output; keep a human in the loop; protect sensitive data.
