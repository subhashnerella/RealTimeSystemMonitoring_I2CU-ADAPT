#!/bin/bash
# Limits for the carts' preview and reply queues on the RabbitMQ server, so frames nobody reads
# cannot pile up: at most 50 messages per queue (oldest dropped first), none older than 60 seconds.
# Safe to run again; applies to existing queues without re-creating them.
#
#   ./rabbitmq/apply-queue-limits.sh            RabbitMQ in the Docker container "rabbitmq"
#   RABBITMQ_CONTAINER=name ./rabbitmq/apply-queue-limits.sh
set -e
container="${RABBITMQ_CONTAINER:-rabbitmq}"

docker exec "$container" rabbitmqctl set_policy --apply-to queues --priority 1 \
    cart-preview-limits '_(preview_rgb|preview_depth|callback)_queue$' \
    '{"max-length": 50, "overflow": "drop-head", "message-ttl": 60000}'

docker exec "$container" rabbitmqctl list_policies
