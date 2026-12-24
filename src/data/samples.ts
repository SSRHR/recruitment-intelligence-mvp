export interface SampleCandidate {
  id: string;
  label: string;
  fitHint: "Strong Fit Sample" | "Borderline Sample" | "Gap-Heavy Sample";
  profileText: string;
}

export interface SampleRole {
  id: string;
  title: string;
  roleHint: string;
  marketHint: string;
  jdText: string;
  candidates: SampleCandidate[];
}

export const SAMPLE_ROLES: SampleRole[] = [
  {
    id: "backend-fintech",
    title: "Senior Backend Engineer — Payments",
    roleHint: "Senior Backend Engineer (Payments Platform)",
    marketHint: "Bengaluru / Hybrid (India)",
    jdText: `Senior Backend Engineer — Payments Platform
Location: Bengaluru, India (Hybrid, 3 days in office)

About the Role
We are building high-reliability payout and ledger services processing over $1.2B in annual transaction volume for SME merchants. We need a Senior Backend Engineer who can own distributed payment workflows end-to-end, from idempotent API design through reconciliation and incident response.

Responsibilities
- Design and ship resilient backend microservices handling real-time settlements, webhooks, and double-entry ledger updates.
- Ensure strict idempotency, transactional consistency, and auditability across PostgreSQL and Kafka-backed asynchronous workflows.
- Drive latency and reliability improvements (SLOs, tracing, dead-letter handling, zero-downtime migrations).
- Partner closely with Product, Risk, and Compliance teams on payment partner integrations (UPI, IMPS, NEFT, or card acquirers).
- Mentor mid-level engineers through design reviews and pragmatic code feedback.

Requirements
- 5+ years of production backend engineering experience in Go, Java, or Node.js/TypeScript.
- Proven hands-on experience designing distributed systems with PostgreSQL and message queues (Kafka, RabbitMQ, or SQS).
- Direct experience building financial, payments, ledger, or high-integrity transactional workflows (idempotency keys, retries, reconciliation).
- Solid grasp of observability (Prometheus, Grafana, OpenTelemetry) and running production on-call rotations.
- Strong written communication and ability to lead RFCs/design docs independently.

Nice to Have
- Experience with Indian payment rails (UPI, IMPS, Razorpay/Cashfree/NPCI integrations).
- Exposure to Kubernetes, Terraform, and PCI-DSS or SOC2 environments.
- Experience scaling event-driven architectures beyond 500 TPS.`,
    candidates: [
      {
        id: "cand-strong",
        label: "Candidate A (REF-1042)",
        fitHint: "Strong Fit Sample",
        profileText: `Name: Rohan Kulkarni
Email: rohan.kulkarni.dev@example.com
Phone: +91 98450 11223
LinkedIn: https://linkedin.com/in/rohan-kulkarni-demo
Location: Bengaluru, India

Summary
Backend Engineer with 7 years of experience building high-throughput payments and ledger systems in Go and Java on AWS and Kubernetes.

Experience
Staff-track Senior Backend Engineer — PayBridge Technologies (Bengaluru) | 2022 – Present
- Architected a double-entry merchant settlement ledger in Go and PostgreSQL processing 680 peak TPS and Rs 9,500 Cr annual volume with zero reconciliation drift over 18 months.
- Implemented idempotent payout APIs with Redis distributed locks and Kafka transactional outbox pattern, cutting duplicate disbursement incidents from 11/year to 0.
- Integrated directly with UPI AutoPay, IMPS, and two bank sponsor gateways; built automated T+1 reconciliation jobs with dead-letter queue replay tooling.
- Authored 14 technical RFCs and mentored a pod of 4 backend engineers; introduced OpenTelemetry tracing and Grafana SLO alerts, reducing p99 payout latency from 1.4s to 320ms.

Senior Software Engineer — FinLoop Systems (Pune) | 2019 – 2022
- Built Java Spring Boot microservices for invoice collection webhooks and retry orchestration on RabbitMQ.
- Led zero-downtime PostgreSQL partitioning migration for a 1.8B-row transactions table under SOC2 audit controls.
- Participated in weekly Tier-1 on-call rotation and wrote automated runbooks that lowered MTTR by 42%.

Skills
Go, Java, PostgreSQL, Kafka, RabbitMQ, Redis, Kubernetes, Terraform, OpenTelemetry, Prometheus, Grafana, UPI, IMPS, AWS.`,
      },
      {
        id: "cand-hold",
        label: "Candidate B (REF-1088)",
        fitHint: "Borderline Sample",
        profileText: `Name: Ananya Deshmukh
Email: ananya.d.demo@example.com
Phone: +91 97123 44556
Location: Hyderabad, India (open to relocating)

Summary
Full-stack/Backend developer with 5.5 years of experience in Node.js, TypeScript, and PostgreSQL across B2B SaaS and e-commerce platforms.

Experience
Senior Software Engineer — CartWave Commerce | 2021 – Present
- Built order lifecycle microservices in Node.js/TypeScript backed by PostgreSQL and AWS SQS, handling ~120 peak TPS during seasonal sales.
- Integrated Stripe and Razorpay checkout SDKs for subscription billing and webhook status updates.
- Improved API response times by 35% through query indexing and Redis caching.
- Served in bi-weekly on-call rotation and set up CloudWatch alarms and basic Datadog dashboards.

Software Engineer — DeskOrbit SaaS | 2019 – 2021
- Developed REST APIs for invoicing, PDF receipt generation, and customer notification emails using Express and MongoDB.
- Collaborated with Product Managers on quarterly sprint planning and code reviews for 2 junior developers.

Education & Skills
B.Tech Computer Science. Node.js, TypeScript, PostgreSQL, MongoDB, AWS SQS, Redis, Stripe SDK, Razorpay SDK, Datadog, Docker.`,
      },
      {
        id: "cand-reject",
        label: "Candidate C (REF-1105)",
        fitHint: "Gap-Heavy Sample",
        profileText: `Name: Vikram Nair
Email: vikram.nair.ui@example.com
Phone: +91 99001 88776
GitHub: https://github.com/vikram-nair-demo
Location: Kochi, India

Summary
Frontend-focused software engineer with 3 years of experience building React dashboards and internal tooling, looking to transition into backend platform roles.

Experience
Software Engineer — BrightGrid Analytics | 2023 – Present
- Built responsive merchant analytics dashboards in React, TypeScript, and Tailwind CSS visualizing daily settlement totals.
- Maintained a small Node.js BFF (backend-for-frontend) layer that aggregates REST responses from internal Java teams.
- Wrote Cypress end-to-end tests and participated in UI accessibility audits.

Junior Developer — WebCraft Studio | 2022 – 2023
- Developed marketing websites and WordPress plugins for retail clients.
- Exposure to SQL basics and Postman API testing; completed an online course on Kafka fundamentals.

Skills
React, TypeScript, JavaScript, Tailwind CSS, HTML/CSS, Express (basic), MySQL (basic), Cypress, Figma.`,
      },
    ],
  },
  {
    id: "pm-b2b-saas",
    title: "Senior Product Manager — Growth",
    roleHint: "Senior Product Manager (PLG & Activation)",
    marketHint: "Remote / India & APAC",
    jdText: `Senior Product Manager — Growth & Activation
Location: Remote (India / APAC overlap)

About the Role
We build collaborative workflow software used by 4,500+ mid-market teams. We are seeking a Senior Product Manager to own self-serve onboarding, activation, and product-led expansion from free trial through paid conversion.

Responsibilities
- Own activation rate, time-to-first-value, and free-to-paid conversion KPIs across the self-serve funnel.
- Run high-velocity A/B experiments and cohort analyses in partnership with Growth Engineering, Design, and Data Science.
- Conduct structured user interviews and session-replay reviews to diagnose drop-off points in setup and team invite flows.
- Define packaging triggers, usage-based upsell nudges, and enterprise handoff signals for Sales.
- Align executive stakeholders through clear PRDs, experiment readouts, and quarterly prioritization narratives.

Requirements
- 5+ years of product management experience, with at least 3 years in B2B SaaS growth, activation, or monetization.
- Proven track record running statistically sound experiments that measurably improved conversion, retention, or expansion revenue.
- Hands-on fluency with product analytics and SQL (Amplitude, Mixpanel, PostHog, or BigQuery/Looker).
- Strong cross-functional leadership influencing engineering, design, and GTM teams without direct authority.

Nice to Have
- Experience with PLG-to-Sales-Assist (PQL scoring) funnels.
- Familiarity with lifecycle messaging tools (Braze, Customer.io, Iterable).`,
    candidates: [
      {
        id: "pm-strong",
        label: "Candidate D (REF-2019)",
        fitHint: "Strong Fit Sample",
        profileText: `Name: Meera Iyer
Email: meera.iyer.pm@example.com
Phone: +91 98201 33445
Location: Mumbai, India

Experience
Senior Product Manager, Activation — FlowStack (B2B SaaS) | 2022 – Present
- Owned self-serve onboarding and team invite funnel across 60k monthly signups; increased Day-7 team activation from 24% to 39% over 4 quarters via 18 controlled A/B tests.
- Designed and rolled out PQL scoring routing high-intent workspaces to Mid-Market AEs, contributing $2.4M incremental ARR.
- Built cohort and funnel queries directly in BigQuery and Amplitude; partnered with Customer.io for behavior-triggered onboarding nudges.

Product Manager — Metricly Analytics | 2019 – 2022
- Led self-serve pricing and paywall experimentation, lifting trial-to-paid conversion by 19% relative (from 4.2% to 5.0%).
- Conducted 50+ customer discovery interviews annually and wrote quarterly strategy memos for the VP of Product and CEO.

Skills
SQL, BigQuery, Amplitude, Mixpanel, Customer.io, Experimentation Design, PLG, PQL Scoring, SaaS Pricing.`,
      },
      {
        id: "pm-hold",
        label: "Candidate E (REF-2041)",
        fitHint: "Borderline Sample",
        profileText: `Name: Siddharth Rao
Email: sid.rao.demo@example.com
Location: Bengaluru, India

Experience
Product Manager — Enterprise Core — CloudVault | 2020 – Present
- Delivered compliance reporting, SSO/SAML, and role-based permissions for 40 Fortune 500 banking accounts.
- Managed a platform roadmap of 8 engineers and ran weekly steering committee reviews with Sales Engineers.
- Occasionally reviewed Looker adoption dashboards built by the BI team.

Associate Product Manager — ShopKart Consumer | 2018 – 2020
- Assisted on mobile checkout UX improvements and worked on copy A/B tests for festive promotions.

Skills
Enterprise B2B, Roadmapping, Stakeholder Management, Jira, Looker (viewer), User Interviews, PRDs.`,
      },
    ],
  },
];
