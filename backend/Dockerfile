FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api \
 && CGO_ENABLED=0 GOBIN=/out go install -ldflags="-s -w" \
    -tags="no_clickhouse no_mssql no_mysql no_sqlite3 no_turso no_vertica no_ydb" \
    github.com/pressly/goose/v3/cmd/goose@v3.30.1

FROM alpine:3.22
RUN apk add --no-cache ca-certificates && adduser -D -u 10001 app
COPY --from=build /out/api /out/goose /usr/local/bin/
# Migrations ship with the image but only run when an operator asks for them.
COPY db/migrations /migrations
USER app
EXPOSE 8080
CMD ["api"]
