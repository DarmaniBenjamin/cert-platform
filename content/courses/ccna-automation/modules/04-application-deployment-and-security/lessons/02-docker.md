---
key: 4.2
title: Docker Images and Dockerfiles
description: Images, containers and registries, how to read a Dockerfile line by line, and the docker commands to build, run, inspect and clean up containers in a local development environment.
objectives: 4.6, 4.7
---

## Images and Containers

### The vocabulary

- **Image**: a read-only template with the application, its libraries and a minimal OS userland, built in **layers**.
- **Container**: a running instance of an image, with its own writable layer. Many containers can run from one image.
- **Registry**: where images are stored and shared: **Docker Hub**, or a private registry. Images are named `repository:tag`, such as `python:3.12-slim`.
- **Dockerfile**: the recipe that builds an image.

## Reading a Dockerfile

### Line by line

```text
FROM python:3.12-slim                  # 1 base image to start from
WORKDIR /app                           # 2 working directory inside the image
COPY requirements.txt .                # 3 copy a file from the build context
RUN pip install -r requirements.txt    # 4 run a command at BUILD time (creates a layer)
COPY . .                               # 5 copy the application code
ENV LOG_LEVEL=info                     # 6 environment variable inside the container
EXPOSE 8080                            # 7 document the port the app listens on
CMD ["python", "app.py"]               # 8 default command when a CONTAINER starts
```

| Instruction | Meaning |
|---|---|
| `FROM` | Base image (every Dockerfile starts with one) |
| `RUN` | Runs at **build** time, e.g. installing packages |
| `CMD` | Default command at **run** time; can be overridden on `docker run` |
| `ENTRYPOINT` | The fixed executable; `CMD` then supplies default arguments |
| `COPY` / `ADD` | Copy files in (`ADD` can also unpack archives and fetch URLs) |
| `WORKDIR` | Set the working directory |
| `ENV` | Set environment variables |
| `EXPOSE` | Document a listening port (doesn't publish it) |
| `USER` | Run as a non-root user (good security practice) |

Copying `requirements.txt` and installing **before** copying the rest of the code means the slow install layer is **cached** and reused when only the code changes.

? [a42-run-cmd] Which Dockerfile instruction runs a command while the image is being built? = run

? [a42-cmd] Which instruction sets the default command a container runs when it starts? = cmd

? [a42-expose] Does EXPOSE 8080 make the port reachable from the host by itself?
( ) Yes, it publishes the port
(x) No, it documents the port; publish it with docker run -p
( ) Yes, but only for UDP
( ) No, EXPOSE is only for Kubernetes

## The docker Commands

### Build, run, inspect

```cli
$ docker build -t netapp:1.0 .                    build an image from the Dockerfile in this folder
$ docker images                                   list local images
$ docker pull python:3.12-slim                    download an image from a registry
$ docker run -d -p 8080:8080 --name web netapp:1.0   run detached, host port 8080 -> container 8080
$ docker run -it python:3.12-slim bash            interactive shell in a new container
$ docker ps                                       running containers (docker ps -a: all)
$ docker logs web                                 a container's output
$ docker exec -it web bash                        open a shell inside a running container
$ docker stop web && docker rm web                stop, then remove the container
$ docker rmi netapp:1.0                           remove the image
$ docker push registry.example.com/netapp:1.0     upload to a registry
```

`-p HOST:CONTAINER` publishes a port; `-v /host/path:/container/path` mounts a volume so data survives the container; `-e NAME=value` sets an environment variable.

? [a42-port] Which docker run option maps host port 8080 to container port 80? = -p 8080:80 | -p 8080:80/tcp

## Lesson Summary

### What to remember

- **Image** (template, layers) → **container** (running instance); **registry** stores images; images are `name:tag`.
- Dockerfile: `FROM`, `RUN` (build time), `CMD`/`ENTRYPOINT` (run time), `COPY`, `WORKDIR`, `ENV`, `EXPOSE` (documents only), `USER`.
- `docker build -t`, `images`, `pull`, `run -d -p -v -e --name`, `ps`, `logs`, `exec -it`, `stop`, `rm`, `rmi`, `push`.
