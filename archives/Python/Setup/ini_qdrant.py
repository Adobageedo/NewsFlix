from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, OptimizersConfigDiff
import mysql.connector
import numpy as np
from qdrant_client.http.models import Filter, FieldCondition, MatchValue
from qdrant_client.models import VectorParams, Distance, PointStruct

# Qdrant configuration
qdrant_client = QdrantClient(url="http://localhost:6333", timeout=30.0)

collection_name = "hnsw_newsflix"  # Replace with your desired collection name

# Database configuration
db_config = {
    'user': 'uwbfeavehhqay',
    'password': 'enzo789luigi',
    'host': '34.163.168.175',
    'database': 'dbpooy11t7vdkp'
}


def reconnect_db(db_config):
    conn = mysql.connector.connect(**db_config)
    cursor = conn.cursor()
    return conn, cursor


def get_vector_dimension(db_config):
    conn, cursor = reconnect_db(db_config)
    try:
        # Fetch one vector from the database to determine its dimension
        cursor.execute("SELECT vector FROM ArticlesVectors LIMIT 1")
        vector = cursor.fetchone()[0]
        dimension = len(np.frombuffer(vector, dtype=np.float32))
        print(f"Determined vector dimension: {dimension}")
        return dimension
    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return None
    finally:
        if 'conn' in locals() and conn.is_connected():
            conn.close()
        print("Closed the database connection.")


# Get the vector dimension
vector_dimension = get_vector_dimension(db_config)

if vector_dimension is None:
    raise ValueError("Unable to determine vector dimension.")

if not qdrant_client.collection_exists(collection_name):
    print(f"Collection '{collection_name}' does not exist. Creating the collection.")
    qdrant_client.create_collection(
        collection_name=collection_name,
        vectors_config=VectorParams(
            size=vector_dimension,
            distance=Distance.COSINE  # Or any other metric like Distance.EUCLID
        ),
        optimizers_config=OptimizersConfigDiff(
            indexing_threshold=20000,
            memmap_threshold=50000
        )
    )
    print(f"Collection '{collection_name}' created.")

# Check if the collection already exists
if qdrant_client.collection_exists(collection_name):
    print(f"Collection '{collection_name}' already exists.")

    # Verify the collection configuration
    collection_info = qdrant_client.get_collection(collection_name)
    config = collection_info.config.params

    # Update the collection configuration to use HNSW with appropriate settings
    optimizers_config = OptimizersConfigDiff(
        indexing_threshold=20000,  # Example value, adjust based on your needs
        memmap_threshold=50000,  # Example value, adjust based on your needs
    )

    qdrant_client.update_collection(
        collection_name=collection_name,
        optimizers_config=optimizers_config
    )
    print(f"Collection '{collection_name}' updated with new optimizers configuration.")
else:
    print(f"Collection '{collection_name}' does not exist. Skipping the update process.")
    exit()


def fetch_all_article_ids_from_db(db_config):
    conn, cursor = reconnect_db(db_config)
    try:
        # Fetch all article IDs from the database
        cursor.execute("SELECT id_article FROM Articles")
        ids = cursor.fetchall()
        ids = [id_[0] for id_ in ids]
        print(f"Fetched {len(ids)} article IDs from the database.")
        return ids
    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return []
    finally:
        if 'conn' in locals() and conn.is_connected():
            conn.close()
        print("Closed the database connection.")


def fetch_existing_article_ids_from_qdrant(qdrant_client, collection_name):
    # Get all the existing article IDs in Qdrant collection
    existing_ids = set()
    offset = None
    page_size = 100  # Fetch in batches to avoid memory issues

    while True:
        points, next_offset = qdrant_client.scroll(
            collection_name=collection_name,
            offset=offset,
            limit=page_size,
            with_payload=True
        )

        existing_ids.update([point.payload['id_article'] for point in points])
        if next_offset is None:
            break
        offset = next_offset

    print(f"Fetched {len(existing_ids)} existing article IDs from Qdrant.")
    return existing_ids


def fetch_vectors_for_missing_ids(db_config, missing_ids):
    conn, cursor = reconnect_db(db_config)
    points = []
    try:
        # Fetch id_article, Date, Genre (as category), Journal, Langue (as language), Titre (as title), and vector
        format_strings = ','.join(['%s'] * len(missing_ids))
        query = f"""
        SELECT a.id_article, a.Date, a.Genre, a.Journal, a.Langue, a.Titre, av.vector
        FROM Articles a
        JOIN ArticlesVectors av ON a.id_article = av.article_id
        WHERE a.id_article IN ({format_strings})
        LIMIT 100000
        """
        cursor.execute(query, tuple(missing_ids))
        rows = cursor.fetchall()

        for row in rows:
            id_article, date, category, journal, language, title, vector = row
            vector = np.frombuffer(vector, dtype=np.float32)
            # Include all relevant fields in the point payload
            points.append(PointStruct(
                id=id_article,
                vector=vector,
                payload={
                    "id_article": id_article,
                    "date": date,
                    "category": category,
                    "journal": journal,
                    "language": language,
                    "title": title
                }
            ))
        print(f"Fetched vectors and additional metadata for {len(points)} missing article IDs.")
    except mysql.connector.Error as err:
        print(f"Error: {err}")
    finally:
        if 'conn' in locals() and conn.is_connected():
            conn.close()
        print("Closed the database connection.")
    return points


def upload_missing_vectors_to_qdrant(qdrant_client, collection_name, points, batch_size=1000):
    """
    Upload points to Qdrant in smaller batches to avoid timeout issues.
    """
    if not points:
        print("No points to upload.")
        return

    total_points = len(points)
    for i in range(0, total_points, batch_size):
        batch = points[i:i + batch_size]
        try:
            qdrant_client.upsert(
                collection_name=collection_name,
                points=batch
            )
            print(f"Uploaded batch {i // batch_size + 1} containing {len(batch)} points.")
        except Exception as e:
            print(f"Failed to upload batch {i // batch_size + 1}: {e}")
            # Optional: retry logic or exit based on requirements.


def main():
    # Step 1: Fetch all article IDs from the database
    db_article_ids = fetch_all_article_ids_from_db(db_config)

    # Step 2: Fetch existing article IDs from Qdrant
    qdrant_article_ids = fetch_existing_article_ids_from_qdrant(qdrant_client, collection_name)

    # Step 3: Identify missing article IDs
    missing_ids = set(db_article_ids) - qdrant_article_ids
    print(f"Found {len(missing_ids)} missing article IDs that need to be uploaded.")

    # Step 4: Fetch vectors for the missing article IDs from the database
    points_to_upload = fetch_vectors_for_missing_ids(db_config, list(missing_ids))

    # Step 5: Upload the missing vectors to Qdrant
    upload_missing_vectors_to_qdrant(qdrant_client, collection_name, points_to_upload)


if __name__ == "__main__":
    main()
