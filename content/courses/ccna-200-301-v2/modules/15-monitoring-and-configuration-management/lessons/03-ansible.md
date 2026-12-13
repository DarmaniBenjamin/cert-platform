---
key: 15.3
title: Running Commands and Configuration with Ansible
description: How configuration management tools work, then use Ansible to run show commands across many devices at once, read the results, push configuration, and know when Terraform fits better.
lab: none
labTasks: all
objectives: 5.5
---

## Configuration Management

### Describe it once, apply it everywhere

**Configuration management** tools keep many devices in a known, standard configuration. You write down the desired state in files (kept in Git), and the tool connects to the devices and makes them match. Run it again tomorrow and it only changes what has drifted.

Two ideas come up again and again:

- **Declarative vs procedural**: a **declarative** tool lets you describe the **end result** ("VLAN 30 named VOICE exists on every access switch"); the tool works out the steps. A **procedural** (imperative) approach lists the **steps** in order.
- **Idempotent**: running the same automation once or ten times gives the same result. If VLAN 30 already exists, the tool doesn't create it again or report a change. This makes it safe to run repeatedly.

? [l153-idem] What is it called when running the same automation many times gives the same result as running it once? = idempotent | idempotence | idempotency

? [l153-decl] A file that says "VLAN 30 must exist" and lets the tool work out how is which style?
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

? [l153-ansible-conn] How does Ansible usually connect to network devices?
( ) Through an agent installed on each switch
(x) Over SSH, without an agent
( ) Over SNMP traps
( ) Through a console cable

? [l153-playbook] What is the YAML file that lists Ansible's tasks called? = playbook | a playbook

### Running commands on many devices

The v2.0 exam asks you to **run commands** with Ansible, and that's the easiest place to start: it changes nothing. You need an **inventory** and a playbook that uses the `cisco.ios.ios_command` module.

The inventory (`inventory.ini`) lists the devices and how to reach them:

```cli
[access_switches]
asw1 ansible_host=10.10.0.11
asw2 ansible_host=10.10.0.12

[access_switches:vars]
ansible_network_os=cisco.ios.ios
ansible_connection=ansible.netcommon.network_cli
ansible_user=netadmin
```

The playbook (`show-version.yml`) runs two show commands on every switch in the group and prints what came back:

```cli
- name: Collect versions and trunks
  hosts: access_switches
  gather_facts: no
  tasks:
    - name: Run show commands
      cisco.ios.ios_command:
        commands:
          - show version | include Version
          - show interfaces trunk
      register: output

    - name: Print the results
      ansible.builtin.debug:
        var: output.stdout_lines
```

Run it, asking for the SSH password:

```cli
$ ansible-playbook -i inventory.ini show-version.yml --ask-pass

PLAY [Collect versions and trunks] *********************************
TASK [Run show commands] *********************************************
ok: [asw1]
ok: [asw2]
TASK [Print the results] *********************************************
ok: [asw1] => { "output.stdout_lines": [ [ "Cisco IOS Software, C2960 ... Version 15.2(7)E8" ], ... ] }
PLAY RECAP ***********************************************************
asw1   : ok=2  changed=0  unreachable=0  failed=0
asw2   : ok=2  changed=0  unreachable=0  failed=0
```

Read the **PLAY RECAP**: **ok** tasks ran without changing anything, **changed** tasks altered a device, **unreachable** means Ansible couldn't connect (SSH, credentials or the address), and **failed** means a task ran and returned an error, such as a mistyped command. For a quick one-off, you don't even need a playbook: `ansible access_switches -i inventory.ini -m cisco.ios.ios_command -a "commands='show clock'"` is an **ad hoc** command.

? [l153-command-module] Which Ansible module runs show commands on Cisco IOS devices? = ios_command | cisco.ios.ios_command

? [l153-recap] A playbook's recap shows asw3 : ok=0 changed=0 unreachable=1 failed=0. What should you check first?
( ) The playbook's YAML indentation
(x) That Ansible can reach asw3 over SSH with the right address and credentials
( ) Whether the show command is spelled correctly
( ) The VLANs on asw3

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

? [l153-tf-state] What does Terraform use to remember what it has already built? = state file | a state file | state

? [l153-tf-plan] Which Terraform command shows the changes before making them?
(x) terraform plan
( ) terraform apply
( ) terraform push
( ) terraform playbook

### Ansible or Terraform?

A rough rule: **Terraform builds** the infrastructure (provisioning cloud networks and devices), **Ansible configures** what's inside it (VLANs, routing, ACLs on existing devices). Many teams use both. Both are agentless and declarative, and both keep their files in Git.

## Lesson Summary

### What to remember

- Ansible needs an **inventory** (devices, groups, connection settings) and a **playbook** of tasks; `cisco.ios.ios_command` runs show commands, `register` saves output and `debug` prints it.
- **PLAY RECAP**: ok (no change), changed, unreachable (can't connect), failed (task error).
- Configuration management keeps devices in a desired state from files in version control.
- **Declarative**: describe the result. **Idempotent**: safe to run again and again.
- Agentless push (Ansible, Terraform) vs agent-based pull (Puppet, Chef).
- **Ansible**: Python, **YAML playbooks**, inventory, modules, connects over **SSH**, great for device configuration.
- **Terraform**: **HCL**, providers, **state file**, `plan` then `apply`, great for provisioning cloud infrastructure.
