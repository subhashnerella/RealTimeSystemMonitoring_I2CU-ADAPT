import asyncio
import json
import uuid
import pika
import pika.exceptions
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, Literal
import os
import base64
import threading
import time
from fastapi.responses import StreamingResponse

from utils.rabbit import connection_parameters

RABBIT_HOST = os.getenv("RABBIT_HOST")
RABBIT_USER = os.getenv("RABBIT_USER")
RABBIT_PASS = os.getenv("RABBIT_PASS")

# Preview queue names - can be overridden by environment variables
PREVIEW_DEPTH_QUEUE = os.getenv("PREVIEW_DEPTH_QUEUE_NAME")
PREVIEW_RGB_QUEUE = os.getenv("PREVIEW_RGB_QUEUE_NAME")

router = APIRouter()


class DeviceCommand(BaseModel):
    action: Literal[
        "start_recording",
        "stop_recording",
        "pause_recording",
        "resume_recording",
        "connect",
        "disconnect",
        "connect_env_sensor",
        "disconnect_env_sensor",
        "start_all",
        "stop_all",
        "connect_all",
        "disconnect_all",
        "watch_preview",
        "stop_watch_preview",
        "ptz",
    ]
    camera_id: Optional[Literal["amcrest", "realsense", "femtomega"]] = None
    auto_process: Optional[bool] = None
    # PTZ (only when action is "ptz")
    direction: Optional[
        Literal[
            "pan_left",
            "pan_right",
            "tilt_up",
            "tilt_down",
            "zoom_in",
            "zoom_out",
            "stop",
        ]
    ] = None
    stop: Optional[bool] = None


class PtzCommand(BaseModel):
    """PTZ control for RGB camera. Sent via RabbitMQ to the cart's device queue."""

    ptz_command: Literal[
        "move",
        "stop",
        "zoom",
        "focus",
        "goto_preset",
        "set_preset",
        "clear_preset",
    ]
    camera_id: str  # RGB camera id, e.g. "amcrest"
    speed: float = 4.0
    duration: float = 0.3
    #'direction' (up|down|left|right|upleft|upright|downleft|downright)
    direction: Literal[
        "up",
        "down",
        "left",
        "right",
        "upleft",
        "upright",
        "downleft",
        "downright",
        "in",
        "out",
    ]
    preset_number: int = None


# Every command to a cart waits for the reply on that cart's single callback queue, so two commands
# in flight at once would take each other's replies (and one would time out). One at a time per cart.
_device_locks: dict = {}
_device_locks_guard = threading.Lock()


def _device_lock(device_id: str) -> threading.Lock:
    with _device_locks_guard:
        return _device_locks.setdefault(device_id, threading.Lock())


def publish_command(device_id: str, command: dict, timeout: int = 30):
    with _device_lock(device_id):
        return _publish_command(device_id, command, timeout)


def _publish_command(device_id: str, command: dict, timeout: int):
    connection = pika.BlockingConnection(
        connection_parameters(heartbeat=30, blocked_connection_timeout=10)
    )
    try:
        return _send_and_wait(connection, device_id, command, timeout)
    finally:
        if connection.is_open:
            connection.close()


def _send_and_wait(connection, device_id: str, command: dict, timeout: int):
    channel = connection.channel()

    # 1. Create a unique, temporary queue for the response
    callback_queue = f"{device_id}_callback_queue"

    response_data = None
    corr_id = str(uuid.uuid4())

    def on_response(ch, method, props, body):
        nonlocal response_data
        if props.correlation_id == corr_id:
            response_data = body.decode("utf-8")

    # 2. Subscribe to the callback queue
    channel.basic_consume(
        queue=callback_queue, on_message_callback=on_response, auto_ack=True
    )

    # 3. Publish the command
    print(f"Sending command: {command['action']} to {device_id}...")
    channel.basic_publish(
        exchange="",
        routing_key=f"{device_id}_queue",
        properties=pika.BasicProperties(
            reply_to=callback_queue,
            correlation_id=corr_id,
            content_type="application/json",
        ),
        body=json.dumps(command),
    )

    # 4. Wait for the response (The 'Event Loop')
    start_time = time.time()
    while response_data is None:
        connection.process_data_events()  # Crucial: Allows pika to check for incoming messages
        if time.time() - start_time > timeout:
            raise TimeoutError("Device timed out")
        time.sleep(0.05)

    return response_data


def _run_command(device_id: str, cmd_dict: dict) -> dict:
    """Send a command and return the cart's reply; an HTTP error if the cart reports one or
    does not answer."""
    try:
        raw_reply = publish_command(device_id, cmd_dict)
    except TimeoutError:
        raise HTTPException(status_code=504, detail=f"{device_id} did not answer within 30 seconds")
    except pika.exceptions.AMQPError as e:
        raise HTTPException(status_code=502, detail=f"Could not reach RabbitMQ: {e}")
    try:
        reply = json.loads(raw_reply)
    except (TypeError, ValueError):
        reply = {"message": raw_reply}
    if isinstance(reply, dict) and reply.get("status") == "error":
        raise HTTPException(status_code=502, detail=reply.get("message") or f"{device_id} reported an error")
    return reply if isinstance(reply, dict) else {"message": reply}


