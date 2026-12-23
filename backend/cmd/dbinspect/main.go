// Command dbinspect runs a SQL query and prints rows as JSON; use `exec <sql>` for statements.
package main

import (
	"context"
	"fmt"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func main() {
	_ = godotenv.Load()
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		panic(err)
	}
	defer pool.Close()
	if os.Args[1] == "exec" {
		tag, err := pool.Exec(ctx, os.Args[2])
		if err != nil {
			fmt.Println("ERR", err)
			os.Exit(1)
		}
		fmt.Println(tag.String())
		return
	}
	var js string
	q := fmt.Sprintf(`SELECT coalesce(json_agg(t),'[]'::json)::text FROM (%s) t`, os.Args[1])
	if err := pool.QueryRow(ctx, q).Scan(&js); err != nil {
		fmt.Println("ERR", err)
		os.Exit(1)
	}
	fmt.Println(js)
}
