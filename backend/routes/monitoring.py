"""
Monitoring API Routes
Read-only endpoints for monitoring data from MongoDB
"""

import asyncio
import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Dict, Any, List, Optional
from datetime import datetime
from utils.mongodb import get_collection, connect_mongodb, is_connected
from utils.auto_email_system import send_system_alert
from utils.patient_crypto import patient_data_from_doc
from utils.redact import redact_secrets
from zoneinfo import ZoneInfo
from datetime import timedelta

SYSTEM_ALERT_NAME = "RealTimeSystemMonitoring_I2CU-ADAPT"

router = APIRouter()


@router.get("/carts")
async def get_all_carts() -> Dict[str, Any]:
    """
    Get list of all carts from MongoDB.
    Returns unique cart IDs with their latest status information.
    """
    try:
        if not connect_mongodb():
            raise HTTPException(
                status_code=503,
                detail="Failed to connect to MongoDB. Please check your connection settings.",
            )

        collection = get_collection()
        if collection is None:
            raise HTTPException(
                status_code=503, detail="Failed to access MongoDB collection"
            )

        # Get distinct cart IDs
        cart_ids = collection.distinct("icu_cart_id")

        if not cart_ids:
            return {
                "carts": [],
                "total_carts": 0,
                "message": "No carts found in MongoDB",
            }

        # Get latest status for each cart
        carts = []
        for cart_id in cart_ids:
            if not cart_id:
                continue

            # Get latest documents for each type
            latest_status = collection.find_one(
                {"type": "status", "icu_cart_id": cart_id}, sort=[("timestamp", -1)]
            )

            latest_patient = collection.find_one(
                {"type": "current_patient", "icu_cart_id": cart_id},
                sort=[("timestamp", -1)],
            )

            # Query for file_transfer records (not file_transfers)
            latest_transfers_cursor = collection.find(
                {"type": "file_transfer", "icu_cart_id": cart_id}
            ).sort("timestamp", -1)
            latest_transfers_list = list(latest_transfers_cursor)

            # Query for task records (not tasks)
            latest_tasks_cursor = collection.find(
                {"type": "task", "icu_cart_id": cart_id}
            ).sort("created_at", -1)
            latest_tasks_list = list(latest_tasks_cursor)

            # Build cart summary
            cart_info = {
                "cart_id": cart_id,
                "last_updated": None,
                "depth_camera_connected": False,
                "rgb_camera_connected": False,
                "thunderboard_connected": False,
                "recording_active": False,
                "current_patient": None,
                "total_transfers": 0,
                "successful_transfers": 0,
                "transferring_transfers": 0,
                "total_tasks": 0,
                "completed_tasks": 0,
            }

            # Extract status information
            if latest_status and "data" in latest_status:
                status_data = latest_status["data"]
                recording = status_data.get("recording", {})
                cart_info["recording_active"] = recording.get("any_recording", False)
                last_updated = latest_status.get("timestamp")
                cart_info["last_updated"] = last_updated

                # If last_updated is more than 90 seconds ago, treat all camera connections as False
                if last_updated:
                    now = datetime.now(ZoneInfo("America/New_York"))
                    try:
                        # Ensure last_updated is a datetime object
                        last_dt = last_updated.replace(
                            tzinfo=ZoneInfo("America/New_York")
                        )
                        if not isinstance(last_dt, datetime):
                            last_dt = datetime.fromtimestamp(last_updated)
                        time_diff = (now - last_dt).total_seconds()
                        if time_diff > 90:
                            cart_info["depth_camera_connected"] = False
                            cart_info["rgb_camera_connected"] = False
                            cart_info["thunderboard_connected"] = False
                            cart_info["recording_active"] = False
                        else:
                            cart_info["depth_camera_connected"] = (
                                recording.get("cameras", {})
                                .get("depth_camera", {})
                                .get("is_connected", False)
                            )
                            cart_info["rgb_camera_connected"] = (
                                recording.get("cameras", {})
                                .get("rgb_camera", {})
                                .get("is_connected", False)
                            )
                            cart_info["thunderboard_connected"] = recording.get(
                                "thunderboard", {}
                            ).get("is_connected", False)
                    except Exception as e:
                        # Fallback for any parse/timestamp errors
                        cart_info["depth_camera_connected"] = False
                        cart_info["rgb_camera_connected"] = False
                        cart_info["thunderboard_connected"] = False
                else:
                    cart_info["depth_camera_connected"] = (
                        recording.get("cameras", {})
                        .get("depth_camera", {})
                        .get("is_connected", False)
                    )
                    cart_info["rgb_camera_connected"] = (
                        recording.get("cameras", {})
                        .get("rgb_camera", {})
                        .get("is_connected", False)
                    )
                    cart_info["thunderboard_connected"] = recording.get(
                        "thunderboard", {}
                    ).get("is_connected", False)

            # Extract patient information
            patient_data = patient_data_from_doc(latest_patient)
            if patient_data:
                current_patient = patient_data.get("current_patient") or {}
                cart_info["current_patient"] = current_patient.get("patient_id")

            # Extract transfer information from individual records
            if latest_transfers_list:
                cart_info["total_transfers"] = len(latest_transfers_list)
                cart_info["successful_transfers"] = sum(
                    1 for t in latest_transfers_list if t.get("success") == True
                )
                cart_info["transferring_transfers"] = sum(
                    1
                    for t in latest_transfers_list
                    if t.get("status") == "transferring"
                )

            # Extract task information from individual records
            if latest_tasks_list:
                cart_info["total_tasks"] = len(latest_tasks_list)
                cart_info["completed_tasks"] = sum(
                    1 for task in latest_tasks_list if task.get("status") == "completed"
                )

            carts.append(cart_info)

        # Sort by cart_id
        carts.sort(key=lambda x: x["cart_id"])

        return {"carts": carts, "total_carts": len(carts)}
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Monitoring] Error getting carts: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error getting carts: {str(e)}")


