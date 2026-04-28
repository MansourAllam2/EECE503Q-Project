# Kubernetes/EKS Notes

These are starter manifests for the app layer only. For the actual project, use Terraform to create the VPC, EKS cluster, RDS PostgreSQL, ElastiCache Redis, ECR repositories, IAM roles, ALB Controller, and secrets integration.

Recommended production exposure:

- Public ALB ingress: `web`, `auth`, `catalog`, `cart`, `checkout`
- Internal ALB ingress: `admin`
- Worker: `invoice-worker`, or replace with SQS-triggered Lambda
