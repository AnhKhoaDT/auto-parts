package httpx

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
)

type rateEntry struct {
	count   int
	resetAt time.Time
}

var (
	trustedProxyMu   sync.RWMutex
	trustedProxyNets []*net.IPNet
	clientIPHeaders  []string
	rateIdentity     = func(*http.Request) string { return "" }
)

// SetRateIdentity names the signed-in account of a request, so limits follow it across addresses.
func SetRateIdentity(fn func(*http.Request) string) { rateIdentity = fn }

// SetClientIPHeaders lists headers naming the client, honoured only from a private or loopback peer.
func SetClientIPHeaders(names []string) {
	trustedProxyMu.Lock()
	defer trustedProxyMu.Unlock()
	clientIPHeaders = names
}

func headerClientIP(r *http.Request, peer net.IP) string {
	if peer == nil || !(peer.IsLoopback() || peer.IsPrivate()) {
		return ""
	}
	trustedProxyMu.RLock()
	defer trustedProxyMu.RUnlock()
	for _, name := range clientIPHeaders {
		first, _, _ := strings.Cut(r.Header.Get(strings.TrimSpace(name)), ",")
		if ip := net.ParseIP(strings.TrimSpace(first)); ip != nil {
			return ip.String()
		}
	}
	return ""
}

// SetTrustedProxies configures proxy IP/CIDR entries allowed to supply X-Forwarded-For.
func SetTrustedProxies(entries []string) {
	var nets []*net.IPNet
	for _, raw := range entries {
		raw = strings.TrimSpace(raw)
		if raw == "" {
			continue
		}
		if strings.Contains(raw, "/") {
			if _, ipNet, err := net.ParseCIDR(raw); err == nil {
				nets = append(nets, ipNet)
			}
			continue
		}
		if ip := net.ParseIP(raw); ip != nil {
			maskBits := 32
			if ip.To4() == nil {
				maskBits = 128
			}
			nets = append(nets, &net.IPNet{IP: ip, Mask: net.CIDRMask(maskBits, maskBits)})
		}
	}
	trustedProxyMu.Lock()
	trustedProxyNets = nets
	trustedProxyMu.Unlock()
}

// RateLimit restricts requests per account, or per client IP for guests, on each route.
func RateLimit(maxRequests int, window time.Duration) func(http.Handler) http.Handler {
	return limit("", maxRequests, window)
}

// GlobalRateLimit caps all of one caller's requests together; health checks are exempt.
func GlobalRateLimit(maxRequests int, window time.Duration) func(http.Handler) http.Handler {
	limited := limit("all", maxRequests, window)
	return func(next http.Handler) http.Handler {
		guarded := limited(next)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/health" {
				next.ServeHTTP(w, r)
				return
			}
			guarded.ServeHTTP(w, r)
		})
	}
}

func limit(scope string, maxRequests int, window time.Duration) func(http.Handler) http.Handler {
	var mu sync.Mutex
	buckets := make(map[string]rateEntry)

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			who := rateIdentity(r)
			if who == "" {
				who = ExtractClientIP(r)
			}
			route := scope
			if route == "" {
				route = routeKey(r)
			}
			now := time.Now().UTC()

			allowed, retryAfter := checkRedisRateLimit(r, route+":"+who, maxRequests, window, now)
			if !allowed && retryAfter > 0 {
				w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
				Error(w, http.StatusTooManyRequests, "ERR_RATE_LIMIT", "Too many requests, please try again later")
				return
			}
			if retryAfter == -1 {
				// Redis unavailable: fall back to process-local bucket.
				allowed, retryAfter = checkMemoryRateLimit(&mu, buckets, route+":"+who, maxRequests, window, now)
				if !allowed {
					w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
					Error(w, http.StatusTooManyRequests, "ERR_RATE_LIMIT", "Too many requests, please try again later")
					return
				}
			}

			next.ServeHTTP(w, r)
		})
	}
}

type redisCounter interface {
	IncrWithTTL(ctx context.Context, key string, ttl time.Duration) (int64, error)
}

func checkRedisRateLimit(r *http.Request, caller string, maxRequests int, window time.Duration, now time.Time) (bool, int) {
	redisClientMu.RLock()
	client := activeRedis
	redisClientMu.RUnlock()
	counter, ok := client.(redisCounter)
	if !ok || client == nil {
		return false, -1
	}
	windowSec := int64(window.Seconds())
	if windowSec <= 0 {
		windowSec = 1
	}
	bucket := now.Unix() / windowSec
	key := fmt.Sprintf("rl:%s:%d:%d:%d", caller, maxRequests, windowSec, bucket)
	count, err := counter.IncrWithTTL(r.Context(), key, window+time.Second)
	if err != nil {
		return false, -1
	}
	if int(count) > maxRequests {
		retryAfter := int(windowSec - (now.Unix() % windowSec))
		if retryAfter < 1 {
			retryAfter = 1
		}
		return false, retryAfter
	}
	return true, 0
}

// routeKey uses the route pattern, so guessing codes in the path does not open fresh buckets.
func routeKey(r *http.Request) string {
	if rc := chi.RouteContext(r.Context()); rc != nil && rc.RoutePattern() != "" {
		return rc.RoutePattern()
	}
	return r.URL.Path
}

func checkMemoryRateLimit(mu *sync.Mutex, buckets map[string]rateEntry, ip string, maxRequests int, window time.Duration, now time.Time) (bool, int) {
	mu.Lock()
	defer mu.Unlock()
	if len(buckets) > 1000 {
		for k, v := range buckets {
			if now.After(v.resetAt) {
				delete(buckets, k)
			}
		}
	}
	entry, ok := buckets[ip]
	if !ok || now.After(entry.resetAt) {
		entry = rateEntry{count: 0, resetAt: now.Add(window)}
	}
	entry.count++
	buckets[ip] = entry
	if entry.count > maxRequests {
		retryAfter := int(entry.resetAt.Sub(now).Seconds()) + 1
		if retryAfter < 1 {
			retryAfter = 1
		}
		return false, retryAfter
	}
	return true, 0
}

func isTrustedProxy(ip net.IP) bool {
	if ip == nil {
		return false
	}
	trustedProxyMu.RLock()
	defer trustedProxyMu.RUnlock()
	for _, n := range trustedProxyNets {
		if n.Contains(ip) {
			return true
		}
	}
	return false
}

// ExtractClientIP returns the real client IP, walking X-Forwarded-For right-to-left only for trusted proxies.
func ExtractClientIP(r *http.Request) string {
	remoteHost, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil || remoteHost == "" {
		remoteHost = r.RemoteAddr
	}
	remoteHost = strings.TrimSpace(remoteHost)
	remoteIP := net.ParseIP(remoteHost)
	if ip := headerClientIP(r, remoteIP); ip != "" {
		return ip
	}
	if isTrustedProxy(remoteIP) {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			for i := len(parts) - 1; i >= 0; i-- {
				candidate := strings.TrimSpace(parts[i])
				ip := net.ParseIP(candidate)
				if ip == nil {
					continue
				}
				if !isTrustedProxy(ip) {
					return candidate
				}
			}
		}
		if xri := strings.TrimSpace(r.Header.Get("X-Real-IP")); net.ParseIP(xri) != nil {
			return xri
		}
	}
	return remoteHost
}

// RealIP rewrites RemoteAddr to the client behind trusted proxies, so audit logs record it.
func RealIP(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.RemoteAddr = ExtractClientIP(r)
		next.ServeHTTP(w, r)
	})
}

func extractClientIP(r *http.Request) string {
	return ExtractClientIP(r)
}
