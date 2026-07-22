"""
Object storage service (MinIO / AWS S3 compatible).
Each CNPJ gets its own prefix: contaflow/{tenant_id}/{cnpj}/{year-month}/{filename}
"""

import io
import boto3
from botocore.exceptions import ClientError

from app.config import settings


def _client():
    return boto3.client(
        "s3",
        endpoint_url=settings.STORAGE_ENDPOINT,
        aws_access_key_id=settings.STORAGE_ACCESS_KEY,
        aws_secret_access_key=settings.STORAGE_SECRET_KEY,
    )


def upload_statement(
    tenant_id: str,
    cnpj_cliente: str,
    month_ref: str,
    filename: str,
    content: bytes,
    content_type: str = "application/octet-stream",
) -> str:
    """Uploads a bank statement file and returns the storage key."""
    key = f"{tenant_id}/{cnpj_cliente}/{month_ref}/{filename}"
    _client().put_object(
        Bucket=settings.STORAGE_BUCKET,
        Key=key,
        Body=content,
        ContentType=content_type,
    )
    return key


def download_statement(key: str) -> bytes:
    response = _client().get_object(Bucket=settings.STORAGE_BUCKET, Key=key)
    return response["Body"].read()


def upload_report(
    tenant_id: str,
    cnpj_cliente: str,
    month_ref: str,
    report_type: str,
    content: bytes,
) -> str:
    """Uploads a generated report (PDF/XLSX)."""
    key = f"{tenant_id}/{cnpj_cliente}/{month_ref}/reports/{report_type}.pdf"
    _client().put_object(
        Bucket=settings.STORAGE_BUCKET,
        Key=key,
        Body=content,
        ContentType="application/pdf",
    )
    return key


def generate_presigned_url(key: str, expiry_seconds: int = 3600) -> str:
    return _client().generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.STORAGE_BUCKET, "Key": key},
        ExpiresIn=expiry_seconds,
    )