@router.get("/cart/{cart_id}")
async def get_cart_status(cart_id: str) -> Dict[str, Any]:
    """
    Get comprehensive status for a specific cart from MongoDB.

    Args:
        cart_id: The ICU cart ID (e.g., "CART6")
    """
    try:
        if not connect_mongodb():
            raise HTTPException(
                status_code=503,
                detail="Failed to connect to MongoDB. Please check your connection settings.",
            )

        collection = get_collection()
        if collection is None:
            raise HTTPException(
                status_code=503, detail="Failed to access MongoDB collection"
            )

        # Get latest documents for each type for this cart
        result = {
            "cart_id": cart_id,
            "status": None,
            "current_patient": None,
            "file_transfers": None,
            "tasks": None,
            "local_storage": None,
        }

        # Get status
        status_doc = collection.find_one(
            {"type": "status", "icu_cart_id": cart_id}, sort=[("timestamp", -1)]
        )
        if status_doc and "data" in status_doc:
            result["status"] = status_doc["data"]
            result["status"]["_mongodb_timestamp"] = status_doc.get("timestamp")
            result["local_storage"] = status_doc["data"].get("local_storage", {})

        # A cart that has not uploaded a status yet has no status document
        last_updated = status_doc.get("timestamp") if status_doc else None

        # If last_updated is more than 90 seconds ago, treat all camera connections as False
        if last_updated:
            now = datetime.now(ZoneInfo("America/New_York"))
            try:
                # Ensure last_updated is a datetime object
                last_dt = last_updated.replace(tzinfo=ZoneInfo("America/New_York"))
                if not isinstance(last_dt, datetime):
                    last_dt = datetime.fromtimestamp(last_updated)
                time_diff = (now - last_dt).total_seconds()
                if time_diff > 90:
                    result["status"]["recording"]["cameras"]["depth_camera"][
                        "is_connected"
                    ] = False
                    result["status"]["recording"]["cameras"]["depth_camera"][
                        "is_recording"
                    ] = False
                    result["status"]["recording"]["cameras"]["depth_camera"][
                        "connection_status"
                    ] = "disconnected"
                    result["status"]["recording"]["cameras"]["depth_camera"][
                        "recording_status"
                    ] = "inactive"

                    result["status"]["recording"]["cameras"]["rgb_camera"][
                        "is_connected"
                    ] = False
                    result["status"]["recording"]["cameras"]["rgb_camera"][
                        "is_recording"
                    ] = False
                    result["status"]["recording"]["cameras"]["rgb_camera"][
                        "connection_status"
                    ] = "disconnected"
                    result["status"]["recording"]["cameras"]["rgb_camera"][
                        "recording_status"
                    ] = "inactive"

                    result["status"]["recording"]["thunderboard"][
                        "is_connected"
                    ] = False
                    result["status"]["recording"]["thunderboard"][
                        "is_streaming"
                    ] = False
                    result["status"]["recording"]["thunderboard"][
                        "is_recording"
                    ] = False
                    result["status"]["recording"]["thunderboard"][
                        "connection_status"
                    ] = "disconnected"
                    result["status"]["recording"]["thunderboard"][
                        "streaming_status"
                    ] = "inactive"

                    result["status"]["recording"]["any_connected"] = False
                    result["status"]["recording"]["any_recording"] = False
            except Exception as e:
                # Fallback for any parse/timestamp errors
                print(f"[Monitoring] Error getting cart status: {e}")
        else:
            print(f"[Monitoring] No status uploaded yet by cart {cart_id}")

        # Get folder cleanup and embed it in the status
        folder_cleanup_cursor = collection.find(
            {"type": "folder_cleanup", "icu_cart_id": cart_id}
        ).sort("timestamp", -1)
        folder_cleanup_list = list(folder_cleanup_cursor)

        # Convert ObjectId to string for JSON serialization
        for doc in folder_cleanup_list:
            if "_id" in doc:
                doc["_id"] = str(doc["_id"])
        if folder_cleanup_list:
            result["status"]["folder_cleanup"] = {
                "history": folder_cleanup_list,
                "total_attempts": len(folder_cleanup_list),
                "total_removed": sum(
                    1 for doc in folder_cleanup_list if doc.get("removed") == True
                ),
                "total_not_removed": sum(
                    1 for doc in folder_cleanup_list if doc.get("removed") == False
                ),
                "total_failed": sum(
                    1 for doc in folder_cleanup_list if doc.get("success") == False
                ),
            }

        # Get current patient
        patient_doc = collection.find_one(
            {"type": "current_patient", "icu_cart_id": cart_id},
            sort=[("timestamp", -1)],
        )
        patient_data = patient_data_from_doc(patient_doc)
        if patient_data is not None:
            result["current_patient"] = patient_data
            result["current_patient"]["_mongodb_timestamp"] = patient_doc.get(
                "timestamp"
            )

        # Get file transfers (query individual file_transfer records)
        transfers_cursor = collection.find(
            {"type": "file_transfer", "icu_cart_id": cart_id}
        ).sort("timestamp", -1)
        transfers_list = list(transfers_cursor)
        # if the transfer is transferring and started_at is more than 60 minutes old, set it to failed
        for transfer in transfers_list:
            if transfer.get("status") == "transferring" and datetime.fromisoformat(
                transfer.get("started_at")
            ).replace(tzinfo=ZoneInfo("America/New_York")) < datetime.now(
                ZoneInfo("America/New_York")
            ) - timedelta(
                minutes=60
            ):
                transfer["status"] = "failed"
                transfer["message"] = "Transfer timed out more than 60 minutes"

                # update mongodb record
                collection.update_one(
                    {
                        "_id": transfer["_id"],
                        "type": "file_transfer",
                        "icu_cart_id": cart_id,
                    },
                    {
                        "$set": {
                            "status": "failed",
                            "message": "Transfer timed out more than 60 minutes",
                        }
                    },
                )

        if transfers_list:
            # Calculate summary statistics
            total_transfers = len(transfers_list)
            successful_transfers = sum(
                1 for t in transfers_list if t.get("success") == True
            )
            transferring_transfers = sum(
                1 for t in transfers_list if t.get("status") == "transferring"
            )
            failed_transfers = sum(
                1 for t in transfers_list if t.get("success") == False
            )
            last_updated = (
                transfers_list[0].get("timestamp") if transfers_list else None
            )

            # Convert ObjectId to string for JSON serialization
            history = []
            for transfer in transfers_list:
                transfer_dict = dict(transfer)
                if "_id" in transfer_dict:
                    transfer_dict["_id"] = str(transfer_dict["_id"])
                history.append(transfer_dict)

            result["file_transfers"] = {
                "history": history,
                "total_transfers": total_transfers,
                "successful_transfers": successful_transfers,
                "failed_transfers": failed_transfers,
                "transferring_transfers": transferring_transfers,
                "last_updated": last_updated,
            }

        # Get tasks (query individual task records)
        tasks_cursor = collection.find({"type": "task", "icu_cart_id": cart_id}).sort(
            "created_at", -1
        )
        tasks_list = list(tasks_cursor)
        # if the task is processing and started_at is more than 60 minutes old, set it to failed
        for task in tasks_list:
            if task.get("status") == "processing" and datetime.fromisoformat(
                task.get("started_at")
            ).replace(tzinfo=ZoneInfo("America/New_York")) < datetime.now(
                ZoneInfo("America/New_York")
            ) - timedelta(
                minutes=60
            ):
                task["status"] = "failed"
                task["error"] = "Task timed out more than 60 minutes"

                # update mongodb record
                collection.update_one(
                    {"_id": task["_id"], "type": "task", "icu_cart_id": cart_id},
                    {
                        "$set": {
                            "status": "failed",
                            "error": "Task timed out more than 60 minutes",
                        }
                    },
                )

        if tasks_list:
            # Convert to dictionary format with task_id as key (matching old format)
            tasks_dict = {}
            for task in tasks_list:
                task_dict = dict(task)
                if "_id" in task_dict:
                    task_dict["_id"] = str(task_dict["_id"])

                # Use task_id or id as the key
                task_key = task_dict.get("task_id") or task_dict.get("id")
                if task_key:
                    tasks_dict[task_key] = task_dict

            result["tasks"] = tasks_dict

        # Check if cart exists
        if not any(
            [
                result["status"],
                result["current_patient"],
                result["file_transfers"],
                result["tasks"],
            ]
        ):
            raise HTTPException(
                status_code=404, detail=f"Cart '{cart_id}' not found in MongoDB"
            )

        return result
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Monitoring] Error getting cart status: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(
            status_code=500, detail=f"Error getting cart status: {str(e)}"
        )


