"""
Configuration for Monitoring Backend
Loads MongoDB connection settings from environment variables or config file
"""
import os
import json
from typing import Dict, Any, Optional
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Default configuration
DEFAULT_CONFIG = {
    "mongodb": {
        "connection_string": os.getenv("MONGODB_CONNECTION_STRING"),
        "database_name": os.getenv("MONGODB_DATABASE"),
        "monitoring_collection": os.getenv("MONGODB_MONITORING_COLLECTION"),
    },
    "api": {
        "host": os.getenv("MONITOR_HOST", "0.0.0.0"),
        "port": int(os.getenv("MONITOR_PORT", "8001")),
    }
}

_config_cache: Optional[Dict[str, Any]] = None


def load_config(config_file: Optional[str] = None) -> Dict[str, Any]:
    """
    Load configuration from file or use defaults.
    
    Args:
        config_file: Optional path to config file (JSON format).
                     If None, looks for config.json in the same directory.
        
    Returns:
        Configuration dictionary
    """
    global _config_cache
    
    if _config_cache is not None:
        return _config_cache
    
    # If no config_file specified, look for config.json in the same directory
    if config_file is None:
        config_dir = os.path.dirname(os.path.abspath(__file__))
        config_file = os.path.join(config_dir, "config.json")
    
    if config_file and os.path.exists(config_file):
        try:
            with open(config_file, 'r', encoding='utf-8') as f:
                file_config = json.load(f)
                # Deep merge nested dictionaries
                merged_config = DEFAULT_CONFIG.copy()
                for key, value in file_config.items():
                    if key in merged_config and isinstance(merged_config[key], dict) and isinstance(value, dict):
                        merged_config[key] = {**merged_config[key], **value}
                    else:
                        merged_config[key] = value
                _config_cache = merged_config
                print(f"[Config] Loaded configuration from {config_file}")
                return _config_cache
        except Exception as e:
            print(f"[Config] Error loading config file: {e}")
            print(f"[Config] Using default configuration")
    
    _config_cache = DEFAULT_CONFIG.copy()
    print(f"[Config] Using default configuration")
    return _config_cache


def get_mongodb_config() -> Dict[str, Any]:
    """
    Get MongoDB configuration.
    
    Returns:
        Dictionary with MongoDB connection settings
    """
    config = load_config()
    mongodb_config = config.get("mongodb", {})
    
    return {
        "enabled": True,  # Always enabled for monitoring backend
        "connection_string": mongodb_config.get("connection_string"),
        "database_name": mongodb_config.get("database_name"),
        "monitoring_collection": mongodb_config.get("monitoring_collection"),
    }


def get_api_config() -> Dict[str, Any]:
    """
    Get API configuration.
    
    Returns:
        Dictionary with API settings
    """
    config = load_config()
    return config.get("api", {})

