// Command dbbackup exports every public table to JSON files (pg_dump substitute).
package main

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func main() {
	_ = godotenv.Load()
	out := os.Args[1]
	dir := filepath.Join(out, time.Now().Format("20060102-150405"))
	if err := os.MkdirAll(dir, 0o755); err != nil {
		panic(err)
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		panic(err)
	}
	defer pool.Close()
	rows, err := pool.Query(ctx, `SELECT tablename FROM pg_tables WHERE schemaname='public'`)
	if err != nil {
		panic(err)
	}
	var tables []string
	for rows.Next() {
		var t string
		if err := rows.Scan(&t); err != nil {
			panic(err)
		}
		tables = append(tables, t)
	}
	rows.Close()
	for _, t := range tables {
		var js []byte
		q := fmt.Sprintf(`SELECT coalesce(json_agg(t),'[]'::json)::text FROM "%s" t`, t)
		if err := pool.QueryRow(ctx, q).Scan(&js); err != nil {
			fmt.Println("skip", t, err)
			continue
		}
		if err := os.WriteFile(filepath.Join(dir, t+".json"), js, 0o600); err != nil {
			panic(err)
		}
		fmt.Println(t, len(js))
	}
	fmt.Println("backup dir:", dir)
}
