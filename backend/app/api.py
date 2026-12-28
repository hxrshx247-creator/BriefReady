"""The HTTP side of the contract. The real server and the mock both use create_app,
so routes, status codes, error shapes and CORS cannot differ between them."""

import os
from collections.abc import Callable

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from .contract import (
    CONTRACT_VERSION,
    ErrorResponse,
    HealthResponse,
    ParseRequest,
    ParseResponse,
    ReviewRequest,
    ReviewResponse,
)

MESSAGES = {
    "empty_text": "Paste a request or chat first.",
    "text_too_long": "This chat is too long. Paste up to 20,000 characters, and up to 5,000 per reply.",
    "client_required": "Choose which person is the client.",
    "unknown_client": "That client name is not in the chat. Choose the client again.",
    "invalid_request": "The request was not in the expected format.",
    "not_found": "This address does not exist.",
    "internal_error": "Something went wrong on our side. Your text is safe in this browser. Try again.",
}


class ContractError(Exception):
    """Raise with one of the ErrorCode values from parse() or review()."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def _error(status: int, code: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": MESSAGES[code]}}, status_code=status)


def create_app(
    parse: Callable[[ParseRequest], ParseResponse],
    review: Callable[[ReviewRequest], ReviewResponse],
    ai_available: Callable[[], bool] = lambda: False,
) -> FastAPI:
    app = FastAPI(title="BriefReady API", version=CONTRACT_VERSION)
    errors = {422: {"model": ErrorResponse}, 500: {"model": ErrorResponse}}

    @app.exception_handler(ContractError)
    async def contract_error(_: Request, exc: ContractError):
        return _error(422, exc.code)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        too_long = any(e["type"] == "string_too_long" for e in exc.errors())
        return _error(422, "text_too_long" if too_long else "invalid_request")

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException):
        return _error(exc.status_code, "not_found" if exc.status_code == 404 else "invalid_request")

    # A middleware, not an Exception handler: this keeps CORS headers on 500s,
    # so the browser can read the error instead of reporting a network failure.
    @app.middleware("http")
    async def internal_error(request: Request, call_next):
        try:
            return await call_next(request)
        except Exception as exc:
            # Type only. Validation messages can contain chat text, which is never logged.
            print(f"internal_error {request.url.path} {type(exc).__name__}")
            return _error(500, "internal_error")

    origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:4173")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip().rstrip("/") for o in origins.split(",") if o.strip()],
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.get("/api/health", operation_id="health")
    def health() -> HealthResponse:
        return HealthResponse(
            status="ok", contract_version=CONTRACT_VERSION, ai_available=ai_available()
        )

    @app.post("/api/parse", operation_id="parse", responses=errors)
    def parse_route(body: ParseRequest) -> ParseResponse:
        if not body.text.strip():
            raise ContractError("empty_text")
        return parse(body)

    @app.post("/api/review", operation_id="review", responses=errors)
    def review_route(body: ReviewRequest) -> ReviewResponse:
        if not body.text.strip():
            raise ContractError("empty_text")
        return review(body)

    return app
