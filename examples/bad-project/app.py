# Example app with a planted secret (fake value, for testing VibeCheck).
import os

SECRET_KEY = "django-insecure-9f8a7b6c5d4e3f2a1b0c"
DB_PASSWORD = os.environ.get("DB_PASSWORD")  # fine: read from the environment
