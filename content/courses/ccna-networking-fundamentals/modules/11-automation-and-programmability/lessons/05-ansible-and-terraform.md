---
key: 11.5
title: Configuration Management with Ansible and Terraform
description: How configuration management tools push the desired configuration to many devices, and what sets Ansible and Terraform apart.
lab: none
labTasks: all
objectives: 6.6
---

## Configuration Management

### Describe it once, apply it everywhere

**Configuration management** tools keep many devices in a known, standard configuration. You write down the desired state in files (kept in Git), and the tool connects to the devices and makes them match. Run it again tomorrow and it only changes what has drifted.

Two ideas come up again and again:

- **Declarative vs procedural**: a **declarative** tool lets you describe the **end result** ("VLAN 30 named VOICE exists on every access switch"); the tool works out the steps. A **procedural** (imperative) approach lists the **steps** in order.
- **Idempotent**: running the same automation once or ten times gives the same result. If VLAN 30 already exists, the tool doesn't create it again or report a change. This makes it safe to run repeatedly.

? [l115-idem] What is it called when running the same automation many times gives the same result as running it once? = idempotent | idempotence | idempotency

? [l115-decl] A file that says "VLAN 30 must exist" and lets the tool work out how is which style?
(x) Declarative
( ) Procedural
( ) Imperative
( ) Manual

### Push and pull

- **Agentless push**: a central server connects out to each device (usually over **SSH** or an API) and pushes changes. Nothing extra is installed on the devices, which suits network gear well.
- **Agent-based pull**: each managed system runs an **agent** that regularly asks a central server for its configuration. Older tools for servers, such as **Puppet** and **Chef**, work this way.

![Agentless Ansible pushing over SSH compared with agents pulling their configuration](media/ccna-ansible.svg)

## Ansible

### Agentless, YAML playbooks

**Ansible** (from Red Hat) is the most common tool for network configuration:

- **Agentless**: it connects over **SSH** (or NETCONF, or an API). Nothing is installed on the router or switch.
- **Push model**: you run it from a control node (a Linux machine or your laptop).
- Written in **Python**, configured with **YAML**.
- An **inventory** file lists the devices and groups them (for example `access_switches`).
- A **playbook** lists **tasks** to run against a group, using **modules** (for Cisco IOS, modules such as `cisco.ios.ios_vlans` and `ios_config`).

A short playbook that makes sure VLAN 30 exists on every access switch:

```cli
- name: Standard VLANs
  hosts: access_switches
  gather_facts: no
  tasks:
    - name: VLAN 30 for voice
      cisco.ios.ios_vlans:
        config:
          - vlan_id: 30
            name: VOICE
        state: merged
```

Run it with `ansible-playbook vlans.yml`. On switches that already have VLAN 30 named VOICE, Ansible reports **ok** (no change); on the others it reports **changed**.

? [l115-ansible-conn] How does Ansible usually connect to network devices?
( ) Through an agent installed on each switch
(x) Over SSH, without an agent
( ) Over SNMP traps
( ) Through a console cable

? [l115-playbook] What is the YAML file that lists Ansible's tasks called? = playbook | a playbook

## Terraform

### Infrastructure as code for whole environments

**Terraform** (from HashiCorp) is also declarative and agentless, but it's built mainly to **create and manage infrastructure**, especially in the **cloud**: virtual networks, subnets, firewalls, VMs, load balancers. It talks to each platform's API through **providers** (AWS, Azure, Google Cloud, Cisco ACI, Meraki and many more).

- Files use **HCL** (HashiCorp Configuration Language).
- Terraform keeps a **state file** recording what it built, so it can compare the desired configuration with what exists.
- The workflow: `terraform plan` shows exactly what it will add, change or destroy; `terraform apply` does it.

```cli
resource "aws_vpc" "branch" {
  cidr_block = "10.20.0.0/16"
}
```

? [l115-tf-state] What does Terraform use to remember what it has already built? = state file | a state file | state

? [l115-tf-plan] Which Terraform command shows the changes before making them?
(x) terraform plan
( ) terraform apply
( ) terraform push
( ) terraform playbook

### Ansible or Terraform?

A rough rule: **Terraform builds** the infrastructure (provisioning cloud networks and devices), **Ansible configures** what's inside it (VLANs, routing, ACLs on existing devices). Many teams use both. Both are agentless and declarative, and both keep their files in Git.

## Lesson Summary

### What to remember

- Configuration management keeps devices in a desired state from files in version control.
- **Declarative**: describe the result. **Idempotent**: safe to run again and again.
- Agentless push (Ansible, Terraform) vs agent-based pull (Puppet, Chef).
- **Ansible**: Python, **YAML playbooks**, inventory, modules, connects over **SSH**, great for device configuration.
- **Terraform**: **HCL**, providers, **state file**, `plan` then `apply`, great for provisioning cloud infrastructure.
