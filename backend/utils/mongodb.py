"""
MongoDB utility module for monitoring backend
Read-only access to system_monitoring collection
"""
from typing import Dict, Any, Optional, List
from datetime import datetime
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure, ServerSelectionTimeoutError, OperationFailure
from config import get_mongodb_config

# Global MongoDB client (lazy initialization)
_mongodb_client: Optional[MongoClient] = None
_mongodb_connected: bool = False


def connect_mongodb() -> bool:
    """Connect to MongoDB database"""
    global _mongodb_client, _mongodb_connected
    
    if _mongodb_connected and _mongodb_client is not None:
        try:
            # Test connection
            _mongodb_client.admin.command('ping')
            return True
        except:
            _mongodb_connected = False
            _mongodb_client = None
    
    config = get_mongodb_config()
    
    try:
        print(f"[MongoDB] Connecting to MongoDB: {config['connection_string']}")
        _mongodb_client = MongoClient(
            config["connection_string"],
            serverSelectionTimeoutMS=5000  # 5 second timeout
        )
        # Test connection
        _mongodb_client.admin.command('ping')
        _mongodb_connected = True
        print(f"[MongoDB] Connected to MongoDB successfully")
        print(f"[MongoDB] Database: {config['database_name']}")
        print(f"[MongoDB] Collection: {config['monitoring_collection']}")
        return True
    except ConnectionFailure as e:
        print(f"[MongoDB] Connection failed: {e}")
        _mongodb_connected = False
        _mongodb_client = None
        return False
    except ServerSelectionTimeoutError as e:
        print(f"[MongoDB] Server selection timeout: {e}")
        _mongodb_connected = False
        _mongodb_client = None
        return False
    except Exception as e:
        print(f"[MongoDB] Unexpected error: {e}")
        _mongodb_connected = False
        _mongodb_client = None
        return False


def get_database():
    """Get MongoDB database instance"""
    global _mongodb_client
    
    if not _mongodb_connected or _mongodb_client is None:
        if not connect_mongodb():
            return None
    
    config = get_mongodb_config()
    return _mongodb_client[config["database_name"]]


def get_collection():
    """Get the system_monitoring collection"""
    db = get_database()
    if db is None:
        return None
    
    config = get_mongodb_config()
    return db[config["monitoring_collection"]]


def is_connected() -> bool:
    """Check if MongoDB is connected"""
    return _mongodb_connected and _mongodb_client is not None


def disconnect_mongodb():
    """Disconnect from MongoDB"""
    global _mongodb_client, _mongodb_connected
    
    if _mongodb_client is not None:
        try:
            _mongodb_client.close()
            print("[MongoDB] Disconnected from MongoDB")
        except Exception as e:
            print(f"[MongoDB] Error disconnecting: {e}")
        finally:
            _mongodb_client = None
            _mongodb_connected = False