@router.get("/cart/{cart_id}/status")
async def get_cart_status_only(cart_id: str) -> Dict[str, Any]:
    """
    Get only the status information for a specific cart.

    Args:
        cart_id: The ICU cart ID (e.g., "CART6")
    """
    try:
        if not connect_mongodb():
            raise HTTPException(status_code=503, detail="Failed to connect to MongoDB")

        collection = get_collection()
        if collection is None:
            raise HTTPException(
                status_code=503, detail="Failed to access MongoDB collection"
            )

        status_doc = collection.find_one(
            {"type": "status", "icu_cart_id": cart_id}, sort=[("timestamp", -1)]
        )

        if not status_doc or "data" not in status_doc:
            raise HTTPException(
                status_code=404, detail=f"Status for cart '{cart_id}' not found"
            )

        result = status_doc["data"]

        last_updated = status_doc.get("timestamp")

        # If last_updated is more than 90 seconds ago, treat all camera connections as False
        if last_updated:
            now = datetime.now(ZoneInfo("America/New_York"))
            try:
                # Ensure last_updated is a datetime object
                last_dt = last_updated.replace(tzinfo=ZoneInfo("America/New_York"))
                if not isinstance(last_dt, datetime):
                    last_dt = datetime.fromtimestamp(last_updated)
                time_diff = (now - last_dt).total_seconds()
                if time_diff > 90:
                    result["recording"]["cameras"]["depth_camera"][
                        "is_connected"
                    ] = False
                    result["recording"]["cameras"]["depth_camera"][
                        "is_recording"
                    ] = False
                    result["recording"]["cameras"]["depth_camera"][
                        "connection_status"
                    ] = "disconnected"
                    result["recording"]["cameras"]["depth_camera"][
                        "recording_status"
                    ] = "inactive"

                    result["recording"]["cameras"]["rgb_camera"]["is_connected"] = False
                    result["recording"]["cameras"]["rgb_camera"]["is_recording"] = False
                    result["recording"]["cameras"]["rgb_camera"][
                        "connection_status"
                    ] = "disconnected"
                    result["recording"]["cameras"]["rgb_camera"][
                        "recording_status"
                    ] = "inactive"

                    result["recording"]["thunderboard"]["is_connected"] = False
                    result["recording"]["thunderboard"]["is_streaming"] = False
                    result["recording"]["thunderboard"]["is_recording"] = False
                    result["recording"]["thunderboard"][
                        "connection_status"
                    ] = "disconnected"
                    result["recording"]["thunderboard"]["streaming_status"] = "inactive"

                    result["recording"]["any_connected"] = False
                    result["recording"]["any_recording"] = False
            except Exception as e:
                # Fallback for any parse/timestamp errors
                print(f"[Monitoring] Error getting cart status: {e}")
        else:
            print(f"[Monitoring] Error getting cart status: {e}")

        result["_mongodb_timestamp"] = status_doc.get("timestamp")

        return result
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Monitoring] Error getting cart status: {e}")
        raise HTTPException(
            status_code=500, detail=f"Error getting cart status: {str(e)}"
        )


