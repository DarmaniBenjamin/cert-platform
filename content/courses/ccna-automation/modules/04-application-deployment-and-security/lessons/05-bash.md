---
key: 4.5
title: Bash Commands and Scripts
description: Navigate directories, manage files, set and use environment variables, and read a Bash script that installs, upgrades or configures an application.
objectives: 4.11, 5.9
---

## Navigating and Managing Files

### The commands to know

```cli
$ pwd                          print working directory
$ ls -la                       list files, including hidden ones, with details
$ cd /opt/netapp               change directory (cd .. up one, cd ~ home, cd - previous)
$ mkdir -p backups/2026        make a directory, creating parents as needed
$ touch notes.txt              create an empty file (or update its timestamp)
$ cp app.py app.py.bak         copy (cp -r for directories)
$ mv app.py.bak old/           move or rename
$ rm notes.txt                 delete a file (rm -r for a directory: careful)
$ cat config.yml               print a file
$ less big.log                 page through a file
$ head -n 20 app.log           first 20 lines (tail -n 20 for the last; tail -f to follow)
$ grep -i error app.log        lines matching a pattern
$ chmod +x deploy.sh           make a script executable
$ sudo apt install python3-venv   run as root: install a package
```

Paths starting with `/` are **absolute**; others are **relative** to the current directory. `.` is the current directory and `..` its parent.

? [a45-pwd] Which command prints the current directory? = pwd

? [a45-mkdir] Which command creates the folder a/b/c, including any missing parents? = mkdir -p a/b/c

## Environment Variables

### Configuration outside the code

```cli
$ export API_KEY=abc123           set a variable for this shell and the programs it starts
$ echo $API_KEY                   use it
$ env | grep API                  list environment variables
$ unset API_KEY                   remove it
$ echo 'export API_KEY=abc123' >> ~/.bashrc    make it permanent for your user
```

Without `export`, a variable exists only in the shell itself, not in programs such as Python that it starts. `$PATH` lists the directories searched for commands.

? [a45-export] Why is export needed before running a Python script that reads API_KEY?
( ) Without it the variable is deleted after one second
(x) Only exported variables are passed to the programs the shell starts
( ) export encrypts the value
( ) Python can only read variables that are in ~/.bashrc

## Reading a Bash Script

### What does it automate?

```text
#!/bin/bash
set -e
APP_DIR=/opt/netapp
sudo apt-get update
sudo apt-get install -y python3 python3-venv git
if [ ! -d "$APP_DIR" ]; then
    sudo git clone https://github.com/example/netapp.git "$APP_DIR"
else
    cd "$APP_DIR" && sudo git pull
fi
cd "$APP_DIR"
python3 -m venv venv
./venv/bin/pip install -r requirements.txt
export LOG_LEVEL=info
sudo systemctl restart netapp
echo "netapp updated to $(git rev-parse --short HEAD)"
```

Line by line: `#!/bin/bash` (the **shebang**) says which interpreter runs it; `set -e` stops at the first error; it **installs packages**, **clones the app the first time or pulls updates** after that, creates a Python virtual environment, installs requirements, sets an **environment variable**, **restarts the service** and prints the version. In one phrase: it **installs or upgrades the application**.

? [a45-workflow] What workflow does the script above automate?
( ) A nightly configuration backup
(x) Installing the application the first time and upgrading it afterwards
( ) Rotating log files
( ) Creating user accounts

## Lesson Summary

### What to remember

- Navigation and files: `pwd`, `ls -la`, `cd`, `mkdir -p`, `touch`, `cp`, `mv`, `rm`, `cat`, `less`, `head`/`tail`, `grep`, `chmod +x`, `sudo`.
- Variables: `export NAME=value`, `$NAME`, `env`, `unset`; `export` passes them to child processes.
- Scripts: shebang `#!/bin/bash`, `set -e`, `if [ ... ]; then ... fi`; identify the workflow (install, upgrade, file management, environment).
