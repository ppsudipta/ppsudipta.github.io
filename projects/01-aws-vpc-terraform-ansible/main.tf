terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}
provider "aws" { region = "us-east-1" }
resource "aws_vpc" "main" {
  cidr_block           = "192.168.0.0/18"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags = { Name = "ppsudipta-prod-vpc" }
}
