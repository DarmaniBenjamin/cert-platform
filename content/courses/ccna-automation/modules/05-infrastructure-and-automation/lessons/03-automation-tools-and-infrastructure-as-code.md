---
key: 5.3
title: Automation Tools, Infrastructure as Code and CI/CD
description: Ansible, Terraform and Cisco NSO compared, infrastructure as code principles, CI/CD pipelines for network changes, the simulation and test tools CML and pyATS, and how to read what an Ansible playbook automates.
objectives: 5.3, 5.4, 5.5, 5.6, 5.8
---

## Infrastructure as Code

### Principles

**Infrastructure as code (IaC)** manages infrastructure the way developers manage software:

- The desired state lives in **files** (YAML, HCL, Python), in **version control**.
- Definitions are **declarative** where possible: describe the result, let the tool work out the steps.
- Applying them is **idempotent**: running again changes nothing if the state already matches.
- Changes go through **review** and **automated testing** before they reach production; any version can be **rolled back**.
- The same definitions build identical lab, staging and production environments.

## The Tools

### Ansible, Terraform, NSO

| | Ansible | Terraform | Cisco NSO |
|---|---|---|---|
| Strength | Configuration of devices and servers | **Provisioning** infrastructure: cloud, ACI, Intersight | **Service orchestration** across multi-vendor networks |
| Language | YAML **playbooks** | **HCL** | YANG service models + templates/Python |
| Model | **Agentless push** over SSH/APIs | Declarative, keeps a **state file**; `plan` then `apply` | Transactional, keeps a configuration database (CDB) of the whole network |
| Devices | Modules (`cisco.ios`, `cisco.nxos`, `cisco.aci`...) | Providers (`ciscodevnet/aci`, `meraki`...) | **NEDs** (network element drivers) for each vendor |

Puppet and Chef are **agent-based, pull** tools mostly used for servers.

## CI/CD for the Network

### Pipelines for configuration

A change to the network's source of truth (a variable file, a playbook) triggers a pipeline: **lint** the YAML, **render** configurations, deploy to a **simulated** network, run **tests**, wait for **approval**, deploy to production, **verify**, and roll back on failure. Benefits: fewer outages from typos, every change reviewed and recorded, faster and repeatable changes.

### Simulation and test tools

- **Cisco Modeling Labs (CML)**: runs real Cisco OS images as virtual devices to build test topologies, a lab copy of production where pipelines deploy first. It has a REST API, so pipelines can create and tear down labs automatically.
- **pyATS** (with **Genie**): Cisco's Python test framework. It connects to devices, **parses** show output into structured data, takes **snapshots** before and after a change and **compares** them, and runs test cases. **XPRESSO** gives it a web UI.

? [a53-pyats] Which Cisco tool takes before-and-after snapshots of device state and compares them in automated network tests? = pyats | pyats and genie | genie

? [a53-cml] Which tool runs virtual Cisco devices to build a test network for a pipeline? = cml | cisco modeling labs | modeling labs

## Reading a Playbook

### What does it automate?

```text
- name: Prepare the monitoring servers
  hosts: monitoring
  become: true
  tasks:
    - name: Install packages
      ansible.builtin.apt:
        name: [nginx, python3-pip]
        state: present
        update_cache: true

    - name: Create the service account
      ansible.builtin.user:
        name: netmon
        groups: www-data
        shell: /bin/bash

    - name: Deploy the site configuration
      ansible.builtin.template:
        src: netmon.conf.j2
        dest: /etc/nginx/sites-enabled/netmon.conf
      notify: restart nginx

  handlers:
    - name: restart nginx
      ansible.builtin.service:
        name: nginx
        state: restarted
```

Read it top to bottom: on every host in the `monitoring` group, with root privileges (`become`), it **installs packages** (`apt`, `state: present`), **creates a user** for the service (`user`), **writes a configuration file** from a Jinja2 template, and **restarts the service** through a **handler**, which runs only if the template task changed something. Those four, package management, user management, service configuration and start/stop, are exactly the workflows the exam asks you to recognize.

? [a53-handler] When does an Ansible handler run?
( ) Before every task
(x) At the end of the play, only if a task that notifies it reported a change
( ) Only when the playbook fails
( ) Every time the playbook runs

? [a53-terraform] Which tool is declarative, uses HCL and keeps a state file, with plan and apply steps? = terraform

## Lesson Summary

### What to remember

- **IaC**: desired state in version-controlled files; declarative, idempotent, reviewed, tested, repeatable, reversible.
- **Ansible** (YAML playbooks, agentless, config), **Terraform** (HCL, state, plan/apply, provisioning), **NSO** (YANG services, NEDs, transactional, multi-vendor).
- Network CI/CD: lint → render → test in **CML** → test with **pyATS** → approve → deploy → verify/rollback.
- Playbooks: `hosts`, `become`, `tasks` with modules (`apt`/`package`, `user`, `template`, `service`), `notify` → **handlers**.
