"""Atomic Redis Lua sliding-window rate limiter with explicit outage policy."""

import asyncio
import math
import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.config import Settings
from app.core.logging import get_logger
from app.exceptions import RateLimitExceededError, ServiceUnavailableError

logger = get_logger(__name__)

SLIDING_WINDOW_LUA = """
local key = KEYS[1]
local now_ms = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

local cutoff = now_ms - window_ms
redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
local current = redis.call('ZCARD', key)

if current >= limit then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local retry_ms = window_ms
    if #oldest >= 2 then
        retry_ms = math.max(1000, (tonumber(oldest[2]) + window_ms) - now_ms)
    end
    return {0, current, retry_ms}
end

redis.call('ZADD', key, now_ms, member)
redis.call('PEXPIRE', key, window_ms)
return {1, current + 1, 0}
"""


@dataclass(frozen=True)
class RateLimitResult:
    """Outcome of a single sliding-window rate-limit evaluation."""

    allowed: bool
    current_count: int
    retry_after_seconds: int


class _InMemorySlidingWindow:
    """Explicit dev/test-only fallback sliding-window store when Redis is disabled."""

    def __init__(self) -> None:
        self._buckets: dict[str, deque[int]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    async def check(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        now_ms = int(time.time() * 1000)
        window_ms = window_seconds * 1000
        cutoff = now_ms - window_ms

        async with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_ms = max(1000, (bucket[0] + window_ms) - now_ms)
                return RateLimitResult(
                    allowed=False,
                    current_count=len(bucket),
                    retry_after_seconds=math.ceil(retry_ms / 1000),
                )
            bucket.append(now_ms)
            return RateLimitResult(allowed=True, current_count=len(bucket), retry_after_seconds=0)

    def clear(self) -> None:
        self._buckets.clear()


_dev_fallback_store = _InMemorySlidingWindow()


class RateLimiter:
    """Sliding-window rate limiter backed by atomic Redis Lua execution."""

    def __init__(self, redis_client: Redis | None, settings: Settings) -> None:
        self._redis = redis_client
        self._settings = settings

    async def evaluate(self, key: str, *, limit: int, window_seconds: int) -> RateLimitResult:
        """Evaluate and record one request against a sliding time window."""
        now_ms = int(time.time() * 1000)
        window_ms = window_seconds * 1000
        member = f"{now_ms}:{uuid.uuid4().hex}"

        if self._redis is not None:
            try:
                raw = await self._redis.eval(  # type: ignore[misc]
                    SLIDING_WINDOW_LUA,
                    1,
                    key,
                    str(now_ms),
                    str(window_ms),
                    str(limit),
                    member,
                )
                allowed_int, count_int, retry_ms = int(raw[0]), int(raw[1]), int(raw[2])
                return RateLimitResult(
                    allowed=allowed_int == 1,
                    current_count=count_int,
                    retry_after_seconds=math.ceil(retry_ms / 1000) if retry_ms > 0 else 0,
                )
            except RedisError as exc:
                logger.error("redis_rate_limit_error", error_type=type(exc).__name__, key=key)
                if self._settings.redis_required or self._settings.environment in {
                    "production",
                    "staging",
                }:
                    raise ServiceUnavailableError(
                        "Authentication rate-limiting store is unavailable.",
                        code="RATE_LIMITER_UNAVAILABLE",
                    ) from exc

        if self._settings.redis_required or self._settings.environment in {
            "production",
            "staging",
        }:
            raise ServiceUnavailableError(
                "Authentication rate-limiting store is unavailable.",
                code="RATE_LIMITER_UNAVAILABLE",
            )

        logger.warning("rate_limiter_using_dev_in_memory_fallback", key=key)
        return await _dev_fallback_store.check(key, limit=limit, window_seconds=window_seconds)

    async def enforce(
        self,
        key: str,
        *,
        limit: int,
        window_seconds: int,
        message: str = "Too many requests. Please wait before trying again.",
    ) -> None:
        """Raise RateLimitExceededError (HTTP 429 + Retry-After) if limit exceeded."""
        result = await self.evaluate(key, limit=limit, window_seconds=window_seconds)
        if not result.allowed:
            raise RateLimitExceededError(
                message,
                retry_after_seconds=max(1, result.retry_after_seconds),
            )