@router.get("/cart/{cart_id}/folder_cleanup")
async def get_cart_folder_cleanup(cart_id: str) -> Dict[str, Any]:
    """
    Get only the folder cleanup information for a specific cart.

    Args:
        cart_id: The ICU cart ID (e.g., "CART6")
    """
    try:
        if not connect_mongodb():
            raise HTTPException(status_code=503, detail="Failed to connect to MongoDB")

        collection = get_collection()
        if collection is None:
            raise HTTPException(
                status_code=503, detail="Failed to access MongoDB collection"
            )

        folder_cleanup_cursor = collection.find(
            {"type": "folder_cleanup", "icu_cart_id": cart_id}
        ).sort("timestamp", -1)

        folder_cleanup_list = list(folder_cleanup_cursor)

        if not folder_cleanup_list:
            # Return empty list if no folder_cleanup found, and make sure ObjectId is converted to string for serialization
            return {
                "folder_cleanup": [],
            }

        # Convert ObjectId to string for JSON serialization
        for doc in folder_cleanup_list:
            if "_id" in doc:
                doc["_id"] = str(doc["_id"])

        total_attempts = len(folder_cleanup_list)
        total_removed = sum(
            1 for doc in folder_cleanup_list if doc.get("removed") == True
        )
        total_not_removed = sum(
            1 for doc in folder_cleanup_list if doc.get("removed") == False
        )
        total_failed = sum(
            1 for doc in folder_cleanup_list if doc.get("success") == False
        )

        return {
            "folder_cleanup": folder_cleanup_list,
            "total_attempts": total_attempts,
            "total_removed": total_removed,
            "total_not_removed": total_not_removed,
            "total_failed": total_failed,
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Monitoring] Error getting cart folder cleanup: {e}")
        raise HTTPException(
            status_code=500, detail=f"Error getting cart folder cleanup: {str(e)}"
        )


