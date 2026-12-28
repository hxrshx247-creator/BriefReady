"""The real server: uvicorn app.main:app --port 8000   (run from backend/)"""

from .api import create_app
from .parser import parse
from .review import review

app = create_app(parse, review)
