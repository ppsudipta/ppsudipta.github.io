terraform {
  required_version = ">= 1.3"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.0, < 7.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = ">= 2.4, < 3.0"
    }
  }
}
variable "region" {
  type    = string
  default = "us-west-2"
}
variable "name" {
  type    = string
  default = "aiops-incident-triage-lab"
}
variable "enable_bedrock" {
  type    = bool
  default = false
}
variable "bedrock_model_id" {
  type    = string
  default = ""
}
variable "bedrock_model_arn" {
  type        = string
  default     = ""
  description = "Exact permitted foundation-model ARN in the selected Region; required if Bedrock is enabled."
}
provider "aws" {
  region = var.region
}
data "archive_file" "app" {
  type        = "zip"
  source_file = "${path.module}/../aiops_triage.py"
  output_path = "${path.module}/triage.zip"
}
resource "aws_cloudwatch_log_group" "triage" {
  name              = "/aws/lambda/${var.name}"
  retention_in_days = 7
}
resource "aws_iam_role" "lambda" {
  name = "${var.name}-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}
resource "aws_iam_role_policy" "logs" {
  name = "${var.name}-logs"
  role = aws_iam_role.lambda.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource = "${aws_cloudwatch_log_group.triage.arn}:*"
    }]
  })
}
resource "aws_iam_role_policy" "bedrock" {
  count = var.enable_bedrock ? 1 : 0
  name  = "${var.name}-bedrock"
  role  = aws_iam_role.lambda.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "bedrock:InvokeModel"
      Resource = var.bedrock_model_arn
    }]
  })
  lifecycle {
    precondition {
      condition     = var.bedrock_model_arn != "" && var.bedrock_model_id != ""
      error_message = "Specify the exact model ARN and ID before enabling Bedrock."
    }
  }
}
resource "aws_lambda_function" "triage" {
  function_name    = var.name
  role             = aws_iam_role.lambda.arn
  handler          = "aiops_triage.lambda_handler"
  runtime          = "python3.12"
  filename         = data.archive_file.app.output_path
  source_code_hash = data.archive_file.app.output_base64sha256
  timeout          = 20
  memory_size      = 128
  environment {
    variables = {
      BEDROCK_ENABLED  = tostring(var.enable_bedrock)
      BEDROCK_MODEL_ID = var.bedrock_model_id
    }
  }
  depends_on = [aws_iam_role_policy.logs, aws_iam_role_policy.bedrock]
}
output "function_name" {
  value = aws_lambda_function.triage.function_name
}
