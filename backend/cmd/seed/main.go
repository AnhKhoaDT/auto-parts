// Command seed loads idempotent production-like demo data. Re-run safely any time.
package main

import (
	"context"
	"fmt"
	"math/rand"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

var seedNS = uuid.MustParse("5eed0000-0000-4000-8000-00000000a070")

// seeder queues statements and flushes them as one pgx batch per phase.
type seeder struct {
	ctx   context.Context
	pool  *pgxpool.Pool
	batch *pgx.Batch
	rng   *rand.Rand
	today time.Time
	now   time.Time
}

func sid(kind, key string) uuid.UUID { return uuid.NewSHA1(seedNS, []byte(kind+":"+key)) }

func (s *seeder) exec(sql string, args ...any) { s.batch.Queue(sql, args...) }

func (s *seeder) flush(phase string) error {
	n := s.batch.Len()
	if n == 0 {
		return nil
	}
	br := s.pool.SendBatch(s.ctx, s.batch)
	s.batch = &pgx.Batch{}
	for i := 0; i < n; i++ {
		if _, err := br.Exec(); err != nil {
			_ = br.Close()
			return fmt.Errorf("%s statement %d: %w", phase, i, err)
		}
	}
	if err := br.Close(); err != nil {
		return fmt.Errorf("%s close: %w", phase, err)
	}
	fmt.Printf("%-12s %d statements\n", phase, n)
	return nil
}

func (s *seeder) daysAgo(d, hour, minute int) time.Time {
	return s.today.AddDate(0, 0, -d).Add(time.Duration(hour)*time.Hour + time.Duration(minute)*time.Minute)
}

func main() {
	_ = godotenv.Load()
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		fmt.Println("connect:", err)
		os.Exit(1)
	}
	defer pool.Close()
	loc, err := time.LoadLocation("Asia/Ho_Chi_Minh")
	if err != nil {
		loc = time.FixedZone("ICT", 7*3600)
	}
	n := time.Now().In(loc)
	s := &seeder{
		ctx: ctx, pool: pool, batch: &pgx.Batch{}, rng: rand.New(rand.NewSource(20261219)),
		today: time.Date(n.Year(), n.Month(), n.Day(), 0, 0, 0, 0, loc), now: n,
	}
	phases := []struct {
		name string
		fn   func() error
	}{
		{"cleanup", s.cleanup},
		{"users", s.seedUsers},
		{"catalog", s.seedCatalog},
		{"fitment", s.seedFitment},
		{"b2b", s.seedGarages},
		{"orders", s.seedOrders},
		{"warranty", s.seedWarranties},
		{"quotes", s.seedQuotes},
		{"chat", s.seedChat},
		{"community", s.seedCommunity},
		{"audit", s.seedAudit},
		{"finalize", s.finalize},
	}
	for _, p := range phases {
		if err := p.fn(); err != nil {
			fmt.Println("phase", p.name, "failed:", err)
			os.Exit(1)
		}
	}
	fmt.Println("seed complete")
}