@router.get("/cart/{cart_id}/patient")
async def get_cart_patient(cart_id: str) -> Dict[str, Any]:
    """
    Get patient information for a specific cart.

    Args:
        cart_id: The ICU cart ID (e.g., "CART6")
    """
    try:
        if not connect_mongodb():
            raise HTTPException(status_code=503, detail="Failed to connect to MongoDB")

        collection = get_collection()
        if collection is None:
            raise HTTPException(
                status_code=503, detail="Failed to access MongoDB collection"
            )

        patient_doc = collection.find_one(
            {"type": "current_patient", "icu_cart_id": cart_id},
            sort=[("timestamp", -1)],
        )

        result = patient_data_from_doc(patient_doc)
        if result is None:
            raise HTTPException(
                status_code=404, detail=f"Patient info for cart '{cart_id}' not found"
            )

        result["_mongodb_timestamp"] = patient_doc.get("timestamp")

        return result
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Monitoring] Error getting cart patient: {e}")
        raise HTTPException(
            status_code=500, detail=f"Error getting cart patient: {str(e)}"
        )


@router.get("/cart/{cart_id}/transfers")
async def get_cart_transfers(cart_id: str) -> Dict[str, Any]:
    """
    Get file transfer history for a specific cart.
    Now queries individual file_transfer records (not nested in data field).

    Args:
        cart_id: The ICU cart ID (e.g., "CART6")
    """
    try:
        if not connect_mongodb():
            raise HTTPException(status_code=503, detail="Failed to connect to MongoDB")

        collection = get_collection()
        if collection is None:
            raise HTTPException(
                status_code=503, detail="Failed to access MongoDB collection"
            )

        # Query for all file_transfer documents for this cart
        transfers_cursor = collection.find(
            {"type": "file_transfer", "icu_cart_id": cart_id}
        ).sort("timestamp", -1)

        transfers_list = list(transfers_cursor)

        if not transfers_list:
            # Return empty data structure instead of 404
            return {
                "history": [],
                "total_transfers": 0,
                "successful_transfers": 0,
                "failed_transfers": 0,
                "transferring_transfers": 0,
                "last_updated": None,
            }

        # Calculate summary statistics
        total_transfers = len(transfers_list)
        successful_transfers = sum(
            1 for t in transfers_list if t.get("success") == True
        )
        transferring_transfers = sum(
            1 for t in transfers_list if t.get("status") == "transferring"
        )
        # Failed transfers are those that explicitly failed (success=False)
        failed_transfers = sum(1 for t in transfers_list if t.get("success") == False)

        # Get the most recent timestamp
        last_updated = transfers_list[0].get("timestamp") if transfers_list else None

        # Convert ObjectId to string for JSON serialization
        history = []
        for transfer in transfers_list:
            transfer_dict = dict(transfer)
            if "_id" in transfer_dict:
                transfer_dict["_id"] = str(transfer_dict["_id"])
            history.append(transfer_dict)

        return {
            "history": history,
            "total_transfers": total_transfers,
            "successful_transfers": successful_transfers,
            "failed_transfers": failed_transfers,
            "transferring_transfers": transferring_transfers,
            "last_updated": last_updated,
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Monitoring] Error getting cart transfers: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(
            status_code=500, detail=f"Error getting cart transfers: {str(e)}"
        )


