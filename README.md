# CloudOps Store

A two-frontend AWS project that pairs a customer storefront with a separately authenticated CloudOps operations dashboard.

## Product screens

<p align="center">
  <img src="docs/images/storefront-desktop.png" alt="Fieldwork customer storefront" width="49%" />
  <img src="docs/images/storefront-cart-demo.png" alt="Storefront demo cart with no-payment notice" width="49%" />
</p>

<p align="center">
  <img src="docs/images/cloudops-protected-access.png" alt="CloudOps dashboard access protected by Amazon Cognito" width="82%" />
</p>

The CloudOps screenshot shows the real unauthenticated gate. Metrics and remediation controls stay hidden until an operator signs in through Cognito.

## Architecture

```mermaid
flowchart LR
  subgraph Customer[Customer storefront]
    Buyer[Shopper] --> Store[Storefront<br/>React · TypeScript · Vite]
    Store --> Demo[Demo catalog, cart<br/>and simulated checkout]
    Store -. planned API integration .-> ALB[Application Load Balancer]
    ALB -. planned routing .-> ASG[EC2 Auto Scaling Group<br/>Node.js Store API]
    ASG -. planned source of truth .-> RDS[Amazon RDS<br/>PostgreSQL]
    ASG -. planned cache .-> Cache[ElastiCache<br/>Redis / Valkey]
    Store -. prototype integration pending .-> StoreAPI[Node.js Store API prototype<br/>in-memory data]:::prototype
  end

  subgraph Operations[Protected CloudOps plane]
    Operator[Operator] --> Cognito[Amazon Cognito<br/>OIDC / PKCE]
    Cognito --> Dashboard[CloudOps dashboard]
    Dashboard --> Gateway[API Gateway<br/>JWT authorizer]
    Gateway --> Metrics[CloudOps Lambda API]
    Metrics --> CW[CloudWatch<br/>CPU and memory metrics]
    CW --> Alarm[CloudWatch alarms]
    Alarm --> Events[EventBridge / SNS]
    Events --> SSM[AWS Systems Manager<br/>remediation]
    SSM --> EC2[EC2 workload]
    Metrics --> Audit[DynamoDB state and audit<br/>S3 audit logs]
  end

  classDef current fill:#0d2630,stroke:#36b8a8,color:#f4fbfb,stroke-width:1.5px
  classDef planned fill:#1b2030,stroke:#a7b2c7,color:#f4f6fb,stroke-width:1.5px,stroke-dasharray:5 5
  classDef prototype fill:#28233c,stroke:#ae8cff,color:#f8f4ff,stroke-width:1.5px
  class Buyer,Store,Demo,Operator,Cognito,Dashboard,Gateway,Metrics,CW,Alarm,Events,SSM,EC2,Audit current
  class ALB,ASG,RDS,Cache planned
  class StoreAPI prototype
```

Solid paths are current project components. Dashed paths are target e-commerce infrastructure; the storefront is not yet connected to the store API, and ALB, Auto Scaling, RDS, and Redis/Valkey are not provisioned.

## Current state

- The public Fieldwork storefront is a standalone Vite app with a static demo catalog, browser-local cart, and simulated checkout. It does not collect payment information.
- The CloudOps dashboard is a separate Vite app. Amazon Cognito sign-in and the API Gateway JWT authorizer protect operations telemetry and controls.
- The Node.js Store API prototype provides product and order endpoints with request validation, server-calculated pricing, and idempotency. It currently uses in-memory data and is not connected to the storefront.
- Existing Terraform and Lambda code cover the earlier single-EC2 CloudOps stack, CloudWatch monitoring, notifications, remediation, DynamoDB state, and S3 audit storage.
- The target commerce stack adds an ALB, EC2 Auto Scaling Group, RDS PostgreSQL, and ElastiCache Redis/Valkey. These resources remain planned and have not been applied in AWS.

## Run locally

Install frontend dependencies from `frontend`:

```powershell
cd frontend
npm ci
npm run dev:storefront
```

In a second terminal, start the CloudOps app:

```powershell
cd frontend
npm run dev:cloudops
```

The storefront is available at `http://localhost:5173`; CloudOps is at `http://localhost:5174`. Add the Cognito authority, public client ID, and API URL to the ignored `frontend/.env` file to use the dashboard. Without Cognito configuration, CloudOps shows a configuration-required gate and does not expose metrics.

Run the Store API prototype in another terminal:

```powershell
cd services/store-api
npm start
```

The API listens on port `3100`. Run its checks with `npm test` and `npm run lint` from `services/store-api`.

## Verify the frontends

```powershell
cd frontend
npm run build
npm run lint
```

For browser smoke checks, build both apps, start `npm run preview:storefront` and `npm run preview:cloudops` in separate terminals, then run `npm run test:smoke`. Set `PUPPETEER_EXECUTABLE_PATH` if Puppeteer should use an installed browser such as Edge or Chrome.

Regenerate the repository screenshots with `npm run capture:screenshots` after building both apps. The script starts local preview servers, captures the storefront and demo cart, and verifies the CloudOps metrics remain hidden before authentication.

## Repository map

- `frontend/apps/storefront` - public customer storefront
- `frontend/apps/cloudops` - Cognito-protected operations dashboard
- `services/store-api` - Node.js prototype API for product and order endpoints
- `lambda` - CloudOps metrics API, health manager, recovery, and predictor
- `terraform` - AWS infrastructure definitions
- `load-tests` - load-test scripts and baseline results
- `docs/IMPLEMENTATION_BATCHES.md` - migration batches, checks, and owner-run AWS steps

AWS console changes, Terraform plans/applies, and deployments remain owner-run. See the implementation batches for the staged migration plan.
