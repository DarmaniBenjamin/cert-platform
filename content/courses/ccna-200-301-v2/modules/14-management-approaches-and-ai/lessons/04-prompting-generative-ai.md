---
key: 14.4
title: Writing Prompts for Network Operations
description: How to choose and write a good prompt for a generative AI system - classify the data first, then give a persona, clear instructions, context and the output format you need - with examples for configurations, logs and documentation.
lab: none
labTasks: all
objectives: 5.2
---

## Why the Prompt Matters

### Same model, different answers

A generative AI system answers the question it's given, not the one you meant. "Fix my OSPF" gets a generic list of OSPF tips. A prompt that says which routers, what the symptom is, what you've already checked and what kind of answer you want gets something you can use. The v2.0 exam asks you to **select** the better prompt, judged on four things:

1. **Data classification**: is it safe to put this data into this AI system?
2. **Persona**: who should the AI act as?
3. **Instructions**: what exactly should it do, with which constraints?
4. **Output format**: what shape should the answer take?

## 1. Classify the Data First

### Before you paste anything

Organisations label data by how sensitive it is, typically **public**, **internal**, **confidential** and **restricted**. The label decides which AI tools may see it. A public AI service may keep prompts or use them for training; an approved enterprise AI system inside your organisation may be allowed to see internal data.

Network data that usually counts as **confidential or restricted**:

- **Passwords, secrets and keys**: `enable secret`, SNMP communities, pre-shared VPN keys, TACACS+ and RADIUS keys, API tokens.
- **Full configurations** of production devices (they contain all of the above).
- **Customer and employee data**: names, MAC addresses tied to people, addresses in logs.
- **Network diagrams and public IP addressing** of security devices.

Before sharing, **sanitise**: remove or replace secrets and identifying details. `show running-config` piped through your own filter, or replacing `secret 9 $9$...` with `secret <removed>`, keeps the structure the AI needs without the risk.

? [l144-classify] An engineer wants a public AI chatbot to explain a production router's full running configuration. What should happen first?
( ) Nothing: the chatbot doesn't store data
(x) Check the data's classification and remove secrets, keys and identifying details, or use an approved internal AI tool
( ) Paste only the first half of the configuration
( ) Convert the configuration to JSON

## 2. Give It a Persona

### Who should answer?

A **persona** sets the expertise, the vocabulary and the level of detail. "You are a senior network engineer who specialises in Cisco IOS XE routing" gets you a different answer from "You are a teacher explaining to a new help-desk technician". Choose the persona for the reader of the answer, not just for the topic.

## 3. Write Clear Instructions

### Task, context, constraints

Good instructions say:

- **The task**: "Find the most likely reason OSPF isn't forming an adjacency between R1 and R2."
- **The context**: platform and version, the topology, the symptom, what you've already checked, the relevant (sanitised) output.
- **Constraints**: "Use only commands available on IOS XE 17.9", "Don't suggest changes to R1", "If you're not sure, say so and tell me what to check".
- **Examples** of what you want, if you have them.

Ask for one job per prompt. "Troubleshoot OSPF, write the change request and email the customer" mixes three tasks and does each worse.

## 4. Ask for an Output Format

### Make the answer usable

Say what you'll do with the answer, and ask for that shape:

- A **numbered list** of checks in order.
- A **table** with columns you name.
- **Configuration only**, in a code block, ready to paste into a lab.
- **JSON** or **YAML** for a script or an Ansible playbook to read.
- A **three-sentence summary** for a manager.

## Putting It Together

### A weak and a strong prompt

| | Prompt |
|---|---|
| Weak | "Why is OSPF broken? Here's my config: (pastes the full running config with secrets)" |
| Strong | "You are a senior Cisco network engineer (**persona**). R1 and R2 (IOS XE 17.9) are directly connected on 10.0.12.0/30 but show no OSPF neighbours. Below is the sanitised output of show ip ospf interface g0/1 from both routers (**context**, **classified and sanitised**). Find the most likely cause; if there's more than one, list them in order of likelihood (**instructions**). Answer as a table with columns Cause, Evidence, Command to confirm, and Fix (**output format**)." |

The strong prompt protects the data, sets the expertise, narrows the task and makes the answer easy to check. And whatever comes back is still a **draft**: verify it against the device and test changes in a lab before production.

? [l144-format] Which part of a prompt does "Answer as a table with columns Cause, Evidence and Fix" provide?
( ) Persona
( ) Data classification
(x) Output format
( ) Context

? [l144-persona] Which part of a prompt is "You are a senior network engineer specialising in wireless"? = persona | the persona

? [l144-best] Which prompt is most likely to get a useful, safe answer about a syslog flood?
( ) "What does this mean?" followed by the raw log with usernames and public IPs
( ) "Fix my network."
(x) "You are a network operations analyst. Summarise the sanitised syslog lines below from switch ASW3 (IOS 15.2): group them by message type, give each group's severity and likely cause, and return a table."
( ) "Write me everything you know about syslog."

## Lesson Summary

### What to remember

- Judge a prompt on **data classification**, **persona**, **instructions** and **output format**.
- **Classify** before sharing: secrets, full configs and personal data stay out of public AI tools; **sanitise** or use an approved internal system.
- **Persona** sets the expertise and level; **instructions** give the task, context and constraints, one job at a time; **output format** makes the answer usable.
- AI output is a **draft**: verify and test it before it reaches production.