@router.post("/devices/{device_id}/command")
def send_command(device_id: str, command: DeviceCommand):
    """Send a command to a device via RabbitMQ"""
    cmd_dict = command.model_dump(exclude_none=True)
    reply = _run_command(device_id, cmd_dict)
    return {"status": "success", "device_id": device_id, "command": cmd_dict, "reply": reply}


@router.post("/devices/{device_id}/ptz")
def send_ptz_command(device_id: str, ptz: PtzCommand):
    """Send PTZ control command to the RGB camera via RabbitMQ.
    The cart's agent should consume from {device_id}_queue and handle action 'ptz'.
    """
    cmd_dict = {
        "action": "ptz",
        "ptz_command": ptz.ptz_command,
        "camera_id": ptz.camera_id,
        "direction": ptz.direction,
        "speed": ptz.speed,
        "duration": ptz.duration,
        "preset_number": ptz.preset_number,
    }

    reply = _run_command(device_id, cmd_dict)
    return {"status": "success", "device_id": device_id, "ptz": cmd_dict, "reply": reply}


latest_frames = {}  # camera_id -> jpeg bytes
latest_timestamps = {}  # camera_id -> timestamp


def start_preview_consumer_for_queue(device_id: str, queue_name: str):
    """Start a preview consumer for a specific queue"""

    latest_frames[device_id] = {}
    latest_timestamps[device_id] = {}

    def _consume():
        while True:
            try:
                params = connection_parameters(heartbeat=30)

                connection = pika.BlockingConnection(params)
                channel = connection.channel()

                channel.queue_declare(queue=queue_name)

                channel.basic_qos(prefetch_count=1)

                def callback(ch, method, properties, body):
                    delivery_tag = method.delivery_tag
                    try:
                        msg = json.loads(body.decode("utf-8"))

                        # Ignore non-preview messages but still ACK once
                        if msg.get("type") != "preview_frame":
                            return

                        camera_id = msg["camera_id"]
                        frame_bytes = base64.b64decode(msg["frame"])
                        ts = float(msg.get("timestamp", time.time()))

                        latest_frames[device_id][camera_id] = frame_bytes
                        latest_timestamps[device_id][camera_id] = ts

                    except Exception as e:
                        print(
                            f"[Preview Consumer {queue_name}] Error processing message:",
                            e,
                        )

                    finally:
                        # ACK exactly once per delivery_tag
                        try:
                            ch.basic_ack(delivery_tag=delivery_tag)
                        except Exception as ack_err:
                            print(
                                f"[Preview Consumer {queue_name}] ACK failed:", ack_err
                            )

                channel.basic_consume(queue=queue_name, on_message_callback=callback)

                print(f"[Preview Consumer] Started consumer for queue: {queue_name}")
                channel.start_consuming()
            except pika.exceptions.AMQPConnectionError as e:
                print(
                    f"[Preview Consumer {queue_name}] Connection error: {e}. Retrying in 5 seconds..."
                )
                time.sleep(5)
            except Exception as e:
                print(
                    f"[Preview Consumer {queue_name}] Unexpected error: {e}. Retrying in 5 seconds..."
                )
                time.sleep(5)

    t = threading.Thread(target=_consume, daemon=True)
    t.start()
    return t


def start_preview_consumer(device_id: str):
    """Start preview consumers for both depth and RGB queues"""
    print(
        f"[Preview Consumer] Starting consumers for depth queue: {device_id}_{PREVIEW_DEPTH_QUEUE}"
    )
    start_preview_consumer_for_queue(device_id, device_id + "_" + PREVIEW_DEPTH_QUEUE)

    print(
        f"[Preview Consumer] Starting consumers for RGB queue: {device_id}_{PREVIEW_RGB_QUEUE}"
    )
    start_preview_consumer_for_queue(device_id, device_id + "_" + PREVIEW_RGB_QUEUE)


# A preview stream ends after this long without a new frame (the browser shows the last frame)
PREVIEW_IDLE_SECONDS = 60


@router.get("/devices/{device_id}/preview/{camera_id}")
async def preview(device_id: str, camera_id: str):
    # Async, so the stream ends as soon as the browser closes it. The previous version ran in a
    # worker thread that never noticed a closed tab while no frames came, and enough of those
    # used up the threads that serve the whole API.
    async def frame_generator():
        last_ts = 0
        last_frame_at = time.monotonic()

        while time.monotonic() - last_frame_at < PREVIEW_IDLE_SECONDS:
            frame = latest_frames.get(device_id, {}).get(camera_id)
            ts = latest_timestamps.get(device_id, {}).get(camera_id, 0)

            if frame and ts != last_ts:
                last_ts = ts
                last_frame_at = time.monotonic()
                yield (
                    b"--frame\r\n" b"Content-Type: image/jpeg\r\n\r\n" + frame + b"\r\n"
                )

            await asyncio.sleep(0.05)  # ~20 FPS max

    return StreamingResponse(
        frame_generator(), media_type="multipart/x-mixed-replace; boundary=frame"
    )
