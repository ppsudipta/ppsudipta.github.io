# Sudipta Patra — DevOps & Cloud Infrastructure Portfolio

Static portfolio hosted with GitHub Pages. The site retains its dark, terminal-inspired visual design and presents professional responsibilities separately from independent engineering labs and illustrative architecture references.

## Portfolio structure

- `index.html` — Portfolio content, interactive reference architectures, engineering playbooks, technical stack, career timeline and project cards.
- `style.css` — Responsive dark-mode styling, glassmorphism, animated diagrams and interactive visual components.
- `profile.jpg` — Optional profile image; the page falls back to the GitHub avatar when the local image is absent.

## Evidence and scope conventions

- **Professional experience** describes the responsibilities and project work listed in the CV: WL Digital (Tixstock/TX Trade), i-Serve Malaysia and earlier development roles.
- **Technical labs** link to independent repositories for Terraform/AWS networking, Kubernetes workload resilience, Docker Compose, Ansible Linux baseline automation and MySQL backup/triage.
- Kubernetes is described as hands-on lab experience. The portfolio does not claim production EKS ownership or employer production Kubernetes operations.
- Architecture diagrams, telemetry illustrations and troubleshooting playbooks are reference material. They are not connected to live production systems and do not report real service metrics.
- GCP, Argo CD and Prometheus/Grafana should be read as conceptual/reference topics unless a linked implementation or documented work example is added.

## Local preview

Open `index.html` in a browser or serve the repository root with a local static HTTP server.

## Deployment

The site is published through GitHub Pages from the repository's configured source branch. Review changes in a pull request before merging into the publishing branch.

## Related engineering labs

- [AWS network foundation with Terraform](https://github.com/ppsudipta/aws-network-foundation-terraform)
- [Kubernetes workload resilience](https://github.com/ppsudipta/kubernetes-workload-resilience)
- [Docker Laravel/MySQL lab](https://github.com/ppsudipta/docker-laravel-mysql-cicd)
- [Ansible Linux baseline](https://github.com/ppsudipta/ansible-linux-baseline)
- [MySQL backup and triage toolkit](https://github.com/ppsudipta/mysql-backup-triage-toolkit)

## Recruiter resources and engineering evidence

- The public CV is a one-page portfolio summary based on existing public career details: `assets/Sudipta_Patra_DevOps_Engineer_CV.pdf`. It does not publish private CV attachments or invent achievements.
- The flagship [local platform engineering lab](https://github.com/ppsudipta/platform-engineering) combines verified Python HTTP/model tests with local container, Kubernetes, GitOps and observability configurations. Runtime verification boundaries are documented.
- The engineering blog (`notes/blog.html`) links to six standalone notes and technical case studies, each with a unique canonical URL, metadata, and author structured data.
- The website validation workflow checks local page and asset references, anchor uniqueness, accessibility basics and sitemap/canonical consistency. The separate lab workflow runs offline tests, validates monitoring configuration, builds and scans the app image.

No paid cloud or AI API is required for the portfolio or the offline lab. Optional container exercises require a container runtime and image pulls.

- [SentinelOps — ML-powered incident intelligence and controlled remediation](https://github.com/ppsudipta/sentinelops): multivariate anomaly detection, dependency correlation, synthetic evaluation, and gated Kubernetes operations.

## Reproducible evidence

- [Platform rollout and Grafana captures](https://github.com/ppsudipta/platform-engineering/releases/tag/v0.1.0)
- [Release gate measured results](https://github.com/ppsudipta/release-reliability/releases/tag/v0.1.0)
- [EKS reference with mocked plans and kind delivery tests](https://github.com/ppsudipta/aws-eks-platform)

## Search discovery

- Canonical public portfolio: https://ppsudipta.github.io/
- [XML sitemap](https://ppsudipta.github.io/sitemap.xml) and [crawler rules](https://ppsudipta.github.io/robots.txt).
- The root IndexNow public verification file enables ownership-validated change notifications for the portfolio host. It is intentionally public; it is not an API secret. Submit only URLs that have changed after deployment via [IndexNow](https://www.indexnow.org/documentation). Search engine indexing is not guaranteed.

## Public credential synchronization

The [credentials page](https://ppsudipta.github.io/credentials.html) and homepage preview show public, accepted Credly badges from the GitHub profile repository's [validated JSON snapshot](https://github.com/ppsudipta/ppsudipta/blob/main/credly/badges.json). The profile's daily GitHub Actions workflow maintains the shared snapshot. The site ships an initial verified HTML snapshot for search/readability and refreshes it at page load; it retains a valid saved snapshot on feed failure. No API key or Pages redeployment is required for subsequent badge updates.
