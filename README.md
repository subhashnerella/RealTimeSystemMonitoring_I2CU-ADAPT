# I2CU-ADAPT Real-Time System Monitoring

[![build](https://github.com/subhashnerella/RealTimeSystemMonitoring_I2CU-ADAPT/actions/workflows/build.yml/badge.svg)](https://github.com/subhashnerella/RealTimeSystemMonitoring_I2CU-ADAPT/actions/workflows/build.yml)

A web dashboard that monitors the fleet of ICU recording carts in the **I2CU-ADAPT** study from one place. It shows each cart's health and AI task throughput, data transfers and the enrolled patient. It can also open live camera previews and send remote commands to the carts.

## My role

The dashboard was built by a lab colleague. I made it deployable and secure (about 1,200 lines):

- **One container.** The API and the built UI ship as one container. Settings are read at run time, and no secrets are built into the image.
- **Sign-in.** Required on every API route, with PBKDF2 password hashes, signed HttpOnly cookies, a sign-in rate limit and CSRF protection.
- **Encryption.** Optional HTTPS and RabbitMQ TLS. Patient records encrypted on the carts are decrypted here. Credentials are redacted from the cart settings shown on the dashboard.
- **Concurrency fixes.**
  - Commands to one cart are serialized; concurrent ones took each other's replies.
  - Preview streams end when the tab closes; they had used up the API's threads.
  - Previews are leased and must be renewed.
  - Queue size limits on the RabbitMQ server.

## Part of the I2CU system

| Repository | Role |
| --- | --- |
| [RealTimeSystem_I2CU-ADAPT](https://github.com/subhashnerella/RealTimeSystem_I2CU-ADAPT) | Bedside carts: recording and on-device AI |
| **RealTimeSystemMonitoring_I2CU-ADAPT** (this repo) | Fleet dashboard: cart health, previews, remote commands |
| [i2cu-prediction-pipeline](https://github.com/subhashnerella/i2cu-prediction-pipeline) | EHR → acuity and delirium predictions |
| [i2cu-data-service](https://github.com/subhashnerella/i2cu-data-service) | API that serves sensor and model data |
| [i2cu-clinician-ui](https://github.com/subhashnerella/i2cu-clinician-ui) | Clinician-facing dashboards |

## Features

- **Per-cart status.** Device and service status, AI task processing times, daily task and transfer charts, and file transfer history.
- **Live previews and remote commands** over RabbitMQ. Previews are leased, so they stop on their own if not renewed, and the queues have size and age caps. TLS is optional.
- **Patient information.** Patient data uploaded by the carts is decrypted with a shared AES-GCM key.
- **Security.** Every API route requires sign-in. Passwords are stored only as PBKDF2 hashes. Session cookies are signed. Credentials are redacted from the cart settings shown on the dashboard. HTTPS is supported.
- **Alerts.** Automatic email alerts when a cart reports a problem.

## Tech stack

**Backend:** Python · FastAPI · PyMongo · Pika (RabbitMQ) · cryptography
**Frontend:** React 18 · Vite · Material UI · Recharts · axios
**Deployment:** Docker (one container serves the API and the built UI), with an optional RabbitMQ container

## Repository layout

```text
backend/    FastAPI app: auth, monitoring and command routes, MongoDB, RabbitMQ, patient crypto
frontend/   React dashboard (cart overview, cart detail, charts, settings)
rabbitmq/   TLS config and queue-limit script
Dockerfile, docker-compose.yml, deploy.sh
```

## Quick start

```bash
cp .env.example .env                       # MongoDB, RabbitMQ, session secret, users
docker compose build app
docker compose run --rm --no-deps app python -m utils.auth add-user alice
docker compose run --rm --no-deps app python -m utils.auth new-secret
./deploy.sh                                # dashboard at :5401, API under /api
```

For local development, see `backend/README.md` and `frontend/README.md`.

## Cite this

There is no paper about this software itself. To refer to it, please cite: iHeal Lab, University of Florida, *I2CU-ADAPT: RealTimeSystemMonitoring_I2CU-ADAPT*, https://github.com/subhashnerella/RealTimeSystemMonitoring_I2CU-ADAPT.

---

Developed at the iHeal Lab, University of Florida, for the I2CU-ADAPT study.

© 2025–2026 iHeal Lab, University of Florida. All rights reserved. Published as a portfolio of my work; no license is granted for reuse.
