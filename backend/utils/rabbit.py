"""
RabbitMQ connection settings for the dashboard, from environment variables (.env):

    RABBIT_HOST, RABBIT_USER, RABBIT_PASS
    RABBIT_PORT                 default 5672, or 5671 with TLS
    RABBIT_TLS                  true for an encrypted connection (the server needs a TLS listener)
    RABBIT_CA_FILE              CA certificate of the server, if it is not a public one
    RABBIT_TLS_SERVER_HOSTNAME  name on the server's certificate, if not RABBIT_HOST

The carts use the same server: see rabbitmq.tls in their settings.json.
"""
import os
import ssl
from typing import Any

import pika


def _env_true(name: str) -> bool:
    return os.getenv(name, "").strip().lower() in ("1", "true", "yes", "on")


def tls_enabled() -> bool:
    return _env_true("RABBIT_TLS")


def connection_parameters(**extra: Any) -> pika.ConnectionParameters:
    host = os.getenv("RABBIT_HOST")
    use_tls = tls_enabled()
    port = int(os.getenv("RABBIT_PORT") or (5671 if use_tls else 5672))
    if use_tls:
        ca_file = os.getenv("RABBIT_CA_FILE", "").strip() or None
        if ca_file and not os.path.isfile(ca_file):
            raise FileNotFoundError(f"RABBIT_CA_FILE not found: {ca_file}")
        context = ssl.create_default_context(cafile=ca_file)  # checks the certificate and host name
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        server_hostname = os.getenv("RABBIT_TLS_SERVER_HOSTNAME", "").strip() or host
        extra["ssl_options"] = pika.SSLOptions(context, server_hostname)
    return pika.ConnectionParameters(
        host=host,
        port=port,
        credentials=pika.PlainCredentials(os.getenv("RABBIT_USER"), os.getenv("RABBIT_PASS")),
        **extra,
    )
