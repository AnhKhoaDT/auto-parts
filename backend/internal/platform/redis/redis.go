package redis

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	goredis "github.com/redis/go-redis/v9"
)

// Client wraps goredis.Client with resilient connection helpers.
type Client struct {
	rdb *goredis.Client
}

// NewClient parses Redis URL, verifies connectivity, and returns an initialized Client.
func NewClient(rawURL string) (*Client, error) {
	if rawURL == "" {
		return nil, fmt.Errorf("redis: empty connection url")
	}

	opt, err := goredis.ParseURL(rawURL)
	if err != nil {
		return nil, fmt.Errorf("redis: parse url: %w", err)
	}

	rdb := goredis.NewClient(opt)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	if err := rdb.Ping(ctx).Err(); err != nil {
		_ = rdb.Close()
		return nil, fmt.Errorf("redis: ping failed: %w", err)
	}

	return &Client{rdb: rdb}, nil
}

// Get retrieves raw bytes for key from Redis.
func (c *Client) Get(ctx context.Context, key string) ([]byte, error) {
	if c == nil || c.rdb == nil {
		return nil, fmt.Errorf("redis client is nil")
	}
	val, err := c.rdb.Get(ctx, key).Bytes()
	if err != nil {
		return nil, fmt.Errorf("redis get: %w", err)
	}
	return val, nil
}

// Set stores raw bytes for key with TTL.
func (c *Client) Set(ctx context.Context, key string, val []byte, ttl time.Duration) error {
	if c == nil || c.rdb == nil {
		return fmt.Errorf("redis client is nil")
	}
	if err := c.rdb.Set(ctx, key, val, ttl).Err(); err != nil {
		return fmt.Errorf("redis set: %w", err)
	}
	return nil
}

// GetJSON unmarshals cached JSON data into destination pointer.
func (c *Client) GetJSON(ctx context.Context, key string, dest interface{}) (bool, error) {
	if c == nil || c.rdb == nil {
		return false, nil
	}
	val, err := c.rdb.Get(ctx, key).Bytes()
	if err != nil {
		if errors.Is(err, goredis.Nil) {
			return false, nil
		}
		return false, fmt.Errorf("redis get json: %w", err)
	}
	if err := json.Unmarshal(val, dest); err != nil {
		return false, fmt.Errorf("redis unmarshal json: %w", err)
	}
	return true, nil
}

// SetJSON marshals value into JSON and writes to Redis with TTL.
func (c *Client) SetJSON(ctx context.Context, key string, val interface{}, ttl time.Duration) error {
	if c == nil || c.rdb == nil {
		return nil
	}
	payload, err := json.Marshal(val)
	if err != nil {
		return fmt.Errorf("redis marshal json: %w", err)
	}
	if err := c.rdb.Set(ctx, key, payload, ttl).Err(); err != nil {
		return fmt.Errorf("redis set json: %w", err)
	}
	return nil
}

// Del deletes one or more keys from Redis.
func (c *Client) Del(ctx context.Context, keys ...string) error {
	if c == nil || c.rdb == nil || len(keys) == 0 {
		return nil
	}
	if err := c.rdb.Del(ctx, keys...).Err(); err != nil {
		return fmt.Errorf("redis del: %w", err)
	}
	return nil
}

// FlushPattern deletes all keys matching pattern using non-blocking SCAN.
func (c *Client) FlushPattern(ctx context.Context, pattern string) error {
	if c == nil || c.rdb == nil {
		return nil
	}
	iter := c.rdb.Scan(ctx, 0, pattern, 100).Iterator()
	var keys []string

	for iter.Next(ctx) {
		keys = append(keys, iter.Val())
		if len(keys) >= 100 {
			if err := c.rdb.Del(ctx, keys...).Err(); err != nil {
				return fmt.Errorf("redis del batch: %w", err)
			}
			keys = keys[:0]
		}
	}
	if err := iter.Err(); err != nil {
		return fmt.Errorf("redis scan: %w", err)
	}
	if len(keys) > 0 {
		if err := c.rdb.Del(ctx, keys...).Err(); err != nil {
			return fmt.Errorf("redis del remaining: %w", err)
		}
	}
	return nil
}

// Ping checks if the Redis server is currently reachable.
func (c *Client) Ping(ctx context.Context) error {
	if c == nil || c.rdb == nil {
		return fmt.Errorf("redis client is nil")
	}
	return c.rdb.Ping(ctx).Err()
}

var incrWithTTLLua = goredis.NewScript(`
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
return current
`)

var incrFloatWithTTLLua = goredis.NewScript(`
local val = redis.call("INCRBYFLOAT", KEYS[1], ARGV[1])
if redis.call("TTL", KEYS[1]) < 0 then
  redis.call("EXPIRE", KEYS[1], ARGV[2])
end
return val
`)

// IncrWithTTL atomically increments key and sets ttl when newly created.
func (c *Client) IncrWithTTL(ctx context.Context, key string, ttl time.Duration) (int64, error) {
	if c == nil || c.rdb == nil {
		return 0, fmt.Errorf("redis client is nil")
	}
	secs := int64(ttl.Seconds())
	if secs < 1 {
		secs = 1
	}
	count, err := incrWithTTLLua.Run(ctx, c.rdb, []string{key}, secs).Int64()
	if err != nil {
		return 0, fmt.Errorf("redis incr: %w", err)
	}
	return count, nil
}

// IncrFloatWithTTL atomically adds delta to a float key and sets ttl if missing.
func (c *Client) IncrFloatWithTTL(ctx context.Context, key string, delta float64, ttl time.Duration) (float64, error) {
	if c == nil || c.rdb == nil {
		return 0, fmt.Errorf("redis client is nil")
	}
	secs := int64(ttl.Seconds())
	if secs < 1 {
		secs = 1
	}
	val, err := incrFloatWithTTLLua.Run(ctx, c.rdb, []string{key}, delta, secs).Float64()
	if err != nil {
		return 0, fmt.Errorf("redis incrbyfloat: %w", err)
	}
	return val, nil
}

// Close gracefully closes the Redis client connection pool.
func (c *Client) Close() error {
	if c == nil || c.rdb == nil {
		return nil
	}
	return c.rdb.Close()
}
