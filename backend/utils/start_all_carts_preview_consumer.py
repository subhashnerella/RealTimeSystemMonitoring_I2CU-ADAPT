from utils.mongodb import get_collection
from routes.commands import start_preview_consumer

def start_all_carts_preview_consumer():

    # Get all unique cart IDs from the collection
    try:
        collection = get_collection()
        if collection is not None:
            cart_ids = collection.distinct("icu_cart_id")
            print(f"Detected Carts in MongoDB: {cart_ids}")
        else:
            cart_ids = []
            print("No MongoDB collection found for retrieving cart IDs")
    except Exception as e:
        cart_ids = []
        print(f"Error retrieving cart IDs from MongoDB: {e}")
        
    for cart_id in cart_ids:
        start_preview_consumer(cart_id)
        print(f"Preview consumer started for cart {cart_id}")
    print("All preview consumers started")
    print("=" * 60)