@router.get("/cart/{cart_id}/tasks")
async def get_cart_tasks(cart_id: str) -> Dict[str, Any]:
    """
    Get AI processing tasks for a specific cart.
    Now queries individual task records (not nested in data field).

    Args:
        cart_id: The ICU cart ID (e.g., "CART6")
    """
    try:
        if not connect_mongodb():
            raise HTTPException(status_code=503, detail="Failed to connect to MongoDB")

        collection = get_collection()
        if collection is None:
            raise HTTPException(
                status_code=503, detail="Failed to access MongoDB collection"
            )

        # Query for all task documents for this cart
        tasks_cursor = collection.find({"type": "task", "icu_cart_id": cart_id}).sort(
            "created_at", -1
        )

        tasks_list = list(tasks_cursor)

        # Convert to dictionary format with task_id as key (matching old format)
        tasks_dict = {}
        for task in tasks_list:
            task_dict = dict(task)
            if "_id" in task_dict:
                task_dict["_id"] = str(task_dict["_id"])

            # Use task_id or id as the key
            task_key = task_dict.get("task_id") or task_dict.get("id")
            if task_key:
                tasks_dict[task_key] = task_dict

        return tasks_dict
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Monitoring] Error getting cart tasks: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(
            status_code=500, detail=f"Error getting cart tasks: {str(e)}"
        )


