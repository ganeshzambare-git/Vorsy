variable "aws_region" {
  type        = string
  description = "Primary deployment region for VORKSY India marketplace"
  default     = "ap-south-1"
}

variable "environment" {
  type        = string
  description = "Deployment environment (staging or production)"
  default     = "production"
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.medium"
}

variable "db_multi_az" {
  type    = bool
  default = true
}

variable "db_master_username" {
  type    = string
  default = "vorksy_migrator"
}