@router.get("/cart/{cart_id}/settings")
async def get_cart_settings(cart_id: str) -> Dict[str, Any]:
    """
    Get settings for a specific cart.

    Args:
        cart_id: The ICU cart ID (e.g., "CART6")
    """
    try:
        if not connect_mongodb():
            raise HTTPException(status_code=503, detail="Failed to connect to MongoDB")

        collection = get_collection()
        if collection is None:
            raise HTTPException(
                status_code=503, detail="Failed to access MongoDB collection"
            )

        settings_doc = collection.find_one(
            {"type": "settings", "icu_cart_id": cart_id}, sort=[("timestamp", -1)]
        )

        if not settings_doc or "data" not in settings_doc:
            raise HTTPException(
                status_code=404, detail=f"Settings for cart '{cart_id}' not found"
            )

        # Carts before v1.5.0 uploaded their passwords; never pass them on
        result = redact_secrets(settings_doc["data"])
        result["_mongodb_timestamp"] = settings_doc.get("timestamp")

        return result
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Monitoring] Error getting cart settings: {e}")
        raise HTTPException(
            status_code=500, detail=f"Error getting cart settings: {str(e)}"
        )


class SystemAlertRequest(BaseModel):
    """Body for POST /cart/{cart_id}/alert — sends a system alert email via Gmail SMTP."""

    error_title: str = Field(..., min_length=1, description="Short alert headline")
    error_details: str = Field(
        ..., min_length=1, description="What happened (plain text)"
    )
    action_hint: Optional[str] = Field(
        default=None,
        description="Optional requested action; defaults to a generic log-review hint",
    )
    recipients: Optional[List[str]] = Field(
        default=None,
        description="Override recipients; if omitted, uses ALERT_RECIPIENTS env (comma-separated) or alerts@example.org",
    )


@router.post("/cart/{cart_id}/alert")
async def send_cart_system_alert(
    cart_id: str, body: SystemAlertRequest
) -> Dict[str, Any]:
    """
    Send a system alert email for the given cart using configured EMAIL / EMAIL_PASSWORD.
    Recipients: request body `recipients`, or env `ALERT_RECIPIENTS` (comma-separated), or default.
    """
    sender = os.getenv("EMAIL")
    app_password = os.getenv("EMAIL_PASSWORD")
    if not sender or not app_password:
        raise HTTPException(
            status_code=503,
            detail="Email is not configured. Set EMAIL and EMAIL_PASSWORD in the environment.",
        )

    if body.recipients:
        recipients = [r.strip() for r in body.recipients if r and r.strip()]
    else:
        raw = os.getenv("ALERT_RECIPIENTS", "alerts@example.org")
        recipients = [r.strip() for r in raw.split(",") if r.strip()]
    if not recipients:
        raise HTTPException(
            status_code=400,
            detail="No recipients: provide `recipients` in the body or set ALERT_RECIPIENTS.",
        )

    action_hint = body.action_hint or (
        "Please review the system logs and service status as soon as possible."
    )

    try:
        await asyncio.to_thread(
            send_system_alert,
            sender,
            app_password,
            recipients,
            SYSTEM_ALERT_NAME,
            cart_id,
            body.error_title,
            body.error_details,
            action_hint,
        )
    except Exception as e:
        print(f"[Monitoring] send_system_alert failed: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to send alert email: {str(e)}",
        )

    return {
        "ok": True,
        "message": "Alert email sent",
        "cart_id": cart_id,
        "recipients": recipients,
    }
